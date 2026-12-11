// _liquidtest / glass — cảnh (b): cốc thủy tinh có vạch chia, thả lần lượt 3 viên bi sứ (rơi tự do đúng g → tóe nhỏ trong
// cốc → chìm có cản → nằm trên đáy), mức nước dâng đúng thể tích chiếm chỗ (giải lặp chỏm cầu); cuối cảnh rót một dòng mảnh
// có gợn varicose vào cốc (thể tích rót cộng vào mức nước). Mặt khum ở thành cốc, sánh sau mỗi lần thả. Đơn vị: mét.
import * as THREE from 'three';
import { container, G } from '../../materials/liquid.js';
import { splash } from '../../fx/splash.js';
import { stream } from '../../fx/drops.js';
import { clamp } from '../../core/util.js';

export const id = '_liquidtest_glass';
export const duration = 4;

const RI = 0.036, HC = 0.12, BASE = 0.008, H0 = 0.052, RB = 0.0148;
const FLOOR = BASE, AREA = Math.PI * (RI - 0.0004) ** 2;
const VB = (4 / 3) * Math.PI * RB ** 3;
const Y_REL = 0.235, TD = 0.045, VS = 0.32;
const BALLS = [
  { tr: 0.3, ang: 205, color: '#D9493A' },
  { tr: 1.0, ang: 325, color: '#F0B43A' },
  { tr: 1.7, ang: 85, color: '#3C7FD8' },
].map((b, i) => {
  const rr = 0.0186, x = Math.cos((b.ang * Math.PI) / 180) * rr, z = Math.sin((b.ang * Math.PI) / 180) * rr;
  const Lb = FLOOR + H0 + (i * VB) / AREA;                        // mức nước trước khi viên này chạm (các viên trước đã chìm hẳn)
  const te = Math.sqrt((2 * (Y_REL - RB - Lb)) / G);              // thời gian rơi tự do tới lúc chạm mặt nước
  return { ...b, i, x, z, Lb, te, ue: G * te, tEnter: b.tr + te, yFloor: FLOOR + RB + 0.0002 };
});

function ballY(b, t) {
  if (t <= b.tr) return Y_REL;
  const tau = t - b.tr;
  if (tau <= b.te) return Y_REL - 0.5 * G * tau * tau;
  const s = tau - b.te, ye = Y_REL - 0.5 * G * b.te * b.te;
  const y = ye - (VS * s + (b.ue - VS) * TD * (1 - Math.exp(-s / TD)));
  return Math.max(y, b.yFloor);
}

const POUR = { t0: 2.45, t1: 4.3, from: [-0.043, 0.335, 0.004], vel: [0.18, 0, 0], r0: 0.0055 };

