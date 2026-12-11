#!/usr/bin/env node
// kit/tools/verify_mp4.mjs — M15 Zack D. Cổng giao hàng MP4 (Shorts dọc 1080×1920 @ 60 fps, có tiếng).
// NGUỒN GỐC: D:\kit\BUILD BASE\05_skills\studio\html-video-render\kit\verify_mp4.mjs (chép, sửa lại): mặc định 1080×1920 @ 60,
// số khung so với --duration hoặc số khung thật, kiểm tiếng AAC 48 kHz stereo, độ dài tiếng = hình ± 1 khung, --loud theo
// chuẩn kit (−14 ± 1 LUFS; true peak ≤ −1,5 ĐẠT, −1,5…−1,0 CẢNH BÁO, > −1,0 TRƯỢT), BT.709, thông báo tiếng Việt, ffmpeg từ PATH.
//
//   node kit/tools/verify_mp4.mjs <file.mp4> [--duration 12 | --frames 720] [--w 1080 --h 1920 --fps 60] [--loud] [--full]
//                                 [--sheet] [--frames-at 1,4.5] [--compare b.mp4 --at S --dur S] [--no-audio]
//   node kit/tools/verify_mp4.mjs --project <tên> [--loud] ...      (= projects/<tên>/out/<tên>_1080x1920_60_audio.mp4)
// Mã thoát: 0 đạt (có thể kèm CẢNH BÁO) · 25 có mục trượt · 22 thiếu file.
import fs from 'fs';
import path from 'path';
import { parseArgs, runMain, say, num, ff, probe, projectOf, relRoot, AudioError, EXIT, FPS, W, H } from '../audio/util.mjs';

