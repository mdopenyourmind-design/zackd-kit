// env.js — môi trường dùng chung (nền ngoài trời) cho mọi cảnh của kit: studio_blue (như cũ) · sea_day (biển ban ngày) · underwater.
// Khai ở shot trong project.json, KHÔNG sửa mã cảnh:
//   { "id": "a", "scene": "_modeltest", "env": { "preset": "sea_day", "time": 16.5, "waves": 0.5, "clouds": 0.45, "sunAz": -30, "blur": 0.3 } }
//   (hoặc "params": { "env": … }, hoặc config.env của cảnh). Không khai / "studio_blue" → không đổi gì (pixel dự án cũ giữ nguyên).
// Móc vào vòng vẽ qua core/look.js (plugin M2): createEnv(ctx, spec) chạy trong hooks.setEnvironment TRƯỚC scene.setup,
// env.afterSetup(ctx) chạy sau scene.setup (đã biết tư thế camera giữa shot → hướng nắng, mực nước), cập nhật theo t qua hooks.onAfterUpdate.
//
// Kỹ thuật (một lượt toàn màn hình, rẻ):
//   - Quad toàn khung vẽ ĐẦU TIÊN (renderOrder −20). Mỗi điểm ảnh dựng tia camera → giao giải tích với mặt biển y = mực nước
//     (đơn vị mét = đơn vị cảnh × metersPerUnit). Biển: tổng 8 sóng Gerstner-dạng-độ-dốc + 2 lớp gợn nhiễu giá trị, LỌC theo dấu chân
//     điểm ảnh (sóng ngắn hơn dấu chân bị tắt và năng lượng độ dốc chuyển vào độ nhám → không răng cưa, không nhấp nháy ở xa);
//     Fresnel Schlick phản chiếu trời (có mây), lấp lánh nắng = phân bố Beckmann theo độ nhám đó (gần: hạt lấp lánh, xa: vệt nắng loe);
//     màu thân nước + bọt đầu sóng theo "waves"; sương khí quyển theo quãng đường; chân trời theo độ cong Trái Đất (≈ 3,57·√h km).
//   - Trời: gradient theo độ cao + dải sương chân trời + đĩa nắng + quầng; mây khối mềm = fbm trên lớp mây 1,2 km, tự che bóng
//     theo hướng nắng, trôi theo t, mỏng dần về chân trời.
//   - Dưới nước: hấp thụ theo kênh (đỏ mất trước), cửa sổ Snell (≈ 48,6°) nhìn lên mặt nước gợn, phản xạ toàn phần ngoài cửa sổ,
//     đáy cát có caustics giả, tia nắng xuyên = tích phân 12 mẫu dọc tia qua trường "trục sáng" song song hướng nắng khúc xạ,
//     hạt lơ lửng = THREE.Points vị trí băm theo chỉ số + trôi theo t.
//   - Ghi gl_FragDepth đúng (mặt biển / đáy) → AO, DOF của core/post.js xử lý như vật thật; trời = depth xa nhất (mờ DOF tối đa).
//     "blur" thêm độ mềm thủ tục (lọc dải tần) cho hậu cảnh khi cảnh không bật DOF.
//   - Ánh sáng chủ thể khớp nền: key = nắng (màu theo giờ, hướng theo sunAz/sunEl so với camera giữa shot), fill phía camera,
//     hemi = trời / mặt nước, IBL = bầu trời cùng hàm màu (PMREM dựng trên CPU, quy ước equirect của three).
// Tất định: không nguồn ngẫu nhiên / đồng hồ; mọi thứ là hàm của (tham số, seed, tLocal). Mọi phép trong shader liên tục theo đầu vào
// (nhiễu giá trị nội suy C1, ngưỡng bằng smoothstep) → sai số ulp của driver không biến thành nhảy giá trị.
import * as THREE from 'three';

export const ENV_VERSION = '0.2.0';
const D2R = Math.PI / 180;

// ---------------------------------------------------------------------------------------------
// Preset + tham số (đơn vị: giờ 0–24, góc độ, mét). sunAz: 0 = nắng ở phía TRƯỚC máy (ngược sáng, vệt lấp lánh trong khung),
// + = lệch sang phải khung, ±180 = sau lưng máy. sunEl: null = suy từ giờ trong ngày.
// ---------------------------------------------------------------------------------------------
export const ENV_PRESETS = Object.freeze({
  studio_blue: null,
  sea_day: {
    kind: 'sea', time: 11, waves: 0.45, clouds: 0.4, sunAz: -6, sunEl: null, blur: 0.25, haze: 0.45,
    height: 1.6,            // mắt (camera giữa shot) cao bao nhiêu mét trên mặt biển — khi không khai seaY
    seaY: null,             // mực nước theo đơn vị cảnh (ghi đè height)
    metersPerUnit: null,    // null = look.unitScale của cảnh (vd. 0,01 khi cảnh dùng cm), không có thì 1
    wind: 35,               // hướng gió (độ, theo trục x thế giới) — hướng sóng chính
    fill: 0.55, sun: 1, exposure: 1, seed: 7,
  },
  // biển + bầu trời HDRI CC0 (kit/assets/env/<tên>/<tên>_2k|4k.hdr — 4k tự chọn khi --scale ≥ 2). Hướng nắng trong ảnh đo từ điểm ảnh
  // (bảng HDRI_SUN dự phòng), ảnh được XOAY để mặt trời trong ảnh nằm đúng sunAz → lấp lánh trên nước + đèn chủ thể cùng hướng.
  // Độ cao nắng lấy từ ảnh (time / sunEl bị bỏ qua cho hướng). Thiếu file → tự về trời thủ tục của sea_day.
  sea_midday: { base: 'sea_day', hdri: 'kloofendal_48d_partly_cloudy_puresky', clouds: 0, waves: 0.45, haze: 0.35, sunAz: -25, blur: 0.25 },
  sea_clear:  { base: 'sea_day', hdri: 'qwantani_puresky', clouds: 0, waves: 0.4, haze: 0.3, sunAz: -20, blur: 0.25 },
  sea_sunset: { base: 'sea_day', hdri: 'belfast_sunset_puresky', clouds: 0, waves: 0.35, haze: 0.5, sunAz: -6, blur: 0.15, fill: 0.7 },
  underwater: {
    kind: 'under', time: 12, waves: 0.5, clouds: 0, sunAz: -10, sunEl: null, blur: 0.2, haze: 0.5,
    depth: 4.5,             // camera giữa shot ở sâu bao nhiêu mét dưới mặt nước
    floor: 11,              // đáy cát ở độ sâu (m); 0 = không đáy
    rays: 0.85, particles: 0.7, metersPerUnit: null, wind: 35, fill: 0.6, sun: 1, exposure: 1.22, seed: 11,
  },
});

export const envName = (spec) => (spec == null ? null : typeof spec === 'string' ? spec : spec.preset || 'sea_day');

