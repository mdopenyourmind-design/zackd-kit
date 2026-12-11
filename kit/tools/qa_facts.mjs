#!/usr/bin/env node
// qa_facts.mjs — CỔNG SỐ LIỆU (M16): mọi con số trên hình phải có mã Fxx trong sổ số liệu đã kiểm chứng.
// Chỉ đọc dữ liệu (project.json + facts.json), không mở trình duyệt, không ghi file (trừ khi có --report).
//
//   node kit/tools/qa_facts.mjs --project <tên> [--json] [--strict] [--report]
//   node kit/tools/qa_facts.mjs <tên>                 (cách viết ngắn, giống các công cụ khác của kit)
//
// Sổ số liệu: projects/<tên>/facts.json = { facts: [{ id: "F01", claim, value, unit, source_url, source_title, checked_on,
//   status: "verified" | "unverified" | "illustrative" }] }   (mẫu: kit/docs/templates/facts.example.json)
// Gắn mã: trường TÙY CHỌN "fact": "F01" (hoặc ["F01", "F02"]) trên phần tử chữ trong project.json:
//   captions (dạng object), titles, labels, counters, compare (cả thẻ, hoặc left.fact / right.fact), steps, alerts.
// Chữ được quét: khối "text" ở gốc project.json (t toàn phim) và "params.text" của từng mục timeline (t cục bộ).
// KHÔNG quét: config.text viết trong scene.js / scene.data.js của cảnh (in dòng GHI CHÚ khi thấy dấu hiệu có chữ ở đó).
//
// Báo:
//   LỖI       MA_KHONG_CO   mã Fxx được gắn nhưng không có trong facts.json
//   LỖI       CHUA_KIEM     fact "unverified" vẫn lên hình
//   LỖI       THIEU_NGUON   fact "verified" lên hình mà thiếu source_url hoặc source_title
//   LỖI       TRANG_THAI    status không thuộc verified | unverified | illustrative;  MA_TRUNG: hai fact cùng id
//   CẢNH BÁO  KHONG_CO_MA   phần tử chữ có con số (kể cả số viết bằng chữ tiếng Đức) mà không gắn mã
//   CẢNH BÁO  LECH_GIA_TRI  số trên hình không khớp "value" của fact được gắn (so sau khi đọc kiểu số Đức)
//   CẢNH BÁO  THIEU_NGAY    fact "verified" thiếu checked_on;  MA_SAI_DANG: id không theo dạng F + số
//   GHI CHÚ   MINH_HOA      fact "illustrative" lên hình (nhắc: lời hoặc chữ phải cho người xem biết đây là ví dụ)
//   GHI CHÚ   KHONG_DUNG    fact có trong sổ mà không phần tử nào dùng
// Dự án chưa có facts.json → in "bỏ qua" và thoát 0 (dự án cũ không bị chặn).
// Mã thoát: 0 đạt (có thể kèm cảnh báo) · 11 có LỖI (hoặc có CẢNH BÁO khi --strict) · 1 sai tham số / project.json hỏng.
import fs from 'fs';
import path from 'path';
import { parseArgs, resolveProject, runMain, writeReport, UserError, say, rel, KIT } from './lib/common.mjs';

export const EXIT_FACTS = 11;
const STATUS = new Set(['verified', 'unverified', 'illustrative']);
const ID_RE = /^F\d{2,}$/;
// Số viết bằng chữ tiếng Đức (từ đứng riêng). Không gồm "ein/eine" (quá hay gặp, thường là mạo từ).
const DE_NUM_WORDS = ['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'zwanzig', 'dreißig',
  'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig', 'hundert', 'tausend', 'million', 'millionen', 'milliarde',
  'milliarden', 'billion', 'billionen', 'prozent', 'dutzend', 'doppelt', 'dreifach', 'zehnfach', 'hälfte', 'drittel', 'viertel'];
const WORD_RE = new RegExp(`(?<![\\p{L}])(${DE_NUM_WORDS.join('|')})(?![\\p{L}])`, 'giu');
const DIGIT_RE = /[−-]?\d+(?:[.,   ]\d+)*/g;

