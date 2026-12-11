#!/usr/bin/env node
// qa_motion.mjs — QA chuyển động camera (M5): lấy mẫu tư thế camera + điểm neo chủ thể MỖI KHUNG qua trang kit
// (engine.updateInstance, không vẽ, không chụp ảnh), tính vận tốc / gia tốc / jerk bằng sai phân lùi và báo:
//   • giật: jerk tịnh tiến (theo khoảng cách tới đích, 1/s³) hoặc jerk góc (°/s³) vượt ngưỡng
//   • nhảy vị trí / góc trong một khung mà không khai cut (shot cut: true) — whip có khai báo được miễn
//   • đứng chết > 0,8 s (máy gần như đứng yên VÀ chủ thể trên màn hình cũng đứng yên)
//   • chủ thể (đích của shot M5, hoặc điểm neo của cảnh) ra khỏi dải y 480–1180 hoặc ra khỏi khung
//   • máy gần hộp chủ thể / avoid hơn khoảng cách tối thiểu, hoặc nằm trong hộp bao của vật không khai through
// Mỗi cảnh trên timeline được lấy mẫu riêng trên toàn bộ [offset, offset + dur] của nó (điểm nối giữa các cảnh là cut).
//   node kit/tools/qa_motion.mjs <dự án> [--only id] [--port 8850] [--json] [--tj 400] [--aj 20000]
// Trượt → thoát mã 8. In bảng tiếng Việt + JSON (báo cáo đầy đủ ở projects/<dự án>/_work/reports/qa_motion.json).
import { FPS, num, numOpt, parseArgs, portOpt, resolveProject, runMain, say, warn, writeReport, rel } from './lib/common.mjs';
import { openKit } from './lib/session.mjs';
import path from 'path';

// ngưỡng mặc định (hiệu chỉnh trên 8 preset ở dự án _camtest; một cú nhảy 2 % khoảng cách cho jerk ~ 4000 /s³)
const LIM = {
  jerkT: 400,        // |jerk| / khoảng cách tới đích (1/s³)
  jerkA: 20000,      // °/s³
  jumpRel: 0.03,     // dời > 3 % khoảng cách trong 1 khung …
  jumpAng: 2.5,      // … hoặc xoay > 2,5° trong 1 khung, đồng thời gấp ≥ 5 lần khung kề
  spike: 5,
  deadSec: 0.8, deadAng: 0.08, deadRel: 0.003, deadFov: 0.02, deadPx: 2,
  band: [480, 1180], skip: 3,
};

// Hàm chạy trong trang: mỗi cảnh, mỗi khung → một hàng số.
const SAMPLER = String.raw`(async () => {
  const E = KIT.engine, out = [], W = E.format.W, H = E.format.H, u = W / 1080;
  for (const inst of E.instances) {
    const { ctx, mod, entry } = inst, T = ctx.THREE, cam = ctx.camera, n = Math.max(2, Math.round(entry.dur * 60));
    const rec = { id: entry.id, sceneId: mod.id, start: entry.start, dur: entry.dur, offset: entry.offset, hasConfig: ctx.config.camera != null, frames: [], presets: [], warnings: [], cutTimes: [], through: [] };
    const box = new T.Box3(), v = new T.Vector3(), q = new T.Quaternion();
    const toV = (a) => (a.isVector3 ? a.clone() : new T.Vector3(a[0], a[1], a[2]));
    for (let i = 0; i < n; i++) {
      const tl = entry.offset + i / 60;
      E.updateInstance(inst, tl);
      cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const r = ctx.camRig && Math.abs(ctx.camRig.t - tl) < 1e-9 ? ctx.camRig : null;
      if (r) {
        if (!rec.presets.includes(r.preset)) rec.presets.push(r.preset);
        rec.warnings = r.warnings; rec.cutTimes = r.cutTimes;
        for (const th of r.through) if (!rec.through.includes(th.label)) rec.through.push(th.label);
      }
      // điểm chủ thể: đích của shot M5; không có M5 thì các điểm neo của cảnh
      let pts = [];
      if (r) pts.push({ name: 'đích', p: toV(r.subjectPoint) });
      else if (typeof mod.anchors === 'function') { const a = mod.anchors(tl, ctx) || {}; for (const [k, p] of Object.entries(a)) pts.push({ name: k, p: toV(p) }); }
      let sx = NaN, sy = NaN, inF = 1, worst = -1;
      for (const o of pts) {
        const pr = ctx.project(o.p), x = pr.x / u, y = pr.y / u;
        const bad = !pr.inFront ? 1e9 : Math.max(480 - y, y - 1180, -x, x - 1080, 0);
        if (bad > worst || Number.isNaN(sx)) { worst = bad; sx = x; sy = y; inF = pr.inFront ? 1 : 0; }
      }
      const P = cam.position;
      const d = r ? r.d : (pts.length ? P.distanceTo(pts[0].p) : P.length());
      // khoảng hở nhỏ nhất / tối thiểu (hộp chủ thể + avoid của M5)
      let clr = Infinity, clrName = '';
      if (r) for (const b of r.boxes) {
        box.min.fromArray(b.min); box.max.fromArray(b.max);
        const dist = box.containsPoint(P) ? -box.distanceToPoint(P) : box.distanceToPoint(P);
        const ratio = (box.containsPoint(P) ? 0 : dist) / b.c;
        if (ratio < clr) { clr = ratio; clrName = b.label; }
      }
      // máy nằm trong hộp bao của vật nào (trừ phông/sàn của look, vật camIgnore, vật khai through)
      let inside = '';
      ctx.scene.traverse((o) => {
        if (inside || !o.isMesh || !o.visible || o.userData.lookIgnore || o.userData.camIgnore) return;
        box.setFromObject(o);
        if (box.containsPoint(P) && !(r && r.through.some((t) => t.label === o.name))) inside = o.name || o.type;
      });
      cam.getWorldQuaternion(q);
      rec.frames.push([tl, P.x, P.y, P.z, q.x, q.y, q.z, q.w, cam.fov, d, sx, sy, inF, Number.isFinite(clr) ? clr : -1, r && r.whip ? 1 : 0, r ? r.shot : -1, inside ? 1 : 0]);
      if (inside) (rec.insideNames = rec.insideNames || {})[i] = inside;
      if (clrName) (rec.clrNames = rec.clrNames || {})[i] = clrName;
    }
    out.push(rec);
  }
  return out;
})()`;

