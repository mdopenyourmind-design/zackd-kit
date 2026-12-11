// textures.js — M6: nạp bộ texture PBR theo tên, lõi shader "hard" (UV hoặc triplanar, chuẩn hóa màu, lớp chi tiết
// thủ tục, mép theo độ cong, chống lấp lánh specular), texture chi tiết thủ tục tất định, hình học bo mép / UV hộp.
// Không trạng thái theo khung. Mọi ngẫu nhiên từ seed (util.rng / createNoise). Canvas từ util.makeCanvas (raster phần mềm).
import * as THREE from 'three';
import { makeCanvas, rng, createNoise, hashString } from '../core/util.js';

// ------------------------------------------------------------------------------------------------
// 1. Danh mục bộ texture có sẵn trong kit/assets/tex (đã liệt kê file thật). conv: quy ước tên.
//    ambientcg: <tên>/<tên>-JPG_Color|NormalGL|Roughness|Metalness|AmbientOcclusion|Displacement.jpg
//    polyhaven: <tên>/<tên>_diff|nor_gl|rough|arm|metal_<res>.jpg (arm: R = AO, G = roughness, B = metalness)
// ------------------------------------------------------------------------------------------------
export const TEX_SETS = Object.freeze({
  Metal009_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'metal', 'disp'], note: 'thép chải xước dọc' },
  Metal032_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'metal', 'disp'], note: 'kim loại mịn, loang nhẹ' },
  Metal038_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'metal', 'disp'], note: 'thép thô, rỗ, xước' },
  Metal046B_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'metal', 'disp'], note: 'sắt tối, sần' },
  Wood066_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'disp'], grain: 'u', note: 'óc chó, vân ngang' },
  Leather026_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'disp'], note: 'da hạt sần (màu đen)' },
  Concrete034_2K: { conv: 'ambientcg', maps: ['color', 'normal', 'rough', 'disp'], note: 'bê tông sáng, loang' },
  metal_plate: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm', 'metal'], note: 'thép tấm chống trượt' },
  corrugated_iron: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm', 'metal'], note: 'tôn sóng' },
  oak_veneer_01: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm'], grain: 'v', note: 'sồi lạng, vân dọc' },
  plywood: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm'], grain: 'u', note: 'ván ép' },
  wood_table_001: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm'], grain: 'v', note: 'gỗ đỏ sẫm, vân dọc' },
  brown_leather: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm'], files: { color: 'brown_leather_albedo_2k.jpg' }, note: 'da nâu' },
  concrete_floor_worn_001: { conv: 'polyhaven', maps: ['color', 'normal', 'rough', 'arm'], note: 'sàn bê tông mòn' },
});

const AMBIENTCG = { color: 'Color', normal: 'NormalGL', rough: 'Roughness', metal: 'Metalness', ao: 'AmbientOcclusion', disp: 'Displacement' };
const POLYHAVEN = { color: 'diff', normal: 'nor_gl', rough: 'rough', arm: 'arm', metal: 'metal', ao: 'ao', disp: 'disp' };
const SRGB_MAPS = new Set(['color']);

// Đường dẫn file (tính từ kit/assets) của một map trong bộ. Bộ ngoài danh mục: đoán theo opts.conv ('ambientcg' | 'polyhaven').
export function pbrFile(name, map, { conv, res = '2k', files } = {}) {
  const set = TEX_SETS[name] || {};
  const f = (files && files[map]) || (set.files && set.files[map]);
  if (f) return `tex/${name}/${f}`;
  const c = conv || set.conv || (/_\d+K$/i.test(name) ? 'ambientcg' : 'polyhaven');
  if (c === 'ambientcg') return `tex/${name}/${name}-JPG_${AMBIENTCG[map]}.jpg`;
  return `tex/${name}/${name}_${POLYHAVEN[map]}_${res}.jpg`;
}

// Màu trung bình (tuyến tính) của texture màu: thu về 64×64 trên canvas phần mềm (tất định). Lưu ở texture.userData.
export function colorStats(tex) {
  if (tex.userData.hardStats) return tex.userData.hardStats;
  const N = 64, { canvas, g } = makeCanvas(N, N);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(tex.image, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data, lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); gg += lin(d[i + 1]); b += lin(d[i + 2]); }
  const n = d.length / 4;
  const mean = new THREE.Color().setRGB(r / n, gg / n, b / n, THREE.LinearSRGBColorSpace);
  const luma = 0.2126 * mean.r + 0.7152 * mean.g + 0.0722 * mean.b;
  canvas.width = canvas.height = 1;
  return (tex.userData.hardStats = { mean, luma });
}

