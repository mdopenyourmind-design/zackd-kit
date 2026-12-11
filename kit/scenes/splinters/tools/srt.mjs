#!/usr/bin/env node
// srt.mjs — phụ đề YouTube `projects/splinters/out/splinters.de.srt` cho video 02 (DUYET_NHAP mục 6). Chạy từ ROOT, SAU build:
//   node kit/scenes/splinters/tools/srt.mjs [--max-cps 19]
// Khác make_srt của kit: lấy CHỮ từ text của câu (giữ dấu „–"), mốc từ từ voice.json; tách câu dài tại „–", dấu phẩy, hoặc giữa câu;
// khối được vào sớm ≤ 0,12 s và kéo đuôi vào khoảng nghỉ (≤ 0,9 s, không đè khối sau) để tốc độ đọc ≤ max-cps.
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd(), args = process.argv.slice(2);
const maxCps = args.includes('--max-cps') ? +args[args.indexOf('--max-cps') + 1] : 19;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'projects/splinters/voice/voice.json'), 'utf8'));
const END = V.duration_s ?? V.sentences[V.sentences.length - 1].end + 0.4;
const len = (s) => [...s].length;
const blocks = [];
for (const s of V.sentences) {
  const toks = s.text.split(/\s+/).filter(Boolean), ws = s.words || [];
  // gắn mốc: token „–" đi theo từ trước
  const items = []; let k = 0;
  for (const t of toks) {
    if (/^[–-]$/.test(t) && items.length) { items[items.length - 1].w += ' –'; continue; }
    const w = ws[Math.min(k, ws.length - 1)]; k++;
    items.push({ w: t, t0: w ? w.start : s.start, t1: w ? w.end : s.end });
  }
  // tách: câu có „–" giữa câu hoặc > 50 ký tự → tại „–" / dấu phẩy gần giữa nhất; nếu không có thì giữa câu theo số ký tự
  const split = (arr) => {
    const txt = arr.map((x) => x.w).join(' ');
    const dashIn = arr.slice(0, -1).some((x) => /–$/.test(x.w));
    if ((len(txt) <= 50 && !dashIn) || arr.length < 3) return [arr];
    let best = null;
    for (let i = 1; i < arr.length; i++) {
      const a = arr.slice(0, i).map((x) => x.w).join(' '), punct = /–$/.test(arr[i - 1].w) ? 0.6 : /,$/.test(arr[i - 1].w) ? 0.35 : 0;
      const sc = Math.abs(len(a) / len(txt) - 0.5) - punct;
      if (!best || sc < best.sc) best = { sc, i };
    }
    return [...split(arr.slice(0, best.i)), ...split(arr.slice(best.i))];
  };
  for (const part of split(items)) blocks.push({ text: part.map((x) => x.w).join(' '), s0: part[0].t0, s1: part[part.length - 1].t1 });
}
blocks.sort((a, b) => a.s0 - b.s0);
// mốc khối (tuần tự): vào sớm ≤ 0,15 s; mỗi khối giữ ≥ ký tự / max-cps; khối sau có thể trễ lời tối đa 0,7 s; đuôi ≤ 1,0 s sau lời
for (let i = 0; i < blocks.length; i++) {
  const b = blocks[i], prev = blocks[i - 1];
  b.t0 = Math.max(prev ? prev.t1 : 0, b.s0 - 0.15, 0);
  if (b.t0 > b.s0 + 0.7) b.t0 = b.s0 + 0.7;
  if (prev && prev.t1 > b.t0) prev.t1 = b.t0;
  b.t1 = Math.min(END, Math.max(b.s1 + 0.05, b.t0 + Math.max(1.0, len(b.text) / maxCps)), b.s1 + 1.0);
}
const ts = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`; };
const wrap = (t) => { if (len(t) <= 42) return t; const w = t.split(' '); let best = 1, bd = 1e9; for (let i = 1; i < w.length; i++) { const d = Math.abs(len(w.slice(0, i).join(' ')) - len(w.slice(i).join(' '))); if (d < bd) { bd = d; best = i; } } return w.slice(0, best).join(' ') + '\n' + w.slice(best).join(' '); };
const out = blocks.map((b, i) => `${i + 1}\n${ts(b.t0)} --> ${ts(b.t1)}\n${wrap(b.text)}\n`).join('\n');
fs.mkdirSync(path.join(ROOT, 'projects/splinters/out'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'projects/splinters/out/splinters.de.srt'), '﻿' + out);
let warn = 0, maxC = 0;
for (const [i, b] of blocks.entries()) { const c = len(b.text) / (b.t1 - b.t0); maxC = Math.max(maxC, c); if (c > maxCps + 1e-6) { warn++; console.log(`! khối ${i + 1} "${b.text}": ${c.toFixed(1)} kt/s`); } }
console.log(`splinters.de.srt: ${blocks.length} khối, tốc độ lớn nhất ${maxC.toFixed(1)} kt/s (chuẩn ≤ ${maxCps}), ${warn} cảnh báo`);
