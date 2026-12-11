// rig.js — toán của camera M5, THUẦN JS (mảng [x,y,z], không THREE), hàm thuần của t.
//   • buildShots(spec, range)  dữ liệu shot → shot đã chuẩn hóa (mốc, ease, giới hạn tốc độ, kế thừa tư thế, unwrap góc)
//   • evalRig(rig, t, R)       kênh tư thế tại t (nối shot liên tục vị trí + vận tốc, drift, whip)
//   • frameDist / autoFrameY / basis / rayExit / softAbove   tự đóng khung, offset khung dọc, chống chui vào vật
// R (resolver) do camera.js cấp mỗi khung: R.box(subjectSpec) → {min,max} | null, R.target(spec, smooth) → [x,y,z], R.aspect.
// Không giữ trạng thái giữa các khung: mọi bảng tính sẵn chỉ phụ thuộc dữ liệu shot (không phụ thuộc t đã vẽ trước đó).
import { monotone, getEase, clamp, smootherstep, createNoise, hashString } from '../core/util.js';
import { PRESETS, DEFAULTS, DEFAULT_LIMITS, FRAME, safeEaseName } from './presets.js';

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const BASE_H = 1920, BASE_W = 1080;

// ---------------- vector nhỏ ----------------
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
  madd: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
};
export const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

// Hệ trục camera từ azim/elev (độ) quanh đích: dir = đích → máy; r = phải (luôn nằm ngang, ổn định cả ở elev 90°); u = lên.
// roll (độ) xoay r/u quanh trục nhìn.
export function basis(azim, elev, roll = 0) {
  const a = azim * D2R, e = elev * D2R, ce = Math.cos(e);
  const dir = [Math.sin(a) * ce, Math.sin(e), Math.cos(a) * ce];
  let r = [Math.cos(a), 0, -Math.sin(a)];
  // u = r × f, f = −dir
  const f = [-dir[0], -dir[1], -dir[2]];
  let u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  if (roll) {
    const c = Math.cos(roll * D2R), s = Math.sin(roll * D2R);
    const r2 = v3.add(v3.mul(r, c), v3.mul(u, s)), u2 = v3.sub(v3.mul(u, c), v3.mul(r, s));
    r = r2; u = u2;
  }
  return { r, u, dir };
}

export function boxCorners(box) {
  const out = [];
  for (let i = 0; i < 8; i++) out.push([(i & 1 ? box.max : box.min)[0], (i & 2 ? box.max : box.min)[1], (i & 4 ? box.max : box.min)[2]]);
  return out;
}
export const boxCenter = (b) => v3.mul(v3.add(b.min, b.max), 0.5);
export const boxRadius = (b) => 0.5 * v3.len(v3.sub(b.max, b.min));

// Phạm vi hình chiếu (NDC, đích ở 0) của các góc hộp khi máy cách đích d theo dir. null nếu có góc sau máy.
function projExtents(corners, T, B, d, tanh, aspect) {
  let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
  for (const c of corners) {
    const rel = v3.sub(c, T), z = v3.dot(rel, B.dir), depth = d - z;
    if (depth <= 1e-9) return null;
    const yn = v3.dot(rel, B.u) / (depth * tanh), xn = v3.dot(rel, B.r) / (depth * tanh * aspect);
    if (yn < y0) y0 = yn; if (yn > y1) y1 = yn; if (xn < x0) x0 = xn; if (xn > x1) x1 = xn;
  }
  return { y0, y1, x0, x1 };
}

