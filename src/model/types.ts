export type TrackKind = 'video' | 'overlay' | 'sticker' | 'text' | 'music' | 'audio';
export type ClipKind = 'video' | 'image' | 'audio' | 'text' | 'sticker';
export type Ease = 'linear' | 'ease' | 'hold' | 'in' | 'out' | 'inout' | 'bounce' | 'elastic' | 'back' | 'bezier';
export type AnimProp = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'volume';

export interface Keyframe { t: number; v: number; ease: Ease; bz?: [number, number, number, number] } // bz: cubic-bezier control points when ease is 'bezier'
export interface SpeedPoint { t: number; v: number } // t 0..1 of the clip, v speed multiplier

export interface Filter {
  brightness: number; contrast: number; saturation: number; hue: number;
  blur: number; sepia: number; gray: number; temperature: number; vignette: number;
  tint?: number; fade?: number; // green to magenta, lifted blacks
  preset: string; // name of a built-in look, '' for none
}
export interface Mask { id: string; type: 'blur' | 'mosaic'; x: number; y: number; w: number; h: number; amount: number }
export type Blend = 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn' | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity' | 'lighter';
export type Shape = import('./presets').ShapeName;
export interface Stroke { pts: number[]; color: string; w: number; kind: 'pen' | 'brush' | 'marker' | 'highlighter' } // pts: x,y pairs as 0..1 of the canvas, w: fraction of canvas height
export interface Drawing { strokes: Stroke[]; reveal?: number } // reveal: seconds to draw it on, 0 or absent shows it at once
export interface Anim { type: string; dur: number }
export interface Fx { id: string; type: string; amount: number }
export interface Transition { type: string; dur: number; color?: string; soft?: number } // color: used by dip and flash types; soft: 0..1 eases the blend

export interface TextStyle {
  text: string; font: string; size: number; color: string; bold: boolean; italic: boolean;
  color2?: string; // second colour: text fades from `color` at the top to this at the bottom
  curve?: number; // -1..1 bends the text along an arc, positive arches up
  spacing?: number; lineHeight?: number; upper?: boolean; // letter spacing in em, line height multiplier, ALL CAPS
  align: 'left' | 'center' | 'right'; stroke: string; strokeW: number; bg: string;
  shadow: boolean; anim: string; // in/out animation preset name
  hl?: { from: number; to: number; color: string }; // highlighted character range (karaoke captions)
}

export interface Clip {
  id: string; trackId: string; kind: ClipKind;
  mediaId?: string;
  start: number; dur: number;      // timeline seconds
  in: number;                      // source in point (seconds)
  speed: number;                   // constant speed multiplier
  keepPitch?: boolean;             // keep the voice pitch when speed changes
  speedCurve?: SpeedPoint[];       // overrides speed when present
  reverse: boolean;
  freeze: boolean;                 // hold a single source frame
  x: number; y: number; scale: number; rotation: number; opacity: number; // x,y: -1..1 of canvas, 0 centre
  flipX: boolean; flipY: boolean;
  tiltX?: number; tiltY?: number;    // perspective, -1..1
  corners?: number[];                // corner pin: dx,dy for top-left, top-right, bottom-right, bottom-left, as fractions of the canvas
  skewX?: number; skewY?: number;   // shear, -1..1
  anchorX?: number; anchorY?: number; // rotation and scale pivot, -1..1 from the clip centre
  fit: 'contain' | 'cover';
  crop: { l: number; t: number; r: number; b: number };
  keyframes: Partial<Record<AnimProp, Keyframe[]>>;
  filter: Filter;
  masks: Mask[];
  transitionIn?: Transition;
  volume: number; fadeIn: number; fadeOut: number; muted: boolean; denoise: boolean;
  text?: TextStyle;
  emoji?: string;
  draw?: Drawing;
  chroma?: { color: string; tol: number } | null;
  stab?: { t0: number; fps: number; dx: number[]; dy: number[] }; // shake correction per source frame, as fractions of the frame
  cutout?: boolean;               // background removed (uses processed media)
  blend: Blend;
  shape: Shape; radius: number;   // radius 0..1 for rounded corners
  border: { w: number; color: string } | null;
  shadow: { blur: number; x: number; y: number; color: string } | null;
  glow?: { color: string; amount: number } | null; // soft light around the clip, amount 0..2
  animIn: Anim | null; animOut: Anim | null; animLoop: Anim | null;
  fx: Fx[];
  lut?: { id: string; amount: number };
  grade?: Partial<import('../engine/grade').Grade>; // colour wheels and tone curve
  afx?: Partial<import('../engine/afx').AudioFx>; // audio effects: 8D/16D, bass, treble, reverb
  bgFill: 'none' | 'blur';        // blurred copy behind a clip that does not fill the frame
}

export interface Track { id: string; kind: TrackKind; name: string; muted: boolean; locked: boolean; hidden: boolean; solo?: boolean }

export interface MediaItem {
  id: string; name: string; kind: 'video' | 'image' | 'audio';
  dur: number; w: number; h: number; hasAudio: boolean;
}

export interface Project {
  id: string; name: string;
  w: number; h: number; fps: number;
  bg: string;
  tracks: Track[]; clips: Clip[]; media: MediaItem[];
  luts?: Record<string, { name: string; size: number; data: number[] }>; // imported .cube colour tables
  thumb?: string;                  // small preview picture for the home screen
  duck?: number;                   // 0..1, how much music drops under speech
  markers: number[];               // beat / manual markers in timeline seconds
  updated: number;
}
