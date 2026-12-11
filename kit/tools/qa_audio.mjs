#!/usr/bin/env node
// kit/tools/qa_audio.mjs — M15 Zack D. Cổng kiểm âm thanh của một dự án (đọc _work/audio/*.wav + mix.json do audio_render ghi).
// NGUỒN GỐC: ý tưởng cổng từ D:\kit\KURZGESAGT STYLE\tools\qa_audio.mjs (viết lại theo chuẩn Shorts của kit này, bảng tiếng Việt).
// Số đo lấy từ FILE (ffmpeg ebur128 cho LUFS / true peak / LRA; đọc mẫu cho clip / im lặng / click / độ dài), không tin số của bộ trộn.
//
//   node kit/tools/qa_audio.mjs --project <tên> [--no-determinism] [--json <file>]
//
// Cổng (ĐẠT / TRƯỢT; CẢNH BÁO không làm trượt):
//   LUFS tích hợp −14 ± 1 · true peak ≤ −1,5 dBTP · nhạc dưới giọng 12–20 dB (trung vị momentary khi đang nói, đo từ voice.wav vs music.wav)
//   ≤ 4 SFX trong mọi cửa sổ 1 s · không mẫu nào chạm 0 dBFS · không im lặng > 1,5 s ngoài "quiet" của audio.json
//   độ dài = số khung MP4 × 800 mẫu ± 1 khung · đầu/cuối không click (mẫu đầu/cuối < −60 dBFS)
//   tất định: dựng lại 2 lần trong tiến trình -> SHA-256 cả hai trùng nhau VÀ trùng mix.wav trên đĩa · định dạng 48 kHz stereo 24-bit
//   (CẢNH BÁO) DC, tương quan L/R < 0,3, giọng không đúng −16 LUFS ± 1, có SFX bị bỏ. (THÔNG TIN) LRA.
// Ghi projects/<tên>/_work/audio/qa_audio.json. Mã thoát: 0 đạt · 21 trượt · 22 thiếu file · 23 audio.json sai · 1 lỗi khác.
import fs from 'fs';
import path from 'path';
import { parseArgs, projectOf, runMain, say, relRoot, num, r2, sha256, table, findVideo, videoInfo, readJson, AudioError, EXIT, SAMPLES_PER_FRAME } from '../audio/util.mjs';
import { readWav } from '../audio/wav.mjs';
import { ebur128, blockRmsDb, lufs } from '../audio/meter.mjs';
import { activity, marginOf, TARGET } from '../audio/mix.mjs';
import { maxPerWindow, GLOBAL } from '../audio/sfx.mjs';
import { renderProject, loadConfig } from '../audio/render.mjs';

