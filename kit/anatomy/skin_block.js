// skin_block.js — M9: khối da cắt lớp có KHỐI THẬT.
// Mỗi lớp (lớp sừng, thượng bì, trung bì, mỡ, cơ tùy chọn) là một vỏ KÍN: mặt cắt trước (đẩy nổi theo trường riêng của lớp),
// mặt sau, hai mặt bên, mặt trên và mặt dưới đi theo đường ranh lớp. Ranh lớp là hàm (x, z) uốn lượn hữu cơ (nhú bì, sóng lớn,
// mỡ lồi lên trung bì). Mặt trên là da thật (vật liệu skin) có lõm chân lông tĩnh và 3 kênh biến dạng theo t bằng MORPH:
//   dent  (vết lõm do dị vật đè/cắm, kèm gờ mô ép dọc thân dị vật ở mặt cắt)
//   swell (sưng viêm: da phồng, mặt cắt phồng ra)
//   push  (ổ mủ lớn dần đẩy mô ra xung quanh)
// update chỉ đổi morphTargetInfluences + uniform mặt nạ viêm (uMask.x) → hình học dựng một lần.
import * as THREE from 'three';
import { createNoise, mulberry32 } from '../core/util.js';
import { domeField } from '../materials/soft.js';
import { grid, addMorphs, softAttr, capsuleDist2D, smooth01, mesh, mergeIndexed, weld } from './geo.js';

export const LAYER_ORDER = ['corneum', 'epidermis', 'dermis', 'fat', 'muscle'];
export const MORPHS = ['dent', 'swell', 'push'];

const DEF = {
  seed: 11,
  size: { w: 2.4, d: 1.2 },
  front: 0.3,                                   // z của mặt cắt trước
  layers: { corneum: 0.018, epidermis: 0.085, dermis: 0.62, fat: 0.5, muscle: 0.22 },
  papillae: { amp: 0.05, scale: 1 },            // biên độ ranh thượng bì–trung bì, nhân mật độ
  waves: 1,                                     // nhân độ uốn lượn các ranh dưới
  lobules: { big: 14, mid: 34, small: 60, seed: 5, scale: 1.7 },
  res: 1,
  relief: 1,
};

/**
 * skinBlock(ctx, soft, opts) — soft = kết quả createSoft(ctx) (M7). Trả về đối tượng khối (xem README mục 2).
 */
