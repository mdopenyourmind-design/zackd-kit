// kit/audio/synth.mjs — M15 Zack D. NGUỒN GỐC: chép nguyên từ D:\kit\KURZGESAGT STYLE\tools\audio\synth.mjs (R5 2026-11-23),
// chỉ đổi dòng đầu này. Không sửa thuật toán: mọi file khác của kit/audio dựa vào đây.
// zero-dependency deterministic DSP for the STUDIO audio kit (Node >= 22).
// Everything is a pure function of its arguments: no Math.random, no Date. Randomness = seeded mulberry32 (rng(seed)).
// Mono signals are Float32Array at SR (48 kHz); stereo = { L, R }.
//   osc(type,freq,dur,o) sine|tri|saw|square|pulse (polyBLEP band-limited saw/pulse, tri = leaky-integrated BLEP square)
//   noise(n,r,color) white|pink|brown · env.* ADSR / exp / ramp · biquad(x,type,f,Q,gainDb) with swept f (number|fn(t)|array)
//   fm(...) 2-op FM · additive(...) partials · pluck(...) Karplus-Strong · pingpong(st,...) · reverb(st,...) 8-line FDN
//   softclip · limiter(st,{ceilDb,laMs,relMs}) look-ahead with 4x inter-sample peak estimate · stereo helpers.
export const SR = 48000;
const TAU = Math.PI * 2;

/* ---------- seeds ---------- */
export function hashStr(s) {                       // FNV-1a 32 bit
  let h = 0x811c9dc5; s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
export function rng(seed) {                         // mulberry32 -> () => [0,1)
  let a = (typeof seed === 'number' ? seed : hashStr(seed)) >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const derive = (seed, ...k) => hashStr(String(seed) + '|' + k.join('|'));
export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const dbToLin = (d) => Math.pow(10, d / 20);
export const linToDb = (g) => 20 * Math.log10(Math.max(1e-12, g));
export const ns = (sec) => Math.max(0, Math.round(sec * SR));
export const zeros = (n) => new Float32Array(Math.max(0, n | 0));
export const stereo = (n) => ({ L: zeros(n), R: zeros(n) });

/* ---------- value helpers: freq/param as number | function(t) | Float32Array ---------- */
function param(p, n) {
  if (typeof p === 'number') return null;
  if (typeof p === 'function') { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = p(i / SR); return a; }
  return p;
}
const pv = (p, arr, i) => (arr ? arr[Math.min(i, arr.length - 1)] : p);

/* ---------- oscillators ---------- */
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
export function osc(type, freq, dur, o = {}) {
  const n = typeof dur === 'number' && dur < 1e5 && !Number.isInteger(o.n) ? ns(dur) : o.n;
  const out = zeros(n), fa = param(freq, n), pw = o.pw ?? 0.5, pwa = param(pw, n);
  let ph = o.phase || 0, tri = 0;
  for (let i = 0; i < n; i++) {
    const f = pv(freq, fa, i), dt = Math.min(0.49, Math.abs(f) / SR);
    let v;
    switch (type) {
      case 'sine': v = Math.sin(TAU * ph); break;
      case 'saw': v = 2 * ph - 1 - blep(ph, dt); break;
      case 'square': case 'pulse': case 'tri': {
        const w = type === 'square' || type === 'tri' ? 0.5 : pv(pw, pwa, i);
        v = ph < w ? 1 : -1; v += blep(ph, dt); v -= blep((ph + 1 - w) % 1, dt);
        if (type === 'tri') { tri = 0.9995 * tri + 4 * dt * v; v = tri; }
        break;
      }
      default: v = Math.sin(TAU * ph);
    }
    out[i] = v;
    ph += f / SR; ph -= Math.floor(ph);
  }
  return out;
}

/* ---------- noise ---------- */
export function noise(n, r, color = 'white') {
  const out = zeros(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (color === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    } else if (color === 'brown') { br = (br + 0.02 * w) / 1.02; out[i] = br * 3.5; }
    else out[i] = w;
  }
  return out;
}

/* ---------- envelopes ---------- */
export const env = {
  /** attack/decay/release in s, sustain level, hold = time at sustain before release */
  adsr(n, a, d, s, r, hold = 0) {
    const out = zeros(n), A = ns(a), D = ns(d), H = ns(hold), R = Math.max(1, ns(r));
    for (let i = 0; i < n; i++) {
      let v;
      if (i < A) v = i / Math.max(1, A);
      else if (i < A + D) v = 1 - (1 - s) * ((i - A) / Math.max(1, D));
      else if (i < A + D + H) v = s;
      else { const k = (i - A - D - H) / R; v = k >= 1 ? 0 : s * (1 - k) * (1 - k); }
      out[i] = v;
    }
    return out;
  },
  /** linear attack then exponential decay with time constant tau */
  exp(n, a, tau) {
    const out = zeros(n), A = Math.max(1, ns(a)), k = Math.exp(-1 / (tau * SR));
    let v = 1;
    for (let i = 0; i < n; i++) { if (i < A) out[i] = i / A; else { out[i] = v; v *= k; } }
    return out;
  },
  /** piecewise linear [[t, v], ...] */
  ramp(n, pts) {
    const out = zeros(n); let j = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      while (j < pts.length - 2 && t > pts[j + 1][0]) j++;
      const [t0, v0] = pts[j], [t1, v1] = pts[Math.min(j + 1, pts.length - 1)];
      out[i] = t <= t0 ? v0 : t >= t1 ? v1 : v0 + (v1 - v0) * (t - t0) / (t1 - t0);
    }
    return out;
  },
};
export function mul(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) a[i] *= b[i]; for (let i = n; i < a.length; i++) a[i] = 0; return a; }
export function gain(a, g) { for (let i = 0; i < a.length; i++) a[i] *= g; return a; }
export function mix(...xs) {
  const n = Math.max(...xs.map((x) => x[0].length)), out = zeros(n);
  for (const [x, g] of xs) for (let i = 0; i < x.length; i++) out[i] += x[i] * (g ?? 1);
  return out;
}
export function fadeEdges(a, inS = 0.002, outS = 0.004) {
  const A = ns(inS), B = ns(outS), n = a.length;
  for (let i = 0; i < A && i < n; i++) a[i] *= i / A;
  for (let i = 0; i < B && i < n; i++) a[n - 1 - i] *= i / B;
  return a;
}