// Khoảng cách đích → máy để hộp chiếm `fill` chiều cao khung (by 'height') hoặc chiều rộng ('width').
// Giải bằng chia đôi (đơn điệu theo d). Hộp suy biến (điểm) → null.
export function frameDist(box, fill, { target, azim = DEFAULTS.azim, elev = DEFAULTS.elev, fov = DEFAULTS.fov, aspect = BASE_W / BASE_H, by = 'height' } = {}) {
  const R = boxRadius(box);
  if (!(R > 0) || !(fill > 0)) return null;
  const T = target || boxCenter(box), B = basis(azim, elev), tanh = Math.tan(fov * D2R / 2), corners = boxCorners(box);
  let zmax = -Infinity;
  for (const c of corners) zmax = Math.max(zmax, v3.dot(v3.sub(c, T), B.dir));
  const size = (d) => { const e = projExtents(corners, T, B, d, tanh, aspect); if (!e) return Infinity; return by === 'width' ? (e.x1 - e.x0) / 2 : (e.y1 - e.y0) / 2; };
  let lo = Math.max(zmax, 0) + 1e-6 * (R + 1), hi = lo + 4 * R + 1e-3;
  for (let i = 0; i < 80 && size(hi) > fill; i++) hi *= 2;
  for (let i = 0; i < 56; i++) { const m = 0.5 * (lo + hi); if (size(m) > fill) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}

// frameY (px khung chuẩn) của ĐÍCH sao cho tâm hình chiếu hộp chủ thể rơi vào aimY (830), rồi kẹp đích vào dải nhìn 760–900.
export function autoFrameY(box, { target, azim, elev, fov, d, aspect = BASE_W / BASE_H, aimY = FRAME.aimY, range = FRAME.focusY } = {}) {
  if (!box || !(boxRadius(box) > 0)) return aimY;
  const T = target || boxCenter(box), B = basis(azim, elev), tanh = Math.tan(fov * D2R / 2);
  const e = projExtents(boxCorners(box), T, B, d, tanh, aspect);
  if (!e) return aimY;
  const mid = (e.y0 + e.y1) / 2, want = 1 - 2 * aimY / BASE_H, ndcT = want - mid;
  return clamp((1 - ndcT) * BASE_H / 2, range[0], range[1]);
}

// Tia từ T theo w (không cần chuẩn hóa) với hộp: { inside, tIn, tOut } theo đơn vị độ dài của w.
export function rayExit(T, w, box) {
  let tIn = -Infinity, tOut = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(w[k]) < 1e-12) { if (T[k] < box.min[k] || T[k] > box.max[k]) return null; continue; }
    let a = (box.min[k] - T[k]) / w[k], b = (box.max[k] - T[k]) / w[k];
    if (a > b) { const x = a; a = b; b = x; }
    tIn = Math.max(tIn, a); tOut = Math.min(tOut, b);
  }
  if (tIn > tOut) return null;
  return { inside: tIn <= 0 && tOut >= 0, tIn, tOut };
}
export const expandBox = (b, c) => ({ min: b.min.map((v) => v - c), max: b.max.map((v) => v + c) });
export function pointBoxDist(p, b) {
  let s = 0;
  for (let k = 0; k < 3; k++) { const d = Math.max(b.min[k] - p[k], 0, p[k] - b.max[k]); s += d * d; }
  return Math.sqrt(s);
}
// max mềm: ≈ d khi d ≫ lo, ≈ lo khi d < lo, luôn > lo; khả vi mọi cấp (không giật khi chạm giới hạn).
export function softAbove(d, lo, k) {
  const x = (d - lo) / k;
  return lo + k * (x > 30 ? x + Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x)));
}

// ---------------- shot ----------------
const CH = ['logD', 'azim', 'elev', 'roll', 'fov', 'frameY', 'frameX', 'drift', 'logF'];
const ANG = ['azim', 'elev', 'roll'];
const sizeOf = (o) => (o == null ? null : o.dist != null ? { kind: 'dist', v: +o.dist } : o.fillW != null ? { kind: 'fillW', v: +o.fillW } : o.fill != null ? { kind: 'fill', v: +o.fill } : null);
const sizeLog = (s) => (s.kind === 'dist' ? Math.log(s.v) : -Math.log(s.v));   // tăng theo khoảng cách
const scaleSize = (s, m) => (s.kind === 'dist' ? { kind: 'dist', v: s.v / m } : { kind: s.kind, v: s.v * m });

function normSpecShots(spec, range) {
  const raw = Array.isArray(spec.shots) && spec.shots.length ? spec.shots : [{}];
  const list = raw.map((s) => (typeof s === 'string' ? { preset: s } : { ...s }));
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.t0 == null) s.t0 = i === 0 ? range.t0 : list[i - 1].t1 ?? (list[i - 1].t0 + (list[i - 1].dur || 0));
    if (s.t1 == null) s.t1 = s.dur != null ? s.t0 + s.dur : null;
  }
  for (let i = 0; i < list.length; i++) if (list[i].t1 == null) list[i].t1 = i + 1 < list.length && list[i + 1].t0 != null ? list[i + 1].t0 : range.t1;
  return list;
}

