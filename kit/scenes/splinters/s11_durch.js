// s11_durch — S11 `durch` (KE_HOACH mục 4 + DUYET mục 6): đổi thế giới lần 2 — máy trồi từ mặt cắt lên mặt da (rise_topdown elev 8° → 38°,
// cỡ × 0,80, azim +6° → 0°, đích skin_entry, frameY 1056 → 860, f/8). Tấm da phủ trước mặt cắt mở dần theo độ cao máy (elev 16° → 30°) để
// cuối shot là "cảnh quan da" không lộ mặt cắt. Vòm sưng xẹp 1 → 0,5 (common.js); BEATS.durch: đầu dằm chọc thủng, hạt mủ trào rồi đọng.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, ss } from './common.js';

export const id = 'splinters_durch';
export const duration = 2.84;
const camera = (ctx) => ({ subject: ctx.state.sec?.subject, near: 0.02, far: 80,
  // DUYET_NHAP mục 5: elev ≥ 30° từ 0,8 s (28,3 s), mặt da ≥ 65 % khung sau đó
  shots: [{ preset: 'custom', target: 'skin_entry', from: { fill: 0.6, elev: 8, azim: 6, frameY: 1056 }, fStop: 11, focus: 'target', ease: 'linear', limits: { ang: 60, fov: 30, log: 1.2 },
    keys: [{ s: 0 }, { s: 0.8, elev: 31, azim: 2, frameY: 900, mFill: 0.88 }, { at: 1, elev: 38, azim: 0, frameY: 860, mFill: 0.8 }] }] });
export const config = { ...SECTION_CONFIG({ fStop: 11 }), camera };   // f/11: mặt da nằm nghiêng sát máy, f/8 làm mờ tiền cảnh 27,7 % (> 25 %)

export async function setup(ctx) { await setupSection(ctx, { surface: true, flushBoost: 1.8 }); }
const _v = new THREE.Vector3();
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec;
  sec.update(T); s.focusPoint.copy(sec.anchors(T).splinter_top);
  // độ cao máy so với đích → mở tấm da phủ (mép trước giữ ở mặt cắt)
  const e = sec.anchors(T).skin_entry, d = _v.copy(ctx.camera.position).sub(e), elev = Math.asin(Math.min(1, Math.max(-1, d.y / d.length()))) * 180 / Math.PI;
  const k = Math.max(1e-3, ss(17, 20, elev)), m = sec.apron.mesh, Z1 = sec.block.Z1;   // mở trong ≈ 6 khung (không để mép cứng lâu)
  m.scale.z = k; m.position.z = Z1 * (1 - k); m.visible = k > 0.002;
}
export function anchors(t, ctx) { const a = ctx.state.sec.anchors(filmT(ctx, t)); return { skin_entry: a.skin_entry, splinter_top: a.splinter_top }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
