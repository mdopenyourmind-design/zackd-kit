// _fxtest/impact — cảnh thử M11 (a): viên bi thép (R 3 cm) rơi tự do 4,9 m, va vào tấm thép nằm ngang lúc t = 1,0 s,
// nảy (e = 0,22) rồi lăn chậm dần. Đơn vị: mét (metersPerUnit 1, g = 9,80665). Quỹ đạo GIẢI TÍCH (ballAt).
// Hiệu ứng là DỮ LIỆU ở projects/_fxtest/project.json (params.fx): impact đầy đủ + mũi tên lực + vệt. Mã cảnh chỉ đặt vật
// và gọi fxFromData / fx.update. Camera: M5 (config.camera). Chữ: M4 (config.text, nhãn tiếng Đức).
import { fxFromData } from '../../fx/index.js';
import { hardLib, bevelBox } from '../../materials/hard.js';

export const id = '_fxtest_impact';
export const duration = 4;

const G = 9.80665, R = 0.03, TOP = 0.03, YC = TOP + R, TI = 1.0, XI = -0.05, ZI = 0.02, VX0 = 0.12, E = 0.22, FR = 0.7;
// mốc chạm: rơi đầu → các lần nảy (e) cho tới khi vận tốc nảy < 3 cm/s → nằm lăn
const HITS = [TI]; { let v = E * G * TI; while (v > 0.03) { HITS.push(HITS[HITS.length - 1] + (2 * v) / G); v *= E; } }
const TREST = HITS[HITS.length - 1];
const VX = HITS.map((_, i) => VX0 * FR ** i);            // vận tốc ngang sau mỗi lần chạm
const XH = [XI]; for (let i = 1; i < HITS.length; i++) XH.push(XH[i - 1] + VX[i - 1] * (HITS[i] - HITS[i - 1]) * (i === 1 ? 1 : 1));
const DEC = 0.05;                                          // giảm tốc lăn (m/s²)

// vị trí tâm bi + góc lăn theo t (thuần)
export function ballAt(t) {
  if (t <= TI) return { p: [XI + VX0 * (t - TI), YC + 0.5 * G * (TI * TI - t * t), ZI], rot: 0 };
  let k = 0; while (k + 1 < HITS.length && t > HITS[k + 1]) k++;
  if (t < TREST) {
    const s = t - HITS[k], v = E ** (k + 1) * G * TI;
    const x = XH[k] + VX[k] * s;
    return { p: [x, YC + v * s - 0.5 * G * s * s, ZI], rot: -(x - XI) / R * 0.6 };
  }
  const v0 = VX[HITS.length - 1], s = Math.min(t - TREST, v0 / DEC), x = XH[HITS.length - 1] + v0 * s - 0.5 * DEC * s * s;
  return { p: [x, YC, ZI], rot: -(x - XI) / R * 0.6 };
}
const FREEFALL = [[0, TI]]; for (let i = 0; i + 1 < HITS.length && HITS[i + 1] - HITS[i] > 0.05; i++) FREEFALL.push([HITS[i], HITS[i + 1]]);

export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.1, 0], radius: 0.42 }, exposure: 1.22 },
  post: { dof: false, bloom: { strength: 0.4 } },
  camera: {
    seed: 11, near: 0.02,
    shots: [{ t0: 0, t1: 4, preset: 'orbit_small', target: [0, 0.12, 0], subject: { center: [0, 0.12, 0], size: [0.46, 0.3, 0.4] },
      from: { azim: -32, elev: 22, fill: 0.42 }, to: { azim: -8 } }],
  },
  physics: {
    metersPerUnit: 1,
    objects: [
      { name: 'platte', role: 'solid', support: 'ground' },
      { name: 'kugel', role: 'solid', freeFall: FREEFALL, support: 'platte' },
    ],
    relations: [{ a: 'kugel', b: 'platte', type: 'resting_on', timeWindow: [TREST, 4] }],
  },
  text: {
    labels: [
      { text: 'Stoßkraft', anchor: 'kraft', t0: 1.0, t1: 1.75, side: 'right' },
      { text: 'Stahlkugel', anchor: 'kugel', t0: 1.85, t1: 3.9, side: 'left' },
    ],
  },
};

// điểm cho hiệu ứng (rộng hơn anchors(): có cả lúc bi còn ở ngoài khung)
export function fxPoints(t) {
  const b = ballAt(t).p;
  return { ball: b, ball_top: [b[0], b[1] + R, b[2]], impact: [XI, TOP, ZI] };
}

export async function setup(ctx) {
  const { THREE, scene } = ctx, s = ctx.state, H = hardLib(ctx);
  const [thepTam, thepBi] = await Promise.all([
    H.steel({ variant: 'forged', tint: '#7E858E', rough: [0.4, 0.66], wear: 0.4, scratches: 0.55, edgeDark: 0.3 }),
    H.steel({ variant: 'polished', wear: 0.15, scratches: 0.25, edgeDark: 0.05 }),
  ]);
  thepTam.metalness = 0.8;   // thép cán có vảy oxit: còn chút khuếch tán → bóng của viên bi đọc được trên tấm
  s.platte = new THREE.Mesh(bevelBox(1.2, TOP, 0.8, 0.006), thepTam);
  s.platte.name = 'platte'; s.platte.position.set(0, TOP / 2, 0); s.platte.rotation.y = 0.12;
  s.kugel = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), thepBi);
  s.kugel.name = 'kugel';
  for (const m of [s.platte, s.kugel]) { m.castShadow = m.receiveShadow = true; scene.add(m); }
  s.mats = [thepTam, thepBi];
  s.fx = fxFromData(ctx, ctx.params.fx || [], { anchors: fxPoints });
}

export function update(t, ctx) {
  const s = ctx.state, b = ballAt(t);
  s.kugel.position.set(b.p[0], b.p[1], b.p[2]);
  s.kugel.rotation.set(0, 0.4, b.rot);
  s.fx.update(t);
}

export function anchors(t) {
  const out = { platte: [XI + 0.12, TOP, ZI + 0.1] };
  if (t >= 0.97) { const b = ballAt(t).p; out.kugel = b; if (t <= 1.8) out.kraft = [b[0], b[1] + R + 0.11, b[2]]; }
  return out;
}

export function dispose(ctx) { ctx.state.fx?.dispose(); ctx.scene.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); for (const m of ctx.state.mats || []) m.dispose(); }