// spec: { shots:[…], subject, target, focus, fStop, drift, azim, elev, fov, fill, frameY, seed, fade, blend, minDist, avoid, analyticAnchors }
// range: { t0, t1 } khoảng tLocal của cảnh. Trả { shots, warnings, cutTimes, scene }.
export function buildShots(spec, range, { seedName = 'cam' } = {}) {
  const warnings = [], shots = [];
  const warn = (m) => warnings.push(m);
  const scene = {
    defaults: { ...DEFAULTS, ...pick(spec, ['fov', 'azim', 'elev', 'roll', 'frameY', 'frameX', 'drift']), ...(sizeOf(spec) ? { size: sizeOf(spec) } : {}) },
    fade: spec.fade ?? DEFAULTS.fade, seed: spec.seed ?? hashString(String(seedName)), range,
    analyticAnchors: !!spec.analyticAnchors,
  };
  if (!scene.defaults.size) scene.defaults.size = { kind: 'fill', v: DEFAULTS.fill };
  const list = normSpecShots(spec, range);
  let prev = null;
  list.forEach((s, i) => {
    const P = PRESETS[s.preset || 'custom'];
    if (!P) warn(`shot ${i}: không có preset "${s.preset}" → dùng custom`);
    const PP = P || PRESETS.custom, presetName = P ? (s.preset || 'custom') : 'custom';
    const t0 = +s.t0, t1 = +s.t1, D = t1 - t0;
    if (!(D > 1e-6)) { warn(`shot ${i} (${presetName}): t1 ≤ t0 → bỏ`); return; }
    if (PP.dur && (D < PP.dur[0] - 1e-6 || D > PP.dur[1] + 1e-6)) warn(`shot ${i} (${presetName}): dài ${D.toFixed(2)} s, STYLE_BIBLE gợi ý ${PP.dur[0]}–${PP.dur[1]} s`);
    const cut = !!s.cut || !prev;
    // tư thế đầu: mặc định cảnh < preset.start (chỉ khi đầu cảnh / sau cut) < kế thừa shot trước < from của người dùng
    const userK0 = Array.isArray(s.keys) && s.keys.length ? s.keys[0] : {};
    const layers = [scene.defaults, cut ? (PP.start || {}) : {}, cut ? {} : prev.end, userK0, s.from || {}];
    const start = {};
    for (const L of layers) {
      for (const k of ['azim', 'elev', 'roll', 'fov', 'frameY', 'frameX', 'drift', 'fStop']) if (L[k] != null) start[k] = L[k];
      const sz = L.size || sizeOf(L); if (sz) start.size = sz;
    }
    if (s.fStop != null) start.fStop = s.fStop; else if (cut && spec.fStop != null) start.fStop = spec.fStop;
    if (!cut && s.from?.azim != null) start.azim = prev.end.azim + wrap180(s.from.azim - prev.end.azim);
    if (!cut && s.from) {
      const diff = ['azim', 'elev', 'roll', 'fov'].filter((k) => s.from[k] != null && typeof prev.end[k] === 'number' && Math.abs(start[k] - prev.end[k]) > 0.5);
      if (diff.length || sizeOf(s.from)) warn(`shot ${i} (${presetName}): from khác tư thế cuối shot trước (${[...diff, ...(sizeOf(s.from) ? ['cỡ'] : [])].join(', ')}) → hòa mượt quanh điểm nối; muốn cắt thì khai cut: true`);
    }
    if (s.drift != null) start.drift = +s.drift; else if (cut || s.preset) start.drift = spec.drift ?? PP.drift ?? start.drift;
    // mốc
    const srcKeys = Array.isArray(s.keys) && s.keys.length ? s.keys : PP.keys;
    let keys = [];
    for (const pk of srcKeys) {
      let u = pk.at != null ? +pk.at : pk.s != null ? (pk.s >= 0 ? pk.s / D : 1 + pk.s / D) : null;
      if (u == null) u = keys.length ? 1 : 0;
      u = clamp(u);
      if (keys.length && u <= keys[keys.length - 1].u + 1e-4) { if (u >= 1 - 1e-9 && keys.length > 1) keys.pop(); else if (u < 1 - 1e-9) continue; }
      const k = { u };
      for (const c of ['azim', 'elev', 'roll', 'fov', 'frameY', 'frameX', 'drift', 'fStop']) {
        const dk = 'd' + c[0].toUpperCase() + c.slice(1);
        if (pk[c] != null) k[c] = pk[c];
        else if (start[c] == null) continue;
        else if (pk[dk] != null && typeof start[c] === 'number') k[c] = start[c] + pk[dk];
        else k[c] = start[c];
      }
      k.size = sizeOf(pk) || (pk.mFill != null ? scaleSize(start.size, pk.mFill) : start.size);
      keys.push(k);
    }
    keys[0].u = 0; keys[keys.length - 1].u = 1;
    if (keys.length === 1) keys.push({ ...keys[0], u: 1 });
    Object.assign(keys[0], { ...start, u: 0 });   // mốc đầu = tư thế đầu (liên tục với shot trước)
    // to của người dùng: đè mốc cuối, giãn tỉ lệ các mốc giữa để vẫn đơn điệu
    const to = s.to || {}, last = keys[keys.length - 1];
    for (const c of ['azim', 'elev', 'roll', 'fov', 'frameY', 'frameX', 'drift', 'fStop']) {
      if (to[c] == null) continue;
      let goal = to[c];
      if (c === 'azim' && typeof goal === 'number' && s.path !== 'long') goal = start.azim + wrap180(goal - start.azim);
      if (typeof goal === 'number' && typeof start[c] === 'number' && typeof last[c] === 'number') {
        const dp = last[c] - start[c], du = goal - start[c];
        for (let j = 1; j < keys.length - 1; j++) if (typeof keys[j][c] === 'number') keys[j][c] = dp ? start[c] + (keys[j][c] - start[c]) * du / dp : start[c] + du * keys[j].u;
      } else for (let j = 1; j < keys.length - 1; j++) keys[j][c] = goal;
      last[c] = goal;
    }
    const toSize = sizeOf(to);
    if (toSize) {
      const ps = last.size;
      if (ps.kind === toSize.kind && start.size.kind === toSize.kind) {
        const lp = Math.log(ps.v / start.size.v), lu = Math.log(toSize.v / start.size.v);
        for (let j = 1; j < keys.length - 1; j++) if (keys[j].size.kind === toSize.kind) keys[j].size = { kind: toSize.kind, v: start.size.v * Math.exp(lp ? Math.log(keys[j].size.v / start.size.v) * lu / lp : lu * keys[j].u) };
      }
      last.size = toSize;
    }
    for (const k of keys) { if (typeof k.elev === 'number') k.elev = clamp(k.elev, -89, 89); if (typeof k.fov === 'number') k.fov = clamp(k.fov, 5, 100); }
    // ease (đơn điệu)
    const E = safeEaseName(s.ease ?? (Array.isArray(s.keys) ? 'linear' : PP.ease) ?? DEFAULTS.ease);
    if (E.replaced) warn(`shot ${i} (${presetName}): ease "${E.replaced}" vọt lố → thay bằng "${E.name}"`);
    const ease = getEase(E.name);
    const shot = {
      index: i, preset: presetName, t0, t1, D, cut: !!s.cut, keys, ease, easeName: typeof E.name === 'string' ? E.name : 'fn',
      target: s.target ?? (cut ? undefined : prev.target) ?? spec.target ?? 'subject',
      targetTo: s.to?.target ?? null,
      subject: s.subject ?? (cut ? undefined : prev.subject) ?? spec.subject ?? 'auto',
      focus: s.focus !== undefined ? s.focus : spec.focus !== undefined ? spec.focus : PP.focus ?? DEFAULTS.focus,
      smooth: s.smooth ?? PP.smooth ?? 0,
      through: toList(s.through ?? spec.through ?? []),
      allowInside: !!PP.allowInside,
      avoid: toList(s.avoid ?? spec.avoid ?? []),
      minDist: s.minDist ?? spec.minDist ?? null,
      clearance: s.clearance ?? spec.clearance ?? true,
      blend: s.blend ?? spec.blend ?? DEFAULTS.blend,
      whipIn: normWhip(s.whipIn), whipOut: normWhip(s.whipOut),
      limits: s.limits === false ? null : { ...DEFAULT_LIMITS, ...(PP.limits || {}), ...(s.limits || {}) },
      hasF: keys.some((k) => typeof k.fStop === 'number'),
    };
    if (shot.limits) enforceLimits(shot, warn);
    const end = {};
    const lk = keys[keys.length - 1];
    for (const c of ['azim', 'elev', 'roll', 'fov', 'frameY', 'frameX', 'drift', 'fStop']) if (lk[c] != null) end[c] = lk[c];
    end.size = lk.size;
    shot.end = end;
    shots.push(shot);
    prev = shot;
  });
  // cửa sổ hòa ở mỗi điểm nối (không cut): nửa rộng ≤ 30 % mỗi shot
  for (let i = 1; i < shots.length; i++) {
    const a = shots[i - 1], b = shots[i];
    b.joinW = b.cut ? 0 : Math.max(0, Math.min(+b.blend || 0, 0.3 * a.D, 0.3 * b.D));
    b.joinExtend = Math.abs(a.t1 - b.t0) < 1e-6;
  }
  if (shots.length) shots[0].joinW = 0;
  const cutTimes = shots.filter((s, i) => i > 0 && s.cut).map((s) => s.t0);
  return { shots, warnings, cutTimes, scene };
}
const toList = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const pick = (o, ks) => { const r = {}; for (const k of ks) if (o[k] != null) r[k] = o[k]; return r; };
function normWhip(w) {
  if (!w) return null;
  const o = typeof w === 'string' ? { dir: w } : w === true ? {} : { ...w };
  const dir = o.dir || 'right';
  const sx = dir === 'left' ? 1 : dir === 'right' ? -1 : 0, sy = dir === 'up' ? 1 : dir === 'down' ? -1 : 0;
  return { dur: Math.max(1 / 60, o.dur ?? 0.1), deg: o.deg ?? 8, dir, yaw: sx, pitch: sy };   // 8° < nửa fov ngang (8,6°) → điểm neo vẫn trong khung
}