export function resolveEnvSpec(spec) {
  const name = envName(spec);
  if (!name || name === 'studio_blue') return null;
  if (!(name in ENV_PRESETS)) { console.warn(`[env] preset "${name}" không có — dùng studio_blue. Có: ${Object.keys(ENV_PRESETS).join(', ')}`); return null; }
  const over = typeof spec === 'object' ? spec : {};
  const P = ENV_PRESETS[name], B = P.base ? ENV_PRESETS[P.base] : {};
  const out = { ...B, ...P, ...over, preset: name };
  delete out.base;
  out.waves = clamp(+out.waves || 0, 0, 1); out.clouds = clamp(+out.clouds || 0, 0, 1); out.blur = clamp(+out.blur || 0, 0, 1); out.haze = clamp(+out.haze || 0, 0, 1);
  out.time = clamp(Number.isFinite(+out.time) ? +out.time : 12, 5, 19.5);
  return out;
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lin = (hex, gain = 1) => new THREE.Color(hex).convertSRGBToLinear().multiplyScalar(gain);
// bảng màu theo độ cao mặt trời (độ) — nội suy tuyến tính trên giá trị tuyến tính
function ramp(table, el) {
  if (el <= table[0][0]) return lin(table[0][1]);
  for (let i = 1; i < table.length; i++) if (el <= table[i][0]) { const k = (el - table[i - 1][0]) / (table[i][0] - table[i - 1][0]); return lin(table[i - 1][1]).lerp(lin(table[i][1]), k); }
  return lin(table[table.length - 1][1]);
}
export const sunElevationAt = (time) => clamp(64 * Math.sin(Math.PI * (time - 6) / 12), 2, 75);
export function palette(el) {
  return {
    sun: ramp([[0, '#FF7A3D'], [6, '#FFA65A'], [15, '#FFD29A'], [30, '#FFEACB'], [50, '#FFF6EA']], el),
    zenith: ramp([[0, '#3C5D98'], [10, '#3F78C2'], [30, '#2E7DD6'], [60, '#226DCB']], el),
    horizon: ramp([[0, '#F0B78F'], [6, '#F2CFAE'], [14, '#DCE9EF'], [30, '#CDEAF8']], el),
    seaDeep: ramp([[0, '#1A4560'], [20, '#0F5878'], [50, '#0B6083']], el),
    seaShallow: ramp([[0, '#2A7D86'], [30, '#1C9DA6']], el),
  };
}

// Hướng mặt trời trong 3 HDRI của kit (độ, quy ước equirect three: az = atan2(z, x), el = độ cao), đo bằng tâm sáng các điểm ảnh
// ≥ 50 % đỉnh trên bản 2k (bản 4k lệch < 0,01°). Dùng khi không tự đo được (ảnh không có đốm nắng rõ). Đo lại: env.hdriInfo.
export const HDRI_SUN = Object.freeze({
  kloofendal_48d_partly_cloudy_puresky: { az: 34.25, el: 47.88 },
  qwantani_puresky: { az: 35.98, el: 28.06 },
  belfast_sunset_puresky: { az: 46.47, el: 3.81 },
});
const HZ_EL = 0.012;          // rad (~0,7°): hàng HDRI dùng cho dải sát chân trời / sương xa (tránh đường tối ở đúng hàng xích đạo)
const lumOf = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** đường dẫn HDRI theo độ phân giải: tên thư mục → env/<tên>/<tên>_2k|4k.hdr; đường dẫn _2k/_4k → đổi theo scale. Trả danh sách thử. */
export function hdriCandidates(h, scale = 1) {
  const want = scale >= 2 ? '4k' : '2k', other = want === '4k' ? '2k' : '4k';
  const s = String(h);
  if (!/[\/]|\.hdr$/i.test(s)) return [`env/${s}/${s}_${want}.hdr`, `env/${s}/${s}_${other}.hdr`];
  const m = s.match(/^(.*)_(2k|4k)\.hdr$/i);
  return m ? [`${m[1]}_${want}.hdr`, `${m[1]}_${other}.hdr`] : [s];
}
/** đo HDRI (dữ liệu Float RGBA của RGBELoader, hàng 0 = đỉnh ảnh): hướng nắng, màu chân trời / thiên đỉnh, màu quầng nắng */
export function measureHdri(tex) {
  const { data, width: W, height: H } = tex.image;
  const L = (i) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  let mx = 0; for (let i = 0; i < W * H * 4; i += 4) { const l = L(i); if (l > mx) mx = l; }
  const dir = (x, y, out) => { const el = (0.5 - (y + 0.5) / H) * Math.PI, ph = ((x + 0.5) / W - 0.5) * 2 * Math.PI; return out.set(Math.cos(el) * Math.cos(ph), Math.sin(el), Math.cos(el) * Math.sin(ph)); };
  const acc = new THREE.Vector3(), d = new THREE.Vector3(); let n = 0;
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, l = L(i); if (l < mx * 0.5) continue; acc.addScaledVector(dir(x, y, d), l); n++; }
  const hor = new THREE.Color(0, 0, 0), zen = new THREE.Color(0, 0, 0); let nh = 0, nz = 0;
  for (let y = 0; y < H / 2; y++) {
    const el = (0.5 - (y + 0.5) / H) * 180;
    const isH = el > 0.7 && el < 3, isZ = el > 60; if (!isH && !isZ) continue;
    for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4, r = Math.min(data[i], 30), g = Math.min(data[i + 1], 30), b = Math.min(data[i + 2], 30); if (isH) { hor.r += r; hor.g += g; hor.b += b; nh++; } else { zen.r += r; zen.g += g; zen.b += b; nz++; } }
  }
  hor.multiplyScalar(1 / Math.max(1, nh)); zen.multiplyScalar(1 / Math.max(1, nz));
  // median độ chói nửa trên (thưa) → có đốm nắng rõ không
  const sam = []; for (let y = 0; y < H / 2; y += 8) for (let x = 0; x < W; x += 8) sam.push(L((y * W + x) * 4)); sam.sort((a, b) => a - b);
  const med = sam[sam.length >> 1] || 1e-6;
  const sun = n ? acc.normalize() : null;
  // màu quầng: điểm ảnh trong 4° quanh nắng, chưa bị kẹp (< 90 % đỉnh)
  const halo = new THREE.Color(0, 0, 0);
  if (sun) {
    const c4 = Math.cos(4 * Math.PI / 180); let nhl = 0;
    for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) { if (dir(x, y, d).dot(sun) < c4) continue; const i = (y * W + x) * 4; if (L(i) > mx * 0.9) continue; halo.r += data[i]; halo.g += data[i + 1]; halo.b += data[i + 2]; nhl++; }
    if (nhl) halo.multiplyScalar(1 / nhl);
  }
  return { sun, peak: mx, median: med, clear: mx > 6 * med, horizon: hor, zenith: zen, halo, az: sun ? Math.atan2(sun.z, sun.x) / D2R : null, el: sun ? Math.asin(sun.y) / D2R : null };
}

// ---------------------------------------------------------------------------------------------
// GLSL
// ---------------------------------------------------------------------------------------------
const GLSL_NOISE = /* glsl */`
uint evH(uint x){ x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
float evHash(ivec2 c){ return float(evH(uint(c.x) * 2654435761U ^ uint(c.y) * 2246822519U ^ 0x9E3779B9U)) / 4294967295.; }
// nhiễu giá trị + đạo hàm (C1, liên tục qua biên ô)
vec3 evNoiseD(vec2 x){
  vec2 fl = floor(x), f = x - fl; ivec2 i = ivec2(fl);
  vec2 u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = evHash(i), b = evHash(i + ivec2(1, 0)), c = evHash(i + ivec2(0, 1)), d = evHash(i + ivec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}
float evNoise(vec2 x){ return evNoiseD(x).x; }
const mat2 EV_ROT = mat2(0.8, 0.6, -0.6, 0.8);
float evFbm(vec2 p, int oct){ float s = 0., a = 0.5, n = 0.; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * evNoise(p); n += a; p = EV_ROT * p * 2.03 + 17.1; a *= 0.5; } return s / n; }
`;