/* ---------- biquad (RBJ cookbook), swept cutoff recomputed every 16 samples ---------- */
function coeffs(type, f, Q, g) {
  f = Math.min(SR * 0.45, Math.max(10, f));
  const w = TAU * f / SR, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * Q), A = Math.pow(10, (g || 0) / 40);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lp': b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'hp': b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'notch': b0 = 1; b1 = -2 * cs; b2 = 1; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break;
    case 'peak': b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; break;
    case 'lowshelf': { const s = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) - (A - 1) * cs + s); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - s);
      a0 = (A + 1) + (A - 1) * cs + s; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - s; break; }
    case 'highshelf': { const s = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) + (A - 1) * cs + s); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - s);
      a0 = (A + 1) - (A - 1) * cs + s; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - s; break; }
    default: throw new Error('biquad type ' + type);
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
/** filter mono x (in place unless o.copy) */
export function biquad(x, type, f, Q = 0.707, gDb = 0, o = {}) {
  const y = o.copy ? new Float32Array(x) : x, n = y.length, fa = param(f, n);
  let c = coeffs(type, pv(f, fa, 0), Q, gDb), z1 = 0, z2 = 0;
  for (let i = 0; i < n; i++) {
    if (fa && (i & 15) === 0) c = coeffs(type, fa[i], Q, gDb);
    const v = y[i], out = c[0] * v + z1;
    z1 = c[1] * v - c[3] * out + z2; z2 = c[2] * v - c[4] * out;
    y[i] = out;
  }
  return y;
}
export const lp = (x, f, Q) => biquad(x, 'lp', f, Q);
export const hp = (x, f, Q) => biquad(x, 'hp', f, Q);
export const bp = (x, f, Q) => biquad(x, 'bp', f, Q);
export function onePoleLP(x, f) { const k = 1 - Math.exp(-TAU * f / SR); let s = 0; for (let i = 0; i < x.length; i++) { s += k * (x[i] - s); x[i] = s; } return x; }

