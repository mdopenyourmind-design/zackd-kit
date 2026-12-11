// vessels.js — M9: cây mạch máu phân nhánh có seed.
// Thân (động mạch / tĩnh mạch) uốn lượn → nhánh cấp 1..n mọc lên (bán kính giảm theo cấp, dài giảm theo cấp), hướng đi là
// tích phân của nhiễu có seed + lực nổi (rise) + lực đẩy khỏi biên khối chứa (không chui ra ngoài). Ngọn cấp cuối của động mạch
// nối thành quai mao mạch mảnh dưới thượng bì. Mỗi loại mạch gộp MỘT geometry (ít draw call); uv.x = quãng đường từ gốc cây
// nên xung (vesselMaterial của M7, đọc uv.x) chạy liền mạch từ thân ra ngọn (tĩnh mạch: chạy ngược về thân).
import * as THREE from 'three';
import { createNoise, mulberry32 } from '../core/util.js';
import { tube, mergeIndexed, mesh, resample, capsuleDist2D, segDist3 } from './geo.js';

const V = (a) => new THREE.Vector3(...a);

/**
 * vesselNetwork(ctx, opts) → { group, meshes:{artery, vein, capillary}, materials, centerlines, physics, anchors, update(t) }
 * opts: xem README mục 4. Quan trọng: bounds (khối chứa), trunks, levels, face (bám mặt cắt), capillaries, pulse, block (để morph).
 */
