// _hardtest — cảnh tự kiểm 3 s của M6 (vật liệu cứng). Hai bậc trưng bày: bậc sau (cao) 4 kim loại, bậc trước 4 điện môi;
// mỗi mẫu = khối bo mép + quả cầu đặt trên. Look metal_show, camera đẩy + orbit chậm (để kiểm lấp lánh giữa 2 khung liền).
// params (project.json): { cam: { az, el, dist, target:[x,y,z] } } → máy đứng yên (ảnh cận cho README / QA).
import { hardLib, bevelBox } from '../../materials/hard.js';

export const id = '_hardtest';
export const duration = 3;
export const config = {
  look: { preset: 'metal_show', subject: { center: [0, 0.3, -0.05], radius: 0.95 }, exposure: 1.1 },
  post: { dof: false },
};

// [hàm, tham số, nhãn]
const SAMPLES = [
  ['steel', { variant: 'forged', wear: 0.6, scratches: 0.7, edgeDark: 0.3 }, 'thép rèn'],
  ['steel', { variant: 'polished', wear: 0.25, scratches: 0.35, edgeDark: 0.1 }, 'thép bóng'],
  ['brass', { wear: 0.5, tarnish: 0.45 }, 'đồng thau'],
  ['lead', { oxide: 0.55 }, 'chì'],
  ['wood', { species: 'oak', finish: 'raw' }, 'gỗ thô'],
  ['wood', { species: 'walnut', finish: 'oiled' }, 'gỗ phủ dầu'],
  ['leather', { wear: 0.45 }, 'da thuộc'],
  ['plastic', { color: '#DCD6CA', gloss: 0.65 }, 'nhựa'],
];
const COLS = [-0.525, -0.175, 0.175, 0.525];
const BACK_H = 0.5, FRONT_H = 0.14, R = 0.11;

export async function setup(ctx) {
  const { THREE, scene } = ctx, s = ctx.state, H = hardLib(ctx);
  const mats = await Promise.all(SAMPLES.map(([fn, o]) => H[fn](o)));
  const sph = new THREE.SphereGeometry(R, 128, 96);
  const boxBack = bevelBox(0.25, BACK_H, 0.25, 0.022), boxFront = bevelBox(0.25, FRONT_H, 0.25, 0.022);
  s.items = [];
  SAMPLES.forEach((smp, i) => {
    const back = i < 4, x = COLS[i % 4], z = back ? -0.36 : 0.3, bh = back ? BACK_H : FRONT_H;
    const box = new THREE.Mesh(back ? boxBack : boxFront, mats[i]);
    box.position.set(x, bh / 2, z); box.rotation.y = (back ? 0.22 : -0.18) + 0.05 * (i % 2);
    const ball = new THREE.Mesh(sph, mats[i]);
    ball.position.set(x, bh + R, z); ball.rotation.set(0.4 * i, 0.9 * i, 0);
    for (const m of [box, ball]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
    s.items.push({ box, ball, label: smp[2] });
  });
  if (ctx.params.ref) {                 // QA: cầu trơn màu token (gỗ / thép) để so màu ảnh ra
    for (const [c, x, mt] of [[ctx.tokens.COLOR.wood, -0.18, 0], [ctx.tokens.COLOR.steel, 0.18, 1]]) {
      const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: mt ? 0.35 : 0.8, metalness: mt });
      if (mt) ctx.look?.useEnv?.(m, 2.8);
      const b = new THREE.Mesh(sph, m); b.position.set(x, R, 0.75); b.castShadow = b.receiveShadow = true; scene.add(b); mats.push(m);
    }
  }
  s.mats = mats;
}

export function update(t, ctx) {
  const { util, camera, params } = ctx, D = Math.PI / 180;
  let az, el, dist, tg;
  if (params.cam) {
    ({ az, el, dist } = params.cam); tg = params.cam.target || [0, 0.14, -0.03];
  } else {
    const k = util.ease.inOutSine(util.clamp(t / duration));
    az = util.lerp(-10, 4, k); el = util.lerp(21, 18, k); dist = util.lerp(5.15, 4.85, k); tg = [0, util.lerp(0.13, 0.15, k), -0.03];
  }
  camera.position.set(tg[0] + dist * Math.sin(az * D) * Math.cos(el * D), tg[1] + dist * Math.sin(el * D), tg[2] + dist * Math.cos(az * D) * Math.cos(el * D));
  camera.lookAt(tg[0], tg[1], tg[2]);
  camera.near = 0.05; camera.far = 60;
}

export function anchors(t, ctx) {
  const s = ctx.state;
  return { thep_ren: s.items[0].ball.position.clone(), nhua: s.items[7].box.position.clone() };
}

export function dispose(ctx) { ctx.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); for (const m of ctx.state.mats || []) m.dispose(); }
