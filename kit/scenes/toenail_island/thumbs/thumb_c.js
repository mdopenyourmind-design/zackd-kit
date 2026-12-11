// thumb_c — Phương án C „Barfuß drauf?": cận macro bàn chân trần phải (mô hình CC0 model_foot của kit, đầu cắt 'fade' — cổ chân
// ra khỏi khung phía trên) sắp đặt xuống bãi làm toàn bằng mẩu móng chân hình lưỡi liềm; gót nhấc, ngón cái sắp chạm ở tâm thị giác
// (≈ 600, 900); vài mảnh văng lên dưới ngón cái. Hậu cảnh: bờ + biển xanh ngọc + trời (env sea_midday) xoá phông mạnh.
// Cảnh TĨNH. Dùng lại createModelFoot, chipGeometry / chipMaterial / chipTexture và mặt đảo thoải xuống biển của step.js. Đơn vị cm.
import * as THREE from 'three';
import { createSoft } from '../../../materials/soft.js';
import { createModelFoot } from '../../../characters/model_foot.js';
import { chipTexture } from '../common.js';
import { placeCamera, screenRay, chipGeometry, chipMaterial, H } from './thumb_common.js';

export const id = 'thumb_c';
export const duration = 1;

const FOOT0 = { yaw: 305, pitch: 34, roll: 0 };         // độ: xoay nhóm bàn chân (YXZ)
const TOE_PX = [690, 960], DIST0 = 50, PITCH = 9, YAW = 0, FOV = 30;
let FOOT = FOOT0, DIST = DIST0;

export const config = {
  look: { preset: 'studio_soft', exposure: 1.12, backdrop: { floor: false }, unitScale: 0.01, subject: { center: [0, 8, 0], radius: 26 },
    rim: { intensity: 2.6, dirCam: [0.35, 0.75, -0.55], color: '#FFF1DC' } },
  post: { ao: { intensity: 0.8 }, grain: 0.006, vignette: 0.1, dof: { focus: (t, ctx) => ctx.state.focusP || 'subject', fStop: 22, maxBlur: 7 }, sss: { strength: 0.6 }, grade: { saturation: 1.08, sCurve: 0.2 } },
  camera: null,
  physics: () => ({ metersPerUnit: 0.01, objects: [] }),
};

const D2R = Math.PI / 180;
function camPose(toe) {
  // máy đặt sao cho mép móng ngón cái nằm đúng trên tia qua điểm ảnh TOE_PX, cách DIST cm
  const cam = new THREE.PerspectiveCamera(FOV, 1080 / 1920, 0.5, 20000);
  placeCamera(cam, { pos: [0, 0, 0], yaw: YAW * D2R, pitch: -PITCH * D2R, fov: FOV });
  const { d } = screenRay(cam, TOE_PX[0], TOE_PX[1]);
  return { pos: toe.clone().addScaledVector(d, -DIST).toArray(), yaw: YAW * D2R, pitch: -PITCH * D2R, fov: FOV, near: 0.5, far: 20000 };
}

