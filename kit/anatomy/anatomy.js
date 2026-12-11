// anatomy.js — M9 "Giải phẫu": chỉ mục xuất chung + buildAnatomy(ctx, spec): dựng cả cảnh giải phẫu từ DỮ LIỆU.
//   import { buildAnatomy, skinBlock, hairFollicle, vesselNetwork, foreignBody, abscess, cutaway } from '../../anatomy/anatomy.js';
// Xem kit/anatomy/README.md. Cảnh dùng chung: kit/scenes/anatomy_block/scene.js (params.anatomy = spec).
import * as THREE from 'three';
import { createSoft } from '../materials/soft.js';
import { smoothstep, mulberry32 } from '../core/util.js';
import { skinBlock, LAYER_ORDER, MORPHS } from './skin_block.js';
import { planHairs, hairFollicle, hairMaterial } from './hair.js';
import { vesselNetwork, bloodCells } from './vessels.js';
import { planForeign, foreignBody, planAbscess, abscess } from './foreign.js';
import { cutaway, makeCapMaterial } from './cutaway.js';
import { tube, mesh } from './geo.js';
import { shadeUniforms, shadeMaterial, wetBelow } from './shade.js';

export { shadeUniforms, shadeMaterial, wetBelow };
export { skinBlock, LAYER_ORDER, MORPHS, planHairs, hairFollicle, hairMaterial, vesselNetwork, bloodCells, planForeign, foreignBody, planAbscess, abscess, cutaway, makeCapMaterial };
export * from './geo.js';
export const ANATOMY_VERSION = '0.2.0';

/** Tuyến mồ hôi: cuộn ống ở trung bì sâu + ống dẫn xoắn lên mặt da; nổi nửa khối trên mặt cắt. */
export function sweatGland(ctx, block, spec, soft) {
  const mat = spec.material || soft.tissue({ type: 'epidermis', color: '#E9894C', wet: 1, bump: 0.3, scale: 2.5 });
  const x = spec.x, R = mulberry32(spec.seed ?? 19);
  const yb = block.yBot('dermis', x, block.Z1) + (spec.lift ?? 0.07), yt = block.top(x, block.Z1);
  const r = spec.radius ?? 0.0085, coil = spec.coil ?? 0.045;
  const pts = [];
  // cuộn: các vòng chồng nhau trong mặt cắt (dẹt theo z)
  const turns = 5;
  for (let i = 0; i <= turns * 24; i++) {
    const a = (i / 24) * Math.PI * 2, k = i / (turns * 24);
    const rr = coil * (0.55 + 0.45 * Math.sin(k * 9 + R() * 0.2));
    pts.push([x + Math.cos(a) * rr + (k - 0.5) * coil * 0.6, yb + Math.sin(a) * rr * 0.8 + (k - 0.5) * coil * 0.5, 0]);
  }
  // ống dẫn: lượn sóng lên tới mặt da
  const y0 = pts[pts.length - 1][1], x0 = pts[pts.length - 1][0];
  const n = 40;
  for (let i = 1; i <= n; i++) {
    const k = i / n, y = y0 + (yt - y0) * k;
    const wig = k > 0.8 ? 0.012 * Math.sin(k * 60) : 0.015 * Math.sin(k * 11 + 1);
    pts.push([x0 + wig, y, 0]);
  }
  for (const p of pts) p[2] = block.faceZ(p[0], Math.min(p[1], yt - 0.01)) - r * 0.4;
  const g = block.deform(tube(pts, r, { segments: 420, radial: 10 }));
  const m = mesh(g, mat, { name: spec.name || 'sweat_gland' });
  block.track(m);
  return { mesh: m, anchors: { [m.name]: [x, yb, block.Z1] },
    physics: [{ name: m.name, object: m, role: 'soft', contained_within: 'skin_dermis', intentional_embed: ['skin_dermis', 'skin_epidermis', 'skin_corneum'], allowOverlapWith: ['skin_dermis', 'skin_epidermis', 'skin_corneum'] }] };
}

const tw = (t, a, b) => smoothstep(a, b, t);

/**
 * buildAnatomy(ctx, spec) → { group, block, hairs, vessels, foreign, abscess, cut, update(t), anchors(), physics(), focus(t) }
 * Dựng MỘT lần (setup). update(t) chỉ đặt morph / uniform / biến đổi.
 */
