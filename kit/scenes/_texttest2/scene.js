// _texttest2 — cảnh thử M4 0.2 (preset phụ đề + bộ chữ đồ họa). Phông xanh studio + 3 khối đơn giản có điểm neo
// (mạch máu, lát mô, tế bào), camera quay rất chậm. Chữ khai trong config.text (scene.data.js, mốc tLocal) nên mỗi lần cảnh
// xuất hiện trên timeline đều có đủ: tiêu đề hook 2 tầng, phụ đề Đức, 2 nhãn, viên bước, cảnh báo, thẻ đếm, thẻ so sánh.
// Preset phụ đề chọn theo mục timeline: "params": { "text": { "preset": "kinetic_impact_de" } } (projects/_texttest2).
// Mở: node kit/tools/serve.mjs --port 8901 → http://127.0.0.1:8901/kit/index.html?project=../projects/_texttest2/project.json&guides=1
import { TEXT } from './scene.data.js';

export const id = '_texttest2';
export const duration = 6;
export const config = {
  look: { preset: 'studio_soft' },
  text: {
    ...TEXT,
    subjects: [{ object: 'gefaess' }, { object: 'gewebe' }, { object: 'zelle' }],
  },
};

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, C = tokens.COLOR, s = ctx.state;
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  // lát mô: 3 lớp (biểu bì, bì, mỡ)
  s.gewebe = new THREE.Group(); s.gewebe.name = 'gewebe';
  const layer = (h, y, col, rough) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, h, 0.9), new THREE.MeshStandardMaterial({ color: col, roughness: rough })); m.position.y = y; m.castShadow = m.receiveShadow = true; s.gewebe.add(m); };
  layer(0.10, 0.05, C.fat, 0.65); layer(0.12, 0.16, C.dermis, 0.55); layer(0.04, 0.24, C.epi, 0.5);
  s.gewebe.position.set(0, 0, 0); scene.add(s.gewebe);
  // mạch máu: ống nằm ngang trên lát mô
  s.gefaess = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 64), new THREE.MeshPhysicalMaterial({ color: C.artery, roughness: 0.35, clearcoat: 0.4 })), -0.05, 0.36, 0.12);
  s.gefaess.name = 'gefaess'; s.gefaess.rotation.z = Math.PI / 2; s.gefaess.rotation.y = 0.35;
  // tế bào (bạch cầu)
  s.zelle = add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 64, 32), new THREE.MeshPhysicalMaterial({ color: '#F4EEE6', roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color('#FFFFFF') })), 0.42, 0.40, -0.18);
  s.zelle.name = 'zelle';
  s.D = Math.PI / 180;
}

export function update(t, ctx) {
  const { util, camera } = ctx, s = ctx.state, D = s.D;
  const k = util.ease.inOutSine(util.clamp(t / duration));
  const az = util.lerp(-14, 4, k) * D, el = util.lerp(24, 19, k) * D, dist = util.lerp(5.2, 4.7, k);
  const tg = [0, 0.18, 0];
  camera.position.set(tg[0] + dist * Math.sin(az) * Math.cos(el), tg[1] + dist * Math.sin(el), tg[2] + dist * Math.cos(az) * Math.cos(el));
  camera.lookAt(tg[0], tg[1], tg[2]);
  camera.near = 0.1; camera.far = 60;
  s.zelle.position.y = 0.40 + 0.03 * Math.sin(t * 1.9);
}

export function anchors(t, ctx) {
  const s = ctx.state;
  return {
    gefaess: s.gefaess.position.clone().add(new ctx.THREE.Vector3(-0.32, 0.04, -0.11)),
    // mặt trên lát mô, lùi về sau: chấm neo + dây nằm trên y 960 (thẻ bên phải chạm x 976 chỉ được phép ở nửa trên)
    gewebe: new ctx.THREE.Vector3(0.42, 0.26, -0.15),
    zelle: s.zelle.position.clone(),
  };
}

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
