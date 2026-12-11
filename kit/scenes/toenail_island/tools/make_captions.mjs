#!/usr/bin/env node
// make_captions.mjs — mốc từng từ cho phụ đề toenail_island từ giọng đã chọn (chạy từ ROOT):
//   node kit/scenes/toenail_island/tools/make_captions.mjs [--voice projects/toenail_island/voice/take2] [--offset 0.1]
// Vì sao: voice.json của make_voice chia mốc từ theo số chữ HIỂN THỊ ("8,2" = 3 chữ nhưng đọc "acht Komma zwei").
// Ở đây: câu (mốc cuối của voice.json) → các cue con của raw.srt (đổi raw → mốc cuối tuyến tính trong câu) → từ chia theo
// số chữ của văn bản ĐỌC; từ hiển thị ghép với từ đọc qua bảng NUM bên dưới. Ghi projects/toenail_island/captions.words.json.
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const vdir = path.resolve(ROOT, opt('--voice', 'projects/toenail_island/voice/take2'));
const OFFSET = +opt('--offset', '0.1');
const V = JSON.parse(fs.readFileSync(path.join(vdir, 'voice.json'), 'utf8'));
const tsec = (s) => { const m = s.match(/(\d+):(\d+):(\d+),(\d+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
const cuesOf = (dir) => fs.readFileSync(path.join(dir, 'raw.srt'), 'utf8').replace(/\r/g, '').split(/\n\n+/).map((b) => b.split('\n').filter(Boolean)).filter((l) => l.length >= 3)
  .map((l) => { const [a, b] = l[1].split('-->'); return { a: tsec(a), b: tsec(b), text: l.slice(2).join(' ') }; });
// giọng đã ghép (splice_voice.mjs): câu gốc đọc cue từ raw.srt của take gốc; câu thay (src) đọc cue từ raw.srt của take mới
const baseDir = V.splice ? path.resolve(ROOT, V.splice.base) : vdir;
const streams = new Map();
const streamOf = (dir) => { if (!streams.has(dir)) streams.set(dir, { cues: cuesOf(dir), ci: 0, pos: 0 }); return streams.get(dir); };
const norm = (s) => s.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim();
const toks = (s) => norm(s).split(' ').filter(Boolean);

// từ hiển thị → số từ đọc tương ứng (mặc định 1)
const NUM = { '8,2': 3, '82': 1, '1.640': 1, '80': 1, '2': 1, '70': 1, '40': 1 };
const SKIP = new Set(['–', '-', '—']);

function consume(st, ttsT, label) {
  const spoken = []; // { w, a, b } raw
  let need = ttsT.length;
  while (need > 0 && st.ci < st.cues.length) {
    const c = st.cues[st.ci], ct = toks(c.text);
    const lens = ct.map((w) => w.length + 1.2), tot = lens.reduce((x, y) => x + y, 0);
    let acc = 0;
    for (let k = 0; k < ct.length; k++) {
      const a = c.a + (c.b - c.a) * (acc / tot); acc += lens[k]; const b = c.a + (c.b - c.a) * (acc / tot);
      if (k >= st.pos && need > 0) { spoken.push({ w: ct[k], a, b }); need--; st.pos = k + 1; }
    }
    if (st.pos >= ct.length) { st.ci++; st.pos = 0; }
  }
  if (spoken.length !== ttsT.length) throw new Error('không khớp cue cho câu ' + label);
  for (let k = 0; k < ttsT.length; k++) if (spoken[k].w !== ttsT[k]) throw new Error(`lệch từ ở câu ${label}: ${spoken[k].w} ≠ ${ttsT[k]}`);
  return spoken;
}
const out = [];
for (const S of V.sentences) {
  const ttsT = toks(S.tts.split('⟂')[0]);
  let spoken;
  if (S.src) { consume(streamOf(baseDir), toks(S.baseTts.split('⟂')[0]), S.i + ' (gốc)'); spoken = consume(streamOf(path.resolve(ROOT, S.src)), ttsT, S.i + ' (mới)'); }
  else spoken = consume(streamOf(baseDir), ttsT, S.i);
  // raw → mốc cuối, tuyến tính trong câu
  const ra = spoken[0].a, rb = spoken[spoken.length - 1].b;
  const map = (x) => OFFSET + S.start + (S.end - S.start) * ((x - ra) / (rb - ra));
  // ghép từ hiển thị
  const disp = S.text.split(/[ \t]+/).filter((w) => w && !SKIP.has(w));
  let p = 0; const words = [];
  for (const w of disp) {
    const n = NUM[w.replace(/[.,:;?!]+$/, '')] ?? NUM[w] ?? 1;
    const seg = spoken.slice(p, p + n); p += n;
    if (!seg.length) throw new Error('hết từ đọc ở câu ' + S.i + ' tại ' + w);
    words.push({ w, t0: +map(seg[0].a).toFixed(3), t1: +map(seg[seg.length - 1].b).toFixed(3) });
  }
  if (p !== spoken.length) throw new Error(`câu ${S.i}: còn ${spoken.length - p} từ đọc chưa ghép`);
  out.push({ i: S.i, text: S.text, t0: words[0].t0, t1: words[words.length - 1].t1, words });
}
const file = path.join(ROOT, 'projects/toenail_island/captions.words.json');
fs.writeFileSync(file, JSON.stringify({ source: path.relative(ROOT, vdir), offset: OFFSET, sentences: out }, null, 1));
for (const s of out) console.log(s.i, s.words.map((w) => `${w.w}@${w.t0.toFixed(2)}`).join(' '));
