#!/usr/bin/env node
// voice_match.mjs — đo một đoạn giọng để chọn take khớp câu kề khi ghép (chạy từ ROOT):
//   node kit/scenes/toenail_island/tools/voice_match.mjs <file.wav> <t0> <t1> [<tts text>] [... bộ ba tiếp theo]
// In: LUFS tích hợp của đoạn (ffmpeg ebur128), F0 trung vị (tự tương quan, khung 40 ms, chỉ khung hữu thanh), tốc độ (ký tự đọc / giây nói).
import { execFileSync, spawnSync } from 'child_process';

function pcm(file, t0, t1, sr = 16000) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t0), '-to', String(t1), '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
}
function lufsOf(file, t0, t1) {
  const r = spawnSync('ffmpeg', ['-nostats', '-ss', String(t0), '-to', String(t1), '-i', file, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  return String(r.stderr || '');
}
function f0(x, sr = 16000) {
  const N = Math.round(0.04 * sr), hop = Math.round(0.01 * sr), lo = Math.round(sr / 300), hi = Math.round(sr / 70);
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const out = [];
  for (let s = 0; s + N + hi < x.length; s += hop) {
    let e = 0; for (let i = 0; i < N; i++) e += x[s + i] * x[s + i];
    if (Math.sqrt(e / N) < peak * 0.08) continue;
    let best = 0, bl = 0;
    for (let l = lo; l <= hi; l++) { let c = 0, a = 0, b = 0; for (let i = 0; i < N; i++) { c += x[s + i] * x[s + i + l]; a += x[s + i] * x[s + i]; b += x[s + i + l] * x[s + i + l]; } const r = c / Math.sqrt(a * b + 1e-12); if (r > best) { best = r; bl = l; } }
    if (best > 0.6) out.push(sr / bl);
  }
  out.sort((a, b) => a - b);
  return { median: out.length ? out[out.length >> 1] : 0, n: out.length };
}
const a = process.argv.slice(2);
for (let i = 0; i + 2 < a.length; i += 4) {
  const [file, t0, t1, text] = [a[i], +a[i + 1], +a[i + 2], a[i + 3] || ''];
  const txt = lufsOf(file, t0, t1);
  const I = (txt.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop();
  const p = f0(pcm(file, t0, t1));
  const chars = text.replace(/[^\p{L}]/gu, '').length;
  console.log(`${file.split(/[\\/]/).slice(-2).join('/')} [${t0}–${t1}] ${I || 'I: ?'} · F0 trung vị ${p.median.toFixed(1)} Hz (${p.n} khung) · ${chars ? (chars / (t1 - t0)).toFixed(1) + ' ký tự/s' : ''}`);
}