// đọc số kiểu Đức: "1.000" / "1 000" = nghìn, "37,5" = thập phân; "37.5" (không đủ 3 chữ số sau dấu chấm) = thập phân
export function parseDE(s) {
  let t = String(s).replace(/−/g, '-').replace(/[   ]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = Number(t);
  return Number.isFinite(v) ? v : null;
}
const clean = (s) => String(s ?? '').replace(/\{n\}/g, ' ').replace(/[*~]/g, '');
function numbersIn(s) {
  const txt = clean(s);
  const digits = [...txt.matchAll(DIGIT_RE)].map((m) => m[0].trim()).filter(Boolean);
  const words = [...txt.matchAll(WORD_RE)].map((m) => m[0]);
  return { digits, words };
}
const factList = (f) => (f == null ? [] : (Array.isArray(f) ? f : [f]).map((x) => String(x).trim()).filter(Boolean));

// Gom mọi phần tử chữ của một khối text → [{ kind, idx, t, texts: [chuỗi], values: [số], facts: [mã], hintArray }]
function collect(text, scope) {
  const out = [];
  if (!text || typeof text !== 'object') return out;
  const add = (kind, idx, el, texts, values, facts, extra = {}) => out.push({ scope, kind, idx, t: el?.t0 ?? (Array.isArray(el) ? el[1] : null), texts, values, facts, ...extra });
  (text.captions || []).forEach((c, i) => {
    if (Array.isArray(c)) add('captions', i, c, [c[0]], [], [], { arrayForm: true });
    else if (typeof c === 'string') add('captions', i, {}, [c], [], [], { arrayForm: true });
    else if (c && typeof c === 'object') add('captions', i, c, [c.text ?? (c.words || []).map((w) => w.w ?? w.word ?? '').join(' ')], [], factList(c.fact));
  });
  (text.titles || []).forEach((x, i) => add('titles', i, x, [x.text, x.kicker], Array.isArray(x.count) ? [x.count[1]] : [], factList(x.fact)));
  (text.labels || []).forEach((x, i) => add('labels', i, x, [x.text], [], factList(x.fact)));
  (text.counters || []).forEach((x, i) => {
    const vals = [x.to ?? x.value]; if (Number(x.from) && Number(x.from) !== Number(x.to ?? x.value)) vals.push(x.from);
    add('counters', i, x, [x.label], vals.filter((v) => v != null), factList(x.fact));
  });
  (text.compare || []).forEach((x, i) => {
    const whole = factList(x.fact);
    for (const side of ['left', 'right']) {
      const s = x[side]; if (!s) continue;
      const vals = [s.value]; if (Number(s.from)) vals.push(s.from);
      add('compare', i, x, [s.label, s.note], vals.filter((v) => v != null), [...whole, ...factList(s.fact)], { side });
    }
  });
  (text.steps || []).forEach((x, i) => add('steps', i, x, [x.prefix, ...(x.items || []).map((it) => (typeof it === 'string' ? it : it?.text))], [], factList(x.fact)));
  (text.alerts || []).forEach((x, i) => add('alerts', i, x, [x.text], [], factList(x.fact)));
  return out;
}

// cảnh có viết chữ trong mã (config.text) không? — chỉ để in ghi chú, không quét
function sceneHasCodeText(it, projDir) {
  const s = String(it.scene ?? '');
  const file = s.endsWith('.js') || s.includes('/') ? path.resolve(projDir, s) : path.join(KIT, 'scenes', s, 'scene.js');
  for (const f of [file, path.join(path.dirname(file), 'scene.data.js')]) {
    try { const src = fs.readFileSync(f, 'utf8'); if (/\b(captions|counters|compare|titles|labels|alerts)\s*:/.test(src)) return rel(f); } catch { /* không có file */ }
  }
  return null;
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['project'], bool: ['json', 'strict', 'report'], tool: 'qa_facts.mjs' });
  const name = opt.project || pos[0];
  if (!name) throw new UserError('Thiếu tên dự án.', 'Ví dụ: node kit/tools/qa_facts.mjs --project _factstest');
  const p = resolveProject(name);
  const items = p.json.timeline || p.json.scenes;
  const factsFile = path.join(p.dir, 'facts.json');

  // phần tử chữ
  const els = [...collect(p.json.text, { where: 'text (gốc, t toàn phim)', local: false })];
  const codeText = [];
  items.forEach((it, i) => {
    const id = String(it.id ?? it.scene ?? i);
    els.push(...collect(it.params?.text, { where: `timeline[${i}] "${id}" params.text (t cục bộ)`, local: true, scene: id }));
    const f = sceneHasCodeText(it, p.dir); if (f && !codeText.includes(f)) codeText.push(f);
  });
  for (const e of els) { const n = e.texts.map(numbersIn); e.digits = n.flatMap((x) => x.digits); e.words = n.flatMap((x) => x.words); e.numeric = e.values.length > 0 || e.digits.length > 0 || e.words.length > 0; }
  const numericCount = els.filter((e) => e.numeric).length;

  if (!fs.existsSync(factsFile)) {
    const msg = `bỏ qua: ${rel(p.dir)} chưa có facts.json (${els.length} phần tử chữ, ${numericCount} phần tử có số — không kiểm).`;
    if (opt.json) console.log(JSON.stringify({ ok: true, skipped: true, project: p.name, elements: els.length, numeric: numericCount, summary: msg }, null, 2));
    else {
      say(`QA SỐ LIỆU — ${p.name}`); say(msg);
      if (codeText.length) say(`Ghi chú: có chữ khai trong mã cảnh (không quét): ${codeText.join(', ')}`);
      say('→ Muốn kiểm: chép kit/docs/templates/facts.example.json thành facts.json của dự án, gắn "fact": "Fxx" lên phần tử chữ có số.');
    }
    if (opt.report) writeReport(p, 'qa_facts', { ok: true, skipped: true, summary: 'bỏ qua (chưa có facts.json)' });
    return 0;
  }

  const errors = [], warnings = [], notes = [];
  const push = (arr, code, where, msg, hint = '') => arr.push({ code, where, msg, ...(hint ? { hint } : {}) });
  let reg;
  try { reg = JSON.parse(fs.readFileSync(factsFile, 'utf8')); }
  catch (e) { throw new UserError(`facts.json của "${p.name}" không đọc được: ${e.message}`, 'Sửa lỗi cú pháp JSON (dấu phẩy thừa, thiếu ngoặc…).', EXIT_FACTS); }
  const list = Array.isArray(reg) ? reg : reg?.facts;
  if (!Array.isArray(list)) throw new UserError('facts.json phải có dạng { "facts": [ … ] }.', 'Xem mẫu kit/docs/templates/facts.example.json', EXIT_FACTS);

  const byId = new Map();
  list.forEach((f, i) => {
    const id = String(f?.id ?? '').trim(), w = `facts.json #${i} (${id || 'không id'})`;
    if (!id) { push(errors, 'TRANG_THAI', w, 'fact thiếu id'); return; }
    if (byId.has(id)) push(errors, 'MA_TRUNG', w, `id ${id} xuất hiện hai lần`, 'Mỗi fact một id riêng.');
    if (!ID_RE.test(id)) push(warnings, 'MA_SAI_DANG', w, `id "${id}" không theo dạng F01, F02…`);
    if (!STATUS.has(f.status)) push(errors, 'TRANG_THAI', w, `status "${f.status ?? ''}" không hợp lệ`, 'Chỉ dùng verified | unverified | illustrative.');
    byId.set(id, { ...f, id, used: [] });
  });

  for (const e of els) {
    const loc = `${e.scope.where} · ${e.kind}[${e.idx}]${e.side ? '.' + e.side : ''}${e.t != null ? ` @${e.t} s` : ''}`;
    const shown = [...e.values.map((v) => String(v)), ...e.digits, ...e.words];
    if (e.numeric && !e.facts.length) {
      const what = e.digits.length || e.values.length ? `số ${[...e.values, ...e.digits].join(', ')}` : `số viết bằng chữ "${e.words.join(', ')}"`;
      push(warnings, 'KHONG_CO_MA', loc, `${what} không gắn mã Fxx`, e.arrayForm ? 'Đổi câu sang dạng { "text", "t0", "t1", "fact": "Fxx" } rồi gắn mã.' : 'Thêm "fact": "Fxx" và khai fact đó trong facts.json.');
    }
    for (const code of e.facts) {
      const f = byId.get(code);
      if (!f) { push(errors, 'MA_KHONG_CO', loc, `mã ${code} không có trong facts.json`, 'Thêm fact vào facts.json hoặc sửa mã.'); continue; }
      f.used.push(loc);
      if (f.status === 'unverified') push(errors, 'CHUA_KIEM', loc, `${code} còn "unverified" mà vẫn lên hình (${shown.join(', ') || 'chữ'})`, 'Kiểm chứng (đủ nguồn) rồi đổi sang verified, hoặc bỏ khỏi hình.');
      if (f.status === 'illustrative') push(notes, 'MINH_HOA', loc, `${code} là số minh hoạ — lời hoặc chữ phải cho người xem biết đây là ví dụ`);
    }
    // so giá trị khi phần tử chỉ gắn MỘT mã và fact có value là số
    if (e.facts.length === 1 && byId.has(e.facts[0])) {
      const fv = Number(byId.get(e.facts[0]).value);
      const nums = [...e.values.map(Number), ...e.digits.map(parseDE)].filter((v) => Number.isFinite(v));
      if (Number.isFinite(fv) && nums.length && !nums.some((v) => Math.abs(v - fv) <= 1e-9 * Math.max(1, Math.abs(fv)))) {
        push(warnings, 'LECH_GIA_TRI', loc, `trên hình ${nums.join(' / ')}, ${e.facts[0]}.value = ${fv}`, 'Sửa số trên hình hoặc value trong facts.json (đổi đơn vị thì ghi rõ trong claim).');
      }
    }
  }
  for (const f of byId.values()) {
    const w = `facts.json ${f.id}`;
    if (f.status === 'verified') {
      const miss = ['source_url', 'source_title'].filter((k) => !String(f[k] ?? '').trim());
      if (miss.length) push(f.used.length ? errors : warnings, 'THIEU_NGUON', w, `fact "verified" thiếu ${miss.join(' và ')}${f.used.length ? ' mà đang lên hình' : ' (chưa dùng)'}`, 'Ghi nguồn gốc (trang, tên tài liệu) hoặc hạ xuống unverified.');
      if (!String(f.checked_on ?? '').trim()) push(warnings, 'THIEU_NGAY', w, 'thiếu checked_on (ngày kiểm)');
    }
    if (!f.used.length) push(notes, 'KHONG_DUNG', w, `${f.id} (${f.status}) không phần tử chữ nào dùng`);
  }
  for (const f of codeText) push(notes, 'CHU_TRONG_MA', f, 'cảnh này có khai chữ trong mã cảnh (config.text) — qa_facts KHÔNG quét chỗ đó; kiểm tay hoặc chuyển chữ sang params.text');

  const fail = errors.length > 0 || (opt.strict && warnings.length > 0);
  const summary = `${els.length} phần tử chữ (${numericCount} có số) · ${byId.size} fact · ${errors.length} lỗi · ${warnings.length} cảnh báo`;
  const report = { ok: !fail, project: p.name, facts: rel(factsFile), elements: els.length, numeric: numericCount, errors, warnings, notes, summary,
    ...(fail ? { reason: errors.length ? `${errors.length} lỗi số liệu (${[...new Set(errors.map((x) => x.code))].join(', ')})` : `${warnings.length} cảnh báo (--strict)` } : {}) };
  if (opt.report) writeReport(p, 'qa_facts', report);
  if (opt.json) { console.log(JSON.stringify(report, null, 2)); return fail ? EXIT_FACTS : 0; }

  say(`QA SỐ LIỆU — ${p.name} · ${rel(factsFile)}`);
  const show = (title, arr) => { if (!arr.length) return; say(`\n${title} (${arr.length})`); for (const x of arr) { say(`  [${x.code}] ${x.where}: ${x.msg}`); if (x.hint) say(`      → ${x.hint}`); } };
  show('LỖI', errors); show('CẢNH BÁO', warnings); show('GHI CHÚ', notes);
  say(`\n${fail ? 'TRƯỢT' : 'ĐẠT'} — ${summary}${opt.strict ? ' (--strict: cảnh báo cũng chặn)' : ''}`);
  return fail ? EXIT_FACTS : 0;
});
