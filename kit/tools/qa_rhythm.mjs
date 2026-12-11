#!/usr/bin/env node
// qa_rhythm.mjs — CỔNG NHỊP (M16): chỉ đọc dữ liệu project.json (+ độ dài cảnh khai trong scene.js), KHÔNG mở trình duyệt.
//
//   node kit/tools/qa_rhythm.mjs --project <tên> [--json] [--strict] [--report]
//   node kit/tools/qa_rhythm.mjs <tên>
//
// "Đoạn hình" (shot) = khoảng giữa hai lần đổi hình khai trong dữ liệu:
//   - ranh giới mục timeline (cut / dip: tại start của mục sau; dissolve: giữa cửa sổ hòa hình),
//   - ranh giới shot camera trong params.camera.shots của một mục (shot có "cut": true = cắt; không có = nối máy liền).
// Không thấy: shot khai trong config.camera của scene.js, chuyển động bên trong cảnh không có mốc t0/t1 trong params.
// Phép đo (ngưỡng ở bảng THRESHOLDS ngay dưới):
//   R1 số lần đổi đoạn hình / phút ngoài khoảng                                      CẢNH BÁO
//   R2 hai đoạn kề nhau dài gần bằng nhau (dài / ngắn ≤ pairEqualRatio)               CẢNH BÁO
//   R3 ba đoạn liên tiếp gần bằng nhau (dài nhất / ngắn nhất ≤ tripleEqualRatio)      CẢNH BÁO
//   R4 trong hookWindow giây đầu có quãng không thay đổi hình > hookGapWarn / > hookGapFail   CẢNH BÁO / LỖI
//      "thay đổi hình" = ranh giới đoạn, mốc của preset camera (hook_snap 0,4 s, dive_through −0,8 s…), tiêu đề / nhãn /
//      thẻ số / so sánh / bước / cảnh báo hiện hoặc tắt (thẻ đếm tính liên tục khi đang đếm), fx t0/t1, mọi mốc t0/t1/t
//      khác trong params, và mốc khai tay ở project.json "qa": { "rhythm": { "events": [giây toàn phim, …] } } cho chuyển động
//      viết trong scene.js mà dữ liệu không thấy. Phụ đề KHÔNG tính (phụ đề theo lời, không phải hình).
//   R5 đoạn ngắn hơn shotMinWarn hoặc dài hơn shotMaxWarn                              CẢNH BÁO
// Dự án chỉ có một đoạn hình → in "một shot" và thoát 0.
// Mã thoát: 0 không có LỖI (cảnh báo vẫn in) · 12 có LỖI (hoặc có CẢNH BÁO khi --strict) · 1 sai tham số / không biết độ dài cảnh.
import fs from 'fs';
import path from 'path';
import { parseArgs, resolveProject, runMain, writeReport, UserError, say, rel, num, KIT } from './lib/common.mjs';

// ── NGƯỠNG: GIÁ TRỊ KHỞI ĐIỂM, CHƯA HIỆU CHỈNH trên video thật của kênh ─────────────────────────────────────────────
// Leader chỉnh sau khi có số giữ chân thật. Ghi đè từng khóa cho một dự án: project.json → "qa": { "rhythm": { "hookGapWarn": 1.2 } }.
export const THRESHOLDS = Object.freeze({
  cutsPerMinLow: 6,       // STYLE_BIBLE §8: 5–8 đoạn hình trong 28–40 s ≈ 7–17 lần đổi / phút → dưới 6 là chậm
  cutsPerMinHigh: 24,     // trên 24 lần / phút (đoạn TB < 2,5 s) là dồn dập so với khung kể chuyện của kit
  pairEqualRatio: 1.10,   // hai đoạn kề nhau: dài / ngắn ≤ 1,10 → "gần bằng nhau" (nhịp đều, dễ chán)
  tripleEqualRatio: 1.20, // ba đoạn liền: dài nhất / ngắn nhất ≤ 1,20 (theo cổng S4 của kit Kurzgesagt, research RHYTHM_STUDY)
  hookWindow: 3.0,        // số giây đầu phim được soi ở R4
  hookGapWarn: 1.5,       // SHORTS_GUIDE kit Kurzgesagt: "một thay đổi hình mỗi ≤ 1,5 s"
  hookGapFail: 2.5,       // đứng hình > 2,5 s trong 3 s đầu = hook chết
  shotMinWarn: 0.5,       // STYLE_BIBLE §8: cắt thẳng chỉ khi liệt kê nhanh 0,5–0,7 s
  shotMaxWarn: 6.0,       // STYLE_BIBLE §8: 2,5–6 s mỗi đoạn hình
});
export const EXIT_RHYTHM = 12;