export function vesselNetwork(ctx, opts = {}) {
  const o = {
    seed: 7, levels: 3, spacing: 0.34, ratio: 0.62, lengthRatio: 0.55, rise: 0.75, wiggle: 0.55, freq: 3.2,
    maxLen: [1.4, 0.55, 0.32, 0.18, 0.12], branchUpBias: 0.8, minRadius: 0.004, clearance: 0.012, branchProb: [1, 0.75, 0.55, 0.45], ...opts,
  };
  const R = mulberry32(o.seed), nz = createNoise(o.seed + 5);
  const B = o.bounds;
  const face = o.face || null;                       // { z, embed } — giữ mạch nằm sát mặt cắt (nổi nửa khối)
  const branches = [];                               // { kind, level, pts:Vector3[], r0, r1, uvStart, len, parent }

  const inside = (p, r) => {                         // kẹp vào khối chứa
    const m = r + (o.margin ?? 0.01);
    p.x = Math.min(B.x[1] - m, Math.max(B.x[0] + m, p.x));
    if (!face) p.z = Math.min(B.z[1] - m, Math.max(B.z[0] + m, p.z));
    const y0 = B.yMin(p.x, p.z) + m, y1 = B.yMax(p.x, p.z) - m;
    if (y1 > y0) p.y = Math.min(y1, Math.max(y0, p.y));
    return p;
  };
  const steer = (p, r) => {                          // lực đẩy mềm khỏi biên (trước khi phải kẹp)
    const m = r * 2 + 0.05, f = new THREE.Vector3();
    const y0 = B.yMin(p.x, p.z), y1 = B.yMax(p.x, p.z);
    if (p.y > y1 - m) f.y -= (p.y - (y1 - m)) / m;
    if (p.y < y0 + m) f.y += ((y0 + m) - p.y) / m;
    if (p.x < B.x[0] + m) f.x += 1; if (p.x > B.x[1] - m) f.x -= 1;
    if (!face) { if (p.z > B.z[1] - m) f.z -= 1; if (p.z < B.z[0] + m) f.z += 1; }
    return f;
  };
  const faceZ = (r, p) => (face.zAt && p ? face.zAt(p.x, p.y) : face.z) - r * (face.embed ?? 0.3);

  function grow(start, dir, length, r0, level, ph, stopTop) {
    const step = Math.min(0.03, Math.max(0.008, length / 26));
    const n = Math.max(3, Math.round(length / step));
    const pts = [start.clone()];
    const h = dir.clone().normalize(), p = start.clone();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i <= n; i++) {
      const u = i / n, r = r0 * (1 - 0.3 * u);
      const q = p.clone().multiplyScalar(o.freq); if (face) q.z = 0;     // bám mặt cắt: đường đi chỉ theo (x, y) → tất định với mọi relief
      const nv = new THREE.Vector3(nz.noise3(q.x + ph, q.y, q.z), nz.noise3(q.x, q.y + ph + 17, q.z), nz.noise3(q.x + 31, q.y, q.z + ph));
      h.addScaledVector(nv, o.wiggle * 0.32).addScaledVector(up, o.rise * 0.06 * (level > 0 ? 1 : 0)).addScaledVector(steer(p, r), 0.35);
      if (face) h.z *= 0.25;
      h.normalize();
      p.addScaledVector(h, step);
      if (face) p.z = faceZ(r, p);
      inside(p, r);
      pts.push(p.clone());
      if (stopTop && p.y > B.yMax(p.x, p.z) - r - (o.topGap ?? 0.02)) break;
    }
    return pts;
  }

  // ---- tránh bắt chéo: nhánh mới chạm nhánh đã có (trừ đoạn gắn vào cha) → bỏ cả nhánh (và con của nó)
  const segs = [];                                   // [ax, ay, az, bx, by, bz, r, nhánh chủ]
  const addSegs = (pts, r0, r1, own) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], r = r0 + (r1 - r0) * (i / pts.length); segs.push([a.x, a.y, a.z, b.x, b.y, b.z, r, own]); } };
  // → { cut: chỉ số điểm đầu tiên bị chạm (pts.length = thoáng), behind: [[x, y, lim]] nơi nhánh đi SAU một thân khác loại }
  //   Chạm → nhánh bị CẮT NGẮN trước chỗ chạm (dừng trước vật cản / nhánh khác, không bắt chéo); quá ngắn thì bỏ.
  const collides = (pts, r0, r1, start, par, kind, skip = 0.035) => {
    const behind = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i]; if (p.distanceTo(start) < skip + r0) continue;
      const r = r0 + (r1 - r0) * (i / pts.length);
      for (const ob of o.obstacles || []) if (capsuleDist2D(p.x, p.y, ob.a[0], ob.a[1], (ob.b || ob.a)[0], (ob.b || ob.a)[1]) < ob.r + r) return { cut: i, behind };   // dị vật, nang lông, ổ mủ
      for (const s of segs) {
        if (s[7] === par && Math.hypot((s[0] + s[3]) / 2 - start.x, (s[1] + s[4]) / 2 - start.y) < skip + 0.06) continue;   // đoạn cha ngay chỗ gắn
        const lim = r + s[6] + o.clearance;
        if (Math.min(s[0], s[3]) - lim > p.x || Math.max(s[0], s[3]) + lim < p.x || Math.min(s[1], s[4]) - lim > p.y || Math.max(s[1], s[4]) + lim < p.y) continue;
        const d = face ? capsuleDist2D(p.x, p.y, s[0], s[1], s[3], s[4]) : segDist3([p.x, p.y, p.z], [s[0], s[1], s[2]], [s[3], s[4], s[5]]);
        if (d < lim) {
          if (face && s[7].level <= 1 && s[7].kind !== kind && o.passBehind !== false) { behind.push([p.x, p.y, lim]); continue; }
          return { cut: i, behind };
        }
      }
    }
    return { cut: pts.length, behind };
  };
  const trim = (pts, cl) => (cl.cut >= pts.length ? pts : pts.slice(0, Math.max(0, cl.cut - 2)));

  const cum = (pts) => { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + pts[i].distanceTo(pts[i - 1])); return c; };

  function branchFrom(par, level) {
    if (level > o.levels) return;
    const c = cum(par.pts), L = c[c.length - 1];
    const sp = o.spacing * Math.pow(0.62, level - 1) * (par.level === 0 ? 1 : 1.1);
    let s = sp * (0.35 + 0.5 * R()), side = R() < 0.5 ? -1 : 1;
    while (s < L * 0.92) {
      let k = 0; while (k < c.length - 2 && c[k + 1] < s) k++;
      const p = par.pts[k].clone().lerp(par.pts[k + 1], (s - c[k]) / Math.max(1e-6, c[k + 1] - c[k]));
      const tng = par.pts[Math.min(par.pts.length - 1, k + 1)].clone().sub(par.pts[k]).normalize();
      const rp = par.r0 + (par.r1 - par.r0) * (s / L);
      const r0 = Math.max(o.minRadius, rp * o.ratio * (0.85 + 0.25 * R()));
      // hướng: chủ yếu đi lên (về thượng bì) + lệch ngang, xen kẽ hai bên
      let lat;
      if (face) lat = new THREE.Vector3(-tng.y, tng.x, 0).multiplyScalar(side);
      else { const a = R() * Math.PI * 2; lat = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); }
      const dir = tng.clone().multiplyScalar(0.55 * (R() < 0.5 ? 1 : -1)).add(lat.multiplyScalar(0.7)).add(new THREE.Vector3(0, o.branchUpBias, 0));
      const len = Math.min(o.maxLen[level] ?? 0.1, L * o.lengthRatio * (0.7 + 0.6 * R()));
      const keep = R() < (o.branchProb[level] ?? 0.5);
      const pts = keep ? grow(p, dir, len, r0, level, R() * 50, true) : [];
      const r1 = Math.max(o.minRadius * 0.8, r0 * 0.68);
      const cl = pts.length >= 3 ? collides(pts, r0, r1, p, par, par.kind) : null;
      const kept = cl ? trim(pts, cl) : [];
      if (kept.length >= Math.max(4, pts.length * 0.35)) {
        const br = { kind: par.kind, level, pts: kept, r0, r1, uvStart: par.uvStart + s, parent: par, behind: cl.behind.length ? cl.behind : null };
        branches.push(br); addSegs(kept, r0, r1, br);
        branchFrom(br, level + 1);
      }
      s += sp * (0.7 + 0.6 * R()); side = -side;
    }
  }

  // ---- thân
  for (const tr of o.trunks || []) {
    const a = V(tr.from), b = V(tr.to), r0 = tr.radius ?? 0.05;
    const n = Math.max(12, Math.round(a.distanceTo(b) / 0.03));
    const pts = [], ph = R() * 40, wv = tr.wander ?? 0.06;
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = a.clone().lerp(b, u);
      p.y += wv * (Math.sin(u * 9.5 + ph) * 0.6 + nz.noise2(u * 4 + ph, 1.3) * 0.7);
      if (face) p.z = faceZ(r0, p) + (tr.zWave ?? 0.0) * Math.sin(u * 13 + ph);
      else p.z += (tr.zWander ?? 0.08) * nz.noise2(u * 3, ph + 9);
      inside(p, r0);
      pts.push(p);
    }
    const br = { kind: tr.kind || 'artery', level: 0, pts, r0, r1: r0 * (1 - (tr.taper ?? 0.15)), uvStart: 0, parent: null, name: tr.name, tr };
    branches.push(br); addSegs(pts, br.r0, br.r1, br);
  }
  // nhánh mọc SAU khi mọi thân đã có (nhánh của thân này không cắt thân kia); xen kẽ các thân để chia đều chỗ
  for (const br of branches.filter((b) => b.level === 0)) if (br.tr.branches !== false) branchFrom(br, 1);

  // ---- mao mạch: cành mảnh tỏa như cây ở ngọn động mạch cấp cuối, CHỈ ở phần trên của khối chứa (trung bì trên)
  const capCfg = o.capillaries === false ? null : { radius: 0.0032, twigs: 3, length: [0.05, 0.11], fork: 0.6, depth: 0.32, ...(o.capillaries || {}) };
  if (capCfg) {
    const tips = branches.filter((b) => b.kind === 'artery' && b.level === o.levels);
    const up = new THREE.Vector3(0, 1, 0);
    const twig = (p0, dir, len, r0, uv, par, depth) => {
      const r1 = r0 * 0.6;
      const raw = grow(p0, dir, len, r0, o.levels + 1, R() * 50, true);
      const cl = raw.length >= 3 ? collides(raw, r0, r1, p0, par, 'capillary', 0.012) : null;
      const pts = cl && !cl.behind.length ? trim(raw, cl) : [];
      if (pts.length < Math.max(4, raw.length * 0.4)) return;
      const br = { kind: 'capillary', level: o.levels + 1, pts, r0, r1, uvStart: uv, parent: par };
      branches.push(br); addSegs(pts, r0, r1, br);
      if (depth < 1 && R() < capCfg.fork) {
        const k = Math.floor(pts.length * (0.4 + 0.3 * R())), q = pts[k], tg = pts[Math.min(pts.length - 1, k + 1)].clone().sub(pts[k]).normalize();
        const lat = face ? new THREE.Vector3(-tg.y, tg.x, 0) : new THREE.Vector3(R() - 0.5, 0, R() - 0.5).normalize();
        twig(q, tg.clone().add(lat.multiplyScalar(R() < 0.5 ? 0.9 : -0.9)).add(up.clone().multiplyScalar(0.4)), len * 0.6, r1, uv + cum(pts)[k], br, depth + 1);
      }
    };
    // cành mao mạch mọc dọc mọi nhánh động mạch (cấp ≥ 1) ở đoạn nằm trong trung bì trên, cách nhau capCfg.spacing, xen kẽ hai bên
    const arts = branches.filter((b) => b.kind === 'artery' && b.level >= 1);
    for (const t of arts) {
      const c = cum(t.pts); let next = (capCfg.spacing ?? 0.09) * (0.3 + 0.7 * R()), side = R() < 0.5 ? -1 : 1;
      for (let i = 1; i < t.pts.length; i++) {
        const p = t.pts[i];
        if (c[i] < next || p.y < B.yMax(p.x, p.z) - capCfg.depth) continue;
        next = c[i] + (capCfg.spacing ?? 0.09) * (0.7 + 0.6 * R());
        const tg = p.clone().sub(t.pts[i - 1]).normalize();
        const lat = face ? new THREE.Vector3(-tg.y, tg.x, 0).multiplyScalar(side) : new THREE.Vector3(Math.cos(R() * 6.3), 0, Math.sin(R() * 6.3));
        const dir = tg.clone().multiplyScalar(0.35).add(lat.multiplyScalar(0.8)).add(up.clone().multiplyScalar(0.7));
        twig(p, dir, capCfg.length[0] + (capCfg.length[1] - capCfg.length[0]) * R(), capCfg.radius, t.uvStart + c[i], t, 0);
        side = -side;
      }
    }
  }

  // ---- hình học (gộp theo loại)
  const block = o.block || null;
  const byKind = { artery: [], vein: [], capillary: [] };
  let maxUv = 0;
  for (const b of branches) {
    const len = cum(b.pts).pop();
    b.len = len; maxUv = Math.max(maxUv, b.uvStart + len);
    const segs = Math.max(8, Math.min(420, Math.round(len / Math.max(0.004, b.r0 * 0.3))));     // phân đoạn dọc dày → bóng liền mạch
    const radial = b.r0 > 0.03 ? 24 : b.r0 > 0.012 ? 16 : 8;
    let pts = b.pts, sg = segs;
    if (face) {     // bám mặt cắt: lấy mẫu dày rồi đặt lại z theo relief thật (ống không bị gồ mô vùi giữa hai điểm)
      const n = Math.max(4, Math.round(len / 0.004));
      // z = BAO TRÊN mượt của mặt cắt (gồ nhỏ của relief không làm ống lượn sóng → không vệt sáng tối từng khúc "ống tre")
      pts = resample(b.pts, n + 1).pts;
      const fz = pts.map((p) => face.zAt ? face.zAt(p.x, p.y) : face.z);
      const W = Math.max(2, Math.round(0.03 / 0.004)), env = fz.map((_, i) => { let m = -1e9; for (let j = Math.max(0, i - W); j <= Math.min(n, i + W); j++) m = Math.max(m, fz[j]); return m; });
      const sm = (arr, w) => arr.map((_, i) => { let s = 0, ws = 0; for (let j = Math.max(0, i - w); j <= Math.min(arr.length - 1, i + w); j++) { const k = Math.exp(-(((j - i) / (w * 0.5)) ** 2)); s += arr[j] * k; ws += k; } return s / ws; });
      const zs = sm(env, W * 2);
      // chỗ đi sau thân khác loại: lặn hẳn vào mô (tâm sau mặt cắt 2,4 r) rồi trồi lại — mượt theo khoảng cách
      const emb = pts.map((p) => { let w = 0; for (const [bx, by, lim] of b.behind || []) w = Math.max(w, 1 - Math.min(1, Math.max(0, (Math.hypot(p.x - bx, p.y - by) - lim * 0.6) / (lim * 1.6)))); return (face.embed ?? 0.3) + (2.4 - (face.embed ?? 0.3)) * w * w * (3 - 2 * w); });
      const embS = sm(emb, Math.round(W * 0.75));
      pts.forEach((p, i) => { p.z = zs[i] - (b.r0 + (b.r1 - b.r0) * (i / n)) * embS[i]; });
      sg = n;
    }
    const g = tube(pts, (u) => b.r0 + (b.r1 - b.r0) * u, { segments: sg, radial, uvStart: b.uvStart, uvScale: 1 });
    (byKind[b.kind] || byKind.artery).push(g);
  }
  const soft = o.soft;
  const P = o.pulse || {};
  const trunkR = (k) => (o.trunks || []).filter((t) => (t.kind || 'artery') === k).reduce((m, t) => Math.max(m, t.radius ?? 0.05), 0.02);
  const mats = {
    artery: o.materials?.artery || soft.vessel({ type: 'artery', pulse: P.artery ?? 1, radius: trunkR('artery') * 0.55, waves: P.waves ?? 1.6, speed: P.speed ?? 1.1, color: o.arteryColor || '#7A1219' }),
    vein: o.materials?.vein || soft.vessel({ type: 'vein', pulse: P.vein ?? 0.35, radius: trunkR('vein') * 0.55, waves: P.waves ?? 1.6, speed: -(P.speed ?? 1.1) * 0.6, color: o.veinColor || '#251D33' }),
    capillary: o.materials?.capillary || soft.vessel({ type: 'artery', pulse: P.capillary ?? 1, radius: (capCfg?.radius ?? 0.006) * 1.6, waves: P.waves ?? 1.6, speed: P.speed ?? 1.1, color: o.capillaryColor || '#4E1612' }),
  };
  const group = new THREE.Group(); group.name = o.name || 'vessels';
  const meshes = {}, physics = [];
  const within = o.containedWithin || null, overlap = o.overlapWith || [];
  const kinds = Object.keys(byKind).filter((k) => byKind[k].length);   // mao mạch nối vào ngọn động mạch, tĩnh mạch đi kèm: chồng lấn có chủ ý
  for (const k of Object.keys(byKind)) {
    if (!byKind[k].length) continue;
    let g = mergeIndexed(byKind[k]);
    if (block && o.deform !== false) g = block.deform(g);
    const m = mesh(g, mats[k], { name: `${group.name}_${k}`, parent: group });
    if (block) block.track(m);
    meshes[k] = m;
    // mao mạch: ống rất mảnh, nhiều đoạn → ghost (không kể chuyện va chạm); động mạch / tĩnh mạch vẫn được kiểm
    physics.push({ name: m.name, object: m, support: 'fixed', role: k === 'capillary' && o.checkCapillaries !== true ? 'ghost' : 'soft', ...(within ? { contained_within: within } : {}), allowOverlapWith: [...overlap, ...kinds.filter((x) => x !== k).map((x) => `${group.name}_${x}`), ...(o.overlapExtra || [])], intentional_embed: overlap.slice() });
  }

  const centerlines = branches.map((b) => ({ kind: b.kind, level: b.level, points: b.pts.map((p) => p.toArray()), r0: b.r0, r1: b.r1, length: b.len, uvStart: b.uvStart, name: b.name }));
  const anchors = {};
  const tr0 = branches.find((b) => b.level === 0 && b.kind === 'artery');
  if (tr0) anchors[`${group.name}_artery`] = tr0.pts[Math.floor(tr0.pts.length * 0.5)].toArray();
  const tv0 = branches.find((b) => b.level === 0 && b.kind === 'vein');
  if (tv0) anchors[`${group.name}_vein`] = tv0.pts[Math.floor(tv0.pts.length * 0.35)].toArray();
  const lv1 = branches.filter((b) => b.level === 1 && b.kind === 'artery');
  if (lv1.length) { const b = lv1[Math.floor(lv1.length / 2)]; anchors[`${group.name}_branch`] = b.pts[Math.floor(b.pts.length * 0.6)].toArray(); }
  const caps = branches.filter((b) => b.kind === 'capillary');
  if (caps.length) { const b = caps[Math.floor(caps.length / 2)]; anchors[`${group.name}_capillary`] = b.pts[Math.floor(b.pts.length / 2)].toArray(); }

  /** Điểm trên đường tâm nhánh i tại u ∈ [0,1] (cho hạt máu). */
  const pointAt = (i, u, out = new THREE.Vector3()) => {
    const b = branches[i], c = cum(b.pts), s = Math.min(1, Math.max(0, u)) * c[c.length - 1];
    let k = 0; while (k < c.length - 2 && c[k + 1] < s) k++;
    return out.copy(b.pts[k]).lerp(b.pts[k + 1], (s - c[k]) / Math.max(1e-9, c[k + 1] - c[k]));
  };
  return { group, meshes, materials: mats, centerlines, branches, pointAt, physics, anchors, maxUv,
    update(t) { for (const m of Object.values(mats)) { const u = m.userData?.softU; if (u?.uTime) u.uTime.value = t; } } };
}