/* ---------- voices ---------- */
/** 2-op FM: carrier fc (num|fn|array), modulator = fc*ratio, index (num|fn(t)|array) */
export function fm(dur, fc, ratio, index, o = {}) {
  const n = ns(dur), out = zeros(n), fa = param(fc, n), ia = param(index, n);
  let pc = 0, pm = 0; const fb = o.feedback || 0; let last = 0;
  for (let i = 0; i < n; i++) {
    const f = pv(fc, fa, i), I = pv(index, ia, i);
    const m = Math.sin(TAU * pm + fb * last); last = m;
    out[i] = Math.sin(TAU * pc + I * m);
    pc += f / SR; pm += f * ratio / SR; pc -= Math.floor(pc); pm -= Math.floor(pm);
  }
  return out;
}
/** additive: partials [[ratio, amp, tau]] each decaying exp(-t/tau) */
export function additive(dur, f0, partials, o = {}) {
  const n = ns(dur), out = zeros(n);
  for (const [ratio, amp, tau] of partials) {
    const f = f0 * ratio; if (f >= SR * 0.45) continue;
    const k = Math.exp(-1 / ((tau || 1e9) * SR)), dph = f / SR; let v = amp, ph = o.phase || 0;
    for (let i = 0; i < n; i++) { out[i] += v * Math.sin(TAU * ph); ph += dph; if (ph >= 1) ph -= 1; v *= k; }
  }
  return out;
}
/** Karplus-Strong pluck; decay = loop gain (0.98..0.9995), bright 0..1 (excitation colour + loop filter) */
export function pluck(dur, f, r, o = {}) {
  const n = ns(dur), out = zeros(n), bright = o.bright ?? 0.5, decay = o.decay ?? 0.996;
  const P = SR / Math.max(20, f), L = Math.floor(P), frac = P - L, size = L + 2;
  const buf = new Float32Array(size);
  let lpS = 0; const kx = 0.2 + 0.8 * bright;
  for (let i = 0; i < size; i++) { const w = r() * 2 - 1; lpS += kx * (w - lpS); buf[i] = lpS; }
  let mean = 0; for (let i = 0; i < size; i++) mean += buf[i]; mean /= size; for (let i = 0; i < size; i++) buf[i] -= mean;
  const s = 0.5 + 0.45 * (1 - bright) * 0.5;    // loop averaging weight
  let w = 0, ap = 0, apIn = 0;
  const C = (1 - frac) / (1 + frac);              // allpass fractional delay
  for (let i = 0; i < n; i++) {
    const a = buf[w], b = buf[(w + 1) % size];
    const avg = decay * ((1 - s) * a + s * b);
    const y = C * avg + apIn - C * ap; apIn = avg; ap = y;
    out[i] = a; buf[w] = y; w = (w + 1) % size;
  }
  return out;
}

/* ---------- stereo ---------- */
export function panGains(p) { const th = (Math.max(-1, Math.min(1, p)) + 1) * Math.PI / 4; return [Math.cos(th), Math.sin(th)]; }
/** add mono src into stereo dst at sample offset with gain + pan (pan number or fn(t)) */
export function addMono(dst, src, off, g = 1, pan = 0) {
  const n = dst.L.length;
  if (typeof pan === 'function') {
    for (let i = 0; i < src.length; i++) { const j = off + i; if (j < 0 || j >= n) continue; const [a, b] = panGains(pan(i / SR)); dst.L[j] += src[i] * g * a; dst.R[j] += src[i] * g * b; }
  } else {
    const [a, b] = panGains(pan);
    for (let i = 0; i < src.length; i++) { const j = off + i; if (j < 0 || j >= n) continue; dst.L[j] += src[i] * g * a; dst.R[j] += src[i] * g * b; }
  }
  return dst;
}
export function addStereo(dst, src, off, g = 1) {
  const n = dst.L.length;
  for (let i = 0; i < src.L.length; i++) { const j = off + i; if (j < 0 || j >= n) continue; dst.L[j] += src.L[i] * g; dst.R[j] += src.R[i] * g; }
  return dst;
}
export const peakOf = (st) => { let p = 0; for (const ch of [st.L, st.R]) for (let i = 0; i < ch.length; i++) { const v = Math.abs(ch[i]); if (v > p) p = v; } return p; };