// Đường cong của một kênh SỐ trên mốc (dùng cho kiểm giới hạn): giá trị tại u tuyến tính.
function keyCurve(shot, vals) {
  const us = shot.keys.map((k) => k.u);
  const f = monotone(us, vals);
  return (uLin) => f(shot.ease(clamp(uLin)));
}
function peakRate(shot, vals) {
  const f = keyCurve(shot, vals), N = 240;
  let peak = 0, p = f(0);
  for (let i = 1; i <= N; i++) { const q = f(i / N); peak = Math.max(peak, Math.abs(q - p) * N / shot.D); p = q; }
  return peak;
}
// Tốc độ đỉnh vượt giới hạn → co biên độ (so với mốc đầu) của kênh đó cho vừa, ghi cảnh báo.
function enforceLimits(shot, warn) {
  const L = shot.limits, k0 = shot.keys[0];
  for (const c of [...ANG, 'fov']) {
    if (!shot.keys.every((k) => typeof k[c] === 'number')) continue;
    const lim = c === 'fov' ? L.fov : L.ang;
    if (!(lim > 0)) continue;
    const rate = peakRate(shot, shot.keys.map((k) => k[c]));
    if (rate > lim * 1.001) {
      const f = lim / rate;
      for (const k of shot.keys) k[c] = k0[c] + (k[c] - k0[c]) * f;
      warn(`shot ${shot.index} (${shot.preset}): ${c} đỉnh ${rate.toFixed(1)}°/s > ${lim}°/s → giảm biên độ còn ${(f * 100).toFixed(0)} %`);
    }
  }
  const kinds = new Set(shot.keys.map((k) => k.size.kind));
  if (kinds.size === 1 && L.log > 0) {
    const logs = shot.keys.map((k) => sizeLog(k.size)), rate = peakRate(shot, logs);
    if (rate > L.log * 1.001) {
      const f = L.log / rate, l0 = logs[0];
      shot.keys.forEach((k, j) => { const l = l0 + (logs[j] - l0) * f; k.size = { kind: k.size.kind, v: k.size.kind === 'dist' ? Math.exp(l) : Math.exp(-l) }; });
      warn(`shot ${shot.index} (${shot.preset}): tốc độ đổi khoảng cách ${rate.toFixed(2)}/s (ln) > ${L.log}/s → giảm biên độ còn ${(f * 100).toFixed(0)} %`);
    }
  }
}

