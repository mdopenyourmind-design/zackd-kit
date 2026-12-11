// light__shared.js — phần dùng chung của 6 cảnh NHẸ video 02 "Splinters" (S03 pinzette, S04 notfall, S05 alarm, S08 falsch,
// S12 ziehen, S13 loop). KHÔNG phải một shot. Khối da / dằm / ngón tay LẤY TỪ common.js (một nguồn); file này chỉ có nhíp,
// đường cong nhịp mạch và vài hàm thuần. Mọi thứ tất định (hàm thuần của giờ phim T).
import * as THREE from 'three';
import { hardLib } from '../../materials/hard.js';
import { clamp } from '../../core/util.js';
import { BEATS, ss, sm } from './common.js';

export const D2R = Math.PI / 180;

/** pha mạch đã tăng tốc: T + tích phân smootherstep(t0, t0+d) → nhịp 1× lên (1+gain)× rồi giữ. Hàm thuần của T. */
export function phaseWarp(T, t0, d, gain = 1) {
  if (T <= t0) return T;
  const x = clamp((T - t0) / d), I = (x * x * x * x) * (x * x - 3 * x + 2.5) * d;
  return T + gain * (T >= t0 + d ? I + (T - t0 - d) : I);
}

/**
 * Mạch giãn + đập nhanh gấp đôi từ BEATS.notfall (S04, S05 liền nhau). `s.vesselMats` dựng ở setup bằng prepVessels.
 * Phải gọi SAU sec.update(T) (update của kit đặt lại uTime).
 */
export function prepVessels(s) {
  const mats = s.sec.anat.vessels ? Object.values(s.sec.anat.vessels.materials) : [];
  s.vesselMats = mats; s.pulse0 = mats.map((m) => m.userData.softU.uPulse.value.x);
}
export function driveVessels(s, T, { dilate = 0.25, dur = 0.6 } = {}) {
  const tw = phaseWarp(T, BEATS.notfall, dur, 1), k = ss(BEATS.notfall, BEATS.notfall + dur, T);
  s.vesselMats.forEach((m, i) => { const u = m.userData.softU; u.uTime.value = tw; u.uPulse.value.x = s.pulse0[i] * (1 + dilate * 4 * k); });
}

/**
 * Sửa lỗi qa_physics DECL_INVALID của khối da dùng chung: hai tuyến mồ hôi cùng tên 'sweat_gland' (SECTION_SPEC.sweat chưa đặt name).
 * Đổi tên bản thứ hai trở đi (mesh + mục physics). Gọi ngay sau setupSection; không đụng common.js. Đề xuất: lead đặt name trong SECTION_SPEC.sweat.
 */
export function fixDupNames(sec, { splinterSupport = 'fixed' } = {}) {
  const seen = new Map();
  for (const d of sec.anat.physics()) {
    const n = d.name, k = (seen.get(n) || 0) + 1; seen.set(n, k);
    if (k > 1) { const nn = n + '_' + k; d.name = nn; if (d.object && d.object.isObject3D) d.object.name = nn; }
  }
  // qa_physics (chạy 08/12): dằm gắn mô → 'fixed' (support 'skin_dermis' cho gap null → FLOATING ở mọi shot); S12 (đang rút) → 'none';
  // phần nhô ↔ thân dằm chồng 0,025 u ở vết gãy; vách buồng mủ ↔ mỡ chồng mềm 0,018 u: khai cho phép chồng.
  // sec.physics() của common dựng mảng MỚI mỗi lần gọi → bọc hàm để áp vá mỗi lần.
  const orig = sec.physics.bind(sec);
  sec.physics = () => {
    const P = orig();
    const by = (n) => P.find((d) => d.name === n);
    const add = (d, ...names) => { if (d) d.allowOverlapWith = [...new Set([...(d.allowOverlapWith || []), ...names])]; };
    const body = by('foreign_splinter'), stub = by('splinter_stub'), wall = by('abscess_wall');
    const sup = splinterSupport === 'none' ? 'none' : 'fixed';
    if (body) body.support = sup;
    if (stub) stub.support = sup;
    add(body, 'splinter_stub'); add(stub, 'foreign_splinter');
    add(wall, 'skin_fat', 'skin_dermis', 'skin_muscle');
    return P;
  };
  return sec;
}

