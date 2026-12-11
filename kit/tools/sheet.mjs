#!/usr/bin/env node
// sheet.mjs — dải khung / contact sheet DỌC từ MP4: N khung rải đều, mỗi hàng --cols khung, mỗi khung 270×480 (giữ 9:16).
//   node kit/tools/sheet.mjs <video.mp4> [--n 12] [--cols 6] [--w 270] [--out file.png] [--no-label]
// Mặc định ghi cạnh video: <video>_sheet.png. Có nhãn thời gian (giây) góc trên trái mỗi khung.
import fs from 'fs';
import path from 'path';
import { FPS, UserError, num, numOpt, parseArgs, rel, runMain, say } from './lib/common.mjs';
import { YUV2RGB, probeVideo, run } from './lib/ff.mjs';

function fontFile() {
  const c = ['C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/segoeui.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'];
  return c.find((f) => fs.existsSync(f)) || null;
}

export async function makeSheet(vid, { n = 12, cols = 6, w = 270, out = null, label = true } = {}) {
  const { v } = await probeVideo(vid);
  const total = Number(v.nb_read_packets ?? v.nb_frames);
  if (!total) throw new UserError('Video không có khung nào.', 'Ghép lại bằng encode.mjs.');
  n = Math.min(n, total);
  const rows = Math.ceil(n / cols), cells = rows * cols;
  const h = Math.round((w * v.height) / v.width / 2) * 2;
  const idx = []; for (let k = 0; k < n; k++) idx.push(Math.min(total - 1, Math.round(((k + 0.5) / n) * total)));
  const sel = idx.map((i) => `eq(n\\,${i})`).join('+');
  const ff = fontFile();
  const esc = (s) => s.replace(/\\/g, '/').replace(/:/g, '\\:');
  // nhãn vẽ TRƯỚC select để n của drawtext = số khung gốc → "2.50 s · #150"
  let chain = YUV2RGB.replace('scale=', `scale=${w}:${h}:`);
  if (label && ff) chain += `,drawtext=fontfile='${esc(ff)}':text='%{eif\\:trunc(round(n*100/${FPS})/100)\\:d}.%{eif\\:mod(round(n*100/${FPS})\\,100)\\:d\\:2} s · #%{eif\\:n\\:d}':x=8:y=8:fontsize=${Math.round(w / 13)}:fontcolor=white:box=1:boxcolor=black@0.55:boxborderw=4`;
  chain += `,select='${sel}',pad=iw+4:ih+4:2:2:color=0x101010,tile=${cols}x${rows}:nb_frames=${n}:padding=0:color=0x101010`;
  out = out || vid.replace(/\.mp4$/i, '') + '_sheet.png';
  const r = await run('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', vid, '-vf', chain, '-fps_mode', 'passthrough', '-frames:v', '1', out]);
  if (r.code !== 0 || !fs.existsSync(out)) throw new UserError(`ffmpeg không tạo được dải khung: ${r.err.trim().split('\n').pop()}`, 'Thử thêm --no-label (bỏ nhãn chữ) hoặc kiểm tra video.');
  return { out, idx, rows, cols, w, h, cells };
}

const isMain = process.argv[1] && path.basename(process.argv[1]) === 'sheet.mjs';
if (isMain) {
  const { runMain: rm } = await import('./lib/common.mjs');
  rm(async () => {
    const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['n', 'cols', 'w', 'out'], bool: ['no-label'], tool: 'sheet.mjs' });
    if (!pos[0]) throw new UserError('Thiếu file video.', 'Cú pháp: node kit/tools/sheet.mjs projects/<tên>/out/<tên>_1080x1920_60.mp4');
    const vid = path.resolve(process.cwd(), pos[0]);
    if (!fs.existsSync(vid)) throw new UserError(`Không thấy video ${pos[0]}.`, 'Kiểm tra đường dẫn (thường ở projects/<tên>/out/).');
    const r = await makeSheet(vid, {
      n: numOpt(opt, 'n', 12, { min: 1, max: 120, int: true }), cols: numOpt(opt, 'cols', 6, { min: 1, max: 20, int: true }),
      w: numOpt(opt, 'w', 270, { min: 60, max: 1080, int: true }), out: opt.out ? path.resolve(process.cwd(), opt.out) : null, label: !opt['no-label'],
    });
    say(`Đã ghi dải khung ${rel(r.out)} · ${r.idx.length} khung (${r.cols}×${r.rows}, mỗi khung ${r.w}×${r.h}) · thời điểm: ${r.idx.map((i) => num(i / FPS, 2)).join(', ')} s`);
    return 0;
  });
}