/* ---------- effects ---------- */
/** ping-pong delay (returns new stereo = dry + wet) */
export function pingpong(st, time, fb = 0.35, wet = 0.25, lpHz = 4000) {
  const n = st.L.length, D = Math.max(1, ns(time)), bl = new Float32Array(D), br = new Float32Array(D);
  const out = { L: new Float32Array(st.L), R: new Float32Array(st.R) };
  const k = 1 - Math.exp(-TAU * lpHz / SR); let sl = 0, sr = 0, w = 0;
  for (let i = 0; i < n; i++) {
    const dl = bl[w], dr = br[w];
    sl += k * (dl - sl); sr += k * (dr - sr);
    bl[w] = (st.L[i] + st.R[i]) * 0.5 + sr * fb; br[w] = sl * fb;
    out.L[i] += dl * wet; out.R[i] += dr * wet;
    w = (w + 1) % D;
  }
  return out;
}
/** 8-line FDN reverb (Hadamard feedback, one-pole damping). returns WET stereo of the same length */
export function reverb(st, { rt60 = 1.0, damp = 5000, pre = 0.015, size = 1, width = 1 } = {}) {
  const n = st.L.length, base = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
  const lens = base.map((b) => Math.max(8, Math.round(b * size * SR / 44100)));
  const bufs = lens.map((l) => new Float32Array(l)), idx = new Int32Array(8);
  const g = lens.map((l) => Math.pow(10, -3 * l / (rt60 * SR)));
  const dk = 1 - Math.exp(-TAU * damp / SR), lpS = new Float64Array(8);
  const P = Math.max(1, ns(pre)), pb = new Float32Array(P); let pw = 0;
  const out = stereo(n), y = new Float64Array(8), s8 = 1 / Math.sqrt(8);
  for (let i = 0; i < n; i++) {
    const inp = pb[pw]; pb[pw] = (st.L[i] + st.R[i]) * 0.5; pw = (pw + 1) % P;
    for (let k = 0; k < 8; k++) { const v = bufs[k][idx[k]]; lpS[k] += dk * (v - lpS[k]); y[k] = lpS[k]; }
    // fast Hadamard 8
    const a0 = y[0] + y[1], a1 = y[0] - y[1], a2 = y[2] + y[3], a3 = y[2] - y[3], a4 = y[4] + y[5], a5 = y[4] - y[5], a6 = y[6] + y[7], a7 = y[6] - y[7];
    const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
    const h = [b0 + b4, b1 + b5, b2 + b6, b3 + b7, b0 - b4, b1 - b5, b2 - b6, b3 - b7];
    let L = 0, R = 0;
    for (let k = 0; k < 8; k++) {
      bufs[k][idx[k]] = inp + h[k] * s8 * g[k];
      if (k & 1) R += y[k]; else L += y[k];
      idx[k] = (idx[k] + 1) % lens[k];
    }
    const m = (L + R) * 0.5, sd = (L - R) * 0.5 * width;
    out.L[i] = (m + sd) * 0.35; out.R[i] = (m - sd) * 0.35;
  }
  return out;
}
export function softclip(x, drive = 1) { const k = Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(drive * x[i]) / k; return x; }

/** 4x inter-sample peak estimate per sample (cubic Hermite at 1/4, 2/4, 3/4 between i and i+1) */
function tpAbs(x, i) {
  const n = x.length, a = x[Math.max(0, i - 1)], b = x[i], c = x[Math.min(n - 1, i + 1)], d = x[Math.min(n - 1, i + 2)];
  let m = Math.abs(b);
  for (const t of [0.25, 0.5, 0.75]) {
    const v = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    if (Math.abs(v) > m) m = Math.abs(v);
  }
  return m;
}
/** look-ahead limiter (stereo-linked, no added latency: gain looks ahead la samples). Returns { st, maxGrDb } */
export function limiter(st, { ceilDb = -2.3, laMs = 5, relMs = 80 } = {}) {
  const n = st.L.length, ceil = dbToLin(ceilDb), la = Math.max(1, Math.round(laMs * SR / 1000));
  const req = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = Math.max(tpAbs(st.L, i), tpAbs(st.R, i)); req[i] = p > ceil ? ceil / p : 1; }
  // sliding min over [i, i+la] (monotonic deque)
  const h = new Float32Array(n), dq = new Int32Array(n + la + 1); let qh = 0, qt = 0;
  for (let j = 0, i = 0; i < n; i++) {
    while (j < n && j <= i + la) { while (qt > qh && req[dq[qt - 1]] >= req[j]) qt--; dq[qt++] = j; j++; }
    while (dq[qh] < i) qh++;
    h[i] = req[dq[qh]];
  }
  const rk = 1 - Math.exp(-1 / (relMs * SR / 1000)); let s = 1;
  for (let i = 0; i < n; i++) { s = h[i] < s ? h[i] : s + (h[i] - s) * rk; h[i] = s; }
  // moving average over the past la samples (attack ramp)
  let acc = 0, maxGr = 1; const outL = new Float32Array(n), outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    acc += h[i]; if (i > la) acc -= h[i - la - 1];
    const k = Math.min(i + 1, la + 1);
    const g = Math.min(acc / k, h[i]);
    if (g < maxGr) maxGr = g;
    outL[i] = st.L[i] * g; outR[i] = st.R[i] * g;
  }
  return { st: { L: outL, R: outR }, maxGrDb: -linToDb(maxGr) };
}