/**
 * bloodCells(ctx, network, { count, kinds, speed, size, material }) → InstancedMesh hồng cầu (đĩa lõm) chạy theo đường tâm.
 * update(t) chỉ đặt lại ma trận instance: vị trí = hàm thuần của t (pha có seed). Dùng khi mạch được cắt mở / trong suốt.
 */
export function bloodCells(ctx, net, o = {}) {
  const R = mulberry32(o.seed ?? 77), count = o.count ?? 120, kinds = o.kinds || ['artery'], size = o.size ?? 0.012;
  const ids = net.centerlines.map((c, i) => [c, i]).filter(([c]) => kinds.includes(c.kind) && c.r0 > size * 1.4).map(([, i]) => i);
  const g = new THREE.TorusGeometry(size * 0.62, size * 0.38, 8, 20); g.scale(1, 1, 0.55);
  const disc = new THREE.CircleGeometry(size * 0.65, 20);
  const geo = mergeIndexed([g, disc]);
  const mat = o.material || o.soft?.blood?.({ fresh: 1 }) || new THREE.MeshStandardMaterial({ color: '#B0141C', roughness: 0.4 });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  im.name = o.name || 'blood_cells'; im.castShadow = false; im.receiveShadow = true;
  const cells = [];
  for (let i = 0; i < count && ids.length; i++) cells.push({ b: ids[Math.floor(R() * ids.length)], ph: R(), off: [R() - 0.5, R() - 0.5], rot: R() * 6.28 });
  const tmp = new THREE.Object3D(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const update = (t) => {
    cells.forEach((c, i) => {
      const cl = net.centerlines[c.b], sp = (o.speed ?? 0.35) / Math.max(0.05, cl.length);
      const u = (c.ph + t * sp) % 1;
      net.pointAt(c.b, u, p); net.pointAt(c.b, Math.min(1, u + 0.01), q);
      const rr = (cl.r0 + (cl.r1 - cl.r0) * u) * 0.55;
      tmp.position.set(p.x + c.off[0] * rr, p.y + c.off[1] * rr, p.z);
      tmp.lookAt(q.x + c.off[0] * rr, q.y + c.off[1] * rr, q.z);
      tmp.rotateY(Math.PI / 2 + c.rot);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh: im, update, physics: [{ name: im.name, object: im, role: 'liquid', contained_within: net.group.name, allowOverlapWith: [net.group.name] }] };
}