// ---------------- đánh giá tại t ----------------
// Giải các mốc của shot thành số với trạng thái cảnh hiện tại (hộp chủ thể, đích): logD từ fill/dist, frameY 'auto'.
function resolveKeys(shot, R, Tfrom, Tto) {
  let box = R.box(shot.subject);
  // đích được làm mượt theo thời gian (follow_lead): hộp đóng khung đi theo đích đã mượt, không theo vật thô (tránh giật)
  const dl = box && shot.smooth > 0 && R.targetDelta ? R.targetDelta(shot.target, shot.smooth) : null;
  if (dl) box = { min: v3.add(box.min, dl), max: v3.add(box.max, dl) };
  const rows = [];
  for (const k of shot.keys) {
    const T = Tto ? v3.lerp(Tfrom, Tto, k.u) : Tfrom;
    const azim = k.azim, elev = k.elev, fov = k.fov;
    let d;
    if (k.size.kind === 'dist') d = k.size.v;
    else d = (box && frameDist(box, k.size.v, { target: T, azim, elev, fov, aspect: R.aspect, by: k.size.kind === 'fillW' ? 'width' : 'height' })) || R.fallbackDist || 3;
    const frameY = typeof k.frameY === 'number' ? k.frameY : autoFrameY(box, { target: T, azim, elev, fov, d, aspect: R.aspect });
    rows.push([Math.log(d), azim, elev, k.roll ?? 0, fov, frameY, k.frameX ?? FRAME.centerX, k.drift ?? 0, typeof k.fStop === 'number' ? Math.log(k.fStop) : NaN]);
  }
  return { rows, box };
}

