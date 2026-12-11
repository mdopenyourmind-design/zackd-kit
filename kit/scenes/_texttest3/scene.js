// _texttest3 — 7 ca CỐ Ý GÂY CHỒNG CHỮ để chứng minh bộ xếp chỗ của M4 0.3 và cổng TEXT_OVERLAP của qa_safe.
// Mỗi mục timeline là một ca ("params": { "case": n, "text": {…} } trong projects/_texttest3/project.json, mốc tLocal):
//   1 hai nhãn neo sát nhau · 2 neo nằm trong dải phụ đề · 3 cảnh báo + viên bước + thẻ số cùng lúc · 4 hook trùng phụ đề
//   5 hai thẻ so sánh + nhãn · 6 neo chuyển động quét qua thẻ khác · 7 dây hai nhãn bắt chéo.
// Camera: fov 40, nhìn thẳng gốc tọa độ từ z ≈ 10 (1 đơn vị ≈ 264 px ở mặt z = 0), lùi rất chậm để không "đứng chết".
// Tắt bộ xếp chỗ để xem chồng: ?textLayout=0 (qa_safe --text-layout off).
export const id = '_texttest3';
export const duration = 3.5;
const PX = 263.7;
const toW = (x, y) => [(x - 540) / PX, (960 - y) / PX, 0];   // px khung chuẩn → điểm 3D trên mặt z = 0
export const config = {
  look: { preset: 'studio_soft' },
  // neo tĩnh của nhãn (không phải chủ thể → qa_motion không xét): ca 2 neo nằm TRONG dải phụ đề
  text: { anchors: { band: toW(640, 1268) } },
};
const ANCH = {
  1: { k1: [500, 860], k2: [586, 884] },
  3: { o: [540, 820] },
  4: { o: [540, 860] },
  5: { o: [540, 900] },
  6: { o: [540, 900] },
  7: { x1: [300, 900], x2: [780, 900] },
};
const sweep = (t) => toW(150 + 780 * Math.min(1, Math.max(0, (t - 0.25) / 2.4)), 520);

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, C = tokens.COLOR, s = ctx.state;
  s.case = Number(ctx.params?.case ?? 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: '#2F6FB7', roughness: 0.9 }));
  floor.position.z = -1.2; floor.receiveShadow = true; scene.add(floor);
  const ball = (r, col) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })); m.castShadow = true; scene.add(m); return m; };
  s.balls = {};
  const cols = ['#F4EEE6', '#FB7185', '#FDE047', '#9FE6FF'];
  Object.entries(ANCH[s.case] || {}).forEach(([k, p], i) => { const b = ball(0.16, cols[i % cols.length]); b.position.set(...toW(p[0], p[1])); s.balls[k] = b; });
  if (s.case === 2) { const b = ball(0.12, '#FB7185'); b.position.set(...toW(640, 1268)); }
  if (s.case === 6) { s.balls.sw = ball(0.1, '#FDE047'); }
  void C;
}

export function update(t, ctx) {
  const { camera } = ctx, s = ctx.state, k = Math.min(1, t / duration);
  camera.fov = 40; camera.near = 0.1; camera.far = 60;
  camera.position.set(0.04 * k, 0, 10 - 0.25 * k); camera.lookAt(0.04 * k, 0, 0);
  camera.updateProjectionMatrix();
  if (s.balls.sw) s.balls.sw.position.set(...sweep(t));
}

export function anchors(t, ctx) {
  const s = ctx.state, V = ctx.THREE.Vector3, out = {};
  for (const [k, b] of Object.entries(s.balls)) if (k !== 'sw') out[k] = b.position.clone();
  if (s.case === 6) out.sweep = new V(...sweep(t));
  return out;
}

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); o.material?.dispose?.(); } }); }
