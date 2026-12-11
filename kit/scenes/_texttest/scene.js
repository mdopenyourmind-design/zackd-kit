// _texttest — cảnh thử M4 (chữ): phông + 3 khối có điểm neo, camera đẩy chậm. Chữ lấy từ projects/_texttest/project.json
// (phụ đề, tiêu đề, nhãn) + voice.json; riêng một nhãn khai ở đây (config.text, mốc theo tLocal) và CỐ Ý đặt vào vùng cấm
// để thấy module tự dời và ghi KIT.textWarnings.
// Mở: node kit/tools/serve.mjs --port 8851 → http://127.0.0.1:8851/kit/index.html?project=../projects/_texttest/project.json&guides=1
export const id = '_texttest';
export const duration = 9;
export const config = {
  look: { preset: 'studio_soft' },
  text: {
    // vùng chủ thể chính xác hơn điểm neo trần: hộp bao của vật (theo tên trong ctx.state) hoặc tâm + bán kính (mét)
    subjects: [{ object: 'kugel' }, { object: 'block' }, { object: 'zyl' }],
    labels: [
      { text: 'Verbotene Zone', anchor: 'kugel', at: [860, 1580], t0: 5.2, t1: 8.0, key: 'accentKey2' },   // cố ý: y > 1440 và x > 918
    ],
  },
};

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, C = tokens.COLOR, s = ctx.state;
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  s.kugel = add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 96, 48), new THREE.MeshPhysicalMaterial({ color: C.skinMid, roughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color(C.skinLight), clearcoat: 0.15 })), -0.05, 0.3, 0.2);
  s.block = add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshStandardMaterial({ color: C.steel, metalness: 0.9, roughness: 0.38 })), 0.55, 0.21, -0.25);
  s.block.rotation.y = 0.5;
  s.zyl = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 64), new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.7 })), -0.62, 0.35, -0.35);
  s.D = Math.PI / 180;
}

export function update(t, ctx) {
  const { util, camera } = ctx, s = ctx.state, D = s.D;
  const k = util.ease.inOutSine(util.clamp(t / duration));
  const az = util.lerp(-10, 6, k) * D, el = util.lerp(15, 11, k) * D, dist = util.lerp(6.4, 5.6, k);
  const tg = [0, 0.08, 0];
  camera.position.set(tg[0] + dist * Math.sin(az) * Math.cos(el), tg[1] + dist * Math.sin(el), tg[2] + dist * Math.cos(az) * Math.cos(el));
  camera.lookAt(tg[0], tg[1], tg[2]);
  camera.near = 0.1; camera.far = 60;
  s.kugel.position.y = 0.3 + 0.04 * Math.sin(t * 1.7);
}

export function anchors(t, ctx) {
  const s = ctx.state;
  return {
    kugel: s.kugel.position.clone(),
    block_oben: s.block.position.clone().setY(0.42),
    block_mitte: s.block.position.clone(),
    zylinder: s.zyl.position.clone().setY(0.7),
    zylinder_mitte: s.zyl.position.clone(),
  };
}

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