const USAGE = 'node kit/tools/verify_mp4.mjs <file.mp4> | --project <tên>  [--duration s | --frames N] [--loud] [--full] [--sheet] [--frames-at t,t] [--compare b.mp4 --at S --dur S] [--no-audio]';
runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['project', 'duration', 'frames', 'w', 'h', 'fps', 'frames-at', 'compare', 'at', 'dur'], bool: ['loud', 'full', 'sheet', 'no-audio'], usage: USAGE });
  if (opt.help) { say(USAGE); return 0; }
  let file = pos[0] ? path.resolve(process.cwd(), pos[0]) : null;
  if (!file && opt.project) { const p = projectOf(opt.project, USAGE); file = path.join(p.out, `${p.name}_${W}x${H}_${FPS}_audio.mp4`); }
  if (!file || !fs.existsSync(file)) throw new AudioError(`Không thấy file ${file ? relRoot(file) : ''}.`, USAGE, EXIT.MISSING);
  let failed = 0, warned = 0;
  const check = (ok, label, detail = '') => { say(`${ok ? 'ĐẠT     ' : 'TRƯỢT   '}  ${label}${detail ? '  · ' + detail : ''}`); if (!ok) failed++; };
  const warn = (label, detail) => { say(`CẢNH BÁO  ${label}  · ${detail}`); warned++; };
  const info = (label, detail) => say(`THÔNG TIN ${label}  · ${detail}`);
  const stem = file.replace(/\.[^.]+$/, '');
  const FONT = process.platform === 'win32' ? "fontfile='C\\:/Windows/Fonts/arial.ttf':" : '';
  const wantW = +(opt.w || W), wantH = +(opt.h || H), wantFps = +(opt.fps || FPS);

  const j = probe(file), v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio');
  say(`verify_mp4 ${relRoot(file)}`);
  check(!!v, 'luồng hình', v ? `${v.codec_name} ${v.profile || ''} ${v.width}x${v.height} ${v.r_frame_rate} ${v.pix_fmt} ${v.color_space || '?'}/${v.color_primaries || '?'}/${v.color_transfer || '?'}` : '');
  if (!v) return EXIT.VERIFY_FAIL;
  const [fn, fd] = v.r_frame_rate.split('/').map(Number), fps = fn / fd;
  const frames = +(v.nb_read_packets || v.nb_frames || 0), vdur = +(v.duration || j.format.duration);
  info('container', `${(+j.format.size / 1048576).toFixed(1)} MB · ${(+j.format.bit_rate / 1e6).toFixed(1)} Mbps · ${vdur.toFixed(3)} s · ${frames} khung`);
  check(v.codec_name === 'h264', 'codec H.264', v.codec_name);
  check(Math.abs(fps - wantFps) < 1e-3, 'fps', `${fps} (cần ${wantFps})`);
  check(v.width === wantW && v.height === wantH, 'kích thước', `${v.width}x${v.height} (cần ${wantW}x${wantH})`);
  check(v.pix_fmt === 'yuv420p', 'pix_fmt', v.pix_fmt);
  check(v.color_space === 'bt709' && v.color_primaries === 'bt709' && v.color_transfer === 'bt709', 'gắn cờ BT.709', `${v.color_space}/${v.color_primaries}/${v.color_transfer}`);
  const wantFrames = opt.frames ? +opt.frames : opt.duration ? Math.round(+opt.duration * fps) : null;
  if (wantFrames != null) check(frames === wantFrames, 'số khung', `${frames} (cần ${wantFrames})`);
  else check(Math.abs(frames - vdur * fps) < 0.5, 'số khung = thời lượng × fps', `${frames} vs ${num(vdur * fps, 2)}`);
  if (!opt['no-audio']) {
    check(!!a, 'luồng tiếng', a ? `${a.codec_name} ${a.sample_rate} Hz ${a.channels} kênh ${Math.round(+a.bit_rate / 1000)} kbps` : 'không có');
    if (a) {
      check(a.codec_name === 'aac' && +a.sample_rate === 48000 && +a.channels === 2, 'tiếng AAC 48 kHz stereo', `${a.codec_name} ${a.sample_rate} ${a.channels}`);
      const adur = +(a.duration || 0), gap = Math.abs(adur - vdur);
      if (gap <= 1 / fps + 1e-6) check(true, 'độ dài tiếng = hình ± 1 khung', `tiếng ${adur.toFixed(3)} s vs hình ${vdur.toFixed(3)} s`);
      else if (gap < 0.1) warn('độ dài tiếng lệch hình hơn 1 khung', `tiếng ${adur.toFixed(3)} s vs hình ${vdur.toFixed(3)} s`);
      else check(false, 'độ dài tiếng = hình', `tiếng ${adur.toFixed(3)} s vs hình ${vdur.toFixed(3)} s`);
      // bộ mã AAC sẵn của ffmpeg không lấp đủ 384k khi nội dung đơn giản (đo thật: -b:a 384k -> ~280 kbps): chỉ cảnh báo khi < 192 kbps
      if (+a.bit_rate && +a.bit_rate < 192000) warn('bitrate tiếng', `${Math.round(+a.bit_rate / 1000)} kbps (< 192 kbps; mux.mjs đặt 384k)`);
    }
  }
  if (opt.full) {
    const t0 = performance.now(), r = ff(['-v', 'error', '-xerror', '-i', file, '-map', '0', '-f', 'null', '-'], { allowFail: true });
    check(r.status === 0 && !String(r.stderr).trim(), 'giải mã toàn bộ', `${((performance.now() - t0) / 1000).toFixed(0)} s${String(r.stderr).trim() ? ' · ' + String(r.stderr).trim().split('\n').slice(-3).join(' | ') : ''}`);
  }
  if (opt.loud && a) {
    const r = ff(['-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { allowFail: true }), s = String(r.stderr), sum = s.slice(s.lastIndexOf('Summary:'));
    const I = +(/I:\s+(-?[\d.]+) LUFS/.exec(sum) || [])[1], TP = +(/Peak:\s+(-?[\d.]+) dBFS/.exec(sum) || [])[1], LRA = +(/LRA:\s+(-?[\d.]+) LU/.exec(sum) || [])[1];
    check(Math.abs(I + 14) <= 1, 'LUFS tích hợp', `${num(I)} LUFS (cần −14 ± 1)`);
    if (TP <= -1.5) check(true, 'true peak', `${num(TP)} dBTP (≤ −1,5)`);
    else if (TP <= -1.0) warn('true peak', `${num(TP)} dBTP (−1,5…−1,0: AAC có thể chạm −1)`);
    else check(false, 'true peak', `${num(TP)} dBTP (> −1,0)`);
    info('LRA', `${num(LRA)} LU`);
  }
  if (opt.sheet) {
    const out = `${stem}_sheet.jpg`;
    const r = ff(['-y', '-v', 'error', '-i', file, '-vf', `drawtext=${FONT}text='%{pts\\:hms}':x=h/90:y=h/90:fontsize=h/28:fontcolor=white:box=1:boxcolor=black@0.55,fps=12/${vdur.toFixed(3)},scale=270:-1,tile=6x2:padding=4:color=0x202020`, '-frames:v', '1', out], { allowFail: true });
    check(r.status === 0, 'tờ khung (contact sheet)', r.status === 0 ? relRoot(out) : String(r.stderr).slice(-300));
  }
  if (opt['frames-at']) for (const t of String(opt['frames-at']).split(',').map(Number)) {
    const out = `${stem}_f${t.toFixed(3)}.png`, r = ff(['-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', out], { allowFail: true });
    check(r.status === 0, `khung tại ${t} s`, relRoot(out));
  }
  if (opt.compare) {
    const at = String(+(opt.at || 0)), dur = String(+(opt.dur || 5));
    const r = ff(['-ss', at, '-t', dur, '-i', file, '-ss', at, '-t', dur, '-i', path.resolve(process.cwd(), opt.compare), '-lavfi', '[0:v]split[a0][a1];[1:v]split[b0][b1];[a0][b0]psnr;[a1][b1]ssim', '-f', 'null', '-'], { allowFail: true });
    const s = String(r.stderr), psnr = s.match(/PSNR.*average:([\d.inf]+)/)?.[1], ssim = s.match(/SSIM.*All:([\d.]+)/)?.[1];
    info('so sánh', `@${at}s+${dur}s · PSNR ${psnr} dB · SSIM ${ssim} (≥ 45 dB / 0,99 ≈ giống hệt về mắt)`);
  }
  say(failed ? `\n${failed} mục TRƯỢT${warned ? `, ${warned} cảnh báo` : ''}` : `\nmọi mục đạt${warned ? ` (${warned} cảnh báo)` : ''}`);
  return failed ? EXIT.VERIFY_FAIL : 0;
});
