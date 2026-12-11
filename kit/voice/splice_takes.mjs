#!/usr/bin/env node
// splice_takes.mjs - build one raw master from several TTS takes, choosing the best take per line.
//   node kit/voice/splice_takes.mjs <lines.txt> <outRaw.wav> <choices> <takeDir1> <takeDir2> ... [--config cfg.json]
//   <choices> = comma list per line: "k" = take k (1-based), same line; "k:j" = take k, its line j (1-based) -
//               lets you use a take made from a different lines file (e.g. one re-generated sentence).
// Each takeDir must contain raw.mp3 (or raw.wav) + raw.srt + tts_text.txt as written by make_voice.mjs.
// Writes <outRaw.wav> and <outRaw>.srt (one cue per line). Then: node make_voice.mjs <lines> <out> --seed-raw <outRaw.wav>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const ci = args.indexOf('--config');
const cfg = JSON.parse(fs.readFileSync(ci >= 0 ? args[ci + 1] : path.join(HERE, 'voice.config.json'), 'utf8'));
const pos = args.filter((a, i) => a !== '--config' && !(ci >= 0 && i === ci + 1));
const [linesFile, outRaw, choicesStr, ...takes] = pos;
const choices = choicesStr.split(',').map((c) => c.split(':').map(Number));
const SR = 48000, PAD = 0.04, GAP = 0.45;
const sh = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 28 }); return (r.stdout || '') + (r.stderr || ''); };
const norm = (s) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');
const W = cfg.writing || {};
const rawLines = fs.readFileSync(linesFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
const tts = rawLines.map((s) => (s.includes('||') ? s.split('||')[1].trim() : (W.rewrites || []).reduce((t, [a, b]) => t.split(a).join(b), s.split('||')[0].trim())));
const srtT = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
const fmt = (t) => { const ms = Math.round(t * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };

function spans(dir) {
  const ttsT = fs.existsSync(path.join(dir, 'tts_text.txt')) ? fs.readFileSync(path.join(dir, 'tts_text.txt'), 'utf8').split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : tts;
  const audio = fs.existsSync(path.join(dir, 'raw.wav')) ? path.join(dir, 'raw.wav') : path.join(dir, 'raw.mp3');
  const cues = fs.readFileSync(path.join(dir, 'raw.srt'), 'utf8').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim().split('\n')).filter((b) => b.length >= 3)
    .map((b) => { const [a, z] = b[1].split('-->'); return { start: srtT(a), end: srtT(z), n: norm(b.slice(2).join(' ')) }; });
  const off = []; let o = 0; for (const c of cues) { off.push(o); o += c.n.length; }
  const at = (x) => { for (let i = 0; i < cues.length; i++) { const a = off[i], b = a + cues[i].n.length; if (x <= b || i === cues.length - 1) { const f = cues[i].n.length ? Math.min(1, Math.max(0, (x - a) / cues[i].n.length)) : 0; return cues[i].start + f * (cues[i].end - cues[i].start); } } };
  const sd = sh('ffmpeg', ['-hide_banner', '-i', audio, '-af', 'silencedetect=n=-45dB:d=0.06', '-f', 'null', '-']);
  const S = [...sd.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]); const E = [...sd.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  const sil = S.map((s, i) => [Math.max(0, s), E[i] ?? 1e9]);
  const snapS = (t) => { let best = t; for (const [a, b] of sil) if (b <= t + 0.08 && b >= t - 0.5) best = Math.min(t, b) - PAD; return Math.max(0, best); };
  const snapE = (t) => { for (const [a, b] of sil) if (a >= t - 0.08 && a <= t + 0.5) return a + PAD; return t + PAD; };
  const res = []; let x = 0;
  ttsT.forEach((l) => { const n = norm(l).length; res.push([snapS(at(x + 0.0001)), snapE(at(x + n))]); x += n; });
  return { audio, res, ttsT };
}
const T = takes.map(spans);
const parts = [], srt = []; let t = 0;
choices.forEach(([k, j], i) => {
  const { audio, res, ttsT } = T[k - 1]; const li = j ? j - 1 : i; const [a, b] = res[li];
  if (norm(ttsT[li]).replace(/\d/g, '') !== norm(tts[i]).replace(/\d/g, '')) console.error(`warn line ${i + 1}: take ${k} line ${li + 1} text differs: "${ttsT[li]}"`);
  const f = path.join(path.dirname(outRaw), `_seg${i}.wav`);
  sh('ffmpeg', ['-v', 'error', '-y', '-ss', a.toFixed(3), '-to', b.toFixed(3), '-i', audio, '-ac', '1', '-ar', String(SR), '-af', 'afade=t=in:d=0.01,areverse,afade=t=in:d=0.02,areverse', '-c:a', 'pcm_f32le', f]);
  const d = Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).trim());
  parts.push(f); srt.push(`${i + 1}\n${fmt(t + PAD)} --> ${fmt(t + d - PAD)}\n${tts[i]}\n`); t += d + GAP;
});
const sil = path.join(path.dirname(outRaw), '_gap.wav');
sh('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `anullsrc=r=${SR}:cl=mono`, '-t', String(GAP), '-c:a', 'pcm_f32le', sil]);
const list = path.join(path.dirname(outRaw), '_list.txt');
fs.writeFileSync(list, parts.flatMap((p, i) => (i < parts.length - 1 ? [p, sil] : [p])).map((p) => `file '${path.resolve(p).replace(/\\/g, '/')}'`).join('\n'));
sh('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'pcm_f32le', outRaw]);
fs.writeFileSync(outRaw.replace(/\.wav$/i, '.srt'), srt.join('\n'));
for (const p of [...parts, sil, list]) fs.rmSync(p, { force: true });
console.log(JSON.stringify({ out: outRaw, lines: choices.length, duration_s: +t.toFixed(3), choices: choicesStr }));
