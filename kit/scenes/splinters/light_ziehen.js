// light_ziehen.js — S12 `ziehen` · câu 12–13 „Einmal ziehen." / „Und alles ist raus." (KE_HOACH_CHI_TIET mục 4, S12)
// Thế giới = createSection (giờ phim; mặt da nhìn từ trên chếch, sưng đã xẹp dần, viêm giảm theo inflK / swellK của common.js).
// Nhíp vào từ phải-trên (BEATS.grip−0,20 → −0,02, hạ nhanh), khép kẹp chắc đầu dằm ở BEATS.grip (30,30), rút dọc trục dằm theo BEATS.pull
// (1,05 u, ease in-out; cộng THÊM vào splinterOut: group dằm = trục × (splinterOut + rút), không sửa common.js) — cả thanh dằm lộ ra (mũi vẫn dính
// giọt mủ 0,02 u rơi lúc BEATS.pull[1]+0,05); lỗ da khép 0,05 → 0 u trong 0,4 s; da hết lõm. Dằm + nhíp rời khung phía trên trước SHOT_END−0,2.
// Cú máy: params.camera (orbit_small azim 0° → +22°, fill 0,42, elev 38° → 30°, đích skin_entry, frameY 864, f/8).
// Chữ do lead khai: phụ đề „*Einmal* ziehen." → „Alles *raus*.". Anchor trả ra: skin_entry.
// SFX: tick kim loại BEATS.grip; drop ướt BEATS.pull[0]+0,10; pop nhẹ BEATS.pull[1].
// params.ziehen (tuỳ chọn): { length (2,2 u), dirTail ([0.55,0.8,0.25]), end (1.9 — tổng quãng rút tới khi ra khỏi khung) }.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, keyed, ss, sm, PAL, createTweezers, nanGuard } from './common.js';
import { placeTweezers, fixDupNames } from './light__shared.js';

export const id = 'splinters_ziehen';
export const duration = 1.82;
const camera = (ctx) => ({ subject: ctx.state.sec ? ctx.state.sec.subject : undefined, near: 0.02, far: 80,
  shots: [{ preset: 'orbit_small', target: 'skin_entry', from: { fill: 0.55, azim: 0, elev: 38, frameY: 864 }, to: { azim: 8, elev: 33, fill: 0.57 }, fStop: 8 }] });
export const config = { ...SECTION_CONFIG({ fStop: 8 }), camera };

// DUYET_NHAP mục 7 (lead sửa): trục kẹp tính trong setup ⟂ (hướng máy elev ≈ 35°, trục nhíp) để mặt rộng má nhíp quay về máy
const CAMDIR = new THREE.Vector3(...[0.06, 0.6, 0.8]).normalize();

