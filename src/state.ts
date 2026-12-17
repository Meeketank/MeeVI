import { ensurePitch } from './engine/pitch';
import { History } from './model/history';
import { newProject, duration, getClip, addMediaClip, addMedia } from './model/ops';
import type { Clip, MediaItem, Project } from './model/types';
import { MediaPool } from './engine/media';
import { renderFrame, prepareFrame } from './engine/render';
import { scheduleMix, loadAudio } from './engine/audio';
import { sourceTime } from './model/time';
import { ensureMask, maskPending } from './ai/segment';

type Listener = () => void;

class Store {
  hist = new History<Project>(newProject('My first reel'));
  pool = new MediaPool();
  selected: string | null = null;
  clipboard: Clip | null = null;
  multi = new Set<string>(); // extra clips picked with Shift or Ctrl click
  snapOn = true;
  playhead = 0;
  rate = 1;                 // preview speed, 1 = normal
  playing = false;
  zoom = 80;                // pixels per second
  tab = 'media';
  toast = '';
  loop = false;
  private subs = new Set<Listener>();
  private tick = new Set<Listener>();
  private stopAudio: (() => void) | null = null;
  private raf = 0;
  private t0 = 0; private p0 = 0;
  canvas?: HTMLCanvasElement;

  get project() { return this.hist.present; }
  get clip(): Clip | undefined { return this.selected ? getClip(this.project, this.selected) : undefined; }
  subscribe(f: Listener) { this.subs.add(f); return () => this.subs.delete(f); }
  onTick(f: Listener) { this.tick.add(f); return () => this.tick.delete(f); }
  emit() { this.subs.forEach((f) => f()); }

  /** Apply an edit and record it for undo. */
  commit(next: Project) { this.hist.push(next); this.afterChange(); }
  private base: Project | null = null;
  /** Start a drag or slider edit: remember where it began so it becomes one undo step. */
  begin() { this.base ??= this.project; }
  end() { if (this.base) { this.hist.record(this.base); this.base = null; this.emit(); this.dirty(); } }
  /** Apply an edit without a new undo step (dragging). */
  live(next: Project) { this.hist.replace(next); this.afterChange(false); }
  private afterChange(full = true) {
    if (this.selected && !getClip(this.project, this.selected)) this.selected = null;
    if (this.playhead > duration(this.project)) this.playhead = duration(this.project);
    this.draw(); if (full) this.emit(); else this.tick.forEach((f) => f());
    this.dirty();
  }
  undo() { this.hist.undo(); this.afterChange(); }
  redo() { this.hist.redo(); this.afterChange(); }
  select(id: string | null) { this.selected = id; this.emit(); }
  setProject(p: Project) { this.hist = new History(p); this.selected = null; this.playhead = 0; this.pause(); this.afterChange(); }
  say(msg: string) { this.toast = msg; this.emit(); setTimeout(() => { if (this.toast === msg) { this.toast = ''; this.emit(); } }, 3500); }

  private drawing = false; private again = false;
  /** Draw the frame at the playhead; coalesces overlapping requests. */
  async draw() {
    if (!this.canvas) return;
    if (this.drawing) { this.again = true; return; }
    this.drawing = true;
    try {
      const p = this.project, cv = this.canvas;
      if (cv.width !== p.w || cv.height !== p.h) { cv.width = p.w; cv.height = p.h; }
      const ctx = cv.getContext('2d')!;
      if (!this.playing) await prepareFrame(p, this.pool, this.playhead);
      else for (const c of p.clips) if (c.cutout && c.kind === 'video' && this.playhead >= c.start && this.playhead < c.start + c.dur && !maskPending(c.id)) { const v = this.pool.video(c); if (v) void ensureMask(this.pool, c, v, Math.round(this.playhead * 1000)); }
      renderFrame(ctx, p, this.pool, this.playhead);
    } finally { this.drawing = false; if (this.again) { this.again = false; this.draw(); } }
  }

  seek(t: number) {
    const was = this.playing; if (was) this.pause();
    this.playhead = Math.max(0, Math.min(t, duration(this.project)));
    this.draw(); this.tick.forEach((f) => f());
    if (was) this.play();
  }

