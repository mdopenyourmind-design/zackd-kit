// light_pinzette.js — S03 `pinzette` · câu 2 „Keine Pinzette kriegt ihn zu fassen?" (KE_HOACH_CHI_TIET mục 4, S03)
// Thế giới = createSection (giờ phim). Nhíp thép (props.tweezers qua makeTweezers) hạ từ trên, khép kẹp phần nhô của dằm, rồi BEATS.snap:
// phần nhô (sec.stubRoot) bị giật gãy — bật lên-phải khỏi khung (xoay 35°), da lõm thêm rồi nảy lại, nhíp trượt lên không. Tay cầm nhíp ngoài khung.
// Mốc (đọc từ BEATS.snap = 4,05, tương đối): hạ SNAP−0,90 → SNAP−0,20 (0,9 u, ease out); khép SNAP−0,20 → SNAP−0,05; gãy SNAP; lõm SNAP−0,05 → +0,05, nảy xong +0,25;
// nhíp trượt lên 0,25 u SNAP+0,05 → +0,55; phần nhô rời khung trước SNAP+0,50.
// Cú máy: params.camera (rise_topdown rút gọn elev 6° → 22°, azim −9° → −6°, đích skin_entry, frameY 700, f/9).
// Chữ do lead khai: phụ đề „Keine *Pinzette*?". Anchor trả ra: skin_entry, splinter_top (đầu gãy còn lại dưới da).
// SFX: tick kim loại BEATS.snap−0,15 (khép) và +0,15; pop nhỏ tại da nảy (SNAP+0,05).
// params.pinzette (tuỳ chọn): { length (2,2 u), grip (0,09 — cao điểm kẹp trên mặt da, u), open (0,16), closed (0,03) }.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, keyed, ss, sm, createTweezers, nanGuard } from './common.js';
import { placeTweezers, D2R, fixDupNames } from './light__shared.js';

export const id = 'splinters_pinzette';
export const duration = 1.71;
// cú máy mặc định (KE_HOACH S03 + DUYET mục 7: cỡ × 1,0): params.camera của project.json ghi đè nếu có
const camera = (ctx) => ({ subject: ctx.state.sec ? ctx.state.sec.subject : undefined, near: 0.02, far: 80,
  shots: [{ preset: 'rise_topdown', target: 'skin_entry', from: { fill: 0.36, elev: 6, azim: -9, frameY: 700 }, to: { fill: 0.36, elev: 22, azim: -6, frameY: 700 }, fStop: 9 }] });
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

const TOTAIL = new THREE.Vector3(0.25, 1, 0.35).normalize();     // từ mũi về đuôi nhíp: lên, hơi sang phải, hơi về máy
// DUYET_NHAP mục 7 (lead sửa): nhíp BẢN DẸT createTweezers, mặt rộng quay về máy → trục kẹp ⟂ (hướng máy, trục nhíp), nằm trong mặt phẳng khung
const PINCH = new THREE.Vector3().crossVectors(new THREE.Vector3(...[-0.12, 0.25, 0.96]).normalize(), TOTAIL).normalize().toArray();

