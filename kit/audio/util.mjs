// kit/audio/util.mjs — M15 Zack D (viết mới). Đường dẫn, tham số dòng lệnh, lỗi tiếng Việt có mã thoát, ffmpeg/ffprobe từ PATH,
// tìm MP4 của dự án, bảng kết quả. Cố ý KHÔNG import kit/tools/lib/* (agent khác đang sửa ở đó): module âm thanh tự đứng được.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

export const AUDIO = path.dirname(fileURLToPath(import.meta.url));   // kit/audio
export const KIT = path.dirname(AUDIO);                               // kit
export const ROOT = path.dirname(KIT);                                // gốc dự án
export const PROJECTS = path.join(ROOT, 'projects');
export const FPS = 60, W = 1080, H = 1920;
export const SAMPLES_PER_FRAME = 800;                                 // 48000 / 60

/** Mã thoát của nhóm âm thanh (không trùng 0–10 của kit/tools: xem kit/tools/README.md). */
export const EXIT = { OK: 0, ERROR: 1, QA_FAIL: 21, MISSING: 22, BAD_AUDIO_JSON: 23, MUX_FAIL: 24, VERIFY_FAIL: 25 };

export class AudioError extends Error {
  constructor(msg, hint = '', code = EXIT.ERROR) { super(msg); this.hint = hint; this.code = code; }
}
for (const s of [process.stdout, process.stderr]) s.on?.('error', () => {});
export const say = (...a) => console.log(...a);
export async function runMain(main) {
  try { const c = await main(); process.exitCode = typeof c === 'number' ? c : 0; }
  catch (e) {
    if (e instanceof AudioError) { console.error(`\nLỖI: ${e.message}`); if (e.hint) console.error(`→ Cách sửa: ${e.hint}`); process.exitCode = e.code || 1; }
    else { console.error(`\nLỖI không lường trước: ${e?.stack || e}`); process.exitCode = 1; }
  }
}

/** parseArgs(argv, {bool, value}) -> {pos, opt}; tham số lạ -> lỗi */
export function parseArgs(argv, { bool = [], value = [], usage = '' } = {}) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const eq = a.indexOf('='), k = a.slice(2, eq > 0 ? eq : undefined);
    if (k === 'help' || k === 'h') { opt.help = true; continue; }
    if (bool.includes(k)) { opt[k] = true; continue; }
    if (value.includes(k)) {
      const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (v === undefined) throw new AudioError(`Thiếu giá trị cho --${k}.`, usage);
      opt[k] = v; continue;
    }
    throw new AudioError(`Không hiểu tham số --${k}.`, usage);
  }
  return { pos, opt };
}

export const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
export const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
export const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
export const relRoot = (p) => path.relative(ROOT, p).split(path.sep).join('/');
export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));

/** dự án: { name, dir, audioJson, work (projects/<tên>/_work/audio), out } */
export function projectOf(name, usage = '') {
  if (!name) throw new AudioError('Thiếu --project <tên>.', usage, EXIT.MISSING);
  const dir = path.join(PROJECTS, name);
  if (!fs.existsSync(dir)) throw new AudioError(`Không có dự án projects/${name}.`, 'Kiểm tra tên (thư mục trong projects\\).', EXIT.MISSING);
  return { name, dir, audioJson: path.join(dir, 'audio.json'), work: path.join(dir, '_work', 'audio'), out: path.join(dir, 'out') };
}

/** MP4 chính của dự án trong out/: ưu tiên <tên>_1080x1920_60.mp4; bỏ *_draft*, *_audio*, *_sheet* */
export function findVideo(p) {
  if (!fs.existsSync(p.out)) return null;
  const pref = path.join(p.out, `${p.name}_${W}x${H}_${FPS}.mp4`);
  if (fs.existsSync(pref)) return pref;
  const c = fs.readdirSync(p.out).filter((f) => /\.mp4$/i.test(f) && !/_draft|_audio|_sheet/i.test(f)).sort();
  return c.length ? path.join(p.out, c[0]) : null;
}

export function ff(args, { label = 'ffmpeg', allowFail = false } = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8', maxBuffer: 1 << 28, windowsHide: true });
  if (r.error && r.error.code === 'ENOENT') throw new AudioError('Không tìm thấy ffmpeg trong PATH.', 'Cài ffmpeg (bản gyan.dev) và thêm vào PATH.');
  if (r.status !== 0 && !allowFail) throw new AudioError(`ffmpeg lỗi (${label}): ${String(r.stderr).trim().split('\n').slice(-3).join(' | ')}`, 'Xem thông báo ffmpeg phía trên.');
  return r;
}
export function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_packets', '-show_entries',
    'stream=index,codec_type,codec_name,codec_tag_string,profile,width,height,r_frame_rate,avg_frame_rate,nb_frames,nb_read_packets,pix_fmt,color_space,color_primaries,color_transfer,color_range,sample_rate,channels,bit_rate,duration:format=duration,size,bit_rate',
    '-of', 'json', file], { encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true });
  if (r.error && r.error.code === 'ENOENT') throw new AudioError('Không tìm thấy ffprobe trong PATH.', 'Cài ffmpeg (có ffprobe) và thêm vào PATH.');
  if (r.status !== 0) throw new AudioError(`ffprobe không đọc được ${file}.`, 'File có tồn tại / không hỏng?', EXIT.MISSING);
  return JSON.parse(r.stdout);
}
/** thông số hình: frames (đếm gói), fps, duration (= frames / fps) */
export function videoInfo(file) {
  const j = probe(file), v = (j.streams || []).find((s) => s.codec_type === 'video'), a = (j.streams || []).find((s) => s.codec_type === 'audio');
  if (!v) throw new AudioError(`${relRoot(file)} không có luồng hình.`, '', EXIT.MISSING);
  const [fn, fd] = String(v.r_frame_rate).split('/').map(Number), fps = fd ? fn / fd : fn;
  const frames = Number(v.nb_read_packets ?? v.nb_frames);
  return { file, frames, fps, duration: frames / fps, width: v.width, height: v.height, v, a, format: j.format };
}

/** bảng chữ thuần, cột căn trái */
export function table(head, rows) {
  const all = [head, ...rows].map((r) => r.map((c) => String(c ?? '')));
  const w = head.map((_, i) => Math.max(...all.map((r) => [...r[i]].length)));
  const line = (r) => r.map((c, i) => c + ' '.repeat(w[i] - [...c].length)).join('  ');
  return [line(all[0]), w.map((x) => '-'.repeat(x)).join('  '), ...all.slice(1).map(line)].join('\n');
}