const r2 = (v) => Math.round(v * 100) / 100;

async function loadKitData() {
  // đọc mặc định chuyển cảnh và preset camera từ chính kit (thuần JS); hỏng thì dùng số dự phòng, không chặn
  let TR = { dipDur: 0.27, dissolveDur: 0.5 }, PRESETS = {};
  try { TR = (await import('../core/tokens.js')).TRANSITION || TR; } catch { /* dùng dự phòng */ }
  try { PRESETS = (await import('../camera/presets.js')).PRESETS || {}; } catch { /* không có mốc preset */ }
  return { TR, PRESETS };
}

function normTransition(tr, TR) {
  if (tr == null || tr === '' || tr === 'cut') return { type: 'cut', dur: 0 };
  const o = typeof tr === 'string' ? { type: tr } : { ...tr };
  let type = String(o.type || 'cut').toLowerCase();
  if (['dip-to-black', 'diptoblack', 'dip_to_black', 'fade'].includes(type)) type = 'dip';
  if (['crossfade', 'mix'].includes(type)) type = 'dissolve';
  if (type === 'dissolve') return { type, dur: Math.max(0, o.dur ?? TR.dissolveDur) };
  if (type === 'dip') return { type, dur: Math.max(0, o.dur ?? TR.dipDur) };
  return { type: 'cut', dur: 0 };
}

// độ dài mục timeline: it.dur, nếu thiếu thì đọc "export const duration = N" của scene.js (hoặc DATA.duration ở scene.data.js)
function itemDur(it, projDir) {
  if (Number(it.dur) > 0) return Number(it.dur);
  const s = String(it.scene ?? '');
  const file = s.endsWith('.js') || s.includes('/') ? path.resolve(projDir, s) : path.join(KIT, 'scenes', s, 'scene.js');
  let src = '';
  try { src = fs.readFileSync(file, 'utf8'); } catch { return { missing: rel(file) }; }
  const m = src.match(/export\s+const\s+duration\s*=\s*([0-9.]+)/);
  if (m) return Number(m[1]);
  if (/export\s+const\s+duration\s*=\s*DATA\.duration/.test(src)) {
    try { const d = fs.readFileSync(path.join(path.dirname(file), 'scene.data.js'), 'utf8').match(/\bduration\s*:\s*([0-9.]+)/); if (d) return Number(d[1]); } catch { /* không có */ }
  }
  return { missing: rel(file) };
}

function cameraShots(cam) {
  if (cam == null || cam === false) return null;
  if (typeof cam === 'string') return [{ preset: cam }];
  if (Array.isArray(cam.shots)) return cam.shots;
  if (typeof cam === 'object' && (cam.preset || cam.from || cam.to || cam.keys)) return [cam];
  return null;
}