const FRAG = /* glsl */`
precision highp float;
varying vec2 vNdc;
uniform mat4 uInvProj, uCamWorld, uViewM, uProj;
uniform vec3 uO;            // vị trí mắt, mét (x, độ cao trên mặt nước (âm = dưới nước), z)
uniform float uMpu, uSeaY, uFar, uTime, uPix, uBlur, uWaves, uClouds, uHaze, uExposure, uKind, uFloorM, uRays;
uniform vec3 uSun, uSunCol, uZen, uHor, uHazeC, uSeaDeep, uSeaShallow;
uniform vec2 uSeed, uWind;
${GLSL_NOISE}
const float PI = 3.14159265;

// ---------- trời ----------
uniform sampler2D uHdr; uniform float uUseHdr, uHdrRot, uHdrGain, uHzEl, uHdrReflMax, uPass;
vec3 hdrAt(vec3 d){     // ảnh HDRI equirect (quy ước three, flipY), xoay quanh trục đứng; dưới HZ_EL lấy hàng HZ_EL (khớp chân trời biển)
  float cr = cos(uHdrRot), sr = sin(uHdrRot);
  vec3 e = normalize(vec3(cr * d.x + sr * d.z, max(d.y, uHzEl), -sr * d.x + cr * d.z));
  return texture2D(uHdr, vec2(atan(e.z, e.x) * 0.15915494 + 0.5, asin(clamp(e.y, -1., 1.)) * 0.31830989 + 0.5)).rgb * uHdrGain;
}
vec3 skyBase(vec3 d, bool noSun){
  float y = max(d.y, 0.);
  vec3 c;
  if (uUseHdr > 0.5) {   // phản chiếu (noSun): kẹp độ sáng → không có ảnh mặt trời sắc trong từng mặt sóng (đã có lấp lánh Beckmann)
    c = hdrAt(d);
    return noSun ? min(c, vec3(uHdrReflMax)) : c;
  }
  c = mix(uHor, uZen, pow(smoothstep(0., 1., y), 0.5));
  c = mix(c, uHazeC, exp(-y * (9. + 10. * (1. - uHaze))));
  float ca = max(dot(d, uSun), 0.);
  c += uSunCol * (0.012 * pow(ca, 6.) + 0.05 * pow(ca, 60.));   // quầng (Mie)
  return c;
}
// mây khối mềm trên lớp 1,2 km; trả (màu, độ phủ)
vec4 clouds(vec3 o, vec3 d, int oct, float soft){
  if (uClouds <= 0.001 || d.y <= 0.004) return vec4(0.);
  float tC = (1200. - o.y) / d.y;
  vec2 q = (o.xz + d.xz * tC) / 1500. + uSeed + uWind * (uTime * 0.0035);
  vec2 w = vec2(evFbm(q * 0.7 + 3.1, 3), evFbm(q * 0.7 + 9.7, 3)) - 0.5;           // vặn miền nhẹ → dáng khối
  float den = evFbm(q + 0.6 * w, oct);
  float th = 0.72 - 0.42 * uClouds, wdt = 0.12 + 0.25 * soft;
  float cov = smoothstep(th - wdt * 0.5, th + wdt, den);
  float den2 = evFbm(q + 0.6 * w + uSun.xz * 0.05, oct);                           // tự che bóng theo hướng nắng
  float lit = clamp(0.62 + (den - den2) * 3.2, 0.2, 1.2);
  vec3 amb = mix(uHor, uZen, 0.35) * 0.95;
  vec3 col = amb * (0.75 + 0.25 * lit) + uSunCol * 0.085 * lit;
  float ca = max(dot(d, uSun), 0.);
  col += uSunCol * 0.05 * pow(ca, 10.) * (1. - cov) * 3.;                          // viền bạc quanh nắng
  float fade = smoothstep(0.0, 0.10, d.y);
  col = mix(col, uHazeC, exp(-d.y * 9.) * 0.75);
  return vec4(col, cov * fade);
}
// màu sương / chân trời theo hướng: HDRI → đúng hàng chân trời của ảnh cùng phương vị (biển xa tan đúng vào trời, không hở dải)
vec3 hazeAt(vec3 d){ return uUseHdr > 0.5 ? min(hdrAt(vec3(d.x, 0., d.z)), vec3(uHdrReflMax)) : uHazeC; }
vec3 skyCol(vec3 o, vec3 d, int oct, float soft, bool disc){
  vec3 c = skyBase(d, !disc);
  if (disc && uUseHdr < 0.5) {
    float ca = dot(d, uSun), w = 0.00002 + 0.0004 * soft;
    c += uSunCol * 36. * smoothstep(0.99999 - w, 0.999995, ca);
  }
  vec4 cl = clouds(o, d, oct, soft);
  return mix(c, cl.rgb, cl.a);
}

// ---------- biển ----------
// tổng sóng: trả (gx, gz) độ dốc + năng lượng độ dốc bị lọc (cộng vào độ nhám)
vec3 seaSlope(vec2 p, float fp){
  vec2 g = vec2(0.); float lost = 0.;
  float lam = mix(2.2, 7.5, uWaves), amp = mix(0.022, 0.065, uWaves);
  float ang0 = atan(uWind.y, uWind.x);
  for (int i = 0; i < 8; i++) {
    float ang = ang0 + (evHash(ivec2(i, 3)) - 0.5) * 3.0;                       // trải hướng rộng → mặt biển chéo nhau, không thành sọc
    vec2 dir = vec2(cos(ang), sin(ang));
    float k = 2. * PI / lam, om = sqrt(9.81 * k), ph = evHash(ivec2(i, 7)) * 6.2832;
    float s = amp * (0.75 + 0.5 * evHash(ivec2(i, 11)));
    float wgt = 1. - smoothstep(0.25 * lam, 0.9 * lam, fp);
    g += wgt * s * dir * cos(k * dot(dir, p) - om * uTime + ph);
    lost += (1. - wgt) * 0.5 * s * s;
    lam *= 0.63; amp *= 0.86;
  }
  // sóng vụn + gợn: 3 lớp nhiễu có đạo hàm (xoay khác nhau), trôi theo gió → phá tính đều của tổng sóng
  for (int j = 0; j < 3; j++) {
    float sc = j == 0 ? 0.38 : j == 1 ? 1.9 : 5.3, lamr = 1. / sc;
    vec2 pr = j == 1 ? EV_ROT * p : p;
    vec3 n = evNoiseD(pr * sc + uWind * uTime * (j == 0 ? 0.12 : j == 1 ? 0.35 : 0.7) + float(j) * 13.7);
    float s = (j == 0 ? 0.09 : j == 1 ? 0.10 : 0.07) * (0.5 + uWaves);
    float wgt = 1. - smoothstep(0.25 * lamr, 0.9 * lamr, fp);
    g += wgt * s * n.yz;
    lost += (1. - wgt) * 0.5 * s * s;
  }
  return vec3(g, lost);
}

// ---------- vật chạm nước (tối đa 6 vùng giao, elip đo trên CPU mỗi khung, mét): gợn tròn lan ra, bọt viền, bóng mềm
#define MAXC 6
uniform float uCtN, uRipple, uFoamC;
uniform vec4 uCt[MAXC], uCtA[MAXC], uCtB[MAXC];   // (cx, cz, r1, r2) · (trục cos, sin, cuối bóng x, z) · (bề rộng bóng, độ đậm, pha, 0)
void contactFx(vec2 p, float fp, inout vec2 g, out float foam, out float shadow){
  foam = 0.; shadow = 0.;
  for (int i = 0; i < MAXC; i++) {
    if (float(i) >= uCtN) break;
    vec4 c = uCt[i], a = uCtA[i], b = uCtB[i];
    vec2 q = p - c.xy, ax = a.xy, ay = vec2(-a.y, a.x);
    vec2 l = vec2(dot(q, ax), dot(q, ay)) / c.zw;
    float ll = length(l), rm = sqrt(c.z * c.w);
    float de = (ll - 1.) * rm;                                             // ~ khoảng cách tới viền giao (m, + = ngoài)
    vec2 rad = normalize(ax * l.x / c.z + ay * l.y / c.w + 1e-6);          // hướng ra ngoài (pháp tuyến elip)
    float out1 = smoothstep(-0.004, 0.006, de);
    // gợn: 2 đoàn sóng mao dẫn λ 3,2 cm / 5,5 cm, vận tốc pha theo tán sắc ω² = gk + (σ/ρ)k³, tắt dần theo khoảng cách
    float env = out1 * exp(-max(de, 0.) / (0.10 + 0.6 * rm));
    for (int k = 0; k < 2; k++) {
      float lam = k == 0 ? 0.032 : 0.055, kk = 6.2831853 / lam, om = sqrt(9.81 * kk + 7.2e-5 * kk * kk * kk);
      float w = 1. - smoothstep(0.25 * lam, 0.9 * lam, fp);
      float amp = (k == 0 ? 0.16 : 0.11) * uRipple;
      g += w * env * amp * rad * cos(kk * de - om * uTime + b.z + float(k) * 2.1);
    }
    // bọt: viền mảnh sát giao tuyến, đứt đoạn theo nhiễu trôi
    float fz = evNoise(p * 55. + vec2(uTime * 0.6, -uTime * 0.4) + b.z) * 0.6 + evNoise(p * 140. - uTime * 0.9) * 0.4;
    float ring = (1. - smoothstep(0.0, 0.010 + 0.25 * fp, abs(de - 0.002))) * smoothstep(0.30, 0.62, fz);
    float halo = out1 * exp(-max(de, 0.) / 0.025) * smoothstep(0.55, 0.8, fz) * 0.5;
    foam = max(foam, (ring + halo) * uFoamC);
    // bóng mềm: đoạn từ tâm giao tới bóng đỉnh vật (chiếu theo nắng), bề rộng ~ bán kính vật
    vec2 s0 = c.xy, s1 = a.zw, sd = s1 - s0;
    float u = clamp(dot(p - s0, sd) / max(dot(sd, sd), 1e-6), 0., 1.);
    float ds = length(p - s0 - sd * u);
    shadow = max(shadow, (1. - smoothstep(0.45 * b.x, 1.6 * b.x, ds)) * b.y * (1. - 0.5 * u));
  }
}

vec4 shadeSea(vec3 o, vec3 d, float tM, out float depthT){
  vec3 p = o + d * tM;
  float fp = tM * uPix * (1. + 2.5 * uBlur) / sqrt(max(-d.y, 0.02));    // dấu chân điểm ảnh trên mặt nước (m, trung bình nhân hai chiều)
  vec3 sl = seaSlope(p.xz, fp);
  float cFoam = 0., cShadow = 0.;
  if (uCtN > 0.5) { vec2 g2 = sl.xy; contactFx(p.xz, fp, g2, cFoam, cShadow); sl.xy = g2; }
  vec3 n = normalize(vec3(-sl.x, 1., -sl.y));
  vec3 v = -d;
  float rough2 = 0.0005 + 0.0018 * uWaves + 2. * sl.z + 0.004 * uBlur;   // phương sai độ dốc vi mô (Beckmann m²)
  float nv = max(dot(n, v), 0.02);
  float F = 0.02 + 0.98 * pow(1. - nv, 5.);
  vec3 r = reflect(d, n); r.y = abs(r.y) + 0.002; r = normalize(r);
  vec3 refl = skyCol(p, r, 3, 0.5 + uBlur, false);
  // thân nước: sâu → xanh đậm; sườn sóng ngược nắng sáng lên màu ngọc (tán xạ trong sóng)
  float sunUp = max(uSun.y, 0.);
  float sss = pow(max(dot(normalize(vec3(-uSun.x, 0.15, -uSun.z)), v), 0.), 3.) * clamp(length(sl.xy) * 4., 0., 1.);
  vec3 body = uSeaDeep * (0.55 + 0.9 * sunUp) + uSeaShallow * (0.10 + 0.55 * sss) * (0.3 + 0.7 * sunUp);
  body *= 1. - 0.45 * cShadow;
  vec3 col = mix(body, refl, F);
  // lấp lánh nắng: Beckmann theo nửa vector
  vec3 h = normalize(uSun + v);
  float nh = max(dot(n, h), 1e-3), nh2 = nh * nh;
  float D = exp(-(1. - nh2) / (nh2 * rough2)) / (PI * rough2 * nh2 * nh2);
  float Fs = 0.02 + 0.98 * pow(1. - max(dot(h, v), 0.), 5.);
  col += uSunCol * min(D * Fs / (4. * nv), 220.) * step(0., uSun.y) * 0.9 * (1. - 0.85 * cShadow);
  // bọt đầu sóng (chỉ khi sóng lớn)
  float foamOn = smoothstep(0.45, 0.95, uWaves) * (1. - smoothstep(30., 400., tM));
  if (foamOn > 0.001) {
    float fz = evFbm(p.xz * 0.45 + uWind * uTime * 0.08 + 5.3, 4);
    col = mix(col, (uHor * 0.6 + uSunCol * 0.12) * 1.1, foamOn * smoothstep(0.66, 0.82, fz + 0.25 * length(sl.xy)));
  }
  if (cFoam > 0.) col = mix(col, (uHor * 0.62 + uSunCol * 0.16) * 1.15 * (1. - 0.35 * cShadow), clamp(cFoam, 0., 1.));
  // sương khí quyển
  float vis = mix(16000., 3500., uHaze);
  col = mix(col, hazeAt(d) * 0.92, 1. - exp(-tM / vis));
  depthT = tM;
  return vec4(col, 1.);
}

// ---------- dưới nước ----------
const vec3 SIG = vec3(0.26, 0.07, 0.05);           // hệ số tắt dần (1/m) kênh R G B
vec3 underBase(vec3 d){
  vec3 deep = uSeaDeep * 0.3, up = uSeaShallow * 1.35 + uHor * 0.12;
  return mix(deep, up, smoothstep(-0.75, 0.9, d.y)) * (0.45 + 0.6 * max(uSun.y, 0.));
}
vec4 shadeUnder(vec3 o, vec3 d, out float depthT){
  float depth = max(-o.y, 0.3);
  vec3 base = underBase(d) * exp(-SIG * depth * 0.18);
  vec3 col = base; depthT = -1.;
  if (d.y > 0.) {
    float t = depth / d.y; vec3 p = o + d * t;
    vec3 sl = seaSlope(p.xz, t * uPix * (1. + 6. * uBlur) / max(d.y, 0.05));
    float win = smoothstep(0.62, 0.70, d.y + 0.25 * length(sl.xy));            // cửa sổ Snell (cos 48,6° ≈ 0,66), mép gợn
    vec3 sky = (uHor * 0.75 + uSunCol * 0.04) * (0.9 + 0.6 * evNoise(p.xz * 2.2 + uTime * 0.4));
    float ca = max(dot(normalize(vec3(d.x * 0.75, 1., d.z * 0.75)), uSun), 0.);
    sky += uSunCol * (2.5 * pow(ca, 40.) + 0.25 * pow(ca, 4.));
    vec3 surf = mix(base * 0.8, sky, win);
    vec3 T = exp(-SIG * t);
    col = surf * T + base * (1. - T);
  } else if (uFloorM > 0.) {
    float t = (uFloorM - depth) / max(-d.y, 1e-3); vec3 p = o + d * t;
    vec2 q = p.xz * 0.9;
    float cs = abs(evNoise(q + uTime * 0.25) - evNoise(q * 1.37 - uTime * 0.2 + 4.1));
    float caus = pow(1. - smoothstep(0., 0.12 + 0.2 * uBlur, cs), 3.);
    float fpx = t * uPix * (1. + 6. * uBlur) / max(-d.y, 0.05);
    caus = mix(caus, 0.25, smoothstep(0.08, 0.5, fpx));
    vec3 sand = vec3(0.62, 0.52, 0.36) * (0.85 + 0.3 * evFbm(p.xz * 0.6, 3));
    vec3 L = uSunCol * 0.11 * exp(-SIG * uFloorM) * (0.55 + 1.6 * caus) + uSeaShallow * 0.08;
    vec3 T = exp(-SIG * t);
    col = sand * L * T + base * (1. - T);
    depthT = t;
  }
  // tia nắng xuyên: 12 mẫu dọc tia qua trường trục sáng song song hướng nắng khúc xạ
  if (uRays > 0.001) {
    vec3 L = normalize(vec3(uSun.x * 0.75, 1., uSun.z * 0.75));
    vec3 ax1 = normalize(cross(L, vec3(0., 0., 1.))), ax2 = cross(L, ax1);
    float tMax = d.y > 0. ? min(depth / d.y, 30.) : (depthT > 0. ? min(depthT, 30.) : 30.);
    float acc = 0.;
    for (int i = 0; i < 12; i++) {
      float ti = tMax * (float(i) + 0.5) / 12.;
      vec3 s = o + d * ti;
      vec2 uv = vec2(dot(s, ax1), dot(s, ax2));
      float sh = evNoise(uv * 0.55 + vec2(uTime * 0.07, 0.)) * 0.65 + evNoise(uv * 1.6 - vec2(0., uTime * 0.11)) * 0.35;
      sh = smoothstep(0.52, 0.86, sh);
      acc += sh * exp(-0.09 * ti) * exp(min(s.y, 0.) * 0.12);
    }
    col += uSunCol * vec3(0.55, 0.9, 1.0) * acc / 12. * 0.45 * uRays * max(uSun.y, 0.);
    // vệt tia hội tụ về phía nắng (nhìn từ dưới lên): nhiễu theo HƯỚNG quanh trục nắng — lấy mẫu trên vòng tròn (không có đường nối góc
    // ±π → liên tục, tất định trước sai số ulp)
    vec3 pd3 = d - L * dot(d, L);
    vec2 pd = vec2(dot(pd3, ax1), dot(pd3, ax2));
    float lp = length(pd);
    vec2 dirc = pd / max(lp, 1e-4);
    float st = evNoise(dirc * 7. + vec2(uTime * 0.12, 0.)) * 0.6 + evNoise(dirc * 19. + vec2(0., -uTime * 0.18)) * 0.4;
    float streak = smoothstep(0.5, 0.82, st) * smoothstep(0.0, 0.15, lp) * pow(max(dot(d, L), 0.), 1.2);
    col += uSunCol * vec3(0.5, 0.88, 1.0) * streak * 0.32 * uRays * max(uSun.y, 0.) * exp(-0.06 * depth);
  }
  return vec4(col, 1.);
}

void main(){
  vec4 vd = uInvProj * vec4(vNdc, 1., 1.);
  vec3 dirV = normalize(vd.xyz / vd.w);
  vec3 d = normalize(mat3(uCamWorld) * dirV);
  vec3 camW = uCamWorld[3].xyz;
  vec3 o = uO;
  vec4 col; float tM = -1.;
  if (uKind < 0.5) {
    // HAI LƯỢT (để vật chìm một phần nhìn xuyên được qua nước):
    //  lượt 1 (vẽ đầu tiên): trời; vùng biển ghi màu trời + alpha = k (trọng số biển ở mép chân trời), depth xa nhất;
    //  lượt 2 (sau mọi vật đục): biển, depth thật của mặt nước, trộn  biển·αđích + đích·(1 − αđích), alpha ra = 1.
    //  Vật đục thường ghi alpha 1 → phần dưới mặt nước bị biển thay hẳn (như bản 0.1). Vật được vá water-contact ghi
    //  alpha = 1 − T (T: độ truyền qua lớp nước phía trên nó) → biển phủ đúng một phần.
    float h = max(o.y, 0.05);
    float dip = -sqrt(2. * h / 6.371e6);                                          // độ hạ chân trời (rad, xấp xỉ)
    float aa = uPix * (1.2 + 6. * uBlur);
    float k = d.y < dip + aa ? smoothstep(dip + aa, dip - aa, d.y) : 0.;          // mép chân trời mềm theo điểm ảnh
    if (uPass < 1.5) {
      vec3 sky = k < 0.999 ? skyCol(o, d, 5, uBlur, true) : vec3(0.);
      gl_FragColor = vec4(sky * uExposure, k > 0. ? k : 1.);
      gl_FragDepth = 1.;
      return;
    }
    if (k <= 0.) discard;
    float t = h / max(-d.y, 1e-6);
    t = min(t, 3570. * sqrt(h));                                                   // không xa quá chân trời
    float dT;
    col = shadeSea(vec3(o.x, h, o.z), d, t, dT);
    tM = dT;
  } else {
    float dT; col = shadeUnder(o, d, dT); tM = dT;
  }
  col.rgb *= uExposure;
  gl_FragColor = vec4(col.rgb, 1.);
  // độ sâu: điểm chạm thật (mặt biển / đáy), trời = xa nhất
  float z = 1.;
  if (tM > 0.) {
    float tu = tM / uMpu;
    if (tu < uFar * 0.98) { vec4 c = uProj * uViewM * vec4(camW + d * tu, 1.); z = clamp(c.z / c.w * 0.5 + 0.5, 0., 0.9999995); }
    else z = 0.9999995;
  }
  gl_FragDepth = z;
}`;

