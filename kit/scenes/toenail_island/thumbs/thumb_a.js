// thumb_a — Phương án A „Die Fußnagel-Insel": núi đảo trắng ngà làm từ mẩu móng chân cong nhô khỏi Biển Bắc (nền sea_midday),
// tàu cá đỏ cam tí hon bên phải chân núi (tỷ lệ), một mẩu móng khổng lồ đang rơi ở góc trên trái có vệt chuyển động,
// vài mẩu bắn lên ở sườn. Cảnh TĨNH (một khung, t bất kỳ cho cùng hình). Dùng lại moundGeometry / chipTexture / fishingCutter /
// chipGeometry của phim. Bố cục theo THUMBNAIL_SPEC.md (toạ độ 1080×1920): đỉnh núi y ≈ 520, tâm x ≈ 470, chân trời y ≈ 980,
// tàu (760, 1060), mẩu rơi (230, 420) nghiêng 30°. Đơn vị: mét.
import * as THREE from 'three';
import { moundGeometry, chipTexture, fishingCutter, chipMaterial, seaStub, shoreOverlay } from '../common.js';
import { placeCamera, screenToPlane, screenToDepth, pxPerUnit, inkOutline, chipsOnHeightfield, chipGeometry, H } from './thumb_common.js';

export const id = 'thumb_a';
export const duration = 1;

const CAM = { pos: [0, 12, 0], yaw: 0, pitch: 0.0062, fov: 30, near: 1, far: 9000 };
const BERG = { dist: 700, sx: 470, radius: 56, height: 84, sink: 0.1 };

export const config = {
  look: { preset: 'studio_soft', exposure: 0.9, backdrop: { floor: false }, subject: { center: [-14, 40, -700], radius: 120 },
    key: { angle: 2.5 }, rim: { intensity: 2.4, dirCam: [-0.78, 0.42, -0.46], color: '#FFF0DA' } },
  post: { ao: { intensity: 0.7 }, grain: 0.006, vignette: 0.1, grade: { saturation: 1.1, sCurve: 0.22 } },
  camera: null,
  physics: () => ({ metersPerUnit: 1, objects: [] }),
};

function cam(ctx) { placeCamera(ctx.camera, CAM); }