export async function setup(ctx) {
  const s = ctx.state, P = (ctx.params && ctx.params.pinzette) || {};
  const sec = fixDupNames(await setupSection(ctx));
  s.tw = createTweezers(ctx, { length: P.length ?? 2.2 }); s.tw.root.traverse((m) => { if (m.isMesh) nanGuard(m.material); });
  ctx.scene.add(s.tw.root);
  const SN = BEATS.snap;
  const A = sec.anchors(SN);
  s.grip = A.skin_entry.clone().addScaledVector(sec.axis, P.grip ?? 0.09); s.grip.z = A.splinter_tip.z;
  s.open = P.open ?? 0.16; s.closed = P.closed ?? 0.03; s.hold = P.hold ?? 0.075;   // hold: khe khi đang kẹp dằm (dằm rộng 0,082)
  s.down = keyed([{ t: SN - 0.9, v: 0.9 }, { t: SN - 0.2, v: 0 }]);               // khoảng cách mũi tới điểm kẹp, ease mượt
  s.gap = keyed([{ t: SN - 0.2, v: s.open }, { t: SN - 0.05, v: s.hold }, { t: SN + 0.02, v: s.hold }, { t: SN + 0.10, v: s.closed }]);   // kẹp dằm rồi khép hụt
  s.press = keyed([{ t: SN - 0.05, v: 0 }, { t: SN + 0.05, v: 0.02 }, { t: SN + 0.25, v: 0 }]);   // nhíp ấn xuống
  s.rise = keyed([{ t: SN + 0.05, v: 0 }, { t: SN + 0.55, v: 0.25 }]);
  s.dent = keyed([{ t: SN - 0.05, v: 0 }, { t: SN + 0.05, v: 1 }, { t: SN + 0.16, v: -0.15 }, { t: SN + 0.25, v: 0.05 }, { t: SN + 0.3, v: 0 }]);
  s.pivot = A.splinter_top.clone();
  // lỗ da sau khi nửa trên bị rút ra (DUYET mục 3: còn 0,03 u): đĩa tối nhỏ trên mặt da tại chỗ cắm, xuất hiện lúc gãy
  const hm = new THREE.MeshStandardMaterial({ color: '#4A1414', roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  s.hole = new THREE.Mesh(new THREE.CircleGeometry(1, 28), hm); s.hole.rotation.x = -Math.PI / 2; s.hole.name = 'lo_da';
  s.hole.userData.qaIgnore = s.hole.userData.camIgnore = s.hole.userData.lookIgnore = true;
  s.holeAt = new THREE.Vector3(A.skin_entry.x, sec.block.top(A.skin_entry.x, sec.block.Z1 - 0.03) + 0.003, sec.block.Z1 - 0.03);
  ctx.scene.add(s.hole);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec, SN = BEATS.snap, P = (ctx.params && ctx.params.pinzette) || {};
  sec.update(T);
  // ---- nhíp: hạ → khép → ấn → trượt lên (đi theo trục TOTAIL; sau gãy thêm trôi sang phải)
  const hover = s.down(T), push = -s.press(T), up = s.rise(T);
  const tip = s.grip.clone().addScaledVector(TOTAIL, hover + push + up);
  if (T > SN + 0.05) tip.x += 0.10 * ss(SN + 0.05, SN + 0.55, T);
  placeTweezers(s.tw, tip, TOTAIL, PINCH);
  const gap = T < SN - 0.2 ? s.open : s.gap(T);
  s.tw.setGap(gap);
  // ---- phần nhô: nguyên vẹn tới SNAP; rồi bị kéo ra khỏi mô dọc trục, xoay 35° quanh điểm gãy và bay lên-phải khỏi khung
  const tau = T - SN;
  const root = sec.stubRoot;
  if (tau < 0) { root.position.set(0, 0, 0); root.quaternion.identity(); sec.stub.visible = true; }
  else {
    const pull = 0.42 * ss(0, 0.10, tau);                                   // kéo ra khỏi mô (phần chôn 0,30 u)
    const fly = tau > 0.10 ? (tau - 0.10) : 0;
    const spin = 35 * D2R * ss(0.04, 0.30, tau);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), spin);
    const off = sec.axis.clone().multiplyScalar(pull).add(new THREE.Vector3(0.9 * fly, 1.5 * fly + 0.9 * fly * fly, 0.5 * fly));
    root.quaternion.copy(q);
    root.position.copy(s.pivot).sub(s.pivot.clone().applyQuaternion(q)).add(off);
    sec.stub.visible = tau < 0.62;                                          // đã rời khung
  }
  // ---- da lõm thêm rồi nảy lại (kit: morph dent, 1 = lõm sẵn quanh dằm)
  sec.block.setMorph('dent', 1 + 1.1 * s.dent(T));
  const hk = 0.03 * ss(SN, SN + 0.12, T);
  s.hole.position.copy(s.holeAt); s.hole.scale.set(Math.max(1e-4, hk * 1.1), Math.max(1e-4, hk * 0.8), 1); s.hole.visible = hk > 1e-3;
  s.focusPoint.copy(sec.focusAt(T));
}

export function anchors(t, ctx) {
  const a = ctx.state.sec.anchors(filmT(ctx, t)), sel = (ctx.params && ctx.params.anchors) || ['skin_entry', 'splinter_top'];
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
