#!/usr/bin/env node
// make_srt.mjs — xuất phụ đề .srt từ CÙNG dữ liệu mà M4 vẽ lên hình (project.json "text", voice.json, config.text của cảnh).
//   node kit/text/make_srt.mjs <dự án> [--cards] [--max-line 42] [--out đường/dẫn.srt]
//   mặc định: mỗi câu một khối (≤ 2 dòng × 42 ký tự) → projects/<dự án>/out/<dự án>.srt
//   --cards : mỗi thẻ karaoke một khối (gom theo số ký tự; trên hình M4 còn đo bề rộng chữ nên có thể tách khác đôi chút)
// Chỉ đọc dữ liệu; không mở trình duyệt. Cảnh không nạp được trong node (import 'three'…) thì bỏ qua phụ đề riêng của cảnh đó, có báo.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { normalizeCaptions, fromVoice, toSRT } from './captions.js';
import { createTimeline } from '../core/timeline.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.resolve(HERE, '..'), ROOT = path.resolve(KIT, '..');
const args = process.argv.slice(2), flag = (k) => args.includes(k), val = (k, d) => { const i = args.indexOf(k); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const name = args.find((a, i) => !a.startsWith('--') && !['--out', '--max-line'].includes(args[i - 1]));
if (!name) { console.error('Dùng: node kit/text/make_srt.mjs <dự án> [--cards] [--max-line 42] [--out file.srt]'); process.exit(1); }
const pdir = path.join(ROOT, 'projects', name), pfile = path.join(pdir, 'project.json');
if (!fs.existsSync(pfile)) { console.error(`Không thấy ${path.relative(ROOT, pfile)}`); process.exit(1); }
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const proj = readJSON(pfile);

let text = proj.text || {}, base = pdir;
if (typeof text === 'string') { const f = path.resolve(pdir, text); base = path.dirname(f); text = readJSON(f); }
else if (text.src) text = { ...readJSON(path.resolve(pdir, text.src)), ...text };

const entries = [];
for (const v of text.voice ? (Array.isArray(text.voice) ? text.voice : [text.voice]) : []) {
  const spec = typeof v === 'string' ? { file: v } : v;
  entries.push(...fromVoice(readJSON(path.resolve(base, spec.file)), { offset: spec.offset || 0, unit: spec.unit }));
}
entries.push(...normalizeCaptions(text.captions || []));

// phụ đề khai trong cảnh (config.text.captions / params.text.captions), mốc tLocal → t toàn phim
const items = proj.timeline || proj.scenes || [];
const mods = [];
let canTimeline = true;
for (const it of items) {
  const s = String(it.scene);
  const file = s.endsWith('.js') || s.includes('/') ? path.resolve(pdir, s) : path.join(KIT, 'scenes', s, 'scene.js');
  try { const m = await import(pathToFileURL(file).href); mods.push(m.default && !m.id ? m.default : m); }
  catch (e) { mods.push(null); if (it.dur == null) canTimeline = false; console.warn(`  bỏ qua phụ đề riêng của cảnh "${it.id ?? s}" (không nạp được trong node: ${e.message.split('\n')[0]})`); }
}
if (canTimeline) {
  const tl = createTimeline(items.map((it, i) => ({ ...it, id: String(it.id ?? mods[i]?.id ?? i), dur: it.dur ?? mods[i]?.duration })));
  tl.entries.forEach((e, i) => {
    const ct = mods[i]?.config?.text || e.params?.text;
    if (ct?.captions?.length) entries.push(...normalizeCaptions(ct.captions, { offset: e.start - e.offset }));
  });
} else console.warn('  thiếu thời lượng cảnh → không tính được mốc phụ đề riêng của cảnh');
entries.sort((a, b) => a.t0 - b.t0);

const srt = toSRT(entries, { mode: flag('--cards') ? 'cards' : (text.options?.srt || 'phrases'), maxLine: Number(val('--max-line', 42)) });
const out = path.resolve(val('--out', path.join(pdir, 'out', `${name}.srt`)));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, '﻿' + srt, 'utf8');
console.log(`Đã ghi ${path.relative(ROOT, out)}: ${srt ? srt.trim().split(/\n\n/).length : 0} khối phụ đề từ ${entries.length} câu.`);
