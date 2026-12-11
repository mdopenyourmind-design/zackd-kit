// poses.js — M10: thư viện tư thế bằng DỮ LIỆU + nội suy giải tích theo t (slerp từng xương + easing). Thuần JS.
// Góc tính bằng độ. Bàn tay (xem hand.poseRotations):
//   wrist: [gập (+ = về lòng), lệch (+ = về ngón cái), xoắn]
//   thumb: [gập CMC, dạng CMC, xoắn CMC, gập MCP, gập IP]
//   index | middle | ring | pinky: [gập MCP, gập PIP, gập DIP, dạng (+ = về ngón cái)]
import { poseRotations, qSlerp, handRig, solveThumb, HAND_SPEC } from './hand.js';

export const HAND_POSES = {
  open:       { wrist: [0, 0, 0], thumb: [-8, 14, 0, 2, 4], index: [0, 4, 2, 7], middle: [0, 4, 2, 1], ring: [0, 4, 2, -5], pinky: [0, 4, 3, -11] },
  relaxed:    { wrist: [8, 0, 0], thumb: [6, 8, 4, 10, 14], index: [16, 24, 12, 3], middle: [22, 30, 15, 0], ring: [28, 36, 18, -3], pinky: [34, 40, 20, -7] },
  fist:       { wrist: [4, 0, 0], thumb: [30, -6, 34, 34, 26], index: [86, 98, 58, 0], middle: [88, 100, 60, 0], ring: [88, 100, 60, -2], pinky: [86, 100, 60, -4] },
  point:      { wrist: [4, 0, 0], thumb: [26, 0, 30, 30, 18], index: [2, 4, 2, 2], middle: [86, 100, 58, 0], ring: [88, 100, 60, -2], pinky: [86, 100, 60, -4] },
  pinch:      { wrist: [10, 0, 0], thumb: [26, 30, 14, 12, 18], index: [38, 44, 22, 3], middle: [44, 48, 24, 0], ring: [54, 56, 28, -3], pinky: [60, 60, 30, -6] },
  grip_tool:  { wrist: [6, 0, 0], thumb: [12, 26, 8, 8, 6], index: [46, 48, 22, 0], middle: [70, 84, 48, 0], ring: [76, 90, 52, -2], pinky: [78, 92, 54, -4] },
  press:      { wrist: [22, 0, 0], thumb: [24, 2, 26, 30, 18], index: [22, 14, 8, 0], middle: [80, 96, 56, 0], ring: [84, 98, 58, -2], pinky: [82, 98, 58, -4] },
  thumbs_up:  { wrist: [0, 0, 0], thumb: [-4, -12, 8, -6, -4], index: [86, 98, 58, 0], middle: [88, 100, 60, 0], ring: [88, 100, 60, -2], pinky: [86, 100, 60, -4] },
  hold_small: { wrist: [10, 0, 0], thumb: [26, 28, 12, 18, 24], index: [40, 46, 26, 1], middle: [46, 52, 28, 0], ring: [62, 70, 40, -3], pinky: [66, 74, 42, -6] },
};

// ngón cái của các tư thế chụm / nắm được GIẢI (IK) theo hình học bàn tay mặc định khi nạp module (tất định, < 50 ms)
{
  const rig = handRig(HAND_SPEC), by = rig.byName;
  const tipPad = (n) => ({ bone: n, local: [by[n].len * 0.62, -by[n].r[1] * 0.85, 0], normal: [0, -1, 0], gap: 0.06 });
  const back = (n, z) => ({ bone: n, local: [by[n].len * 0.45, by[n].r[0] * 0.9, z], normal: [0, 1, 0], gap: 0.05 });
  HAND_POSES.pinch = solveThumb(rig, HAND_POSES.pinch, tipPad('index3'), { extra: [['index', 0, 25, 75], ['index', 1, 30, 85], ['index', 2, 15, 50]] });
  HAND_POSES.hold_small = solveThumb(rig, HAND_POSES.hold_small, { ...tipPad('index3'), local: [by.index3.len * 0.5, -by.index3.r[1] * 0.85, 0.35] }, { extra: [['index', 0, 25, 75], ['index', 1, 30, 85]] });
  HAND_POSES.fist = solveThumb(rig, HAND_POSES.fist, back('index2', 0.45));
  HAND_POSES.point = solveThumb(rig, HAND_POSES.point, back('middle2', -0.1));
}

// ---------------------------------------------------------------- easing (thuần)
export const EASE = {
  linear: (x) => x,
  inOutSine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
  inOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  outCubic: (x) => 1 - Math.pow(1 - x, 3),
  inCubic: (x) => x * x * x,
  smoother: (x) => x * x * x * (x * (x * 6 - 15) + 10),
};
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** tư thế có tên hoặc object; `mix: { base, with, amount }` để pha. Cho phép ghi đè một phần: { base: 'fist', index: [...] } */
export function resolvePose(p, lib = HAND_POSES) {
  if (!p) return lib.relaxed || {};
  if (typeof p === 'string') { if (!lib[p]) throw new Error(`[characters] không có tư thế "${p}"`); return lib[p]; }
  if (p.base) { const b = resolvePose(p.base, lib); const o = { ...b }; for (const [k, v] of Object.entries(p)) if (k !== 'base') o[k] = v; return o; }
  return p;
}

/** trộn hai bảng xoay theo t (slerp từng xương) */
export function blendRotations(A, B, t) {
  const out = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const a = A[k] || [0, 0, 0, 1], b = B[k] || [0, 0, 0, 1];
    out[k] = qSlerp(a, b, t);
  }
  return out;
}

/**
 * poseTrack(keys, { toRot, lib }) → hàm (t) → bảng xoay. keys = [{ t, pose, ease? }] (ease = easing của đoạn ĐI TỚI khóa này).
 * Giữa hai khóa: slerp từng xương với tham số easing(u). Ngoài biên: giữ khóa đầu / cuối. Thuần theo t.
 */
export function poseTrack(keys, { toRot = (p) => poseRotations(p), lib = HAND_POSES } = {}) {
  const K = keys.map((k) => ({ t: k.t, rot: toRot(resolvePose(k.pose, lib)), ease: EASE[k.ease || 'inOutSine'] || EASE.inOutSine })).sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return K[0].rot;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) { const u = cl((t - K[i - 1].t) / Math.max(1e-6, K[i].t - K[i - 1].t)); return blendRotations(K[i - 1].rot, K[i].rot, K[i].ease(u)); }
    return K[K.length - 1].rot;
  };
}
