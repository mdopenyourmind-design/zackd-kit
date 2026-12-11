#!/usr/bin/env node
// kit/tools/audio_render.mjs — M15 Zack D. Dựng âm thanh của một dự án từ projects/<tên>/audio.json.
// NGUỒN GỐC: ý tưởng và luồng từ D:\kit\KURZGESAGT STYLE\tools\audio_render.mjs (viết lại cho kit này: không trích sự kiện từ trang,
// sự kiện khai trong audio.json; không m4a/mp3 xem trước; ghi đủ 4 stem).
//
//   node kit/tools/audio_render.mjs --project <tên> [--no-voice] [--quiet]
//
// Ghi: projects/<tên>/_work/audio/{music,sfx,voice,mix}.wav (48 kHz, 24-bit, stereo, đúng số khung × 800 mẫu) + mix.json
//      (cấu hình đã chuẩn hoá, nhạc, SFX giữ/bỏ + lý do, mức, đo ffmpeg ebur128 của mix.wav, sha256).
// Mã thoát: 0 xong · 22 thiếu dự án/audio.json/MP4 · 23 audio.json sai (mã A01…A16) · 1 lỗi khác.
import fs from 'fs';
import path from 'path';
import { parseArgs, projectOf, runMain, say, relRoot, num, r2 } from '../audio/util.mjs';
import { renderProject } from '../audio/render.mjs';
import { ebur128 } from '../audio/meter.mjs';
import { TARGET } from '../audio/mix.mjs';
import { formatIssues } from '../audio/schema.mjs';

const USAGE = 'node kit/tools/audio_render.mjs --project <tên> [--no-voice] [--quiet]';
runMain(async () => {
  const { opt } = parseArgs(process.argv.slice(2), { value: ['project'], bool: ['no-voice', 'quiet'], usage: USAGE });
  if (opt.help) { say(USAGE); return 0; }
  const p = projectOf(opt.project, USAGE), t0 = performance.now();
  const log = opt.quiet ? null : say;
  say(`audio_render ${p.name}${opt['no-voice'] ? ' (--no-voice)' : ''}`);
  const r = renderProject(p, { noVoice: !!opt['no-voice'], log });
  if (r.warnings.length) say(formatIssues({ errors: [], warnings: r.warnings }));
  for (const [k, b] of Object.entries(r.buffers)) fs.writeFileSync(path.join(p.work, `${k}.wav`), b);
  const mixF = path.join(p.work, 'mix.wav'), m = ebur128(mixF);
  const out = {
    generated: 'kit/tools/audio_render.mjs', project: p.name, options: { noVoice: !!opt['no-voice'] },
    video: r.video ? { file: relRoot(r.video.file), frames: r.video.frames, duration: r.video.duration } : null,
    config: { ...r.cfg, voice: r.cfg.voice.map(({ abs, ...v }) => v) }, targets: TARGET, ...r.info,
    measured: { ffmpeg: m }, sha256: r.sha, renderMs: Math.round(performance.now() - t0),
  };
  fs.writeFileSync(path.join(p.work, 'mix.json'), JSON.stringify(out, null, 1));
  const I = r.info;
  say(`  mix.wav: ${num(m.I)} LUFS · true peak ${num(m.TP)} dBTP · LRA ${num(m.LRA)} LU · limiter giảm ${num(I.master.limiterGrDb)} dB`);
  if (I.music && I.voiceUsed) say(`  nhạc dưới giọng: ${num(I.music.marginDb)} dB (đích ${TARGET.bedUnderVo})`);
  for (const d of I.sfx.dropped) say(`  bỏ SFX ${d.type} @${d.t} s: ${d.why}`);
  say(`  sha256 ${r.sha.slice(0, 16)}… · ${I.samples} mẫu = ${I.frames} khung · ${r2((performance.now() - t0) / 1000)} s`);
  say(`  → ${relRoot(p.work)}/{music,sfx,voice,mix}.wav + mix.json`);
  return 0;
});
