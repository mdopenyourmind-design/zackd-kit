#!/usr/bin/env node
// kit/tools/mux.mjs — M15 Zack D (viết mới). Ghép _work/audio/mix.wav vào MP4 đã build: hình stream copy (không nén lại),
// tiếng AAC-LC 48 kHz stereo 384 kbps (khuyến nghị YouTube, D:\kit\BUILD BASE\08_research\R5_claude_code_audio_post.md §3), moov ở đầu.
//
//   node kit/tools/mux.mjs --project <tên> [--video <file.mp4>] [--audio <file.wav>] [--force]
//
// Vào: MP4 chính trong projects/<tên>/out/ (<tên>_1080x1920_60.mp4, bỏ *_draft / *_audio) + projects/<tên>/_work/audio/mix.wav.
// Ra:  cùng thư mục, tên <gốc>_audio.mp4. KHÔNG BAO GIỜ ghi đè file gốc. File _audio đã có -> cần --force (chỉ ghi đè file _audio).
// Trước khi ghép: độ dài mix.wav phải = số khung × 800 mẫu (± 1 khung), nếu không -> dừng (chạy lại audio_render).
// Mã thoát: 0 xong · 22 thiếu file · 24 ghép lỗi / độ dài lệch · 1 lỗi khác.
import fs from 'fs';
import path from 'path';
import { parseArgs, projectOf, runMain, say, relRoot, num, ff, findVideo, videoInfo, AudioError, EXIT, SAMPLES_PER_FRAME } from '../audio/util.mjs';

const USAGE = 'node kit/tools/mux.mjs --project <tên> [--video file.mp4] [--audio mix.wav] [--force]';
runMain(async () => {
  const { opt } = parseArgs(process.argv.slice(2), { value: ['project', 'video', 'audio'], bool: ['force'], usage: USAGE });
  if (opt.help) { say(USAGE); return 0; }
  const p = projectOf(opt.project, USAGE);
  const video = opt.video ? path.resolve(process.cwd(), opt.video) : findVideo(p);
  if (!video || !fs.existsSync(video)) throw new AudioError(`Không thấy MP4 trong ${relRoot(p.out)}.`, `Build hình trước: node kit/tools/build.mjs ${p.name}`, EXIT.MISSING);
  const audio = opt.audio ? path.resolve(process.cwd(), opt.audio) : path.join(p.work, 'mix.wav');
  if (!fs.existsSync(audio)) throw new AudioError(`Không thấy ${relRoot(audio)}.`, `Chạy: node kit/tools/audio_render.mjs --project ${p.name}`, EXIT.MISSING);
  if (/_audio\.mp4$/i.test(video)) throw new AudioError('MP4 vào đã là bản có tiếng (_audio).', 'Chỉ ghép vào MP4 hình gốc.', EXIT.MUX_FAIL);
  const out = video.replace(/\.mp4$/i, '_audio.mp4');
  if (path.resolve(out) === path.resolve(video)) throw new AudioError('Tên ra trùng file gốc.', '', EXIT.MUX_FAIL);
  if (fs.existsSync(out) && !opt.force) throw new AudioError(`${relRoot(out)} đã có.`, 'Thêm --force để ghi đè (chỉ file _audio, file gốc không bị đụng).', EXIT.MUX_FAIL);

  const vi = videoInfo(video), want = vi.frames * SAMPLES_PER_FRAME;
  // độ dài WAV: đọc header (chunk data), không nạp cả file
  const fd = fs.openSync(audio, 'r'), head = Buffer.alloc(4096); fs.readSync(fd, head, 0, 4096, 0); fs.closeSync(fd);
  let pos = 12, ch = 2, bits = 24, sr = 48000, dataLen = null;
  while (pos + 8 <= head.length) { const id = head.toString('ascii', pos, pos + 4), sz = head.readUInt32LE(pos + 4);
    if (id === 'fmt ') { ch = head.readUInt16LE(pos + 10); sr = head.readUInt32LE(pos + 12); bits = head.readUInt16LE(pos + 22); }
    if (id === 'data') { dataLen = sz; break; } pos += 8 + sz + (sz & 1); }
  if (dataLen == null) throw new AudioError(`${relRoot(audio)} không phải WAV PCM.`, '', EXIT.MUX_FAIL);
  const samples = dataLen / (ch * bits / 8) * (48000 / sr);
  if (Math.abs(samples - want) > SAMPLES_PER_FRAME) throw new AudioError(`Độ dài tiếng ${num(samples / 48000, 3)} s lệch hình ${num(vi.duration, 3)} s quá 1 khung.`, `Chạy lại audio_render (MP4 có thể vừa được build lại): node kit/tools/audio_render.mjs --project ${p.name}`, EXIT.MUX_FAIL);

  const tmp = out + '.part.mp4';
  ff(['-y', '-v', 'error', '-i', video, '-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '384k', '-ar', '48000', '-ac', '2', '-metadata:s:a:0', 'language=deu',
    '-movflags', '+faststart', '-t', vi.duration.toFixed(6), tmp], { label: 'mux' });
  fs.renameSync(tmp, out);
  const vo = videoInfo(out);
  say(`mux ${p.name}: ${relRoot(video)} + ${relRoot(audio)}`);
  say(`  → ${relRoot(out)} · ${(fs.statSync(out).size / 1048576).toFixed(1)} MB · hình ${vo.frames} khung (copy) · tiếng ${vo.a ? `${vo.a.codec_name} ${vo.a.sample_rate} Hz ${vo.a.channels} kênh ${Math.round(+vo.a.bit_rate / 1000)} kbps ${num(+vo.a.duration, 3)} s` : 'KHÔNG CÓ'}`);
  if (!vo.a || vo.frames !== vi.frames) throw new AudioError('MP4 ra thiếu tiếng hoặc lệch số khung.', 'Xem lại file vào.', EXIT.MUX_FAIL);
  say(`  kiểm: node kit/tools/verify_mp4.mjs ${relRoot(out)} --loud`);
  return 0;
});
