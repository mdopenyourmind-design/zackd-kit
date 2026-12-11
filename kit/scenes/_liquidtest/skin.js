// _liquidtest / skin — cảnh (c): mặt da cẳng tay (soft.skin() của M7, cong + nghiêng 12°), hai giọt máu và hai giọt mủ
// rỉ ra lớn dần; giọt máu trên trượt xuống dốc để lại vệt ướt rồi nhập vào giọt dưới (cổ nối mọc mượt), giọt gộp trượt tiếp;
// hai giọt mủ lớn dần tới khi chân chạm nhau thì hợp làm một rồi chảy chậm. Đơn vị: cm (metersPerUnit 0,01).
import * as THREE from 'three';
import { createSoft, recomputeSmoothNormals } from '../../materials/soft.js';
import { drops, heightSurface } from '../../fx/drops.js';
import { createNoise } from '../../core/util.js';

export const id = '_liquidtest_skin';
export const duration = 4;

const RC = 5.2, TILT = Math.tan((12 * Math.PI) / 180);
const nz = createNoise(17);
// cẳng tay: trụ bán kính RC dọc trục x, nghiêng xuống theo +x; gợn mềm rất nhẹ (cơ / gân dưới da)
// + nếp da mảnh (rãnh hẹp chạy chéo trục chi, sâu ~60 µm, đứt quãng theo nhiễu) để da không phẳng như nhựa
const crease = (x, z) => {
  const a = Math.sin(x * 4.1 + z * 2.3 + 1.7 * nz.noise2(x * 0.9, z * 0.9)), b = Math.sin(x * 2.2 - z * 4.6 + 1.3 * nz.noise2(x * 0.7 + 9, z * 0.7));
  return -0.006 * (Math.pow(Math.abs(a), 14) + 0.7 * Math.pow(Math.abs(b), 16)) * (0.55 + 0.45 * nz.noise2(x * 0.4 + 3, z * 0.4));
};
const surfY = (x, z) => Math.sqrt(Math.max(RC * RC - z * z, 0)) - RC - x * TILT + 0.03 * nz.noise2(x * 0.35, z * 0.35) + crease(x, z);
const SURF = heightSurface(surfY, { eps: 1e-3 });

const ITEMS = [
  { kind: 'blood', name: 'mau_duoi', at: [0.62, -0.42], t0: 0.12, grow: [0.12, 1.9], volume: [0.002, 0.03] },
  { kind: 'blood', name: 'mau_tren', at: [-0.62, -0.2], t0: 0.4, grow: [0.4, 1.75], volume: [0.002, 0.034], slide: { t: 1.8, v: 0.8, T: 0.28 } },
  { kind: 'pus', name: 'mu_trai', at: [-0.12, 0.78], t0: 0.25, grow: [0.25, 2.3], volume: [0.002, 0.042] },
  { kind: 'pus', name: 'mu_phai', at: [0.34, 0.98], t0: 0.75, grow: [0.75, 2.5], volume: [0.002, 0.038] },
];

export const config = {
  // da tự là mặt đỡ (sàn look ở y = 0 sẽ che phần da thấp hơn); vùng chủ thể khai sẵn (không đo từ khối bao giọt lúc dựng)
  look: { preset: 'macro_wet', exposure: 0.6, backdrop: { floor: false }, subject: { center: [0.15, -0.05, 0.3], radius: 1.8 } },
  post: { dof: { focus: (t, ctx) => ctx.state.focus, fStop: 13 }, ao: { intensity: 0.7 }, grain: 0.005 },
  camera: { subject: { center: [0.15, 0.05, 0.3], size: [2.6, 0.6, 2.3] }, target: [0.15, -0.05, 0.3], shots: [{ preset: 'drift', from: { dist: 7.2, elev: 40, azim: 12 }, to: { dist: 6.0, elev: 36, azim: 6 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 0.01, objects: [] },
};

function skinGeometry() {
  const X0 = -11, X1 = 5, Z0 = -4.2, Z1 = 4.2, NX = 380, NZ = 220;
  const g = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, NX, NZ);
  g.rotateX(-Math.PI / 2); g.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, surfY(x, z)); }
  recomputeSmoothNormals(g, 1e-6);
  return g;
}

export async function setup(ctx) {
  const s = ctx.state;
  const soft = await createSoft(ctx);
  s.soft = soft;
  const skinM = soft.skin({ tone: '#BF8E7C', pores: 1.8, wetness: 0.06, sss: 1, sssWidth: 1.3, veins: 0.5, scale: 1.0, dir: [1, 0, 0] });
  const skin = new THREE.Mesh(skinGeometry(), skinM);
  skin.name = 'da'; skin.castShadow = false; skin.receiveShadow = true;
  ctx.scene.add(skin);
  s.skin = skin;

  const D = drops(ctx, { surface: SURF, soft, items: ITEMS, duration, name: 'giot', lift: 0.0015 });
  ctx.scene.add(D.group);
  s.drops = D;
  s.focus = new THREE.Vector3(0.15, surfY(0.15, 0.3) + 0.15, 0.3);

  s.physics = {
    metersPerUnit: 0.01,
    objects: [{ name: 'da', role: 'soft', support: 'fixed' }, ...D.physics()],
  };
}

export function update(t, ctx) {
  ctx.state.drops.update(t);
  ctx.state.soft.setTime(t);
}

export function anchors(t, ctx) { return ctx.state.drops.anchors(t); }

export function dispose(ctx) { ctx.state.soft?.dispose(); ctx.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); }
