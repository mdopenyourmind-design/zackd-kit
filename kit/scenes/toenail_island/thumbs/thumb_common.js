// thumb_common.js — trợ giúp chung cho 3 cảnh thumbnail tĩnh (thumb_a/b/c). Dùng lại hàm của phim (../common.js).
// Toạ độ màn hình tính theo khổ chuẩn 1080×1920 (độc lập scale). Mọi thứ tất định (hash01 của lõi).
import * as THREE from 'three';
import { H, setInst, chipGeometry, chipMaterial } from '../common.js';

export const BASE_W = 1080, BASE_H = 1920;

// đặt camera tĩnh: vị trí, hướng nhìn (yaw quanh y, pitch lên dương), fov dọc
export function placeCamera(cam, { pos, yaw = 0, pitch = 0, roll = 0, fov = 30, near = 0.5, far = 6000 }) {
  cam.fov = fov; cam.near = near; cam.far = far;
  cam.position.set(...pos);
  cam.rotation.set(pitch, yaw, roll, 'YXZ');
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}

// tia từ điểm ảnh (x, y theo 1080×1920) → { o, d }
export function screenRay(cam, x, y) {
  const ndc = new THREE.Vector3((x / BASE_W) * 2 - 1, 1 - (y / BASE_H) * 2, 0.5).unproject(cam);
  const o = cam.position.clone(), d = ndc.sub(o).normalize();
  return { o, d };
}
// điểm trên mặt phẳng ngang y = planeY nhìn thấy tại (x, y)
export function screenToPlane(cam, x, y, planeY = 0) {
  const { o, d } = screenRay(cam, x, y); const k = (planeY - o.y) / d.y; return o.addScaledVector(d, k);
}
// điểm cách camera khoảng `dist` (theo trục nhìn) tại (x, y)
export function screenToDepth(cam, x, y, dist) {
  const { o, d } = screenRay(cam, x, y);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  return o.addScaledVector(d, dist / d.dot(fwd));
}
// px (1080) / đơn vị thế giới ở khoảng cách dist
export const pxPerUnit = (cam, dist) => (BASE_H / 2) / (Math.tan(cam.fov * Math.PI / 360) * dist);

// viền mực mảnh kiểu "inverted hull" cho vật nhỏ cần tách nền (spec: tàu có viền mực 3 px).
// widthWorld = bề dày viền theo đơn vị thế giới (đổi từ px bằng pxPerUnit).
export function inkOutline(root, widthWorld, color = '#0B1220') {
  const list = [];
  root.traverse((m) => { if (m.isMesh && !m.userData.noOutline) list.push(m); });
  for (const m of list) {
    // bề dày theo không gian vật: chia cho scale của chính lưới để viền đều
    const ws = new THREE.Vector3(); m.getWorldScale(ws);
    const mm = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }); const w = widthWorld / Math.max(1e-6, ws.x);
    mm.onBeforeCompile = (sh) => { sh.uniforms.uW = { value: w }; sh.vertexShader = 'uniform float uW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(normal) * uW;'); };
    mm.customProgramCacheKey = () => 'thumb_ink_outline_' + w.toFixed(5);
    const o = new THREE.Mesh(m.geometry, mm); o.name = m.name + '_ink'; o.castShadow = false; o.receiveShadow = false;
    o.userData.qaIgnore = o.userData.camIgnore = o.userData.lookIgnore = true; o.userData.waterContact = false; o.userData.noOutline = true;
    m.add(o);
  }
}

// rải mẩu móng phủ bề mặt một PlaneGeometry dạng bản đồ độ cao (moundGeometry) đã đặt bởi mesh (position/scale)
// → InstancedMesh. Mỗi mẩu nằm theo pháp tuyến, xoay ngẫu nhiên quanh pháp tuyến, nghiêng nhẹ, nhô một nửa khỏi mặt.
export function chipsOnHeightfield(ctx, mesh, o = {}) {
  const g = mesh.geometry, pa = g.attributes.position, p = g.parameters, seg = p.widthSegments, n = seg + 1;
  const sizeX = p.width, cell = sizeX / seg;
  mesh.updateMatrixWorld(true);
  const hAt = (ix, iz) => pa.getY(iz * n + ix);
  const count = o.count || 20000, w0 = o.w0 ?? 1, w1 = o.w1 ?? 1.6, minY = o.minY ?? -0.5, seed = o.seed || 300;
  const geo = chipGeometry(1, o.seg ?? 0.7);
  const mat = o.material || chipMaterial(ctx, o.mat || {});
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.name = o.name || 'schnipsel_berg'; im.castShadow = o.castShadow ?? true; im.receiveShadow = true; im.frustumCulled = false;
  im.userData.qaIgnore = true;
  if (o.waterContact === false) im.userData.waterContact = false;
  const col = new THREE.Color(), c0 = new THREE.Color(o.c0 || '#FFFFFF'), c1 = new THREE.Color(o.c1 || '#D9CCB4');
  const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3(), sc = new THREE.Vector3();
  let k = 0, tries = 0;
  while (k < count && tries < count * 30) {
    tries++;
    const u = H(seed, tries, 1) * (seg - 1e-3), v = H(seed, tries, 2) * (seg - 1e-3);
    const ix = Math.floor(u), iz = Math.floor(v), fu = u - ix, fv = v - iz;
    const h00 = hAt(ix, iz), h10 = hAt(ix + 1, iz), h01 = hAt(ix, iz + 1), h11 = hAt(ix + 1, iz + 1);
    const y = (h00 * (1 - fu) + h10 * fu) * (1 - fv) + (h01 * (1 - fu) + h11 * fu) * fv;
    if (y < minY) continue;
    const dx = ((h10 - h00) * (1 - fv) + (h11 - h01) * fv) / cell, dz = ((h01 - h00) * (1 - fu) + (h11 - h10) * fu) / cell;
    nrm.set(-dx, 1, -dz).normalize();
    // mặt dốc có diện tích thật lớn hơn → nhận thêm mẩu (bù 1/ny)
    if (H(seed, tries, 3) > Math.min(1, 1 / (nrm.y * (o.slopeMax ?? 2.5)))) continue;
    const x = -sizeX / 2 + u * cell, z = -sizeX / 2 + v * cell;
    pos.set(x, y, z).applyMatrix4(mesh.matrixWorld);
    const tilt = (o.tilt ?? 0.5);
    nrm.x += (H(seed, tries, 4) - 0.5) * tilt; nrm.z += (H(seed, tries, 5) - 0.5) * tilt; nrm.normalize();
    q.setFromUnitVectors(up, nrm); q2.setFromAxisAngle(up, H(seed, tries, 6) * Math.PI * 2); q.multiply(q2);
    const w = w0 + (w1 - w0) * H(seed, tries, 8);
    sc.set(w, w, w);
    pos.addScaledVector(nrm, (o.lift ?? 0.05) * w);
    m4.compose(pos, q, sc); im.setMatrixAt(k, m4);
    col.copy(c1).lerp(c0, Math.pow(H(seed, tries, 9), 0.7)); im.setColorAt(k, col);
    k++;
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return im;
}

export { H, setInst, chipGeometry, chipMaterial };
