// s02_tief — S02 `tief` (KE_HOACH mục 4): đổi thế giới lần 1. Máy lặn từ trên mặt da (elev 42°, sát phần nhô) xuống mặt cắt trong 0,8 s,
// rồi push_macro nhẹ fill 0,34 → 0,38 (azim −9°, elev 11°, đích splinter_mid, frameY 800, f/9).
// Thước dọc (lớp 2D) ở x ≈ 775 từ mặt da xuống ngang mũi dằm, mọc trong BEATS.dive + 0,65 → +0,90; nhãn „z. B. 2,4 mm" do project.json khai (F01).
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, PAL, ss } from './common.js';

export const id = 'splinters_tief';
export const duration = 1.7;
const camera = (ctx) => ({ subject: ctx.state.sec?.subject, near: 0.02, far: 80, shots: [
  { t0: 0, t1: 0.8, preset: 'custom', target: 'splinter_mid', from: { dist: 1.3, elev: 50, azim: -9, frameY: 900 }, to: { fill: 0.34, elev: 11, azim: -9, frameY: 800 }, ease: 'inOutSine', limits: false, fStop: 9, whipIn: { dir: 'down', dur: 0.05, deg: 5 } },
  { t0: 0.8, preset: 'push_macro', target: 'splinter_mid', from: { fill: 0.34, elev: 11, azim: -9, frameY: 800 }, to: { fill: 0.38, azim: -8, elev: 11 }, fStop: 9 },
] });
export const config = { ...SECTION_CONFIG({ fStop: 9, post: { motion: { whip: true, maxPx: 60 } } }), camera };

export async function setup(ctx) { await setupSection(ctx); }
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T); s.focusPoint.copy(s.sec.focusAt(T));
}
const _v = new THREE.Vector3(), RX = 380;   // thước bên TRÁI dằm (nhãn „z. B. 2,4 mm“ ở x ≥ 800, dây nhãn đi sang phải)
function proj(ctx, p) { _v.copy(p).project(ctx.camera); return [(_v.x + 1) / 2 * ctx.format.W, (1 - _v.y) / 2 * ctx.format.H]; }
export function overlay(g, t, ctx) {
  const T = filmT(ctx, t), k = ss(BEATS.dive + 0.65, BEATS.dive + 0.9, T); if (k <= 0.002) return;
  const a = ctx.state.sec.anchors(T), u = ctx.format.u;
  const top = proj(ctx, a.skin_entry), bot = proj(ctx, a.splinter_tip), x = RX * u, y0 = top[1], y1 = y0 + (bot[1] - y0) * k;
  g.save(); g.lineCap = 'round';
  for (const [w, c] of [[9 * u, PAL.ink], [4 * u, '#FFFFFF']]) {
    g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1);
    g.moveTo(x - 12 * u, y0); g.lineTo(x + 12 * u, y0); if (k > 0.98) { g.moveTo(x - 12 * u, y1); g.lineTo(x + 12 * u, y1); } g.stroke();
  }
  g.restore();
}
export function textBoxes(t, ctx) {   // khai hộp thước cho qa_safe (đồ hoạ 2D, không phải chữ)
  const T = filmT(ctx, t), k = ss(BEATS.dive + 0.65, BEATS.dive + 0.9, T); if (k <= 0.002) return [];
  const a = ctx.state.sec.anchors(T), y0 = proj(ctx, a.skin_entry)[1] / ctx.format.u, y1 = proj(ctx, a.splinter_tip)[1] / ctx.format.u;
  const ya = Math.min(y0, y1), yb = Math.max(y0, y0 + (y1 - y0) * k);
  return [{ id: 'thuoc_24', text: '', kind: 'graphic', group: 'thuoc', x: RX - 18, y: ya - 8, w: 36, h: yb - ya + 16 }];
}
// neo nhãn „z. B. 2,4 mm“ (mũi dằm) chỉ trả từ khi máy đã hãm (mũi dằm ở trong dải an toàn); lúc lặn trả giữa dằm
export function anchors(t, ctx) { const a = ctx.state.sec.anchors(filmT(ctx, t)); return t >= 0.6 ? { splinter_mid: a.splinter_mid, splinter_tip: a.splinter_tip } : { splinter_mid: a.splinter_mid }; }   // splinter_mid luôn có (đích máy)
export function dispose(ctx) { ctx.state.soft?.dispose(); }
