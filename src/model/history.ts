/** Linear undo/redo of immutable states. */
export class History<T> {
  private past: T[] = []; private future: T[] = [];
  constructor(public present: T, private limit = 100) {}
  push(next: T) { if (next === this.present) return; this.past.push(this.present); if (this.past.length > this.limit) this.past.shift(); this.present = next; this.future = []; }
  /** Replace without recording (live edits such as dragging). */
  replace(next: T) { this.present = next; }
  undo(): T { const p = this.past.pop(); if (p !== undefined) { this.future.push(this.present); this.present = p; } return this.present; }
  redo(): T { const n = this.future.pop(); if (n !== undefined) { this.past.push(this.present); this.present = n; } return this.present; }
  /** Record `base` as an undo step after live edits replaced the present state. */
  record(base: T) { if (base !== this.present) { this.past.push(base); if (this.past.length > this.limit) this.past.shift(); this.future = []; } }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
}
