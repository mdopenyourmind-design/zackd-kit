// _camtest — cảnh thử của M5 (camera). Vài khối có tên + điểm neo, một bi "lead" rơi nảy (giải tích) cho follow_lead,
// một khối "slab" lớn có lõi "core" bên trong cho dive_through. Cảnh KHÔNG tự đặt camera: cú máy nằm ở config.camera
// (mặc định 'drift') hoặc params.camera của từng mục timeline (projects/_camtest/project.json: 8 đoạn × 2 s, mỗi đoạn một preset).
// params.focus = tên điểm neo chủ thể của đoạn (QA vùng an toàn). params.jumpAt = giây — CHỈ để thử QA: cố ý làm máy nhảy.
export const id = '_camtest';
export const duration = 2;
export const config = {
  look: { preset: 'studio_soft' },
  post: { dof: { focus: 'subject', fStop: 16 } },
  camera: { preset: 'drift', subject: 'hero', target: 'hero', analyticAnchors: true },
};

// vị trí cố định (tâm hộp) — anchors() giải tích, không phụ thuộc trạng thái
const POS = {
  hero: [0, 0.4, 0], tower: [-0.95, 0.8, -0.55], pad: [0.85, 0.05, 0.15],
  slab: [0, 0.35, -3.3], core: [0, 0.3, -3.3],
};
const LEAD = { x: 0.85, z: 0.15, y0: 2.2, r: 0.09, t0: 0.2, g: 3.2, e: 0.28 };
const PAD_TOP = 0.1;

// bi rơi từ y0 lúc t0, nảy 2 lần (hệ số hồi e), rồi nằm yên — hàm thuần của t
export function leadY(t) {
  const L = LEAD, yl = PAD_TOP + L.r;
  if (t <= L.t0) return L.y0;
  let tt = t - L.t0;
  const tf = Math.sqrt(2 * (L.y0 - yl) / L.g);
  if (tt < tf) return L.y0 - 0.5 * L.g * tt * tt;
  tt -= tf;
  let v = L.g * tf * L.e;
  for (let k = 0; k < 3; k++) {
    const tb = 2 * v / L.g;
    if (tt < tb) return yl + v * tt - 0.5 * L.g * tt * tt;
    tt -= tb; v *= L.e;
  }
  return yl;
}

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, C = tokens.COLOR, s = ctx.state;
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
  const add = (name, geo, m, p, cast = true) => { const o = new THREE.Mesh(geo, m); o.name = name; o.position.fromArray(p); o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
  s.hero = add('hero', new THREE.BoxGeometry(0.5, 0.8, 0.5, 4, 4, 4), mat(C.skinMid, { roughness: 0.5 }), POS.hero);
  s.tower = add('tower', new THREE.BoxGeometry(0.3, 1.6, 0.3), mat(C.steel, { metalness: 0.6, roughness: 0.4 }), POS.tower);
  s.pad = add('pad', new THREE.CylinderGeometry(0.28, 0.3, 0.1, 48), mat(C.wood, { roughness: 0.8 }), POS.pad);
  s.lead = add('lead', new THREE.SphereGeometry(LEAD.r, 48, 24), mat(C.accentKey, { roughness: 0.35 }), [LEAD.x, LEAD.y0, LEAD.z]);
  // khối mô lớn: chỉ mặt ngoài (FrontSide) → máy vào trong thì thấy lõi + thớ bên trong
  s.slab = add('slab', new THREE.BoxGeometry(3.0, 0.7, 2.6), mat(C.dermis, { roughness: 0.7 }), POS.slab);
  s.core = add('core', new THREE.SphereGeometry(0.1, 48, 24), mat(C.pus, { roughness: 0.4, emissive: C.pus, emissiveIntensity: 0.25 }), POS.core, false);
  s.core.receiveShadow = false;
  const fiberMat = mat(C.fat, { roughness: 0.6 });
  for (let i = 0; i < 7; i++) {
    const f = add(`fiber${i}`, new THREE.CylinderGeometry(0.018, 0.018, 2.2, 12), fiberMat, [-0.9 + i * 0.3, 0.12 + 0.06 * (i % 3), -3.3], false);
    f.rotation.x = Math.PI / 2; f.rotation.z = 0.25 * ((i % 2) ? 1 : -1); f.receiveShadow = false;
  }
}

export function update(t, ctx) {
  const s = ctx.state;
  s.lead.position.y = leadY(t);
  // CHỈ ĐỂ THỬ QA: cảnh tự dời máy sau camera M5 → một cú nhảy vị trí không khai cut
  if (ctx.params.jumpAt != null && t >= ctx.params.jumpAt) ctx.camera.position.x += 0.4;
}

export function anchors(t, ctx) {
  const name = ctx.params.focus || 'hero';
  const p = name === 'lead' ? [LEAD.x, leadY(t), LEAD.z] : POS[name] || POS.hero;
  return { [name]: p };
}

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
