import type { Filter } from './types';

export const LOOKS: Record<string, Partial<Filter>> = {
  Original: {},
  Vivid: { saturation: 1.5, contrast: 1.1 },
  Warm: { temperature: 0.6, saturation: 1.1, brightness: 1.03 },
  Cool: { temperature: -0.6, saturation: 1.05 },
  Vintage: { sepia: 0.45, contrast: 0.92, saturation: 0.85, vignette: 0.4 },
  Noir: { gray: 1, contrast: 1.3, vignette: 0.5 },
  Fade: { contrast: 0.82, brightness: 1.1, saturation: 0.8 },
  Cinematic: { contrast: 1.2, saturation: 0.9, temperature: -0.2, vignette: 0.45, brightness: 0.95 },
  'Teal orange': { contrast: 1.15, saturation: 1.25, hue: -8, temperature: 0.25 },
  Sunset: { temperature: 0.8, saturation: 1.3, hue: -10, brightness: 1.02 },
  Dream: { blur: 0.8, brightness: 1.12, saturation: 1.15, contrast: 0.92 },
  Pop: { saturation: 1.8, contrast: 1.15, brightness: 1.05 },
  Matte: { contrast: 0.88, saturation: 0.85, brightness: 1.06 },
  Retro: { sepia: 0.3, hue: 12, saturation: 1.2, contrast: 1.05, vignette: 0.3 },
  Moody: { brightness: 0.85, contrast: 1.25, saturation: 0.8, temperature: -0.3, vignette: 0.55 },
  Bright: { brightness: 1.2, contrast: 1.05, saturation: 1.1 },
  Sepia: { sepia: 1 },
  Cyber: { hue: 200, saturation: 1.6, contrast: 1.2 },
  Film: { contrast: 1.1, saturation: 0.95, sepia: 0.12, vignette: 0.35, temperature: 0.15 },
  Pastel: { saturation: 0.7, brightness: 1.15, contrast: 0.9 },
  Dramatic: { contrast: 1.45, saturation: 1.1, brightness: 0.92, vignette: 0.5 },
  Frost: { temperature: -0.8, brightness: 1.1, saturation: 0.8 },
  Gold: { temperature: 1, sepia: 0.2, saturation: 1.2 },
  'Black and white': { gray: 1 },
  'High contrast': { contrast: 1.5, saturation: 1.1 },
  'Low contrast': { contrast: 0.75, brightness: 1.05 },
  Faded: { fade: 0.6, saturation: 0.8, contrast: 0.9 },
  Cold: { temperature: -1, saturation: 0.9, contrast: 1.08 },
  Blockbuster: { contrast: 1.25, saturation: 1.1, temperature: -0.15, hue: -6, vignette: 0.3 },
  Horror: { saturation: 0.5, contrast: 1.35, brightness: 0.8, temperature: -0.5, vignette: 0.65 },
  Summer: { temperature: 0.5, saturation: 1.35, brightness: 1.08 },
  Autumn: { temperature: 0.7, sepia: 0.15, saturation: 1.2, hue: -6 },
  Winter: { temperature: -0.7, saturation: 0.85, brightness: 1.08, contrast: 1.05 },
  Portrait: { brightness: 1.06, contrast: 1.04, saturation: 1.05, temperature: 0.15 },
  Food: { saturation: 1.4, contrast: 1.1, temperature: 0.3, brightness: 1.04 },
  Travel: { saturation: 1.3, contrast: 1.12, brightness: 1.03 },
  Night: { brightness: 0.82, contrast: 1.2, temperature: -0.5, saturation: 0.85, vignette: 0.4 },
  Drama: { contrast: 1.5, brightness: 0.88, saturation: 0.9, vignette: 0.55 },
  Neon: { saturation: 1.9, contrast: 1.25, hue: 25, brightness: 0.95 },
  Anime: { saturation: 1.6, contrast: 1.15, brightness: 1.08 },
  Polaroid: { sepia: 0.2, contrast: 0.9, saturation: 1.15, brightness: 1.08, fade: 0.3, vignette: 0.25 },
  Magazine: { contrast: 1.2, saturation: 0.7, brightness: 1.03 },
};