export async function buildAnatomy(ctx, spec = {}) {
  const soft = ctx.state.soft || (ctx.state.soft = await createSoft(ctx));
  const S = spec, B = S.block || {};
  const group = new THREE.Group(); group.name = 'anatomy';
  ctx.scene.add(group);

  // ---- 1. bố cục tĩnh (không relief) để đặt lông / dị vật trước khi dựng khối
  const probe = skinBlock(ctx, soft, { ...B, lobules: false, res: 0.12, relief: 0, morphs: null, materials: dummyMats(soft) });
  const dims = { X0: probe.X0, X1: probe.X1, Z0: probe.Z0, Z1: probe.Z1, top: probe.top };
  disposeBlock(probe);
  const hp = S.hairs ? planHairs(S.hairs, dims) : { items: [], dimples: [], holes: [] };
  const fp = S.foreign ? planForeign(S.foreign, dims) : null;
  const ap = S.abscess ? planAbscess(S.abscess, dims, fp) : null;

  // ---- 2. trường biến dạng + viêm
  const morphs = {};
  if (fp) morphs.dent = fp.dent;
  if (S.swell) {
    const sw = S.swell, at = sw.at === 'entry' && fp ? [fp.entry[0], dims.Z1 - 0.05] : (sw.at || [0, dims.Z1 - 0.05]);
    morphs.swell = { at, radius: sw.radius ?? 0.45, height: sw.height ?? 0.07, fall: sw.fall ?? 0.6,
      face: sw.face === false ? null : { y: sw.face?.y ?? (ap ? ap.at[1] : dims.top(at[0], dims.Z1) - 0.25), r: sw.face?.r ?? 0.4, amount: sw.face?.amount ?? 0.025 } };
  }
  if (ap) morphs.push = ap.push;
  let inflame = null;
  if (S.inflame) {
    const f = S.inflame;
    const at = Array.isArray(f.at) ? f.at : f.at === 'abscess' && ap ? ap.center : fp ? [fp.tip[0] * 0.5 + fp.entry[0] * 0.5, fp.tip[1] * 0.5 + fp.entry[1] * 0.5, dims.Z1] : [0, dims.top(0, dims.Z1) - 0.2, dims.Z1];
    inflame = { at, radius: f.radius ?? 0.32, color: f.color, skinColor: f.skinColor, yScale: f.yScale };
  }

  // ---- 3. khối da
  const lobCfg = B.lobules === false ? false : { ...(B.lobules || {}), defer: true };
  const block = skinBlock(ctx, soft, { ...B, lobules: lobCfg, dimples: hp.dimples, holes: [...hp.holes, ...(B.holes || [])], morphs, inflame });
  group.add(block.group);
  // tô chiều sâu cho mặt cắt (gradient, viền ranh ướt, loang màu, tâm viêm) — tâm mặc định: ổ mủ, rồi dị vật
  const shadeFocus = S.shade?.focus || (ap ? ap.center : fp ? fp.tip.map((v, i) => (v + fp.entry[i]) / 2) : null);
  const SU = S.shade === false ? null : shadeUniforms(block, { ...(S.shade || {}), focus: shadeFocus });
  if (SU) for (const m of Object.values(block.materials)) shadeMaterial(m, SU);
  const physics = [];
  const anchors = {};
  const cx = (block.X0 + block.X1) / 2;
  anchors.block_face = [cx, block.y('dermis', cx, block.Z1) - 0.2, block.Z1];
  anchors.skin_top = [cx, block.top(cx, block.Z1), block.Z1];

  // ---- 4. lông
  let hairs = null;
  if (hp.items.length) { hairs = hairFollicle(ctx, block, hp, { soft }); group.add(hairs.group); physics.push(...hairs.physics); Object.assign(anchors, hairs.anchors); }

  // ---- 5. tuyến mồ hôi
  const sweatDecl = [];
  for (const sg of S.sweat || []) { const g = sweatGland(ctx, block, sg, soft); group.add(g.mesh); physics.push(...g.physics); sweatDecl.push(...g.physics); Object.assign(anchors, g.anchors); }

  // ---- 6. mạch máu
  let vessels = null;
  if (S.vessels) {
    const v = S.vessels, ly = v.layers || ['dermis', 'fat'];
    const bounds = block.bounds(ly[0], ly[ly.length - 1], v.margin ?? 0.01);
    if (v.zRange) bounds.z = v.zRange.map((z) => (typeof z === 'number' ? z : block.Z1 + Number(String(z).replace('front', '') || 0)));
    const face = v.face ? { z: block.Z1, embed: v.face.embed ?? 0.45, zAt: block.faceZ } : null;
    const trunks = (v.trunks || []).map((t) => {
      const xr = t.x || [block.X0 + 0.02, block.X1 - 0.02];
      const yAt = (x) => { const L = t.layer || ly[ly.length - 1]; const y0 = block.yBot(L, x, block.Z1), y1 = block.y(L, x, block.Z1); return y0 + (y1 - y0) * (t.at ?? 0.3); };
      const z = t.z ?? (face ? block.Z1 : block.Z1 - 0.18);
      return { ...t, from: t.from || [xr[0], yAt(xr[0]), z], to: t.to || [xr[1], yAt(xr[1]), z] };
    });
    // vật cản cho cây mạch (theo xy): đường đi của dị vật, nang lông trên mặt cắt, ổ mủ — mạch mọc tránh, không xuyên
    const obstacles = [...(v.obstacles || [])];
    if (fp) obstacles.push({ a: [fp.entry[0], fp.entry[1]], b: [fp.tip[0], fp.tip[1]], r: fp.width * 0.6 + 0.02 });
    if (ap) obstacles.push({ a: [ap.center[0], ap.center[1]], r: ap.radius * 1.75 });
    for (const it of hp.items) if (it.kind === 'face') obstacles.push({ a: [it.base[0], it.base[1]], b: [it.exit[0], it.exit[1]], r: it.bulb * 1.5 });
    vessels = vesselNetwork(ctx, { ...v, obstacles, bounds, face, trunks, block: v.deform === false ? null : block, soft,
      containedWithin: v.containedWithin || (ly.length === 1 ? 'skin_' + ly[0] : null), overlapWith: ly.map((l) => 'skin_' + l), overlapExtra: sweatDecl.map((d) => d.name) });
    group.add(vessels.group); physics.push(...vessels.physics); Object.assign(anchors, vessels.anchors);
    for (const d of sweatDecl) d.allowOverlapWith = [...(d.allowOverlapWith || []), ...vessels.physics.map((p) => p.name)];   // ống tuyến mồ hôi đi xuyên đám rối mạch
  }

  // ---- tiểu thùy mỡ (sau mạch: mạch bám mặt cắt chạy giữa các thùy, không bị vùi)
  const keep = [];
  // vùng cấm cho tiểu thùy (chỉ nằm sát mặt cắt): đoạn mạch bám mặt cắt, hoặc đoạn mạch 3D đi gần mặt cắt
  if (vessels) for (const c of vessels.centerlines) for (let i = 1; i < c.points.length; i++) {
    const a = c.points[i - 1], b = c.points[i];
    if (S.vessels.face || Math.max(a[2], b[2]) + c.r0 > block.Z1 - 0.16) keep.push({ a, b, r: c.r0 * 1.6 + 0.006 });
  }
  block.addLobules(keep);
  physics.unshift(...block.physics());

  // ---- 7. dị vật + ổ mủ
  let foreign = null, abs = null;
  if (fp) { foreign = await foreignBody(ctx, block, fp, { seed: S.foreign.seed }); if (SU) wetBelow(foreign.material, SU); group.add(foreign.group); physics.push(...foreign.physics); Object.assign(anchors, foreign.anchors); }
  if (ap) { abs = abscess(ctx, block, ap, { soft, overlap: [...(foreign ? [foreign.mesh.name] : []), ...(hairs ? hairs.physics.map((d) => d.name) : [])] }); group.add(abs.group); physics.push(...abs.physics); Object.assign(anchors, abs.anchors); }

  // ---- 8. mặt cắt động (tùy chọn)
  let cut = null;
  if (S.cut) {
    const c = S.cut;
    const parts = block.names.map((n) => ({ name: 'skin_' + n, object: block.layers[n].group.children.filter((m) => m.name !== 'skin_fat_lobules') }));
    const clip = [];
    if (block.layers.fat?.group) clip.push(...block.layers.fat.group.children.filter((m) => m.name === 'skin_fat_lobules'));
    if (c.clipHairs !== false && hairs) clip.push(hairs.group);
    if (c.clipVessels && vessels) clip.push(vessels.group);
    const pl = c.plane || {};
    const plane = { normal: pl.normal || [0, 0, -1], from: pl.from || [0, 0, block.Z1 + 0.08], to: pl.to || [0, 0, block.Z1 - 0.3], t0: pl.t0 ?? 0, t1: pl.t1 ?? 3, ease: pl.ease };
    cut = cutaway(ctx, { parts, clip, plane, center: [cx, block.H * 0.5, block.Z1], size: Math.max(block.X1 - block.X0, block.H) * 1.6 });
    physics.push(...cut.physics);
    if (SU) for (const c of cut.caps) shadeMaterial(c.material, SU);
  }

  // ---- thời gian
  const inf = S.inflame || null, sw = S.swell || null;
  const update = (t) => {
    soft.setTime(t);
    if (foreign) foreign.update(t);
    if (abs) abs.update(t);
    if (sw) block.setMorph('swell', (sw.max ?? 1) * tw(t, sw.t0 ?? 1.2, sw.t1 ?? 4.5));
    if (inf) { const k = tw(t, inf.t0 ?? 1.0, inf.t1 ?? 4.5), a = inf.amount || [0, 7]; block.setInflame(a[0] + (a[1] - a[0]) * k); if (SU) SU.uAnatF.value.y = (S.shade?.redden ?? 0.55) * (0.25 + 0.75 * k); }
    if (vessels) vessels.update(t);
    if (cut) cut.update(t);
  };
  update(0);
  const focus = new THREE.Vector3();
  return {
    group, block, hairs, vessels, foreign, abscess: abs, cut, soft, update,
    anchors: () => anchors,
    physics: () => physics,
    focusAt(t, name = S.focus) {
      const a = Array.isArray(name) ? name : anchors[name] || anchors.block_face;
      return focus.fromArray(a);
    },
  };
}

function dummyMats(soft) {
  const m = new THREE.MeshBasicMaterial();
  return { skin: m, corneum: m, epidermis: m, dermis: m, fat: m, muscle: m };
}
function disposeBlock(b) { b.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