export async function setup(ctx) {
  const s = ctx.state, THREEc = THREE;
  cam(ctx);
  s.water = seaStub();
  // --- núi: gò bản đồ độ cao + texture mẩu móng + hàng chục nghìn mẩu 3D phủ bề mặt
  const bc = screenToDepth(ctx.camera, BERG.sx, 980, BERG.dist); bc.y = 0;
  const rm = new THREEc.MeshPhysicalMaterial({ map: chipTexture(ctx, { base: '#8F806A', r0: 16, r1: 14, count: 2600, repeat: [26, 26] }), color: '#F4EBD9', roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const berg = new THREEc.Mesh(moundGeometry({ radius: BERG.radius, height: BERG.height, seed: 44, peak: 0.22, sharp: 1.7, detail: 0.34, seg: 240 }), rm);
  berg.position.set(bc.x, -BERG.height * BERG.sink, bc.z); berg.name = 'berg'; berg.castShadow = berg.receiveShadow = true;
  ctx.scene.add(berg); s.berg = berg;
  // viền sáng trắng ấm ở sườn trái: đèn hướng từ sau-trái núi (không đổ bóng) — tách núi khỏi trời
  const rimL = new THREEc.DirectionalLight('#FFF1DC', 2.6); rimL.position.set(bc.x - 400, 260, bc.z - 380); rimL.target.position.set(bc.x, 30, bc.z);
  rimL.name = 'rim_links'; ctx.scene.add(rimL, rimL.target);
  const ppu = pxPerUnit(ctx.camera, BERG.dist);
  const chips = chipsOnHeightfield(ctx, berg, { count: 30000, w0: 13 / ppu, w1: 24 / ppu, minY: BERG.height * BERG.sink - 1.5, seed: 311, tilt: 0.32, lift: 0.04, waterContact: false,
    c0: '#FFFBF2', c1: '#D8C8AC', mat: { color: '#FFFFFF', emissiveIntensity: 0.12, roughness: 0.42 } });
  ctx.scene.add(chips);
  // vầng nước nông + dải bọt đứt đoạn đúng chỗ chân núi chạm mặt biển (hàm của phim)
  const ov = shoreOverlay(berg, { seaY: 0, band: 1.6, reach: 26, opacity: 0.75, noiseScale: 0.12, deep: 3 }); ov.update(4.2); ctx.scene.add(ov.mesh); s.ov = ov;
  // --- tàu cá đỏ cam (#FF4D2E), viền mực 3 px
  const bp = screenToPlane(ctx.camera, 760, 1062, 0);
  const boat = fishingCutter({ length: 14 }); boat.name = 'kutter';
  boat.traverse((m) => { if (m.isMesh && m.material.color && m.material.color.getHexString() === 'c8402e') { m.material = m.material.clone(); m.material.color.set('#FF4D2E'); } });
  boat.position.set(bp.x, 0.1, bp.z); boat.rotation.set(0, 0.42, 0.0); boat.scale.setScalar(1);
  boat.traverse((m) => { if (m.isMesh && m.geometry.type === 'CylinderGeometry') m.userData.noOutline = true; });   // mast / cần: quá mảnh cho viền
  boat.updateMatrixWorld(true);
  inkOutline(boat, 3 / pxPerUnit(ctx.camera, -bp.z) * 0.55);
  ctx.scene.add(boat); s.boat = boat;
  // --- mẩu móng khổng lồ đang rơi (230, 420), nghiêng 30°, vệt chuyển động = các bóng mờ dần phía trên
  const fd = 95, fw = 230 / pxPerUnit(ctx.camera, fd);
  const fp = screenToDepth(ctx.camera, 236, 424, fd);
  const fq = new THREEc.Quaternion().setFromEuler(new THREEc.Euler(0, 0, 30 * Math.PI / 180))
    .multiply(new THREEc.Quaternion().setFromEuler(new THREEc.Euler(Math.PI / 2 - 0.42, 0, 0)))
    .multiply(new THREEc.Quaternion().setFromEuler(new THREEc.Euler(0, Math.PI / 2, 0)));
  const fgeo = chipGeometry(1, 1.6);
  const fmat = chipMaterial(ctx, { color: '#F6EEDD', emissiveIntensity: 0.1 });
  const fall = new THREEc.Mesh(fgeo, fmat); fall.name = 'fallender_nagel'; fall.castShadow = true;
  fall.position.copy(fp); fall.quaternion.copy(fq); fall.scale.setScalar(fw); fall.userData.waterContact = false;
  ctx.scene.add(fall);
  const dir = new THREEc.Vector3(0.18, 1, 0).normalize();      // vệt hướng ngược chiều rơi (lên, hơi phải)
  for (let i = 1; i <= 16; i++) {
    const gm = new THREEc.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.16 * Math.pow(1 - i / 17, 1.4), depthWrite: false });
    const gh = new THREEc.Mesh(fgeo, gm); gh.position.copy(fp).addScaledVector(dir, fw * 0.075 * i); gh.quaternion.copy(fq); gh.scale.setScalar(fw * (1 - 0.012 * i));
    gh.userData.qaIgnore = gh.userData.camIgnore = gh.userData.lookIgnore = true; gh.userData.waterContact = false; gh.renderOrder = 960 - i;
    ctx.scene.add(gh);
  }
  // --- tối đa 8 mẩu bắn lên ở sườn trái / phải núi (không bụi)
  const sp = new THREEc.InstancedMesh(chipGeometry(1, 1), chipMaterial(ctx, { color: '#FBF4E6', emissive: '#E8DCC6', emissiveIntensity: 0.55 }), 8);
  sp.name = 'spritzer'; sp.castShadow = true; sp.userData.waterContact = false; sp.frustumCulled = false;
  const SPOT = [[318, 900, 30], [286, 852, 27], [350, 818, 25], [626, 902, 28], [660, 858, 25], [262, 948, 22], [700, 944, 22], [606, 826, 21]];
  const m4 = new THREEc.Matrix4(), qq = new THREEc.Quaternion(), ee = new THREEc.Euler();
  SPOT.forEach(([x, y, px], i) => {
    const p = screenToDepth(ctx.camera, x, y, BERG.dist - 60);
    ee.set(H(71, i) * 6.28, H(72, i) * 6.28, H(73, i) * 6.28); qq.setFromEuler(ee);
    m4.compose(p, qq, new THREEc.Vector3().setScalar(px / pxPerUnit(ctx.camera, BERG.dist - 60))); sp.setMatrixAt(i, m4);
  });
  ctx.scene.add(sp);
}

export function update(t, ctx) { cam(ctx); }
export function anchors() { return { berg: [-14, 60, -700] }; }