const VERT = /* glsl */`varying vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.5, 1.); }`;

// hạt lơ lửng dưới nước
const P_VERT = /* glsl */`
attribute float aId;
uniform float uTime, uBox, uPxScale, uSize;
uniform vec3 uCenter;
varying float vA;
${GLSL_NOISE}
void main(){
  ivec2 c = ivec2(int(aId), 5);
  vec3 r = vec3(evHash(c), evHash(c + ivec2(0, 1)), evHash(c + ivec2(0, 2)));
  vec3 p = (r - 0.5) * uBox;
  p += vec3(sin(uTime * (0.3 + 0.4 * r.y) + r.z * 6.28), 0., cos(uTime * (0.25 + 0.3 * r.x) + r.y * 6.28)) * uBox * 0.015;
  p.y = mod(p.y + uTime * uBox * (0.004 + 0.01 * r.x) + 0.5 * uBox, uBox) - 0.5 * uBox;
  float edge = 1. - smoothstep(0.38, 0.5, max(abs(p.x), max(abs(p.y), abs(p.z))) / uBox);
  vec4 mv = modelViewMatrix * vec4(uCenter + p, 1.);
  float sz = uSize * (0.35 + 0.9 * r.z * r.z);
  gl_PointSize = clamp(sz * uPxScale / max(-mv.z, 1e-3), 1.5, 48.);
  vA = edge * (0.35 + 0.65 * r.y);
  gl_Position = projectionMatrix * mv;
}`;
const P_FRAG = /* glsl */`
uniform vec3 uCol; varying float vA;
void main(){ vec2 q = gl_PointCoord * 2. - 1.; float a = (1. - smoothstep(0.25, 1., dot(q, q))) * vA; gl_FragColor = vec4(uCol, a); }`;

