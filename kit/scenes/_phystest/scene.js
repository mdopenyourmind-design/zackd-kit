// _phystest — cảnh tự kiểm của M14 (qa_physics). 4 s, 1 đơn vị = 10 cm (metersPerUnit 0,1 → g = 98,0665 đơn vị/s²).
// Bản ĐÚNG: hộp rơi tự do đúng g từ 70 cm, nảy e = 0,35 rồi nằm yên trên sàn; que cắm 8 cm vào khối mềm
// (khai allow_overlap lúc đang cắm, intentional_embed sâu 6–10 cm khi đã cắm); quả cầu lơ lửng trong vỏ kính (contained_within).
// Lỗi CỐ Ý bật bằng params.bug (dự án projects/_phystest_bugs):
//   penetrate   — lần chạm thứ hai hộp lún 2,5 cm vào sàn rồi nằm luôn trong sàn
//   float       — lần chạm thứ hai hộp dừng cách sàn 3 cm (lơ lửng)
//   linearfall  — đoạn rơi đầu là lerp tuyến tính (không gia tốc)
//   teleport    — từ t = 2 s hộp nhảy 6 cm sang trái trong một khung
//   camera_inside — t 2,8–3,65 s camera hạ xuống, chui vào tấm sàn
//   noshadow    — sàn quên receiveShadow (hộp đổ bóng mà không thấy bóng)
//   clipped     — vỏ kính (mustStayInFrame) trượt ra mép phải khung từ t = 2 s
export const id = '_phystest';
export const duration = 4;

const MPU = 0.1, G = 9.80665 / MPU, H0 = 7, HALF = 0.4, REST_E = 0.35;
const T1 = Math.sqrt((2 * H0) / G), V1 = G * T1, V2 = REST_E * V1, T2 = T1 + (2 * V2) / G;
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

// đáy hộp theo t (thuần); bug thay đổi mức dừng lần hai hoặc đoạn rơi đầu
function cubeBottom(t, bug) {
  if (t < T1) return bug === 'linearfall' ? H0 * (1 - t / T1) : H0 - 0.5 * G * t * t;
  const s = t - T1, arc = V2 * s - 0.5 * G * s * s;
  const L = bug === 'penetrate' ? -0.25 : bug === 'float' ? 0.3 : 0;
  const sEnd = (V2 + Math.sqrt(V2 * V2 - 2 * G * L)) / G;   // lúc cung nảy đi xuống chạm mức L
  return s < sEnd ? arc : L;
}

export const config = {
  lights: { target: [0, 1.2, 0], radius: 4.5 },
  physics: {
    metersPerUnit: MPU,                         // g suy ra = 98,0665 đơn vị/s² theo −Y
    objects: [
      { name: 'san', role: 'solid', support: 'fixed' },
      { name: 'hop', role: 'solid', freeFall: [[0, T1], [T1, T2]] },
      { name: 'khoi_mem', role: 'soft' },
      { name: 'que', role: 'solid' },
      { name: 'vo', role: 'solid', mustStayInFrame: true },
      { name: 'qua_cau', role: 'solid' },
    ],
    relations: [
      { a: 'que', b: 'khoi_mem', type: 'allow_overlap', timeWindow: [1.2, 2.5] },
      { a: 'que', b: 'khoi_mem', type: 'intentional_embed', timeWindow: [2.5, 4], minDepth: 0.6, maxDepth: 1.0 },
      { a: 'qua_cau', b: 'vo', type: 'contained_within' },
    ],
  },
};

export async function setup(ctx) {
  const { THREE, scene } = ctx, s = ctx.state, bug = ctx.params.bug || null;
  scene.background = new THREE.Color('#1b2a3a');
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  const add = (name, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

  s.san = add('san', new THREE.BoxGeometry(40, 0.4, 40), std('#8a8f96', { roughness: 0.9 }), 0, -0.2, 0);
  s.san.castShadow = false;
  if (bug === 'noshadow') s.san.receiveShadow = false;
  s.hop = add('hop', new THREE.BoxGeometry(2 * HALF, 2 * HALF, 2 * HALF), std('#e0a040'), -0.2, H0 + HALF, 1.3);
  s.khoi = add('khoi_mem', new THREE.BoxGeometry(2, 2, 2), std('#d98c8c', { roughness: 0.8 }), -0.9, 1.0, -1.2);
  s.que = add('que', new THREE.CylinderGeometry(0.07, 0.07, 2.4, 24), std('#c8c8d0', { metalness: 0.8, roughness: 0.3 }), -0.9, 6.7, -1.2);
  s.vo = add('vo', new THREE.SphereGeometry(0.75, 48, 24), std('#a8d8ff', { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1 }), 1.3, 0.75, 0.2);
  s.vo.castShadow = false;
  s.cau = add('qua_cau', new THREE.SphereGeometry(0.32, 40, 20), std('#4fb06a'), 1.3, 0.75, 0.2);
  ctx.camera.fov = 30;
}

export function update(t, ctx) {
  const s = ctx.state, bug = ctx.params.bug || null;
  // hộp: rơi tự do + nảy, xoay quanh trục đứng khi đang bay
  s.hop.position.set(-0.2 - (bug === 'teleport' && t >= 2 ? 0.6 : 0), cubeBottom(t, bug) + HALF, 1.3);
  s.hop.rotation.set(0, 3 * Math.min(t, T2), 0);
  // que: mũi đi từ y 5,5 xuống 1,2 (cắm 0,8 vào khối cao 2) trong 0–2,5 s rồi đứng yên
  const tip = 5.5 + (1.2 - 5.5) * smooth(0, 2.5, t);
  s.que.position.y = tip + 1.2;
  // vỏ kính + quả cầu bên trong nhấp nhô (biên độ 0,15, chu kỳ 2 s)
  const vx = 1.3 + (bug === 'clipped' ? 1.2 * smooth(2.0, 2.6, t) : 0);
  s.vo.position.x = vx;
  s.cau.position.set(vx, 0.75 + 0.15 * Math.sin(Math.PI * t), 0.2);
  // camera: dolly chậm đều + lắc ngang nhẹ; bug camera_inside hạ máy xuống dưới mặt sàn
  const dip = bug === 'camera_inside' ? smooth(2.8, 3.15, t) - smooth(3.3, 3.65, t) : 0;
  ctx.camera.position.set(0.3 * Math.sin((2 * Math.PI * t) / 8), 5.5 - 5.75 * dip, 15.5 - 0.3 * t);
  ctx.camera.lookAt(0, 1.6, -0.2);
}

export function anchors(t, ctx) { return { khoi_mem: [-0.9, 1.0, -1.2] }; }

export function dispose(ctx) { ctx.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