export async function setup(ctx) {
  const s = ctx.state, P = (ctx.params && ctx.params.ziehen) || {};
  // DUYET_NHAP mục 1 (lead sửa): cảnh quan da (tấm phủ trước mặt cắt) → không thấy mặt cắt / buồng mủ; hạt mủ trên vòm biến khi nhíp kẹp
  const sec = fixDupNames(await setupSection(ctx, { surface: true, dropOff: BEATS.grip - 0.05 }), { splinterSupport: 'none' });
  s.tw = createTweezers(ctx, { length: P.length ?? 2.2 }); s.tw.root.traverse((m) => { if (m.isMesh) nanGuard(m.material); });
  ctx.scene.add(s.tw.root);
  s.toTail = new THREE.Vector3(...(P.dirTail || [0.55, 0.8, 0.25])).normalize();
  s.pinch = new THREE.Vector3().crossVectors(CAMDIR, s.toTail).normalize().toArray();
  const G = BEATS.grip, [P0, P1] = BEATS.pull;
  s.hover = keyed([{ t: G - 0.20, v: P.h0 ?? 1.1 }, { t: G - 0.02, v: 0 }]);
  s.gap = keyed([{ t: G - 0.04, v: 0.16 }, { t: G + 0.04, v: 0.075 }]);
  // rút: ease in-out 0 → 1,05 u (pull), rồi tăng tốc ra khỏi khung (tới `end`)
  const end = P.end ?? 1.9;
  // DUYET_NHAP mục 1 (lead sửa): rút 0,6 u trong `pull` (cả thanh dằm lộ ra), giữ ≈ 0,35 s cho thấy cả que + giọt, rồi rời khung trước 32,2 s
  s.extra = (T) => 0.6 * ss(P0, P1, T) + (end - 0.6) * (T > P1 + 0.35 ? Math.pow(ss(P1 + 0.35, P1 + 0.85, T), 1.6) : 0);
  // lỗ da (đĩa tối trên mặt da tại chỗ cắm) khép 0,05 → 0 u
  const A = sec.anchors(G), block = sec.block;
  s.holeAt = new THREE.Vector3(A.skin_entry.x, block.top(A.skin_entry.x, block.Z1 - 0.03) + 0.003, block.Z1 - 0.03);
  const hm = new THREE.MeshStandardMaterial({ color: '#4A1414', roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  s.hole = new THREE.Mesh(new THREE.CircleGeometry(1, 28), hm);
  s.hole.rotation.x = -Math.PI / 2; s.hole.scale.set(1.1, 0.8, 1); s.hole.name = 'lo_da';
  s.hole.userData.qaIgnore = s.hole.userData.camIgnore = s.hole.userData.lookIgnore = true;
  ctx.scene.add(s.hole);
  // giọt mủ dính ở mũi dằm (rơi lúc P1 + 0,05)
  const pus = s.soft.pus({ glow: 0.2 });
  s.drop = new THREE.Mesh(new THREE.SphereGeometry(0.02, 20, 14), pus);
  s.drop.scale.set(1, 1.25, 1); s.drop.name = 'giot_mu';
  s.drop.userData.qaIgnore = s.drop.userData.camIgnore = s.drop.userData.lookIgnore = true;
  ctx.scene.add(s.drop);
  s.dropFall = P1 + 0.9;   // giọt bám đuôi dằm tới khi rời khung
  s.dentRelax = P.dentRelax ?? 0.5;
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec, G = BEATS.grip, [P0, P1] = BEATS.pull;
  sec.update(T);
  sec.stub.visible = false;                                     // phần nhô đã gãy từ S03
  const ex = s.extra(T);
  sec.splinter.position.addScaledVector(sec.axis, ex);          // rút thêm dọc trục
  const A = sec.anchors(T);                                     // anchors của common chỉ có splinterOut → cộng rút
  const top = A.splinter_top.clone().addScaledVector(sec.axis, ex);
  const tipW = A.splinter_tip.clone().addScaledVector(sec.axis, ex);
  // ---- nhíp: bám đầu dằm
  const grip = top.clone().addScaledVector(sec.axis, -0.03); grip.z = A.splinter_tip.z;
  const tipPos = grip.clone().addScaledVector(s.toTail, s.hover(T));
  placeTweezers(s.tw, tipPos, s.toTail, s.pinch);
  s.tw.setGap(s.gap(T));
  // ---- da: hết lõm khi dằm đã ra; lỗ khép
  sec.block.setMorph('dent', 1 - s.dentRelax * ss(P0 + 0.15, P1 + 0.35, T));
  const hole = 0.05 * (1 - ss(P1 - 0.05, P1 + 0.35, T));
  s.hole.position.copy(s.holeAt); s.hole.scale.set(Math.max(1e-4, hole * 1.1), Math.max(1e-4, hole * 0.8), 1); s.hole.visible = hole > 1e-3 && T > P0 + 0.05;
  // ---- giọt mủ: bám mũi dằm tới P1 + 0,05 (phình lên khi mũi ra khỏi da), rồi rơi
  const exit = ss(P0 + 0.05, P1 - 0.1, T);                      // mũi đã ra khỏi da
  const tauF = Math.max(0, T - s.dropFall);
  const base = tipW.clone().addScaledVector(sec.axis, -0.01);
  s.drop.position.copy(base);
  s.drop.position.y -= 1.6 * tauF * tauF * 4;                   // rơi (đơn vị cảnh / s²)
  s.drop.position.x += 0.05 * tauF;
  s.drop.visible = exit > 0.2 && s.drop.position.y > sec.block.top(base.x, sec.block.Z1) - 0.02;
  s.drop.scale.setScalar(exit);
  s.drop.scale.y *= 1.25;
  s.focusPoint.copy(sec.focusAt(T));
}

export function anchors(t, ctx) {
  const a = ctx.state.sec.anchors(filmT(ctx, t)), sel = (ctx.params && ctx.params.anchors) || ['skin_entry'];
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}
export function dispose(ctx) { ctx.state.soft?.dispose(); }
