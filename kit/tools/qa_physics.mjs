#!/usr/bin/env node
// qa_physics.mjs (M14) — kiểm lỗi vật lý và xuyên vật thể của các cảnh khai config.physics. Không chụp ảnh khung.
//   Tầng 0 tĩnh   : khai báo hợp lệ, vật có thật, NaN / định thức ≤ 0, kích thước thật (khi có metersPerUnit)
//   Tầng 1a CPU   : MỌI khung (physicsOf, không vẽ): nhảy vị trí, rơi đều / sai g trong cửa sổ freeFall, nảy tăng năng lượng,
//                   vật đứng yên lơ lửng (đo khe hở xuống mặt đỡ). Đạo hàm: Savitzky–Golay 5 điểm bậc 2 (không khuếch đại nhiễu).
//   Tầng 1b BVH   : hộp bao chính xác mọi khung → khung nghi vấn (thưa mỗi 4 khung, tinh ở biên) → three-mesh-bvh đo độ sâu xuyên,
//                   vector đẩy ra, khoảng lòi ra (contained_within), độ sâu cắm (intentional_embed). Tôn trọng clippingPlanes.
//   Tầng 2 GPU    : render target 270×480 không hậu kỳ: camera chui vào vật (mặt sau lộ ra), vật đổ bóng mà không thấy bóng.
//                   Vật mustStayInFrame bị cắt mép: chiếu đỉnh vỏ lồi trên CPU mọi khung (chính xác hơn đọc ảnh).
//   node kit/tools/qa_physics.mjs <dự án> [--only id] [--port 8850] [--json] [--strict] [--verbose]
// Ghi projects/<dự án>/out/qa_physics.json (gọn) + _work/reports/qa_physics.json (cho build). Trượt → mã 9.
import fs from 'fs';
import path from 'path';
import { FPS, num, parseArgs, portOpt, rel, resolveProject, runMain, say, warn, writeReport } from './lib/common.mjs';
import { openKit } from './lib/session.mjs';

export const EXIT_FAIL = 9;
// Ngưỡng mặc định (gốc: bảng G.2 của _research/physics_qa; *Mm chỉ dùng khi cảnh khai metersPerUnit, *Rel theo bề dày nhỏ hơn D_min)
export const DEFAULTS = {
  rigidWarnMm: 0.15, rigidFailMm: 0.40, rigidWarnRel: 0.005, rigidFailRel: 0.02,
  softWarnMm: 0.50, softFailMm: 1.20, softWarnRel: 0.01, softFailRel: 0.04,
  heldWarnMm: 1.5, heldFailMm: 2.5, heldWarnRel: 0.05, heldFailRel: 0.10,   // cặp heldBy (tay cầm đạo cụ); 2,5 mm = mức allow_overlap của _modeltest
  containWarnMm: 0.05, containFailMm: 0.20, containWarnRel: 0.002, containFailRel: 0.01,
  gapWarnMm: 0.5, gapFailMm: 1.5, gapWarnPx: 1.2, gapFailPx: 3.0,
  gWarn: 0.15, gFail: 0.25, linFrac: 0.15, eFail: 1.02,
  teleportRel: 0.1, teleportDeg: 30, spike: 5,
  restVelMs: 0.01, restVelRel: 0.02, restAccG: 0.05, restFrames: 9,
  clipPx: 2, camWarnPx: 4, camFailFrac: 0.00025, shadowMinPx: 8, shadowCoverPx: 20, shadowSamples: 4,
  coarse: 4, budget1bMs: 90000,   // ngân sách đo BVH mỗi cảnh; quá thì phần còn lại báo BUDGET_UNMEASURED (cảnh báo)
};
const ROLES = ['solid', 'soft', 'liquid', 'ghost'], REL_TYPES = ['contained_within', 'intentional_embed', 'allow_overlap', 'resting_on'];
const SIDE = ['', 'trái', 'phải', 'trên', 'dưới', 'sau máy'];

// ---------------------------------------------------------------- toán nhỏ
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const sc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const r3 = (x) => (x == null || !Number.isFinite(x) ? x : Math.round(x * 1000) / 1000);
const r1 = (x) => Math.round(x * 10) / 10;
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length & 1 ? s[m] : (s[m - 1] + s[m]) / 2; };
function qAngle(a, b) { const d = Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; }
const fmtL = (u, x) => (u.mm ? `${num(x, 3)} đv (${num(x / u.mm, 1)} mm)` : `${num(x, 3)} đơn vị cảnh`);
const inWin = (w, t) => !w || (t >= w[0] - 1e-9 && t <= w[1] + 1e-9);

