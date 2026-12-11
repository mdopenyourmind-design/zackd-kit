// tissue_shot — khối mặt cắt da nhiều lớp có khối thật. Mỗi lớp là một "phiến" riêng: mặt cắt trước (đẩy hình học theo trường:
// đá cuội thượng bì, trung bì phồng viêm, tiểu thùy mỡ tròn mọng, bó cơ), hai mặt bên, mặt trên (da) cho lớp trên cùng.
// Các lớp gặp nhau đúng ở đường ranh (biên độ đẩy → 0 ở ranh) nên tạo khe mảnh bắt highlight ướt như bản gốc.
import * as THREE from 'three';
import { createSoft, displaceByField, setSoftAttr, domeField, vesselGeometry, dropGeometry, placeOnSurface, lobules } from '../../materials/soft.js';
import { createNoise, smoothstep, clamp, lerp, ease } from '../../core/util.js';

const X0 = -1.15, X1 = 1.15, Z0 = -0.7, Z1 = 0.35;      // khối: mặt cắt trước ở z = Z1
const WX = 0.05, WZ = 0.2;                              // tâm vết (miệng vết, giọt mủ)
const nz = createNoise(17);

// trường nền
const swell = (x, z) => Math.exp(-((x - WX) ** 2) / 0.16 - ((z - WZ) ** 2) / 0.22);               // vòm viêm
const crater = (x, z) => Math.exp(-(((x - WX) ** 2) + ((z - WZ) ** 2)) / 0.0035);                 // miệng vết
const skinTop = (x, z) => 1.18 + 0.15 * swell(x, z) - 0.035 * crater(x, z) + 0.012 * nz.noise2(x * 2.2, z * 2.2);
const epiBot = (x, z) => skinTop(x, z) - 0.075 - 0.02 * swell(x, z) - 0.028 * Math.pow(Math.abs(Math.sin(x * 13 + 0.6 * Math.sin(x * 5))), 0.7);
const derBot = (x) => 0.66 + 0.035 * Math.sin(x * 3.1 + 0.4) + 0.015 * nz.noise2(x * 4, 3.3);
const fatBot = (x) => 0.21 + 0.025 * Math.sin(x * 2.3 + 1.2) + 0.01 * nz.noise2(x * 5, 7.7);
const inflam = (x, y) => clamp(Math.exp(-((x - WX) ** 2) / 0.12 - ((y - 1.0) ** 2) / 0.09) * 1.15);

// Phiến lớp: mặt trước (lưới x × v), hai mặt bên (z × v). top/bot: (x, z) → y. disp: (x, y, v, e) → đẩy +z ở mặt trước.
function slab({ top, bot, disp, nx = 360, nv = 90, nzs = 24, attr }) {
  const out = {};
  // mặt trước
  const g = new THREE.PlaneGeometry(1, 1, nx, nv), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, x = lerp(X0, X1, u);
    const y0 = bot(x, Z1), y1 = top(x, Z1), y = lerp(y0, y1, v);
    const e = Math.pow(Math.sin(Math.PI * clamp(v)), 0.6);           // 0 ở ranh lớp
    const sideFade = smoothstep(0, 0.035, u) * smoothstep(0, 0.035, 1 - u);
    p.setXYZ(i, x, y, Z1 + (disp ? disp(x, y, v, e) * e * sideFade : 0));
  }
  g.computeVertexNormals();
  if (attr) setSoftAttr(g, attr);
  out.front = g;
  // mặt bên trái / phải (không đẩy)
  out.sides = [X0, X1].map((xs) => {
    const s = new THREE.PlaneGeometry(1, 1, nzs, Math.max(8, nv / 4)), q = s.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const u = q.getX(i) + 0.5, v = q.getY(i) + 0.5, z = lerp(Z1, Z0, u);
      const zz = xs < 0 ? lerp(Z0, Z1, u) : z;
      q.setXYZ(i, xs, lerp(bot(xs, zz), top(xs, zz), v), zz);
    }
    s.computeVertexNormals();
    if (attr) setSoftAttr(s, attr);
    return s;
  });
  return out;
}

