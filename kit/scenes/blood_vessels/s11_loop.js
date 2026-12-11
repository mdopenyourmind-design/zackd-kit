// s11_loop.js — S11 `loop` (BEATS.s11–T, 3,47 s) · câu 9 „Sechzig Sekunden. Genau jetzt, in dir." — khung CUỐI = khung 0 của S01 (video lặp).
// Tài sản: createHandRig + HAND_CAM / HAND_SUBJECT / HAND_SHOT của common.js (KHÔNG giữ số riêng; S01 khung 0 dùng cùng HAND_SHOT()). Look = LOOK('hand') như S01.
// Cú máy: pull_scale fill 1,50 → HAND_CAM.fill (0,47), azim 20 → 12, elev 10 → 6, đích từ tâm gan tay (0;7;0) về tâm HAND_SUBJECT, frameY → 830, xong ở BEATS.T − 0,83;
// rồi giữ ĐÚNG HAND_SHOT() (drift 0) tới hết shot. Cảnh có drift tắt dần 0,5 s ở hai đầu cảnh nên khung cuối không rung.
// Mạch: rig.update(T, {}) — drain 0, không sóng riêng, không fill; nhịp F_PULSE theo giờ phim toàn phim nên pha ở BEATS.T trùng pha ở 0. Không sợi chỉ, không lỗ ở đầu ngón.
// params.loop (tuỳ chọn): { holdFrom (BEATS.T − 0,83) }. Anchors: rig.anchors() (index_tip, palm, wrist).
import { BEATS, LOOK, filmT, guardScene, createHandRig, HAND_CAM, HAND_SUBJECT, HAND_SHOT } from './common.js';

export const id = 'bv_loop';
export const duration = 3.47;

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s11, end = ctx.entry?.dur ?? (BEATS.T - BEATS.s11), tp = (ctx.params?.loop?.holdFrom ?? (BEATS.T - 0.83)) - t0;
  return { subject: { ...HAND_SUBJECT }, near: 0.3, far: 3000, shots: [
    { t0: 0, t1: tp, preset: 'pull_scale', subject: { ...HAND_SUBJECT }, target: [0, 7, 0], from: { fill: 1.5, azim: 20, elev: 10, frameY: HAND_CAM.frameY },
      to: { fill: HAND_CAM.fill, azim: HAND_CAM.azim, elev: HAND_CAM.elev, frameY: HAND_CAM.frameY, target: [...HAND_SUBJECT.center] }, fStop: HAND_CAM.fStop, focus: 'surface', drift: 0.1 },
    HAND_SHOT({ t0: tp, t1: end }),
  ] };
};
// subject của look = đúng hộp S01 dùng (HAND_SUBJECT) để ánh sáng / DOF / SSS giống S01 ở khung 0
const SUBJECT_BOX = (() => { const c = HAND_SUBJECT.center, z = HAND_SUBJECT.size; return [[c[0] - z[0] / 2, c[1] - z[1] / 2, c[2] - z[2] / 2], [c[0] + z[0] / 2, c[1] + z[1] / 2, c[2] + z[2] / 2]]; })();
export const config = { ...LOOK('hand'), camera, subject: () => SUBJECT_BOX };

export async function setup(ctx) {
  ctx.state.rig = await createHandRig(ctx);
  guardScene(ctx);
}
export function update(t, ctx) { ctx.state.rig.update(filmT(ctx, t), {}); }
// P6 lead (DUYET_NHAP_1 mục 5): cận gan tay đầu shot → đầu ngón trỏ và cổ tay ngoài khung theo thiết kế; chỉ là neo chủ thể từ 35,30 s (không đổi hình)
export function anchors(t, ctx) {
  const a = ctx.state.rig.anchors();
  if (filmT(ctx, t) < 35.30) { delete a.index_tip; delete a.wrist; }
  return a;
}
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
