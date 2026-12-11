// png.mjs — mã hóa PNG RGB 8 bit từ RGBA thô (hàng trên trước), chỉ dùng zlib của node. Không mất dữ liệu.
import zlib from 'zlib';
import { promisify } from 'util';
const deflate = promisify(zlib.deflate);

const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
function crc32(buf, crc = -1) { for (let i = 0; i < buf.length; i++) crc = CRC[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8); return crc ^ -1; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeInt32BE(crc32(td));
  return Buffer.concat([len, td, c]);
}

// Lọc "Sub" cho mọi hàng (nhanh, nén tốt với ảnh dựng hình). Bỏ kênh alpha (ảnh đục).
export async function encodePNG(rgba, W, H, { level = 3 } = {}) {
  if (rgba.length !== W * H * 4) throw new Error(`Kích thước điểm ảnh sai: ${rgba.length} byte, cần ${W * H * 4}`);
  const stride = W * 3 + 1, raw = Buffer.allocUnsafe(stride * H);
  for (let y = 0; y < H; y++) {
    let o = y * stride, s = y * W * 4;
    raw[o++] = 1;
    let pr = 0, pg = 0, pb = 0;
    for (let x = 0; x < W; x++, s += 4) {
      const r = rgba[s], g = rgba[s + 1], b = rgba[s + 2];
      raw[o++] = (r - pr) & 255; raw[o++] = (g - pg) & 255; raw[o++] = (b - pb) & 255;
      pr = r; pg = g; pb = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  // Không ghi chunk sRGB/gAMA: giá trị điểm ảnh đã là sRGB; để ffmpeg không tự đổi gì ngoài ma trận BT.709 ghi tường minh.
  const idat = await deflate(raw, { level, memLevel: 9 });
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// PNG còn nguyên (đọc 12 byte cuối thấy IEND)?
import fs from 'fs';
export function pngComplete(file) {
  let fd;
  try {
    const st = fs.statSync(file); if (st.size < 60) return false;
    fd = fs.openSync(file, 'r'); const b = Buffer.alloc(8);
    fs.readSync(fd, b, 0, 8, st.size - 8);
    return b.toString('latin1', 0, 4) === 'IEND';
  } catch { return false; } finally { if (fd !== undefined) fs.closeSync(fd); }
}