export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.07, 0], radius: 0.11 }, key: { dirCam: [-0.55, 0.6, 0.45] }, rim: { intensity: 1.3 } },
  post: { ao: { intensity: 0.6 }, grain: 0.006 },
  camera: { subject: { center: [0, 0.075, 0], size: [0.085, 0.15, 0.085] }, target: [0, 0.072, 0], shots: [{ preset: 'drift', from: { dist: 0.5, elev: 11, azim: -14 }, to: { dist: 0.45, azim: -6 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 1, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state, scene = ctx.scene;
  let pour = null;
  const cup = container(ctx, {
    at: [0, 0, 0], radius: RI, height: HC, base: BASE, level0: H0, seed: 7, name: 'coc', waterName: 'nuoc_coc', shadow: true,
    bodies: BALLS.map((b) => ({ radius: RB, center: (t) => [b.x, ballY(b, t), b.z] })),
    inflow: (t) => (pour ? pour.volumeAt(t) : 0),
    sloshes: BALLS.map((b) => ({ t0: b.tEnter, amp: 0.0009, dir: Math.atan2(b.z, b.x) + Math.PI, axi: 0.0007, damp: 2.4 })),
  });
  scene.add(cup.group);
  s.cup = cup;

  // vạch chia men trắng trên thành ngoài (mỗi 5 mm, vạch dài mỗi 10 mm), cung 64° hướng về máy
  const markM = new THREE.MeshStandardMaterial({ color: '#F3F6F6', roughness: 0.35, metalness: 0 });
  const marks = new THREE.Group(); marks.name = 'vach_chia';
  for (let k = 0; k <= 14; k++) {
    const y = FLOOR + 0.02 + k * 0.005, major = k % 2 === 0, arc = ((major ? 34 : 20) * Math.PI) / 180;
    const g = new THREE.TorusGeometry(RI + 0.0026, major ? 0.00042 : 0.0003, 6, 48, arc);
    g.rotateX(Math.PI / 2); g.rotateY(-Math.PI / 2 - arc / 2 + 0.25);
    const m = new THREE.Mesh(g, markM); m.position.y = y; m.name = 'vach_' + k; m.userData.qaIgnore = true;
    marks.add(m);
    ctx.state.__lqPasses?.register(m, 'surface');
  }
  scene.add(marks);

  // bi sứ bóng
  s.balls = BALLS.map((b) => {
    const m = new THREE.MeshPhysicalMaterial({ color: b.color, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.2 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(RB, 64, 48), m);
    mesh.name = 'bi_' + (b.i + 1); mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });

  // tóe nhỏ khi bi chạm mặt nước (giới hạn trong lòng cốc)
  s.splashes = BALLS.map((b) => {
    const off = Math.hypot(b.x, b.z);
    const S = splash(ctx, { at: [b.x, b.Lb, b.z], t0: b.tEnter, radius: RB, speed: b.ue, seed: 11 + b.i, name: 'toe_' + (b.i + 1),
      bound: RI - off - 0.002, crownScale: 0.8, jetScale: 0.75, spray: 40 });
    scene.add(S.group);
    // trường hố/gò của splash dành cho mặt nước rộng; trong cốc chỉ cần vòng sóng (gói sóng tán sắc) + vòng của giọt rơi lại
    cup.water.addDrop(b.x, b.z, b.tEnter, RB * 0.7);
    for (const r of S.reentries.slice(0, 6)) cup.water.addDrop(r[0], r[1], r[2], Math.max(r[3], 0.0012));
    return S;
  });

  // dòng rót mảnh (vòi ngoài khung phía trên), dừng ở mặt nước
  pour = stream(ctx, { from: POUR.from, vel: POUR.vel, radius: POUR.r0, t0: POUR.t0, t1: POUR.t1, end: 0.07, ripple: 0.16, seed: 3, name: 'dong_rot' });
  scene.add(pour.mesh);
  s.pour = pour;
  // gợn vòng tại điểm chạm của dòng rót
  for (let t = POUR.t0 + 0.24; t < duration; t += 0.08) { const p = pour.impactAt(t); if (p) cup.water.addDrop(p[0], p[2], t, 0.0022); }

  // vách lòng cốc kín (vô hình) để khai quan hệ chứa
  const cav = new THREE.Mesh(new THREE.CylinderGeometry(RI + 0.0002, RI + 0.0002, HC - BASE + 0.03, 64, 1, false), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  cav.position.set(0, BASE + (HC - BASE + 0.03) / 2 - 0.0001, 0); cav.name = 'long_coc'; cav.renderOrder = -1;
  scene.add(cav);

  s.physics = {
    metersPerUnit: 1,
    objects: [
      ...cup.physics(),
      { name: 'long_coc', role: 'ghost' },
      ...BALLS.map((b) => ({ name: 'bi_' + (b.i + 1), role: 'solid', support: 'none', freeFall: [[b.tr, b.tEnter]] })),
      ...s.splashes.flatMap((S) => S.physics()),
      ...pour.physics(),
    ],
    relations: [
      { a: 'nuoc_coc_khoi', b: 'long_coc', type: 'contained_within' },
      ...BALLS.map((b) => ({ a: 'bi_' + (b.i + 1), b: 'long_coc', type: 'contained_within', timeWindow: [b.tEnter + 0.05, duration] })),
      ...BALLS.map((b) => ({ a: 'bi_' + (b.i + 1), b: 'coc', type: 'allow_overlap', timeWindow: [b.tEnter, duration], maxDepth: 0.0006 })),
    ],
  };
}

export function update(t, ctx) {
  const s = ctx.state;
  s.cup.update(t);
  BALLS.forEach((b, i) => {
    const m = s.balls[i];
    m.position.set(b.x, ballY(b, t), b.z);
    const tau = clamp(t - b.tr, 0, 3);
    m.rotation.set(0.4 + 2.2 * Math.min(tau, b.te) + 0.6 * Math.max(0, Math.min(tau - b.te, 0.3)), 0.3 * i, 0.2);
  });
  for (const S of s.splashes) S.update(t);
  s.pour.update(t);
}

export function anchors(t, ctx) {
  const L = ctx.state.cup.levelAt(t);
  return { muc_nuoc: [0, L, RI], coc: [0, 0.07, 0] };
}

export function dispose(ctx) { ctx.state.cup?.water.dispose(); ctx.state.__lqPasses?.dispose(); }
