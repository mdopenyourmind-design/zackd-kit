// ff.mjs — gọi ffmpeg / ffprobe (có trong PATH), trích khung từ MP4 với ma trận BT.709 tường minh, PSNR.
import { spawn } from 'child_process';
import { UserError } from './common.mjs';

export function run(cmd, args, { onStdout, onStderr, quiet = true } = {}) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); }
    catch (e) { return reject(e); }
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; onStdout?.(String(d)); });
    p.stderr.on('data', (d) => { err += d; onStderr?.(String(d)); if (!quiet) process.stderr.write(d); });
    p.on('error', (e) => {
      if (e.code === 'ENOENT') reject(new UserError(`Không tìm thấy ${cmd} trong PATH.`, `Cài ${cmd} (bản đầy đủ của gyan.dev) và thêm thư mục bin vào PATH, rồi mở lại cửa sổ lệnh.`));
      else reject(e);
    });
    p.on('close', (code) => resolve({ code, out, err }));
  });
}

export async function ffprobeJSON(file, extra = []) {
  const r = await run('ffprobe', ['-v', 'error', ...extra, '-of', 'json', file]);
  if (r.code !== 0) throw new UserError(`ffprobe không đọc được ${file}: ${r.err.trim().split('\n').pop()}`, 'Kiểm tra file MP4 có tồn tại và không bị hỏng (chạy lại encode).');
  return JSON.parse(r.out);
}

// số khung + thông số luồng hình
export async function probeVideo(file) {
  const j = await ffprobeJSON(file, ['-count_packets', '-show_entries', 'stream=index,codec_type,codec_name,profile,width,height,r_frame_rate,avg_frame_rate,nb_frames,nb_read_packets,pix_fmt,color_space,color_primaries,color_transfer,color_range,duration:format=duration,size,bit_rate']);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  return { v, a, format: j.format || {} };
}

// Bộ lọc đổi YUV (BT.709, dải TV) → RGB 8 bit dải đầy đủ, tường minh (không để swscale đoán BT.601).
export const YUV2RGB = 'scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int,format=rgb24';

// PSNR (dB, RGB) giữa một ảnh (PNG) và khung thứ n của MP4.
// area: [w, h] → cả hai ảnh co (trung bình vùng) về w×h trước khi so: lỗi nén ở chi tiết nhỏ (mặt nước, hạt) bị trung bình hoá,
//   còn lệch ma trận YUV (sai màu cả khung) và lệch khung vẫn giữ (số đo: mục cổng màu trong tools/README).
export async function psnrImageVsVideo(img, video, n, { area } = {}) {
  const sc = area ? `,scale=${area[0]}:${area[1]}:flags=area` : '';
  const fc = `[1:v]select=eq(n\\,${n}),setpts=PTS-STARTPTS,${YUV2RGB},format=gbrp${sc}[b];[0:v]format=gbrp${sc}[a];[a][b]psnr`;
  const r = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', img, '-i', video, '-filter_complex', fc, '-frames:v', '1', '-f', 'null', '-']);
  const m = r.err.match(/PSNR .*average:([0-9.]+|inf)/);
  if (!m) throw new UserError(`Không đo được PSNR: ${r.err.trim().split('\n').slice(-2).join(' ')}`, 'Kiểm tra ảnh và video cùng kích thước, và khung số n có trong video.');
  return m[1] === 'inf' ? Infinity : Number(m[1]);
}