// loadPBR(ctx, 'Metal038_2K', { repeat, rotation, maps, anisotropy }) → { map, normalMap, roughnessMap, metalnessMap, aoMap,
//   armMap, displacementMap, name, mean (Color tuyến tính), meanLuma, repeat, rotation, grain, raw:{color, normal, rough, metal, ao} }
// - map: sRGB; mọi map khác: tuyến tính (NoColorSpace). Lặp RepeatWrapping. Anisotropy mặc định 16 (kẹp theo GPU).
// - Bộ Poly Haven: roughness/metalness/AO lấy từ arm (G/B/R) nếu không có file riêng — đúng kênh three đọc.
// - repeat/rotation ≠ mặc định → trả bản clone (dùng chung ảnh và GPU texture) để gán thẳng vào vật liệu chuẩn của three.
//   Vật liệu của M6 (applyHard) KHÔNG dùng repeat của texture mà dùng tham số scale riêng → dùng raw.
// Cache: ctx.assets.texture đã cache theo URL; loadPBR cache thêm promise theo (tên, maps).
const pbrCache = new Map();
export async function loadPBR(ctx, name, opts = {}) {
  const set = TEX_SETS[name] || {};
  const avail = opts.maps || set.maps || ['color', 'normal', 'rough'];
  const aniso = opts.anisotropy ?? 16;
  const key = `${name}|${avail.join(',')}|${aniso}|${opts.conv || ''}|${opts.res || ''}`;
  if (!pbrCache.has(key)) {
    const pr = (async () => {
      const raw = {};
      await Promise.all(avail.filter((m) => m !== 'disp' || opts.displacement).map(async (m) => {
        raw[m] = await ctx.assets.texture(pbrFile(name, m, opts), { srgb: SRGB_MAPS.has(m), repeat: true, anisotropy: aniso });
      }));
      if (!raw.rough && raw.arm) raw.rough = raw.arm;
      if (!raw.metal && raw.arm && opts.armMetal) raw.metal = raw.arm;
      if (!raw.ao && raw.arm) raw.ao = raw.arm;
      const st = raw.color ? colorStats(raw.color) : { mean: new THREE.Color(0.5, 0.5, 0.5), luma: 0.5 };
      return { raw, st };
    })();
    pbrCache.set(key, pr);
    pr.catch(() => pbrCache.delete(key));
  }
  const { raw, st } = await pbrCache.get(key);
  const rep = opts.repeat ?? 1, rot = opts.rotation ?? 0;
  const rp = Array.isArray(rep) ? rep : [rep, rep];
  const fix = (t) => {
    if (!t) return null;
    if (rp[0] === 1 && rp[1] === 1 && !rot) return t;
    const c = t.clone(); c.repeat.set(rp[0], rp[1]); c.rotation = rot; c.center.set(0.5, 0.5); c.needsUpdate = true; return c;
  };
  return {
    name, raw, mean: st.mean.clone(), meanLuma: st.luma, repeat: rep, rotation: rot, grain: set.grain || 'u',
    map: fix(raw.color), normalMap: fix(raw.normal), roughnessMap: fix(raw.rough), metalnessMap: fix(raw.metal),
    aoMap: fix(raw.ao), armMap: fix(raw.arm), displacementMap: fix(raw.disp),
  };
}