export async function setup(ctx) {
  const { scene } = ctx, s = ctx.state;
  const soft = await createSoft(ctx);
  s.soft = soft;
  const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = shadow; scene.add(m); return m; };

  // ---- vật liệu
  const M = {
    skin: soft.skin({ tone: 'light', pores: 1, wetness: 0.25, sss: 1, scale: 0.3, flush: { color: '#E8604E', amount: 0.85 } }),
    epi: soft.tissue({ type: 'epidermis', wet: 0.9, bump: 0.35 }),
    derm: soft.tissue({ type: 'dermis', wet: 1, inflame: { amount: 1 } }),
    fat: soft.tissue({ type: 'fat', wet: 1, bump: 0.5 }),
    mus: soft.tissue({ type: 'muscle', wet: 0.8, dir: [1, 0.05, 0] }),
    art: soft.vessel({ type: 'artery', pulse: 1, radius: 0.045 }),
    vein: soft.vessel({ type: 'vein', pulse: 0.35, radius: 0.055 }),
    pus: soft.pus({ glow: 0.15, color: '#DEC490' }),                // túi mủ trong trung bì: kem nhạt (grade M2 tăng bão hòa)
    pusDrop: soft.pus({ glow: 0.5, color: '#ECCB8E' }),             // giọt trên miệng vết: lõi sáng ấm, đáy không sẫm thành ô liu
  };
  s.M = M;

  // ---- lớp
  const domesEpi = domeField({ seed: 3, cell: 0.055, height: 0.016, sizeVar: 0.3, blob: 0.1 });
  const domesFat = domeField({ seed: 9, cell: 0.11, height: 0.055, sizeVar: 0.4, blob: 0.13 });
  const domesDer = domeField({ seed: 13, cell: 0.3, height: 0.075, sizeVar: 0.5, blob: 0.22 });   // hợp vòm mềm hơn: không nếp gấp sắc → highlight liền
  const domesFat2 = domeField({ seed: 21, cell: 0.04, height: 0.006, sizeVar: 0.3, blob: 0.12 });

  const epi = slab({ top: skinTop, bot: epiBot, nv: 40, disp: (x, y) => domesEpi(x, y) + 0.004 });
  const der = slab({
    top: epiBot, bot: (x) => derBot(x), nv: 120,
    disp: (x, y, v) => 0.012 + 0.08 * inflam(x, y) + domesDer(x, y * 1.6) + 0.012 * nz.fbm2(x * 2.2, y * 2.8) + 0.003 * nz.noise2(x * 6, y * 6),   // không gợn tần cao: highlight trung bì thành dải liền theo dáng lớn
    attr: (x, y) => [0.0, inflam(x, y)],
  });
  const fat = slab({ top: (x) => derBot(x), bot: (x) => fatBot(x), nv: 150, nx: 420, disp: (x, y) => domesFat(x, y) + domesFat2(x + 3, y) * 0.6 + 0.008 });
  const mus = slab({ top: (x) => fatBot(x), bot: () => 0, nv: 60, disp: (x, y) => 0.006 + 0.012 * Math.pow(Math.abs(Math.sin(y * 48 + 2.5 * nz.noise2(x * 1.5, y * 6))), 0.5) });

  for (const [L, mat] of [[epi, M.epi], [der, M.derm], [fat, M.fat], [mus, M.mus]]) { add(L.front, mat); for (const sd of L.sides) add(sd, mat); }
  // tiểu thùy mỡ nổi hẳn lên mặt cắt: cầu méo mọng, nửa chìm (mỗi quả một dáng), trong dải mỡ
  const lob = lobules({ seed: 5, count: 150, box: [X0 + 0.06, 0.25, Z1 + 0.012, X1 - 0.06, 0.62, Z1 + 0.03], rMin: 0.032, rMax: 0.062, detail: 6, squash: 0.75 });
  { const p = lob.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const lo = fatBot(x) + 0.03, hi = derBot(x) - 0.03; if (y < lo || y > hi) p.setY(i, clamp(y, lo, hi)); } lob.computeVertexNormals(); }
  add(lob, M.fat);

  // ---- mặt trên: da (lưới x × z), ửng đỏ trên vòm viêm
  const top = new THREE.PlaneGeometry(1, 1, 300, 140), tp = top.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) + 0.5, w = tp.getY(i) + 0.5, x = lerp(X0, X1, u), z = lerp(Z1, Z0, w);
    tp.setXYZ(i, x, skinTop(x, z), z);
  }
  top.computeVertexNormals();
  // tháo hướng tam giác để mặt hướng lên
  if (top.attributes.normal.getY(0) < 0) { top.index.array.reverse(); top.computeVertexNormals(); }
  setSoftAttr(top, (x, y, z) => [0.15 * swell(x, z), clamp(swell(x, z) * 1.25 + crater(x, z))]);
  add(top, M.skin);

  // ---- mạch máu nửa chìm: chạy dọc mặt cắt, lặn vào trong khối ở hai đầu
  const vpath = (y0, amp, ph, r) => {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const u = k / 24, x = lerp(X0 + 0.02, X1 - 0.02, u);
      const dive = smoothstep(0.62, 0.98, Math.abs(2 * u - 1));
      pts.push([x, y0 + amp * Math.sin(u * 7 + ph) + 0.02 * nz.noise2(u * 6, ph), Z1 + r * 0.35 + 0.015 - dive * 0.3]);
    }
    return pts;
  };
  s.art = add(vesselGeometry(vpath(0.7, 0.04, 0.3, 0.045), { radius: 0.045, taper: 0.1 }), M.art);
  s.vein = add(vesselGeometry(vpath(0.52, 0.035, 2.1, 0.055), { radius: 0.055, taper: 0.08 }), M.vein);
  // nhánh nhỏ của động mạch đi lên trung bì
  for (const [x, h, bend] of [[-0.62, 0.22, -0.08], [-0.15, 0.17, 0.06], [0.45, 0.24, 0.1], [0.8, 0.18, -0.05]]) {
    const y0 = 0.7 + 0.04 * Math.sin(((x - X0) / (X1 - X0)) * 7 + 0.3);
    const pts = [[x, y0, Z1], [x + bend * 0.4, y0 + h * 0.5, Z1 + 0.005], [x + bend, y0 + h, Z1 - 0.01]];
    add(vesselGeometry(pts, { radius: 0.014, taper: 0.5, segments: 40, radial: 12 }), M.art);
  }

  // ---- mủ: túi mủ nửa chìm dưới thượng bì ở vết + giọt mủ trên miệng vết (có chân nối mặt da)
  const pocket = new THREE.SphereGeometry(0.09, 64, 32);
  pocket.scale(1.3, 0.8, 0.85);
  displaceByField(pocket, (x, y, z) => 0.01 * nz.noise3(x * 20, y * 20, z * 20));
  setSoftAttr(pocket, (x, y, z) => [clamp((z + 0.02) * 6), 0]);
  s.pocket = add(pocket, M.pus);
  s.pocket.position.set(WX - 0.02, epiBot(WX, Z1) - 0.08, Z1 + 0.035);

  const drop = add(dropGeometry({ radius: 0.07, height: 0.085, foot: 0.55, seed: 4, wobble: 0.06 }), M.pusDrop);
  const dy = skinTop(WX, WZ), e = 0.004;
  const n = new THREE.Vector3(-(skinTop(WX + e, WZ) - skinTop(WX - e, WZ)) / (2 * e), 1, -(skinTop(WX, WZ + e) - skinTop(WX, WZ - e)) / (2 * e)).normalize();
  placeOnSurface(drop, [WX, dy - 0.004, WZ], n);
  drop.castShadow = false;                      // giọt "thở" (đổi tỉ lệ theo t): không đổ bóng để bản đồ bóng không phụ thuộc thứ tự vẽ
  s.drop = drop; s.dropBase = drop.position.clone();

  s.focus = new THREE.Vector3(WX, 1.05, Z1);
  s.cam = { a: new THREE.Vector3(), t: new THREE.Vector3() };
}

