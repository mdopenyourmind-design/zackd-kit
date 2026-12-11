#!/usr/bin/env node
// make_voice.mjs - one command: VO text (one sentence per line) -> TTS (taogiongai / ElevenLabs) -> post -> voice.wav + voice.json
//
//   node kit/voice/make_voice.mjs <lines.txt> <outDir> [--config kit/voice/voice.config.json] [--reuse-raw] [--seed-raw <raw.mp3>]
//
// Output in <outDir>:  raw.mp3 + raw.srt (straight from the API), voice.wav (final, 48 kHz mono 24-bit),
//                      voice.json (sentence start/end + estimated word timings), text.txt (copy of input),
//                      tts_text.txt (what was actually sent), post.log (every ffmpeg command used)
// --reuse-raw : do not call the API if <outDir>/raw.mp3 + raw.srt already exist (re-run post only, 0 credits)
// --cut-at <s>: raw time (s) of the cut for a line with the '⟂' marker (when no pause is found automatically)
// API key: env TAOGIONGAI_API_KEY, else ~/.claude/skills/taogiongai-tts/config.json (never stored in this project).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--config', '--seed-raw', '--cut-at'].includes(args[i - 1])));
if (pos.length < 2) { console.error('usage: node make_voice.mjs <lines.txt> <outDir> [--config cfg.json] [--reuse-raw]'); process.exit(1); }
const [inFile, outDir] = pos;
const cfgPath = opt('--config', path.join(HERE, 'voice.config.json'));
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
const P = (f) => path.join(outDir, f);
const log = [];
const sh = (cmd, a, { quiet = false } = {}) => {
  log.push([cmd, ...a.map((x) => (/[\s;,'"()\[\]]/.test(x) ? JSON.stringify(x) : x))].join(' '));
  const r = spawnSync(cmd, a, { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0 && !quiet) { console.error(r.stderr); throw new Error(cmd + ' failed'); }
  return (r.stdout || '') + (r.stderr || '');
};

// ---------- 1. text ----------
// a line may be "display text || text sent to TTS" (display -> subtitles/voice.json, TTS text is spoken). '#' lines = comments.
const rawLines = fs.readFileSync(inFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
const lines = rawLines.map((s) => s.split('||')[0].trim());
const overrides = rawLines.map((s) => (s.includes('||') ? s.split('||')[1].trim() : null));
fs.writeFileSync(P('text.txt'), lines.join('\n') + '\n');
const W = cfg.writing || {};
const toTTS = (s) => {
  let t = s;
  for (const [a, b] of W.rewrites || []) t = t.split(a).join(b);   // ordered, literal replacements (numbers, respellings)
  return t;
};
const ttsLines = lines.map((s, i) => overrides[i] ?? toTTS(s));
const joiner = (W.line_joiner ?? '\n').replace(/\\n/g, '\n');
// '⟂' in a TTS line = cut point: text after it is a dummy continuation (keeps the pitch open, e.g. a loop ending);
// the audio after the first pause following the marker is removed.
// '¶' at the end of a TTS line = paragraph break after it (blank line -> clear pause, e.g. after a punchline),
// whatever line_joiner is.
const ttsText = ttsLines.map((l, i) => (i === ttsLines.length - 1 ? l.replace(/\s*¶\s*$/, '') : /¶\s*$/.test(l) ? l.replace(/\s*¶\s*$/, '') + '\n\n' : l + joiner)).join('').replace(/⟂/g, '');
fs.writeFileSync(P('tts_text.txt'), ttsLines.join('\n') + '\n');

// ---------- 2. TTS ----------
function apiKey() {
  if (process.env.TAOGIONGAI_API_KEY) return { key: process.env.TAOGIONGAI_API_KEY, base: 'https://taogiongai.com/api' };
  const f = path.join(os.homedir(), '.claude', 'skills', 'taogiongai-tts', 'config.json');
  const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  return { key: c.api_key, base: c.base_url };
}
async function tts() {
  const { key, base } = apiKey();
  const H = { 'xi-api-key': key, 'User-Agent': 'curl/8.0', 'Content-Type': 'application/json; charset=utf-8' };
  const T = cfg.tts;
  const mm = T.provider !== 'elevenlabs';
  const vs = mm ? { speed: T.speed, pitch: T.pitch ?? 0 } : { speed: T.speed, stability: T.stability };
  if (!mm && T.similarity_boost != null) vs.similarity_boost = T.similarity_boost;
  if (!mm && T.style != null) vs.style = T.style;                         // eleven_multilingual_v2 only
  if (!mm && T.use_speaker_boost) vs.use_speaker_boost = true;            // eleven_multilingual_v2 only
  const lang = T.provider === 'minimax' ? ({ de: 'German', en: 'English' }[T.language_code] || T.language_code) : T.language_code;
  const body = { text: ttsText, provider: T.provider, language_code: lang, voice_settings: vs, export_transcript: true, model_id: T.model_id };
  const r = await fetch(`${base}/v1/text-to-speech/${T.voice_id}`, { method: 'POST', headers: H, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('TTS HTTP ' + r.status + ' ' + (await r.text()));
  const { id } = await r.json();
  let t;
  for (let i = 0; i < 200; i++) {
    t = await (await fetch(`${base}/v1/history/${id}`, { headers: H })).json();
    if (t.status === 'completed' || t.status === 'failed') break;
    await new Promise((res) => setTimeout(res, 3000));
  }
  if (t.status !== 'completed') throw new Error('TTS failed: ' + (t.error || '') + ' ' + (t.detail_error || ''));
  const dl = async (u, f) => fs.writeFileSync(f, Buffer.from(await (await fetch(u, { headers: { 'User-Agent': 'curl/8.0' } })).arrayBuffer()));
  await dl(t.result.audio_url, P('raw.mp3'));
  for (const [k, v] of Object.entries(t.result)) if (k !== 'audio_url' && typeof v === 'string' && /\.srt(\?|$)/.test(v)) await dl(v, P('raw.srt'));
  console.log('TTS task', id, 'credits', t.credits_deducted);
}

// ---------- helpers ----------
const probeDur = (f) => Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).trim());
const srtTime = (s) => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
function parseSrt(f) {
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim().split('\n')).filter((b) => b.length >= 3)
    .map((b) => { const [a, z] = b[1].split('-->'); return { start: srtTime(a), end: srtTime(z), text: b.slice(2).join(' ') }; });
}
const norm = (s) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '');

async function main() {
  const T0 = Date.now();
  if ((fs.existsSync(P('raw.mp3')) || fs.existsSync(P('raw.wav'))) && fs.existsSync(P('raw.srt')) && flag('--reuse-raw')) console.log('reusing raw audio / raw.srt');
  else if (opt('--seed-raw')) { const src = opt('--seed-raw'); const ext = path.extname(src).toLowerCase() === '.wav' ? '.wav' : '.mp3'; fs.copyFileSync(src, P('raw' + ext)); const s = src.replace(/\.(mp3|wav)$/i, '.srt'); if (fs.existsSync(s)) fs.copyFileSync(s, P('raw.srt')); }
  else await tts();

  const PO = cfg.post;
  const SR = PO.sample_rate || 48000;
  // ---------- 3. decode ----------
  const rawAudio = fs.existsSync(P('raw.wav')) ? P('raw.wav') : P('raw.mp3');   // raw.wav = spliced multi-take master (tools/splice)
  sh('ffmpeg', ['-v', 'error', '-y', '-i', rawAudio, '-ac', '1', '-ar', String(SR), '-c:a', 'pcm_f32le', P('_dec.wav')]);
  const rawDur = probeDur(P('_dec.wav'));

  // ---------- 4. pause editing: find silences, shrink long ones ----------
  const sd = sh('ffmpeg', ['-hide_banner', '-i', P('_dec.wav'), '-af', `silencedetect=n=${PO.silence_threshold_db}dB:d=${PO.silence_min_s}`, '-f', 'null', '-']);
  const S = [...sd.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, +m[1]));
  const E = [...sd.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  const sil = S.map((s, i) => [s, E[i] ?? rawDur]);
  // cut marker -> raw time of the first pause after it
  let cutAt = null;
  {
    const mi = ttsLines.findIndex((l) => l.includes('⟂'));
    const cuesE = parseSrt(P('raw.srt'));
    if (mi >= 0 && cuesE.length) {
      const mOff = ttsLines.slice(0, mi).map(norm).join('').length + norm(ttsLines[mi].split('⟂')[0]).length;
      const cn = cuesE.map((c) => norm(c.text)); let o = 0, tm = null;
      for (let i = 0; i < cuesE.length; i++) { const L = cn[i].length; if (mOff <= o + L || i === cuesE.length - 1) { tm = cuesE[i].start + (L ? Math.min(1, (mOff - o) / L) : 0) * (cuesE[i].end - cuesE[i].start); break; } o += L; }
      const sd2 = sh('ffmpeg', ['-hide_banner', '-i', P('_dec.wav'), '-af', `silencedetect=n=${PO.cut_silence_db ?? -40}dB:d=0.05`, '-f', 'null', '-']);
      const S2 = [...sd2.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]);
      const c = S2.filter((x) => x >= tm - 0.45 && x <= tm + 0.8).sort((a, b) => Math.abs(a - tm) - Math.abs(b - tm))[0];
      cutAt = c != null ? c + (PO.cut_hold_s ?? 0.07) : tm;   // keep a little of the natural decay
      console.log('cut marker: est', tm.toFixed(2), 's -> cut at', cutAt.toFixed(2), 's', c == null ? '(no pause found, estimate used)' : '');
      if (c == null) { // list short energy dips (word boundaries) near the estimate so the cut can be set by hand
        const sd3 = sh('ffmpeg', ['-hide_banner', '-i', P('_dec.wav'), '-af', 'silencedetect=n=-32dB:d=0.03', '-f', 'null', '-'], { quiet: true });
        const S3 = [...sd3.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]).filter((x) => x >= tm - 0.6 && x <= tm + 1.5);
        console.log('  word-boundary dips near it (raw s):', S3.map((x) => x.toFixed(2)).join(' '), '-> listen, then re-run with --reuse-raw --cut-at <s>');
      }
      if (opt('--cut-at')) { cutAt = +opt('--cut-at'); console.log('cut marker: manual --cut-at', cutAt.toFixed(2), 's'); }
    }
  }
  // keep list of [a,b] raw segments
  const keep = []; let cur = 0;
  const lead = PO.lead_s, tail = PO.tail_s;
  for (const [a, b] of sil) {
    const len = b - a;
    if (a <= 0.02) { cur = Math.max(0, b - lead); continue; }                 // leading silence -> lead_s
    if (b >= rawDur - 0.02) { keep.push([cur, Math.min(rawDur, a + tail)]); cur = null; break; } // trailing -> tail_s
    const target = len > PO.long_pause_from_s ? PO.long_pause_to_s : (len > PO.mid_pause_from_s ? PO.mid_pause_to_s : len);
    if (target < len) { const cut = len - target; const m = a + target / 2; keep.push([cur, m]); cur = m + cut; }
  }
  let trailKept = 0;
  if (cur !== null) keep.push([cur, rawDur]); else { const [a, b] = sil[sil.length - 1]; trailKept = Math.min(b - a, tail); }
  if (cutAt == null && trailKept < tail - 0.01) keep.push([rawDur, rawDur, tail - trailKept]);   // raw ends too tight: pad to tail_s
  if (cutAt != null) { const k2 = keep.filter(([a, b, g]) => g == null && a < cutAt).map(([a, b]) => [a, Math.min(b, cutAt)]); keep.length = 0; keep.push(...k2, [cutAt, cutAt, tail]); } // cut + silent tail
  // minimum pause at line ends: post.sentence_gap_min_s at every line end, post.para_gap_s after lines ending in '¶'
  // (TTS often runs sentences together; the extra silence is inserted in the real gap found near the SRT boundary)
  const inserts = []; // [rawTime, seconds]
  if (PO.sentence_gap_min_s || PO.para_gap_s) {
    const cuesB = parseSrt(P('raw.srt')); const cnB = cuesB.map((c) => norm(c.text));
    const csB = []; { let o = 0; for (const c of cnB) { csB.push(o); o += c.length; } }
    const tAt = (x) => { for (let i = 0; i < cuesB.length; i++) { const a = csB[i], b = a + cnB[i].length; if (x <= b || i === cuesB.length - 1) { const f = cnB[i].length ? Math.min(1, Math.max(0, (x - a) / cnB[i].length)) : 0; return cuesB[i].start + f * (cuesB[i].end - cuesB[i].start); } } return 0; };
    const sdG = sh('ffmpeg', ['-hide_banner', '-i', P('_dec.wav'), '-af', `silencedetect=n=${PO.gap_silence_db ?? -40}dB:d=0.02`, '-f', 'null', '-'], { quiet: true });
    const SG = [...sdG.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]); const EG = [...sdG.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
    const gaps = SG.map((s, i) => [s, EG[i] ?? rawDur]);
    // post.breath_db (e.g. -33): low-energy region at a line boundary (synthetic breath, room noise) is replaced
    // by clean silence (room tone is added later) instead of only being lengthened
    let gapsB = [];
    if (PO.breath_db != null) {
      const sdB = sh('ffmpeg', ['-hide_banner', '-i', P('_dec.wav'), '-af', `silencedetect=n=${PO.breath_db}dB:d=0.06`, '-f', 'null', '-'], { quiet: true });
      const SB = [...sdB.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => +m[1]); const EB = [...sdB.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
      gapsB = SB.map((s, i) => [Math.max(0, s), EB[i] ?? rawDur]);
    }
    let o = 0;
    ttsLines.forEach((l, i) => {
      o += norm(l.split('⟂')[0]).length; if (i === ttsLines.length - 1 || (cutAt != null && l.includes('⟂'))) return;
      const want = /¶\s*$/.test(l) && PO.para_gap_s ? PO.para_gap_s : PO.sentence_gap_min_s; if (!want) return;
      const tE = tAt(o), tN = tAt(o + 0.0001);
      // the gap must overlap the SRT boundary window [end of this cue, start of next]; pick the largest overlap
      // (never the longest gap nearby: that can be a pause inside the phrase, e.g. before a separable particle)
      const w0 = tE - 0.1, w1 = Math.max(tE, tN) + 0.1, ov = ([a, b]) => Math.min(b, w1) - Math.max(a, w0);
      const near = gaps.filter((g) => ov(g) > 0).sort((x, y) => ov(y) - ov(x))[0];
      if (!near) { console.log(`  line ${i + 1}: no gap found near ${tE.toFixed(2)} s, pause not added`); return; }
      const len = near[1] - near[0]; const kept = len > PO.long_pause_from_s ? PO.long_pause_to_s : (len > PO.mid_pause_from_s ? PO.mid_pause_to_s : len);
      const bz = gapsB.filter((g) => g[0] <= near[1] && g[1] >= near[0] && ov(g) > 0).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
      if (bz && bz[1] - bz[0] > 0.1) {   // the low-energy region (breath) becomes the pause
        const a = bz[0] + 0.03, b = bz[1] - 0.03; const lenB = b - a;
        const tot = Math.max(want, Math.min(lenB, PO.long_pause_to_s));
        // post.breath_para_only: keep a (quieter) breath only after paragraph lines (¶), clean silence elsewhere;
        // post.breath_para_gain_db overrides breath_gain_db there
        // post.breath_before_long_words (e.g. 10): also keep the breath before a line with at least that many words
        const nextWords = i + 1 < ttsLines.length ? ttsLines[i + 1].split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
        const isPara = /¶\s*$/.test(l) || (PO.breath_before_long_words != null && nextWords >= PO.breath_before_long_words);
        const bGain = isPara && PO.breath_para_gain_db != null ? PO.breath_para_gain_db : PO.breath_gain_db;
        if (bGain != null && (!PO.breath_para_only || isPara)) {   // keep the breath, quieter (sounds human), pad with silence to the wanted length
          const keepLen = Math.min(lenB, tot);
          inserts.push([a, tot - keepLen, b, { from: b - keepLen, gain: Math.pow(10, bGain / 20) }]);
        } else inserts.push([a, tot, b]);  // replace by clean silence
      } else if (kept < want) inserts.push([(near[0] + near[1]) / 2, want - kept]);
    });
    if (inserts.length) console.log('pauses added:', inserts.map(([t, d, e]) => e != null ? `${t.toFixed(2)}-${e.toFixed(2)}s=>${d.toFixed(2)}` : `${t.toFixed(2)}s+${d.toFixed(2)}`).join(' '));
  }
  // apply: [t, d] = insert d s of silence at raw t; [t, d, e] = replace raw [t, e] by d s of silence.
  // A gap entry in keep is [t, t, seconds].
  for (const [t, d, e0, br] of inserts.sort((x, y) => x[0] - y[0])) {
    const e = e0 ?? t;
    const out = []; let placed = false;
    for (const seg of keep) {
      const [a, b, g] = seg;
      if (g != null || b <= t || a >= e) { out.push(seg); continue; }
      if (a < t) out.push([a, t]);
      if (!placed) { if (d > 0.005) out.push([t, t, d]); if (br) out.push([br.from, e, null, br.gain]); placed = true; }  // silence, then the quiet breath right before the next line
      if (b > e) out.push([e, b]);
    }
    if (!placed) { // t fell in an already shortened pause: put the gap after the last segment ending before t
      let j = -1; out.forEach(([a, b, g], i) => { if (g == null && b <= t) j = i; });
      if (j >= 0) out.splice(j + 1, 0, [out[j][1], out[j][1], d]);
    }
    keep.length = 0; keep.push(...out);
  }
  const mapT = (t) => { let acc = 0; for (const [a, b, g] of keep) { if (g != null) { if (t > a) acc += g; continue; } if (t <= b) return acc + Math.max(0, t - a); acc += b - a; } return acc; };
  // ---------- 5. build filter: trim+concat (short crossfades) -> tempo -> chain -> loudness ----------
  const fade = PO.edit_fade_s ?? 0.008;
  const parts = keep.map(([a, b, g], i) => (g != null
    ? `anullsrc=r=${SR}:cl=mono,atrim=0:${g.toFixed(4)},aformat=sample_fmts=flt[s${i}]`
    : ((fo) => `[0:a]atrim=${a.toFixed(4)}:${b.toFixed(4)},asetpts=PTS-STARTPTS,${keep[i][3] != null ? `volume=${keep[i][3].toFixed(4)},` : ''}afade=t=in:d=${fade},afade=t=out:st=${Math.max(0, b - a - fo).toFixed(4)}:d=${fo}[s${i}]`)(cutAt != null && Math.abs(b - cutAt) < 1e-6 ? 0.06 : fade)));
  const concat = keep.map((_, i) => `[s${i}]`).join('') + `concat=n=${keep.length}:v=0:a=1[cat]`;
  const editedDur = keep.reduce((s, [a, b, g]) => s + (g != null ? g : b - a), 0);
  let tempo = PO.tempo || 1.0;
  if (PO.target_wpm) {
    const words = lines.join(' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    tempo = Math.min(PO.tempo_max || 1.25, Math.max(PO.tempo_min || 0.95, (words / (PO.target_wpm / 60)) > 0 ? editedDur / (words / (PO.target_wpm / 60)) : 1));
  }
  const outDur = editedDur / tempo;
  const endFade = PO.end_fade_s ?? 0.06;
  const chain = [tempo !== 1 ? `atempo=${tempo.toFixed(4)}` : null, ...PO.chain, `afade=t=out:st=${Math.max(0, outDur - endFade).toFixed(4)}:d=${endFade}`].filter(Boolean).join(',');
  // optional very light room: dry + (decaying filtered-noise impulse response) at low level.
  // DISABLED in the kit (post.room.level = 0): the owner heard the old samples (level 0.05) as unpleasantly reverberant;
  // the voice must stay completely dry (no IR, reverb or aecho). Pauses get only a very low room tone (post.room_tone_db).
  const R = PO.room;
  let graph = parts.join(';') + ';' + concat + ';[cat]' + chain + '[out]';
  const inputs = ['-i', P('_dec.wav')];
  if (R && R.level > 0) {
    const tau = R.tau_s ?? 0.07, len = R.length_s ?? 0.35;
    sh('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `aevalsrc='${R.level}*(random(1)*2-1)*exp(-t/${tau})':s=${SR}:d=${len}`, '-af', `highpass=f=${R.highpass_hz ?? 300},lowpass=f=${R.lowpass_hz ?? 5000}`, '-c:a', 'pcm_f32le', P('_ir.wav')]);
    inputs.push('-i', P('_ir.wav'));
    graph = parts.join(';') + ';' + concat + ';[cat]' + chain + `,asplit=2[dry][w];[w][1:a]afir=gtype=none:irnorm=-1[wet];[dry][wet]amix=inputs=2:normalize=0:duration=first[out]`;
  }
  sh('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', graph, '-map', '[out]', '-ar', String(SR), '-c:a', 'pcm_f32le', P('_pre.wav')]);
  // two-pass loudnorm (linear) + safety limiter
  const L = PO.loudness;
  const m1 = sh('ffmpeg', ['-hide_banner', '-i', P('_pre.wav'), '-af', `loudnorm=I=${L.I}:TP=${L.TP}:LRA=${L.LRA}:print_format=json`, '-f', 'null', '-']);
  const j = JSON.parse(m1.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/)[0]);
  const ln = `loudnorm=I=${L.I}:TP=${L.TP}:LRA=${L.LRA}:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true`;
  const tone = PO.room_tone_db != null ? `,aeval=val(0)+${Math.pow(10, PO.room_tone_db / 20).toExponential(3)}*(random(0)*2-1)` : '';
  sh('ffmpeg', ['-v', 'error', '-y', '-i', P('_pre.wav'), '-af', `${ln}${tone},alimiter=limit=${Math.pow(10, (L.TP - 0.3) / 20).toFixed(4)}:attack=1:release=50:level=false,aresample=${SR}`, '-ar', String(SR), '-c:a', 'pcm_s24le', P('voice.wav')]);
  const finalDur = probeDur(P('voice.wav'));

  // ---------- 6. timings ----------
  const cues = parseSrt(P('raw.srt'));
  const scale = finalDur / (editedDur / tempo) ; // ~1, absorbs resampler rounding
  const toFinal = (tRaw) => (mapT(tRaw) / tempo) * scale;
  // char-offset alignment: cue text vs sent TTS text (normalised letters/digits only)
  const ttsNorm = ttsLines.map(norm);
  const cueNorm = cues.map((c) => norm(c.text));
  const total = cueNorm.join('');
  const cueStart = []; { let o = 0; for (const c of cueNorm) { cueStart.push(o); o += c.length; } }
  const timeAt = (off) => {          // raw time at normalised char offset (linear inside its cue)
    for (let i = 0; i < cues.length; i++) {
      const a = cueStart[i], b = a + cueNorm[i].length;
      if (off <= b || i === cues.length - 1) { const f = cueNorm[i].length ? Math.min(1, Math.max(0, (off - a) / cueNorm[i].length)) : 0; return cues[i].start + f * (cues[i].end - cues[i].start); }
    }
    return 0;
  };
  const aligned = cues.length && Math.abs(total.length - ttsNorm.join('').length) <= Math.max(3, total.length * 0.02);
  const sentences = []; let off = 0;
  lines.forEach((line, i) => {
    const n = ttsNorm[i].length;
    let s, e;
    if (aligned) { s = timeAt(off + 0.0001); e = timeAt(off + n); if (cutAt != null && ttsLines[i].includes('⟂')) e = Math.min(cutAt, e); } else { s = (off / ttsNorm.join('').length) * rawDur; e = ((off + n) / ttsNorm.join('').length) * rawDur; }
    off += n;
    // words: distribute by letter count of the DISPLAY words inside the sentence span (estimated)
    const words = line.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    const wl = words.map((w) => Math.max(1, norm(w).length));
    const sum = wl.reduce((x, y) => x + y, 0);
    const fs_ = toFinal(s), fe = toFinal(e);
    let acc = 0;
    const wt = words.map((w, k) => { const a = fs_ + (acc / sum) * (fe - fs_); acc += wl[k]; const b = fs_ + (acc / sum) * (fe - fs_); return { word: w, start: +a.toFixed(3), end: +b.toFixed(3) }; });   // format of the caption module: {word,start,end}
    sentences.push({ i, text: line, tts: ttsLines[i], start: +fs_.toFixed(3), end: +fe.toFixed(3), words: wt });
  });
  const out = {
    voice: { provider: cfg.tts.provider, model: cfg.tts.model_id, voice_id: cfg.tts.voice_id, voice_name: cfg.tts.voice_name },
    duration_s: +finalDur.toFixed(3), sample_rate: SR, tempo_applied: +tempo.toFixed(4),
    timing_source: aligned ? 'sentence: API SRT cues remapped through pause-edit + tempo; words: estimated by letter count' : 'estimated by character proportion (SRT missing or misaligned)',
    word_timing: 'estimated', sentences,
  };
  fs.writeFileSync(P('voice.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(P('post.log'), log.join('\n') + '\n');
  for (const f of ['_dec.wav', '_pre.wav', '_ir.wav']) fs.rmSync(P(f), { force: true });
  console.log(JSON.stringify({ out: P('voice.wav'), duration_s: out.duration_s, tempo: out.tempo_applied, sentences: sentences.length, aligned, secs: ((Date.now() - T0) / 1000).toFixed(1) }));
}
main().catch((e) => { console.error(e.message); process.exit(1); });
