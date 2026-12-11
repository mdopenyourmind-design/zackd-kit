// _looktest — cảnh thử 3 s của M2 (ánh sáng, nền, hậu kỳ). Bố cục dọc: cầu "da" phía trước, cột thép phía sau-trái,
// khối gỗ bên phải với một hạt phát sáng nhỏ trên nóc, tất cả đứng trên sàn hòa vào phông; camera đẩy chậm.
// Mở: index.html?project=scenes/_looktest/project.json   (plugin core/look.js khai trong project.json)
export const id = '_looktest';
export const duration = 3;
export const config = {
  look: { preset: 'studio_soft' },
  post: { dof: { focus: 'subject', fStop: 8 } },
};

const TEX = 'tex/';
export async function setup(ctx) {
  const { THREE, scene, tokens, assets } = ctx, C = tokens.COLOR, s = ctx.state;
  const tx = (p, srgb, rep) => assets.texture(TEX + p, { srgb, repeat: true }).then((t) => { t.repeat.set(rep, rep); return t; });

  // thép: Metal038 (ambientCG)
  const [mNor, mRough] = await Promise.all([tx('Metal038_2K/Metal038_2K-JPG_NormalGL.jpg', false, 0.6), tx('Metal038_2K/Metal038_2K-JPG_Roughness.jpg', false, 0.6)]);
  // gỗ: Wood066 (ambientCG)
  const [wCol, wNor, wRough] = await Promise.all([
    tx('Wood066_2K/Wood066_2K-JPG_Color.jpg', true, 0.5), tx('Wood066_2K/Wood066_2K-JPG_NormalGL.jpg', false, 0.5), tx('Wood066_2K/Wood066_2K-JPG_Roughness.jpg', false, 0.5)]);

  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

  // cầu "da": MeshPhysical skinMid, sheen + clearcoat nhẹ
  s.skin = add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 128, 64), new THREE.MeshPhysicalMaterial({
    color: C.skinMid, roughness: 0.52, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(C.skinLight),
    clearcoat: 0.18, clearcoatRoughness: 0.42, specularIntensity: 0.6,
  })), 0.04, 0.3, 0.16);

  // cột thép (vát cạnh bằng RoundedBox thủ tục đơn giản: hộp + bevel nhẹ qua BoxGeometry nhiều đoạn)
  // màu = token steel (Color của Metal038 là lớp sơn tối); roughness + normal lấy từ Metal038
  const steelMat = new THREE.MeshStandardMaterial({ color: C.steel, normalMap: mNor, roughnessMap: mRough, metalness: 1, roughness: 0.55 });
  steelMat.normalScale.set(0.6, 0.6);
  ctx.look?.useEnv?.(steelMat, 2.6);          // kim loại: phản chiếu env mạnh hơn mức chung 0,32 (xem README_LOOK, mục M6)
  s.steel = add(new THREE.Mesh(roundedBox(THREE, 0.34, 0.92, 0.34, 0.055), steelMat), -0.33, 0.46, -0.26);
  s.steel.rotation.y = 0.42;

  // khối gỗ
  const woodMat = new THREE.MeshStandardMaterial({ map: wCol, normalMap: wNor, roughnessMap: wRough, roughness: 1, metalness: 0 });
  s.wood = add(new THREE.Mesh(roundedBox(THREE, 0.42, 0.3, 0.32, 0.02), woodMat), 0.38, 0.15, -0.2);
  s.wood.rotation.y = -0.3;

  // vật phát sáng nhỏ (chỉ nó nhận bloom)
  s.glow = add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 48, 24), new THREE.MeshStandardMaterial({ color: '#000000', emissive: C.pus, emissiveIntensity: 9, roughness: 0.4 })), 0.4, 0.355, -0.2);
  s.glow.castShadow = false;
  ctx.look?.markBloom?.(s.glow);

  s.D = Math.PI / 180;
}

// hộp bo cạnh: dịch đỉnh của hộp nhiều đoạn về khối bo (giải tích, không trạng thái)
function roundedBox(THREE, w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 8, 16, 8), p = g.attributes.position, v = new THREE.Vector3();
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
  const { util, camera } = ctx, s = ctx.state, D = s.D;
  // camera đẩy chậm (nội suy đơn điệu), hơi xoay quanh
  const k = util.ease.inOutSine(util.clamp(t / duration));
  const az = util.lerp(-16, -8, k) * D, el = util.lerp(15, 13, k) * D, dist = util.lerp(5.2, 4.55, k);
  const tgt = [0, 0.33, 0];
  camera.position.set(tgt[0] + dist * Math.sin(az) * Math.cos(el), tgt[1] + dist * Math.sin(el), tgt[2] + dist * Math.cos(az) * Math.cos(el));
  camera.lookAt(tgt[0], tgt[1], tgt[2]);
  camera.near = 0.1; camera.far = 60;
  s.glow.scale.setScalar(1 + 0.08 * Math.sin(t * 5));       // nhịp nhẹ theo t
}

export function anchors(t, ctx) { return { skin: ctx.state.skin.position.clone() }; }

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