// ------------------------------------------------------------------------------------------------
// 2. Texture chi tiết thủ tục (tất định). Mỗi bộ trả { tex: RGB dữ liệu, nrm: normal map OpenGL }.
//    Kênh tex: R = loang/mòn (0,5 trung tính), G = xước (0 = không), B = rỗ / bụi bám (0 = không).
// ------------------------------------------------------------------------------------------------
const detailCache = new Map();
function dataTexture(ctx, canvas) {
  const t = ctx.canvasTexture(canvas, { srgb: false, repeat: true });
  t.anisotropy = Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
// vẽ có lặp 4 phía (texture liền mép)
function wrapDraw(S, x, y, rad, fn) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox + rad < 0 || x + ox - rad > S || y + oy + rad < 0 || y + oy - rad > S) continue; fn(x + ox, y + oy); } }
function grayCanvas(S, base) { const c = makeCanvas(S, S); c.g.fillStyle = `rgb(${base},${base},${base})`; c.g.fillRect(0, 0, S, S); c.g.lineCap = 'round'; return c; }
function readGray(c, S) { const d = c.g.getImageData(0, 0, S, S).data, out = new Float32Array(S * S); for (let i = 0; i < S * S; i++) out[i] = d[i * 4] / 255; return out; }
function blurWrap(h, S, r) {             // hộp ngang + dọc, lặp mép
  if (r < 1) return h;
  const tmp = new Float32Array(S * S), out = new Float32Array(S * S), k = 1 / (2 * r + 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += h[y * S + ((x + i + S) % S)]; tmp[y * S + x] = s * k; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[((y + i + S) % S) * S + x]; out[y * S + x] = s * k; }
  return out;
}
// chiều cao → normal map OpenGL (canvas: hàng trên = v lớn vì flipY) — strength: độ dốc theo px
function heightToNormalCanvas(h, S, strength) {
  const c = makeCanvas(S, S), img = c.g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const xl = (x - 1 + S) % S, xr = (x + 1) % S, yu = (y - 1 + S) % S, yd = (y + 1) % S;
    const dx = (h[y * S + xr] - h[y * S + xl]) * 0.5 * strength, dy = (h[yd * S + x] - h[yu * S + x]) * 0.5 * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * S + x) * 4; d[i] = Math.round((nx * 0.5 + 0.5) * 255); d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255); d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255); d[i + 3] = 255;
  }
  c.g.putImageData(img, 0, 0);
  return c.canvas;
}
function packRGB(S, R, G, B) {
  const c = makeCanvas(S, S), img = c.g.createImageData(S, S), d = img.data;
  for (let i = 0; i < S * S; i++) { d[i * 4] = Math.round(R[i] * 255); d[i * 4 + 1] = Math.round(G[i] * 255); d[i * 4 + 2] = Math.round(B[i] * 255); d[i * 4 + 3] = 255; }
  c.g.putImageData(img, 0, 0);
  return c.canvas;
}
function blotches(S, r, n, rMin, rMax, aMin, aMax) {
  const c = grayCanvas(S, 128), g = c.g;
  for (let i = 0; i < n; i++) {
    const px = r.next() * S, py = r.next() * S, rad = rMin + r.next() * (rMax - rMin), light = r.next() < 0.5, a = aMin + r.next() * (aMax - aMin);
    wrapDraw(S, px, py, rad, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, 0, X, Y, rad);
      gr.addColorStop(0, light ? `rgba(235,235,235,${a})` : `rgba(20,20,20,${a})`); gr.addColorStop(1, 'rgba(128,128,128,0)');
      g.fillStyle = gr; g.fillRect(X - rad, Y - rad, rad * 2, rad * 2);
    });
  }
  return readGray(c, S);
}
function scratchLines(S, r, n, { lenMin = 30, lenMax = 380, wMin = 0.6, wMax = 1.8, aMin = 0.3, aMax = 0.85, dir = null, spread = Math.PI } = {}) {
  const c = grayCanvas(S, 0), g = c.g;
  for (let i = 0; i < n; i++) {
    const px = r.next() * S, py = r.next() * S, an = dir == null ? r.next() * Math.PI * 2 : dir + (r.next() - 0.5) * spread;
    const len = lenMin + r.next() * r.next() * (lenMax - lenMin), a = aMin + r.next() * (aMax - aMin), w = wMin + r.next() * (wMax - wMin);
    const bx = (r.next() - 0.5) * 0.25 * len, by = (r.next() - 0.5) * 0.25 * len;
    wrapDraw(S, px, py, len + 20, (X, Y) => {
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(an) * len * 0.5 + bx, Y + Math.sin(an) * len * 0.5 + by, X + Math.cos(an) * len, Y + Math.sin(an) * len); g.stroke();
    });
  }
  return readGray(c, S);
}
function dots(S, r, n, rMin, rMax, aMin, aMax, stretch = 1) {
  const c = grayCanvas(S, 0), g = c.g;
  for (let i = 0; i < n; i++) {
    const px = r.next() * S, py = r.next() * S, rad = rMin + r.next() * (rMax - rMin), a = aMin + r.next() * (aMax - aMin);
    wrapDraw(S, px, py, rad * stretch + 2, (X, Y) => { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.ellipse(X, Y, rad * stretch, rad, 0, 0, Math.PI * 2); g.fill(); });
  }
  return readGray(c, S);
}
// vết búa: các lõm parabol chồng nhau, lấy min → gờ sắc giữa các vết (đặc trưng thép rèn tay)
function hammerField(S, r, n, rMin, rMax) {
  const h = new Float32Array(S * S);
  for (let i = 0; i < n; i++) {
    const cx = r.next() * S, cy = r.next() * S, rad = rMin + r.next() * (rMax - rMin), dep = 0.6 + 0.4 * r.next(), R = Math.ceil(rad);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const q = (x * x + y * y) / (rad * rad); if (q >= 1) continue;
      const X = ((Math.floor(cx) + x) % S + S) % S, Y = ((Math.floor(cy) + y) % S + S) % S, k = Y * S + X;
      const v = dep * (q - 1) * rad * 0.045; if (v < h[k]) h[k] = v;          // độ sâu ∝ bán kính → độ dốc mép ≈ 8–15°
    }
  }
  return h;
}
// sọc theo trục x (chải xước / thớ gỗ): mỗi hàng một giá trị, biến thiên chậm theo x
function streaks(S, seed, rowAmp, lenScale) {
  const nz = createNoise(seed), r = rng(seed + 1), row = new Float32Array(S), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) row[y] = r.gauss(0, 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = 0.5 + 0.5 * nz.noise2(x / lenScale, y * 0.37);
    h[y * S + x] = row[y] * rowAmp * a;
  }
  return h;
}
const ensure = (k, make) => { if (!detailCache.has(k)) detailCache.set(k, make()); return detailCache.get(k); };

// metalDetail(ctx, { seed, hammer 0..1, brushed 0..1, size }) — xước, loang, rỗ, gợn búa, chải xước
export function metalDetail(ctx, { seed = 1107, hammer = 0, brushed = 0, size = 1024 } = {}) {
  const S = size;
  return ensure(`metal|${seed}|${hammer}|${brushed}|${S}`, () => {
    const r = rng(seed);
    const R = blotches(S, r, Math.round(260 * (S / 1024) ** 2), 0.03 * S, 0.15 * S, 0.05, 0.15);
    const scr = scratchLines(S, r, Math.round(420 * (S / 1024) ** 2), { lenMin: 0.03 * S, lenMax: 0.37 * S });
    const fine = scratchLines(S, r, Math.round(1500 * (S / 1024) ** 2), { lenMin: 0.01 * S, lenMax: 0.08 * S, wMin: 0.5, wMax: 0.9, aMin: 0.12, aMax: 0.35 });
    const pits = dots(S, r, Math.round(900 * (S / 1024) ** 2), 0.6, 1.9, 0.25, 0.6);
    const G = new Float32Array(S * S), B = pits;
    for (let i = 0; i < S * S; i++) G[i] = Math.min(1, scr[i] + 0.55 * fine[i]);
    const H = new Float32Array(S * S);
    const hm = hammer > 0 ? blurWrap(hammerField(S, rng(seed + 7), Math.round(2600 * (S / 1024) ** 2), 0.011 * S, 0.03 * S), S, 1) : null;
    const br = brushed > 0 ? streaks(S, seed + 3, 1, 0.08 * S) : null;
    for (let i = 0; i < S * S; i++) {
      H[i] = -0.9 * scr[i] - 0.35 * fine[i] - 1.2 * pits[i] + (hm ? hammer * hm[i] : 0) + (br ? brushed * 0.35 * br[i] : 0);
    }
    return { tex: dataTexture(ctx, packRGB(S, R, G, B)), nrm: dataTexture(ctx, heightToNormalCanvas(blurWrap(H, S, 1), S, 2.2)) };
  });
}

