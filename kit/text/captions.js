// captions.js — DỮ LIỆU phụ đề (thuần, chạy cả trình duyệt lẫn node; không DOM, không đồng hồ, không ngẫu nhiên).
//   normalizeCaptions(list)  → câu chuẩn [{ t0, t1, words:[{ w, t0, t1, key? }] }]
//   fromVoice(json)          → câu chuẩn từ voice.json của module giọng (mốc câu, có thể có mốc từng từ)
//   chunkCards(entries, opt) → thẻ karaoke 2–3 từ, ≤ 18 ký tự (đo bề rộng nếu có hàm measure)
//   toSRT(entries | cards)   → chuỗi .srt
// Dạng vào của một câu (đều được):
//   { t0, t1, words: [{ w, t0?, t1?, key?: true | 'accentKey' | 'accentKey2' }] }   (từ thiếu mốc → chia theo ký tự)
//   { text: 'Eine *Schwarzpulver-Delle* ohne ~Loch~', t0, t1, keys?: ['Delle'] | { Delle: 'accentKey2' } }
//   ['Eine *Delle* ohne Loch', 1.2, 3.4]
// Đánh dấu từ khóa trong text: *từ* → accentKey (vàng), ~từ~ → accentKey2 (hồng); có thể bao nhiều từ liền nhau.
// Thời gian: giây. Mọi chuỗi được chuẩn hóa NFC (dấu tiếng Việt dựng sẵn, không tổ hợp rời).

