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
};

export const TRANSITIONS = ['None', 'Fade', 'Dip to black', 'Dip to white', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Wipe left', 'Wipe right', 'Wipe up', 'Wipe down', 'Zoom in', 'Zoom out', 'Spin', 'Blur', 'Pixelate', 'Circle open', 'Push left', 'Push right', 'Flash', 'Glitch'] as const;

export const TEXT_ANIMS = ['none', 'fade', 'pop', 'slide up', 'slide down', 'slide left', 'typewriter', 'bounce', 'zoom', 'blur in'] as const;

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
  Eye: { d: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 110-8 4 4 0 010 8z', fill: '#ffffff' },
};

export const BLENDS: [string, string][] = [['normal', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['hard-light', 'Hard light'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['lighter', 'Add'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Colour'], ['luminosity', 'Luminosity']];
export const SHAPES = ['rect', 'rounded', 'circle', 'heart', 'star', 'triangle', 'hexagon', 'diamond'] as const;
export const ANIMS_IN = ['None', 'Fade', 'Zoom in', 'Zoom out', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Spin', 'Pop', 'Bounce', 'Flip', 'Rise', 'Drop', 'Blur', 'Swing', 'Shake'] as const;
export const ANIMS_OUT = ['None', 'Fade', 'Zoom in', 'Zoom out', 'Slide left', 'Slide right', 'Slide up', 'Slide down', 'Spin', 'Shrink', 'Flip', 'Fall', 'Blur'] as const;
export const ANIMS_LOOP = ['None', 'Pulse', 'Float', 'Wobble', 'Spin', 'Shake', 'Heartbeat', 'Swing', 'Flicker'] as const;
export const FX_LIST = ['RGB split', 'Glitch', 'VHS', 'Film grain', 'Glow', 'Shake', 'Pulse zoom', 'Mirror', 'Pixelate', 'Flash', 'Scanlines', 'Duotone'] as const;