// woodDetail: thớ tưa dọc trục U (sọc theo x), lỗ mạch gỗ dài theo thớ, loang nhẹ
const transpose = (a, S) => { const o = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) o[x * S + y] = a[y * S + x]; return o; };
export function woodDetail(ctx, { seed = 3301, size = 1024, axis = 'u' } = {}) {
  const S = size;
  return ensure(`wood|${seed}|${S}|${axis}`, () => {
    const r = rng(seed);
    const R = blotches(S, r, Math.round(120 * (S / 1024) ** 2), 0.05 * S, 0.2 * S, 0.04, 0.1);
    const G = scratchLines(S, r, Math.round(90 * (S / 1024) ** 2), { lenMin: 0.02 * S, lenMax: 0.15 * S, wMin: 0.5, wMax: 1.1, aMin: 0.2, aMax: 0.5 });
    const pores = dots(S, r, Math.round(5200 * (S / 1024) ** 2), 0.45, 1.0, 0.35, 0.8, 4.5);
    const fib = streaks(S, seed + 5, 1, 0.05 * S), fib2 = blurWrap(streaks(S, seed + 9, 1, 0.2 * S), S, 2);
    const H = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) H[i] = 0.55 * fib[i] + 0.9 * fib2[i] - 1.6 * pores[i] - 0.5 * G[i];
    const T = axis === 'v' ? (a) => transpose(a, S) : (a) => a;      // thớ theo trục V của texture gỗ
    return { tex: dataTexture(ctx, packRGB(S, R, G, T(pores))), nrm: dataTexture(ctx, heightToNormalCanvas(T(H), S, 1.6)) };
  });
}

// leatherDetail: nếp gấp mảnh, lỗ chân da, loang mòn
export function leatherDetail(ctx, { seed = 5507, size = 1024 } = {}) {
  const S = size;
  return ensure(`leather|${seed}|${S}`, () => {
    const r = rng(seed);
    const R = blotches(S, r, Math.round(200 * (S / 1024) ** 2), 0.04 * S, 0.16 * S, 0.06, 0.16);
    const G = scratchLines(S, r, Math.round(160 * (S / 1024) ** 2), { lenMin: 0.03 * S, lenMax: 0.2 * S, wMin: 0.8, wMax: 2.2, aMin: 0.25, aMax: 0.6 });
    const B = dots(S, r, Math.round(2600 * (S / 1024) ** 2), 0.7, 1.6, 0.3, 0.7);
    const H = new Float32Array(S * S), Gb = blurWrap(G, S, 1);
    for (let i = 0; i < S * S; i++) H[i] = -1.4 * Gb[i] - 1.0 * B[i];
    return { tex: dataTexture(ctx, packRGB(S, R, G, B)), nrm: dataTexture(ctx, heightToNormalCanvas(blurWrap(H, S, 1), S, 2.0)) };
  });
}

// microDetail: nhựa / cao su / bê tông — vỏ cam (orange peel) mịn, bụi, loang rất nhẹ
export function microDetail(ctx, { seed = 7703, size = 512, peel = 1 } = {}) {
  const S = size;
  return ensure(`micro|${seed}|${S}|${peel}`, () => {
    const r = rng(seed), nz = createNoise(seed + 2);
    const R = blotches(S, r, Math.round(80 * (S / 512) ** 2), 0.05 * S, 0.2 * S, 0.04, 0.1);
    const G = scratchLines(S, r, Math.round(40 * (S / 512) ** 2), { lenMin: 0.02 * S, lenMax: 0.12 * S, wMin: 0.5, wMax: 1, aMin: 0.15, aMax: 0.4 });
    const B = dots(S, r, Math.round(500 * (S / 512) ** 2), 0.5, 1.3, 0.2, 0.6);
    const H = new Float32Array(S * S), f = 24 / S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // noise lặp liền mép: trộn 4 góc
      const u = x / S, v = y / S, a = nz.noise2(x * f, y * f), b = nz.noise2((x - S) * f, y * f), c = nz.noise2(x * f, (y - S) * f), d = nz.noise2((x - S) * f, (y - S) * f);
      const n = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      H[y * S + x] = peel * 3 * n - 0.6 * B[y * S + x] - 0.4 * G[y * S + x];
    }
    return { tex: dataTexture(ctx, packRGB(S, R, G, B)), nrm: dataTexture(ctx, heightToNormalCanvas(blurWrap(H, S, 1), S, 1.2)) };
  });
}

