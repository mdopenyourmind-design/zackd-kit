// s09_flug — S09 `parabellum` (BEATS.s09–s10, 4,25 s) + S10 `joule` (BEATS.s10–s11, 3,29 s) · câu 6 + câu 7 nửa đầu · Sonnet. KE_HOACH 4/S09, S10 + CONTRACT (giọng thật).
// BAY (1 u = 1 mm): đạn ×1 đứng yên ở gốc (tâm), thế giới trôi về −x; vạch tốc độ cho cảm giác nhanh; look 'flight' (khung nòng sẫm đầu S09 sáng TB 0,452 < 0,48 — exposure 1,2 chỉ nhích +0,002 vì phông không chịu exposure → giữ 1,10; nòng rời khung sau ≈ 0,35 s).
// S09: whipIn phải; máy azim −12 → +8 (px/mm 34 → 36) rồi vòng ra +8 → +24,6 trong 0,6 s cuối (liền máy sang S10 — tốc độ góc ≈ 28°/s cả hai bên ranh).
//   Nòng hiện đại (tạm khép: mũi đạn ló 3 mm) lùi về trái ngay khi bắn (BEATS.eine + 0,11): chớp 2 khung #FFE9A8 + 18 tia lửa + 40 hạt khói ở miệng nòng, nòng ra khỏi khung trong ≈ 0,35 s;
//   đạn xoay 2,2 vòng/s; vạch tốc độ × 1,6 từ trifft; vòng vàng R 7 mm tại parabellum; thẻ „bis zu ca. / 1.400 km/h / (je nach Munition)" (F07) đếm từ trifft, chốt tại kmh.
// S10: máy trước-bên azim +24,6 → +58 (1,2 s, 28°/s), elev 5 → 8, 36 → 30 px/mm, đích (540, 900), rồi drift → +62; whipOut phải 0,1 s cuối.
//   fuenfhundert: mũi tên lực key sau đáy đạn (mag 0,4 → 1,2 → 0,8) + thẻ trái „Energie, ca. 500 J" (F08); vierundsechzig − 0,20: vòng vàng ở chỗ to nhất của đạn, đĩa vàng trong tách khỏi mũi
//   và trượt +14 mm trong 0,5 s; thẻ phải „Querschnitt 64 mm²" (F09) tại vierundsechzig. Hai thẻ createStatCard (hộp x 110–475 và 560–902, nhóm karten_s10).
// Neo: bullet_tip, bullet_base, bullet_center (trong khung). Tài sản chỉ từ common.js (+ fx kit: forcefield, arrows).
import * as THREE from 'three';
import { BEATS, LOOK, FLIGHT_CAM, PAL, camPose, filmT, easeOut, ss, loadFacts, guardScene, createFlightStage, createStatCard } from './common.js';
import { createImpact } from '../../fx/impact.js';
import { createParticles } from '../../fx/particles.js';
import { createForceRing } from '../../fx/forcefield.js';
import { createForceArrow } from '../../fx/arrows.js';

export const id = 'aa_flug';
export const duration = 4.25;

const T_FIRE = BEATS.eine + 0.11;                      // bắn (chớp nòng): sau tiếng „Eine" (19,11)
const X_MOUTH = 7.75 - 3;                              // miệng nòng lúc đầu: mũi đạn (x +7,75) ló 3 mm
const T_RING = BEATS.vierundsechzig - 0.20;            // vòng vàng ở chỗ to nhất
const T_DISC = T_RING + 0.10;                          // đĩa tách khỏi mũi
const WORLD_V = 100;                                   // mm/s: khói / tia lửa trôi về −x cùng thế giới (đạn đứng yên ở gốc)
const mouthX = (T) => { const dt = Math.max(0, T - T_FIRE); return X_MOUTH - 60 * dt - 160 * dt * dt; };

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s09, d = ctx.entry?.dur ?? duration;
  const P = (o) => camPose(FLIGHT_CAM, o);
  const base = { preset: 'custom', target: [0, 0, 0], fStop: FLIGHT_CAM.fStop, focus: 'target', limits: { ang: 60, log: 1.2 } };
  const subject = { center: [0, 0, 0], size: [15.5, 9, 9] };
  if (t0 < BEATS.s10 - 1e-6) {
    return { subject, shots: [
      { ...base, t0: 0, t1: d - 0.6, from: P({ px: 34, azim: -12 }), to: P({ px: 36, azim: 8 }), ease: 'linear', drift: 0.1, whipIn: { dir: 'right', dur: 0.1, deg: 8 } },
      { ...base, t1: d, to: P({ px: 36, azim: 24.6 }), ease: 'linear', drift: 0.1 },
    ] };
  }
  return { subject, shots: [
    { ...base, t0: 0, t1: 1.2, from: P({ px: 36, azim: 24.6, elev: 5 }), to: P({ px: 30, azim: 58, elev: 8, frameX: 540, frameY: 900 }), ease: 'linear', drift: 0.1 },
    { ...base, t1: d, to: P({ px: 30, azim: 62, elev: 8, frameX: 540, frameY: 900 }), drift: 0.1, whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
  ] };
};
export const config = { ...LOOK('flight'), camera, physics: (ctx) => ctx.state.st?.physics() };

