// format.js — NƠI DUY NHẤT khai khổ khung. Mọi module khác đọc W, H, FPS, u... từ đây.
// Khổ dọc 9:16. Bản nộp 1080×1920 60 fps; ?scale=2 cho master 2160×3840; ?ss=N supersampling (mặc định 2).
// Chạy được cả trong trình duyệt lẫn node (công cụ xuất): không có location thì dùng mặc định.

export const BASE_W = 1080;          // bề rộng khung chuẩn (đơn vị px của STYLE_BIBLE / tokens)
export const BASE_H = 1920;          // bề cao khung chuẩn
export const FPS = 60;
export const ASPECT = 9 / 16;        // W / H

const clampInt = (v, lo, hi, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, n)) : def;
};

// Tạo một bộ khổ từ tham số (công cụ node dùng trực tiếp: makeFormat({ scale: 2 })).
export function makeFormat({ scale = 1, ss = 2, guides = false } = {}) {
  const S = clampInt(scale, 1, 4, 1);
  const SS = clampInt(ss, 1, 4, 2);
  const W = BASE_W * S, H = BASE_H * S;
  const f = {
    BASE_W, BASE_H, FPS, ASPECT,
    SCALE: S,                        // hệ số master (1 = 1080×1920, 2 = 2160×3840)
    W, H,                            // kích thước ảnh ĐẦU RA (captureCanvas)
    u: W / BASE_W,                   // đơn vị chữ / nét: mọi cỡ tính theo u
    SS,                              // supersampling mỗi chiều
    RW: W * SS, RH: H * SS,          // kích thước target vẽ cảnh 3D bên trong
    guides: !!guides,                // ?guides=1: vẽ vùng an toàn vào ảnh (chỉ để kiểm)
    px: (v) => v * (W / BASE_W),     // đổi px khung chuẩn 1080 → px đầu ra
    frames: (dur) => Math.round(dur * FPS),        // số khung của một đoạn dài dur giây
    timeOf: (frame) => frame / FPS,                // thời điểm của khung thứ n
    frameOf: (t) => Math.round(t * FPS),           // khung gần nhất của thời điểm t
  };
  return Object.freeze(f);
}

const Q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');

// Khổ đang dùng của trang (đọc ?scale, ?ss, ?guides).
export const FORMAT = makeFormat({
  scale: Q.has('scale') ? Q.get('scale') : 1,
  ss: Q.has('ss') ? Q.get('ss') : 2,
  guides: Q.get('guides') === '1' || Q.get('guides') === 'true',
});

export const { W, H, u, SS, RW, RH, SCALE } = FORMAT;
export default FORMAT;
