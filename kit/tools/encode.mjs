#!/usr/bin/env node
// encode.mjs — ghép khung PNG → MP4 H.264 (libx264, crf 16, preset slow, yuv420p, BT.709 tường minh, 60 fps).
//   node kit/tools/encode.mjs <dự án> [--only id] [--scale 1|2] [--every N (nháp)] [--from s --to s]
//        [--audio nhac.wav] [--nvenc] [--crf 16] [--preset slow] [--out file.mp4]
// Tên ra: projects/<dự án>/out/<tên>_1080x1920_60.mp4 (nháp: …_60_draft.mp4).
import fs from 'fs';
import path from 'path';
import { FPS, ROOT, UserError, dur, frameName, framesDir, num, numOpt, outVideo, parseArgs, rel, resolveProject, runMain, say, scaleOpt, writeReport } from './lib/common.mjs';
import { run } from './lib/ff.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['only', 'scale', 'every', 'from', 'to', 'audio', 'crf', 'preset', 'out'], bool: ['nvenc'], tool: 'encode.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const scale = scaleOpt(opt), every = numOpt(opt, 'every', 1, { min: 1, max: 120, int: true });
  const crf = numOpt(opt, 'crf', 16, { min: 0, max: 51 });
  const preset = opt.preset || 'slow';
  const dir = framesDir(p, { scale, every });
  let man;
  try { man = JSON.parse(fs.readFileSync(path.join(dir, 'capture.json'), 'utf8')); }
  catch { throw new UserError(`Chưa có khung chụp ở ${rel(dir)}.`, `Chụp trước: node kit/tools/capture.mjs ${p.name}${p.only ? ' --only ' + p.only : ''}${scale > 1 ? ' --scale ' + scale : ''}${every > 1 ? ' --every ' + every : ''}`); }
  const { W, H, frames, duration } = man;
  const from = numOpt(opt, 'from', 0, { min: 0, max: duration }), to = numOpt(opt, 'to', duration, { min: 0, max: duration });
  const f0 = Math.round(from * FPS), f1 = Math.min(frames, Math.round(to * FPS));
  if (f1 <= f0) throw new UserError('Khoảng --from/--to rỗng.', `Độ dài dự án ${num(duration, 2)} s.`);
  const total = f1 - f0;
  // kiểm đủ khung
  const k0 = Math.ceil(f0 / every), k1 = Math.ceil(f1 / every);       // file k ↔ khung i = k·every
  const missing = [];
  for (let k = k0; k < k1; k++) if (!fs.existsSync(path.join(dir, frameName(k)))) missing.push(k);
  if (missing.length) throw new UserError(`Thiếu ${missing.length} khung PNG (đầu tiên: ${frameName(missing[0])}) trong ${rel(dir)}.`, `Chụp nốt (chạy lại sẽ bỏ qua khung đã có): node kit/tools/capture.mjs ${p.name}${p.only ? ' --only ' + p.only : ''}${scale > 1 ? ' --scale ' + scale : ''}${every > 1 ? ' --every ' + every : ''}`);
  let audio = null;
  if (opt.audio) {
    audio = path.resolve(process.cwd(), opt.audio);
    if (!fs.existsSync(audio)) throw new UserError(`Không thấy file âm thanh ${opt.audio}.`, 'Ghi đường dẫn đúng (tính từ thư mục đang đứng, hoặc đường dẫn đầy đủ).');
  }
  const draft = every > 1;
  const out = opt.out ? path.resolve(process.cwd(), opt.out) : outVideo(p, { W, H, draft });
  if (!path.resolve(out).startsWith(p.dir + path.sep)) throw new UserError('File ra phải nằm trong thư mục dự án.', `Bỏ --out để dùng mặc định ${rel(outVideo(p, { W, H, draft }))}.`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const tmp = out.replace(/\.mp4$/i, '') + '.part.mp4';

  const vf = [];
  if (draft) vf.push(`fps=${FPS}`, 'tpad=stop_mode=clone:stop_duration=1');
  vf.push('scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int', 'format=yuv420p');
  const args = ['-hide_banner', '-nostats', '-y', '-progress', 'pipe:1',
    '-framerate', draft ? `${FPS}/${every}` : String(FPS), '-start_number', String(k0), '-i', path.join(dir, 'frame_%06d.png')];
  if (audio) args.push('-i', audio);
  args.push('-map', '0:v:0');
  if (audio) args.push('-map', '1:a:0');
  args.push('-vf', vf.join(','), '-frames:v', String(total));
  if (opt.nvenc) args.push('-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-cq', String(Math.round(crf)), '-b:v', '0', '-profile:v', 'high', '-bf', '2',
    // NVENC không tự ghi primaries/transfer vào VUI → ép bằng bitstream filter
    '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0');
  else args.push('-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-profile:v', 'high', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709');
  args.push('-r', String(FPS), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv');
  if (audio) args.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-af', 'apad', '-t', (total / FPS).toFixed(6));
  else args.push('-an');
  args.push('-movflags', '+faststart', '-f', 'mp4', tmp);

  say(`Ghép ${total} khung${draft ? ` (nháp, mỗi ảnh giữ ${every} khung)` : ''} ${W}×${H} → ${rel(out)} · ${opt.nvenc ? 'NVENC cq ' + Math.round(crf) : `libx264 crf ${crf} preset ${preset}`}${audio ? ' · âm thanh: ' + path.basename(audio) : ''}`);
  const t0 = Date.now(); let last = 0;
  const r = await run('ffmpeg', args, {
    onStdout: (s) => {
      const m = [...s.matchAll(/frame=(\d+)/g)].pop();
      if (m && +m[1] > 0 && Date.now() - last > 3000) { last = Date.now(); const f = +m[1], el = (Date.now() - t0) / 1000; say(`  Đã ghép ${f}/${total} khung · còn khoảng ${dur(f ? (total - f) * el / f : NaN)}`); }
    },
  });
  if (r.code !== 0) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    const tail = r.err.trim().split('\n').slice(-4).join('\n   ');
    const hint = opt.nvenc && /nvenc|NVENC|CUDA|No capable devices/i.test(r.err) ? 'NVENC không dùng được trên máy này: bỏ --nvenc để dùng libx264.' : 'Xem dòng lỗi ffmpeg ở trên; thường do khung PNG hỏng (xóa khung đó và chụp lại) hoặc file âm thanh không đọc được.';
    throw new UserError(`ffmpeg ghép lỗi (mã ${r.code}):\n   ${tail}`, hint);
  }
  fs.renameSync(tmp, out);
  const sec = (Date.now() - t0) / 1000, size = fs.statSync(out).size;
  say(`Xong: ${rel(out)} · ${num(size / 1048576, 1)} MB · ${dur(sec)}`);
  writeReport(p, 'encode', { ok: true, file: path.relative(ROOT, out), frames: total, W, H, draft, every, audio: audio ? path.basename(audio) : null, seconds: sec, bytes: size, summary: `${path.basename(out)}, ${num(size / 1048576, 1)} MB` });
  return 0;
});