export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx), t0 = ctx.params?.t0 ?? BEATS.s09;
  s.isS10 = t0 >= BEATS.s10 - 1e-6;
  const st = s.st = await createFlightStage(ctx, { muzzle: !s.isS10, lines: true, ring: s.isS10 });
  s.cards = [];
  if (!s.isS10) {
    // chớp nòng (chớp 2 khung + tia lửa) + khói: dựng bằng fx của kit theo ĐƠN VỊ mm (createMuzzleBlast của common.js cỡ mm cho hạt khói Ø 20–50 mm = che cả khung);
    // cả nhóm trôi về −x cùng thế giới (WORLD_V) — đạn đứng yên ở gốc, khói để lại sau đuôi
    const at = [X_MOUTH + 0.2, 0, 0];
    s.blast = new THREE.Group(); s.blast.name = 'chop_nong';
    s.imp = createImpact(ctx, { at, normal: [1, 0, 0], t0: T_FIRE, seed: 41, scale: 1, ring: false, debris: false, dust: false, shake: false,
      flash: { color: PAL.spark1, frames: 2, reach: 30, size: 6, intensity: 4 },
      sparks: { count: 18, cone: 38, dir: [1, 0, 0], g: 0, speed: [40, 110], life: [0.12, 0.3], width: [0.15, 0.3], colors: [PAL.spark0, PAL.spark1, PAL.spark2, '#B4561E'] } });
    s.smoke = createParticles(ctx, { mode: 'burst', shape: 'dust', at, dir: [1, 0.35, 0], cone: 45, t0: T_FIRE, emit: 0.08, count: 40, color: PAL.smoke, speed: [12, 36], drag: 1.8, life: [0.6, 1.0],
      size: [1.6, 3.0], grow: 1.2, g: 0, spin: [0.2, 0.8], seed: 43, material: { opacity: 0.4 } });
    s.blast.add(s.imp.object3D, s.smoke.object3D); ctx.scene.add(s.blast);
    s.ring0 = createForceRing(ctx, { at: [0, 0, 0], t0: BEATS.parabellum, radius: 7, rings: 1, speed: 25, color: '#FDE047', core: '#FFF6C2', intensity: 5, distort: 0, normal: [0, 0, 1], width: 0.35 });
    ctx.scene.add(s.ring0.object3D);
    s.cards.push(createStatCard(facts, { id: 'karte_1400', header: 'bis zu ca.', footer: '(je nach Munition)', unit: 'km/h', from: 0, to: 'F07', x: 540, y: 405,
      t0: BEATS.trifft, t1: BEATS.s10 - 0.05, count: [BEATS.trifft, BEATS.kmh], lockAt: BEATS.kmh }));
  } else {
    s.arrow = createForceArrow(ctx, { at: [-7.75 - 0.6, 0, 0], dir: [1, 0, 0], mode: 'push', size: 14, color: '#FDE047', t0: BEATS.fuenfhundert, t1: BEATS.s11 - 0.05, grow: 0.15, pulse: 0.05,
      mag: [[BEATS.fuenfhundert, 0.4], [BEATS.fuenfhundert + 0.5, 1.2], [BEATS.fuenfhundert + 1.2, 0.8]] });
    ctx.scene.add(s.arrow.object3D);
    s.cards.push(createStatCard(facts, { id: 'karte_500', group: 'karten_s10', header: 'Energie, ca.', footer: 'je nach Munition {F08:lo}–{F08:hi} J', unit: 'J', from: 0, to: 'F08', x: 292, y: 450, minW: 400, scale: 0.9,
      t0: BEATS.fuenfhundert, t1: BEATS.s11 - 0.05, count: [BEATS.fuenfhundert, BEATS.fuenfhundert + 0.7] }));
    s.cards.push(createStatCard(facts, { id: 'karte_64', group: 'karten_s10', header: 'Querschnitt', unit: 'mm²', from: 0, to: 'F09', x: 722, y: 450, minW: 400, scale: 0.9,
      t0: BEATS.vierundsechzig, t1: BEATS.s11 - 0.05, count: [BEATS.vierundsechzig, BEATS.vierundsechzig + 0.6] }));
  }
  s.stats = {};
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), st = s.st;
  st.bullet.setSpin(2 * Math.PI * 2.2 * (T - BEATS.s09));
  st.lines.update(T, { t0: BEATS.s09, boostAt: BEATS.trifft, boost: 1.6 });
  if (!s.isS10) {
    st.muzzle.group.position.x = mouthX(T);
    s.blast.position.x = -WORLD_V * Math.max(0, T - T_FIRE); s.imp.update(T); s.smoke.update(T); s.ring0.update(T);
    s.stats = { T: +T.toFixed(3), mouthX: +mouthX(T).toFixed(2), card: s.cards[0].valueAt(T) };
  } else {
    s.arrow.update(T);
    st.area.set({ ring: ss(T_RING, T_RING + 0.15, T), disc: ss(T_DISC, T_DISC + 0.15, T), discX: 14 * easeOut((T - T_DISC) / 0.5) });
    s.stats = { T: +T.toFixed(3), card500: s.cards[0].valueAt(T), card64: s.cards[1].valueAt(T), discX: +(14 * easeOut((T - T_DISC) / 0.5)).toFixed(2) };
  }
}
export function anchors(t, ctx) { return ctx.state.st.anchors(); }
export function overlay(g, t, ctx) { const T = filmT(ctx, t); for (const c of ctx.state.cards) c.draw(g, T, ctx); }
export function textBoxes(t, ctx) { const T = filmT(ctx, t); return ctx.state.cards.flatMap((c) => c.boxes(T, ctx)); }
void THREE;