/**
 * Nhíp thép (DUYET_TAI_SAN mục 7): mỗi má là BẢN DẸT — rộng 0,05 u ở mũi → 0,16 u tại 1,0 u phía trên (→ 0,20 u ở đuôi), dày 0,018 u, mặt rộng quay
 * về máy khi trục kẹp hướng về máy, mũi cắt phẳng. Thép của kit (hard.steel brushed), env × 2,6. Đơn vị cảnh (u).
 * Hệ cục bộ: X từ đuôi (0) tới mũi (L), Y = trục kẹp (hai má xếp dọc Y), Z = bề rộng. setGap(g): khe giữa hai mặt trong ở mũi (u).
 */
export async function makeTweezers(ctx, { length = 2.2, thick = 0.018, w0 = 0.05, w1 = 0.16, wTail = 0.2, name = 'nhip', envBoost = 2.6 } = {}) {
  const steel = await hardLib(ctx).steel({ variant: 'brushed', wear: 0.2, scratches: 0.25, scale: 5, edgeWidth: 0.004 });
  if (ctx.look?.useEnv) ctx.look.useEnv(steel, envBoost);
  const L = length, root = new THREE.Group(); root.name = name + '_root';
  const g = new THREE.Group(); g.name = name; root.add(g);
  const wAt = (xFromTip) => (xFromTip <= 1.0 ? w0 + (w1 - w0) * xFromTip : w1 + (wTail - w1) * Math.min(1, (xFromTip - 1.0) / Math.max(1e-6, L - 1.0)));
  const arms = [];
  for (const sgn of [1, -1]) {
    const pv = new THREE.Group(); g.add(pv);
    const sh = new THREE.Shape();
    const N = 8; const top = [], bot = [];
    for (let i = 0; i <= N; i++) { const x = (i / N) * L, w = wAt(L - x); top.push([x, w / 2]); bot.push([x, -w / 2]); }
    sh.moveTo(top[0][0], top[0][1]); for (const q of top) sh.lineTo(q[0], q[1]); for (let i = N; i >= 0; i--) sh.lineTo(bot[i][0], bot[i][1]); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.18, bevelSize: thick * 0.18, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0);          // y của hình → −z... đưa bề rộng về Z, bề dày về +Y
    const m = new THREE.Mesh(geo, steel); m.name = `${name}:ma${sgn > 0 ? 1 : 2}`; m.castShadow = m.receiveShadow = true;
    m.position.y = sgn > 0 ? 0 : -thick;                         // má 1 phía +Y, má 2 phía −Y (mặt trong chạm nhau ở Y = 0)
    pv.add(m); arms.push({ pv, sgn });
  }
  // đầu nối ở đuôi
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.09, thick * 2.4, wTail * 1.05), steel); knob.position.set(0.02, 0, 0); knob.castShadow = true; g.add(knob);
  const tw = { root, group: g, tipLocal: new THREE.Vector3(L, 0, 0), length: L, thick, prop: null };
  /** khe giữa hai mặt trong tại mũi (u); 0 = chạm nhau */
  tw.setGap = (gap) => { const a = Math.asin(Math.min(0.5, Math.max(0, gap / 2 / L))); for (const { pv, sgn } of arms) pv.rotation.z = sgn * a; };
  tw.prop = { setState: () => {} };
  tw.setGap(0.16);
  return tw;
}
const _b = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _t = new THREE.Vector3();
/** Đặt nhíp: mũi tại `tip`; `toTail` = hướng từ mũi về đuôi; `pinch` = trục kẹp (hai nhánh xếp dọc trục này); roll (độ) quanh trục nhíp. */
export function placeTweezers(tw, tip, toTail, pinch, roll = 0) {
  _x.set(...toTail).multiplyScalar(-1).normalize();
  _y.set(...pinch); _y.addScaledVector(_x, -_y.dot(_x)).normalize();
  _z.crossVectors(_x, _y).normalize();
  if (roll) { const q = new THREE.Quaternion().setFromAxisAngle(_x, roll * D2R); _y.applyQuaternion(q); _z.applyQuaternion(q); }
  _b.makeBasis(_x, _y, _z);
  tw.root.quaternion.setFromRotationMatrix(_b);
  _t.copy(tw.tipLocal).applyQuaternion(tw.root.quaternion);
  tw.root.position.set(tip.x - _t.x, tip.y - _t.y, tip.z - _t.z);
  tw.root.updateMatrixWorld(true);
}
export { sm, ss };
