export type Unit = 'px' | 'cm' | 'mm' | 'in';
export const MIN_SIDE = 160, MAX_SIDE = 4096;

/** Pixels for a length in the given unit at `dpi` dots per inch. px ignores dpi. */
export function toPx(value: number, unit: Unit, dpi: number): number {
  const inches = unit === 'in' ? value : unit === 'cm' ? value / 2.54 : unit === 'mm' ? value / 25.4 : 0;
  return unit === 'px' ? value : inches * dpi;
}
export function fromPx(px: number, unit: Unit, dpi: number): number {
  if (unit === 'px') return px;
  const inches = px / dpi; return unit === 'in' ? inches : unit === 'cm' ? inches * 2.54 : inches * 25.4;
}
/** Whole, even pixel sizes inside what the browser can encode and draw. */
export const clampSide = (px: number) => Math.min(MAX_SIDE, Math.max(MIN_SIDE, Math.round(px / 2) * 2));

export interface SizePreset { id: string; label: string; note: string; w: number; h: number }
export const SIZE_GROUPS: { name: string; items: SizePreset[] }[] = [
  { name: 'Social video', items: [
    { id: '9:16', label: 'Reels, Shorts, TikTok', note: '9:16', w: 1080, h: 1920 },
    { id: '16:9', label: 'YouTube, widescreen', note: '16:9', w: 1920, h: 1080 },
    { id: '1:1', label: 'Square post', note: '1:1', w: 1080, h: 1080 },
    { id: '4:5', label: 'Instagram feed', note: '4:5', w: 1080, h: 1350 },
    { id: '2:3', label: 'Pinterest pin', note: '2:3', w: 1080, h: 1620 },
    { id: '4:3', label: 'Classic 4:3', note: '4:3', w: 1440, h: 1080 },
    { id: '21:9', label: 'Cinema', note: '21:9', w: 2520, h: 1080 },
  ] },
  { name: 'Screen', items: [
    { id: 'hd', label: 'Full HD', note: '1920 x 1080', w: 1920, h: 1080 },
    { id: '4k', label: '4K UHD', note: '3840 x 2160', w: 3840, h: 2160 },
    { id: 'thumb', label: 'YouTube thumbnail', note: '1280 x 720', w: 1280, h: 720 },
    { id: 'fbcover', label: 'Facebook cover', note: '1640 x 624', w: 1640, h: 624 },
  ] },
  { name: 'Paper (at 150 dpi)', items: [
    { id: 'a4', label: 'A4 portrait', note: '21 x 29.7 cm', w: 1240, h: 1754 },
    { id: 'a4l', label: 'A4 landscape', note: '29.7 x 21 cm', w: 1754, h: 1240 },
    { id: 'letter', label: 'US Letter', note: '8.5 x 11 in', w: 1276, h: 1650 },
    { id: 'card', label: 'Business card', note: '3.5 x 2 in', w: 526, h: 300 },
  ] },
];

export const PRESET_BY_ID: Record<string, SizePreset> = Object.fromEntries(SIZE_GROUPS.flatMap((g) => g.items.map((i) => [i.id, i])));