export function update(t, ctx) {
  const s = ctx.state, cam = ctx.camera;
  const k = ease.inOutSine(clamp(t / 3.5));
  // camera: trung cảnh → macro vào miệng vết + giọt mủ, hơi vòng sang phải, hạ góc nhìn
  const az = lerp(-16, -7, k) * Math.PI / 180, el = lerp(17, 12, k) * Math.PI / 180, dist = lerp(6.4, 2.75, k);
  const tgt = s.cam.t.set(lerp(0.02, WX, k), lerp(0.74, 1.0, k), lerp(0.1, 0.28, k));
  cam.position.set(tgt.x + dist * Math.sin(az) * Math.cos(el), tgt.y + dist * Math.sin(el), tgt.z + dist * Math.cos(az) * Math.cos(el));
  cam.lookAt(tgt);
  cam.near = 0.05; cam.far = 60; cam.updateProjectionMatrix();   // near/far phải áp ngay (tránh lệch theo cảnh vẽ trước)
  s.focus.set(WX, lerp(0.85, 1.1, k), lerp(Z1, 0.27, k));
  // mủ "thở" nhẹ: giọt phồng chậm
  const b = 1 + 0.035 * Math.sin(t * 2.2);
  s.drop.scale.set(b, 1 + 0.06 * Math.sin(t * 2.2 + 0.4), b);
  s.soft.setTime(t);
}

export function anchors(t, ctx) {
  const s = ctx.state;
  // khoi = vùng mặt cắt đang được kể (dời theo cú đẩy máy về miệng vết, như đích nhìn của camera)
  const k = ease.inOutSine(clamp(t / 3.5));
  return { vet: new THREE.Vector3(WX, 1.12, WZ), khoi: new THREE.Vector3(lerp(0, WX, k), lerp(0.75, 0.95, k), Z1) };
}
