#!/usr/bin/env node
// splice_voice.mjs — thay một số câu của giọng đã chọn bằng câu mới (make_voice cùng cấu hình), ghép không cắt giữa từ (chạy từ ROOT):
//   node kit/scenes/toenail_island/tools/splice_voice.mjs [--manifest projects/toenail_island/voice/fix/manifest.json]
// manifest: { "base": "projects/toenail_island/voice/take2", "out": "projects/toenail_island/voice/take2fix", "film_offset": 0.1,
//             "replace": { "9": "projects/toenail_island/voice/fix/s10_t2", "11": "..." } }
// Cách ghép: cắt giọng gốc trong KHOẢNG NGHỈ ngay trước/sau câu (start − 0,03 s / end + 0,06 s), chèn câu mới cắt cùng lề,
// hoà chéo 10 ms ở mỗi mối (cả hai phía đều là room tone). Mức: mỗi file make_voice đã chuẩn −16 LUFS → không chỉnh thêm.
// Ghi <out>/voice.wav (48 kHz mono 24-bit), <out>/voice.json (câu dời mốc; câu thay mang src + baseTts để make_captions đọc cue đúng),
// và manifest.shifts = [{ at: giây phim (bắt đầu dời), d: giây }] cho build_project / audio.json.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const mfile = path.resolve(ROOT, args[args.indexOf('--manifest') + 1] || 'projects/toenail_island/voice/fix/manifest.json');
const M = JSON.parse(fs.readFileSync(mfile, 'utf8'));
const SR = 48000, PRE = 0.03, POST = 0.06, XF = Math.round(0.01 * SR);
const read = (f) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 29 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const baseDir = path.resolve(ROOT, M.base), outDir = path.resolve(ROOT, M.out);
const BV = JSON.parse(fs.readFileSync(path.join(baseDir, 'voice.json'), 'utf8'));
const base = read(path.join(baseDir, 'voice.wav'));
const S = (t) => Math.round(t * SR);

const pieces = []; // Float32Array
const sentences = [];
let cur = 0, shift = 0; const shifts = [];
for (const s of BV.sentences) {
  const rep = M.replace[String(s.i)];
  if (!rep) { sentences.push({ ...s, start: +(s.start + shift).toFixed(3), end: +(s.end + shift).toFixed(3), words: s.words.map((w) => ({ ...w, start: +(w.start + shift).toFixed(3), end: +(w.end + shift).toFixed(3) })) }); continue; }
  const rdir = path.resolve(ROOT, rep), RV = JSON.parse(fs.readFileSync(path.join(rdir, 'voice.json'), 'utf8')), r = RV.sentences[0];
  const neu = read(path.join(rdir, 'voice.wav'));
  const a = S(s.start - PRE), b = S(s.end + POST);
  pieces.push(base.subarray(cur, a));
  const na = Math.max(0, S(r.start - PRE)), nb = Math.min(neu.length, S(r.end + POST));
  pieces.push(neu.subarray(na, nb));
  cur = b;
  const newStart = s.start + shift, d = (r.end - r.start) - (s.end - s.start);
  const off = newStart - r.start;
  sentences.push({ i: s.i, text: r.text, tts: r.tts, baseTts: s.tts, src: path.relative(ROOT, rdir).replace(/\\/g, '/'), srcStart: r.start, srcEnd: r.end,
    start: +newStart.toFixed(3), end: +(newStart + r.end - r.start).toFixed(3), words: r.words.map((w) => ({ ...w, start: +(w.start + off).toFixed(3), end: +(w.end + off).toFixed(3) })) });
  shift += d;
  shifts.push({ at: +(s.end + POST + (M.film_offset ?? 0.1)).toFixed(3), d: +d.toFixed(3), sentence: s.i });   // at theo giờ phim GỐC
}
pieces.push(base.subarray(cur));
if (process.env.DBG) console.log(pieces.map((p) => (p.length / SR).toFixed(3)).join(" + "));
// nối với hoà chéo 10 ms (tuyến tính, tổng = 1) — mối nào cũng nằm trong khoảng nghỉ
let total = pieces.reduce((n, p) => n + p.length, 0) - XF * (pieces.length - 1);
const out = new Float32Array(total); let w = 0;
pieces.forEach((p, k) => {
  if (k === 0) { out.set(p, 0); w = p.length; return; }
  const st = w - XF;
  for (let i = 0; i < XF; i++) { const g = (i + 0.5) / XF; out[st + i] = out[st + i] * (1 - g) + p[i] * g; }
  out.set(p.subarray(XF), w); w = st + p.length;
});
fs.mkdirSync(outDir, { recursive: true });
const raw = path.join(outDir, 'voice.f32');
fs.writeFileSync(raw, Buffer.from(out.buffer));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', raw, '-c:a', 'pcm_s24le', path.join(outDir, 'voice.wav')]);
fs.unlinkSync(raw);
const dur = +(out.length / SR).toFixed(3);
fs.writeFileSync(path.join(outDir, 'voice.json'), JSON.stringify({ ...BV, duration_s: dur, splice: { base: M.base, replace: M.replace, pre_s: PRE, post_s: POST, xfade_ms: 10 }, sentences }, null, 1));
M.shifts = shifts; M.duration_s = dur;
fs.writeFileSync(mfile, JSON.stringify(M, null, 1));
console.log('voice.wav', dur, 's · dời mốc', JSON.stringify(shifts));
