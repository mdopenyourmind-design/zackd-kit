#!/usr/bin/env node
// verify.mjs — kiểm MP4 bằng ffprobe: rộng, cao, fps, số khung (= thời lượng × 60), pix_fmt, color_space BT.709, H.264.
//   node kit/tools/verify.mjs <file.mp4> [--frames 420 | --duration 7] [--scale 1|2] [--audio] [--project <tên>]
// Trượt bất kỳ mục nào → thoát mã 2.
import fs from 'fs';
import path from 'path';
import { FPS, BASE_W, BASE_H, UserError, num, numOpt, parseArgs, resolveProject, runMain, say, scaleOpt, writeReport } from './lib/common.mjs';
import { probeVideo } from './lib/ff.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['frames', 'duration', 'scale', 'project', 'only'], bool: ['audio'], tool: 'verify.mjs' });
  const file = pos[0] && path.resolve(process.cwd(), pos[0]);
  if (!file || !fs.existsSync(file)) throw new UserError(`Không thấy file video ${pos[0] ?? ''}.`, 'Cú pháp: node kit/tools/verify.mjs projects/<tên>/out/<tên>_1080x1920_60.mp4');
  const scale = scaleOpt(opt), W = BASE_W * scale, H = BASE_H * scale;
  const { v, a, format } = await probeVideo(file);
  if (!v) throw new UserError('File không có luồng hình.', 'Ghép lại bằng encode.mjs.');
  const n = Number(v.nb_read_packets ?? v.nb_frames);
  const vdur = Number(v.duration ?? format.duration);
  let expect = opt.frames !== undefined ? numOpt(opt, 'frames', 0, { min: 1, int: true })
    : opt.duration !== undefined ? Math.round(numOpt(opt, 'duration', 0, { min: 0.01 }) * FPS) : Math.round(vdur * FPS);
  const rate = (s) => { const [x, y] = String(s || '0/1').split('/').map(Number); return y ? x / y : x; };
  const checks = [
    ['codec', v.codec_name, 'h264', v.codec_name === 'h264'],
    ['rộng', v.width, W, v.width === W],
    ['cao', v.height, H, v.height === H],
    ['fps (r_frame_rate)', v.r_frame_rate, `${FPS}/1`, Math.abs(rate(v.r_frame_rate) - FPS) < 1e-6],
    ['fps (avg_frame_rate)', v.avg_frame_rate, `${FPS}/1`, Math.abs(rate(v.avg_frame_rate) - FPS) < 1e-3],
    ['số khung', n, expect, n === expect],
    ['thời lượng × 60', num(vdur * FPS, 2), expect, Math.abs(vdur * FPS - expect) < 0.5],
    ['pix_fmt', v.pix_fmt, 'yuv420p', v.pix_fmt === 'yuv420p'],
    ['color_space', v.color_space, 'bt709', v.color_space === 'bt709'],
    ['color_primaries', v.color_primaries, 'bt709', v.color_primaries === 'bt709'],
    ['color_transfer', v.color_transfer, 'bt709', v.color_transfer === 'bt709'],
    ['color_range', v.color_range, 'tv', v.color_range === 'tv'],
  ];
  if (opt.audio) checks.push(['âm thanh', a ? `${a.codec_name}` : 'không có', 'có', !!a]);
  const line = `ffprobe: ${v.codec_name} ${v.profile || ''} ${v.width}x${v.height} ${v.r_frame_rate} ${v.pix_fmt} ${v.color_space}/${v.color_primaries}/${v.color_transfer}/${v.color_range} ${n} khung ${num(vdur, 3)} s${a ? ` + âm thanh ${a.codec_name}` : ''}`;
  say(line);
  let bad = 0;
  for (const [k, got, want, ok] of checks) { if (!ok) bad++; say(`  ${ok ? 'ĐẠT ' : 'TRƯỢT'}  ${k.padEnd(22)} ${String(got).padEnd(10)} (cần ${want})`); }
  let p = null;
  if (opt.project) { try { p = resolveProject(opt.project, { only: opt.only }); } catch {} }
  if (bad) {
    const hint = checks.filter((c) => !c[3]).map((c) => c[0]).join(', ');
    say(`\nTRƯỢT ${bad} mục: ${hint}.`);
    say('→ Cách sửa: số khung sai → chụp đủ khung rồi ghép lại (capture rồi encode); kích thước sai → kiểm --scale; màu/pix_fmt sai → chỉ ghép bằng encode.mjs (đã ghi BT.709 tường minh).');
    if (p) writeReport(p, 'verify', { ok: false, reason: `trượt: ${hint}`, line });
    return 2;
  }
  say('ĐẠT mọi mục.');
  if (p) writeReport(p, 'verify', { ok: true, line, summary: `${v.width}x${v.height} ${v.r_frame_rate} ${n} khung ${v.pix_fmt} ${v.color_space}` });
  return 0;
});
