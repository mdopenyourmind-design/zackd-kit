// presets.js — 8 cú máy của kit (STYLE_BIBLE mục 7) dạng DỮ LIỆU, thiết kế cho khung dọc 9:16 (fov dọc, cảm biến dọc).
// Thuần JS, không phụ thuộc THREE (chạy được trong node để kiểm).
//
// Mỗi preset:
//   start   giá trị tuyệt đối ưa dùng khi shot là shot đầu cảnh hoặc sau cut (shot nối tiếp thì kế thừa tư thế cuối shot trước)
//   keys    mốc: { at: 0..1 | s: giây từ đầu shot (âm = tính từ cuối) } + giá trị tuyệt đối (azim, elev, fill, fillW, dist,
//           frameY…) hoặc tương đối so với mốc đầu (dAzim, dElev, dRoll, dFov, mFill = nhân độ lấp đầy / chia khoảng cách)
//   ease    uốn thời gian của cả shot (mốc đặt trên trục thời gian đã uốn). Nhiều mốc → 'linear', hình dáng nằm ở mốc
//           (nội suy đơn điệu Fritsch–Carlson, không vọt lố).
//   limits  { ang: °/s cho azim/elev/roll, fov: °/s cho fov, log: 1/s cho ln(khoảng cách) } — vượt thì tự giảm biên độ + cảnh báo
//   drift   biên độ rung tay (độ) cộng thêm, tắt dần ở hai đầu cảnh
//   allowInside  cho phép máy vào trong hộp chủ thể (chỉ dive_through) · focus · smooth (giây, làm mượt đích động)
import { SAFE, CAMERA } from '../core/tokens.js';

// Khung dọc: điểm nhìn chính 760–900 (giữa = 830), chủ thể 480–1180 (px khung chuẩn 1080×1920).
export const FRAME = Object.freeze({
  aimY: (SAFE.focusY[0] + SAFE.focusY[1]) / 2,   // 830: tâm hình chiếu hộp chủ thể đặt ở đây
  focusY: SAFE.focusY,                            // [760, 900]: điểm nhìn (đích) bị kẹp vào dải này khi frameY = 'auto'
  subjectY: SAFE.subject,                         // [480, 1180]: dải chủ thể (QA)
  centerX: 540,
});

// Giá trị mặc định của một cảnh (config.camera có thể ghi đè từng khóa ở cấp cảnh).
// fill 0,36: hộp chủ thể cao 36 % khung ≈ 691 px → vừa dải 480–1180 khi tâm ở 830.
export const DEFAULTS = Object.freeze({
  fov: CAMERA.fovY, azim: 18, elev: 12, roll: 0, fill: 0.36, frameY: 'auto', frameX: FRAME.centerX, drift: 0.25,
  ease: 'inOutSine', fade: 0.5, blend: 0.25, focus: 'surface',
});

export const DEFAULT_LIMITS = Object.freeze({ ang: 45, fov: 12, log: 0.8 });