// thu mốc "thay đổi hình" trong một khối params/text → điểm (giây cục bộ) và đoạn liên tục [a, b]
function textEvents(text, pts, spans) {
  if (!text || typeof text !== 'object') return;
  const both = (x) => { if (Number.isFinite(+x?.t0)) pts.push(+x.t0); if (Number.isFinite(+x?.t1)) pts.push(+x.t1); };
  for (const k of ['titles', 'labels', 'alerts']) (text[k] || []).forEach(both);
  (text.alerts || []).forEach((x) => { if (Number.isFinite(+x.t0) && Number.isFinite(+x.t1)) spans.push([+x.t0, +x.t1]); });   // viền nhịp liên tục
  (text.counters || []).forEach((x) => { both(x); if (Number.isFinite(+x.t0)) spans.push([+x.t0, +x.t0 + (Number(x.dur) || 0.8)]); });
  (text.compare || []).forEach((x) => { both(x); if (Number.isFinite(+x.t0)) spans.push([+x.t0, +x.t0 + 1.0]); });
  (text.steps || []).forEach((x) => { both(x); (x.items || []).forEach((it) => { if (Number.isFinite(+it?.t)) pts.push(+it.t); }); });
}
function deepTimes(o, pts, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 8) return;
  if (Array.isArray(o)) { o.forEach((x) => deepTimes(x, pts, depth + 1)); return; }
  for (const [k, v] of Object.entries(o)) {
    if (k === 'text' || k === 'camera') continue;
    if ((k === 't0' || k === 't1' || k === 't') && Number.isFinite(+v) && typeof v !== 'boolean') pts.push(+v);
    else if (v && typeof v === 'object') deepTimes(v, pts, depth + 1);
  }
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['project'], bool: ['json', 'strict', 'report'], tool: 'qa_rhythm.mjs' });
  const name = opt.project || pos[0];
  if (!name) throw new UserError('Thiếu tên dự án.', 'Ví dụ: node kit/tools/qa_rhythm.mjs --project _camtest');
  const p = resolveProject(name);
  const TH = { ...THRESHOLDS, ...(p.json.qa?.rhythm || {}) };
  const { TR, PRESETS } = await loadKitData();
  const items = p.json.timeline || p.json.scenes;

  // 1. dựng timeline như core/timeline.js
  const entries = []; let prevEnd = 0;
  items.forEach((it, i) => {
    const d = itemDur(it, p.dir);
    if (typeof d !== 'number') throw new UserError(`Không biết độ dài mục timeline #${i} "${it.id ?? it.scene}" (không có "dur", không đọc được duration trong ${d.missing}).`, 'Thêm "dur": <giây> vào mục đó trong project.json.');
    let tr = normTransition(it.transition, TR); if (i === 0) tr = { type: 'cut', dur: 0 };
    const start = it.start != null ? Number(it.start) : tr.type === 'dissolve' ? prevEnd - tr.dur : prevEnd;
    entries.push({ i, id: String(it.id ?? it.scene ?? i), it, start, dur: d, end: start + d, offset: Number(it.offset) || 0, tr });
    prevEnd = start + d;
  });
  const D = entries.reduce((m, e) => Math.max(m, e.end), 0);

  // 2. ranh giới đoạn hình
  const bounds = [];   // { t, kind: 'cắt' | 'dip' | 'dissolve' | 'cắt (camera)' | 'nối máy', at }
  const segInfo = [];  // mô tả từng đoạn (để in): { t0, item, preset }
  const pts = [0], spans = [];
  for (const e of entries) {
    const visibleFrom = e.i === 0 ? 0 : e.tr.type === 'dissolve' ? e.start + e.tr.dur / 2 : e.start;
    if (e.i > 0) bounds.push({ t: visibleFrom, kind: e.tr.type === 'cut' ? 'cắt' : e.tr.type, at: e.id });
    const g = (tl) => e.start + (tl - e.offset);   // t cục bộ → t phim
    const shots = cameraShots(e.it.params?.camera);
    let presetFirst = shots?.[0]?.preset || (typeof e.it.params?.camera === 'string' ? e.it.params.camera : null);
    segInfo.push({ t0: visibleFrom, item: e.id, preset: presetFirst || '—' });
    if (shots) {
      let prevT1 = e.offset;
      shots.forEach((s, k) => {
        const t0 = Number.isFinite(+s.t0) ? +s.t0 : prevT1;
        const next = shots[k + 1];
        const t1 = Number.isFinite(+s.t1) ? +s.t1 : Number.isFinite(+s.dur) ? t0 + +s.dur : next && Number.isFinite(+next.t0) ? +next.t0 : e.offset + e.dur;
        prevT1 = t1;
        const gs = g(t0), ge = Math.min(g(t1), e.end);
        if (k > 0 && gs > visibleFrom + 1e-6 && gs < e.end - 1e-6) {
          bounds.push({ t: gs, kind: s.cut ? 'cắt (camera)' : 'nối máy', at: `${e.id} · shot ${k}` });
          segInfo.push({ t0: gs, item: e.id, preset: s.preset || 'custom' });
        }
        const P = PRESETS[s.preset];
        for (const key of P?.keys || []) {
          if (Number.isFinite(key.s)) pts.push(key.s >= 0 ? gs + key.s : ge + key.s);
          else if (Number.isFinite(key.at) && key.at > 0 && key.at < 1) pts.push(gs + key.at * (ge - gs));
        }
      });
    }
    // sự kiện hình trong params của mục (t cục bộ)
    const lp = [], ls = [];
    textEvents(e.it.params?.text, lp, ls);
    deepTimes({ ...(e.it.params || {}) }, lp);
    for (const t of lp) pts.push(g(t));
    for (const [a, b] of ls) spans.push([g(a), g(b)]);
  }
  textEvents(p.json.text, pts, spans);   // khối text gốc: t toàn phim
  // mốc thay đổi hình bên trong cảnh mà dữ liệu không thấy (giây toàn phim), khai tay: "qa": { "rhythm": { "events": [0.8, 1.6] } }
  const declared = (Array.isArray(TH.events) ? TH.events : []).map(Number).filter(Number.isFinite);
  pts.push(...declared);
  bounds.sort((a, b) => a.t - b.t);
  for (const b of bounds) pts.push(b.t);

  // đoạn hình = giữa hai ranh giới liên tiếp
  const edges = [0, ...bounds.map((b) => b.t), D];
  const segs = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    const info = segInfo.filter((s) => s.t0 <= edges[k] + 1e-6).at(-1) || {};
    segs.push({ n: k + 1, t0: edges[k], t1: edges[k + 1], len: edges[k + 1] - edges[k], item: info.item, preset: info.preset, inBy: k === 0 ? 'mở phim' : bounds[k - 1].kind });
  }

  const head = `QA NHỊP — ${p.name} · ${num(D, 2)} s · ${segs.length} đoạn hình`;
  if (segs.length <= 1) {
    const msg = 'một shot — không đo nhịp cắt (dự án chỉ có một đoạn hình khai trong project.json).';
    if (opt.json) console.log(JSON.stringify({ ok: true, project: p.name, duration: r2(D), shots: 1, summary: msg }, null, 2));
    else { say(head); say(msg); }
    if (opt.report) writeReport(p, 'qa_rhythm', { ok: true, summary: 'một shot' });
    return 0;
  }

  // 3. phép đo
  const issues = [];
  const add = (gate, level, msg, t = null) => issues.push({ gate, level, msg, t: t == null ? null : r2(t) });
  const cpm = bounds.length / (D / 60), hard = bounds.filter((b) => b.kind !== 'nối máy').length;
  if (cpm < TH.cutsPerMinLow) add('R1', 'CẢNH BÁO', `${num(cpm, 1)} lần đổi đoạn hình / phút < ${TH.cutsPerMinLow} (nhịp chậm)`);
  else if (cpm > TH.cutsPerMinHigh) add('R1', 'CẢNH BÁO', `${num(cpm, 1)} lần đổi đoạn hình / phút > ${TH.cutsPerMinHigh} (dồn dập)`);
  for (let k = 1; k < segs.length; k++) {
    const a = segs[k - 1], b = segs[k], ratio = Math.max(a.len, b.len) / Math.max(1e-6, Math.min(a.len, b.len));
    if (ratio <= TH.pairEqualRatio) add('R2', 'CẢNH BÁO', `đoạn ${a.n} (${num(a.len, 2)} s) và đoạn ${b.n} (${num(b.len, 2)} s) gần bằng nhau (tỉ lệ ${num(ratio, 2)} ≤ ${num(TH.pairEqualRatio, 2)})`, b.t0);
  }
  for (let k = 2; k < segs.length; k++) {
    const three = segs.slice(k - 2, k + 1).map((s) => s.len), ratio = Math.max(...three) / Math.max(1e-6, Math.min(...three));
    if (ratio <= TH.tripleEqualRatio) add('R3', 'CẢNH BÁO', `ba đoạn liền ${k - 1}, ${k}, ${k + 1} gần bằng nhau (${three.map((x) => num(x, 2)).join(' / ')} s; tỉ lệ ${num(ratio, 2)} ≤ ${num(TH.tripleEqualRatio, 2)})`, segs[k - 2].t0);
  }
  // R4 — quãng không thay đổi hình trong hookWindow giây đầu
  const W = Math.min(TH.hookWindow, D);
  const marks = [...new Set(pts.filter((t) => t >= -1e-6 && t <= W + 1e-6).map((t) => r2(Math.max(0, t))))].sort((a, b) => a - b);
  const cover = spans.map(([a, b]) => [Math.max(0, a), Math.min(W, b)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let maxGap = 0, gapAt = 0, cur = 0;
  const walk = [...marks.map((t) => [t, t]), ...cover].sort((x, y) => x[0] - y[0]);
  for (const [a, b] of walk) { if (a - cur > maxGap) { maxGap = a - cur; gapAt = cur; } cur = Math.max(cur, b); }
  if (W - cur > maxGap) { maxGap = W - cur; gapAt = cur; }
  if (maxGap > TH.hookGapFail) add('R4', 'LỖI', `${num(maxGap, 2)} s không có thay đổi hình từ ${num(gapAt, 2)} s (trong ${num(W, 1)} s đầu; > ${num(TH.hookGapFail, 1)} s)`, gapAt);
  else if (maxGap > TH.hookGapWarn) add('R4', 'CẢNH BÁO', `${num(maxGap, 2)} s không có thay đổi hình từ ${num(gapAt, 2)} s (trong ${num(W, 1)} s đầu; > ${num(TH.hookGapWarn, 1)} s)`, gapAt);
  for (const s of segs) {
    if (s.len < TH.shotMinWarn) add('R5', 'CẢNH BÁO', `đoạn ${s.n} chỉ ${num(s.len, 2)} s (< ${num(TH.shotMinWarn, 1)} s)`, s.t0);
    else if (s.len > TH.shotMaxWarn) add('R5', 'CẢNH BÁO', `đoạn ${s.n} dài ${num(s.len, 2)} s (> ${num(TH.shotMaxWarn, 1)} s)`, s.t0);
  }

  const fails = issues.filter((x) => x.level === 'LỖI').length, warns = issues.length - fails;
  const fail = fails > 0 || (opt.strict && warns > 0);
  const summary = `${segs.length} đoạn · ${num(cpm, 1)} lần đổi / phút (${hard} cắt / chuyển cảnh, ${bounds.length - hard} nối máy) · quãng không đổi hình dài nhất trong ${num(W, 1)} s đầu ${num(maxGap, 2)} s · ${fails} lỗi · ${warns} cảnh báo`;
  const report = { ok: !fail, project: p.name, duration: r2(D), thresholds: TH, cutsPerMin: r2(cpm), hookMaxGap: r2(maxGap), hookMarks: marks,
    shots: segs.map((s) => ({ ...s, t0: r2(s.t0), t1: r2(s.t1), len: r2(s.len) })), issues, summary,
    ...(fail ? { reason: fails ? issues.filter((x) => x.level === 'LỖI').map((x) => `${x.gate}: ${x.msg}`).join('; ') : `${warns} cảnh báo nhịp (--strict)` } : {}) };
  if (opt.report) writeReport(p, 'qa_rhythm', report);
  if (opt.json) { console.log(JSON.stringify(report, null, 2)); return fail ? EXIT_RHYTHM : 0; }

  say(head);
  say('  #  bắt đầu  kết thúc   dài   vào bằng       mục timeline / preset');
  for (const s of segs) say(`${String(s.n).padStart(3)}  ${num(s.t0, 2).padStart(7)}  ${num(s.t1, 2).padStart(8)}  ${num(s.len, 2).padStart(5)}   ${s.inBy.padEnd(13)}  ${s.item} · ${s.preset}`);
  say(`Mốc thay đổi hình trong ${num(W, 1)} s đầu: ${marks.map((t) => num(t, 2)).join(' · ') || '—'}${cover.length ? ` · liên tục: ${cover.map(([a, b]) => `${num(a, 2)}–${num(b, 2)}`).join(', ')}` : ''}`);
  if (issues.length) { say(''); for (const x of issues) say(`  [${x.gate}] ${x.level}${x.t != null ? ` @${num(x.t, 2)} s` : ''}: ${x.msg}`); }
  say(`\n${fail ? 'TRƯỢT' : 'ĐẠT'} — ${summary}`);
  say('Ngưỡng là giá trị khởi điểm (bảng THRESHOLDS đầu file), chưa hiệu chỉnh trên video thật.');
  if (issues.some((x) => x.gate === 'R4')) say('R4 chỉ thấy mốc khai trong project.json: chuyển động viết trong scene.js không được tính → có thể báo oan. Khai mốc đó ở "qa": { "rhythm": { "events": [giây, …] } }.');
  return fail ? EXIT_RHYTHM : 0;
});