// ---------------------------------------------------------------------------------------------
// Bầu trời IBL (PMREM) dựng trên CPU — cùng hàm màu như shader (gradient, sương, nắng, mây đốm mềm), quy ước equirect của three:
// u = atan(z, x)/2π + 0.5, v = asin(y)/π + 0.5 (hàng 0 = dưới cùng).
// ---------------------------------------------------------------------------------------------
function iblTexture(ctx, E, pal, sun) {
  const Wd = 256, Hd = 128, data = new Uint16Array(Wd * Hd * 4);
  const R = ctx.rng(E.seed * 131 + 7);
  const blobs = []; for (let i = 0; i < 18; i++) blobs.push([R.range(-Math.PI, Math.PI), R.range(0.05, 0.45), R.range(0.08, 0.22), R.range(0.5, 1)]);
  const c = new THREE.Color(), d = new THREE.Vector3();
  const under = E.kind === 'under';
  for (let y = 0; y < Hd; y++) {
    const el = ((y + 0.5) / Hd - 0.5) * Math.PI;
    for (let x = 0; x < Wd; x++) {
      const ph = ((x + 0.5) / Wd - 0.5) * 2 * Math.PI;
      d.set(Math.cos(el) * Math.cos(ph), Math.sin(el), Math.cos(el) * Math.sin(ph));
      const yy = Math.max(d.y, 0);
      if (under) {
        c.copy(pal.seaDeep).multiplyScalar(0.22).lerp(pal.seaShallow.clone().multiplyScalar(0.9), clamp((d.y + 0.7) / 1.65, 0, 1));
        if (d.y > 0.66) c.lerp(pal.horizon.clone().multiplyScalar(1.1), 0.6);
      } else if (d.y >= 0) {
        c.copy(pal.horizon).lerp(pal.zenith, Math.pow(yy, 0.5));
        c.lerp(pal.horizon.clone().lerp(new THREE.Color(1, 1, 1), 0.25), Math.exp(-yy * 12));
        let cl = 0;
        for (const [baz, bel, bw, ba] of blobs) { let da = ph - baz; da = Math.atan2(Math.sin(da), Math.cos(da)); cl = Math.max(cl, ba * Math.exp(-((da * Math.cos(el)) ** 2) / (bw * bw * 4) - ((el - bel) ** 2) / (bw * bw * 0.35))); }
        c.lerp(pal.horizon.clone().multiplyScalar(1.15), E.clouds * cl * Math.min(1, yy / 0.08));
      } else {
        c.copy(pal.seaDeep).multiplyScalar(0.6).lerp(pal.horizon.clone().multiplyScalar(0.7), Math.exp(d.y * 10));
      }
      const sd = d.dot(sun);
      const s = under ? 0.6 * Math.exp(-(1 - sd) / 0.08) : Math.exp(-(1 - sd) / 0.0012) * 9 + 0.12 * Math.exp(-(1 - sd) / 0.05);
      const i = (y * Wd + x) * 4;
      data[i] = THREE.DataUtils.toHalfFloat(c.r + pal.sun.r * s); data[i + 1] = THREE.DataUtils.toHalfFloat(c.g + pal.sun.g * s);
      data[i + 2] = THREE.DataUtils.toHalfFloat(c.b + pal.sun.b * s); data[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  const tex = new THREE.DataTexture(data, Wd, Hd, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(ctx.renderer);
  const rt = pm.fromEquirectangular(tex);
  pm.dispose(); tex.dispose();
  return rt.texture;
}

// ---------------------------------------------------------------------------------------------
// Vật chạm mặt nước (sea_day*): vá vật liệu đục của cảnh (MeshStandard / Physical / Lambert / Phong / Toon, kể cả bản đã vá
// onBeforeCompile như skin() của soft.js) — TỰ ĐỘNG cho mọi lưới có trong cảnh lúc dựng; tắt từng lưới bằng
// mesh.userData.waterContact = false, tắt cả shot bằng env.contact = false. Phần trên mặt nước KHÔNG đổi (chỉ thêm vài phép so sánh).
//   - dưới mực nước cục bộ (mặt phẳng + gợn nhỏ theo t): nhuộm theo quãng đường trong nước (hấp thụ đỏ trước + đục), Fresnel mặt nước;
//     ghi alpha = 1 − T để lượt biển (lượt 2) phủ màu biển đúng phần nước che → mép vật chìm tan vào biển, không có đường cắt;
//   - viền bọt trắng mảnh đúng giao tuyến (theo hình thật của vật), đứt đoạn theo nhiễu trôi.
// ---------------------------------------------------------------------------------------------
const WATER_FRAG = /* glsl */`
  {
    vec3 pwW = cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition);
    float hW = (pwW.y - uWSeaY) * uWMpu;
    vec2 xzW = pwW.xz * uWMpu;
    vec2 wdW = uWWind;
    float lvW = uWLevel * (0.6 * sin(dot(xzW, wdW) * 9. - uWTime * 2.6) + 0.4 * sin(dot(xzW, vec2(-wdW.y, wdW.x)) * 13. + uWTime * 3.3 + 1.7));
    float ddW = lvW - hW;
    float aaW = max(fwidth(hW), 2e-4);
    float subW = smoothstep(-aaW, aaW, ddW);
    if (ddW > -uWFoamW - 3. * aaW) {
      vec3 vW = normalize(cameraPosition - pwW);
      float vyW = max(vW.y, 0.06);
      float dpW = max(ddW, 0.);
      float LvW = dpW / vyW, LsW = dpW / max(uWSun.y, 0.12);
      vec3 tintW = exp(-uWAbs * (LvW + LsW));
      float TsW = exp(-LvW * uWTurb);
      float FW = 0.02 + 0.98 * pow(1. - vyW, 5.);
      vec3 dryW = gl_FragColor.rgb;
      vec3 wetW = dryW * tintW * (1. - FW) + FW * uWRefl;
      float nzW = evNoise(xzW * 60. + vec2(uWTime * 0.7, -uWTime * 0.5)) * 0.6 + evNoise(xzW * 150. - uWTime) * 0.4;
      float foamW = (1. - smoothstep(0., uWFoamW, abs(ddW))) * smoothstep(0.28, 0.6, nzW) * uWFoamK;
      if (hW < 0.) {
        vec3 cW = mix(mix(dryW, wetW, subW), uWFoamCol, foamW);
        gl_FragColor = vec4(cW, (1. - TsW) * subW * (1. - foamW));
      } else {
        vec3 cW = mix(dryW, mix(wetW, uWBody, 1. - TsW), subW);
        gl_FragColor = vec4(mix(cW, uWFoamCol, foamW), 1.);
      }
    }
  }`;
const WATER_SUPPORTED = (m) => m && !m.transparent && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);
function patchWater(m, WU) {
  if (m.userData.__waterPatched) return false;
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, WU);
    if (!sh.fragmentShader.includes('#include <opaque_fragment>')) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uWSeaY, uWMpu, uWTime, uWLevel, uWFoamW, uWTurb, uWFoamK; uniform vec2 uWWind; uniform vec3 uWSun, uWAbs, uWRefl, uWBody, uWFoamCol;
${GLSL_NOISE}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + WATER_FRAG);
  };
  m.customProgramCacheKey = function () { return prevKey.call(this) + '|kitwater1'; };
  m.userData.__waterPatched = true;
  m.needsUpdate = true;
  return true;
}