// ------------------------------------------------------------------------------------------------
// 3. Lõi shader "hard" (onBeforeCompile trên MeshPhysicalMaterial / MeshStandardMaterial).
//    Không gán map/normalMap… của three (tránh trùng): texture đi qua uniform riêng, lấy mẫu theo UV hoặc triplanar.
//    applyHard(material, cfg) → material (cfg đọc một lần; uniform giữ ở material.userData.hard để chỉnh sau).
//    cfg: { triplanar, scale (lặp / đơn vị thế giới ở triplanar, / UV ở chế độ UV), rotation (rad),
//           pbr (kết quả loadPBR), useColor, useNormal, useRough, useMetal, useAO,
//           normalize: { chroma 0..1, contrast } (màu map → màu material.color giữ đúng trung bình),
//           normalScale, roughRange [min,max], specAA, aoIntensity, cavity,
//           detail: { tex, nrm, scale, normalScale, blotch, blotchColor, blotchRough, scratch, scratchColor, scratchRough, pits },
//           edge: { width (đơn vị thế giới), dark, wear (đánh bóng/sáng mép), dust, dustColor },
//           floor 0..1 (phản chiếu sàn dưới chân trời, mặc định 0.8), floorColor (mặc định floorTint) }
// ------------------------------------------------------------------------------------------------
const HARD_VERT_PARS = 'varying vec3 vHP;\nvarying vec3 vHN;\nvarying vec2 vHUv;\n';
const HARD_FRAG_PARS = /* glsl */`
uniform mat3 normalMatrix;
uniform sampler2D hMapC, hMapN, hMapR, hMapM, hMapA, hMapD, hMapDN;
uniform vec4 hXf;      // x: lặp PBR, y/z: cos/sin xoay, w: lặp chi tiết
uniform vec4 hCol;     // x: 1/luma TB, y: chroma, z: contrast, w: bật chuẩn hóa
uniform vec3 hInvMean;
uniform vec4 hRgh;     // x/y: dải roughness từ map, z: chống lấp lánh, w: (dự phòng)
uniform vec4 hNrm;     // x: normalScale PBR, y: normalScale chi tiết, z: cường độ AO, w: cavity lên màu
uniform vec4 hDet;     // x: loang, y: xước, z: rỗ, w: Δroughness của xước
uniform vec4 hDet2;    // x: loang→màu, y: loang→roughness, z: xước→màu, w: rỗ→màu
uniform vec4 hEdge;    // x: tối mép, y: mòn sáng mép, z: 1/bề rộng mép, w: bụi mép
uniform vec3 hEdgeCol;
uniform vec4 hFloor;    // rgb: màu phản chiếu sàn (nhân), a: độ mạnh
varying vec3 vHP;
varying vec3 vHN;
varying vec2 vHUv;
float hOcc = 1.0, hRoughOut = 1.0, hMetalOut = 1.0, hEdgeM = 0.0;
vec3 hW = vec3(0.0, 0.0, 1.0);
vec2 hRot(vec2 p) { return vec2(hXf.y * p.x - hXf.z * p.y, hXf.z * p.x + hXf.y * p.y); }
#ifdef H_TRI
vec3 hSgn() { vec3 n = normalize(vHN); return vec3(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1., n.z < 0. ? -1. : 1.); }
vec2 hUvX(float s) { vec3 g = hSgn(); vec3 p = vHP * s; return hRot(vec2(p.z * g.x, p.y)); }
vec2 hUvY(float s) { vec3 g = hSgn(); vec3 p = vHP * s; return hRot(vec2(p.x * g.y, p.z)); }
vec2 hUvZ(float s) { vec3 g = hSgn(); vec3 p = vHP * s; return hRot(vec2(-p.x * g.z, p.y)); }
vec4 hS(sampler2D t, float s) { return texture2D(t, hUvX(s)) * hW.x + texture2D(t, hUvY(s)) * hW.y + texture2D(t, hUvZ(s)) * hW.z; }
#else
vec2 hUvB(float s) { return hRot(vHUv) * s; }
vec4 hS(sampler2D t, float s) { return texture2D(t, hUvB(s)); }
#endif
vec3 hUnpack(vec4 c, float ns) { vec3 n = c.xyz * 2. - 1.; n.xy *= ns; return n; }
vec3 hBlendN(vec3 a, vec3 b) { return normalize(vec3(a.xy + b.xy, a.z * b.z)); }
mat3 hFrame(vec3 eye_pos, vec3 surf_norm, vec2 uv) {
  vec3 q0 = dFdx(eye_pos), q1 = dFdy(eye_pos); vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 N = surf_norm, q1perp = cross(q1, N), q0perp = cross(N, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = (det == 0.0) ? 0.0 : inversesqrt(det);
  return mat3(T * sc, B * sc, N);
}
// pháp tuyến tiếp tuyến tổng (PBR + chi tiết) cho một bộ uv
vec3 hTan(vec2 uvP, vec2 uvD) {
  vec3 n = vec3(0., 0., 1.);
#ifdef H_NOR
  n = hUnpack(texture2D(hMapN, uvP), hNrm.x);
#endif
#ifdef H_DETN
  n = hBlendN(n, hUnpack(texture2D(hMapDN, uvD), hNrm.y));
#endif
  return normalize(n);
}
`;

