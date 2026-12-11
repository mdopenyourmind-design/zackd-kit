// s02_feld.js — S02 `feld` · câu 2 „Bundesliga-Spielfeld … 105 Meter? Falsch." (KE_HOACH mục 4 S02 + DUYET_TAI_SAN mục 4 + CONTRACT mục 2).
// Tài sản chỉ lấy từ common.js: createPitch (sân 84×121, threadPath, progressAtZ), createThread (sợi chỉ), createKmCounter (thẻ „Spielfeldlänge").
// Mốc đọc từ BEATS: s02 (vào, whipIn up), meter105 (đầu sợi chạm vạch xa, thẻ chốt = F01, forceRing + tick), falsch (sợi phóng ra khỏi khung, thẻ ẩn),
// s03 (ranh ra, whipOut down). Cú máy: rise_topdown fill 0,37 → 0,40, elev 56 → 64, azim −6 → 0, frameY 930 (CONTRACT 920, dời 10 px để hở thẻ ↔ khối sân ≥ 24 px cả lúc thẻ phóng ×1,06; to.frameY ghi tường minh: preset rise_topdown tự kéo frameY về 860 ở mốc cuối); cú lùi „Falsch." fill 0,40 → 0,32,
// elev 64 → 48, đích giữ nguyên (dời về vạch xa thì đầu sợi 120 m/s không rời khung phía trên).
// Đầu sợi: z(T) = đường đi từ z đầu threadPath tới vạch xa −F01/2 đúng lúc BEATS.meter105 (tăng tốc 0,30 s, đều, hãm 0,12 s; hàm của T),
// nằm yên tới BEATS.falsch rồi tăng tốc 0 → 120 m/s trong 0,3 s. Thẻ = quãng tính từ vạch gần (z = +F01/2), làm tròn mét, chốt F01 tại meter105.
// params.feld (tuỳ chọn): { ring (true), trail (true), counter (true) }. Anchors: thread_tip, pitch_center, far_line.
import * as THREE from 'three';
import { BEATS, LOOK, filmT, loadFacts, factValue, guardScene, createPitch, createThread, createKmCounter } from './common.js';
import { fxFromData } from '../../fx/index.js';

export const id = 'bv_feld';
export const duration = 4.09;

const ACC = 0.30, DEC = 0.12, V_OUT = 120, ACC_OUT = 0.30;
const SUBJ = { center: [0, 0, 0], size: [68, 0.1, 105] };

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s02, end = ctx.entry?.dur ?? (BEATS.s03 - BEATS.s02), fa = BEATS.falsch - t0;
  return { subject: SUBJ, analyticAnchors: true, near: 20, far: 3000,   // near/far chặt: tránh z-fight mặt cỏ ↔ hông sân ở cỡ xa
    shots: [
      { t0: 0, t1: fa, preset: 'rise_topdown', target: [0, 0, 0], from: { fill: 0.37, azim: -6, elev: 56, frameY: 930 }, to: { fill: 0.40, azim: 0, elev: 64, frameY: 930 },
        fStop: 11, whipIn: { dir: 'up', dur: 0.1, deg: 8 } },
      { t0: fa, t1: end, preset: 'custom', target: [0, 0, 0], to: { fill: 0.32, elev: 48 }, fStop: 11, ease: 'inOutSine',
        whipOut: { dir: 'down', dur: 0.1, deg: 8 } },
    ] };
};
export const config = { ...LOOK('pitch'), camera };

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params.feld || {}, facts = await loadFacts(ctx);
  s.F = factValue(facts, 'F01');                                  // 105 m (facts.json)
  s.pitch = createPitch(ctx); ctx.scene.add(s.pitch.group);
  s.thread = createThread(ctx, { points: s.pitch.threadPath, radius: s.pitch.threadRadius, name: 'soi_chi' }); ctx.scene.add(s.thread.group);
  s.z0 = s.pitch.threadPath[0][2]; s.xT = s.pitch.threadPath[0][0]; s.yT = s.pitch.threadPath[0][1];
  s.zNear = s.F / 2; s.zFar = -s.F / 2;
  s.D = s.z0 - s.zFar;                                            // quãng tới vạch xa
  s.Tt = BEATS.meter105 - BEATS.s02;
  s.v = s.D / (s.Tt - ACC / 2 - DEC / 2);                         // vận tốc đều
  s.counterOn = P.counter !== false;
  s.counter = createKmCounter(facts, { id: 'zaehler_105', header: 'Spielfeldlänge', unit: 'm', from: 0, to: 'F01', x: 735, y: 389,   // y 389 (CONTRACT 385): lò xo chốt phóng thẻ ×1,06 → mép trên 290 ≥ 288, không vào vùng chết
    
    t0: BEATS.s02 + 0.35, t1: BEATS.falsch, lockAt: BEATS.meter105, valueAt: (T) => Math.max(0, Math.min(s.F, s.z0 - s.zOf(T) - (s.z0 - s.zNear))) });
  s.zOf = (T) => {                                                // z đầu sợi theo giờ phim
    const tau = T - BEATS.s02;
    if (T >= BEATS.falsch) { const k = T - BEATS.falsch, d = k < ACC_OUT ? V_OUT * k * k / (2 * ACC_OUT) : V_OUT * ACC_OUT / 2 + V_OUT * (k - ACC_OUT); return s.zFar - d; }
    let d;
    if (tau <= 0) d = 0; else if (tau < ACC) d = s.v * tau * tau / (2 * ACC); else if (tau < s.Tt - DEC) d = s.v * ACC / 2 + s.v * (tau - ACC);
    else if (tau < s.Tt) d = s.D - s.v * (s.Tt - tau) * (s.Tt - tau) / (2 * DEC); else d = s.D;
    return s.z0 - d;
  };
  s.pOf = (T) => Math.max(0, Math.min(1, s.pitch.progressAtZ(s.zOf(T))));
  if (P.trail !== false) { s.trail = s.thread.makeTrail(ctx, (tt) => s.pOf(tt), { minSpeed: 30, fullSpeed: 90 }); ctx.scene.add(s.trail.object3D); }
  if (P.ring !== false) {
    const R = 3, life = 0.55;
    s.fx = fxFromData(ctx, [{ type: 'forceRing', id: 'vach_xa', at: [s.xT, 0.12, s.zFar], t0: BEATS.meter105, radius: R, speed: (2.2 * R) / life, rings: 1,
      color: '#FFFFFF', core: '#FFFFFF', normal: [0, 1, 0], width: 0.6, intensity: 6, bloom: 0.8, distort: 0, alpha: 1, seed: 3 }]);
  }
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.thread.setProgress(s.pOf(T));
  s.trail?.update(T);
  s.fx?.update(T);
}
export function anchors(t, ctx) {
  // P6 lead (DUYET_NHAP_1 mục 5): đầu sợi ra ngoài khung theo thiết kế ở khung whip vào và khi phóng lên → chỉ là neo chủ thể trong 3,55–7,15 s (không đổi hình)
  const s = ctx.state, T = filmT(ctx, t), out = { pitch_center: new THREE.Vector3(0, 0, 0), far_line: new THREE.Vector3(s.xT, 0.1, s.zFar) };
  if (T >= 3.55 && T <= 7.15) out.thread_tip = s.thread.tipPos.clone();
  return out;
}
export function overlay(g, t, ctx) { if (ctx.state.counterOn) ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counterOn ? ctx.state.counter.boxes(filmT(ctx, t), ctx) : []; }
export function dispose(ctx) { const s = ctx.state; s.fx?.dispose?.(); s.trail?.dispose?.(); s.soft?.dispose?.(); }