// ---------------------------------------------------------------------------------------------
// createEnv(ctx, spec) — gọi trong hooks.setEnvironment (core/look.js) TRƯỚC scene.setup. Trả null nếu studio_blue.
// ---------------------------------------------------------------------------------------------
export async function createEnv(ctx, spec) {
  const E = resolveEnvSpec(spec);
  if (!E) return null;
  const look = ctx.look || {};
  // thay phông studio + HDRI studio bằng môi trường này
  look.backdrop = false;
  look.env = false;
  const isUnder = E.kind === 'under';
  let el = E.sunEl != null ? clamp(+E.sunEl, 1, 89) : sunElevationAt(E.time);
  let pal = palette(el);
  const sunGain = (isUnder ? 0.75 : 1) * (E.sun ?? 1);
  const MAXC = 6;
  const U = {
    uInvProj: { value: ctx.camera.projectionMatrixInverse }, uCamWorld: { value: ctx.camera.matrixWorld },
    uViewM: { value: ctx.camera.matrixWorldInverse }, uProj: { value: ctx.camera.projectionMatrix },
    uO: { value: new THREE.Vector3() }, uMpu: { value: 1 }, uSeaY: { value: 0 }, uFar: { value: ctx.camera.far },
    uTime: { value: 0 }, uPix: { value: 0.001 }, uBlur: { value: E.blur }, uWaves: { value: E.waves }, uClouds: { value: E.clouds },
    uHaze: { value: E.haze }, uExposure: { value: E.exposure ?? 1 }, uKind: { value: isUnder ? 1 : 0 },
    uFloorM: { value: isUnder ? +E.floor || 0 : 0 }, uRays: { value: isUnder ? +E.rays || 0 : 0 },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: pal.sun.clone().multiplyScalar(sunGain) },
    uZen: { value: pal.zenith.clone() }, uHor: { value: pal.horizon.clone() },
    uHazeC: { value: pal.horizon.clone().lerp(new THREE.Color(1, 1, 1), 0.18) },
    uSeaDeep: { value: pal.seaDeep.clone() }, uSeaShallow: { value: pal.seaShallow.clone() },
    uSeed: { value: new THREE.Vector2(((E.seed * 0.6180339) % 1) * 37, ((E.seed * 0.4142135) % 1) * 53) },
    uWind: { value: new THREE.Vector2(Math.cos((E.wind ?? 35) * D2R), Math.sin((E.wind ?? 35) * D2R)) },
    uHdr: { value: null }, uUseHdr: { value: 0 }, uHdrRot: { value: 0 }, uHdrGain: { value: 1 }, uHzEl: { value: HZ_EL }, uHdrReflMax: { value: 1e4 },
    uPass: { value: isUnder ? 0 : 1 },
    uCtN: { value: 0 }, uRipple: { value: E.ripples ?? 1 }, uFoamC: { value: E.foam ?? 1 },
    uCt: { value: Array.from({ length: MAXC }, () => new THREE.Vector4()) }, uCtA: { value: Array.from({ length: MAXC }, () => new THREE.Vector4()) },
    uCtB: { value: Array.from({ length: MAXC }, () => new THREE.Vector4()) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: true });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false; quad.renderOrder = -20; quad.name = 'env.sky_sea'; quad.userData.lookIgnore = true;
  quad.castShadow = false; quad.receiveShadow = false;
  ctx.scene.add(quad);
  // lượt 2: biển, sau mọi vật đục (renderOrder cao, vẫn thuộc danh sách đục → trước vật trong suốt)
  let quad2 = null;
  if (!isUnder) {
    const m2 = new THREE.ShaderMaterial({
      uniforms: { ...U, uPass: { value: 2 } }, vertexShader: VERT, fragmentShader: FRAG, depthTest: true, depthWrite: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstAlphaFactor, blendDst: THREE.OneMinusDstAlphaFactor,
      blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
    });
    quad2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m2);
    quad2.frustumCulled = false; quad2.renderOrder = 900; quad2.name = 'env.sea'; quad2.userData.lookIgnore = true;
    quad2.castShadow = false; quad2.receiveShadow = false;
    ctx.scene.add(quad2);
  }
  // hạt lơ lửng (dưới nước)
  let pts = null;
  if (isUnder && (E.particles ?? 0) > 0) {
    const N = Math.round(120 + 520 * E.particles), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aId', new THREE.BufferAttribute(Float32Array.from({ length: N }, (_, i) => i + E.seed * 1000), 1));
    const pm = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uBox: { value: 1 }, uPxScale: { value: 1 }, uSize: { value: 1 }, uCenter: { value: new THREE.Vector3() },
        uCol: { value: pal.horizon.clone().lerp(pal.seaShallow, 0.4).multiplyScalar(0.9) } },
      vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false, depthTest: true,
      // cộng màu × alpha, GIỮ alpha của sceneRT (post dùng alpha để nhận phông)
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    pts = new THREE.Points(g, pm); pts.frustumCulled = false; pts.name = 'env.particles'; pts.userData.lookIgnore = true; pts.renderOrder = 5;
    ctx.scene.add(pts);
  }
  // uniform của phần vá vật liệu (dùng chung đối tượng uniform với quad → cập nhật một chỗ)
  const WU = {
    uWSeaY: U.uSeaY, uWMpu: U.uMpu, uWTime: U.uTime, uWWind: U.uWind, uWSun: U.uSun, uWFoamK: U.uFoamC,
    uWLevel: { value: 0.003 + 0.01 * E.waves }, uWFoamW: { value: 0.0035 + 0.004 * E.waves },
    uWTurb: { value: 1 / Math.max(0.02, E.clarity ?? 0.3) }, uWAbs: { value: new THREE.Vector3(1.6, 0.42, 0.3) },
    uWRefl: { value: new THREE.Color() }, uWBody: { value: new THREE.Color() }, uWFoamCol: { value: new THREE.Color() },
  };
  const env = { params: E, quad, quad2, points: pts, uniforms: U, waterUniforms: WU, palette: pal, sunEl: el, sunWorld: new THREE.Vector3(0, 1, 0), mpu: 1, seaY: 0,
    contacts: [], contactMeshes: [], patched: 0 };

  // màu nắng / trời / biển → uniform (gọi lại khi HDRI đổi bảng màu)
  const applyPalette = () => {
    U.uSunCol.value.copy(pal.sun).multiplyScalar(sunGain);
    U.uZen.value.copy(pal.zenith); U.uHor.value.copy(pal.horizon);
    U.uHazeC.value.copy(pal.horizon).lerp(new THREE.Color(1, 1, 1), 0.18);
    U.uSeaDeep.value.copy(pal.seaDeep); U.uSeaShallow.value.copy(pal.seaShallow);
    const sunUp = Math.max(0, Math.sin(el * D2R));
    WU.uWBody.value.copy(pal.seaDeep).multiplyScalar(0.55 + 0.9 * sunUp).add(pal.seaShallow.clone().multiplyScalar(0.18 * (0.3 + 0.7 * sunUp)));
    WU.uWRefl.value.copy(env.hdriHorizon || U.uHazeC.value).multiplyScalar(0.9);
    WU.uWFoamCol.value.copy(pal.horizon).multiplyScalar(0.62).add(pal.sun.clone().multiplyScalar(0.16 * sunGain)).multiplyScalar(1.15);
    env.palette = pal; env.sunEl = el;
  };
  applyPalette();

  // sau scene.setup: tư thế camera giữa shot → mét / mực nước / hướng nắng → đèn + IBL
  env.afterSetup = async (c) => {
    const lk = c.look;
    const mpu = +E.metersPerUnit > 0 ? +E.metersPerUnit : (lk?.unitScale > 0 ? lk.unitScale : 1);
    const midT = c.entry.offset + c.entry.dur / 2;
    const pose = c.evalPose(midT);
    const camPos = new THREE.Vector3().fromArray(pose.camera.position), q = new THREE.Quaternion().fromArray(pose.camera.quaternion);
    let seaY;
    if (E.seaY != null) seaY = +E.seaY;
    else if (isUnder) seaY = camPos.y + (+E.depth || 4.5) / mpu;
    else seaY = camPos.y - (+E.height || 1.6) / mpu;
    env.mpu = mpu; env.seaY = seaY; U.uMpu.value = mpu; U.uSeaY.value = seaY;
    // bầu trời HDRI tùy chọn (sea_*): E.hdri = tên thư mục trong kit/assets/env hoặc đường dẫn .hdr; chọn 2k / 4k theo --scale.
    // Thiếu file / lỗi nạp → cảnh báo và dùng trời thủ tục (không bao giờ dừng build vì thiếu asset).
    let hdr = null, hdrSun = null;
    if (E.hdri && !isUnder) {
      const scale = c.format?.SCALE ?? 1, tried = [];
      for (const f of hdriCandidates(E.hdri, scale)) {
        try { hdr = await c.assets.hdri(f, { gain: 1, max: E.hdriMax ?? 40 }); env.hdri = f; break; }
        catch (err) { tried.push(`${f}: ${err?.message || err}`); }
      }
      if (!hdr) { console.warn(`[env] không nạp được HDRI "${E.hdri}" → dùng trời thủ tục.\n  ${tried.join('\n  ')}`); env.hdriFallback = true; }
      else {
        const info = measureHdri(hdr);
        const key = String(E.hdri).split(/[\\/]/).pop().replace(/_(2k|4k)\.hdr$/i, '').replace(/\.hdr$/i, '');
        const tab = HDRI_SUN[key];
        let src = 'đo điểm ảnh';
        if (info.sun && info.clear) hdrSun = info.sun.clone();
        else if (tab) { hdrSun = new THREE.Vector3(Math.cos(tab.el * D2R) * Math.cos(tab.az * D2R), Math.sin(tab.el * D2R), Math.cos(tab.el * D2R) * Math.sin(tab.az * D2R)); src = 'bảng HDRI_SUN'; }
        else { hdrSun = info.sun ? info.sun.clone() : new THREE.Vector3(0, 1, 0); src = 'đo điểm ảnh (không rõ)'; }
        if (tab && info.sun && Math.abs(info.el - tab.el) + Math.abs(Math.atan2(Math.sin((info.az - tab.az) * D2R), Math.cos((info.az - tab.az) * D2R)) / D2R) > 1.5) console.warn(`[env] HDRI ${key}: nắng đo (${info.az.toFixed(1)}°, ${info.el.toFixed(1)}°) lệch bảng (${tab.az}°, ${tab.el}°)`);
        el = clamp(Math.asin(clamp(hdrSun.y, -1, 1)) / D2R, 0.5, 89);
        pal = palette(el);
        // độ sáng: chuẩn hoá theo dải chân trời của ảnh (ảnh khác nhau chênh 10× về đơn vị) → ngang trời thủ tục; hdriGain nhân thêm
        const gain = (+E.hdriGain || 1) * (0.8 * lumOf(pal.horizon)) / Math.max(1e-4, lumOf(info.horizon));
        env.hdriGain = gain;
        env.hdriHorizon = info.horizon.clone().multiplyScalar(gain);
        pal.horizon = info.horizon.clone().multiplyScalar(gain);
        pal.zenith = info.zenith.clone().multiplyScalar(gain);
        if (lumOf(info.halo) > 0) { const h = info.halo.clone().multiplyScalar(lumOf(pal.sun) / lumOf(info.halo)); pal.sun.lerp(h, 0.45); }
        U.uHdr.value = hdr; U.uUseHdr.value = 1; U.uClouds.value = 0; U.uHdrGain.value = gain;
        U.uHdrReflMax.value = Math.max(1.5, 6 * lumOf(pal.horizon));
        env.hdriInfo = { file: env.hdri, sunSource: src, sunAz: info.az, sunEl: info.el, peak: info.peak, gain };
        console.log(`[env] HDRI ${env.hdri} · nắng (${src}) az ${(Math.atan2(hdrSun.z, hdrSun.x) / D2R).toFixed(2)}° el ${el.toFixed(2)}° · gain ${gain.toFixed(3)}`);
        applyPalette();
      }
    }
    // hướng nắng: phương vị so với hướng nhìn ngang của camera giữa shot
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) { fwd.set(0, 1, 0).applyQuaternion(q); fwd.y = 0; }   // máy nhìn thẳng xuống: lấy hướng "lên" của khung
    if (fwd.lengthSq() < 1e-8) fwd.set(0, 0, -1);
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const e = el * D2R;
    let sun;
    if (hdr && E.hdriRot != null) {           // xoay ảnh do người dùng khai → nắng theo ảnh (bỏ qua sunAz)
      const th = +E.hdriRot * D2R, ph = Math.atan2(hdrSun.z, hdrSun.x) + th;
      sun = new THREE.Vector3(Math.cos(e) * Math.cos(ph), Math.sin(e), Math.cos(e) * Math.sin(ph));
      U.uHdrRot.value = th;
    } else {
      const az = (E.sunAz ?? 0) * D2R;
      sun = fwd.clone().multiplyScalar(Math.cos(az)).addScaledVector(right, Math.sin(az)).multiplyScalar(Math.cos(e)).add(new THREE.Vector3(0, Math.sin(e), 0)).normalize();
      // xoay HDRI quanh trục đứng: tra ảnh theo Ry(θ)·d, Ry(θ) đổi phương vị φ → φ − θ ⇒ θ = φ(nắng thế giới) − φ(nắng trong ảnh)
      if (hdr) U.uHdrRot.value = Math.atan2(sun.z, sun.x) - Math.atan2(hdrSun.z, hdrSun.x);
    }
    env.sunWorld.copy(sun); U.uSun.value.copy(sun);
    // IBL
    let tex = null;
    if (hdr) {
      const pm = new THREE.PMREMGenerator(c.renderer); tex = pm.fromEquirectangular(hdr).texture; pm.dispose();
      c.scene.environmentRotation.set(0, -U.uHdrRot.value, 0);   // three: envMapRotation = Rᵀ(euler) → cùng phép xoay Ry(θ) với shader trời
    }
    if (!tex) tex = iblTexture(c, E, pal, sun);
    c.scene.environment = tex;
    c.scene.environmentIntensity = (c.tokens.LIGHT.envIntensity ?? 1) * (isUnder ? 0.7 : 0.9) * (hdr ? env.hdriGain : 1);
    if (!hdr) c.scene.environmentRotation.set(0, 0, 0);
    if (lk) {
      lk.envTexture = tex;
      // đèn (lights.setup chạy SAU hàm này và đọc ctx.look): key = nắng, theo hệ camera tại tư thế khóa (giữa shot)
      const L = c.tokens.LIGHT, qi = q.clone().invert();
      const keyDir = isUnder ? new THREE.Vector3(sun.x * 0.75, 1, sun.z * 0.75).normalize() : sun;
      lk.key.dirCam = keyDir.clone().applyQuaternion(qi).toArray();
      lk.key.color = '#' + pal.sun.clone().convertLinearToSRGB().getHexString();
      lk.key.intensity = L.key.intensity * (isUnder ? 0.75 : 0.6 + 0.55 * Math.sin(Math.max(e, 0.06))) * (E.sun ?? 1);
      if (isUnder) lk.key.color = '#' + pal.sun.clone().lerp(new THREE.Color(0.35, 0.9, 1), 0.65).convertLinearToSRGB().getHexString();
      const hsky = isUnder ? pal.seaShallow.clone().multiplyScalar(1.6) : pal.horizon.clone().lerp(pal.zenith, 0.5);
      if (hdr) hsky.multiplyScalar(lumOf(palette(el).horizon.clone().lerp(palette(el).zenith, 0.5)) / Math.max(1e-4, lumOf(hsky)));   // màu theo ảnh, độ sáng như thủ tục
      lk.hemi.sky = '#' + hsky.convertLinearToSRGB().getHexString();
      lk.hemi.ground = '#' + (isUnder ? pal.seaDeep.clone().multiplyScalar(0.5) : pal.seaDeep.clone().lerp(pal.horizon, 0.25)).convertLinearToSRGB().getHexString();
      lk.hemi.intensity = L.hemi.intensity * (isUnder ? 0.9 : 1.05);
      if (lk.rim) { lk.rim.color = isUnder ? '#7FE0FF' : '#' + pal.sun.clone().lerp(new THREE.Color(1, 1, 1), 0.4).convertLinearToSRGB().getHexString(); lk.rim.intensity = L.rim.intensity * (isUnder ? 1.1 : 0.8); }
      // fill phía camera (mặt chủ thể không đen khi ngược nắng)
      if ((E.fill ?? 0) > 0) lk.kicker = { color: isUnder ? '#A8EEFF' : '#EAF4FF', intensity: L.key.intensity * (isUnder ? 0.6 : 0.42) * E.fill, dirCam: [0.28, 0.32, 0.9] };
    }
    // vật chạm nước: vá vật liệu + danh sách đỉnh mẫu để đo vùng giao mỗi khung
    if (!isUnder && E.contact !== false) {
      c.scene.traverse((o) => {
        if (!o.isMesh || o.userData.lookIgnore || o.userData.waterContact === false || o === quad || o === quad2) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        let any = false;
        for (const m of ms) if (WATER_SUPPORTED(m)) { if (patchWater(m, WU)) env.patched++; any = true; }
        if (!any || o.userData.qaIgnore && !o.userData.waterContact) return;   // móng / vật phụ: chỉ vá màu, không đo vùng giao
        const n = o.geometry?.attributes?.position?.count || 0; if (!n) return;
        const st = Math.max(1, Math.ceil(n / 1500)), idx = [];
        for (let i = 0; i < n; i += st) idx.push(i);
        env.contactMeshes.push({ mesh: o, idx, buf: new Float32Array(idx.length * 3) });
      });
    }
  };

  // vùng giao vật ↔ mặt nước của khung hiện tại (thuần theo tư thế): elip theo các đỉnh mẫu trong dải sát mực nước
  const _v = new THREE.Vector3();
  function scanContacts(c) {
    const out = [];
    if (!env.contactMeshes.length) return out;
    c.scene.updateMatrixWorld();
    const sy = env.seaY, mpu = env.mpu;
    for (const rec of env.contactMeshes) {
      const m = rec.mesh;
      let vis = true; for (let o = m; o; o = o.parent) if (!o.visible) { vis = false; break; }
      if (!vis) continue;
      const B = rec.buf; let ymin = Infinity, ymax = -Infinity, k = 0, top = -1;
      for (const i of rec.idx) {
        m.getVertexPosition(i, _v); _v.applyMatrix4(m.matrixWorld);
        B[k] = _v.x; B[k + 1] = _v.y; B[k + 2] = _v.z;
        if (_v.y < ymin) ymin = _v.y; if (_v.y > ymax) { ymax = _v.y; top = k; }
        k += 3;
      }
      if (!(ymin < sy && ymax > sy)) continue;
      let band = Math.max((ymax - ymin) * 0.04, 0.002 / mpu), pts = [];
      for (let it = 0; it < 6; it++) {
        pts = []; for (let j = 0; j < k; j += 3) if (Math.abs(B[j + 1] - sy) < band) pts.push(j);
        if (pts.length >= 10) break; band *= 1.7;
      }
      if (pts.length < 3) continue;
      let cx = 0, cz = 0; for (const j of pts) { cx += B[j]; cz += B[j + 2]; } cx /= pts.length; cz /= pts.length;
      let sxx = 0, szz = 0, sxz = 0; for (const j of pts) { const dx = B[j] - cx, dz = B[j + 2] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      sxx /= pts.length; szz /= pts.length; sxz /= pts.length;
      const tr = (sxx + szz) / 2, dt = Math.sqrt(Math.max(0, ((sxx - szz) / 2) ** 2 + sxz * sxz));
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
      const r1 = Math.max(0.004, Math.sqrt(2 * (tr + dt)) * mpu), r2 = Math.max(0.004, Math.sqrt(2 * Math.max(tr - dt, 0)) * mpu);
      // bóng: đỉnh cao nhất chiếu theo nắng xuống mặt nước (kẹp 3 m)
      const s = env.sunWorld, hTop = (ymax - sy) * mpu;
      let ex = B[top] * mpu, ez = B[top + 2] * mpu;
      if (s.y > 0.02) { const L = Math.min(3, hTop / s.y * Math.hypot(s.x, s.z)), hl = Math.hypot(s.x, s.z) || 1; ex -= s.x / hl * L; ez -= s.z / hl * L; }
      out.push({ cx: cx * mpu, cz: cz * mpu, r1, r2, ang, ex, ez, w: Math.sqrt(r1 * r2) * 1.1, name: m.name });
    }
    out.sort((a, b) => b.r1 * b.r2 - a.r1 * a.r2);
    return out.slice(0, MAXC);
  }

  // mỗi khung (sau camera + update cảnh + đèn): đồng bộ uniform với camera
  ctx.hooks.onAfterUpdate((c, tLocal) => {
    if (c !== ctx) return;
    const cam = c.camera, f = c.format;
    const p = cam.position;
    U.uO.value.set(p.x * env.mpu, (p.y - env.seaY) * env.mpu, p.z * env.mpu);
    U.uFar.value = cam.far; U.uTime.value = tLocal;
    U.uPix.value = 2 * Math.tan(cam.fov * D2R / 2) / (cam.zoom || 1) / f.RH;
    if (!isUnder) {
      const cs = scanContacts(c);
      env.contacts = cs; U.uCtN.value = cs.length;
      cs.forEach((ct, i) => {
        U.uCt.value[i].set(ct.cx, ct.cz, ct.r1, ct.r2);
        U.uCtA.value[i].set(Math.cos(ct.ang), Math.sin(ct.ang), ct.ex, ct.ez);
        U.uCtB.value[i].set(ct.w, 0.55, i * 1.7, 0);
      });
    }
    if (pts) {
      // hộp hạt quanh chủ thể (look.subject đo ở lights.setup), cỡ hạt ∝ hộp
      const pu = pts.material.uniforms, sj = c.look?.subject, box = sj ? sj.radius * 9 : 10;
      pu.uTime.value = tLocal; pu.uBox.value = box;
      pu.uSize.value = box * 0.0035; pu.uPxScale.value = f.RH / (2 * Math.tan(cam.fov * D2R / 2));
      if (sj) pu.uCenter.value.copy(sj.center);
    }
  });
  return env;
}

export default { ENV_VERSION, ENV_PRESETS, HDRI_SUN, createEnv, resolveEnvSpec, palette, sunElevationAt, envName, hdriCandidates, measureHdri };
