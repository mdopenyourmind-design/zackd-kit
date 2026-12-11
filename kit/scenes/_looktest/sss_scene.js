// _looktest/sss_scene.js — cảnh thử pass SSS của M2 (2 s): quả cầu + khối màu da khai mesh.userData.sss,
// cạnh một khối "nhựa" cùng màu KHÔNG khai sss (đối chứng: không được nhòe), camera gần, key xiên để thấy vùng chuyển sáng–tối.
// Mở: index.html?project=scenes/_looktest/project_sss.json
export const id = '_looktest_sss';
export const duration = 2;
export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.26, 0], radius: 0.55 } },
  post: { dof: false, sss: { strength: 1 } },
};

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, C = tokens.COLOR, s = ctx.state;
  const skin = () => new THREE.MeshPhysicalMaterial({ color: C.skinMid, roughness: 0.5, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new THREE.Color(C.skinLight), clearcoat: 0.15, clearcoatRoughness: 0.4, specularIntensity: 0.6 });
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  s.ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 128, 64), skin()), -0.12, 0.26, 0.1);
  s.ball.userData.sss = 1;
  s.block = add(new THREE.Mesh(roundedBox(THREE, 0.3, 0.42, 0.3, 0.06), skin()), 0.3, 0.21, -0.16);
  s.block.rotation.y = 0.5; s.block.userData.sss = 0.8;
  // đối chứng: cùng vật liệu, KHÔNG có userData.sss
  s.ref = add(new THREE.Mesh(roundedBox(THREE, 0.2, 0.2, 0.2, 0.04), skin()), -0.42, 0.1, -0.22);
  s.D = Math.PI / 180;
}

function roundedBox(THREE, w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 8, 12, 8), p = g.attributes.position, v = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = new THREE.Vector3(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const n = v.clone().sub(c); if (n.lengthSq() > 0) n.normalize().multiplyScalar(r);
    p.setXYZ(i, c.x + n.x, c.y + n.y, c.z + n.z);
  }
  g.computeVertexNormals();
  return g;
}

export function update(t, ctx) {
  const { util, camera } = ctx, D = ctx.state.D;
  const k = util.ease.inOutSine(util.clamp(t / duration));
  const az = util.lerp(-10, -4, k) * D, el = 12 * D, dist = util.lerp(2.5, 2.3, k), tgt = [0, 0.24, 0];
  camera.position.set(tgt[0] + dist * Math.sin(az) * Math.cos(el), tgt[1] + dist * Math.sin(el), tgt[2] + dist * Math.cos(az) * Math.cos(el));
  camera.lookAt(tgt[0], tgt[1], tgt[2]);
  camera.near = 0.05; camera.far = 40;
}

export function anchors(t, ctx) { return { ball: ctx.state.ball.position.clone() }; }
export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