// Kênh của MỘT shot tại t. extend: ngoài [t0, t1] thì kéo dài tuyến tính theo vận tốc đầu mút (để hòa C¹ ở điểm nối).
function evalShot(shot, t, R, extend) {
  const Tfrom = R.target(shot.target, shot.smooth, shot.subject), Tto = shot.targetTo != null ? R.target(shot.targetTo, shot.smooth, shot.subject) : null;
  const { rows, box } = resolveKeys(shot, R, Tfrom, Tto);
  const us = shot.keys.map((k) => k.u);
  const fs = CH.map((_, c) => { const ys = rows.map((r) => r[c]); return ys.some((y) => Number.isNaN(y)) ? () => NaN : monotone(us, ys); });
  const at = (uLin) => { const w = shot.ease(clamp(uLin)); return { w, ch: fs.map((f) => f(w)) }; };
  const uL = (t - shot.t0) / shot.D;
  let res;
  if (extend && (uL < 0 || uL > 1)) {
    const ub = uL < 0 ? 0 : 1, h = Math.min(1 / 240, shot.D / 50) / shot.D;
    const a = at(ub), b = at(ub < 1 ? ub + h : ub - h), dtB = (t - (shot.t0 + ub * shot.D));
    const slope = a.ch.map((v, c) => (ub < 1 ? (b.ch[c] - v) : (v - b.ch[c])) / (h * shot.D));
    res = { w: a.w, ch: a.ch.map((v, c) => v + slope[c] * dtB) };
  } else res = at(uL);
  const T = Tto ? v3.lerp(Tfrom, Tto, res.w) : Tfrom;
  return { ch: res.ch, T, box, w: res.w };
}

const noiseCache = new Map();
function noiseFor(seed) { if (!noiseCache.has(seed)) noiseCache.set(seed, createNoise(seed)); return noiseCache.get(seed); }

// Whip (lia máy) cộng thêm trong hệ máy: ra = tăng tốc tới cut (u⁴), vào = giảm tốc từ phía đối diện ((1−u)⁴: jerk về 0 ở mép).
function whipAt(shot, t) {
  let yaw = 0, pitch = 0, rate = 0, active = false, dir = null, vec = null;
  const W = shot.whipOut;
  if (W && t > shot.t1 - W.dur && t <= shot.t1 + 1e-9) {
    const u = clamp((t - (shot.t1 - W.dur)) / W.dur), a = W.deg * u * u * u * u;
    yaw += W.yaw * a; pitch += W.pitch * a; rate = W.deg * 4 * u * u * u / W.dur; active = true; dir = W.dir; vec = [W.yaw, W.pitch];
  }
  const I = shot.whipIn;
  if (I && t >= shot.t0 - 1e-9 && t < shot.t0 + I.dur) {
    const u = clamp((t - shot.t0) / I.dur), a = -I.deg * Math.pow(1 - u, 4);
    yaw += I.yaw * a; pitch += I.pitch * a; rate = Math.max(rate, I.deg * 4 * Math.pow(1 - u, 3) / I.dur); active = true; dir = I.dir; vec = [I.yaw, I.pitch];
  }
  return { yaw, pitch, rate, active, dir, vec };   // vec: hướng ảnh trôi trên màn hình (x phải, y xuống)
}