export function skinBlock(ctx, soft, opts = {}) {
  const o = { ...DEF, ...opts, size: { ...DEF.size, ...(opts.size || {}) }, layers: { ...DEF.layers, ...(opts.layers || {}) },
    papillae: { ...DEF.papillae, ...(opts.papillae || {}) }, lobules: opts.lobules === false ? false : { ...DEF.lobules, ...(opts.lobules || {}) } };
  const nz = createNoise(o.seed), nz2 = createNoise(o.seed + 101);
  const X0 = -o.size.w / 2, X1 = o.size.w / 2, Z1 = o.front, Z0 = Z1 - o.size.d;
  const L = o.layers, W = o.waves, rel = o.relief;
  const names = LAYER_ORDER.filter((n) => (L[n] || 0) > 0);
  const H = names.reduce((s, n) => s + L[n], 0);
  const dimples = o.dimples || [];

  // ---------- đường ranh (x, z) → y ----------
  const topStatic = (x, z) => {
    let y = H + 0.010 * nz.fbm2(x * 1.2, z * 1.2) + 0.004 * nz.noise2(x * 6.5, z * 6.5);
    for (const d of dimples) { const r2 = ((x - d.x) ** 2 + (z - d.z) ** 2) / (d.r * d.r); if (r2 < 9) y -= d.d * Math.exp(-r2); }
    return y;
  };
  const pap = o.papillae;
  const cornBot = (x, z) => topStatic(x, z) - L.corneum * (1 + 0.25 * nz.noise2(x * 9, z * 9));
  const epiBot = (x, z) => {
    const s1 = 0.5 + 0.5 * Math.sin(x * 6.5 * pap.scale + 1.6 * nz.noise2(x * 0.8, z * 0.8 + 3));
    const s2 = Math.pow(0.5 + 0.5 * Math.sin(x * 23 * pap.scale + z * 7 + 2.2 * nz.noise2(x * 2.1, z * 2.1)), 2);
    return Math.min(cornBot(x, z) - 0.03, topStatic(x, z) - L.corneum - L.epidermis - pap.amp * (0.55 * s1 + 0.45 * s2));
  };
  const lobScallop = domeField({ seed: o.seed + 7, cell: 0.2, height: 1, sizeVar: 0.5, blob: 0.12 });
  const yDerBase = H - L.corneum - L.epidermis - L.dermis;
  const derBot = (x, z) => {
    const y = yDerBase + W * (0.07 * nz.fbm2(x * 0.9 + 7, z * 0.9) + 0.035 * Math.sin(x * 2.3 + 0.7) + 0.03 * lobScallop(x * 1.0, z * 1.0 + 0.5));
    return Math.min(epiBot(x, z) - 0.12, y);
  };
  const fatBot = (x, z) => {
    if (!(L.muscle > 0)) return 0;
    const y = L.muscle + W * (0.045 * nz2.fbm2(x * 1.1 + 13, z * 1.1) + 0.02 * Math.sin(x * 3.1 + 2));
    return Math.max(0.06, Math.min(derBot(x, z) - 0.12, y));
  };
  const bounds = { corneum: [cornBot, topStatic], epidermis: [epiBot, cornBot], dermis: [derBot, epiBot], fat: [fatBot, derBot], muscle: [() => 0, fatBot] };
  if (!(L.muscle > 0)) bounds.fat = [() => 0, derBot];

  // ---------- trường đẩy nổi mặt cắt trước (theo lớp) ----------
  const holes = o.holes || [];
  const holeMask = (x, y) => {     // → [nhân relief, gờ thêm]
    let m = 1, rim = 0;
    for (const h of holes) {
      const b = h.b || h.a, d = capsuleDist2D(x, y, h.a[0], h.a[1], b[0], b[1]);
      const f = h.fade ?? 0.03;
      m = Math.min(m, smooth01(h.r, h.r + f, d));
      if (h.rim) rim += h.rim * Math.exp(-(((d - h.r - f * 0.5) / (f * 0.6)) ** 2));
    }
    return [m, rim];
  };
  const dEpi = domeField({ seed: o.seed + 3, cell: 0.046, height: 0.013, sizeVar: 0.35, blob: 0.1 });
  const dDer = domeField({ seed: o.seed + 13, cell: 0.34, height: 0.05, sizeVar: 0.5, blob: 0.1 });
  const dDer2 = domeField({ seed: o.seed + 17, cell: 0.09, height: 0.008, sizeVar: 0.4, blob: 0.12 });
  const dFat = domeField({ seed: o.seed + 9, cell: 0.105, height: 0.05, sizeVar: 0.45, blob: 0.13 });
  const dFat2 = domeField({ seed: o.seed + 21, cell: 0.042, height: 0.012, sizeVar: 0.35, blob: 0.12 });
  const RELIEF = {
    corneum: (x, y) => 0.0025 + 0.0018 * nz.noise2(x * 30, y * 30),
    epidermis: (x, y) => 0.004 + dEpi(x, y),
    dermis: (x, y) => 0.012 + dDer(x, y * 1.5) + dDer2(x + 2, y) + 0.018 * nz.fbm2(x * 2.6, y * 3.4) + 0.0025 * Math.sin(y * 64 + 5 * nz.noise2(x * 2.5, y * 2.5)),
    fat: (x, y) => 0.008 + dFat(x, y) + 0.6 * dFat2(x + 3, y),
    muscle: (x, y) => 0.006 + 0.012 * Math.pow(Math.abs(Math.sin(y * 52 + 2.5 * nz.noise2(x * 1.4, y * 6))), 0.5) + 0.006 * nz.noise2(x * 3, y * 9),
  };

  // ---------- trường biến dạng theo t (morph) ----------
  const M = o.morphs || {};
  const top0 = topStatic;
  const isFace = (z) => z > Z1 - 0.025;
  const fDent = M.dent ? (x, y, z) => {
    const d = M.dent, r2 = ((x - d.at[0]) ** 2 + (z - d.at[1]) ** 2) / (d.radius * d.radius);
    const fall = Math.exp(-Math.max(0, top0(x, z) - y) / (d.fall ?? 0.28));
    let dy = r2 < 12 ? -d.depth * Math.exp(-r2) * fall : 0, dz = 0;
    if (d.groove && isFace(z)) {
      const g = d.groove, dc = capsuleDist2D(x, y, g.a[0], g.a[1], g.b[0], g.b[1]), w = g.w ?? 0.03;
      // lõi rãnh: là phẳng relief về mặt cắt (z − Z1 = độ nổi hiện có) + lún thêm; hai bên: gờ mô bị ép
      const K = Math.exp(-((dc / w) ** 4));
      dz = -(Math.max(0, z - Z1) * (g.flatten ?? 1) + (g.depth ?? 0.004)) * K + (g.rim ?? 0.012) * Math.exp(-(((dc - 1.7 * w) / (0.8 * w)) ** 2));
    }
    return dy || dz ? [0, dy, dz] : null;
  } : null;
  const fSwell = M.swell ? (x, y, z) => {
    const s = M.swell, r2 = ((x - s.at[0]) ** 2 + (z - s.at[1]) ** 2) / (s.radius * s.radius);
    const fall = Math.exp(-Math.max(0, top0(x, z) - y) / (s.fall ?? 0.55));
    const dy = r2 < 12 ? s.height * Math.exp(-r2) * fall : 0;
    let dz = 0;
    if (s.face && isFace(z)) { const q = ((x - s.at[0]) ** 2 + (y - s.face.y) ** 2) / (s.face.r * s.face.r); if (q < 12) dz = s.face.amount * Math.exp(-q); }
    return dy || dz ? [0, dy, dz] : null;
  } : null;
  const fPush = M.push ? (x, y, z) => {
    const p = M.push, c = p.center, face = isFace(z);
    const vx = x - c[0], vy = y - c[1], vz = face ? 0 : z - c[2];
    const d = Math.hypot(vx, vy, vz); if (d < 1e-6) return null;
    const R = p.radius, q = d / R; if (q > 3.5) return null;
    const a = p.amount * Math.exp(-q * q) * Math.min(1, q / 0.35);
    // mặt cắt: là phẳng relief quanh ổ mủ (ổ mủ không bị vùi trong gồ mô)
    const flat = face ? -Math.max(0, z - Z1) * (p.flatten ?? 0.85) * Math.exp(-((q / 0.62) ** 4)) : 0;
    return [vx / d * a, vy / d * a + (p.lift ?? 0) * a, vz / d * a + flat];
  } : null;
  const fields = [fDent, fSwell, fPush];
  const hasMorph = fields.some(Boolean);
  const deform = (g) => (hasMorph ? addMorphs(g, fields) : g);

  // ---------- mặt nạ viêm (aSoft.y) ----------
  const inf = o.inflame || null;
  const infMask = (x, y, z) => {
    if (!inf) return 0;
    const d2 = (x - inf.at[0]) ** 2 + ((y - inf.at[1]) * (inf.yScale ?? 1.3)) ** 2 + ((z - inf.at[2]) * 0.8) ** 2;
    return Math.exp(-d2 / (inf.radius * inf.radius)) * (0.85 + 0.15 * nz.noise2(x * 7, y * 7 + z * 3));
  };

  // ---------- vật liệu ----------
  const mo = o.materials || {};
  const mats = {
    skin: mo.skin || soft.skin({ tone: 'light', pores: 1, wetness: 0.3, sss: 1, scale: 0.3, flush: { color: inf?.skinColor || '#E2604C', amount: 0 }, ...(o.skin || {}) }),
    corneum: mo.corneum || soft.tissue({ type: 'epidermis', color: '#FBE3D8', wet: 0.6, bump: 0.5, scale: 1.6 }),
    epidermis: mo.epidermis || soft.tissue({ type: 'epidermis', wet: 0.95, bump: 0.4, inflame: inf ? { amount: 0, color: '#F07A64' } : undefined }),
    dermis: mo.dermis || soft.tissue({ type: 'dermis', wet: 1, ...(o.dermisColor ? { color: o.dermisColor } : {}), inflame: inf ? { amount: 0, color: inf.color || '#A01C22' } : undefined }),
    fat: mo.fat || soft.tissue({ type: 'fat', wet: 1, bump: 0.5 }),
    muscle: mo.muscle || soft.tissue({ type: 'muscle', wet: 0.85, dir: [1, 0.05, 0] }),
  };

  // ---------- dựng vỏ từng lớp ----------
  const group = new THREE.Group(); group.name = 'skin_block';
  const R = o.res;
  const NX = Math.round(480 * R), meshes = [], layers = {};
  const morphMeshes = [];
  const morphIndex = { dent: 0, swell: 1, push: 2 };
  const influence = { dent: 0, swell: 0, push: 0 };
  const track = (m) => { if (m.morphTargetInfluences) morphMeshes.push(m); meshes.push(m); return m; };
  const nvOf = { corneum: 6, epidermis: 34, dermis: 150, fat: 120, muscle: 44 };
  const bottomName = names[names.length - 1];
  for (const name of names) {
    const [bot, top] = bounds[name];
    const lg = new THREE.Group(); lg.name = 'skin_' + name; group.add(lg);
    const mat = mats[name], rf = RELIEF[name];
    const attr = (name === 'dermis' || name === 'epidermis') && inf ? (g) => softAttr(g, (x, y, z) => [0, infMask(x, y, z)]) : (g) => g;
    const nv = Math.max(6, Math.round(nvOf[name] * R));
    // mặt cắt trước
    const front = grid(NX, nv, (u, v) => {
      const x = X0 + (X1 - X0) * u, y0 = bot(x, Z1), y1 = top(x, Z1), y = y0 + (y1 - y0) * v;
      const e = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, v))), 0.6);
      const side = smooth01(0, 0.07, u) * smooth01(0, 0.07, 1 - u);
      let dz = 0;
      if (rel > 0) { const [hm, rim] = holeMask(x, y); dz = (rf(x, y) * hm + rim) * e * side * rel; }
      return [x, y, Z1 + dz];
    }, [0, 0, 1]);
    attr(front); deform(front);
    track(mesh(front, mat, { name: `skin_${name}_front`, parent: lg, order: 0 }));
    // hai mặt bên
    for (const xs of [X0, X1]) {
      const sg = grid(Math.round(40 * R), Math.max(4, Math.round(nv / 3)), (u, v) => {
        const z = Z1 + (Z0 - Z1) * u, y0 = bot(xs, z), y1 = top(xs, z);
        return [xs, y0 + (y1 - y0) * v, z];
      }, [xs < 0 ? -1 : 1, 0, 0]);
      attr(sg); deform(sg);
      track(mesh(sg, mat, { name: `skin_${name}_side${xs < 0 ? 'L' : 'R'}`, parent: lg, order: 1 }));
    }
    // mặt sau
    const bg = grid(Math.round(120 * R), Math.max(4, Math.round(nv / 3)), (u, v) => {
      const x = X0 + (X1 - X0) * u, y0 = bot(x, Z0), y1 = top(x, Z0);
      return [x, y0 + (y1 - y0) * v, Z0];
    }, [0, 0, -1]);
    attr(bg); deform(bg);
    track(mesh(bg, mat, { name: `skin_${name}_back`, parent: lg, order: 2 }));
    // mặt trên: lớp sừng = da thật (vật liệu skin, phân giải cao); lớp trong = ranh (thô, chỉ để khối kín)
    const outer = name === names[0];
    const tnx = outer ? NX : Math.round(120 * R), tnz = outer ? Math.round(170 * R) : Math.round(40 * R);
    const tg = grid(tnx, tnz, (u, w) => { const x = X0 + (X1 - X0) * u, z = Z1 + (Z0 - Z1) * w; return [x, top(x, z), z]; }, [0, 1, 0]);
    if (outer) softAttr(tg, (x, y, z) => [0, inf ? infMask(x, inf.at[1], z) * 1.1 : 0]); else attr(tg);
    deform(tg);
    track(mesh(tg, outer ? mats.skin : mat, { name: outer ? 'skin_surface' : `skin_${name}_top`, parent: lg, order: outer ? 0 : 2 }));
    // mặt dưới
    const dg = grid(Math.round(120 * R), Math.round(40 * R), (u, w) => { const x = X0 + (X1 - X0) * u, z = Z1 + (Z0 - Z1) * w; return [x, bot(x, z), z]; }, [0, -1, 0]);
    attr(dg); deform(dg);
    track(mesh(dg, mat, { name: `skin_${name}_bottom`, parent: lg, order: 2, cast: name === bottomName }));
    layers[name] = { group: lg, material: mat, bot, top };
  }

  // ---------- tiểu thùy mỡ nhiều cỡ nổi trên mặt cắt mỡ ----------
  let lobMesh = null;
  // keepout: [{ a:[x,y], b:[x,y], r }] — đoạn (trên mặt cắt) mà tiểu thùy phải tránh (mạch chạy giữa các vách mỡ)
  const addLobules = (keepout = []) => {
    if (lobMesh || !o.lobules || !names.includes('fat')) return lobMesh;
    const lb = o.lobules, Rr = mulberry32(lb.seed), ln = createNoise(lb.seed + 3);
    const [fb, ft] = bounds.fat;
    const placed = [], geos = [];
    const sc = lb.scale ?? 1;
    const classes = [[lb.big, 0.065 * sc, 0.105 * sc, 3], [lb.mid, 0.035 * sc, 0.06 * sc, 3], [lb.small, 0.014 * sc, 0.03 * sc, 2]];
    for (const [count, rMin, rMax, det] of classes) {
      let n = 0;
      for (let tries = 0; tries < count * 30 && n < count; tries++) {
        const r = rMin + (rMax - rMin) * Math.pow(Rr(), 1.2);
        const x = X0 + 0.06 + (X1 - X0 - 0.12) * Rr();
        const lo = fb(x, Z1) + r * 1.3, hi = ft(x, Z1) - r * 0.45;   // đáy: chừa đủ để không lòi xuống lớp cơ
        if (hi <= lo) continue;
        const y = lo + (hi - lo) * Rr();
        let ok = true;
        for (const p of placed) { if (Math.hypot(p[0] - x, p[1] - y) < (p[2] + r) * 0.82) { ok = false; break; } }
        if (ok) for (const k of keepout) { if (capsuleDist2D(x, y, k.a[0], k.a[1], k.b[0], k.b[1]) < r * 0.85 + k.r) { ok = false; break; } }
        if (!ok) continue;
        placed.push([x, y, r]); n++;
        const g = new THREE.IcosahedronGeometry(r, det);
        const ox = Rr() * 10, sx = 1 + (Rr() - 0.5) * 0.35, sy = 1 + (Rr() - 0.5) * 0.3;
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const a = p.getX(i), b = p.getY(i), c = p.getZ(i);
          const k = 1 + 0.1 * ln.noise3(a / r * 1.3 + ox, b / r * 1.3, c / r * 1.3);
          p.setXYZ(i, a * sx * k, b * sy * k, c * 0.78 * k);
        }
        const wg = weld(g);
        const zc = Z1 + RELIEF.fat(x, y) * 0.6 * rel - r * 0.36;
        wg.translate(x, y, zc);
        geos.push(wg);
      }
    }
    const lg = mergeIndexed(geos);
    lg.computeVertexNormals();
    deform(lg);
    lobMesh = mesh(lg, mats.fat, { name: 'skin_fat_lobules', parent: layers.fat.group, order: 0 });
    lobMesh.userData.anatomy = 'skin';
    meshes.push(lobMesh);
    if (lobMesh.morphTargetInfluences) { morphMeshes.push(lobMesh); for (const k of MORPHS) lobMesh.morphTargetInfluences[morphIndex[k]] = influence[k]; }
    layers.fat.lobules = placed;
    return lobMesh;
  };

  for (const m of meshes) m.userData.anatomy = 'skin';
  if (o.lobules && !o.lobules.defer) addLobules([]);

  // ---------- API ----------
  const block = {
    group, layers, materials: mats, meshes, names,
    X0, X1, Z0, Z1, H, seed: o.seed,
    top: topStatic,
    /** y của mặt TRÊN lớp `name` tại (x, z) (tĩnh, chưa morph). */
    y: (name, x, z) => (bounds[name] ? bounds[name][1](x, z) : topStatic(x, z)),
    yBot: (name, x, z) => (bounds[name] ? bounds[name][0](x, z) : 0),
    /** Vùng chứa cho vesselNetwork: { x:[a,b], z:[a,b], yMin(x,z), yMax(x,z) } của một lớp hoặc dải nhiều lớp. */
    bounds: (from, to = from, margin = 0) => ({
      x: [X0 + margin, X1 - margin], z: [Z0 + margin, Z1],
      yMin: (x, z) => bounds[to][0](x, z) + margin, yMax: (x, z) => bounds[from][1](x, z) - margin,
    }),
    relief: (name, x, y) => (RELIEF[name] ? RELIEF[name](x, y) * rel : 0),
    /** z tĩnh của mặt cắt trước tại (x, y) — đúng như lưới đã dựng (relief × e × mép × lỗ chừa). Cho mạch / tuyến bám mặt cắt. */
    faceZ: (x, y) => {
      if (rel <= 0) return Z1;
      for (const n of names) {
        const [b, t] = bounds[n], y0 = b(x, Z1), y1 = t(x, Z1);
        if (y >= y0 && y <= y1) {
          const v = (y - y0) / Math.max(1e-6, y1 - y0), e = Math.pow(Math.sin(Math.PI * v), 0.6);
          const u = (x - X0) / (X1 - X0), side = smooth01(0, 0.07, u) * smooth01(0, 0.07, 1 - u);
          const [hm, rim] = holeMask(x, y);
          return Z1 + (RELIEF[n](x, y) * hm + rim) * e * side * rel;
        }
      }
      return Z1;
    },
    layerAt: (x, y, z = Z1) => { for (const n of names) { const [b, t] = bounds[n]; if (y >= b(x, z) && y <= t(x, z)) return n; } return null; },
    fields, hasMorph, addLobules,
    /** Gắn cùng biến dạng morph của khối cho geometry khác (lông, mạch) — gọi TRƯỚC khi tạo Mesh, rồi block.track(mesh). */
    deform: (g) => deform(g),
    track: (m) => { if (m.morphTargetInfluences) { morphMeshes.push(m); for (const k of MORPHS) m.morphTargetInfluences[morphIndex[k]] = influence[k]; } return m; },
    setMorph(name, v) {
      if (!(name in morphIndex)) return;
      influence[name] = v;
      for (const m of morphMeshes) if (m.morphTargetInfluences) m.morphTargetInfluences[morphIndex[name]] = v;
    },
    /** Viêm lan: a = 0 (không) → ~8 (đỏ lan rộng 1,4 × bán kính). */
    setInflame(a, skinAmount = a * 0.5) {
      for (const k of ['dermis', 'epidermis']) { const u = mats[k]?.userData?.softU; if (u?.uMask) u.uMask.value.x = k === 'epidermis' ? a * 0.6 : a; }
      const su = mats.skin?.userData?.softU; if (su?.uMask) su.uMask.value.x = skinAmount;
    },
    influence,
    infMask,
    physics() {
      const out = [];
      names.forEach((n, i) => {
        const nb = [names[i - 1], names[i + 1]].filter(Boolean).map((k) => 'skin_' + k);
        out.push({ name: 'skin_' + n, object: layers[n].group, role: 'soft', support: 'fixed', restsOn: i === names.length - 1 ? 'ground' : 'skin_' + names[i + 1], allowOverlapWith: nb, touching: nb });   // khối mẫu cố định; các lớp xếp chồng bằng chung hàm ranh (không có khe theo cấu tạo)
      });
      // tiểu thùy: trang trí rất nhiều tam giác, nằm gọn trong lớp mỡ theo cách đặt (chừa đáy 1,3 r, tránh mạch) → ghost để qa_physics nhẹ
      if (lobMesh) out.push({ name: 'skin_fat_lobules', object: lobMesh, role: 'ghost', contained_within: 'skin_fat' });
      return out;
    },
  };
  return block;
}
