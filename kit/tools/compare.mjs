#!/usr/bin/env node
// compare.mjs — ghép cạnh nhau: ảnh tham chiếu (co về cao 1920, giữ tỉ lệ) | một khung của MP4. Kèm PSNR nếu cùng kích thước.
//   node kit/tools/compare.mjs <ảnh tham chiếu> <video.mp4> [--t 2.5 | --frame 150] [--out file.png] [--psnr]
// Mặc định ghi cạnh video: <video>_compare_f000150.png (thư mục out/ của dự án).
import fs from 'fs';
import path from 'path';
import { FPS, UserError, num, numOpt, parseArgs, rel, runMain, say } from './lib/common.mjs';
import { YUV2RGB, probeVideo, psnrImageVsVideo, run } from './lib/ff.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['t', 'frame', 'out'], bool: ['psnr'], tool: 'compare.mjs' });
  const [refArg, vidArg] = pos;
  if (!refArg || !vidArg) throw new UserError('Thiếu tham số.', 'Cú pháp: node kit/tools/compare.mjs <ảnh tham chiếu.png|jpg> <video.mp4> --t 2.5');
  const ref = path.resolve(process.cwd(), refArg), vid = path.resolve(process.cwd(), vidArg);
  if (!fs.existsSync(ref)) throw new UserError(`Không thấy ảnh tham chiếu ${refArg}.`, 'Kiểm tra đường dẫn.');
  if (!fs.existsSync(vid)) throw new UserError(`Không thấy video ${vidArg}.`, 'Kiểm tra đường dẫn (thường ở projects/<tên>/out/).');
  const { v } = await probeVideo(vid);
  const nFrames = Number(v.nb_read_packets ?? v.nb_frames);
  let n = opt.frame !== undefined ? numOpt(opt, 'frame', 0, { min: 0, int: true }) : Math.round(numOpt(opt, 't', 0, { min: 0 }) * FPS);
  if (n >= nFrames) throw new UserError(`Video chỉ có ${nFrames} khung (0…${nFrames - 1}), không có khung ${n}.`, 'Chọn --t hoặc --frame nhỏ hơn.');
  const H = v.height;
  const out = opt.out ? path.resolve(process.cwd(), opt.out) : vid.replace(/\.mp4$/i, '') + `_compare_f${String(n).padStart(6, '0')}.png`;
  const fc = `[0:v]scale=-2:${H}:flags=lanczos,format=rgb24,pad=iw+16:ih:0:0:color=0x202020[a];[1:v]select=eq(n\\,${n}),setpts=PTS-STARTPTS,${YUV2RGB}[b];[a][b]hstack=inputs=2`;
  const r = await run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', ref, '-i', vid, '-filter_complex', fc, '-frames:v', '1', out]);
  if (r.code !== 0 || !fs.existsSync(out)) throw new UserError(`ffmpeg không ghép được: ${r.err.trim().split('\n').pop()}`, 'Kiểm tra ảnh tham chiếu đọc được (PNG/JPG) và video không hỏng.');
  say(`Đã ghi ${rel(out)}  (trái: tham chiếu co về cao ${H}; phải: khung ${n} = ${num(n / FPS, 3)} s của video)`);
  // PSNR khi ảnh cùng cỡ với video (ví dụ PNG chụp của chính khung đó)
  const pr = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ref]);
  const [rw, rh] = pr.out.trim().split(',').map(Number);
  if (rw === v.width && rh === v.height) {
    const db = await psnrImageVsVideo(ref, vid, n);
    say(`PSNR (RGB) ảnh tham chiếu ↔ khung ${n}: ${db === Infinity ? 'vô cực (trùng khít)' : num(db, 2) + ' dB'}${db >= 38 ? ' — đạt (≥ 38 dB, không lệch màu)' : ' — DƯỚI 38 dB: nghi lệch màu hoặc khác khung'}`);
    if (opt.psnr && db < 38) return 3;
  } else if (opt.psnr) say(`Không đo PSNR: ảnh ${rw}×${rh} khác cỡ video ${v.width}×${v.height}.`);
  return 0;
});
