// kit/audio/wav.mjs — M15 Zack D. NGUỒN GỐC: D:\kit\KURZGESAGT STYLE\tools\audio\wav.mjs (chép, sửa lại):
//   * ffmpeg gọi trực tiếp từ PATH (kit này không có lib/ffmpeg.mjs);
//   * thêm decodeStereo (mẫu Kenney .ogg là stereo 44,1 kHz -> 48 kHz stereo), silence().
// WAV 48 kHz, 24-bit PCM, không dither: cùng đầu vào -> cùng từng byte (cổng tất định của qa_audio dựa vào đây).
import fs from 'fs';
import { spawnSync } from 'child_process';
import { SR } from './synth.mjs';

/** stereo {L,R} Float32 -> Buffer WAV PCM 24-bit */
export function wavBuffer(st, sr = SR) {
  const n = st.L.length, data = Buffer.alloc(n * 6), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(sr, 24);
  h.writeUInt32LE(sr * 6, 28); h.writeUInt16LE(6, 32); h.writeUInt16LE(24, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  let o = 0;
  for (let i = 0; i < n; i++) for (const ch of [st.L, st.R]) {
    let v = Math.round(Math.max(-1, Math.min(1, ch[i])) * 8388607);
    if (v < 0) v += 0x1000000;
    data[o++] = v & 255; data[o++] = (v >> 8) & 255; data[o++] = (v >> 16) & 255;
  }
  return Buffer.concat([h, data]);
}
export function writeWav(file, st, sr = SR) { const b = wavBuffer(st, sr); fs.writeFileSync(file, b); return b; }

/** đọc WAV PCM 16/24-bit hoặc float 32-bit -> {L,R,sr} */
export function readWav(file) {
  const b = fs.readFileSync(file);
  let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), sz = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(p + 8), ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') data = b.subarray(p + 8, p + 8 + sz);
    p += 8 + sz + (sz & 1);
  }
  if (!fmt || !data) throw new Error('WAV hỏng hoặc không phải PCM: ' + file);
  const bps = fmt.bits / 8, n = Math.floor(data.length / (bps * fmt.ch)), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let c = 0; c < Math.min(2, fmt.ch); c++) {
    const o = (i * fmt.ch + c) * bps; let v;
    if (fmt.bits === 24) { v = data[o] | (data[o + 1] << 8) | (data[o + 2] << 16); if (v & 0x800000) v -= 0x1000000; v /= 8388608; }
    else if (fmt.bits === 16) v = data.readInt16LE(o) / 32768;
    else v = fmt.tag === 3 ? data.readFloatLE(o) : data.readInt32LE(o) / 2147483648;
    (c ? R : L)[i] = v;
  }
  if (fmt.ch === 1) R.set(L);
  return { L, R, sr: fmt.sr };
}

function decode(file, ch, sr) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', String(ch), '-ar', String(sr), 'pipe:1'], { maxBuffer: 1 << 30, windowsHide: true });
  if (r.error && r.error.code === 'ENOENT') throw new Error('Không tìm thấy ffmpeg trong PATH.');
  if (r.status !== 0) throw new Error('ffmpeg không giải mã được: ' + file + '\n' + String(r.stderr).trim().split('\n').pop());
  const buf = r.stdout, out = new Float32Array(buf.length >> 2);
  for (let i = 0; i < out.length; i++) out[i] = buf.readFloatLE(i * 4);
  return out;
}
/** giải mã mọi file âm thanh -> mono Float32 @ SR (qua ffmpeg, ống stdout, không file tạm) */
export function decodeMono(file, sr = SR) { return decode(file, 1, sr); }
/** giải mã -> stereo {L,R} @ SR */
export function decodeStereo(file, sr = SR) {
  const x = decode(file, 2, sr), n = x.length >> 1, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { L[i] = x[2 * i]; R[i] = x[2 * i + 1]; }
  return { L, R };
}