export async function setup(ctx) {
  const s = ctx.state;
  FOOT = { ...FOOT0, ...(ctx.params.foot || {}) }; DIST = ctx.params.dist ?? DIST0;
  s.soft = await createSoft(ctx);
  const foot = await createModelFoot(ctx, { side: 'right', soft: s.soft, tone: 'peach', name: 'fuss_thumb' });
  foot.setPose('rest');
  foot.group.rotation.set(FOOT.pitch * D2R, FOOT.yaw * D2R, FOOT.roll * D2R, 'YXZ');
  ctx.scene.add(foot.group); s.foot = foot;
  foot.group.updateMatrixWorld(true);
  // điểm thấp nhất của bàn chân (đầu ngón cái) → đặt cách mặt đất 0,8 cm
  const bb = new THREE.Box3().setFromObject(foot.group);
  foot.group.position.y = -bb.min.y + 0.8;
  foot.group.updateMatrixWorld(true);
  const toe = foot.nailEdge(new THREE.Vector3()).applyMatrix4(foot.group.matrixWorld);
  s.toe = toe;
  s.cam = camPose(toe);
  placeCamera(ctx.camera, s.cam);
  // lấy nét giữa tiền cảnh và ngón cái (tiền cảnh + chân cùng nét, bờ biển xoá phông)
  { const cp = new THREE.Vector3(...s.cam.pos); s.focusP = cp.clone().lerp(toe, 0.84).toArray(); }
  // mặt đảo phủ mẩu móng: phẳng quanh chân, thoải xuống biển ở xa (như step.js) → hậu cảnh có bờ + biển + chân trời
  const size = 9000, seg = 180;
  const gg = new THREE.PlaneGeometry(size, size, seg, seg); gg.rotateX(-Math.PI / 2);
  const pa = gg.attributes.position;
  // bờ: phẳng tới r 280 cm quanh điểm sau ngón cái 80 cm (phía máy), rồi thoải xuống mực nước −15 cm ở r ≈ 390 → bờ biển y ≈ 620
  const cz = toe.z + 80;
  for (let i = 0; i < pa.count; i++) { const r = Math.hypot(pa.getX(i) - toe.x, pa.getZ(i) - cz); pa.setY(i, -1.25e-3 * Math.max(0, r - 235) ** 2); }
  gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: chipTexture(ctx, { base: '#CDBFA6', r0: 14, r1: 12, count: 2400, repeat: [size / 45, size / 45] }), roughness: 0.75 }));
  ground.receiveShadow = true; ground.name = 'boden'; ctx.scene.add(ground);
  // mẩu móng 3D: dày ở tiền cảnh + quanh chân, thưa dần ra xa (không cần ở nơi DOF xoá)
  const N = 42000;
  const im = new THREE.InstancedMesh(chipGeometry(1.5, 1.0), chipMaterial(ctx, { emissive: '#C9BCA4', emissiveIntensity: 0.5, roughness: 0.4 }), N);
  im.name = 'schnipsel_boden'; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.userData.qaIgnore = true; im.userData.waterContact = false;
  const camP = new THREE.Vector3(...s.cam.pos);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const c0 = new THREE.Color('#FFFAF0'), c1 = new THREE.Color('#D9CBB0');
  let n = 0;
  for (let i = 0; n < N && i < N * 4; i++) {
    // khoảng cách từ máy theo phân bố dày ở gần: 25 → 260 cm; góc ngang trong khung (±10°) nới theo xa
    const dz = 8 + 200 * Math.pow(H(901, i), 1.5);
    const ax = (H(902, i) - 0.5) * 2 * (dz * 0.2 + 4);
    p.set(camP.x + ax, 0, camP.z - dz);
    if (p.distanceTo(new THREE.Vector3(toe.x, 0, toe.z)) < 3.2 && H(903, i) < 0.75) continue;   // chừa chỗ dưới ngón cái
    const lay = H(904, i);
    p.y = 0.15 + 0.45 * lay;
    // đống mẩu xếp lộn xộn: nhiều mẩu dựng nghiêng về phía máy → lưỡi liềm đọc được dù máy nhìn sát đất
    e.set((H(905, i) - 0.5) * 1.5, H(906, i) * 6.283, (H(907, i) - 0.5) * 1.5); q.setFromEuler(e);
    sc.setScalar(0.75 + 0.5 * H(908, i));
    m4.compose(p, q, sc); im.setMatrixAt(n, m4);
    col.copy(c1).lerp(c0, Math.pow(H(909, i), 0.6)); im.setColorAt(n, col); n++;
  }
  im.count = n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; ctx.scene.add(im);
  // 6 mảnh văng lên dưới ngón cái ("knirsch")
  const NF = 6;
  const fl = new THREE.InstancedMesh(chipGeometry(1.5, 1.2), chipMaterial(ctx, { color: '#FFF8EC', emissiveIntensity: 0.25 }), NF);
  fl.name = 'splitter'; fl.castShadow = true; fl.frustumCulled = false; fl.userData.waterContact = false;
  const FP = [[-3.2, 1.6, 1.2], [2.6, 2.4, 0.6], [-1.4, 3.6, 2.4], [3.8, 1.2, -0.8], [-4.4, 2.8, -0.4], [0.8, 4.4, 1.8]];
  FP.forEach(([x, y, z], i) => {
    p.set(toe.x + x, y, toe.z + z);
    e.set(H(911, i) * 6.28, H(912, i) * 6.28, H(913, i) * 6.28); q.setFromEuler(e); sc.setScalar(0.9 + 0.3 * H(914, i));
    m4.compose(p, q, sc); fl.setMatrixAt(i, m4);
  });
  fl.instanceMatrix.needsUpdate = true; ctx.scene.add(fl);
}

export function update(t, ctx) { placeCamera(ctx.camera, ctx.state.cam); ctx.state.soft?.setTime?.(0.5); }
export function anchors(t, ctx) { const p = ctx.state.toe; return { zeh: [p.x, p.y, p.z] }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
