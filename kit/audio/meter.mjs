// kit/audio/meter.mjs — M15 Zack D. NGUỒN GỐC: D:\kit\KURZGESAGT STYLE\tools\audio\meter.mjs (chép, sửa lại):
//   * ffmpeg từ PATH; ebur128() đọc thêm LRA + true peak 4x của ffmpeg; thêm speechActivity-friendly helpers (blockRms).
// Hai loại đo: (1) đồng hồ BS.1770 trong Node (K-weighting @48 kHz, M/S/I) dùng để HIỆU CHỈNH bên trong mix;
//              (2) ffmpeg ebur128 dùng để KIỂM (qa_audio / verify_mp4) — cổng không tin số của chính bộ trộn.
import { spawnSync } from 'child_process';
import { SR } from './synth.mjs';

function biq(x, b, a) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], o = b[0] * v + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  return y;
}
const PRE_B = [1.53512485958697, -2.69169618940638, 1.19839281085285], PRE_A = [1, -1.69065929318241, 0.73248077421585];
const RLB_B = [1, -2, 1], RLB_A = [1, -1.99004745483398, 0.99007225036621];
const kw = (x) => biq(biq(x, PRE_B, PRE_A), RLB_B, RLB_A);

/** mean-square từng khối 100 ms (tổng các kênh) của tín hiệu stereo {L,R} hoặc mono */
export function blocks(st) {
  const chs = st.L ? [st.L, st.R] : [st], B = SR / 10, nb = Math.floor(chs[0].length / B), ms = new Float64Array(nb);
  for (const ch of chs) { const k = kw(ch); for (let b = 0; b < nb; b++) { let s = 0; for (let i = b * B; i < (b + 1) * B; i++) s += k[i] * k[i]; ms[b] += s / B; } }
  return ms;
}
const L = (ms) => -0.691 + 10 * Math.log10(Math.max(1e-15, ms));
/** đường loudness (LUFS), cửa sổ w khối (4 = momentary 400 ms, 30 = short-term 3 s), bước 100 ms; giá trị ở khối b = cửa sổ kết thúc tại b */
export function curve(bl, w = 4) {
  const out = new Float64Array(bl.length); let acc = 0;
  for (let b = 0; b < bl.length; b++) { acc += bl[b]; if (b >= w) acc -= bl[b - w]; out[b] = L(acc / Math.min(w, b + 1)); }
  return out;
}
/** integrated có cổng (BS.1770-4: cửa sổ 400 ms chồng 75 %, cổng tuyệt đối −70, tương đối −10) */
export function integrated(bl) {
  const win = []; for (let b = 3; b < bl.length; b++) win.push((bl[b] + bl[b - 1] + bl[b - 2] + bl[b - 3]) / 4);
  const g1 = win.filter((m) => L(m) > -70); if (!g1.length) return -Infinity;
  const rel = L(g1.reduce((a, b) => a + b, 0) / g1.length) - 10;
  const g2 = g1.filter((m) => L(m) > rel); return g2.length ? L(g2.reduce((a, b) => a + b, 0) / g2.length) : -Infinity;
}
export const lufs = (st) => integrated(blocks(st));
export const median = (a) => { const s = [...a].filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };

/** RMS (dBFS) từng khung `hop` giây của stereo (trung bình 2 kênh) — dùng cho cổng im lặng / click */
export function blockRmsDb(st, hop = 0.1) {
  const F = Math.round(hop * SR), nb = Math.ceil(st.L.length / F), out = new Float64Array(nb);
  for (let b = 0; b < nb; b++) {
    let s = 0, c = 0;
    for (let i = b * F; i < Math.min(st.L.length, (b + 1) * F); i++) { s += st.L[i] * st.L[i] + st.R[i] * st.R[i]; c += 2; }
    out[b] = c ? 10 * Math.log10(s / c + 1e-20) : -200;
  }
  return out;
}

/** ffmpeg ebur128 (peak=true: true peak lấy mẫu 4x) trên một file -> { I, LRA, TP, Smax, Mmax } */
export function ebur128(file, extraAf = '') {
  const af = (extraAf ? extraAf + ',' : '') + 'ebur128=peak=true:framelog=info';
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', af, '-f', 'null', '-'], { maxBuffer: 1 << 28, windowsHide: true });
  if (r.error && r.error.code === 'ENOENT') throw new Error('Không tìm thấy ffmpeg trong PATH.');
  const s = r.stderr.toString();
  const sum = s.slice(s.lastIndexOf('Summary:'));
  const num = (re, src = sum) => { const m = re.exec(src); return m ? (m[1] === '-inf' ? -Infinity : +m[1]) : null; };
  let Smax = -Infinity, Mmax = -Infinity;
  for (const m of s.matchAll(/M:\s*(-?[\d.]+|-inf)\s+S:\s*(-?[\d.]+|-inf)/g)) { const M = +m[1], S = +m[2]; if (M > Mmax) Mmax = M; if (S > Smax) Smax = S; }
  return { I: num(/I:\s*(-?[\d.]+) LUFS/), LRA: num(/LRA:\s*(-?[\d.]+) LU/), TP: num(/Peak:\s*(-?[\d.]+|-inf) dBFS/), Smax, Mmax };
}
