// s14b_loop — S14b (BEATS.alles − 0,22 → T = 1,64 s, MẶT CẮT) · câu 10 nửa sau „alles entscheidet sich …" · Sonnet. KE_HOACH 4/S14 + CONTRACT mục 4.9. KHUNG CUỐI = KHUNG 0 CỦA S01 (vòng lặp).
// Cùng LOOK('section', exposure 1,02) và cùng tài sản với s01_schnitt.js: tấm thép nguyên (k = 0), đạn đồng x_mũi = −3,5 − V0 · (T − t) (tại T đúng −3,5 như khung 0 S01),
// góc xoay 2π · LOOP_SPIN · T (LOOP_SPIN = round(0,25 T) / T → góc ở T trùng góc ở 0). Không thước, không vệt lực, không mảnh, không chữ ở khung cuối (phụ đề dừng ở BEATS.sichEnd + 0,06).
// ĐÈN KHOÁ THEO TƯ THẾ MÁY (core/lights.js: đèn + xoay env khoá theo máy ở GIỮA cảnh, look.lock): mặt thép bóng rất nhạy với góc đèn → S01 khoá ở tư thế sau hook_snap (46 px/mm, azim −8, elev 4, đích x_px 810,5)
// nên khung cuối S14b phải khoá ĐÚNG tư thế đó, nếu không mặt thép sáng hơn ≈ 11 % (PSNR 28,5 dB so với khung 0). Vì vậy: look.lock = 0 và máy BẮT ĐẦU ở tư thế đó (lúc đang hoà từ S14a) rồi LẮNG VỀ
// 40 px/mm (azim −6, elev 4) = MACRO_CAM tới T − 0,60, GIỮ ĐÚNG MACRO_CAM (drift 0) tới T. (Kế hoạch ghi push 27 → 40 px/mm; cú lắng 46 → 40 là hình ngược của hook_snap đầu S01 → vòng lặp liền nhịp.)
import { BEATS, V0, LOOP_SPIN, LOOK, MACRO_CAM, camPose, filmT, guardScene, physicsConfig, createSectionStage } from './common.js';
import * as THREE from 'three';

export const id = 'aa_loop_b';
export const duration = 1.64;

const S01_LOCK = { px: 46, azim: -8, elev: 4, frameX: 730 + 70 * 46 / 40, frameY: 840 };   // tư thế máy S01 ở giữa cảnh (đèn khoá)
const camera = (ctx) => {
  const d = ctx.entry?.dur ?? duration, a = d - 0.60;
  const from = camPose(MACRO_CAM, S01_LOCK), hold = camPose(MACRO_CAM);
  const base = { preset: 'custom', target: [0, 0, 0], fStop: MACRO_CAM.fStop, focus: 'target' };
  return { subject: { center: [0, 0, -6], size: [30, 20, 14] }, analyticAnchors: true, shots: [
    { ...base, t0: 0, t1: a, from, to: hold, ease: 'inOutSine', drift: 0.1, limits: { log: 0.8, ang: 30 } },
    { ...base, t1: d, to: { ...hold }, drift: 0 },
  ] };
};
export const config = {
  ...LOOK('section', { look: { exposure: 1.02, lock: 0 } }), camera,
  physics: (ctx) => (ctx.state.st ? physicsConfig('section', [
    { name: 'dan_9mm', object: ctx.state.st.bullet.group, role: 'solid', support: 'none' },
    { name: 'tam_thep', object: ctx.state.st.section.group, role: 'solid', support: 'fixed' },
  ]) : []),
};

const tipAt = (T) => -3.5 - V0 * (BEATS.T - T);
export async function setup(ctx) {
  const s = ctx.state;
  s.st = await createSectionStage(ctx, { shards: false, gauge: false });
  s.stats = {};
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.st.set({ k: 0, tipX: tipAt(T), mushroom: 0, spin: 2 * Math.PI * LOOP_SPIN * T });
  s.stats = { T: +T.toFixed(3), tipX: +tipAt(T).toFixed(3) };
}
export function anchors(t, ctx) {
  const a = ctx.state.st.bullet.anchors();
  return { bullet_tip: a.bullet_tip, plate_front: new THREE.Vector3(0, 0, 0) };
}