// khối đầu (thay map_fragment): trọng số triplanar, màu, chi tiết, mép, roughness, metalness, occlusion
const HARD_FRAG_MAIN = /* glsl */`
{
#ifdef H_TRI
  vec3 hn = normalize(vHN); hW = pow(abs(hn), vec3(4.)); hW /= dot(hW, vec3(1.));
#endif
  vec3 hc = vec3(1.);
#ifdef H_COL
  vec3 tc = hS(hMapC, hXf.x).rgb;
  if (hCol.w > 0.5) {
    float l = dot(tc, vec3(0.2126, 0.7152, 0.0722)) * hCol.x;
    vec3 rel = mix(vec3(l), tc * hInvMean, hCol.y);
    hc = pow(max(rel, vec3(0.)), vec3(hCol.z));
  } else hc = tc;
#endif
  float rgh = 1.0;
#ifdef H_RGH
  rgh = mix(hRgh.x, hRgh.y, hS(hMapR, hXf.x).g);
#endif
  float mtl = 1.0;
#ifdef H_MTL
  mtl = hS(hMapM, hXf.x).b;
#endif
  float occ = 1.0;
#ifdef H_AO
  occ = mix(1.0, hS(hMapA, hXf.x).r, hNrm.z);
#endif
#ifdef H_DET
  vec3 D = hS(hMapD, hXf.w).rgb;
  float bl = (D.r - 0.5) * 2.;
  hc *= 1. + hDet.x * hDet2.x * bl;
  rgh *= 1. - hDet.x * hDet2.y * bl;
  hc *= 1. + hDet.y * hDet2.z * D.g;
  rgh += hDet.y * hDet.w * D.g;
  hc *= 1. - hDet.z * hDet2.w * D.b;
  rgh += hDet.z * 0.22 * D.b;
  occ *= 1. - hDet.z * 0.45 * D.b;
#endif
#ifdef H_EDGE
  // mép theo độ cong thế giới: |dN| / |dP| = 1 / bán kính cong (không phụ thuộc độ phân giải)
  vec3 hdn = fwidth(normalize(vNormal)); float hdp = length(fwidth(vViewPosition));
  float curv = length(hdn) / max(hdp, 1e-6);
  hEdgeM = smoothstep(0.35, 1.0, curv / max(hEdge.z, 1e-4));
  hc *= 1. - hEdge.x * 0.6 * hEdgeM;
  hc *= 1. + hEdge.y * 0.3 * hEdgeM;
  rgh *= 1. - hEdge.y * 0.45 * hEdgeM;
  hc = mix(hc, hEdgeCol, hEdge.w * hEdgeM);
  rgh = mix(rgh, 0.9, hEdge.w * hEdgeM * 0.7);
#endif
  hc *= mix(1.0, occ, hNrm.w);
  diffuseColor.rgb *= hc;
  hRoughOut = clamp(rgh, 0.0, 1.0); hMetalOut = mtl; hOcc = occ;
}
`;

const HARD_FRAG_NORMAL = /* glsl */`
{
#if defined( H_NOR ) || defined( H_DETN )
#ifdef H_TRI
  vec3 hn = normalize(vHN); vec3 g = hSgn();
  vec3 tx = hTan(hUvX(hXf.x), hUvX(hXf.w)), ty = hTan(hUvY(hXf.x), hUvY(hXf.w)), tz = hTan(hUvZ(hXf.x), hUvZ(hXf.w));
  // xoay ngược phần xy về trục uv thật (uv đã bị hRot) rồi theo dấu mặt (Golus, whiteout)
  mat2 ir = mat2(hXf.y, -hXf.z, hXf.z, hXf.y);
  tx.xy = ir * tx.xy; ty.xy = ir * ty.xy; tz.xy = ir * tz.xy;
  tx.x *= g.x; ty.x *= g.y; tz.x *= -g.z;
  tx = vec3(tx.xy + hn.zy, abs(tx.z) * hn.x);
  ty = vec3(ty.xy + hn.xz, abs(ty.z) * hn.y);
  tz = vec3(tz.xy + hn.xy, abs(tz.z) * hn.z);
  vec3 nObj = normalize(tx.zyx * hW.x + ty.xzy * hW.y + tz.xyz * hW.z);
  normal = normalize(normalMatrix * nObj);
  #ifdef DOUBLE_SIDED
    normal *= faceDirection;
  #endif
#else
  mat3 htbn = hFrame(-vViewPosition, normal, hUvB(1.0));
  #ifdef DOUBLE_SIDED
    htbn[0] *= faceDirection; htbn[1] *= faceDirection;
  #endif
  vec2 hb = hRot(vHUv);
  normal = normalize(htbn * hTan(hb * hXf.x, hb * hXf.w));
#endif
#endif
  // chống lấp lánh: phương sai pháp tuyến trong điểm ảnh → tăng roughness (Kaplanyan/Toksvig kiểu rẻ)
  vec3 hdN = fwidth(normal);
  roughnessFactor = sqrt(clamp(roughnessFactor * roughnessFactor + hRgh.z * dot(hdN, hdN), 0.0, 1.0));
}
`;

const HARD_FRAG_AO = /* glsl */`
#ifdef H_FLOOR
{
  // env HDRI không có sàn của look: hướng phản chiếu chúc xuống dưới chân trời → nhân màu sàn (tối, hơi lam).
  // Mặt đứng nhìn từ trên thấy "sàn" + đường chân trời mềm theo roughness (đọc ra kim loại thay vì một mảng trắng).
  vec3 hRv = reflect(-geometryViewDir, geometryNormal);
  vec3 hRw = (vec4(hRv, 0.0) * viewMatrix).xyz;
  float hWd = 0.05 + 0.6 * material.roughness;
  float hK = (1.0 - smoothstep(-hWd, 0.3 * hWd, hRw.y)) * hFloor.a;
  reflectedLight.indirectSpecular *= mix(vec3(1.0), hFloor.rgb, hK);
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= mix(vec3(1.0), hFloor.rgb, hK);
  #endif
}
#endif
#ifdef H_OCC
{
  reflectedLight.indirectDiffuse *= hOcc;
  #if defined( USE_CLEARCOAT )
    clearcoatSpecularIndirect *= hOcc;
  #endif
  #if defined( USE_SHEEN )
    sheenSpecularIndirect *= hOcc;
  #endif
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    float hNV = saturate( dot( geometryNormal, geometryViewDir ) );
    reflectedLight.indirectSpecular *= computeSpecularOcclusion( hNV, hOcc, material.roughness );
  #endif
}
#endif
`;

