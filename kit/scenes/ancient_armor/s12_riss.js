// s12_riss — S12 · BEATS.s12 – BEATS.s13 (28,60 – 32,32) · câu 8 · lead Opus · KHUNG CHỮ KÝ. KE_HOACH 4/S12 + CONTRACT mục 4.1–4.2.
// MẶT CẮT: đầu shot = MACRO_CAM; đạn vào từ trái (slow-motion), chạm tC = reisst − 0,25 (tia lửa MẶT TRƯỚC + rung 0,3°), phồng tới tR = reisst,
// xé cánh hoa trong 0,45 s (cánh mở theo đạn), mảnh nêm thép bung ra sau ở splitter − 0,05; máy trượt + kéo lùi 40 → 30 px/mm (thép x 800 → 430).
// Nhãn hai dòng „Simulation, 2-mm-Stahl / dickere Platten des 16. Jh. waren stärker" (F11) suốt shot; thước „≈ 2 mm" tới tC + 0,10.
import * as THREE from 'three';
import { BEATS, S12, LOOK, MACRO_CAM, RISS_END_CAM, filmT, guardScene, distForPx, physicsConfig, shakeAt, sparksAt, ss, createSectionStage, createNote } from './common.js';

export const id = 'aa_riss';
export const duration = 3.72;
const { tC, tR } = S12;
const TEAR = 0.45, V_AFTER = 8, SPIN = 0.6;
// mũi đạn (mm) theo giờ phim: −14 ở đầu shot → 0 ở tC → mặt trước tấm (k 0 → 1) → 6,0 ở tR + 0,45 → 8 mm/s
function tipAt(T, sec) {
  const t0 = BEATS.s12;
  if (T <= tC) return -14 + 14 * (T - t0) / (tC - t0);
  if (T <= tR) return sec.frontX((T - tC) / (tR - tC)) - 0.02;
  const x1 = sec.frontX(1) - 0.02;
  if (T <= tR + TEAR) { const u = (T - tR) / TEAR; return x1 + (6.0 - x1) * u; }
  return 6.0 + V_AFTER * (T - tR - TEAR);
}
const kAt = (T) => (T <= tC ? 0 : T <= tR ? (T - tC) / (tR - tC) : 1 + Math.min(1, (T - tR) / TEAR));
const mAt = (T) => (T <= tC ? 0 : T <= tR ? 0.6 * (T - tC) / (tR - tC) : 0.6 + 0.4 * Math.min(1, (T - tR) / TEAR));
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s12, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  const hold = { dist: MACRO_CAM.dist, azim: MACRO_CAM.azim, elev: MACRO_CAM.elev, frameX: MACRO_CAM.frameX, frameY: MACRO_CAM.frameY };
  const end = { dist: RISS_END_CAM.dist, azim: RISS_END_CAM.azim, elev: RISS_END_CAM.elev, frameX: RISS_END_CAM.frameX, frameY: RISS_END_CAM.frameY };
  return {
    subject: { center: [0, 0, -6], size: [30, 20, 14] }, analyticAnchors: true,
    shots: [
      { t0: 0, t1: L(tC), preset: 'custom', target: [0, 0, 0], from: hold, to: { ...hold, drift: 0.1 }, fStop: 8, focus: 'target', drift: 0.1, whipIn: { dir: 'right', dur: 0.1, deg: 8 } },
      { t1: L(tC + 1.0), preset: 'custom', target: [0, 0, 0], to: { ...end, drift: 0.1 }, ease: 'inOutSine', fStop: 8, focus: 'target', limits: { log: 0.8, ang: 20 } },
      { t1: d, preset: 'custom', target: [0, 0, 0], to: { ...end, dist: distForPx(29), drift: 0.12 }, fStop: 8, focus: 'target', whipOut: { dir: 'right', dur: 0.1, deg: 8 } },
    ],
  };
};
export const config = {
  ...LOOK('section', { look: { exposure: 1.02 } }), camera,
  physics: (ctx) => (ctx.state.st ? physicsConfig('section', [
    { name: 'dan_9mm', object: ctx.state.st.bullet.group, role: 'solid', support: 'none' },
    { name: 'tam_thep', object: ctx.state.st.section.group, role: 'solid', support: 'fixed' },
  ], [{ a: 'dan_9mm', b: 'tam_thep', type: 'allow_overlap', timeWindow: [tC - (ctx.params?.t0 ?? BEATS.s12) - 0.05, 99] }]) : []),
};

export async function setup(ctx) {
  const s = ctx.state;
  s.st = await createSectionStage(ctx, { shards: true, gauge: true });
  const g = s.st.gauge.at;
  s.gaugePt = new THREE.Vector3((g.x0 + g.x1) / 2, g.y, 0.3);
  s.sparks = sparksAt(ctx, { at: [-0.3, 0, 0], dir: [-1, 0, 0], t0: tC, count: 12, cone: 75, speed: [12, 40], width: [0.06, 0.14], g: 0, seed: 1201 });
  ctx.scene.add(s.sparks.object3D);
  s.note = createNote({ id: 'simulation_s12', lines: ['Simulation, 2-mm-Stahl', 'dickere Platten des 16. Jh. waren stärker'], box: [96, 300, 918, 404], key: 'info',
    t0: BEATS.s12 + 0.10, t1: BEATS.s13 - 0.10 });
  s.stats = {};
  guardScene(ctx);
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.st.section;
  const k = kAt(T), m = mAt(T), tip = tipAt(T, sec);
  const ga = (1 - ss(tC + 0.0, tC + 0.12, T)) * ss(BEATS.s12 + 0.08, BEATS.s12 + 0.2, T);
  s.st.set({ k, mushroom: m, tipX: tip, spin: 2 * Math.PI * SPIN * (T - BEATS.s12), gaugeK: 1, gaugeAlpha: ga, tau: T });
  s.sparks.update(T);
  shakeAt(ctx.camera, T, [{ t0: tC, amp: 0.3, seed: 12 }]);
  s.stats = { T: +T.toFixed(3), k: +k.toFixed(3), tipX: +tip.toFixed(2), shards: s.st.shards.count(T), big: s.st.shards.countBig(T), hole: +sec.holeR().toFixed(2) };
}
export function anchors(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), out = { plate_front: s.st.section.anchors().plate_front, cut_face: new THREE.Vector3(1, 6, 0) };
  if (T < tC + 0.1) out.gauge = s.gaugePt.clone();
  if (T > BEATS.s12 + 0.25 && T < 31.4) out.bullet_tip = s.st.bullet.anchors().bullet_tip;
  return out;
}
export function overlay(g, t, ctx) { ctx.state.note.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.note.boxes(filmT(ctx, t), ctx); }