  async play() {
    const total = duration(this.project); if (total <= 0) return;
    if (this.playhead >= total - 0.02) this.playhead = 0;
    await loadAudio(this.project, this.pool);
    const ac = this.pool.ctx; if (ac.state === 'suspended') await ac.resume();
    await ensurePitch(ac);
    this.stopAudio = scheduleMix(ac, this.project, this.pool, this.playhead, ac.currentTime + 0.05, Infinity, this.rate);
    this.playing = true; this.t0 = performance.now(); this.p0 = this.playhead;
    this.syncVideos(true);
    const loop = () => {
      if (!this.playing) return;
      const total = duration(this.project);
      this.playhead = this.p0 + ((performance.now() - this.t0) / 1000) * this.rate;
      if (this.playhead >= total) {
        if (this.loop) { this.pause(); this.playhead = 0; this.play(); return; }
        this.playhead = total; this.pause(); this.draw(); this.emit(); return;
      }
      this.syncVideos(false);
      this.draw(); this.tick.forEach((f) => f());
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    this.emit();
  }

  /** Keep hidden video elements in step with the playhead while playing. */
  private syncVideos(start: boolean) {
    const t = this.playhead;
    for (const c of this.project.clips) {
      if (c.kind !== 'video') continue;
      const v = this.pool.video(c); if (!v) continue;
      const inside = t >= c.start && t < c.start + c.dur;
      const simple = !c.reverse && !c.freeze && !c.speedCurve?.length;
      if (!inside) { if (!v.paused) v.pause(); continue; }
      const want = (c.freeze ? c.in : c.in + (t - c.start) * (simple ? c.speed : 1));
      if (simple) {
        v.playbackRate = Math.min(16, Math.max(0.0625, c.speed * this.rate));
        if (v.paused || start || Math.abs(v.currentTime - want) > 0.3) { v.currentTime = want; if (v.paused) v.play().catch(() => undefined); }
      } else { if (!v.paused) v.pause(); if (!v.seeking) v.currentTime = sourceTime(c, t - c.start); }
    }
  }

  pause() {
    this.playing = false; cancelAnimationFrame(this.raf); this.stopAudio?.(); this.stopAudio = null;
    for (const c of this.project.clips) if (c.kind === 'video') this.pool.video(c)?.pause();
    this.emit();
  }
  toggle() { this.playing ? this.pause() : this.play(); }

  /** Add picked files to the library; optionally onto the timeline. */
  async importFiles(files: FileList | File[], toTimeline = true) {
    let first: string | undefined;
    for (const f of Array.from(files)) {
      try {
        const m: MediaItem = await this.pool.add(f, f.name);
        let p = addMedia(this.project, m);
        if (toTimeline) { const r = addMediaClip(p, m); p = r.project; first ??= r.clip.id; }
        this.commit(p);
        this.persistMedia(m.id);
        if (m.kind !== 'image') this.pool.audio(m.id).then(() => this.emit()).catch(() => undefined);
      } catch (e) { this.say(`Could not open ${f.name}: ${(e as Error).message}`); }
    }
    if (first) { this.select(first); this.seek(getClip(this.project, first)!.start); }
  }
  /** Add generated or recorded media (blob) to the library and the timeline. */
  async addBlob(blob: Blob, name: string, track: 'audio' | 'music' | 'video' | 'overlay', start = this.playhead) {
    const m = await this.pool.add(blob, name);
    let p = addMedia(this.project, m);
    const tr = p.tracks.find((t) => t.kind === track)!;
    const r = addMediaClip(p, m, tr.id, start); p = r.project;
    this.commit(p); this.persistMedia(m.id); this.select(r.clip.id);
    if (m.kind !== 'image') this.pool.audio(m.id).then(() => this.emit()).catch(() => undefined);
    return r.clip;
  }
  addToTimeline(m: MediaItem) { const r = addMediaClip(this.project, m, undefined, this.playhead); this.commit(r.project); this.select(r.clip.id); }

  // persistence hooks, set by storage.ts
  dirty: () => void = () => undefined;
  persistMedia: (id: string) => void = () => undefined;
}
export const store = new Store();