const v4 = (a = 0, b = 0, c = 0, d = 0) => new THREE.Vector4(a, b, c, d);
// màu phản chiếu sàn mặc định: floorTint của token pha xám tối (sàn look tối hơn phông, không chiếu sáng)
export const FLOOR_REFLECT = '#3F97DC';
function floorVec(c, k) {
  const f = new THREE.Color(c ?? FLOOR_REFLECT).lerp(new THREE.Color(0.32, 0.315, 0.31), 0.85);
  return v4(f.r, f.g, f.b, k);
}
export function applyHard(material, cfg = {}) {
  const pbr = cfg.pbr || null, raw = pbr ? pbr.raw : {};
  const det = cfg.detail || null, edge = cfg.edge || null;
  const has = {
    TRI: !!cfg.triplanar,
    COL: !!(raw.color && cfg.useColor !== false),
    NOR: !!(raw.normal && cfg.useNormal !== false),
    RGH: !!(raw.rough && cfg.useRough !== false),
    MTL: !!(raw.metal && cfg.useMetal),
    AO: !!(raw.ao && cfg.useAO !== false && (cfg.aoIntensity ?? 1) > 0),
    DET: !!(det && det.tex),
    DETN: !!(det && det.nrm && (det.normalScale ?? 1) !== 0),
    EDGE: !!(edge && ((edge.dark || 0) + (edge.wear || 0) + (edge.dust || 0)) > 0),
    FLOOR: (cfg.floor ?? 0.8) > 0,
  };
  has.OCC = has.AO || has.DET;
  const norm = cfg.normalize && has.COL ? cfg.normalize : null;
  const mean = pbr ? pbr.mean : new THREE.Color(0.5, 0.5, 0.5), luma = pbr ? pbr.meanLuma : 0.5;
  const rot = cfg.rotation || 0, scale = cfg.scale ?? 1;
  const rr = cfg.roughRange || [0, 1];
  const u = {
    hMapC: { value: raw.color || null }, hMapN: { value: raw.normal || null }, hMapR: { value: raw.rough || null },
    hMapM: { value: raw.metal || null }, hMapA: { value: raw.ao || null },
    hMapD: { value: det ? det.tex : null }, hMapDN: { value: det ? det.nrm : null },
    hXf: { value: v4(scale, Math.cos(rot), Math.sin(rot), det ? (det.scale ?? scale * 2) : 1) },
    hCol: { value: v4(1 / Math.max(luma, 1e-4), norm ? (norm.chroma ?? 0.3) : 0, norm ? (norm.contrast ?? 1) : 1, norm ? 1 : 0) },
    hInvMean: { value: new THREE.Vector3(1 / Math.max(mean.r, 1e-4), 1 / Math.max(mean.g, 1e-4), 1 / Math.max(mean.b, 1e-4)) },
    hRgh: { value: v4(rr[0], rr[1], cfg.specAA ?? 0.6, 0) },
    hNrm: { value: v4(cfg.normalScale ?? 1, det ? (det.normalScale ?? 1) : 0, cfg.aoIntensity ?? 1, cfg.cavity ?? 0.35) },
    hDet: { value: v4(det?.blotch ?? 0, det?.scratch ?? 0, det?.pits ?? 0, det?.scratchRough ?? 0.25) },
    hDet2: { value: v4(det?.blotchColor ?? 0.25, det?.blotchRough ?? 0.3, det?.scratchColor ?? 0.2, det?.pitsColor ?? 0.5) },
    hEdge: { value: v4(edge?.dark ?? 0, edge?.wear ?? 0, edge?.width ?? 0.03, edge?.dust ?? 0) },
    hEdgeCol: { value: new THREE.Color(edge?.dustColor ?? '#8a7f70') },
    hFloor: { value: floorVec(cfg.floorColor, cfg.floor ?? 0.8) },
  };
  const flags = Object.keys(has).filter((k) => has[k]);
  const defs = flags.map((k) => `#define H_${k}\n`).join('');
  material.userData.hard = u;
  material.userData.hardFlags = flags;
  material.customProgramCacheKey = () => `hard1|${flags.join(',')}|${material.type}`;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = HARD_VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvHP = position; vHN = normal; vHUv = uv;');
    sh.fragmentShader = defs + HARD_FRAG_PARS + sh.fragmentShader
      .replace('#include <map_fragment>', HARD_FRAG_MAIN)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * hRoughOut;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * hMetalOut;')
      .replace('#include <normal_fragment_maps>', HARD_FRAG_NORMAL)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + HARD_FRAG_AO);
  };
  material.needsUpdate = true;
  return material;
}