// Tư thế (dạng số) tại tLocal. rig = kết quả buildShots.
export function evalRig(rig, t, R) {
  const { shots, scene } = rig;
  if (!shots.length) return null;
  let i = 0;
  for (let k = 0; k < shots.length; k++) if (shots[k].t0 <= t + 1e-9) i = k;
  const S = shots[i];
  let res = evalShot(S, t, R, false), join = null;
  // điểm nối gần nhất (không cut): hòa hai shot (shot trước kéo dài tuyến tính) bằng smootherstep → liên tục vị trí + vận tốc
  for (const j of [i, i + 1]) {
    const B = shots[j];
    if (!B || j === 0 || !(B.joinW > 0)) continue;
    if (Math.abs(t - B.t0) < B.joinW) {
      const A = shots[j - 1];
      const a = evalShot(A, t, R, B.joinExtend), b = evalShot(B, t, R, true);
      const s = smootherstep(B.t0 - B.joinW, B.t0 + B.joinW, t);
      res = { ch: a.ch.map((v, c) => v + (b.ch[c] - v) * s), T: v3.lerp(a.T, b.T, s), box: s < 0.5 ? a.box : b.box, w: b.w };
      join = { at: B.t0, s };
      break;
    }
  }
  const [logD, azim, elev, roll, fov, frameY, frameX, driftAmp, logF] = res.ch;
  // drift: noise có seed, tắt dần ở hai đầu cảnh (smootherstep → không giật)
  const { t0: r0, t1: r1 } = scene.range, fade = scene.fade;
  const env = fade > 0 ? Math.min(smootherstep(r0, r0 + fade, t), smootherstep(r1, r1 - fade, t)) : 1;
  const n = noiseFor(scene.seed), A = driftAmp * env * 2;
  const drift = { yaw: A * n.noise1(t * 0.23 + 11.3), pitch: 0.75 * A * n.noise1(t * 0.31 + 47.1), roll: 0.5 * A * n.noise1(t * 0.17 + 83.7) };
  const whip = whipAt(S, t);
  const sh = shots[i];
  return {
    shot: i, preset: sh.preset, T: res.T, d: Math.exp(logD), azim, elev, roll, fov, frameY, frameX,
    fStop: Number.isNaN(logF) ? null : Math.exp(logF), drift, whip, box: res.box, join, shotRef: sh,
  };
}

// Đổi tư thế số → vị trí máy + hệ trục (chưa xoay drift/whip). Áp chống chui vào vật trên khoảng cách.
// boxes: [{ box, c }] hộp cần tránh (đã bỏ hộp được phép xuyên). Trả { P, B, w, d, dmin }.
export function placeCamera(pose, aspect, boxes = []) {
  const B = basis(pose.azim, pose.elev, pose.roll);
  const tanh = Math.tan(pose.fov * D2R / 2);
  const yn = 1 - 2 * pose.frameY / BASE_H, xn = 2 * pose.frameX / BASE_W - 1;
  // máy dời ngược để đích hiện ở (frameX, frameY): P = T + d·w, w = dir − yn·tanh·u − xn·tanh·aspect·r
  const w = v3.add(B.dir, v3.add(v3.mul(B.u, -yn * tanh), v3.mul(B.r, -xn * tanh * aspect)));
  let dmin = 0;
  for (const { box, c } of boxes) {
    const hit = rayExit(pose.T, w, expandBox(box, c));
    if (!hit) continue;
    if (hit.inside || pose.d > hit.tIn) dmin = Math.max(dmin, hit.tOut);
  }
  const d = dmin > 0 ? softAbove(pose.d, dmin, 0.04 * dmin) : pose.d;
  return { P: v3.madd(pose.T, w, d), B, w, d, dmin };
}

export { CH, R2D, D2R };