const USAGE = 'node kit/tools/qa_audio.mjs --project <tên> [--no-determinism] [--json <file>]';
runMain(async () => {
  const { opt } = parseArgs(process.argv.slice(2), { value: ['project', 'json'], bool: ['no-determinism'], usage: USAGE });
  if (opt.help) { say(USAGE); return 0; }
  const p = projectOf(opt.project, USAGE);
  const F = (k) => path.join(p.work, k);
  for (const k of ['mix.wav', 'music.wav', 'sfx.wav', 'voice.wav', 'mix.json'])
    if (!fs.existsSync(F(k))) throw new AudioError(`Thiếu ${relRoot(F(k))}.`, `Chạy trước: node kit/tools/audio_render.mjs --project ${p.name}`, EXIT.MISSING);
  const mj = readJson(F('mix.json')), { cfg } = loadConfig(p);
  const rows = [];
  const gate = (name, value, status, need) => rows.push({ name, value, status, need });
  const PASS = 'ĐẠT', FAIL = 'TRƯỢT', WARN = 'CẢNH BÁO', INFO = 'THÔNG TIN', SKIP = 'BỎ QUA';

  // 1. loudness (ffmpeg)
  const m = ebur128(F('mix.wav'));
  gate('LUFS tích hợp', `${num(m.I)} LUFS`, Math.abs(m.I - TARGET.masterLufs) <= TARGET.masterTol ? PASS : FAIL, `${TARGET.masterLufs} ± ${TARGET.masterTol}`);
  gate('True peak', `${num(m.TP)} dBTP`, m.TP <= TARGET.tpGate ? PASS : FAIL, `≤ ${num(TARGET.tpGate)}`);
  gate('LRA', `${num(m.LRA)} LU`, INFO, 'chỉ ghi lại (Shorts có giọng thường 2–8 LU)');

  // 2. đọc mẫu
  const mix = readWav(F('mix.wav')), vo = readWav(F('voice.wav')), mu = readWav(F('music.wav'));
  const raw = fs.readFileSync(F('mix.wav'));
  const fmtOk = mix.sr === 48000 && raw.readUInt16LE(22) === 2 && raw.readUInt16LE(34) === 24;
  gate('Định dạng mix.wav', `${mix.sr} Hz · ${raw.readUInt16LE(22)} kênh · ${raw.readUInt16LE(34)}-bit`, fmtOk ? PASS : FAIL, '48000 Hz · 2 kênh · 24-bit');
  const N = mix.L.length;

  // 3. nhạc dưới giọng (stem)
  const hasVo = mj.voiceUsed && lufs(vo) > -70;
  if (hasVo && mj.music) {
    const act = activity(vo, mj.voice.clips), { margin, blocks } = marginOf(vo, mu, act);
    gate('Nhạc dưới giọng', `${num(margin)} dB (${blocks} khối 100 ms đang nói)`, margin != null && margin >= TARGET.bedGate[0] && margin <= TARGET.bedGate[1] ? PASS : FAIL, `${TARGET.bedGate[0]}–${TARGET.bedGate[1]} dB`);
    const vI = lufs(vo);
    gate('Giọng (mốc)', `${num(vI)} LUFS`, Math.abs(vI - TARGET.voLufs) <= 1 ? PASS : WARN, `${TARGET.voLufs} ± 1 (stem giọng)`);
  } else gate('Nhạc dưới giọng', hasVo ? 'không có nhạc' : 'không có giọng', SKIP, 'chỉ đo khi có cả giọng và nhạc');

  // 4. mật độ SFX
  const kept = mj.sfx.kept.map((e) => e.t), w = maxPerWindow(kept);
  gate('SFX trong 1 giây (lớn nhất)', `${w.max}${w.at != null ? ` (cửa sổ từ ${num(w.at, 2)} s)` : ''} · tổng ${kept.length}`, w.max <= GLOBAL.maxPerSec ? PASS : FAIL, `≤ ${GLOBAL.maxPerSec}`);
  gate('SFX bị bỏ khi thưa', mj.sfx.dropped.length ? mj.sfx.dropped.map((d) => `${d.type}@${d.t}`).join(', ') : '0', mj.sfx.dropped.length ? WARN : PASS, 'xem lý do trong mix.json');

  // 5. clip
  let clip = 0, sl = 0, sr = 0, slr = 0, sll = 0, srr = 0;
  for (let i = 0; i < N; i++) { const a = mix.L[i], b = mix.R[i]; if (Math.abs(a) >= 0.99997 || Math.abs(b) >= 0.99997) clip++; sl += a; sr += b; slr += a * b; sll += a * a; srr += b * b; }
  gate('Mẫu chạm 0 dBFS (clip)', clip, clip ? FAIL : PASS, '0');

  // 6. im lặng ngoài ý muốn (khung 50 ms < −60 dBFS)
  const hop = 0.05, rms = blockRmsDb(mix, hop), quiet = cfg.quiet || [];
  let run = 0, worst = 0, worstAt = null;
  for (let b = 0; b <= rms.length; b++) {
    const t = b * hop, allowed = quiet.some(([a, c]) => t >= a && t + hop <= c);
    if (b < rms.length && rms[b] < -60 && !allowed) run++;
    else { if (run * hop > worst) { worst = run * hop; worstAt = (b - run) * hop; } run = 0; }
  }
  gate('Im lặng dài nhất (ngoài quiet)', `${num(worst, 2)} s${worstAt != null && worst > 0 ? ` từ ${num(worstAt, 2)} s` : ''}`, worst <= 1.5 ? PASS : FAIL, '≤ 1,5 s (ngưỡng −60 dBFS)');

  // 7. độ dài khớp video
  const vf = findVideo(p);
  if (vf) {
    const vi = videoInfo(vf), want = vi.frames * SAMPLES_PER_FRAME, diff = N - want;
    gate('Độ dài so với video', `${N} mẫu vs ${want} (${vi.frames} khung) · lệch ${num(diff / SAMPLES_PER_FRAME, 2)} khung`, Math.abs(diff) <= SAMPLES_PER_FRAME ? PASS : FAIL, '± 1 khung (800 mẫu)');
  } else gate('Độ dài so với video', 'không thấy MP4 trong out/', FAIL, 'cần MP4 để so');

  // 8. đầu / cuối không click
  const e0 = Math.max(Math.abs(mix.L[0]), Math.abs(mix.R[0])), e1 = Math.max(Math.abs(mix.L[N - 1]), Math.abs(mix.R[N - 1]));
  const db = (v) => (v > 0 ? num(20 * Math.log10(v)) : '−∞');
  gate('Đầu / cuối không click', `mẫu đầu ${db(e0)} · mẫu cuối ${db(e1)} dBFS`, e0 < 0.001 && e1 < 0.001 ? PASS : FAIL, '< −60 dBFS');

  // 9. DC, tương quan
  const dc = Math.max(Math.abs(sl / N), Math.abs(sr / N)), corr = slr / Math.sqrt(sll * srr + 1e-30);
  gate('DC offset', dc.toExponential(1), dc < 0.001 ? PASS : WARN, '< 0,001');
  gate('Tương quan L/R (an toàn mono)', num(corr, 2), corr >= 0.3 ? PASS : WARN, '≥ 0,3');

  // 10. tất định
  const disk = sha256(raw);
  if (opt['no-determinism']) gate('Tất định (2 lần dựng)', 'không chạy (--no-determinism)', WARN, 'SHA-256 trùng');
  else {
    const noVoice = !!mj.options?.noVoice;
    const a = renderProject(p, { noVoice }).sha, b = renderProject(p, { noVoice }).sha;
    gate('Tất định (2 lần dựng)', `${a.slice(0, 12)}… / ${b.slice(0, 12)}… / đĩa ${disk.slice(0, 12)}…`, a === b && a === disk ? PASS : FAIL, 'lần 1 = lần 2 = mix.wav trên đĩa');
    var shaRuns = [a, b];
  }

  const fail = rows.some((r) => r.status === FAIL), verdict = fail ? FAIL : PASS;
  const out = { project: p.name, verdict, measured: { I: m.I, TP: m.TP, LRA: m.LRA, Smax: m.Smax, maxSfxPerSec: w.max, sfxCount: kept.length, samples: N },
    sha256: { disk, runs: typeof shaRuns !== 'undefined' ? shaRuns : null }, gates: rows };
  fs.writeFileSync(F('qa_audio.json'), JSON.stringify(out, null, 1));
  if (opt.json) fs.writeFileSync(path.resolve(process.cwd(), opt.json), JSON.stringify(out, null, 1));
  say(`qa_audio ${p.name}: ${verdict}\n` + table(['Cổng', 'Đo được', 'Kết quả', 'Cần'], rows.map((r) => [r.name, r.value, r.status, r.need])));
  say(`→ ${relRoot(F('qa_audio.json'))}`);
  return fail ? EXIT.QA_FAIL : 0;
});
