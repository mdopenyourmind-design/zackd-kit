// util.js — hàm thuần dùng chung: số học, easing, nội suy đơn điệu, ngẫu nhiên CÓ SEED, noise có seed, canvas 2D tất định.
// Không phụ thuộc THREE, chạy được trong node. Mọi giá trị "ngẫu nhiên" của kit phải đi qua rng()/createNoise() ở đây.

// ---------- số học ----------
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const invLerp = (a, b, x) => (b === a ? 0 : (x - a) / (b - a));
export const remap = (x, a0, a1, b0, b1, clamped = true) => {
  const k = invLerp(a0, a1, x);
  return lerp(b0, b1, clamped ? clamp(k) : k);
};
export const smoothstep = (e0, e1, x) => { const k = clamp(invLerp(e0, e1, x)); return k * k * (3 - 2 * k); };
export const smootherstep = (e0, e1, x) => { const k = clamp(invLerp(e0, e1, x)); return k * k * k * (k * (k * 6 - 15) + 10); };
export const fract = (x) => x - Math.floor(x);
export const mod = (x, m) => ((x % m) + m) % m;
export const deg = Math.PI / 180;
// Cửa sổ 0→1→0: lên trong [a, a+fadeIn], xuống trong [b-fadeOut, b] (tiện cho bật/tắt theo t).
export const window01 = (t, a, b, fadeIn = 0.2, fadeOut = fadeIn) =>
  Math.min(fadeIn > 0 ? clamp((t - a) / fadeIn) : t >= a ? 1 : 0, fadeOut > 0 ? clamp((b - t) / fadeOut) : t <= b ? 1 : 0);

// ---------- easing: f(k) với k ∈ [0,1] ----------
const c1 = 1.70158, c3 = c1 + 1;
export const ease = Object.freeze({
  linear: (k) => k,
  inQuad: (k) => k * k, outQuad: (k) => 1 - (1 - k) * (1 - k),
  inOutQuad: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2),
  inCubic: (k) => k * k * k, outCubic: (k) => 1 - Math.pow(1 - k, 3),
  inOutCubic: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  inQuart: (k) => k * k * k * k, outQuart: (k) => 1 - Math.pow(1 - k, 4),
  inOutQuart: (k) => (k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2),
  inSine: (k) => 1 - Math.cos((k * Math.PI) / 2), outSine: (k) => Math.sin((k * Math.PI) / 2),
  inOutSine: (k) => -(Math.cos(Math.PI * k) - 1) / 2,
  inExpo: (k) => (k <= 0 ? 0 : Math.pow(2, 10 * k - 10)), outExpo: (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  inOutExpo: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? Math.pow(2, 20 * k - 10) / 2 : (2 - Math.pow(2, -20 * k + 10)) / 2),
  outBack: (k) => 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2),
  inOutBack: (k) => { const c2 = c1 * 1.525; return k < 0.5 ? (Math.pow(2 * k, 2) * ((c2 + 1) * 2 * k - c2)) / 2 : (Math.pow(2 * k - 2, 2) * ((c2 + 1) * (k * 2 - 2) + c2) + 2) / 2; },
  smooth: (k) => k * k * (3 - 2 * k),
  smoother: (k) => k * k * k * (k * (k * 6 - 15) + 10),
});
// Lấy easing theo tên (chuỗi trong dữ liệu cảnh) hoặc trả lại hàm nếu đã là hàm.
export const getEase = (e) => (typeof e === 'function' ? e : ease[e] || ease.linear);
// Tween một đoạn: giá trị tại t của chuyển từ a (lúc t0) tới b (lúc t1) với easing e. Ngoài đoạn thì giữ hai đầu.
export const tween = (t, t0, t1, a, b, e = 'inOutCubic') => lerp(a, b, getEase(e)(clamp(invLerp(t0, t1, t))));

// ---------- nội suy đơn điệu (Fritsch–Carlson): không vọt lố giữa các mốc ----------
// monotone([t0,t1,...], [v0,v1,...]) → f(t); ngoài dải thì giữ giá trị hai đầu.
export function monotone(xs, ys) {
  const n = xs.length;
  if (n !== ys.length || n === 0) throw new Error('monotone: xs và ys phải cùng độ dài > 0');
  if (n === 1) return () => ys[0];
  for (let i = 1; i < n; i++) if (!(xs[i] > xs[i - 1])) throw new Error('monotone: xs phải tăng dần');
  const d = new Array(n - 1), m = new Array(n);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    const h = xs[hi] - xs[lo], k = (x - xs[lo]) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * ys[lo] + (k3 - 2 * k2 + k) * h * m[lo] + (-2 * k3 + 3 * k2) * ys[hi] + (k3 - k2) * h * m[hi];
  };
}
// Nội suy đơn điệu cho mảng vector: keys = [[t, [x,y,z]], ...] → f(t) trả mảng mới.
export function monotoneVec(keys) {
  const xs = keys.map((k) => k[0]), dim = keys[0][1].length;
  const fs = Array.from({ length: dim }, (_, j) => monotone(xs, keys.map((k) => k[1][j])));
  return (t) => fs.map((f) => f(t));
}