export const PRESETS = Object.freeze({
  hook_snap: {
    desc: 'Push-in gắt 13 % trong 0,4 s rồi chậm lại (thêm 4 %) — mở đầu',
    dur: [3.4, 5.4], ease: 'linear', drift: 0.2,
    keys: [{ at: 0 }, { s: 0.4, mFill: 1.13, dAzim: 1.6, dElev: -0.6 }, { at: 1, mFill: 1.18, dAzim: 3, dElev: -1 }],
    limits: { ang: 30, log: 0.9 },
  },
  push_macro: {
    desc: 'Từ cận vào macro, khoảng cách nội suy theo log',
    dur: [4, 6], ease: 'inOutSine', drift: 0.15,
    keys: [{ at: 0 }, { at: 1, mFill: 2.4, dAzim: 5, dElev: -4 }],
    limits: { ang: 20, log: 0.5 },
  },
  // subject = vật BÊN TRONG (đích của mặt cắt), through = vật bề mặt được phép xuyên (khai báo bắt buộc để QA không báo lỗi).
  // fill tính theo vật bên trong (nhỏ) → máy tới gần vật trong là đã nằm trong vật bề mặt.
  dive_through: {
    desc: 'Lơ lửng trên bề mặt rồi hạ máy xuyên qua vào mặt cắt (pha lặn 0,8 s cuối)',
    dur: [0.6, 0.9], ease: 'linear', drift: 0.1, allowInside: true,
    start: { elev: 40, fill: 0.14 },
    keys: [{ at: 0 }, { s: -0.8, mFill: 1.1, dElev: -3, dAzim: 2 }, { at: 1, mFill: 3.0, dElev: -28, dAzim: 4 }],
    limits: { ang: 90, log: 2.5 },
  },
  orbit_small: {
    desc: 'Orbit 70° quanh vật nhỏ, chậm; chủ thể giữ ở 45 %H',
    dur: [3, 4], ease: 'inOutSine', drift: 0.15,
    start: { frameY: 0.45 * 1920 },
    keys: [{ at: 0 }, { at: 1, dAzim: 70, mFill: 1.03 }],
    limits: { ang: 40, log: 0.3 },
  },
  rise_topdown: {
    desc: 'Crane lên nhìn thẳng xuống để so quy mô; điểm neo đầu ở 55 %H',
    dur: [2, 3], ease: 'inOutSine', drift: 0.12,
    start: { elev: 14, frameY: 0.55 * 1920 },
    keys: [{ at: 0 }, { at: 1, elev: 86, mFill: 0.72, frameY: 860 }],
    limits: { ang: 60, log: 0.5 },
  },
  follow_lead: {
    desc: 'Bay bám vật dẫn, vật dẫn luôn nét (tiêu điểm = đích)',
    dur: [3, 6], ease: 'inOutSine', drift: 0.2, smooth: 0.12, focus: 'target',
    start: { elev: 18 },
    keys: [{ at: 0 }, { at: 1, dAzim: 8, dElev: 2, mFill: 1.06 }],
    limits: { ang: 20, log: 0.3 },
  },
  pull_scale: {
    desc: 'Kéo lùi lộ quy mô; chủ thể cuối chiếm 58 % chiều rộng',
    dur: [2, 3], ease: 'inOutSine', drift: 0.2,
    start: { fill: 0.85 },
    keys: [{ at: 0 }, { at: 1, fillW: 0.58, dElev: 3 }],
    limits: { ang: 30, log: 0.9 },
  },
  drift: {
    desc: 'Rung tay rất nhẹ ±0,5° (noise có seed) + đẩy 3 % — hình không chết đứng',
    dur: [0, Infinity], ease: 'inOutSine', drift: 0.5,
    keys: [{ at: 0 }, { at: 1, mFill: 1.03 }],
    limits: {},
  },
  // không phải preset của STYLE_BIBLE: shot tự do theo from/to/keys của người dùng
  custom: {
    desc: 'Tự do: from → to (hoặc keys) với ease', dur: [0, Infinity], ease: 'inOutSine', drift: 0.25,
    keys: [{ at: 0 }, { at: 1 }], limits: {},
  },
});

// Easing được phép: phải đơn điệu. Loại vọt lố (back) bị thay bằng bản cubic tương ứng.
const NON_MONOTONE = { outBack: 'outCubic', inOutBack: 'inOutCubic', inBack: 'inCubic', outElastic: 'outCubic', outBounce: 'outCubic' };
export function safeEaseName(name) {
  if (typeof name === 'function') return { name, replaced: null };
  const n = name || 'linear';
  return NON_MONOTONE[n] ? { name: NON_MONOTONE[n], replaced: n } : { name: n, replaced: null };
}

// Bảng tóm tắt cho README / QA.
export function describePresets() {
  return Object.entries(PRESETS).filter(([k]) => k !== 'custom').map(([k, p]) => ({
    preset: k, desc: p.desc, dur: p.dur, ease: p.ease, drift: p.drift, start: p.start || {}, keys: p.keys,
    limits: { ...DEFAULT_LIMITS, ...p.limits }, allowInside: !!p.allowInside,
  }));
}

export default { PRESETS, DEFAULTS, DEFAULT_LIMITS, FRAME, safeEaseName, describePresets };
