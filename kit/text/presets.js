// presets.js — preset phụ đề + bộ chữ đồ họa của M4 (đặc tả: _research/fonts_text/FONTS_TEXT_RESEARCH.md mục B.5).
// Mọi cỡ / khoảng cách là đơn vị u (px khung 1080×1920). Chọn: project.json "text": { "preset": "science_pro_de",
// "style": { …ghi đè từng thông số, trộn sâu… } }; một cảnh / mục timeline có thể đổi preset qua config.text / params.text.
// Hàm chuyển động ở đây là hàm THUẦN của khoảng thời gian (không trạng thái).

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const easeOutCubic = (k) => 1 - Math.pow(1 - clamp(k), 3);
export const easeOutQuart = (k) => 1 - Math.pow(1 - clamp(k), 4);
export const easeOutQuint = (k) => 1 - Math.pow(1 - clamp(k), 5);
export const easeInQuad = (k) => clamp(k) * clamp(k);
export const EASE = { cubic: easeOutCubic, quart: easeOutQuart, quint: easeOutQuint };

// Lò xo tắt dần giải tích (dưới tới hạn, 0 < zeta < 1): 0 lúc dt ≤ 0, tiến về 1, vọt lố exp(−ζπ/√(1−ζ²)).
export function spring(dt, w0 = 42, zeta = 0.68) {
  if (!(dt > 0)) return 0;
  const env = Math.exp(-zeta * w0 * dt);
  if (env < 1e-5) return 1;
  const wd = w0 * Math.sqrt(1 - zeta * zeta);
  return 1 - env * (Math.cos(wd * dt) + ((zeta * w0) / wd) * Math.sin(wd * dt));
}
// đi từ a tới b theo lò xo
export const springFromTo = (dt, a, b, w0, zeta) => a + (b - a) * spring(dt, w0, zeta);

const DEG = Math.PI / 180;

// ---------- preset phụ đề ----------
export const PRESETS = {
  science_pro_de: {
    name: 'science_pro_de', family: 'archivo', weight: 900,
    wdth: [92, 75], groupMinWdth: 84,       // thẻ nhiều từ được co wdth tới 84 trước khi tách; từ đơn dài co tới 75
    sizeU: 78, minU: 64, fitSizeU: 78,
    x: 507, y: 1267, letterSpacingU: -0.5,
    maxChars: 20, maxWords: 3, minDur: 0.30,
    strokeU: 7, shadow: { type: 'hard', dxU: 4, dyU: 6, color: 'rgba(11,18,32,0.92)' },
    pendingAlpha: 0.72,
    active: { type: 'spring', peak: 0.07, w0: 42, zeta: 0.68, outDur: 5 / 60 },
    key: { type: 'block', radU: 17, padU: 16, h: 1.2, rot: -1.2 * DEG, borderU: 3, pop: { from: 0.84, w0: 60, zeta: 0.42 } },   // vọt ≈ 1,04
    cardIn: { dur: 5 / 60, s0: 0.94, dyU: 10, alpha: true, ease: 'cubic' }, cardOut: 5 / 60, cutAdjacent: true,
  },
  sliding_pill_clean: {
    name: 'sliding_pill_clean', family: 'rubik', weight: 850,
    wdth: null, groupMinWdth: null,
    sizeU: 76, minU: 62, fitSizeU: 70,      // không có trục wdth: thẻ nhiều từ co cỡ tới 70 trước khi tách
    x: 507, y: 1250, letterSpacingU: -0.8,
    maxChars: 18, maxWords: 3, minDur: 0.30,
    strokeU: 3, shadow: { type: 'none' },
    bar: { fill: 'rgba(11,18,32,0.78)', radU: 22, padXU: 30, h: 1.5, shadow: { color: 'rgba(4,12,28,0.40)', blurU: 18, dyU: 6 } },
    pendingAlpha: 0.80,
    active: { type: 'pill', dur: 0.09, ease: 'quint', padXU: 12, h: 1.16, radU: 18, normal: 'rgba(255,255,255,0.18)', popDur: 5 / 60, popFrom: 0.9 },
    key: { type: 'pill' },
    cardIn: { dur: 6 / 60, s0: 1, dyU: 8, alpha: true, ease: 'quart' }, cardOut: 5 / 60, cutAdjacent: true,
  },
  kinetic_impact_de: {
    name: 'kinetic_impact_de', family: 'robotoflex', weight: 800,
    wdth: [95, 75], groupMinWdth: 83,
    sizeU: 78, minU: 64, fitSizeU: 78,
    x: 507, y: 1267, letterSpacingU: 0,
    maxChars: 20, maxWords: 3, minDur: 0.28,
    strokeU: 7.5, shadow: { type: 'hard', dxU: 5, dyU: 8, color: '#0B1220' },
    pendingAlpha: 0.68,
    active: { type: 'grad', liftU: 4, liftDur: 4 / 60 },   // GRAD −40 (chờ) / +150 (đang đọc) / 0 (đã đọc): bề rộng không đổi
    key: { type: 'color', colors: { accentKey: '#FDE047', accentKey2: '#FF4D4D' }, pop: { from: 1.10, w0: 40, zeta: 0.75 } },
    impact: { ampU: 8, decay: 25, freq: 90, dur: 0.15 },   // rung tắt dần ở thẻ có "impact": true (điểm xoay chiều "Aber…")
    cardIn: { dur: 4 / 60, spring: { from: 0.90, w0: 52, zeta: 0.42 } }, cardOut: 0, cutAdjacent: true,
  },
  classic: {   // M4 0.1.0 (Montserrat): giữ cho dự án cũ muốn y như trước
    name: 'classic', family: 'montserrat', weight: 900,
    wdth: null, groupMinWdth: null,
    sizeU: 78, minU: 60, fitSizeU: 72,
    x: 507, y: 1267, letterSpacingU: 0,
    maxChars: 18, maxWords: 3, minDur: 0.30,
    strokeU: 7, shadow: { type: 'soft', blurU: 16, dyU: 5, color: 'rgba(11,18,32,0.5)' },
    pendingAlpha: 0.72,
    active: { type: 'scale', peak: 0.06, dur: 5 / 60 },
    key: { type: 'block', radU: 17, padU: 15.6, h: 1.22, rot: -0.02, borderU: 3, pop: { from: 0.82, ease: true, dur: 4 / 60 }, softShadow: true },
    cardIn: { dur: 5 / 60, s0: 0.94, dyU: 10, alpha: true, ease: 'cubic' }, cardOut: 5 / 60, cutAdjacent: true,
    graphics: 'classic',
  },
};
export const DEFAULT_PRESET = 'science_pro_de';