export const KEYS = Object.freeze(['accentKey', 'accentKey2']);
export const SENT_END = /[.!?…]["»«”“’)\]]*$/;
export const SOFT_END = /[,;:—–]["»«”“’)\]]*$/;
const PUNCT = /^[("„»«“‚'‘\[]+|[.,!?;:…"«»“”’)\]\-–—]+$/g;

export const nfc = (s) => String(s ?? '').normalize('NFC');
export const glyphLen = (s) => Array.from(String(s)).length;
export const bare = (w) => nfc(w).replace(PUNCT, '').toLowerCase();
const num = (...v) => { for (const x of v) { const n = Number(x); if (x != null && x !== '' && Number.isFinite(n)) return n; } return undefined; };
const keyName = (k) => (k === true || k === 1 || k === 'key' || k === 'accentKey' ? 'accentKey' : k === 2 || k === 'key2' || k === 'accentKey2' ? 'accentKey2' : undefined);

// Tách từ CHỈ ở dấu cách / tab / xuống dòng: giữ U+00A0 và U+202F bên trong token ("50 %" là MỘT từ).
// (\s của JavaScript khớp cả U+00A0 / U+202F nên không dùng.)
export const WORD_SPLIT = /[ \t\r\n]+/;

// Viết hoa kiểu Đức cho tiêu đề / nhãn bước: ß → ẞ (U+1E9E) TRƯỚC toUpperCase (toUpperCase trần cho "SS");
// giữ µ (U+00B5, toUpperCase sẽ thành chữ Hy Lạp Μ) và đơn vị sau khoảng trắng hẹp U+202F / U+00A0 nguyên dạng.
export function upperDE(s) {
  return nfc(s).split(/([\u00A0\u202F][^ \t\r\n]+)/).map((part, i) => (i % 2 ? part : Array.from(part).map((c) => (c === 'ß' ? '\u1E9E' : c === '\u00B5' ? c : c.toUpperCase())).join(''))).join('');
}

// Kiểm quy tắc chữ tiếng Đức trên một chuỗi → [{ code, msg }] (không sửa dữ liệu).
const UNIT = String.raw`(?:%|‰|°[CF]|[µnmck]m\b|km\/h|m\/s|[mk]?g\b|m?l\b|Hz\b|kPa\b|bar\b|mmHg\b)`;
const RE_ATTACHED = new RegExp(String.raw`\d${UNIT}`);
const RE_SPACED = new RegExp(String.raw`\d[ ]${UNIT}`);
export function germanIssues(text) {
  const s = nfc(text).replace(/[*~]/g, ''), out = [];
  const m1 = s.match(RE_ATTACHED);
  if (m1) out.push({ code: 'einheit_lien', msg: `số và đơn vị viết liền "${m1[0]}" — DIN 5008: chèn khoảng trắng hẹp không ngắt U+202F ("50\u202F%")` });
  const m2 = s.match(RE_SPACED);
  if (m2) out.push({ code: 'einheit_cach_thuong', msg: `số và đơn vị cách bằng dấu cách thường "${m2[0]}" — sẽ bị tách thành 2 từ; dùng U+202F hoặc U+00A0` });
  if (/"/.test(s)) out.push({ code: 'ngoac_thang', msg: 'dùng ngoặc kép thẳng (") — tiếng Đức dùng „…“ (U+201E … U+201C)' });
  else if (/\u201D/.test(s)) out.push({ code: 'ngoac_anh', msg: 'dùng ngoặc đóng kiểu Anh (\u201D, U+201D) — tiếng Đức đóng bằng \u201C (U+201C)' });
  return out;
}

// Tách chuỗi có đánh dấu thành từ { w, key }.
export function parseMarkup(text) {
  const out = []; let cur = null;
  for (let raw of nfc(text).split(WORD_SPLIT).filter(Boolean)) {
    let key = cur;
    const open = !cur && raw.match(/^([("„»«“‚'‘\[]*)([*~])(?=.)/);
    if (open) { cur = open[2] === '*' ? 'accentKey' : 'accentKey2'; key = cur; raw = open[1] + raw.slice(open[0].length); }
    const close = cur && raw.match(/([*~])([.,!?;:…"«»“”’)\]\-–—]*)$/);
    if (close && (close[1] === '*') === (cur === 'accentKey')) { raw = raw.slice(0, close.index) + close[2]; key = cur; cur = null; }
    raw = raw.replace(/[*~]/g, '');
    if (raw) out.push({ w: raw, key });
  }
  return out;
}

// Áp bảng từ khóa phụ: keys = ['Delle'] | { Delle: 'accentKey2' }.
function applyKeys(words, keys) {
  if (!keys) return words;
  const map = new Map();
  if (Array.isArray(keys)) keys.forEach((k) => map.set(bare(k), 'accentKey'));
  else Object.entries(keys).forEach(([k, v]) => map.set(bare(k), keyName(v) || 'accentKey'));
  return words.map((w) => (map.has(bare(w.w)) ? { ...w, key: w.key || map.get(bare(w.w)) } : w));
}

// Trọng số thời gian của một từ: số ký tự + 1 (khoảng nghỉ), thêm cho dấu câu.
const weightOf = (w) => glyphLen(bare(w) || w) + 1 + (SENT_END.test(w) ? 2 : SOFT_END.test(w) ? 1 : 0);

// Chia đều [t0, t1] cho các từ theo số ký tự (chỉ điền các từ thiếu mốc; từ có mốc giữ nguyên).
export function distribute(words, t0, t1) {
  const out = words.map((w) => ({ ...w }));
  let i = 0;
  while (i < out.length) {
    if (out[i].t0 != null && out[i].t1 != null) { i++; continue; }
    let j = i; while (j < out.length && !(out[j].t0 != null && out[j].t1 != null)) j++;
    const a = i > 0 ? out[i - 1].t1 : t0, b = j < out.length ? out[j].t0 : t1;
    const ws = out.slice(i, j).map((w) => weightOf(w.w)), sum = ws.reduce((x, y) => x + y, 0) || 1;
    let acc = a;
    for (let k = i; k < j; k++) { const d = ((b - a) * ws[k - i]) / sum; out[k].t0 = acc; out[k].t1 = acc + d; acc += d; }
    i = j;
  }
  return out;
}

// Một câu ở dạng bất kỳ → { t0, t1, words, text }.
export function normalizeEntry(e, idx = 0) {
  let t0, t1, words, keys, extra = {};
  if (Array.isArray(e)) { words = parseMarkup(e[0]); t0 = num(e[1]); t1 = num(e[2]); }
  else if (e && typeof e === 'object') {
    t0 = num(e.t0, e.start, e.from); t1 = num(e.t1, e.end, e.to); keys = e.keys;
    if (Array.isArray(e.words) && e.words.length) {
      words = [];
      for (const x of e.words) {
        const o = typeof x === 'string' ? { w: x } : x;
        const parsed = parseMarkup(o.w ?? o.word ?? o.text ?? '');
        parsed.forEach((p, k) => words.push({ w: p.w, key: keyName(o.key) || p.key, t0: k === 0 ? num(o.t0, o.start) : undefined, t1: k === parsed.length - 1 ? num(o.t1, o.end) : undefined }));
      }
      if (e.text) {   // từ có mốc nhưng thiếu đánh dấu → lấy đánh dấu từ text theo thứ tự
        const pm = parseMarkup(e.text);
        let k = 0;
        for (const w of words) { while (k < pm.length && bare(pm[k].w) !== bare(w.w)) k++; if (k < pm.length) { if (!w.key && pm[k].key) w.key = pm[k].key; k++; } }
      }
    } else words = parseMarkup(e.text ?? e.sentence ?? '');
    if (e.split === false || e.card === true) extra.noSplit = true;
  } else throw new Error(`captions: câu #${idx} không đọc được`);
  if (!words.length) return null;
  words = applyKeys(words, keys);
  if (t0 == null) t0 = words[0].t0; if (t1 == null) t1 = words[words.length - 1].t1;
  if (!(Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0)) throw new Error(`captions: câu #${idx} ("${words.map((w) => w.w).join(' ')}") thiếu t0/t1 hợp lệ`);
  words = distribute(words, t0, t1);
  // kẹp và giữ đơn điệu
  let last = t0;
  for (const w of words) { w.t0 = Math.max(last, Math.min(t1, w.t0)); w.t1 = Math.max(w.t0, Math.min(t1, w.t1)); last = w.t0; if (!w.key) delete w.key; }
  return { t0, t1, words, text: words.map((w) => w.w).join(' '), src: idx, ...extra };
}

export function normalizeCaptions(list = [], { offset = 0 } = {}) {
  const out = [];
  (list || []).forEach((e, i) => { const n = normalizeEntry(e, i); if (n) out.push(shift(n, offset)); });
  return out.sort((a, b) => a.t0 - b.t0 || a.src - b.src);
}

export function shift(entry, dt) {
  if (!dt) return entry;
  return { ...entry, t0: entry.t0 + dt, t1: entry.t1 + dt, words: entry.words.map((w) => ({ ...w, t0: w.t0 + dt, t1: w.t1 + dt })) };
}

// voice.json → câu chuẩn. Chịu được: { sentences:[{ text, start, end, words?:[{ word, start, end }] }] },
// { segments:[…] } (kiểu whisper), { captions:[…] }, mảng trần; tên trường start/end hoặc t0/t1; word/w/text.
// opt: { offset (giây cộng thêm), unit: 's' | 'ms' (mặc định tự đoán: mốc > 600 coi là ms) }.
export function fromVoice(json, { offset = 0, unit } = {}) {
  const list = Array.isArray(json) ? json : json?.sentences || json?.segments || json?.captions || json?.items || [];
  const off = offset + (num(json?.offset) || 0);
  const all = []; list.forEach((s) => { all.push(num(s.start, s.t0)); (s.words || []).forEach((w) => all.push(num(w.start, w.t0))); });
  const ms = (unit || json?.unit) === 'ms' || (!unit && !json?.unit && Math.max(0, ...all.filter((x) => x != null)) > 600);
  const k = ms ? 0.001 : 1, sc = (v) => (v == null ? undefined : v * k);
  const entries = list.map((s) => ({
    text: s.text ?? s.sentence ?? '',
    t0: sc(num(s.start, s.t0)), t1: sc(num(s.end, s.t1)), keys: s.keys,
    words: Array.isArray(s.words) && s.words.length ? s.words.map((w) => ({ w: String(w.word ?? w.w ?? w.text ?? '').trim(), t0: sc(num(w.start, w.t0)), t1: sc(num(w.end, w.t1)), key: w.key })).filter((w) => w.w) : undefined,
  }));
  return normalizeCaptions(entries, { offset: off });
}

// Tách một từ quá dài ở gạch nối hoặc gạch mềm (U+00AD) gần giữa nhất; giữ "-" ở cuối phần đầu.
export function hyphenSplit(word) {
  const s = Array.from(word.w), cuts = [];
  s.forEach((c, i) => { if ((c === '-' || c === '­') && i > 0 && i < s.length - 1) cuts.push(i); });
  if (!cuts.length) return null;
  const mid = s.length / 2, i = cuts.reduce((b, c) => (Math.abs(c - mid) < Math.abs(b - mid) ? c : b), cuts[0]);
  const a = s.slice(0, i).join('').replace(/­/g, '') + '-', b = s.slice(i + 1).join('');
  const r = glyphLen(a) / (glyphLen(a) + glyphLen(b)), tm = word.t0 + (word.t1 - word.t0) * r;
  return [{ ...word, w: a, t1: tm }, { ...word, w: b.replace(/­/g, ''), t0: tm }];
}
const clean = (w) => ({ ...w, w: w.w.replace(/­/g, '') });

export const cardChars = (ws) => ws.reduce((n, w) => n + glyphLen(w.w), 0) + Math.max(0, ws.length - 1);

// Gom từ thành thẻ. opt: { maxWords 3, maxChars 18, fits(words) → bool (đo bề rộng), keepLong(word) → bool (từ dài vẫn vừa khi co),
// holdGap 0.3 (giữ thẻ cuối câu tới câu sau nếu hở ít hơn) }.
export function chunkCards(entries, { maxWords = 3, maxChars = 18, fits = null, keepLong = null, holdGap = 0.3, minDur = 0.3 } = {}) {
  const cards = [];
  entries.forEach((e, ei) => {
    // 1) từ dài: giữ nguyên nếu vừa khi co cỡ, không thì tách ở gạch nối
    let words = [];
    for (const w of e.words) {
      const long = glyphLen(w.w) > maxChars || (fits && !fits([clean(w)]));
      if (!long) { words.push(clean(w)); continue; }
      if (keepLong ? keepLong(clean(w)) : false) { words.push({ ...clean(w), long: true }); continue; }
      const parts = []; const rec = (x) => { const sp = hyphenSplit(x); if (!sp) { parts.push({ ...clean(x), long: true }); return; } sp.forEach((p) => ((glyphLen(p.w) > maxChars || (fits && !fits([p]))) && !(keepLong && keepLong(p)) ? rec(p) : parts.push({ ...p, long: !!(fits && !fits([p])) }))); };
      rec(w); words.push(...parts);
    }
    // 2) gom tham lam, ngắt sau dấu câu
    let groups = [], cur = [];
    const ok = (ws) => ws.length <= maxWords && cardChars(ws) <= maxChars && (!fits || fits(ws));
    if (e.noSplit) groups = [words];
    else {
      for (const w of words) {
        const cand = [...cur, w];
        if (cur.length && (w.long || cur.some((x) => x.long) || !ok(cand))) { groups.push(cur); cur = [w]; } else cur = cand;
        if (SENT_END.test(w.w) || (SOFT_END.test(w.w) && cur.length >= 2)) { groups.push(cur); cur = []; }
      }
      if (cur.length) groups.push(cur);
      // 3) tránh thẻ một từ lẻ: mượn từ thẻ bên cạnh nếu vẫn hợp lệ
      for (let i = 0; i + 1 < groups.length; i++) {
        const a = groups[i], b = groups[i + 1], aEnd = a[a.length - 1].w;
        if (SENT_END.test(aEnd) || SOFT_END.test(aEnd)) continue;
        if (b.length === 1 && a.length >= 3 && !b[0].long && ok([a[a.length - 1], ...b])) { b.unshift(a.pop()); }
        else if (a.length === 1 && b.length >= 3 && !a[0].long && ok([...a, b[0]])) { a.push(b.shift()); }
      }
      groups = groups.filter((g) => g.length);
      // 4) thẻ một từ quá ngắn (< minDur): nhập vào thẻ bên cạnh nếu nới 1 từ / 4 ký tự vẫn vừa bề rộng
      const loose = (ws) => ws.length <= maxWords + 1 && cardChars(ws) <= maxChars + 4 && !ws.some((x) => x.long) && (!fits || fits(ws));
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        if (g.length !== 1 || g[0].long || g[0].t1 - g[0].t0 >= minDur) continue;
        const p = groups[i - 1], n = groups[i + 1];
        if (p && !SENT_END.test(p[p.length - 1].w) && loose([...p, g[0]])) { p.push(g[0]); groups.splice(i--, 1); }
        else if (n && !SENT_END.test(g[0].w) && loose([g[0], ...n])) { n.unshift(g[0]); groups.splice(i--, 1); }
      }
    }
    groups.forEach((g, gi) => cards.push({ entry: ei, words: g, t0: gi === 0 ? e.t0 : g[0].t0, t1: g[g.length - 1].t1, last: gi === groups.length - 1 }));
  });
  // 5) mốc thẻ: liền nhau trong câu; thẻ cuối câu giữ tới câu sau nếu hở < holdGap; không chồng nhau
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i], n = cards[i + 1], e = entries[c.entry];
    if (!c.last && n) c.t1 = n.t0;
    else { c.t1 = Math.max(c.t1, e.t1); if (n && n.t0 - c.t1 < holdGap) c.t1 = Math.max(c.t1, n.t0); }
    if (n && c.t1 > n.t0) c.t1 = n.t0;
    c.cut = !!(n && n.t0 - c.t1 < 1e-6);        // thẻ sau nối liền → đổi thẳng, không mờ ra
    c.text = c.words.map((w) => w.w).join(' ');
  }
  return cards.filter((c) => c.t1 > c.t0 + 1e-6);
}

// ---------- SRT ----------
const pad = (n, k = 2) => String(n).padStart(k, '0');
export function srtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}
// Ngắt ≤ 2 dòng cân bằng, mỗi dòng ≤ maxLine ký tự.
export function wrapLines(words, maxLine = 42) {
  const text = words.join(' ');
  if (glyphLen(text) <= maxLine) return [text];
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    if (glyphLen(a) > maxLine || glyphLen(b) > maxLine) continue;
    const m = Math.max(glyphLen(a), glyphLen(b)) - (SENT_END.test(a) || SOFT_END.test(a) ? 8 : 0);   // ưu tiên ngắt sau dấu câu
    if (!best || m < best.m) best = { m, lines: [a, b] };
  }
  return best ? best.lines : [text];
}
// mode 'phrases' (mặc định): mỗi câu một khối, câu dài tách ≤ 2 dòng × maxLine; mode 'cards': từng thẻ karaoke.
export function toSRT(entries, { mode = 'phrases', maxLine = 42, chunk = {} } = {}) {
  const blocks = [];
  if (mode === 'cards') {
    for (const c of chunkCards(entries, chunk)) blocks.push({ t0: c.t0, t1: c.t1, lines: [c.text] });
  } else {
    for (const e of entries) {
      let cur = [];
      const flush = () => { if (!cur.length) return; blocks.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, lines: wrapLines(cur.map((w) => w.w), maxLine) }); cur = []; };
      for (const w of e.words) {
        if (cur.length && glyphLen([...cur, w].map((x) => x.w).join(' ')) > maxLine * 2) flush();
        cur.push(w);
      }
      flush();
      if (blocks.length) blocks[blocks.length - 1].t1 = Math.max(blocks[blocks.length - 1].t1, e.t1);
    }
  }
  blocks.sort((a, b) => a.t0 - b.t0);
  for (let i = 0; i + 1 < blocks.length; i++) if (blocks[i].t1 > blocks[i + 1].t0) blocks[i].t1 = blocks[i + 1].t0;
  return blocks.filter((b) => b.t1 > b.t0).map((b, i) => `${i + 1}\n${srtTime(b.t0)} --> ${srtTime(b.t1)}\n${b.lines.join('\n')}\n`).join('\n');
}

export default { KEYS, WORD_SPLIT, upperDE, germanIssues, parseMarkup, normalizeEntry, normalizeCaptions, fromVoice, distribute, chunkCards, hyphenSplit, toSRT, srtTime, wrapLines, nfc, glyphLen, shift };