// ------------------------------------------------------------------------------------------------
// 4. Hình học cho vật cứng
// ------------------------------------------------------------------------------------------------
// bevelBox(w, h, d, r, { seg 6, uvScale 1 }) — hộp bo mép bán kính r: lưới dồn đỉnh vào vùng bo, pháp tuyến giải tích (mép bắt
// sáng mượt), UV hộp theo đơn vị thế giới × uvScale (không méo giữa các mặt).
export function bevelBox(w, h, d, r, { seg = 6, uvScale = 1 } = {}) {
  r = Math.max(1e-4, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const n = 2 * seg + 1;
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n);
  const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv;
  const half = [w / 2, h / 2, d / 2], core = half.map((v) => v - r);
  // t ∈ [-1,1] lưới đều (n = 2·seg + 1 đoạn) → seg đoạn trong vùng bo mỗi đầu, 1 đoạn phẳng ở giữa
  const remap = (t, ax) => {
    const i = Math.round((t + 1) / 2 * n), neg = i <= seg, j = neg ? i : n - i;
    return (neg ? -1 : 1) * (core[ax] + r * Math.cos((Math.PI / 2) * j / seg));
  };
  const v = new THREE.Vector3(), c = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const fx = N.getX(i), fy = N.getY(i), fz = N.getZ(i);
    v.set(remap(P.getX(i), 0), remap(P.getY(i), 1), remap(P.getZ(i), 2));
    // điểm lõi + hướng → mặt bo
    c.set(Math.max(-core[0], Math.min(core[0], v.x)), Math.max(-core[1], Math.min(core[1], v.y)), Math.max(-core[2], Math.min(core[2], v.z)));
    nn.subVectors(v, c); if (nn.lengthSq() < 1e-12) nn.set(fx, fy, fz); nn.normalize();
    v.copy(c).addScaledVector(nn, r);
    P.setXYZ(i, v.x, v.y, v.z); N.setXYZ(i, nn.x, nn.y, nn.z);
    if (Math.abs(fx) > 0.5) UV.setXY(i, -fx * v.z * uvScale, v.y * uvScale);
    else if (Math.abs(fy) > 0.5) UV.setXY(i, v.x * uvScale, -fy * v.z * uvScale);
    else UV.setXY(i, fz * v.x * uvScale, v.y * uvScale);
  }
  P.needsUpdate = N.needsUpdate = UV.needsUpdate = true;
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// bevelCylinder(radius, height, bevel, { radial 96, arc 6, uvScale 1 }) — trụ đứng (trục Y, đáy ở y = 0), hai mép bo
export function bevelCylinder(radius, height, bevel, { radial = 96, arc = 6, uvScale = 1 } = {}) {
  const b = Math.min(bevel, radius * 0.5, height * 0.5), pts = [];
  pts.push(new THREE.Vector2(0, 0), new THREE.Vector2(radius - b, 0));
  for (let i = 1; i <= arc; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * i / arc; pts.push(new THREE.Vector2(radius - b + b * Math.cos(a), b + b * Math.sin(a))); }
  for (let i = 0; i <= arc; i++) { const a = (Math.PI / 2) * i / arc; pts.push(new THREE.Vector2(radius - b + b * Math.cos(a), height - b + b * Math.sin(a))); }
  pts.push(new THREE.Vector2(0, height));
  const g = new THREE.LatheGeometry(pts, radial);
  // UV theo đơn vị thế giới: u = chu vi, v = độ dài profile
  const P = g.attributes.position, UV = g.attributes.uv; let L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  for (let i = 0; i < P.count; i++) { const k = i % pts.length, seg = Math.floor(i / pts.length); UV.setXY(i, (seg / radial) * 2 * Math.PI * radius * uvScale, L[k] * uvScale); }
  UV.needsUpdate = true; g.computeVertexNormals();
  return g;
}

// boxUV(geometry, scale = 1) — viết lại uv theo trục trội của pháp tuyến (hình không có UV / UV xấu). Hình cong mạnh nên
// dùng { triplanar: true } của vật liệu thay vì boxUV (đường nối ở 45°).
export function boxUV(geometry, scale = 1) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let t = 0; t < P.count; t += 3) {              // mỗi tam giác một trục chiếu (theo pháp tuyến trung bình)
    let nx = 0, ny = 0, nz = 0; for (let k = 0; k < 3; k++) { nx += N.getX(t + k); ny += N.getY(t + k); nz += N.getZ(t + k); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    for (let k = 0; k < 3; k++) {
      const i = t + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (ax >= ay && ax >= az) uv.set([(nx > 0 ? -z : z) * scale, y * scale], i * 2);
      else if (ay >= az) uv.set([x * scale, (ny > 0 ? -z : z) * scale], i * 2);
      else uv.set([(nz > 0 ? x : -x) * scale, y * scale], i * 2);
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// hardMaterial(ctx, { name, set, setOpts, params, hard, detail, env }) — dựng MeshPhysicalMaterial + applyHard + useEnv.
// Dùng bởi metal.js / wood.js / leather.js; tự viết vật liệu mới cũng gọi hàm này.
export async function hardMaterial(ctx, { name = 'hard', set = null, setOpts = {}, params = {}, hard = {}, detail = null, env = 0 } = {}) {
  const pbr = set ? await loadPBR(ctx, set, setOpts) : null;
  const m = new THREE.MeshPhysicalMaterial(params);
  m.name = name;
  applyHard(m, { ...hard, pbr, detail });
  if (env > 0 && ctx.look && ctx.look.useEnv) ctx.look.useEnv(m, env);
  m.userData.hardSpec = { name, set, env };
  return m;
}

// màu tuyến tính từ [r,g,b] tuyến tính / chuỗi hex sRGB / THREE.Color
export function linColor(c, fallback = '#808080') {
  if (c == null) c = fallback;
  if (c.isColor) return c.clone();
  if (Array.isArray(c)) return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
  return new THREE.Color(c);
}

export const seedOf = (s) => (typeof s === 'number' ? s >>> 0 : hashString(String(s)));