// ---------- ngẫu nhiên có seed ----------
// Băm chuỗi → số nguyên 32 bit (FNV-1a), để seed có thể là tên ("vessel-3").
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const seedOf = (seed) => (typeof seed === 'string' ? hashString(seed) : (Number(seed) >>> 0) || 0);
// mulberry32: hàm sinh số thô, trả số trong [0,1).
export function mulberry32(seed) {
  let a = seedOf(seed);
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// rng(seed): bộ sinh tiện dụng. CHỈ gọi khi dựng (setup) hoặc tạo lại từ seed trong update — không giữ qua các khung.
export function rng(seed = 1) {
  const next = mulberry32(seed);
  const r = {
    next,                                              // [0,1)
    float: (a = 0, b = 1) => a + (b - a) * next(),
    range: (a, b) => a + (b - a) * next(),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)), // số nguyên trong [a, b]
    sign: () => (next() < 0.5 ? -1 : 1),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    gauss: (mean = 0, sd = 1) => { let u1 = next(); if (u1 < 1e-12) u1 = 1e-12; return mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * next()); },
    shuffle: (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    onSphere: () => { const z = 2 * next() - 1, a = 2 * Math.PI * next(), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; },
  };
  return r;
}
// Số giả ngẫu nhiên không trạng thái cho chỉ số i (tiện trong update: hash01(seed, i) luôn cùng kết quả).
export function hash01(seed, i = 0, j = 0) {
  let h = Math.imul(seedOf(seed) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i | 0, 0xc2b2ae35) ^ Math.imul(j | 0, 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------- noise gradient có seed (Perlin cải tiến), giá trị ~[-1, 1] ----------
export function createNoise(seed = 1) {
  const r = mulberry32(seed), p = new Uint8Array(512), perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const g1 = (h, x) => ((h & 1) ? -x : x) * (1 + (h & 7) / 8);
  const g2 = (h, x, y) => { const k = h & 7, u = k < 4 ? x : y, v = k < 4 ? y : x; return ((k & 1) ? -u : u) + ((k & 2) ? -2 * v : 2 * v) * 0.5; };
  const g3 = (h, x, y, z) => { const k = h & 15, u = k < 8 ? x : y, v = k < 4 ? y : k === 12 || k === 14 ? x : z; return ((k & 1) ? -u : u) + ((k & 2) ? -v : v); };
  function noise1(x) {
    const X = Math.floor(x) & 255; x -= Math.floor(x);
    return lerp(g1(p[X], x), g1(p[X + 1], x - 1), fade(x)) * 0.5;
  }
  function noise2(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y), A = p[X] + Y, B = p[X + 1] + Y;
    return lerp(lerp(g2(p[A], x, y), g2(p[B], x - 1, y), u), lerp(g2(p[A + 1], x, y - 1), g2(p[B + 1], x - 1, y - 1), u), v) * 0.7;
  }
  function noise3(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
    return lerp(
      lerp(lerp(g3(p[AA], x, y, z), g3(p[BA], x - 1, y, z), u), lerp(g3(p[AB], x, y - 1, z), g3(p[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(g3(p[AA + 1], x, y, z - 1), g3(p[BA + 1], x - 1, y, z - 1), u), lerp(g3(p[AB + 1], x, y - 1, z - 1), g3(p[BB + 1], x - 1, y - 1, z - 1), u), v),
      w) * 0.9;
  }
  const fbm = (fn) => (...a) => {
    const oct = 5; let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += amp * fn(...a.map((v) => v * f)); n += amp; amp *= 0.5; f *= 2.03; }
    return s / n;
  };
  return { noise1, noise2, noise3, fbm1: fbm(noise1), fbm2: fbm(noise2), fbm3: fbm(noise3) };
}

// ---------- canvas 2D tất định ----------
// Canvas tăng tốc GPU lệch ±1 LSB giữa các lần nạp trang → luôn tạo với willReadFrequently (raster phần mềm).
export function makeCanvas(w, h) {
  if (typeof document === 'undefined') throw new Error('makeCanvas: chỉ chạy trong trình duyệt');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  const g = canvas.getContext('2d', { willReadFrequently: true, alpha: true });
  return { canvas, g, ctx: g };
}

// Chuỗi màu hex → [r,g,b] 0..1 (sRGB, chưa tuyến tính hóa).
export function hexToRgb(hex) {
  const s = hex.replace('#', ''), v = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