// ---------- bộ chữ đồ họa (B.5 mục 2) ----------
export const GRAPHICS = {
  title: {
    family: 'bricolage', weight: 800, wdth: [95, 75], sizeU: 92, minU: 68, kickerU: 60, mainU: 96, lineHeight: 1.14,
    kickerLetterSpacingU: 0.4, kickerStrokeU: 5, tierGapU: 14,   // viền tầng trên 10 px tổng (5 mỗi bên); khoảng hở mực hai tầng ≥ 14
    letterSpacingU: -1.5, strokeU: 8, shadow: { dxU: 5, dyU: 7, color: '#0B1220' }, y: 490,
    key: { radU: 18, padU: 18, h: 1.16, rot: -1.5 * DEG, borderU: 3.5, delay: 2 / 60 },
    in: { dur: 6 / 60, from: 0.88, w0: 40, zeta: 0.72 }, out: 6 / 60,
    kickerIn: { dur: 6 / 60, dyU: 16 }, mainIn: { delay: 3 / 60, from: 0.86, w0: 48, zeta: 0.5 },
  },
  label: {
    family: 'archivo', weight: 700, wdth: 88, sizeU: 46, minU: 44, padXU: 26, hU: 66, radU: 14, letterSpacingU: 0.3,
    fill: 'rgba(11,18,32,0.90)', border: 'rgba(255,255,255,0.28)', barU: 6,
  },
  counter: {
    family: 'spacegrotesk', numU: 96, unitU: 52, labelU: 38, padU: 28, radU: 22, minWU: 360, x: 540, y: 460,   // số + đơn vị: Space Grotesk tnum; nhãn phụ: Archivo 700 wdth 88
    fill: 'rgba(11,18,32,0.88)', border: 'rgba(159,230,255,0.35)', num: '#FDE047', unit: '#9FE6FF', label: '#FFFFFF',
    in: 0.12, out: 0.12, countDur: 0.8,
  },
  compare: {
    family: 'spacegrotesk', valueU: 60, unitU: 36, labelU: 38, noteU: 34, padU: 24, radU: 20, x: [300, 780], y: 460, gapU: 48,
    fill: 'rgba(11,18,32,0.90)', barU: 6, left: '#9FE6FF', right: '#FB7185', valueL: '#FFFFFF', valueR: '#FDE047', unit: '#9FE6FF',
    in: 0.12, delayRight: 0.18, pop: { from: 0.90, w0: 46, zeta: 0.55 }, countDur: 0.8,
  },
  steps: {
    family: 'archivo', weight: 800, wdth: 84, sizeU: 34, letterSpacingU: 1.5, hU: 56, padXU: 30, y: 340,
    fill: 'rgba(11,18,32,0.84)', bar: '#FDE047', barU: 4, flipDur: 0.1, flipU: 18, barDur: 0.3, in: 0.12, out: 0.12,
  },
  alert: {
    family: 'archivo', wdth: 88, weight: 900, sizeU: 50, y: 390, padXU: 28, hU: 84,
    fill: 'rgba(127,29,29,0.92)', border: '#FF4D4D', borderU: 3, icon: '#FDE047', text: '#FFFFFF',
    in: 4 / 60, out: 0.1, pulseHz: 2.5, maxHz: 3,
  },
};

// trộn sâu (đối tượng thuần; mảng và giá trị khác thay thế nguyên)
export function deepMerge(a, b) {
  if (b == null) return a;
  if (typeof b !== "object" || Array.isArray(b)) return b;
  const o = { ...(a && typeof a === 'object' && !Array.isArray(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(o[k], v) : v;
  return o;
}

// "science_pro_de" | { name, …ghi đè } (+ style ghi đè) → preset đầy đủ
export function resolvePreset(spec, style = null, warn = null) {
  let name = DEFAULT_PRESET, over = null;
  if (typeof spec === 'string') name = spec;
  else if (spec && typeof spec === 'object') { name = spec.name || spec.preset || DEFAULT_PRESET; over = { ...spec }; delete over.name; delete over.preset; }
  if (!PRESETS[name]) { warn?.(`preset_${name}`, `preset phụ đề "${name}" không có — dùng ${DEFAULT_PRESET}. Có: ${Object.keys(PRESETS).join(', ')}`); name = DEFAULT_PRESET; }
  return deepMerge(deepMerge(PRESETS[name], over), style);
}

export default { PRESETS, GRAPHICS, DEFAULT_PRESET, resolvePreset, spring, springFromTo, deepMerge };