// ---------- toán quaternion nhỏ ----------
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qconj = (a) => [-a[0], -a[1], -a[2], a[3]];
function rotVec(q0, q1) {   // vector quay (rad, hệ thế giới) từ q0 sang q1
  let d = qmul(q1, qconj(q0));
  if (d[3] < 0) d = d.map((x) => -x);
  const s = Math.hypot(d[0], d[1], d[2]);
  if (s < 1e-12) return [0, 0, 0];
  const ang = 2 * Math.atan2(s, d[3]);
  return [d[0] / s * ang, d[1] / s * ang, d[2] / s * ang];
}
const len = (a) => Math.hypot(...a);
const sub = (a, b) => a.map((x, k) => x - b[k]);
const R2D = 180 / Math.PI;

function analyze(sc, L) {
  const F = sc.frames, n = F.length, issues = [];
  const P = F.map((f) => [f[1], f[2], f[3]]), Q = F.map((f) => [f[4], f[5], f[6], f[7]]), d = F.map((f) => Math.max(1e-6, f[9]));
  const t = F.map((f) => f[0]);
  const vel = [], ang = [], acc = [], aacc = [], jerk = [], ajerk = [], disp = [], dAng = [];
  for (let i = 0; i < n; i++) {
    if (i === 0) { vel.push(null); ang.push(null); disp.push(0); dAng.push(0); continue; }
    const v = sub(P[i], P[i - 1]).map((x) => x * FPS), w = rotVec(Q[i - 1], Q[i]).map((x) => x * FPS * R2D);
    vel.push(v); ang.push(w); disp.push(len(sub(P[i], P[i - 1])) / d[i]); dAng.push(len(w) / FPS);
  }
  for (let i = 0; i < n; i++) {
    acc.push(i >= 2 ? sub(vel[i], vel[i - 1]).map((x) => x * FPS) : null);
    aacc.push(i >= 2 ? sub(ang[i], ang[i - 1]).map((x) => x * FPS) : null);
  }
  for (let i = 0; i < n; i++) {
    jerk.push(i >= 3 ? len(sub(acc[i], acc[i - 1])) * FPS / d[i] : 0);
    ajerk.push(i >= 3 ? len(sub(aacc[i], aacc[i - 1])) * FPS : 0);
  }
  // miễn: cut có khai báo, whip (±3 khung: sai phân jerk dùng 3 khung trước), 3 khung đầu cảnh
  const whipNear = F.map((f, i) => [-3, -2, -1, 0, 1, 2, 3].some((k) => F[i + k] && F[i + k][14] === 1));
  const exempt = F.map((f, i) => i < L.skip || whipNear[i] || sc.cutTimes.some((c) => Math.abs(t[i] - c) <= (L.skip + 0.5) / FPS));
  const add = (kind, i, val, msg) => {
    let last = null;
    for (let k = issues.length - 1; k >= 0; k--) if (issues[k].kind === kind) { last = issues[k]; break; }
    if (last && last.i1 >= i - 3) { last.i1 = i; last.t1 = t[i]; last.n++; if (val > last.max) last.max = val; return; }
    issues.push({ kind, scene: sc.id, i0: i, i1: i, t0: t[i], t1: t[i], n: 1, max: val, msg });
  };
  // nhảy
  const jumps = new Set();
  for (let i = 1; i < n; i++) {
    if (exempt[i] && i >= L.skip) continue;
    const nb = Math.max(disp[i - 1] || 0, disp[i + 1] || 0, 1e-5), na = Math.max(dAng[i - 1] || 0, dAng[i + 1] || 0, 1e-4);
    if ((disp[i] > L.jumpRel && disp[i] > L.spike * nb) || (dAng[i] > L.jumpAng && dAng[i] > L.spike * na)) {
      jumps.add(i);
      add('nhay', i, Math.max(disp[i] * 100, dAng[i]), `nhảy vị trí ${num(disp[i] * 100, 1)} % khoảng cách, xoay ${num(dAng[i], 2)}° trong 1 khung — không khai cut`);
    }
  }
  // giật
  let jmaxT = 0, jmaxA = 0;
  for (let i = L.skip; i < n; i++) {
    if (exempt[i] || [...jumps].some((j) => Math.abs(j - i) <= 3)) continue;
    jmaxT = Math.max(jmaxT, jerk[i]); jmaxA = Math.max(jmaxA, ajerk[i]);
    if (jerk[i] > L.jerkT) add('giat_t', i, jerk[i], `giật tịnh tiến: jerk ${num(jerk[i], 0)} ×khoảng cách/s³ > ${L.jerkT}`);
    if (ajerk[i] > L.jerkA) add('giat_g', i, ajerk[i], `giật góc: jerk ${num(ajerk[i], 0)} °/s³ > ${L.jerkA}`);
  }
  // đứng chết
  let run = 0, runMax = 0, runStart = 0;
  const flushDead = (endI) => {
    if (run / FPS > L.deadSec) issues.push({ kind: 'dung', scene: sc.id, i0: runStart, i1: endI, t0: t[runStart], t1: t[endI], n: run, max: run / FPS, msg: `đứng chết ${num(run / FPS, 2)} s (> ${L.deadSec} s): máy và chủ thể gần như không chuyển động` });
  };
  for (let i = 1; i < n; i++) {
    const sp = Math.hypot(F[i][10] - F[i - 1][10], F[i][11] - F[i - 1][11]) * FPS;
    const still = len(ang[i]) < L.deadAng && len(vel[i]) / d[i] < L.deadRel && Math.abs(F[i][8] - F[i - 1][8]) * FPS < L.deadFov && !(sp >= L.deadPx);
    if (still) { if (!run) runStart = i; run++; runMax = Math.max(runMax, run); } else { flushDead(i - 1); run = 0; }
  }
  flushDead(n - 1);
  // chủ thể + khoảng hở + trong vật
  let yMin = Infinity, yMax = -Infinity, clrMin = Infinity;
  for (let i = 0; i < n; i++) {
    const f = F[i], x = f[10], y = f[11];
    if (Number.isFinite(y) && f[12]) { yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); }
    if (!whipNear[i] && Number.isFinite(y)) {
      if (!f[12] || x < 0 || x > 1080 || y < 0 || y > 1920) add('ngoai_khung', i, 0, `chủ thể ra khỏi khung (${f[12] ? `x ${Math.round(x)}, y ${Math.round(y)}` : 'sau máy'})`);
      else if (y < L.band[0] || y > L.band[1]) add('ngoai_dai', i, Math.max(L.band[0] - y, y - L.band[1]), `chủ thể ra khỏi dải y ${L.band[0]}–${L.band[1]} (y ${Math.round(y)})`);
    }
    if (f[13] >= 0) { clrMin = Math.min(clrMin, f[13]); if (f[13] < 0.98) add('gan', i, f[13], `máy gần "${sc.clrNames?.[i] || 'chủ thể'}" hơn khoảng cách tối thiểu (${num(f[13] * 100, 0)} % mức tối thiểu)`); }
    if (f[16]) add('trong_vat', i, 0, `máy nằm trong hộp bao của "${sc.insideNames?.[i]}" mà không khai through`);
  }
  let vMax = 0, wMax = 0;
  for (let i = L.skip; i < n; i++) if (!exempt[i] && !jumps.has(i)) { vMax = Math.max(vMax, len(vel[i]) / d[i]); wMax = Math.max(wMax, len(ang[i])); }
  return { issues, stats: { frames: n, vMax, wMax, jerkT: jmaxT, jerkA: jmaxA, deadMax: runMax / FPS, yMin, yMax, clrMin } };
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['only', 'port', 'tj', 'aj'], bool: ['verbose', 'json'], tool: 'qa_motion.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt);
  const L = { ...LIM, jerkT: numOpt(opt, 'tj', LIM.jerkT, { min: 1 }), jerkA: numOpt(opt, 'aj', LIM.jerkA, { min: 1 }) };
  const kit = await openKit({ project: p, port, scale: 1, verbose: !!opt.verbose });
  let data;
  try { data = await kit.ev(SAMPLER, { timeout: 900000 }); } finally { await kit.close(); }
  const rows = [], all = [];
  for (const sc of data) {
    const a = analyze(sc, L);
    all.push(...a.issues);
    rows.push({ id: sc.id, preset: sc.presets.join('+') || (sc.hasConfig ? '?' : '(cảnh tự đặt)'), ...a.stats, issues: a.issues.length, warnings: sc.warnings, through: sc.through });
  }
  // bảng
  const head = ['Cảnh', 'Preset', 'Khung', 'v max ×d/s', 'ω max °/s', 'jerk ×d/s³', 'jerk °/s³', 'đứng max s', 'y chủ thể', 'hở/tối thiểu', 'Lỗi'];
  const body = rows.map((r) => [r.id, r.preset, String(r.frames), num(r.vMax, 2), num(r.wMax, 1), num(r.jerkT, 0), num(r.jerkA, 0), num(r.deadMax, 2),
    Number.isFinite(r.yMin) ? `${Math.round(r.yMin)}–${Math.round(r.yMax)}` : '—', Number.isFinite(r.clrMin) ? `${num(r.clrMin, 1)}×` : '—', r.issues ? String(r.issues) : '0']);
  const wd = head.map((h, k) => Math.max(h.length, ...body.map((b) => b[k].length)));
  say(`QA CHUYỂN ĐỘNG CAMERA · ${p.name}${p.only ? ` · cảnh ${p.only}` : ''} · ${rows.reduce((s, r) => s + r.frames, 0)} khung lấy mẫu (mỗi khung 1/60 s, không chụp ảnh)`);
  say(`Ngưỡng: jerk ${L.jerkT} ×d/s³ · ${L.jerkA} °/s³ · nhảy > ${L.jumpRel * 100} % d hoặc > ${L.jumpAng}°/khung · đứng > ${L.deadSec} s · chủ thể y ${L.band[0]}–${L.band[1]}`);
  say('  ' + head.map((h, k) => h.padEnd(wd[k])).join('  '));
  say('  ' + wd.map((w) => '─'.repeat(w)).join('  '));
  for (const b of body) say('  ' + b.map((c, k) => c.padEnd(wd[k])).join('  '));
  for (const r of rows) for (const w of r.warnings || []) warn(`${r.id}: ${w}`);
  for (const r of rows) if (r.through?.length) say(`  Ghi chú: ${r.id} khai xuyên qua (through): ${r.through.join(', ')}`);
  if (all.length) {
    say(`\nLỖI (${all.length}):`);
    for (const o of all) say(`  TRƯỢT: ${o.scene} ${num(o.t0, 2)}–${num(o.t1, 2)} s (${o.n} khung): ${o.msg}`);
    say('→ Cách sửa: nhảy → khai cut: true ở shot hoặc bỏ đoạn cảnh tự dời máy; giật → ease mềm hơn / shot dài hơn / bỏ preset có biên độ lớn; đứng chết → thêm drift hoặc preset chuyển động; chủ thể ra dải → frameY/fill/target; gần vật → tăng fill hoặc khai through (chỉ dive_through).');
  } else say('\nĐẠT: không giật, không nhảy, không đứng chết, chủ thể trong dải, không chui vào vật.');
  const report = { ok: !all.length, limits: L, scenes: rows, issues: all.map(({ i0, i1, ...o }) => o) };
  if (all.length) report.reason = `${all.length} lỗi chuyển động: ${all[0].scene} ${all[0].msg}`;
  else report.summary = `${rows.length} cảnh, ${rows.reduce((s, r) => s + r.frames, 0)} khung, 0 lỗi`;
  writeReport(p, 'qa_motion', report);
  if (opt.json) say(JSON.stringify(report, null, 2));
  else say(`JSON: ${JSON.stringify({ ok: report.ok, scenes: rows.length, frames: rows.reduce((s, r) => s + r.frames, 0), issues: all.length, kinds: [...new Set(all.map((o) => o.kind))] })}  (đầy đủ: ${rel(path.join(p.workDir, 'reports', `qa_motion${p.only ? '_' + p.only : ''}.json`))})`);
  return all.length ? 8 : 0;
});