// ---------------------------------------------------------------- tầng 0: khai báo
function units(decl) {
  const mpu = Number(decl.metersPerUnit) > 0 ? Number(decl.metersPerUnit) : null;
  let gv, assumed = false;
  if (Array.isArray(decl.gravity) && decl.gravity.length === 3 && decl.gravity.every(Number.isFinite) && Math.hypot(...decl.gravity) > 0) gv = decl.gravity;
  else if (Number.isFinite(decl.gravity) && decl.gravity !== 0) gv = [0, -Math.abs(decl.gravity), 0];
  else if (mpu) gv = [0, -9.80665 / mpu, 0];
  else { gv = [0, -9.80665, 0]; assumed = true; }
  const g = Math.hypot(...gv), down = sc(gv, 1 / g);
  return { mpu, g, down, up: sc(down, -1), mm: mpu ? 0.001 / mpu : null, assumed };
}
function validate(sc0, add) {
  const d = sc0.decl, names = new Set(), dur = sc0.dur, offs = sc0.offset;
  const bad = (msg, hint) => add({ code: 'DECL_INVALID', sev: 'fail', msg, hint });
  if (d.metersPerUnit != null && !(Number(d.metersPerUnit) > 0)) bad(`metersPerUnit = ${JSON.stringify(d.metersPerUnit)} không hợp lệ`, 'metersPerUnit là số dương: số mét của 1 đơn vị cảnh (vd 0.01 = 1 cm).');
  if (d.gravity != null && !(Number.isFinite(d.gravity) || (Array.isArray(d.gravity) && d.gravity.length === 3 && d.gravity.every(Number.isFinite)))) bad(`gravity = ${JSON.stringify(d.gravity)} không hợp lệ`, 'gravity là số (độ lớn, hướng −Y) hoặc [gx, gy, gz] theo đơn vị cảnh/s².');
  if (!Array.isArray(d.objects) || !d.objects.length) { bad('config.physics không có danh sách vật (objects)', 'Khai config.physics = { metersPerUnit, objects: [{ name, role }], relations: [] }.'); return; }
  for (const o of d.objects) {
    if (!o || typeof o.name !== 'string' || !o.name) { bad(`một mục physics thiếu name: ${JSON.stringify(o)}`, 'Mỗi vật cần name (trùng tên Object3D hoặc khai object / objectName).'); continue; }
    if (names.has(o.name)) bad(`tên "${o.name}" khai hai lần`, 'Mỗi tên vật chỉ khai một lần.');
    names.add(o.name);
  }
  for (const o of d.objects) {
    if (!o?.name) continue;
    if (o.role && !ROLES.includes(o.role)) bad(`${o.name}: role "${o.role}" lạ`, `role ∈ ${ROLES.join(' | ')}.`);
    if (o.support != null && !['ground', 'fixed', 'none'].includes(o.support) && !names.has(o.support)) bad(`${o.name}: support "${o.support}" không phải vật đã khai`, "support: 'ground' | 'fixed' | 'none' | tên vật đã khai.");
    if (o.freeFall != null) {
      const ok = Array.isArray(o.freeFall) && o.freeFall.every((w) => Array.isArray(w) && w.length === 2 && w[0] < w[1] && w[0] >= offs - 1e-6 && w[1] <= offs + dur + 1e-6);
      if (!ok) bad(`${o.name}: freeFall ${JSON.stringify(o.freeFall)} không hợp lệ`, `freeFall: [[t0, t1], …] theo giây của cảnh, trong [${offs}, ${offs + dur}].`);
    }
    if (o.mustStayInFrame != null && ![true, false, 'safe'].includes(o.mustStayInFrame)) bad(`${o.name}: mustStayInFrame phải là true | 'safe'`, "mustStayInFrame: true (mép khung) hoặc 'safe' (y 288–1440).");
    if (o.realSize != null && !(Array.isArray(o.realSize) && o.realSize.length === 2 && o.realSize[0] <= o.realSize[1])) bad(`${o.name}: realSize phải là [min, max] mét`, 'realSize: [min, max] (mét) cho cạnh lớn nhất của vật.');
    if (o.heldBy != null && (typeof o.heldBy !== 'string' || !names.has(o.heldBy) || o.heldBy === o.name)) bad(`${o.name}: heldBy "${o.heldBy}" không phải vật khác đã khai`, 'heldBy: tên vật đang cầm nó (vd. tên lưới tay), phải có trong objects.');
    for (const x of o.allowOverlapWith || []) if (!names.has(x)) add({ code: 'DECL_INVALID', sev: 'warn', obj: o.name, msg: `${o.name}: allowOverlapWith "${x}" không phải vật đã khai`, hint: 'Sửa tên hoặc khai thêm vật đó.' });
  }
  for (const r of d.relations || []) {
    const s = JSON.stringify(r);
    if (!r || !names.has(r.a) || !names.has(r.b)) { bad(`quan hệ ${s}: a / b không phải vật đã khai`, 'relations: [{ a, b, type, timeWindow? }] với a, b là name đã khai.'); continue; }
    if (!REL_TYPES.includes(r.type)) bad(`quan hệ ${s}: type lạ`, `type ∈ ${REL_TYPES.join(' | ')}.`);
    if (r.timeWindow != null && !(Array.isArray(r.timeWindow) && r.timeWindow.length === 2 && r.timeWindow[0] <= r.timeWindow[1])) bad(`quan hệ ${s}: timeWindow phải là [t0, t1]`, 'timeWindow theo giây của cảnh.');
    if ((r.minDepthMm != null || r.maxDepthMm != null || r.maxProtrusionMm != null) && !(Number(d.metersPerUnit) > 0)) bad(`quan hệ ${s}: dùng …Mm mà cảnh chưa khai metersPerUnit`, 'Khai metersPerUnit hoặc dùng minDepth / maxDepth theo đơn vị cảnh.');
    if (r.type === 'intentional_embed' && r.minDepth == null && r.maxDepth == null && r.minDepthMm == null && r.maxDepthMm == null) bad(`quan hệ ${s}: intentional_embed cần minDepth và/hoặc maxDepth`, 'Vd { type: "intentional_embed", minDepth: 0.6, maxDepth: 1.0 } (đơn vị cảnh).');
  }
}

// ---------------------------------------------------------------- tầng 1a: động học
function kin(sc0, rows, u, L) {
  const n = rows.length, vis = new Array(n), P = new Array(n), Q = new Array(n), h = new Array(n), lo = new Array(n);
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    vis[i] = !!(r && r[0] && !r[17] && Math.abs(r[16]) > 1e-12);
    if (vis[i]) { P[i] = [r[1], r[2], r[3]]; Q[i] = [r[4], r[5], r[6], r[7]]; h[i] = dot(P[i], u.up); lo[i] = r[14]; }
  }
  const dt = 1 / FPS, V = new Array(n).fill(null), A = new Array(n).fill(null);
  for (let i = 2; i < n - 2; i++) {
    if (!(vis[i - 2] && vis[i - 1] && vis[i] && vis[i + 1] && vis[i + 2])) continue;
    const p = (k) => P[i + k];
    V[i] = [0, 1, 2].map((c) => (-2 * p(-2)[c] - p(-1)[c] + p(1)[c] + 2 * p(2)[c]) / (10 * dt));
    A[i] = [0, 1, 2].map((c) => (2 * p(-2)[c] - p(-1)[c] - 2 * p(0)[c] - p(1)[c] + 2 * p(2)[c]) / (7 * dt * dt));
  }
  let S = 0;
  for (let i = 0; i < n; i++) if (vis[i]) { const r = rows[i]; S = Math.hypot(r[11] - r[8], r[12] - r[9], r[13] - r[10]); break; }
  const vEps = u.mpu ? L.restVelMs / u.mpu : L.restVelRel * Math.max(S, 1e-6), aEps = L.restAccG * u.g;
  const rest = new Array(n).fill(false);
  for (let i = 0; i < n; i++) rest[i] = !!(V[i] && len(V[i]) < vEps && len(A[i]) < aEps);
  let path = 0;
  for (let i = 1; i < n; i++) if (vis[i] && vis[i - 1]) path += len(sub(P[i], P[i - 1]));
  return { n, vis, P, Q, h, lo, V, A, S, vEps, aEps, rest, path };
}

function restRuns(k, L) {
  const runs = [];
  for (let i = 0; i < k.n; ) {
    if (!k.rest[i]) { i++; continue; }
    let j = i; while (j + 1 < k.n && k.rest[j + 1]) j++;
    if (j - i + 1 >= L.restFrames) {
      let a = i, b = j; const step = k.vEps / FPS * 0.5;
      while (a > 0 && k.vis[a - 1] && len(sub(k.P[a], k.P[a - 1])) < step) a--;
      while (b < k.n - 1 && k.vis[b + 1] && len(sub(k.P[b + 1], k.P[b])) < step) b++;
      runs.push([a, b]);
    }
    i = j + 1;
  }
  return runs;
}