export const TRANSITIONS = ['None', 'Fade', 'Dip to black', 'Dip to white', 'Dip to colour', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Wipe left', 'Wipe right', 'Wipe up', 'Wipe down', 'Push left', 'Push right', 'Zoom in', 'Zoom out', 'Spin', 'Blur', 'Pixelate', 'Circle open', 'Flash', 'Glitch', 'Cross zoom', 'Whip pan', 'Flip', 'Cube', 'Page turn', 'Barn doors', 'Iris', 'Diagonal wipe', 'Clock wipe', 'Checkerboard', 'Blinds', 'Heart', 'Film burn', 'Light leak', 'Ripple', 'Shake', 'Luma fade', 'Mosaic', 'Radial blur'] as const;

export const TEXT_ANIMS = ['none', 'fade', 'pop', 'slide up', 'slide down', 'slide left', 'typewriter', 'bounce', 'zoom', 'blur in', 'letter by letter', 'word by word', 'line by line', 'wipe reveal', 'expand', 'rotate in', 'elastic', 'glitch', 'flip'] as const;

export const FONTS = ['Inter, system-ui, sans-serif', 'Georgia, serif', '"Courier New", monospace', 'Impact, "Arial Black", sans-serif', '"Trebuchet MS", sans-serif', '"Brush Script MT", cursive', '"Comic Sans MS", "Comic Neue", cursive', 'Verdana, sans-serif', '"Times New Roman", serif', '"Palatino Linotype", serif'];

export interface TextPreset { name: string; patch: Record<string, unknown> }
export const TEXT_PRESETS: TextPreset[] = [
  { name: 'Title', patch: { size: 0.09, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.008, bg: '', shadow: true } },
  { name: 'Subtitle', patch: { size: 0.05, bold: false, color: '#ffffff', stroke: '#000000', strokeW: 0.004, bg: 'rgba(0,0,0,0.55)', shadow: false } },
  { name: 'Neon', patch: { size: 0.08, bold: true, color: '#00ffd5', stroke: '#005f50', strokeW: 0.004, bg: '', shadow: true } },
  { name: 'Comic', patch: { size: 0.08, bold: true, color: '#ffe600', stroke: '#000000', strokeW: 0.012, font: 'Impact, "Arial Black", sans-serif', bg: '', shadow: false } },
  { name: 'Elegant', patch: { size: 0.065, bold: false, italic: true, color: '#fdf6e3', stroke: '', strokeW: 0, font: 'Georgia, serif', bg: '', shadow: true } },
  { name: 'Label', patch: { size: 0.05, bold: true, color: '#111111', stroke: '', strokeW: 0, bg: '#ffffff', shadow: false } },
  { name: 'Caption', patch: { size: 0.055, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.01, bg: '', shadow: false } },
  { name: 'Typewriter', patch: { size: 0.05, bold: false, color: '#e8e8e8', font: '"Courier New", monospace', bg: 'rgba(0,0,0,0.6)', anim: 'typewriter' } },
];

const P = (name: string, patch: Record<string, unknown>): TextPreset => ({ name, patch });
const IMPACT = 'Impact, "Arial Black", sans-serif', SERIF = 'Georgia, serif', MONO = '"Courier New", monospace', SANS = 'Inter, system-ui, sans-serif';
TEXT_PRESETS.push(
  P('YouTube title', { size: 0.075, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.012, font: IMPACT, bg: '', shadow: true, upper: true }),
  P('YouTube subtitle', { size: 0.045, bold: true, color: '#ffe600', stroke: '#000000', strokeW: 0.006, bg: '', shadow: true }),
  P('Thumbnail text', { size: 0.12, bold: true, color: '#ffe600', stroke: '#000000', strokeW: 0.02, font: IMPACT, bg: '', shadow: true, upper: true }),
  P('Reels caption', { size: 0.055, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.01, bg: '', shadow: true, anim: 'pop' }),
  P('Story text', { size: 0.06, bold: true, color: '#111111', bg: '#ffffff', stroke: '', strokeW: 0, shadow: false, align: 'center' }),
  P('TikTok caption', { size: 0.058, bold: true, color: '#ffffff', stroke: '#fe2c55', strokeW: 0.008, bg: '', shadow: true, anim: 'pop' }),
  P('Movie title', { size: 0.1, bold: false, color: '#f3e9d2', stroke: '', strokeW: 0, font: SERIF, bg: '', shadow: true, spacing: 0.25, upper: true, anim: 'fade' }),
  P('End credits', { size: 0.04, bold: false, color: '#e8e8e8', stroke: '', strokeW: 0, font: SANS, bg: '', shadow: false, spacing: 0.08, lineHeight: 1.7 }),
  P('Documentary title', { size: 0.06, bold: false, color: '#ffffff', stroke: '', strokeW: 0, font: SERIF, italic: true, bg: '', shadow: true, anim: 'fade' }),
  P('News headline', { size: 0.055, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '#b91c1c', shadow: false, upper: true, align: 'left', anim: 'slide left' }),
  P('News ticker', { size: 0.04, bold: true, color: '#111111', stroke: '', strokeW: 0, bg: '#facc15', shadow: false, align: 'left' }),
  P('Breaking news', { size: 0.07, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '#dc2626', shadow: false, upper: true, spacing: 0.08, anim: 'slide left' }),
  P('Sports score', { size: 0.06, bold: true, color: '#ffffff', stroke: '', strokeW: 0, font: MONO, bg: '#0f172a', shadow: false }),
  P('Gaming overlay', { size: 0.06, bold: true, color: '#22ff88', stroke: '#003d1f', strokeW: 0.006, font: MONO, bg: 'rgba(0,0,0,0.6)', shadow: true, upper: true, anim: 'glitch' }),
  P('Podcast title', { size: 0.055, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '#7c3aed', shadow: false }),
  P('Interview name', { size: 0.045, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: 'rgba(15,23,42,0.85)', shadow: false, align: 'left', anim: 'slide left' }),
  P('Lower third', { size: 0.042, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: 'rgba(37,99,235,0.9)', shadow: false, align: 'left', anim: 'slide left' }),
  P('Corporate title', { size: 0.07, bold: true, color: '#0f172a', stroke: '', strokeW: 0, bg: '', shadow: false, font: SANS, anim: 'fade' }),
  P('Education heading', { size: 0.065, bold: true, color: '#1d4ed8', stroke: '', strokeW: 0, bg: '#ffffff', shadow: false }),
  P('Lyrics', { size: 0.06, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '', shadow: true, anim: 'word by word' }),
  P('Karaoke', { size: 0.065, bold: true, color: '#fde047', stroke: '#1e1b4b', strokeW: 0.01, bg: '', shadow: true, anim: 'letter by letter' }),
  P('Quote', { size: 0.058, bold: false, italic: true, color: '#fdf6e3', stroke: '', strokeW: 0, font: SERIF, bg: '', shadow: true, lineHeight: 1.45, anim: 'fade' }),
  P('Promo ad', { size: 0.09, bold: true, color: '#ffffff', stroke: '#e11d48', strokeW: 0.012, font: IMPACT, bg: '', shadow: true, upper: true, anim: 'pop' }),
  P('Product description', { size: 0.04, bold: false, color: '#111827', stroke: '', strokeW: 0, bg: 'rgba(255,255,255,0.92)', shadow: false, align: 'left' }),
  P('Call to action', { size: 0.055, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '#16a34a', shadow: false, upper: true, anim: 'bounce' }),
  P('Chapter heading', { size: 0.075, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: '', shadow: true, spacing: 0.15, upper: true, anim: 'wipe reveal' }),
  P('Countdown', { size: 0.2, bold: true, color: '#ffffff', stroke: '#000000', strokeW: 0.012, font: IMPACT, bg: '', shadow: true, anim: 'zoom' }),
  P('Location label', { size: 0.04, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: 'rgba(0,0,0,0.55)', shadow: false, upper: true, spacing: 0.12 }),
  P('Date and time', { size: 0.036, bold: false, color: '#ffffff', stroke: '', strokeW: 0, font: MONO, bg: '', shadow: true }),
  P('Username', { size: 0.04, bold: true, color: '#ffffff', stroke: '', strokeW: 0, bg: 'rgba(0,0,0,0.45)', shadow: false }),
  P('Watermark', { size: 0.035, bold: true, color: 'rgba(255,255,255,0.7)', stroke: '', strokeW: 0, bg: '', shadow: true }),
  P('Retro neon', { size: 0.09, bold: true, color: '#ff4fd8', stroke: '#6d28d9', strokeW: 0.01, bg: '', shadow: true, upper: true, spacing: 0.1 }),
  P('Outline only', { size: 0.1, bold: true, color: 'rgba(0,0,0,0)', stroke: '#ffffff', strokeW: 0.01, font: IMPACT, bg: '', shadow: false, upper: true }),
);

export const EMOJI: Record<string, string[]> = {
  Smileys: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 😎 🤓 🥳 😏 😒 😞 😔 😟 😕 🙁 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 👹 👺 🤡 💩 👻 💀 👽 🤖 🎃'.split(' '),
  Gestures: '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐 🖖 👋 🤝 🙏 💪 🙌 👏 🤲 ✍️ 🤳 💅 🫶 🫰 🫡'.split(' '),
  Hearts: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 💋 💌'.split(' '),
  Animals: '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🦋 🐌 🐞 🐢 🐍 🦖 🐙 🦑 🦀 🐠 🐬 🐳 🦈 🐘 🦒 🦓 🐪'.split(' '),
  Food: '🍎 🍊 🍋 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🌽 🌶 🥕 🍞 🧀 🍳 🥞 🍔 🍟 🍕 🌭 🌮 🌯 🍣 🍜 🍩 🍪 🎂 🍰 🍫 🍬 🍭 ☕ 🍵 🍺 🍷 🍸 🥂'.split(' '),
  Activities: '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🎯 ⛳ 🎣 🎮 🎲 🎭 🎨 🎬 🎤 🎧 🎸 🎹 🥁 🎺 🎻 🏆 🥇 🥈 🥉 🏅'.split(' '),
  Travel: '🚗 🚕 🚌 🏎 🚓 🚑 🚒 🚚 🏍 🚲 ✈️ 🚀 🛸 🚁 ⛵ 🚢 🏖 🏝 🏔 🌋 🗻 🏕 🌅 🌄 🌃 🌉 🎡 🎢 🏰 🗼 🗽'.split(' '),
  Symbols: '🔥 ✨ ⭐ 🌟 💫 ⚡ 💥 💯 ✅ ❌ ⚠️ ❓ ❗ 💬 💭 🔔 🎵 🎶 📣 🔊 🔴 🟠 🟡 🟢 🔵 🟣 ⬆️ ⬇️ ⬅️ ➡️ 🔝 🆕 🆒 🆓 🔞 ♻️ 🎉 🎊 🎁 🎈 👑 💎 💰 🌈 ☀️ 🌙 ⛅ ❄️ 🌊'.split(' '),
  Flags: '🇮🇳 🇺🇸 🇬🇧 🇨🇦 🇦🇺 🇩🇪 🇫🇷 🇮🇹 🇪🇸 🇧🇷 🇯🇵 🇰🇷 🇨🇳 🇷🇺 🇲🇽 🇿🇦 🇦🇪 🇸🇦 🇸🇬 🏳️‍🌈 🏁 🚩'.split(' '),
};

/** Built-in vector illustrations, 24x24 SVG paths. */
export const ILLUSTRATIONS: Record<string, { d: string; fill: string; stroke?: string }> = {
  Heart: { d: 'M12 21s-8-5.6-8-11.2C4 6.7 6.2 5 8.4 5c1.5 0 2.9.8 3.6 2 .7-1.2 2.1-2 3.6-2C17.800 5 20 6.700 20 9.800 20 15.400 12 21 12 21z', fill: '#ff3b6b' },
  Star: { d: 'M12 2l2.9 6.3 6.9.8-5.100 4.700 1.400 6.800L12 17.100 5.900 20.600l1.400-6.800L2.200 9.100l6.900-.8z', fill: '#ffd400' },
  Sparkle: { d: 'M12 1l2.2 7.800L22 12l-7.800 2.200L12 23l-2.200-8.800L2 12l7.800-3.200z', fill: '#ffffff' },
  Bolt: { d: 'M13 2L4 14h6l-1 8 9-12h-6z', fill: '#ffe14a' },
  Flame: { d: 'M12 2c1 4 5 6 5 11a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-7 1-10z', fill: '#ff6a00' },
  Drop: { d: 'M12 2s7 7.500 7 12a7 7 0 01-14 0c0-4.500 7-12 7-12z', fill: '#3aa7ff' },
  Cloud: { d: 'M7 18a4 4 0 01-.500-8A6 6 0 0118 9.500 4.300 4.300 0 0117.500 18z', fill: '#ffffff' },
  Sun: { d: 'M12 7a5 5 0 100 10 5 5 0 000-10zM11 1h2v3h-2zM11 20h2v3h-2zM1 11h3v2H1zM20 11h3v2h-3zM4.200 5.600l1.400-1.400 2.100 2.100-1.400 1.400zM16.300 17.700l1.400-1.400 2.100 2.100-1.400 1.400zM4.200 18.400l2.100-2.100 1.400 1.400-2.100 2.100zM16.300 6.300l2.100-2.100 1.400 1.400-2.100 2.100z', fill: '#ffc933' },
  Arrow: { d: 'M3 10h11V5l8 7-8 7v-5H3z', fill: '#ff3b3b' },
  Check: { d: 'M9 16.200L4.800 12l-1.400 1.400L9 19 21 7l-1.400-1.400z', fill: '#2ee66b' },
  Cross: { d: 'M19 6.400L17.600 5 12 10.600 6.400 5 5 6.400 10.600 12 5 17.600 6.400 19 12 13.400 17.600 19 19 17.600 13.400 12z', fill: '#ff3b3b' },
  Burst: { d: 'M12 1l2.500 4.800L19.800 4l-.5 5.600L24 12l-4.700 2.400.5 5.600-5.300-1.800L12 23l-2.500-4.800L4.200 20l.5-5.600L0 12l4.700-2.400L4.200 4l5.300 1.800z', fill: '#ff5ac8' },
  Bubble: { d: 'M4 3h16a2 2 0 012 2v10a2 2 0 01-2 2h-8l-5 4v-4H4a2 2 0 01-2-2V5a2 2 0 012-2z', fill: '#ffffff', stroke: '#222222' },
  Crown: { d: 'M2 19l1-11 5 5 4-8 4 8 5-5 1 11z', fill: '#ffc933' },
  Ribbon: { d: 'M3 7h18v8H3zM6 15l-3 5 5-2 2 3 2-6zM18 15l3 5-5-2-2 3-2-6z', fill: '#e8344f' },
  Circle: { d: 'M12 3a9 9 0 100 18 9 9 0 000-18z', fill: 'rgba(0,0,0,0)', stroke: '#ffffff' },
  Frame: { d: 'M3 3h18v18H3zM6 6v12h12V6z', fill: '#ffffff' },
  Underline: { d: 'M2 15c4-3 6 2 10-1s7 1 10-1l0 2c-3 2-6-2-10 1s-6-2-10 1z', fill: '#ffe600' },
  Music: { d: 'M9 3v12.500A3.500 3.500 0 106 19V8l11-2v7.500a3.500 3.500 0 102.500 3.300V3z', fill: '#b36bff' },
  Play: { d: 'M7 4l13 8-13 8z', fill: '#ffffff' },
  Like: { d: 'M2 10h4v11H2zM8 21V10l4-8c1.500 0 2.500 1 2.500 2.500L14 9h6a2 2 0 012 2.300l-1.300 8A2 2 0 0118.700 21z', fill: '#3b82f6' },
  Bell: { d: 'M12 2a6 6 0 00-6 6v4l-2 3v1h16v-1l-2-3V8a6 6 0 00-6-6zM10 19a2 2 0 004 0z', fill: '#ffc933' },
  Mountain: { d: 'M1 20L9 6l4 7 3-4 7 11z', fill: '#5b7cfa' },
  Palm: { d: 'M11 22V11C8 12 5 11 3 8c3 0 5 0 8 2C10 6 7 5 5 2c4 0 6 2 7 5 1-3 3-5 7-5-2 3-5 4-6 8 3-2 5-2 8-2-2 3-5 4-8 3v11z', fill: '#2ee6a0' },
  Moon: { d: 'M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z', fill: '#ffe9a8' },
  Diamond: { d: 'M6 3h12l4 6-10 13L2 9z', fill: '#6be4ff' },
  Balloon: { d: 'M12 2a6 7 0 00-6 7c0 4 3 7 6 8 3-1 6-4 6-8a6 7 0 00-6-7zM11 17l-1 2h4l-1-2zM12 19c-2 1-1 2 0 3', fill: '#ff4d7e' },
  Cake: { d: 'M11 3h2v3h-2zM3 12a2 2 0 012-2h14a2 2 0 012 2v2H3zM3 15h18v6H3z', fill: '#ffb3d1' },
  Diya: { d: 'M12 2c2 3 3 4 3 6a3 3 0 01-6 0c0-2 1-3 3-6zM2 13h20c0 4-4 7-10 7S2 17 2 13z', fill: '#ff9d1a' },
  Camera: { d: 'M9 4l-2 3H4a2 2 0 00-2 2v9a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2h-3l-2-3zM12 9a4 4 0 110 8 4 4 0 010-8z', fill: '#cfd8e6' },
  Gamepad: { d: 'M7 7h10a5 5 0 015 5v2a3 3 0 01-5.200 2L15 15H9l-1.800 1A3 3 0 012 14v-2a5 5 0 015-5zM6 10v2H4v2h2v2h2v-2h2v-2H8v-2z', fill: '#9b6bff' },
  Leaf: { d: 'M4 20C3 10 9 4 21 3c0 12-6 18-14 17-1 0-2-1-3 0z', fill: '#4ade80' },
  Wave: { d: 'M2 14c3-4 5-4 8 0s5 4 8 0l4 3c-3 4-5 4-8 0s-5-4-8 0z', fill: '#38bdf8' },
  Planet: { d: 'M12 6a6 6 0 100 12 6 6 0 000-12zM1 17c0-3 5-6 11-6M23 7c0 3-5 6-11 6', fill: '#f59e0b', stroke: '#fde68a' },
  Rose: { d: 'M12 3c3 0 5 2 5 5 0 2-1 3-2 4-1 1-1 3-1 4v6h-4v-6c0-1 0-3-1-4-1-1-2-2-2-4 0-3 2-5 5-5z', fill: '#fb7185' },
  Trophy: { d: 'M7 3h10v5a5 5 0 01-10 0zM3 4h4v3a3 3 0 01-3-3zM17 4h4a3 3 0 01-3 3zM11 13h2v4h3v3H8v-3h3z', fill: '#fbbf24' },
  Rocket: { d: 'M12 2c4 3 5 8 4 13H8c-1-5 0-10 4-13zM8 15l-4 4 1 3 4-2zM16 15l4 4-1 3-4-2zM12 8a1.500 1.500 0 100 3 1.500 1.500 0 000-3z', fill: '#e2e8f0' },
  Eye: { d: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z', fill: '#ffffff' },
};

export const BLENDS: [string, string][] = [['normal', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['lighter', 'Add'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Colour'], ['luminosity', 'Luminosity']];
export type ShapeName = (typeof SHAPES)[number];
export const SHAPES = ['rect', 'rounded', 'circle', 'oval', 'triangle', 'right triangle', 'pentagon', 'hexagon', 'octagon', 'diamond', 'star', 'star 6', 'heart', 'crescent', 'cross', 'plus', 'arrow right', 'arrow up', 'chevron', 'parallelogram', 'trapezoid', 'speech bubble', 'badge', 'ribbon', 'ticket', 'frame', 'burst'] as const;
export const ANIMS_IN = ['None', 'Fade', 'Fade from black', 'Fade from white', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Fly in', 'Zoom in', 'Zoom out', 'Pop', 'Bounce', 'Elastic', 'Flip', 'Flip vertical', 'Spin', 'Rotate in', 'Expand', 'Stretch', 'Unfold', 'Skew in', 'Wipe reveal', 'Wipe down reveal', 'Circle reveal', 'Blur', 'Glitch reveal', 'Light sweep', 'Whip', 'Tumble', 'Rise', 'Drop', 'Swing', 'Shake'] as const;
export const ANIMS_OUT = ['None', 'Fade', 'Fade to black', 'Fade to white', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Fly out', 'Zoom in', 'Zoom out', 'Shrink', 'Collapse', 'Spin', 'Rotate out', 'Flip', 'Flip vertical', 'Blur', 'Glitch out', 'Dissolve', 'Wipe out', 'Circle close', 'Drop down', 'Fall', 'Scatter', 'Light flash', 'Whip'] as const;
export const ANIMS_LOOP = ['None', 'Pulse', 'Breathe', 'Float', 'Wave', 'Wobble', 'Spin', 'Shake', 'Heartbeat', 'Swing', 'Pendulum', 'Bounce', 'Flicker', 'Neon flicker', 'Glow pulse', 'Shimmer', 'Colour cycle', 'Sway 3D', 'Jelly', 'Drift', 'Tilt', 'Orbit'] as const;
export const FX_LIST = ['RGB split', 'Glitch', 'VHS', 'Film grain', 'Glow', 'Shake', 'Pulse zoom', 'Mirror', 'Pixelate', 'Flash', 'Scanlines', 'Duotone', 'Blur', 'Sharpen', 'Vignette', 'Invert', 'Posterize', 'Halftone', 'Chromatic edge', 'Light leak', 'Bloom', 'Lens flare', 'Zoom blur', 'Wave', 'Ripple', 'Kaleidoscope', 'Mirror vertical', 'Tilt shift', 'Old film', 'Edge glow', 'Emboss', 'Sketch', 'Cartoon', 'Snow', 'Rain', 'Dust', 'Stutter'] as const;