// ---------------------------------------------------------------- gom khung lỗi thành khoảng
// marks: Map(frame → { code, sev, val, ...extra }) ; coarse: khung không đo nằm giữa hai khung cùng mã, cách ≤ coarse → cùng mã
function groupMarks(marks, coarse, better = (a, b) => a.val > b.val) {
  const fr = [...marks.keys()].sort((a, b) => a - b), out = [];
  let cur = null;
  for (const f of fr) {
    const m = marks.get(f);
    if (!m || !m.code) { cur = null; continue; }
    if (cur && cur.code === m.code && f - cur.f1 <= coarse) {
      cur.f1 = f; if (m.sev === 'fail') cur.sev = 'fail'; if (better(m, cur.peak)) { cur.peak = m; cur.pf = f; }
    } else { cur = { code: m.code, sev: m.sev, f0: f, f1: f, peak: m, pf: f }; out.push(cur); }
  }
  return out;
}
function sampleFrames(list, coarse) {   // list: khung liên tiếp → lấy thưa + đầu + cuối (đoạn ngắn: lấy hết)
  const out = [];
  for (let s = 0; s < list.length; ) {
    let e = s; while (e + 1 < list.length && list[e + 1] === list[e] + 1) e++;
    const run = list.slice(s, e + 1);
    if (run.length <= 2 * coarse) out.push(...run);
    else { for (let i = 0; i < run.length; i += coarse) out.push(run[i]); if (out[out.length - 1] !== run[run.length - 1]) out.push(run[run.length - 1]); }
    s = e + 1;
  }
  return out;
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['only', 'port'], bool: ['json', 'strict', 'verbose'], tool: 'qa_physics.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt);
  const qa = p.json.qa?.physics || {};
  const strict = !!(opt.strict || qa.strict);
  const T = { open: 0, tier0: 0, tier1a: 0, tier1b: 0, tier2: 0 }, T0 = Date.now();
  const issues = [], scenesOut = [];
  let t = Date.now();
  const kit = await openKit({ project: p, port, scale: 1, verbose: !!opt.verbose });
  T.open = Date.now() - t;
  let nFrames = 0, nBvh = 0, nGpu = 0;
  const checks = [];
  try {
    t = Date.now();
    const okImp = await kit.ev(`import('/kit/tools/lib/qa_physics_page.js').then((m) => { window.__m14 = m; return true; })`, { timeout: 120000 });
    if (!okImp) throw new Error('không nạp được qa_physics_page.js');
    const desc = await kit.ev('__m14.describe()', { timeout: 300000 });
    T.tier0 += Date.now() - t;
    const vlog = (m) => { if (opt.verbose) say('[' + ((Date.now() - T0) / 1000).toFixed(1) + ' s] ' + m); };
    vlog('describe xong: ' + desc.length + ' cảnh');
    for (let k = 0; k < desc.length; k++) {
      const sc0 = desc[k], tG = (i) => r3(sc0.start + i / FPS), d = sc0.decl;
      const add = (o) => issues.push({ scene: sc0.id, ...o });
      scenesOut.push({ id: sc0.id, frames: sc0.n, declared: !!(d && Array.isArray(d.objects) && d.objects.length), objects: sc0.objects.length });
      if (!d || d.objects == null) {
        add({ code: 'NO_DECLARATION', sev: strict ? 'fail' : 'warn', msg: `cảnh ${sc0.id} chưa khai config.physics`, hint: 'Khai config.physics = { metersPerUnit, objects: [{ name, role }], relations } trong scene.js để kiểm vật lý (kit/tools/README.md mục qa_physics).' });
        continue;
      }
      // ---------- tầng 0
      t = Date.now();
      const before = issues.length;
      // dạng cũ (0.1.1, vd. kit/anatomy): khóa theo từng vật contained_within: tên | [tên], intentional_embed: [tên] (không độ sâu)
      // → contained_within thành quan hệ; intentional_embed không độ sâu = cho phép chồng lấn (không đo được độ sâu cắm)
      if (Array.isArray(d.objects)) {
        const declared = new Set(d.objects.filter((o) => o?.name).map((o) => o.name));
        d.relations = [...(d.relations || [])];
        for (const o of d.objects) {
          if (!o?.name) continue;
          for (const b of [].concat(o.contained_within ?? [])) if (declared.has(b) && !d.relations.some((r) => r.type === 'contained_within' && r.a === o.name && r.b === b)) d.relations.push({ a: o.name, b, type: 'contained_within', legacy: true });
          const emb = [].concat(o.intentional_embed ?? []).filter((b) => typeof b === 'string');
          if (emb.length) o.allowOverlapWith = [...new Set([...(o.allowOverlapWith || []), ...emb.filter((b) => declared.has(b))])];
        }
      }
      validate(sc0, add);
      const L = { ...DEFAULTS, ...(qa.thresholds || {}), ...(d.thresholds || {}) };
      const u = units(d);
      const declBy = new Map((d.objects || []).filter((o) => o?.name).map((o) => [o.name, o]));
      const info = new Map(sc0.objects.map((o) => [o.name, o]));
      for (const o of sc0.objects) {
        if (!o.found) add({ code: 'DECL_NOT_FOUND', sev: 'fail', obj: o.name, msg: `không tìm thấy vật "${o.name}" trong cảnh`, hint: `Đặt mesh.name = '${o.name}' hoặc khai object / objectName đúng (scene.getObjectByName hoặc ctx.state).` });
        if (o.instanced) add({ code: 'DECL_UNSUPPORTED', sev: 'warn', obj: o.name, msg: `${o.name} có ${o.instanced} InstancedMesh — chưa kiểm xuyên`, hint: 'Khai từng bản sao quan trọng thành Mesh riêng nếu cần kiểm.' });
        if (u.mpu && o.obb) {
          const big = 2 * Math.max(...o.obb.halfSize) * u.mpu, rs = declBy.get(o.name)?.realSize;
          if (rs && (big < rs[0] || big > rs[1])) add({ code: 'SCALE_IMPLAUSIBLE', sev: 'fail', obj: o.name, value: { sizeM: r3(big), realSize: rs }, msg: `${o.name} cạnh lớn nhất ${num(big, 3)} m ngoài realSize [${rs.join(', ')}] m`, hint: `Chỉnh scale của ${o.name} (hoặc metersPerUnit) cho khớp kích thước thật.` });
          else if (!rs && (big < 1e-5 || big > 1e4)) add({ code: 'SCALE_IMPLAUSIBLE', sev: 'warn', obj: o.name, value: { sizeM: r3(big) }, msg: `${o.name} cạnh lớn nhất ${big.toExponential(2)} m — vô lý`, hint: 'Kiểm metersPerUnit và scale của vật.' });
        }
      }
      T.tier0 += Date.now() - t;
      if (issues.slice(before).some((x) => x.sev === 'fail' && x.code === 'DECL_INVALID')) continue;   // khai báo hỏng: không đo tiếp
      // ---------- tầng 1a
      t = Date.now();
      vlog(sc0.id + ': tầng 1a lấy mẫu ' + sc0.n + ' khung');
      const S = await kit.ev(`__m14.sample(${k})`, { timeout: 600000 });
      vlog(sc0.id + ': lấy mẫu xong');
      nFrames += sc0.n;
      const names = sc0.objects.filter((o) => o.found).map((o) => o.name);
      const K = new Map(), noMesh = [];
      for (const nm of names) {
        const rows = S.obj[nm] || [], role = info.get(nm).role;
        // NaN / định thức
        const nanF = [], negF = [];
        rows.forEach((r, i) => { if (r && r[17]) nanF.push(i); else if (r && r[0] && r[16] < -1e-12) negF.push(i); });
        if (nanF.length) add({ code: 'NAN_TRANSFORM', sev: 'fail', obj: nm, tRange: [tG(nanF[0]), tG(nanF[nanF.length - 1])], frames: [nanF[0], nanF[nanF.length - 1]], value: { frames: nanF.length }, hint: `Ma trận của ${nm} có NaN/Infinity: kiểm phép chia cho 0 hoặc Math.sqrt số âm trong update.` });
        if (negF.length) add({ code: 'NEGATIVE_SCALE', sev: 'warn', obj: nm, tRange: [tG(negF[0]), tG(negF[negF.length - 1])], frames: [negF[0], negF[negF.length - 1]], hint: `${nm} có scale âm (lật gương): mặt trước/sau đảo, kiểm xuyên và camera-trong-vật kém tin cậy.` });
        if (role === 'ghost') continue;
        const kk = kin(sc0, rows, u, L);
        if (!kk.vis.some(Boolean)) { noMesh.push(nm); continue; }
        K.set(nm, kk);
        const dcl = declBy.get(nm) || {}, cuts = (d.cuts || []).map(Number);
        // nhảy vị trí / góc trong một khung
        const disp = new Array(kk.n).fill(null), rot = new Array(kk.n).fill(null);
        for (let i = 1; i < kk.n; i++) if (kk.vis[i] && kk.vis[i - 1]) { disp[i] = len(sub(kk.P[i], kk.P[i - 1])); rot[i] = qAngle(kk.Q[i], kk.Q[i - 1]); }
        for (let i = 1; i < kk.n; i++) {
          if (disp[i] == null) continue;
          const tl = sc0.offset + i / FPS;
          if (cuts.some((c) => Math.abs(c - tl) < 1.5 / FPS)) continue;
          const nbD = Math.max(disp[i - 1] || 0, disp[i + 1] || 0, 1e-9), nbR = Math.max(rot[i - 1] || 0, rot[i + 1] || 0, 1e-6);
          const jumpD = disp[i] > L.teleportRel * kk.S && disp[i] > L.spike * nbD, jumpR = rot[i] > L.teleportDeg && rot[i] > L.spike * nbR;
          if (jumpD || jumpR) add({ code: 'TELEPORT', sev: 'fail', obj: nm, tRange: [tG(i - 1), tG(i)], frames: [i - 1, i], peakT: tG(i),
            value: { jump: r3(disp[i]), ...(u.mm ? { jumpMm: r1(disp[i] / u.mm) } : {}), rotDeg: r1(rot[i]) },
            hint: `Vị trí/hướng ${nm} nhảy ${fmtL(u, disp[i])}${jumpR ? `, xoay ${num(rot[i], 1)}°` : ''} trong 1 khung tại t=${num(tG(i), 3)} s: sửa nhánh if/else hoặc keyframe không liên tục; nếu cố ý (cắt cảnh) khai cuts: [${num(tl, 3)}].` });
        }
        // rơi tự do: rơi đều / sai g (cửa sổ freeFall khai báo; bỏ 3 khung mỗi đầu cho sai phân làm mượt)
        for (const w of dcl.freeFall || []) {
          const i0 = Math.max(0, Math.ceil((w[0] - sc0.offset) * FPS - 1e-6)), i1 = Math.min(kk.n - 1, Math.floor((w[1] - sc0.offset) * FPS + 1e-6));
          const mov = [], aD = [], vD = [];
          for (let i = i0; i <= i1; i++) if (disp[i] != null && disp[i] > kk.vEps / FPS) mov.push(i);
          for (let i = i0 + 3; i <= i1 - 3; i++) if (kk.V[i] && len(kk.V[i]) > kk.vEps) { aD.push(dot(kk.A[i], u.down)); vD.push(dot(kk.V[i], u.down)); }
          if (aD.length < 3 || !mov.length) continue;
          const aMed = median(aD), descending = median(vD) > kk.vEps, ratio = aMed / u.g;
          const base = { obj: nm, tRange: [tG(mov[0] - 1 >= i0 ? mov[0] - 1 : mov[0]), tG(mov[mov.length - 1])], frames: [mov[0] - 1 >= i0 ? mov[0] - 1 : mov[0], mov[mov.length - 1]],
            value: { aMeas: r3(aMed), aExp: r3(u.g), ratio: r3(ratio), ...(u.mpu ? { aMeasMs2: r3(aMed * u.mpu) } : {}), ...(u.assumed ? { gAssumed: true } : {}) } };
          if (Math.abs(aMed) < L.linFrac * u.g && descending) add({ code: 'LINEAR_FALL', sev: 'fail', ...base, hint: `${nm} rơi gần như đều (a = ${num(aMed, 2)} thay vì g = ${num(u.g, 2)} đv/s²) trong [${num(w[0], 3)}; ${num(w[1], 3)}] s: dùng y = y0 − ½·g·(t − t0)² thay cho lerp tuyến tính.` });
          else if (Math.abs(ratio - 1) > L.gWarn) {
            const sev = Math.abs(ratio - 1) > L.gFail && !u.assumed ? 'fail' : 'warn';
            add({ code: 'GRAVITY_MISMATCH', sev, ...base, hint: `Gia tốc rơi của ${nm} = ${num(ratio, 2)} × g${u.assumed ? ' (g giả định 9,81 đv/s² vì cảnh chưa khai metersPerUnit/gravity)' : ''}: kiểm metersPerUnit (${u.mpu ?? 'chưa khai'}) hoặc hằng g trong công thức${ratio > 5 || ratio < 0.2 ? ' — nghi nhầm thang ×10 / ×100' : ''}.` });
          }
        }
        // nảy tăng năng lượng: đổi chiều rơi → bật lên đột ngột; so độ cao đỉnh trước / sau va chạm
        if (role === 'solid' || role === 'soft') {
          const vh = new Array(kk.n).fill(null);
          for (let i = 1; i < kk.n; i++) if (kk.vis[i] && kk.vis[i - 1]) vh[i] = (kk.h[i] - kk.h[i - 1]) * FPS;
          const vMin = 3 * kk.vEps, imp = [];
          for (let i = 1; i < kk.n - 1; i++) if (vh[i] != null && vh[i + 1] != null && vh[i] < -vMin && vh[i + 1] > vMin && vh[i + 1] - vh[i] > (4 * u.g) / FPS) imp.push(i);
          imp.forEach((i, j) => {
            const prev = j ? imp[j - 1] : -1, next = j + 1 < imp.length ? imp[j + 1] : kk.n;
            let aB = -Infinity, aA = -Infinity;
            for (let q = i - 1; q > prev && kk.vis[q]; q--) aB = Math.max(aB, kk.h[q]);
            for (let q = i + 1; q < next && kk.vis[q] && !kk.rest[q]; q++) aA = Math.max(aA, kk.h[q]);
            const drop = aB - kk.h[i], rise = aA - kk.h[i];
            if (!(drop > kk.vEps / FPS) || !Number.isFinite(rise)) return;
            const e = Math.sqrt(Math.max(0, rise) / drop);
            if (e > L.eFail) add({ code: 'BOUNCE_ENERGY_GAIN', sev: 'fail', obj: nm, tRange: [tG(i), tG(i + 1)], frames: [i, i + 1], peakT: tG(i),
              value: { e: r3(e), eVel: r3(vh[i + 1] / -vh[i]), dropH: r3(drop), riseH: r3(rise) },
              hint: `${nm} nảy lên cao hơn lúc rơi (e = ${num(e, 2)} > 1) tại t=${num(tG(i), 3)} s: vận tốc sau va chạm = e × vận tốc trước, e ≤ 1 (gỗ 0,25–0,65; thép 0,35–0,85; mô mềm ≤ 0,25).` });
          });
        }
      }
      if (noMesh.length) add({ code: 'DECL_NO_MESH', sev: 'warn', obj: noMesh.length === 1 ? noMesh[0] : noMesh.join(','), value: { count: noMesh.length }, hint: `${noMesh.length > 3 ? noMesh.slice(0, 3).join(', ') + ` … (${noMesh.length} vật)` : noMesh.join(', ')} không có lưới hiển thị ở khung nào (Points/Line/Sprite hoặc ẩn) — bỏ qua.` });
      T.tier1a += Date.now() - t;

      // ---------- tầng 1b: lập danh sách đo BVH
      t = Date.now();
      const rels = d.relations || [];
      const relWin = (r) => r.timeWindow || null;
      const tl = (i) => sc0.offset + i / FPS;
      const mmOr = (vU, vMm) => (vU != null ? Number(vU) : vMm != null && u.mm ? Number(vMm) * u.mm : null);
      const thick = (nm) => { const o = info.get(nm)?.obb; if (!o) return 0; const s = o.halfSize.map((x) => 2 * x).filter((x) => x > 1e-9); return s.length ? Math.min(...s) : 0; };
      const qs = [];
      const live = [...K.keys()];
      const boxOverlap = (ra, rb) => ra[8] <= rb[11] && ra[11] >= rb[8] && ra[9] <= rb[12] && ra[12] >= rb[9] && ra[10] <= rb[13] && ra[13] >= rb[10];
      // Lưới đã chia theo vật (qa_physics_page: cây con của một vật khai riêng thuộc về vật đó, không gộp vào vật cha), nên cặp
      // cha ↔ con vẫn được kiểm như mọi cặp. Chỉ bỏ cặp khi hai tên trỏ cùng lưới (vd. hai tên cho cùng một Object3D): đo vô nghĩa.
      const ancestorPair = (a, b) => { const A = new Set(info.get(a)?.meshIds || []); return (info.get(b)?.meshIds || []).some((id) => A.has(id)); };
      // heldBy: cặp cầm ↔ được cầm (vật x khai heldBy = tên vật y). Không có quan hệ khai riêng cho cặp → ngưỡng cầm heldWarnMm / heldFailMm.
      const heldPair = (a, b) => declBy.get(a)?.heldBy === b || declBy.get(b)?.heldBy === a;
      for (let x = 0; x < live.length; x++) for (let y = x + 1; y < live.length; y++) {
        let a = live[x], b = live[y];
        const ia = info.get(a), ib = info.get(b);
        if (ia.role === 'liquid' || ib.role === 'liquid') continue;
        if ((declBy.get(a)?.allowOverlapWith || []).includes(b) || (declBy.get(b)?.allowOverlapWith || []).includes(a) || ancestorPair(a, b)) continue;
        const pr = rels.filter((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));
        if (pr.some((r) => r.type === 'contained_within')) continue;
        if (K.get(b).path > K.get(a).path) [a, b] = [b, a];          // vật chuyển động nhiều hơn đứng trước: vector đẩy ra áp cho nó
        const ra = S.obj[a], rb = S.obj[b], frames = [], allowMax = [];
        for (let i = 0; i < sc0.n; i++) {
          if (!K.get(a).vis[i] || !K.get(b).vis[i] || !boxOverlap(ra[i], rb[i])) continue;
          if (pr.some((r) => r.type === 'intentional_embed' && inWin(relWin(r), tl(i)))) continue;
          const al = pr.find((r) => r.type === 'allow_overlap' && inWin(relWin(r), tl(i)));
          if (al && mmOr(al.maxDepth, al.maxDepthMm) == null) continue;
          frames.push(i); allowMax[i] = al ? mmOr(al.maxDepth, al.maxDepthMm) : undefined;
        }
        if (frames.length) qs.push({ id: `pen:${a}:${b}`, type: 'pen', a, b, all: frames, frames: sampleFrames(frames, L.coarse), allowMax, held: !pr.length && heldPair(a, b) });
      }
      for (const r of rels) {
        if (!K.has(r.a) || !K.has(r.b)) continue;
        const frames = [];
        for (let i = 0; i < sc0.n; i++) if (K.get(r.a).vis[i] && K.get(r.b).vis[i] && inWin(relWin(r), tl(i))) frames.push(i);
        if (!frames.length) continue;
        if (r.type === 'intentional_embed') qs.push({ id: `embed:${r.a}:${r.b}`, type: 'embed', a: r.a, b: r.b, all: frames, frames: sampleFrames(frames, L.coarse), rel: r });
        if (r.type === 'contained_within') qs.push({ id: `contain:${r.a}:${r.b}`, type: 'contain', a: r.a, b: r.b, all: frames, frames: sampleFrames(frames, L.coarse), rel: r });
      }
      // vật đứng yên: đo khe hở xuống mặt đỡ (trừ khi đang có quan hệ chạm khai báo, hoặc support 'fixed' / 'none')
      const ghosts = sc0.objects.filter((o) => o.role === 'ghost').map((o) => o.name);
      for (const [nm, kk] of K) {
        const role = info.get(nm).role, dcl = declBy.get(nm) || {};
        if (!(role === 'solid' || role === 'soft') || ['fixed', 'none'].includes(dcl.support)) continue;
        if (dcl.heldBy && dcl.support == null) continue;   // vật đang được cầm: tay đỡ nó (không kiểm lơ lửng trừ khi khai support)
        const children = rels.filter((r) => r.type === 'contained_within' && r.b === nm).map((r) => r.a);
        for (const [s0, s1] of restRuns(kk, L)) {
          const frames = [];
          let support = dcl.support === 'ground' ? 'ground' : dcl.support || null;
          for (let i = s0; i <= s1; i++) {
            const act = rels.filter((r) => inWin(relWin(r), tl(i)) && ((r.a === nm && ['contained_within', 'intentional_embed', 'allow_overlap'].includes(r.type)) || (r.b === nm && r.type === 'allow_overlap')));
            if (act.length) continue;
            const ro = rels.find((r) => r.type === 'resting_on' && r.a === nm && inWin(relWin(r), tl(i)));
            if (ro) support = ro.b;
            frames.push(i);
          }
          if (frames.length) qs.push({ id: `gap:${nm}:${s0}`, type: 'gap', a: nm, support, exclude: [...ghosts, ...children], all: frames, frames: sampleFrames(frames, L.coarse), run: [s0, s1] });
        }
      }
      // đánh giá một kết quả đo
      const camRow = (i) => S.cam[i];
      const pxWorld = (nm, i) => { const r = S.obj[nm][i], c = camRow(i); if (!r || !c) return 0; const cx = (r[8] + r[11]) / 2, cy = (r[9] + r[12]) / 2, cz = (r[10] + r[13]) / 2; return (2 * Math.hypot(c[0] - cx, c[1] - cy, c[2] - cz) * Math.tan((c[7] * Math.PI) / 360)) / 1920; };
      const judge = (q, f, m) => {
        if (!m) return null;
        if (m.skipped) return { code: 'BUDGET_UNMEASURED', sev: 'warn', val: 0, m };
        const mm = (x) => (u.mm ? x * u.mm : 0);
        if (q.type === 'pen') {
          if (m.unmeasured && m.cross) return { code: 'INTERSECT_UNMEASURED', sev: 'warn', val: 0, m };
          const am = q.allowMax?.[f];
          if (am !== undefined) return m.depth > am ? { code: 'ALLOW_OVERLAP_EXCEEDED', sev: 'fail', val: m.depth, m, lim: am } : { val: m.depth, m };
          const soft = info.get(q.a).role === 'soft' || info.get(q.b).role === 'soft';
          const D = Math.min(...[thick(q.a), thick(q.b)].filter((x) => x > 0), Infinity);
          const Dm = Number.isFinite(D) ? D : K.get(q.a).S;
          // cặp cầm (heldBy): da ngón lún vào đạo cụ là bình thường → ngưỡng nới (mặc định cảnh báo 1,5 mm, trượt 2,5 mm), vẫn chặn khi xuyên sâu
          const wT = q.held ? Math.max(mm(L.heldWarnMm), L.heldWarnRel * Dm) : soft ? Math.max(mm(L.softWarnMm), L.softWarnRel * Dm) : Math.max(mm(L.rigidWarnMm), L.rigidWarnRel * Dm);
          const fT = q.held ? Math.max(mm(L.heldFailMm), L.heldFailRel * Dm) : soft ? Math.max(mm(L.softFailMm), L.softFailRel * Dm) : Math.max(mm(L.rigidFailMm), L.rigidFailRel * Dm);
          const code = soft ? 'INTERPENETRATION_SOFT' : 'INTERPENETRATION_RIGID';
          return m.depth > fT ? { code, sev: 'fail', val: m.depth, m, lim: fT } : m.depth > wT ? { code, sev: 'warn', val: m.depth, m, lim: wT } : { val: m.depth, m };
        }
        if (q.type === 'embed') {
          const mn = mmOr(q.rel.minDepth, q.rel.minDepthMm), mx = mmOr(q.rel.maxDepth, q.rel.maxDepthMm);
          if (m.unmeasured) return { code: 'INTERSECT_UNMEASURED', sev: 'warn', val: 0, m };
          if (mn != null && m.dAB < mn) return { code: 'EMBED_TOO_SHALLOW', sev: 'fail', val: mn - m.dAB, depth: m.dAB, m, lim: mn };
          if (mx != null && m.dAB > mx) return { code: 'EMBED_TOO_DEEP', sev: 'fail', val: m.dAB - mx, depth: m.dAB, m, lim: mx };
          return { val: 0, depth: m.dAB, m };
        }
        if (q.type === 'contain') {
          if (m.unmeasured) return { code: 'INTERSECT_UNMEASURED', sev: 'warn', val: 0, m };
          const Sa = K.get(q.a).S, mp = mmOr(q.rel.maxProtrusion, q.rel.maxProtrusionMm);
          const wT = mp ?? Math.max(mm(L.containWarnMm), L.containWarnRel * Sa), fT = mp ?? Math.max(mm(L.containFailMm), L.containFailRel * Sa);
          return m.prot > fT ? { code: 'CONTAINMENT_BREACH', sev: 'fail', val: m.prot, m, lim: fT } : m.prot > wT ? { code: 'CONTAINMENT_BREACH', sev: 'warn', val: m.prot, m, lim: wT } : { val: m.prot, m };
        }
        if (q.type === 'gap') {
          const pw = pxWorld(q.a, f), wT = Math.max(mm(L.gapWarnMm), L.gapWarnPx * pw), fT = Math.max(mm(L.gapFailMm), L.gapFailPx * pw);
          if (m.gap == null) return { code: 'FLOATING', sev: 'fail', val: Infinity, m, lim: fT, contact: false };
          return m.gap > fT ? { code: 'FLOATING', sev: 'fail', val: m.gap, m, lim: fT, contact: false } : m.gap > wT ? { code: 'FLOATING', sev: 'warn', val: m.gap, m, lim: wT, contact: false } : { val: m.gap, m, contact: true };
        }
        return null;
      };
      const results = new Map(qs.map((q) => [q.id, new Map()]));
      const t1b = Date.now();
      const runMeasure = async (list) => {
        const req = list.filter((q) => q.frames.length).map(({ id, type, a, b, frames, support, exclude }) => ({ id, type, a, b, frames, support, exclude }));
        if (!req.length) return;
        nBvh += req.reduce((s, q) => s + q.frames.length, 0);
        const left = Math.max(0, L.budget1bMs - (Date.now() - t1b));
        const res = await kit.ev(`__m14.measure(${k}, ${JSON.stringify(req)}, ${left})`, { timeout: 900000 });
        for (const q of req) for (const [f, m] of Object.entries(res[q.id] || {})) results.get(q.id).set(+f, judge(qs.find((x) => x.id === q.id), +f, m));
      };
      vlog(sc0.id + ': tầng 1b ' + qs.length + ' phép đo, ' + qs.reduce((a, q) => a + q.frames.length, 0) + ' khung thưa');
      await runMeasure(qs);
      vlog(sc0.id + ': đo thưa xong');
      // tinh: khung giữa hai khung đã đo khác trạng thái + ±3 khung quanh đỉnh
      const ref = [];
      for (const q of qs) {
        const R = results.get(q.id), fr = [...R.keys()].sort((a, b) => a - b), all = new Set(q.all), need = new Set();
        for (let j = 0; j + 1 < fr.length; j++) {
          const A = R.get(fr[j]), B = R.get(fr[j + 1]);
          if ((A?.code || '') !== (B?.code || '') && fr[j + 1] - fr[j] > 1) for (let f = fr[j] + 1; f < fr[j + 1]; f++) if (all.has(f)) need.add(f);
        }
        let pk = null; for (const f of fr) { const m = R.get(f); if (m?.code && (!pk || m.val > R.get(pk).val)) pk = f; }
        if (pk != null) for (let f = pk - 3; f <= pk + 3; f++) if (all.has(f) && !R.has(f)) need.add(f);
        if (need.size) ref.push({ ...q, frames: [...need].sort((a, b) => a - b) });
      }
      await runMeasure(ref);
      T.tier1b += Date.now() - t;
      // tóm tắt số đo mỗi phép kiểm (in khi --verbose, ghi vào báo cáo đầy đủ ở _work/reports)
      for (const q of qs) {
        const R = results.get(q.id); let pk = null, pf = null;
        for (const [f, j] of R) if (j && (pk == null || j.val > pk)) { pk = j.val; pf = f; }
        const extra = q.type === 'embed' && pf != null ? { depth: r3(R.get(pf).depth) } : {};
        checks.push({ scene: sc0.id, id: q.id, measured: R.size, peak: r3(pk), peakT: pf == null ? null : tG(pf), ...extra });
      }
      // gom thành lỗi
      const contactFrames = new Map();   // vật → khung đứng yên có chạm mặt đỡ (cho kiểm bóng)
      for (const q of qs) {
        const R = results.get(q.id);
        if (q.type === 'gap') for (const [f, j] of R) if (j?.contact) { if (!contactFrames.has(q.a)) contactFrames.set(q.a, []); contactFrames.get(q.a).push(f); }
        const allSet = new Set(q.all), marks = new Map();
        for (let f = 0; f < sc0.n; f++) if (!allSet.has(f)) marks.set(f, null);     // khung ngoài diện nghi vấn ngắt khoảng
        for (const [f, j] of R) marks.set(f, j?.code ? { ...j } : null);
        for (const g of groupMarks(marks, L.coarse)) {
          const m = g.peak.m || {}, pair = q.type === 'gap' ? undefined : [q.a, q.b], val = g.peak.val;
          const base = { code: g.code, sev: g.sev, ...(pair ? { pair } : { obj: q.a }), tRange: [tG(g.f0), tG(g.f1)], frames: [g.f0, g.f1], peakT: tG(g.pf) };
          const L2 = (x) => (u.mm ? { mm: r1(x / u.mm) } : {});
          if (g.code.startsWith('INTERPENETRATION') || g.code === 'ALLOW_OVERLAP_EXCEEDED') {
            add({ ...base, value: { depth: r3(m.depth), ...(u.mm ? { depthMm: r1(m.depth / u.mm) } : {}), limit: r3(g.peak.lim), ...(q.held ? { held: true } : {}), push: m.push }, hint: `Dời ${q.a} theo [${(m.push || []).map((x) => num(x, 3)).join('; ')}] (${fmtL(u, m.depth)}) quanh t=${num(tG(g.pf), 3)} s; ${q.held ? `cặp cầm (heldBy) chỉ được lún ≤ ${fmtL(u, g.peak.lim)}: giảm press của placeGrasp / chỉnh chỗ cầm.` : 'nếu cố ý chạm/cắm thì khai relations allow_overlap hoặc intentional_embed.'}` });
          } else if (g.code === 'EMBED_TOO_SHALLOW' || g.code === 'EMBED_TOO_DEEP') {
            add({ ...base, value: { depth: r3(g.peak.depth), limit: r3(g.peak.lim), ...(u.mm ? { depthMm: r1(g.peak.depth / u.mm) } : {}) }, hint: `${q.a} cắm vào ${q.b} sâu ${fmtL(u, g.peak.depth)}, ${g.code === 'EMBED_TOO_SHALLOW' ? 'cần ≥' : 'không được >'} ${fmtL(u, g.peak.lim)}: chỉnh quỹ đạo ${q.a} trong cửa sổ [${(q.rel.timeWindow || ['đầu', 'cuối']).join(', ')}] s.` });
          } else if (g.code === 'CONTAINMENT_BREACH') {
            add({ ...base, value: { protrusion: r3(m.prot), ...(u.mm ? { protrusionMm: r1(m.prot / u.mm) } : {}), points: m.nOut, limit: r3(g.peak.lim) }, hint: `${q.a} lòi ra khỏi ${q.b} ${fmtL(u, m.prot)} quanh t=${num(tG(g.pf), 3)} s: thu nhỏ hoặc dời ${q.a} vào trong ${q.b}.` });
          } else if (g.code === 'FLOATING') {
            const gp = m.gap;
            add({ ...base, value: { gap: gp == null ? null : r3(gp), ...(gp != null && u.mm ? { gapMm: r1(gp / u.mm) } : {}), limit: r3(g.peak.lim), support: q.support || m.by || null },
              hint: gp == null ? `${q.a} đứng yên mà bên dưới không có gì đỡ: đặt vật lên mặt đỡ, hoặc khai support: 'none' nếu cố ý lơ lửng / được giữ.` : `${q.a} đứng yên nhưng cách mặt đỡ${m.by ? ` (${m.by})` : ''} ${fmtL(u, gp)}: hạ ${q.a} xuống ${fmtL(u, gp)} cho đáy chạm mặt đỡ, hoặc khai support: 'none' nếu cố ý lơ lửng.` });
          } else if (g.code === 'BUDGET_UNMEASURED') {
            add({ ...base, sev: 'warn', hint: `Chưa đo ${pair ? pair.join(' ↔ ') : q.a} (${q.type}) vì hết ngân sách ${num(L.budget1bMs / 1000, 0)} s của tầng 1b: tăng thresholds.budget1bMs, chạy --only cảnh này, hoặc gom / giảm lưới; khai allowOverlapWith cho cặp chạm nhau cố ý.` });
          } else if (g.code === 'INTERSECT_UNMEASURED') {
            add({ ...base, sev: 'warn', hint: `${q.a} và ${q.b} cắt nhau nhưng lưới hở (không kín) nên không đo được độ sâu: đóng kín lưới hoặc khai quan hệ nếu cố ý.` });
          }
        }
      }
      vlog(sc0.id + ': tầng 2');
      // ---------- tầng 2
      t = Date.now();
      // mép khung (CPU, mọi khung)
      for (const nm of names) {
        const msf = declBy.get(nm)?.mustStayInFrame;
        if (!msf || !K.has(nm)) continue;
        const marks = new Map();
        S.obj[nm].forEach((r, i) => { if (!r || !r[0]) return; marks.set(i, r[18] > L.clipPx ? { code: 'FRAME_CLIP', sev: 'fail', val: r[18], side: r[19], inFrac: r[20] } : null); });
        for (const g of groupMarks(marks, 1)) {
          const pk = g.peak, sideName = SIDE[pk.side] || '?';
          add({ code: 'FRAME_CLIP', sev: 'fail', obj: nm, tRange: [tG(g.f0), tG(g.f1)], frames: [g.f0, g.f1], peakT: tG(g.pf), value: { overPx: pk.side === 5 ? 'sau máy' : r1(pk.val), side: sideName, insidePct: r1(100 * pk.inFrac) },
            hint: `${nm} (mustStayInFrame${msf === 'safe' ? " 'safe'" : ''}) bị cắt ở mép ${sideName}${pk.side === 5 ? '' : ` (lố ${num(pk.val, 0)} px khung 1080)`}: chỉnh camera / vị trí để vật nằm trọn trong khung.` });
        }
      }
      // camera chui vào vật: render ID nhỏ ở khung nghi vấn (hình cầu near-plane giao hộp bao)
      const elig = names.filter((nm) => K.has(nm) && info.get(nm).role !== 'ghost' && info.get(nm).closed && !info.get(nm).clipped && !info.get(nm).planar);
      const camF = [];
      for (let i = 0; i < sc0.n; i++) if (elig.some((nm) => S.obj[nm][i] && S.obj[nm][i][21])) camF.push(i);
      const camFrames = camF.length > 400 ? camF.filter((f, j) => j % 2 === 0) : camF;
      const shadowReq = [];
      for (const [nm, cf] of contactFrames) {
        const io = info.get(nm);
        if (io.role !== 'solid' || !io.castShadow) continue;
        const fr = [...new Set(cf)].sort((a, b) => a - b).filter((f) => !camF.includes(f));
        if (!fr.length) continue;
        const pick = [];
        for (let j = 0; j < L.shadowSamples; j++) pick.push(fr[Math.round((j * (fr.length - 1)) / Math.max(1, L.shadowSamples - 1))]);
        shadowReq.push({ name: nm, frames: [...new Set(pick)] });
      }
      let G = { cam: {}, shadow: {} };
      if (camFrames.length || shadowReq.length) {
        nGpu += camFrames.length + shadowReq.reduce((s, x) => s + x.frames.length * 3, 0);
        G = await kit.ev(`__m14.gpu(${k}, ${JSON.stringify({ ids: elig, cam: camFrames, shadow: shadowReq })})`, { timeout: 900000 });
      }
      for (const nm of elig) {
        const marks = new Map();
        for (const f of camFrames) {
          const r = G.cam[f]; if (!r) continue;
          const px = r.back[nm] || 0, frac = px / r.total;
          marks.set(f, frac > L.camFailFrac ? { code: 'CAMERA_INSIDE', sev: 'fail', val: px, frac } : px >= L.camWarnPx ? { code: 'CAMERA_INSIDE', sev: 'warn', val: px, frac } : null);
        }
        for (const g of groupMarks(marks, camFrames === camF ? 1 : 2)) {
          const near = S.cam[g.pf][8];
          add({ code: 'CAMERA_INSIDE', sev: g.sev, pair: ['camera', nm], tRange: [tG(g.f0), tG(g.f1)], frames: [g.f0, g.f1], peakT: tG(g.pf), value: { backPx: g.peak.val, framePct: r3(100 * g.peak.frac), res: '270x480' },
            hint: `Camera chui vào ${nm} (lộ ${g.peak.val} px mặt trong ở 270×480, ${num(100 * g.peak.frac, 2)} % khung) quanh t=${num(tG(g.pf), 3)} s: giữ camera cách mặt vật > near (${num(near, 3)}), hoặc khai through (M5) / ẩn vật khi máy xuyên qua.` });
        }
      }
      for (const s of shadowReq) {
        const res = G.shadow[s.name] || {}, miss = [], seen = [];
        let diag = null;
        for (const f of s.frames) { const r = res[f]; if (!r || r.cover < L.shadowCoverPx) continue; seen.push(f); diag = r; if (r.px < L.shadowMinPx) miss.push(f); }
        if (!miss.length) continue;
        const why = diag.lights === 0 ? 'không đèn nào castShadow' : diag.recv === 0 ? 'không lưới nào receiveShadow' : 'mặt đỡ chưa receiveShadow, hoặc vật nằm ngoài vùng shadow.camera của đèn';
        add({ code: 'SHADOW_MISSING', sev: 'fail', obj: s.name, tRange: [tG(miss[0]), tG(miss[miss.length - 1])], frames: [miss[0], miss[miss.length - 1]], value: { checked: seen.length, missing: miss.length, shadowPx: res[miss[0]].px, lights: diag.lights, receivers: diag.recv },
          hint: `${s.name} castShadow, đang chạm mặt đỡ nhưng không thấy bóng (${why}): bật receiveShadow cho mặt đỡ / nới config.lights { target, radius }.` });
      }
      T.tier2 += Date.now() - t;
    }
    if (opt.verbose) say('thống kê BVH (ms theo loại):', JSON.stringify(await kit.ev('__m14.stats')));
  } finally { await kit.close(); }

  // ---------------------------------------------------------------- báo cáo
  const order = { fail: 0, warn: 1 };
  issues.sort((a, b) => order[a.sev] - order[b.sev] || String(a.scene).localeCompare(String(b.scene)) || (a.tRange?.[0] ?? -1) - (b.tRange?.[0] ?? -1) || a.code.localeCompare(b.code));
  const errors = issues.filter((x) => x.sev === 'fail'), warns = issues.filter((x) => x.sev === 'warn');
  const ok = !errors.length;
  const clean = (o) => { const { msg, ...r } = o; return r; };
  const timing = { open_ms: T.open, tier0_ms: T.tier0, tier1a_ms: T.tier1a, tier1b_ms: T.tier1b, tier2_ms: T.tier2, total_ms: Date.now() - T0 };
  const head = { tool: 'qa_physics', project: p.name + (p.only ? `:${p.only}` : ''), ok, fail: errors.length, warn: warns.length, scenes: scenesOut, framesChecked: nFrames, bvhFrames: nBvh, gpuRenders: nGpu };
  const lines = ['{'];
  for (const [kk, v] of Object.entries(head)) lines.push(`  ${JSON.stringify(kk)}: ${JSON.stringify(v)},`);
  const arr = (key, list, last) => {
    if (!list.length) { lines.push(`  ${JSON.stringify(key)}: []${last ? '' : ','}`); return; }
    lines.push(`  ${JSON.stringify(key)}: [`);
    list.forEach((o, j) => lines.push(`    ${JSON.stringify(clean(o))}${j < list.length - 1 ? ',' : ''}`));
    lines.push(`  ]${last ? '' : ','}`);
  };
  arr('errors', errors, false); arr('warnings', warns, false);
  lines.push(`  "timing": ${JSON.stringify(timing)}`);
  lines.push('}');
  const outFile = path.join(p.outDir, `qa_physics${p.only ? '_' + p.only : ''}.json`);
  fs.mkdirSync(p.outDir, { recursive: true });
  fs.writeFileSync(outFile, lines.join('\n') + '\n');

  // bảng tiếng Việt
  say(`QA VẬT LÝ · ${p.name}${p.only ? ` · cảnh ${p.only}` : ''} · ${scenesOut.length} cảnh, ${nFrames} khung (mọi khung, không chụp ảnh) · ${nBvh} lượt đo BVH · ${nGpu} lượt vẽ nhỏ`);
  say(`Thời gian: mở trang ${num(T.open / 1000, 2)} s · tầng 0 ${T.tier0} ms · 1a ${T.tier1a} ms · 1b ${T.tier1b} ms · 2 ${T.tier2} ms`);
  for (const s of scenesOut) say(`  cảnh ${s.id}: ${s.declared ? `${s.objects} vật khai báo` : 'CHƯA KHAI config.physics'}`);
  if (issues.length) {
    const rows = issues.map((x) => [x.sev === 'fail' ? 'LỖI' : 'c.báo', x.code, x.scene, x.pair ? x.pair.join(' ↔ ') : x.obj || '—', x.tRange ? `${num(x.tRange[0], 3)}–${num(x.tRange[1], 3)}` : '—', x.peakT != null ? num(x.peakT, 3) : '—',
      x.value ? Object.entries(x.value).filter(([kk]) => !['push', 'res'].includes(kk)).map(([kk, v]) => `${kk} ${Array.isArray(v) ? v.join('/') : v}`).join(', ') : '']);
    const hd = ['Mức', 'Mã', 'Cảnh', 'Vật', 't (s)', 'Đỉnh', 'Số đo'], wd = hd.map((h, j) => Math.max(h.length, ...rows.map((r) => String(r[j]).length)));
    say('  ' + hd.map((h, j) => h.padEnd(wd[j])).join('  '));
    say('  ' + wd.map((w) => '─'.repeat(w)).join('  '));
    for (const r of rows) say('  ' + r.map((c, j) => String(c).padEnd(wd[j])).join('  '));
    say('Gợi ý sửa:');
    const seenHint = new Map();   // gợi ý trùng nhau (vd. nhiều cảnh chưa khai) chỉ in một lần, kèm số lần
    for (const x of issues) { const h = `[${x.code}] ${x.hint || x.msg || ''}`; seenHint.set(h, (seenHint.get(h) || 0) + 1); }
    for (const [h, c] of seenHint) say(`  • ${h}${c > 1 ? ` (×${c})` : ''}`);
  }
  const nDecl = scenesOut.filter((s) => s.declared).length;
  say(!ok ? `\nTRƯỢT: ${errors.length} lỗi vật lý.`
    : nDecl === 0 ? `\nĐẠT${warns.length ? ` (${warns.length} cảnh báo)` : ''} nhưng CHƯA KIỂM gì: không cảnh nào khai config.physics (thêm --strict để coi là trượt).`
    : `\nĐẠT${warns.length ? ` (${warns.length} cảnh báo)` : ''}: ${nDecl}/${scenesOut.length} cảnh đã khai báo không xuyên vật, không lơ lửng, quỹ đạo rơi / nảy hợp lý, camera không chui vào vật.`);
  say(`JSON gọn: ${rel(outFile)} (${lines.length} dòng)`);
  if (opt.verbose) for (const c of checks) say(`  đo ${c.scene} ${c.id}: ${c.measured} khung, đỉnh ${c.peak}${c.peakT != null ? ' @ ' + c.peakT + ' s' : ''}${c.depth != null ? ', sâu ' + c.depth : ''}`);
  if (opt.json) say(lines.join('\n'));
  const rep = { ok, errors: errors.map(clean), warnings: warns.map(clean), scenes: scenesOut, timing, file: rel(outFile), checks };
  if (ok) rep.summary = `${scenesOut.length} cảnh, ${nFrames} khung, 0 lỗi${warns.length ? `, ${warns.length} cảnh báo` : ''} (1a ${T.tier1a} ms, 1b ${T.tier1b} ms, 2 ${T.tier2} ms)`;
  else rep.reason = `${errors.length} lỗi vật lý: ${errors[0].code} ${errors[0].pair ? errors[0].pair.join('↔') : errors[0].obj || ''} ${errors[0].tRange ? `t ${errors[0].tRange.join('–')} s` : ''}`.trim();
  writeReport(p, 'qa_physics', rep);
  if (!ok) warn('Xem gợi ý sửa ở trên; chạy lại sau khi sửa cảnh.');
  return ok ? 0 : EXIT_FAIL;
});
