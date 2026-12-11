// ancient_armor / common.js — TÀI SẢN DÙNG CHUNG DUY NHẤT của video 04 "Ancient Armor" (Stoppt eine Ritterrüstung eine moderne Kugel?).
// Hợp đồng cho người dựng shot: kit/scenes/ancient_armor/CONTRACT.md. Kế hoạch: videos/04_ancient_armor/02_dao_dien_hinh/KE_HOACH_CHI_TIET.md.
// Tất định: ngẫu nhiên chỉ qua H(seed, i, j); mọi chuyển động là hàm của giây phim T = filmT(ctx, t) (hoặc τ = warp(...)(T)).
// LUẬT MỘT NGUỒN: shot KHÔNG tự dựng lại bất kỳ tài sản nào dưới đây; thiếu gì → ghi vào báo cáo, lead thêm vào đây.
// ĐÓNG BĂNG từ 08/12/2026 (lead tự duyệt ảnh tài sản A01–A10). Không sửa trong giai đoạn 2 — đổi một ký tự là MỌI shot chụp lại.
//
//   PAL, BEATS, SHOT_BOUNDS, filmT, LOOK(kind)   bảng màu, mốc giây (giọng thật), ranh 14 shot, giờ phim, look/post (KE_HOACH mục 3)
//   loadFacts / factValue / factRange / fmtDE    sổ số liệu projects/ancient_armor/facts.json; số kiểu Đức „1.400", „7,8"
//   nanGuard / guardScene / HIDDEN               chặn điểm ảnh NaN/Inf (bài học video 02)
//   warp, shakeAt, sparksAt, createMuzzleBlast   thời gian ảo τ(t), rung máy, tia lửa mặt trước, chớp nòng + khói (2.8, 6.5)
//   MACRO_CAM, STAND_CAM, holdShot, camProject   hằng số cú máy dùng chung, chiếu điểm theo toán của M5 (không drift)
//   createBullet          2.1  đạn 9 mm (đầu tròn, 6 rãnh xoắn bằng pháp tuyến, đáy lõi chì) + setMushroom
//   createCuirass         2.2  giáp ngực tham số (blank15 / spaet16) + setDent + setSmear; createBust (manocanh + trụ + đế)
//   createFootprint       2.3  vệt lực trên mặt cong (đĩa mềm, xanh rộng → đỏ điểm)
//   createSection         2.4  mặt cắt tấm thép 2 mm + setTear (phồng → xé 6 cánh hoa) + createGauge + createShards (mảnh nêm dẹt)
//   createMail            2.5  áo xích 4-trong-1 (bust / swatch) + setWave + setHole + setSwing
//   createSword, createHammer, createLeadBall (setSplat), createOldBarrel, createMuzzle   2.6
//   createStatCard, createNote   2.7  thẻ số kiểu Đức (header/footer, dấu phẩy thập phân), nhãn 2 dòng (lớp 2D)
//   createSpeedLines, createAreaRing   vạch tốc độ (S09–S10), vòng vàng + đĩa tiết diện (S10)
//   createSectionStage, createStandStage, createFlightStage   ba sân khấu (MẶT CẮT 1 u = 1 mm, GIÁ 1 u = 1 cm, BAY 1 u = 1 mm)
import * as THREE from 'three';
import { hash01, clamp, makeCanvas } from '../../core/util.js';
import { steel, brass, lead, rivet, wood, leather, plastic, strap, bevelBox, bevelCylinder } from '../../materials/hard.js';
import { createTrail } from '../../fx/trails.js';
import { createSparks } from '../../fx/sparks.js';
import { createParticles, bloomTwin, tagFx, premulOver } from '../../fx/particles.js';
import { createImpact, shakeOffset, applyShake } from '../../fx/impact.js';

export const D2R = Math.PI / 180;
export const sm = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ss = (a, b, x) => sm((x - a) / (b - a));
export const H = (seed, i, j = 0) => hash01(seed, i, j);
export const lerp = (a, b, k) => a + (b - a) * k;
export const easeOut = (u, p = 2) => 1 - Math.pow(1 - clamp(u), p);
export const easeIn = (u, p = 2) => Math.pow(clamp(u), p);
export const inOutSine = (u) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(u));
const V3 = (p) => (p && p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2]));
const lin = (hex) => new THREE.Color(hex);   // THREE.Color(hex) = màu tuyến tính (ColorManagement bật)

/** nội suy mốc [{ t, v }] bằng smootherstep (không vọt lố) */
export function keyed(keys) {
  const K = [...keys].sort((a, b) => a.t - b.t);
  return (t) => {
    if (t <= K[0].t) return K[0].v;
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) return K[i - 1].v + (K[i].v - K[i - 1].v) * sm((t - K[i - 1].t) / (K[i].t - K[i - 1].t));
    return K[K.length - 1].v;
  };
}

// ---------------- bảng màu (DAO_DIEN_HINH 3.2) ----------------
export const PAL = Object.freeze({
  steel: '#C8D0D8', steelHi: '#F4F8FB', steelLo: '#4A5560',          // giáp bóng 2 mm (thế kỷ 15)
  steelDark: '#5E6873', steelDarkHi: '#AEB8C2',                       // giáp sẫm dày (cuối thế kỷ 16)
  cut: '#E4E9EE', hatch: '#AAB4BE', cutEdge: '#2A3440', plateBack: '#8A949E',
  mail: '#7F8994', mailHi: '#EEF3F7', linen: '#C8A772', linenSeam: '#A88A58',
  bust: '#DADFE4', pole: '#8E99A4', base: '#6F7A86',
  brass: '#C97B3F', brassHi: '#FFD2A1', leadCore: '#6E7479', leadBall: '#6E7479', leadSmear: '#B9BEC4',
  blade: '#D3DAE0', oak: '#8A6A4A', leather: '#5E4030', buckle: '#C8A04A',
  spark0: '#FFFFFF', spark1: '#FFE9A8', spark2: '#FFB347', smoke: '#D8DCE0',
  wide: '#9FE6FF', point: '#FF4D4D', gauge: '#FDE047',
  bgCenter: '#BFEBFF', bgBody: '#5BB6F2', bgCorner: '#1F7FCC',
  key: '#FDE047', warn: '#FB7185', info: '#9FE6FF', ink: '#0B1220', force: '#FF4D4D',
});

// ---------------- mốc giây PHIM (giọng thật: projects/ancient_armor/voice/voice.json, 37,981 s) ----------------
// In lại 08/12/2026 từ mốc TỪ của voice.json, ĐỐI CHIẾU mép tiếng (silencedetect −42 dB + đường bao RMS 10 ms): whisper trễ
// 0,1–0,2 s ở nhiều từ đứng sau phụ âm tắc → lấy mép tiếng thật ở: schwerthiebe, stumpfe, flaeche, punkt, jahrhundert, beschuss,
// ja, genau, denkfehler, kugel, parabellum (nội suy), fuenfhundert, acht (cuối, nội suy), kettenhemd (S13), keine, alles.
// Ranh shot (s02…s14) = trong khoảng lặng giữa hai câu (hoặc sau dấu hai chấm / phẩy: s02, s05, s08, s11).
// Ràng buộc KE_HOACH mục 1: stumpfe − s05 = 1,08 ≥ 0,9 · punkt − s06 = 1,20 ≥ 1,2 (s06 dời về đầu khoảng lặng 11,05)
//   · reisst − s12 = 1,22 ≥ 1,0 · T − alles = 1,42 ≥ 1,3 · s13 − reisst = 2,50 ≥ 1,9.
// T = 37,98 s (2279 khung) = độ dài giọng. Cảnh KHÔNG ghi cứng giây phim: luôn đọc BEATS.
export const BEATS = Object.freeze({
  stahl: 0.6,           // đầu „Stahl"
  s02: 1.23,            // ranh S01/S02 (lặng 1,14–1,31 sau „Stahl:")
  kugel: 2.87,          // đầu „Kugel"
  s03: 3.34,            // ranh S02/S03 (lặng 3,23–3,45)
  viele: 3.465,         // đầu câu 2
  ja: 4.21,             // đầu „Ja." (sau lặng 4,09–4,21)
  genau: 4.95,          // đầu „Genau da" (lặng 4,51–4,95 — dài hơn mẫu cũ 0,6 s)
  denkfehler: 5.75,     // đầu „Denkfehler"
  s04: 6.51,            // ranh S03/S04 (lặng 6,26–6,76)
  ein: 6.765,           // đầu „Ein Kettenhemd"
  kettenhemd1: 6.93,    // đầu „Kettenhemd" (câu 3)
  blockt: 7.5,          // đầu „blockt"
  schwerthiebe: 7.7,    // đầu „Schwerthiebe" (whisper 7,91 trễ)
  s05: 8.56,            // ranh S04/S05: lặng 8,44–8,70 sau dấu phẩy
  platten: 8.71,        // đầu „Plattenpanzer"
  stumpfe: 9.64,        // đầu „stumpfe Wucht" (âm „scht")
  flaeche: 10.63,       // đầu „Fläche"
  s06: 11.05,           // ranh S05/S06: ĐẦU khoảng lặng 11,05–11,23 (để punkt − s06 ≥ 1,2)
  doch: 11.235,         // đầu câu 4
  punkt: 12.25,         // đầu „Punkt" (nổ âm P 12,26)
  gibt: 12.78,          // đầu „gibt der Stahl nach" (sau lặng 12,66–12,78)
  s07: 13.76,           // ranh S06/S07 (lặng 13,67–13,84)
  im: 13.845,           // đầu câu 5
  jahrhundert: 14.35,   // đầu „Jahrhundert"
  beschuss: 16.18,      // đầu „Beschuss"
  s08: 16.78,           // ranh S07/S08: lặng 16,66–16,90 sau dấu hai chấm
  delle: 16.9,          // đầu „Delle"
  keinLoch: 17.42,      // đầu „kein Loch" (sau lặng 17,31–17,42)
  bestanden: 18.13,     // đầu „bestanden" (sau lặng 18,01–18,13)
  s09: 18.88,           // ranh S08/S09 (lặng 18,65–19,10)
  eine: 19.11,          // đầu câu 6
  parabellum: 20.33,    // đầu „Parabellum" (nội suy, nổ âm P 20,34)
  trifft: 20.79,        // đầu „trifft"
  bisZu: 21.22,         // đầu „bis zu"
  kmh: 22.17,           // CUỐI từ „vierzehnhundert"
  s10: 23.13,           // ranh S09/S10 (lặng 23,05–23,21)
  rund: 23.23,          // đầu câu 7
  fuenfhundert: 23.64,  // đầu „fünfhundert" (âm „f")
  vierundsechzig: 24.8, // đầu „vierundsechzig"
  s11: 26.42,           // ranh S10/S11: lặng 26,31–26,55 sau dấu phẩy, trước „knapp" (26,56)
  knapp: 26.56,         // đầu „knapp"
  acht: 27.03,          // CUỐI từ „acht" (đóng âm t 26,98–27,03)
  pro: 27.44,           // đầu „pro Quadratmillimeter"
  s12: 28.6,            // ranh S11/S12 (lặng 28,50–28,70)
  bei: 28.72,           // đầu câu 8
  reisst: 29.82,        // đầu „reißt"
  splitter: 30.74,      // đầu „Splitter" (sau lặng 30,65–30,74)
  s13: 32.32,           // ranh S12/S13 (lặng 32,23–32,42)
  kettenhemd: 32.59,    // đầu „Kettenhemd" (câu 9)
  keine: 33.445,        // đầu „Keine Chance" (sau lặng 33,16–33,45)
  s14: 34.15,           // ranh S13/S14 (lặng 34,06–34,23)
  alte: 34.265,         // đầu câu 10
  gegen: 35.3,          // đầu „gegen"
  ballistik: 35.85,     // đầu „Ballistik"
  alles: 36.56,         // đầu „alles entscheidet sich" (sau lặng 36,49–36,56)
  sichEnd: 37.49,       // hết tiếng
  T: 37.98,             // hết phim (= độ dài giọng)
});
/** ranh shot theo thứ tự S01…S14: SHOT_BOUNDS[i] … SHOT_BOUNDS[i+1] */
export const SHOT_BOUNDS = Object.freeze([0, BEATS.s02, BEATS.s03, BEATS.s04, BEATS.s05, BEATS.s06, BEATS.s07, BEATS.s08, BEATS.s09,
  BEATS.s10, BEATS.s11, BEATS.s12, BEATS.s13, BEATS.s14, BEATS.T]);
/** S12: mốc chạm / xé (KE_HOACH S12) */
export const S12 = Object.freeze({ tC: BEATS.reisst - 0.25, tR: BEATS.reisst });
/** vận tốc trôi của đạn ở khung 0 / khung cuối (mm/s, dùng chung S01 và S14b) */
export const V0 = 1.0;
/** tần số xoay đạn ở S01/S14b (vòng/s) để góc ở T trùng góc ở 0: round(0,25 T) / T */
export const LOOP_SPIN = Math.round(0.25 * BEATS.T) / BEATS.T;

/** giây phim của khung: params.t0 (build_project ghi vào mọi shot) rồi entry.start */
export function filmT(ctx, t) { return (ctx.params?.t0 ?? ctx.entry?.start ?? 0) + t; }

// ---------------- look / post (KE_HOACH mục 3) ----------------
// metal_show + env studio_blue. Đèn đặt ĐÚNG số kế hoạch: key #FFF2E2 3,0 (cao 40°, lệch trái 35° so với trục máy; S04/S13 cao 50°),
// hemi #E2F1FF/#A77C64 0,38, rim #74D0FF 2,4 (giáp sẫm 3,0) hướng (2,4; 1,4; −2,9); IBL studio_small_08 xoay theo máy;
// 2 dải softbox của kế hoạch + 2 tấm phụ của metal_show (sau-trên, đỉnh: viền mép trên — cường độ thấp).
const keyDir = (elev = 40, left = 35) => [-Math.sin(left * D2R) * Math.cos(elev * D2R), Math.sin(elev * D2R), Math.cos(left * D2R) * Math.cos(elev * D2R)];
const RIM_DIR = (() => { const v = new THREE.Vector3(2.4, 1.4, -2.9).normalize(); return [v.x, v.y, v.z]; })();
export const STRIPS = Object.freeze([
  { az: -35, el: 25, w: 18, h: 70, intensity: 6, soft: 0.5 },
  { az: 60, el: 10, w: 10, h: 60, intensity: 3.5, soft: 0.5, color: '#CFE9FF' },
  { az: 180, el: 32, w: 80, h: 18, intensity: 2.0 },
  { az: 0, el: 75, w: 40, h: 40, intensity: 0.6 },
]);
const LOOK_KINDS = {
  section: { unitScale: 0.004, ao: 0.4, bloom: { strength: 0.25, threshold: 0.9 }, floor: false, subject: { center: [2, 0, -6], radius: 24 } },
  stand:   { unitScale: 0.01, ao: 0.5, bloom: { strength: 0.3, threshold: 0.85 }, floorY: -127, subject: { center: [-4, -2, 0], radius: 30 } },
  dark:    { unitScale: 0.01, ao: 0.5, bloom: { strength: 0.3, threshold: 0.85 }, floorY: -127, rim: 3.0, subject: { center: [-4, -2, 0], radius: 30 } },
  mail:    { unitScale: 0.01, ao: 0.7, bloom: { strength: 0.3, threshold: 0.85 }, floorY: -127, keyElev: 50, subject: { center: [-6, -2, 0], radius: 30 } },
  flight:  { unitScale: 0.004, ao: 0.4, bloom: { strength: 0.3, threshold: 0.85 }, floor: false, subject: { center: [0, 0, 0], radius: 16 } },
};
/** LOOK(kind, { look:{…}, post:{…} }) → { look, post } cho `export const config = { ...LOOK('stand'), camera, physics }`.
 *  kind: 'section' (S01, S12, S14b) · 'stand' (S02, S03, S05, S06, S11, S14a) · 'dark' (S07, S08) · 'mail' (S04, S13) · 'flight' (S09, S10) */
export function LOOK(kind, o = {}) {
  const k = LOOK_KINDS[kind] || LOOK_KINDS.stand;
  const look = {
    preset: 'metal_show', unitScale: k.unitScale, exposure: 1.10,
    key: { color: '#FFF2E2', intensity: 3.0, dirCam: keyDir(k.keyElev ?? 40, 35) },
    hemi: { sky: '#E2F1FF', ground: '#A77C64', intensity: 0.38 },
    rim: { color: '#74D0FF', intensity: k.rim ?? 2.4, dirCam: RIM_DIR },
    env: { file: 'hdri/studio_small_08_2k.hdr', rotation: 'camera', strips: STRIPS.map((s) => ({ ...s })) },
  };
  if (k.subject) look.subject = k.subject;
  if (k.floor === false) look.backdrop = { floor: false };
  else look.backdrop = { floor: true, floorY: k.floorY ?? 0 };
  const post = { ao: { intensity: k.ao }, bloom: { ...k.bloom }, grain: 0.008, sss: false };
  return { look: { ...look, ...(o.look || {}) }, post: { ...post, ...(o.post || {}) } };
}
/** mét / đơn vị của từng sân khấu (config.physics.metersPerUnit) */
export const UNIT = Object.freeze({ section: 0.001, stand: 0.01, flight: 0.001 });
/** physicsConfig('stand', objects, relations) → { metersPerUnit, gravity, objects, relations } (core README 0.1.2) */
export function physicsConfig(stage, objects = [], relations = []) { return { metersPerUnit: UNIT[stage] ?? 0.01, gravity: 9.80665, objects, relations }; }

// ---------------- sổ số liệu ----------------
const FACTS_URL = new URL('../../../projects/ancient_armor/facts.json', import.meta.url).href;
// Số của thẻ: Archivo 800 wdth 100 tnum (bài học video 03: „1" của Space Grotesk bị Chrome tô thủng khe chéo).
const NUM_FONT = 'AaArchivoNum';
let _numFont = null;
export function loadCounterFont() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve();
  if (!_numFont) _numFont = (async () => { const f = new FontFace(NUM_FONT, `url("${new URL('../../text/fonts/Archivo/Archivo[wdth,wght].ttf', import.meta.url).href}")`, { weight: '800', stretch: '100%', featureSettings: '"tnum" 1' });
    await f.load(); document.fonts.add(f); })();
  return _numFont;
}
/** await loadFacts(ctx) → { F01: {…}, … } (projects/ancient_armor/facts.json; giữ ở ctx.state.facts; tự nạp font số) */
export async function loadFacts(ctx) {
  await loadCounterFont();
  if (ctx.state.facts) return ctx.state.facts;
  const j = await ctx.assets.json(FACTS_URL);
  const map = {}; for (const f of j.facts || j) map[f.id] = f;
  ctx.state.facts = map;
  return map;
}
export function factValue(facts, id) {
  const f = facts[id]; if (!f || f.value == null) throw new Error(`[ancient_armor] facts.json thiếu ${id}.value`);
  if (f.status === 'unverified') throw new Error(`[ancient_armor] ${id} là unverified — không được lên hình`);
  return Number(f.value);
}
/** khoảng „450-580" ghi trong unit / claim / note của fact → [450, 580] */
export function factRange(facts, id) {
  const f = facts[id]; if (!f) throw new Error(`[ancient_armor] facts.json thiếu ${id}`);
  for (const s of [f.unit, f.claim, f.note]) {
    const m = String(s || '').match(/(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*[-–]\s*(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)/);
    if (m) { const p = (x) => Number(x.replace(/\./g, '').replace(',', '.')); return [p(m[1]), p(m[2])]; }
  }
  throw new Error(`[ancient_armor] ${id}: không thấy khoảng a–b`);
}
/** số kiểu Đức: nhóm nghìn bằng dấu chấm từ minGroup (mặc định 1.000 → „1.400"), dec chữ số thập phân với dấu phẩy („7,8") */
export function fmtDE(n, dec = 0, minGroup = 1000) {
  const neg = n < 0, s = Math.abs(n).toFixed(dec), [ip, fp] = s.split('.');
  const i = Number(ip) >= minGroup ? ip.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ip;
  return (neg ? '−' : '') + i + (fp ? ',' + fp : '');
}

// ---------------- chặn NaN ----------------
/** vá vật liệu: điểm ảnh NaN/Inf → màu trung tính (không lan qua DOF/bloom thành ô đen). Gọi nhiều lần vô hại. */
export function nanGuard(m) {
  if (!m || m.userData?.nanGuard || m.isShaderMaterial || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshBasicMaterial)) return m;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, `  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.55, 0.58, 0.62, 1.0);
}`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|nan';
  m.userData.nanGuard = true; m.needsUpdate = true;
  return m;
}
/** vá mọi vật liệu đang có trong cảnh — gọi CUỐI setup của mọi shot */
export function guardScene(ctx) { ctx.scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) for (const mt of [].concat(o.material)) nanGuard(mt); }); }
/** ẩn instance: KHÔNG dùng scale 0 (ma trận pháp tuyến suy biến → NaN) — dời xa + thu 1e-4 */
export const HIDDEN = new THREE.Matrix4().compose(new THREE.Vector3(0, -1e5, 0), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));
const _M4 = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _Q2 = new THREE.Quaternion(), _V = new THREE.Vector3(), _V2 = new THREE.Vector3(), _S = new THREE.Vector3();
const tag = (o, ...k) => { for (const x of k) o.userData[x] = true; return o; };
const shadow = (m, c = true, r = true) => { m.castShadow = c; m.receiveShadow = r; return m; };

// ---------------- thời gian ảo, rung, tia lửa (KE_HOACH 2.8) ----------------
/** τ(t) tuyến tính từng khúc: warp([[t0, τ0], [t1, τ1, 'sine'?], …]) → (t) => τ. Khúc có cờ 'sine' nội suy inOutSine (tua ngược mượt).
 *  Ngoài hai đầu: kéo dài theo hệ số góc của khúc đầu / cuối (không đứng hình đột ngột). */
export function warp(keys) {
  const K = keys.map((k) => ({ t: k[0], v: k[1], e: k[2] || null }));
  const slope = (a, b) => (b.v - a.v) / Math.max(1e-9, b.t - a.t);
  return (t) => {
    if (K.length === 1) return K[0].v + (t - K[0].t);
    if (t <= K[0].t) return K[0].v + (t - K[0].t) * slope(K[0], K[1]);
    for (let i = 1; i < K.length; i++) if (t <= K[i].t) { const a = K[i - 1], b = K[i], u = (t - a.t) / Math.max(1e-9, b.t - a.t); return a.v + (b.v - a.v) * (b.e === 'sine' ? inOutSine(u) : u); }
    const n = K.length; return K[n - 1].v + (t - K[n - 1].t) * slope(K[n - 2], K[n - 1]);
  };
}
/** rung máy theo kế hoạch: gọi trong update() SAU khi M5 đặt máy. events = [{ t0, amp ≤ 0,3 (°), decay?, seed? }] (τ hoặc T, tuỳ shot) */
export function shakeAt(camera, T, events = []) {
  for (const e of events) applyShake(camera, shakeOffset(T, { t0: e.t0, amp: Math.min(0.3, e.amp ?? 0.25), freq: 13, attack: 0.07,   // 0,07 (kế hoạch 0,05): máy đang đẩy + rung 0,25–0,3° vượt jerk 20 000 °/s³ (S05/S06)
    decay: e.decay ?? 0.22, seed: e.seed ?? 7 }));
}
/** tia lửa MẶT TRƯỚC (≤ 40, sống 0,12–0,35 s, trắng → vàng → cam, không nảy): sparksAt(ctx, { at, dir, t0, count, cone, speed, width, seed }) */
export function sparksAt(ctx, o = {}) {
  return createSparks(ctx, { count: Math.min(40, o.count ?? 24), life: [0.12, 0.35], cone: o.cone ?? 65, heat: [0.7, 1], floorY: undefined,
    colors: [PAL.spark0, PAL.spark1, PAL.spark2, '#B4561E'], ...o, count: Math.min(40, o.count ?? 24) });
}
/** chớp nòng + tia lửa + khói (6.5): createMuzzleBlast(ctx, { at, dir, t0, unit ('mm'|'cm'), smoke: { count, life, alpha }, sparks: { count } })
 *  → { object3D, update(τ) }. Không lửa; khói #D8DCE0 alpha ≤ 0,5 nở chậm về phải-lên; chớp 2 khung #FFE9A8. */
export function createMuzzleBlast(ctx, o = {}) {
  const k = o.unit === 'cm' ? 1 : 10;          // cỡ tham chiếu: cm → 1, mm → 10
  const dir = V3(o.dir || [1, 0, 0]).normalize();
  const imp = createImpact(ctx, { at: o.at, normal: dir.toArray(), t0: o.t0, seed: o.seed ?? 41, scale: 1.2 * k,
    ring: false, debris: false, dust: false,
    flash: { color: PAL.spark1, frames: 2, reach: 6 * k, size: 2.4 * k, ...(o.flash || {}) },
    sparks: { count: Math.min(40, o.sparks?.count ?? 14), cone: 40, dir: dir.toArray(), speed: [2.5 * k * 10, 6 * k * 10], life: [0.12, 0.3], width: [0.08 * k, 0.16 * k], colors: [PAL.spark0, PAL.spark1, PAL.spark2, '#B4561E'] },
    shake: false });
  const sm0 = o.smoke || {};
  const smoke = createParticles(ctx, { mode: 'burst', shape: 'dust', at: o.at, dir: dir.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize().toArray(), cone: 38,
    t0: o.t0, emit: 0.08, count: sm0.count ?? 50, color: PAL.smoke, speed: [2.0 * k, 7.0 * k], drag: 1.8, life: [0.7, sm0.life ?? 1.0], size: [1.0 * k, 2.6 * k], grow: 2.6, g: -1.5 * k, spin: [0.2, 0.8], seed: o.seed ?? 43,   // g tường minh: buoy của kit × g(metersPerUnit) làm khói thành cột
    material: { opacity: Math.min(0.5, sm0.alpha ?? 0.45) } });
  const group = new THREE.Group(); group.name = 'chop_nong'; group.add(imp.object3D, smoke.object3D); tagFx(group);
  return { object3D: group, impact: imp, smoke, update(t) { imp.update(t); smoke.update(t); } };
}

// ---------------- máy quay: hằng số dùng chung + chiếu điểm (toán của M5 camera/rig.js, không drift) ----------------
const TAN15 = Math.tan(15 * D2R);
/** khoảng cách máy → đích để có `px` điểm ảnh / đơn vị tại đích (fov dọc 30°, khung 1920) */
export const distForPx = (px) => 960 / (px * TAN15);
export const pxAtDist = (d) => 960 / (d * TAN15);
/** MẶT CẮT (1 u = 1 mm): khung 0 của S01 = đầu S12 = khung cuối S14. x_px = 800 + 40x, y_px = 840 − 40y (tại mặt phẳng z = 0) */
export const MACRO_CAM = Object.freeze({ target: [0, 0, 0], px: 40, dist: distForPx(40), azim: -6, elev: 4, frameX: 800, frameY: 840, fStop: 8 });
/** GIÁ (1 u = 1 cm): S02 cuối, S14a. Hộp chủ thể = giáp (tâm (−2; −4; 0), cỡ (30; 42; 38)), 15,9 px/cm */
export const STAND_SUBJECT = Object.freeze({ center: [-2, -4, 0], size: [30, 42, 38] });
export const STAND_CAM = Object.freeze({ target: [-2, -4, 0], px: 15.9, dist: distForPx(15.9), azim: -32, elev: 6, frameX: 620, frameY: 840, fStop: 11 });
/** S12 cuối: 30 px/mm, x_px = 430 + 30x, y_px = 840 − 30y; azim −10, elev 6 */
export const RISS_END_CAM = Object.freeze({ target: [0, 0, 0], px: 30, dist: distForPx(30), azim: -10, elev: 6, frameX: 430, frameY: 840, fStop: 8 });
/** BAY S09: 36 px/mm, x_px = 520 + 36x, y_px = 800 − 36y, azim −12 → +8 */
export const FLIGHT_CAM = Object.freeze({ target: [0, 0, 0], px: 36, dist: distForPx(36), azim: -12, elev: 5, frameX: 520, frameY: 800, fStop: 8 });
/** pose cho trường from/to của M5 (dist thay fill → đúng px/đơn vị) */
export const camPose = (c, o = {}) => ({ dist: o.px ? distForPx(o.px) : (o.dist ?? c.dist), azim: o.azim ?? c.azim, elev: o.elev ?? c.elev, frameX: o.frameX ?? c.frameX, frameY: o.frameY ?? c.frameY });
/** shot giữ yên đúng hằng số: params.camera = { subject, shots: [holdShot(MACRO_CAM, { t0, t1 })] } */
export function holdShot(c, o = {}) {
  const pose = camPose(c, o);
  return { preset: 'custom', t0: o.t0, t1: o.t1, target: o.target ?? c.target, from: pose, to: { ...pose }, fStop: o.fStop ?? c.fStop, focus: o.focus ?? 'target', drift: o.drift ?? 0 };
}
function camBasis(azim, elev) {
  const a = azim * D2R, e = elev * D2R, ce = Math.cos(e);
  const dir = new THREE.Vector3(Math.sin(a) * ce, Math.sin(e), Math.cos(a) * ce), r = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  const f = dir.clone().negate(), u = new THREE.Vector3().crossVectors(r, f);
  return { dir, r, u, f };
}
function camPos(c) {
  const B = camBasis(c.azim, c.elev), aspect = 1080 / 1920;
  const yn = 1 - 2 * c.frameY / 1920, xn = 2 * c.frameX / 1080 - 1;
  const w = B.dir.clone().addScaledVector(B.u, -yn * TAN15).addScaledVector(B.r, -xn * TAN15 * aspect);
  return { P: V3(c.target).addScaledVector(w, c.dist), B, aspect };
}
/** camProject(cam, p) → [x_px, y_px, depth] trên khung 1080×1920 (cam = { target, dist, azim, elev, frameX, frameY }) */
export function camProject(c, p) {
  const { P, B, aspect } = camPos(c), rel = V3(p).sub(P), d = rel.dot(B.f);
  return [(rel.dot(B.r) / (d * TAN15 * aspect) + 1) * 540, (1 - rel.dot(B.u) / (d * TAN15)) * 960, d];
}
/** camUnproject(cam, x_px, y_px, depth) → Vector3 thế giới */
export function camUnproject(c, x, y, depth) {
  const { P, B, aspect } = camPos(c), xs = x / 540 - 1, ys = 1 - y / 960;
  return P.clone().addScaledVector(B.f, depth).addScaledVector(B.r, xs * depth * TAN15 * aspect).addScaledVector(B.u, ys * depth * TAN15);
}

// ======================================================================================================================
// lưới tiện dụng
// ======================================================================================================================
/** lưới chữ nhật nu × nv (đỉnh chia sẻ), index theo chiều quay ngoài (flip = đảo) */
function gridIndex(nu, nv, flip = false, out = []) {
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
    if (!flip) out.push(a, b, c, b, d, c); else out.push(a, c, b, b, c, d);
  }
  return out;
}
/** pháp tuyến lưới bằng sai phân (trung tâm ở trong, một phía ở mép): P mảng phẳng xyz, n mảng ra, vùng [i0,i1]×[j0,j1] */
function gridNormals(P, N, nu, nv, sign = 1, i0 = 0, i1 = nu - 1, j0 = 0, j1 = nv - 1) {
  for (let j = Math.max(0, j0); j <= Math.min(nv - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nu - 1, i1); i++) {
    const ia = i > 0 ? i - 1 : i, ib = i < nu - 1 ? i + 1 : i, ja = j > 0 ? j - 1 : j, jb = j < nv - 1 ? j + 1 : j;
    const A = (j * nu + ia) * 3, B = (j * nu + ib) * 3, C = (ja * nu + i) * 3, D = (jb * nu + i) * 3;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2];
    const vx = P[D] - P[C], vy = P[D + 1] - P[C + 1], vz = P[D + 2] - P[C + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1, k = (j * nu + i) * 3;
    N[k] = sign * nx / l; N[k + 1] = sign * ny / l; N[k + 2] = sign * nz / l;
  }
}
function bufGeo(P, N, idx, uv = null) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx.length > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
/** Catmull-Rom (Hermite) qua các nút xs (không đều), kẹp hai đầu */
function crInterp(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
  const tan = (k) => (k <= 0 ? (ys[1] - ys[0]) / (xs[1] - xs[0]) : k >= n - 1 ? (ys[n - 1] - ys[n - 2]) / (xs[n - 1] - xs[n - 2]) : (ys[k + 1] - ys[k - 1]) / (xs[k + 1] - xs[k - 1]));
  const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * h * tan(i) + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * h * tan(i + 1);
}
/** dải nối hai đường đỉnh A, B (mảng Vector3 cùng độ dài) — mép dày, vách nứt */
function stripGeo(nPts) {
  const P = new Float32Array(nPts * 2 * 3), N = new Float32Array(nPts * 2 * 3), idx = [];
  for (let i = 0; i < nPts - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  return bufGeo(P, N, idx);
}

// vá màu/roughness cho vật liệu hard (chuỗi sau applyHard): thêm uniform + đoạn GLSL sau color_fragment và roughness
function patchHard(m, key, uniforms, pars, colorCode, roughCode = '') {
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = pars + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + colorCode)
      .replace('float roughnessFactor = roughness * hRoughOut;', 'float roughnessFactor = roughness * hRoughOut;\n' + roughCode);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|' + key;
  m.needsUpdate = true;
  return m;
}
/** vật liệu thép theo thang cảnh: unit 'mm' | 'cm' (README_HARD: chia scale ≈ 40 cho cm, 400 cho mm; edgeWidth theo đơn vị) */
async function steelU(ctx, unit, o = {}) {
  const div = unit === 'mm' ? 400 : 40, base = { forged: 1.4, polished: 1.2, brushed: 1.6, blued: 1.2 }[o.variant || 'forged'];
  const m = await steel(ctx, { scale: (base / div) * (o.scaleMul ?? 1), edgeWidth: unit === 'mm' ? 0.12 : 1, ...o });
  if (o.color) m.color.copy(lin(o.color));
  return m;
}

// ======================================================================================================================
// 2.1 ĐẠN 9 mm (mm; trục +x, mũi về +x)
// ======================================================================================================================
// Kích thước thật: Ø 9,0; dài 15,5; thân trụ 6,5; đầu tròn = cung ogive tiếp tuyến + chỏm cầu r 1,6 ở mũi. Bán kính cong ogive giải
// để mũi dài đúng 9,0 mm: (R − 1,6)² − (R − 4,5)² = 7,4² → R = 12,49 (kế hoạch ghi „bán kính cong 9" thì mũi chỉ 7,5 mm → giữ tổng 15,5).
export const BULLET = Object.freeze({ d: 9.0, r: 4.5, len: 15.5, body: 6.5, ogiveR: 12.49, tipR: 1.6, chamfer: 0.4, coreR: 3.3, recess: 0.2,
  grooves: 6, grooveW: 0.9, grooveD: 0.05, twistDeg: 6.5, mushLen: 13.0, mushD: 10.2 });
function resamplePolyline(pts, n) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = L[L.length - 1], out = [];
  for (let k = 0; k < n; k++) {
    const s = tot * k / (n - 1); let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const u = (s - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]);
    out.push([lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]);
  }
  return out;
}
function bulletNose0(n) {   // ogive + chỏm, đã lấy mẫu dày
  const B = BULLET, R = B.ogiveR, cx = B.body, cy = B.r - R, xs = cx + Math.sqrt((R - B.tipR) ** 2 - (R - B.r) ** 2);
  const a1 = Math.atan2(0 - cy, xs - cx);   // hướng tâm ogive → tâm chỏm
  const pts = [];
  for (let k = 0; k <= 60; k++) { const a = lerp(Math.PI / 2, a1, k / 60); pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]); }
  for (let k = 1; k <= 24; k++) { const b = lerp(a1, 0, k / 24); pts.push([xs + B.tipR * Math.cos(b), B.tipR * Math.sin(b)]); }
  return resamplePolyline(pts, n);
}
function bulletNose1(n) {   // mũi bẹt (mushroom): dài 13,0, 4 mm đầu nở tới Ø 10,2, mặt trước phẳng
  const c = new THREE.SplineCurve([[6.5, 4.5], [8.0, 4.52], [9.3, 4.88], [10.2, 5.08], [11.4, 5.12], [12.3, 5.0], [12.8, 4.55], [13.0, 3.7]].map((p) => new THREE.Vector2(p[0], p[1])));
  const pts = c.getPoints(80).map((v) => [v.x, v.y]);
  for (let k = 1; k <= 12; k++) pts.push([13.0, 3.7 * (1 - k / 12)]);
  return resamplePolyline(pts, n);
}
const _N0 = bulletNose0(64), _N1 = bulletNose1(64);
/** bán kính đạn (mm, scale 1) tại khoảng cách d sau mũi, độ bẹt m — để cánh / lỗ ôm theo biên dạng đạn */
export function bulletRadiusAt(d, m = 0) {
  const B = BULLET, len = lerp(B.len, B.mushLen, m), x = len - d;
  if (d < 0 || x < 0) return 0;
  if (x <= B.body) return B.r;
  let best = 0;
  for (let k = 1; k < _N0.length; k++) {
    const xa = lerp(_N0[k - 1][0], _N1[k - 1][0], m), xb = lerp(_N0[k][0], _N1[k][0], m);
    if (x >= Math.min(xa, xb) - 1e-6 && x <= Math.max(xa, xb) + 1e-6) { const u = Math.abs(xb - xa) < 1e-6 ? 0 : (x - xa) / (xb - xa); best = Math.max(best, lerp(lerp(_N0[k - 1][1], _N1[k - 1][1], m), lerp(_N0[k][1], _N1[k][1], m), clamp(u))); }
  }
  return best;
}
/**
 * await createBullet(ctx, { scale = 1, origin = 'tip' | 'center' | 'base', name }) → bullet
 *  bullet.group: đặt vị trí = điểm gốc (mũi / tâm / đáy), xoay để trục +x chĩa theo hướng bay (setDir(v)).
 *  bullet.setSpin(rad) xoay quanh trục (rãnh xoắn chạy) · bullet.setMushroom(m 0..1) dài 15,5 → 13,0, mũi bẹt Ø 10,2 (không tách vỏ)
 *  bullet.length() (mm × scale) · bullet.tipWorld(out) · bullet.anchors() → { bullet_tip, bullet_base, bullet_center } (thế giới)
 *  bullet.makeTrail(ctx, posOfT, o) → fx trail (0,10 s, alpha 0,45, #FFD2A1, chỉ hiện khi > 300 px/s — minSpeed tính theo o.pxPerUnit)
 *  Vỏ: brass (wear 0,2, tarnish 0,15, scratches 0,2) nhuộm #C97B3F, roughness 0,22–0,34; đáy lõi chì Ø 6,6 lõm 0,2 (`lead`).
 */
export async function createBullet(ctx, o = {}) {
  const B = BULLET, scale = o.scale ?? 1, origin = o.origin || 'tip', RAD = 240, NN = 64;
  const unitDiv = o.unit === 'cm' ? 40 : 400;
  const mBrass = await brass(ctx, { wear: 0.2, tarnish: 0.15, scratches: 0.1, rough: [0.22, 0.34], scale: 1.3 / unitDiv * 10, edgeWidth: 0.15 });
  mBrass.color.copy(lin(PAL.brass)).multiplyScalar(1.12);
  const mLead = await lead(ctx, { oxide: 0.3, scale: 1.5 / unitDiv * 10, edgeWidth: 0.15 });
  mLead.color.copy(lin(PAL.leadCore));
  // các đoạn biên dạng [x, r]: 0 lõi chì (mặt đáy, lõm 0,2) · 1 vách lõm · 2 vành đáy · 3 vát 0,4 · 4 thân trụ (rãnh) · 5 mũi
  const segs = [
    { pts: [[B.recess, 0], [B.recess, 1.1], [B.recess, 2.2], [B.recess, B.coreR]], mat: 1 },
    { pts: [[B.recess, B.coreR], [0, B.coreR]], mat: 0 },
    { pts: [[0, B.coreR], [0, 3.7], [0, B.r - B.chamfer]], mat: 0 },
    { pts: [[0, B.r - B.chamfer], [B.chamfer * 0.5, B.r - B.chamfer * 0.22], [B.chamfer, B.r]], mat: 0 },
    { pts: Array.from({ length: 14 }, (_, k) => [lerp(B.chamfer, B.body, k / 13), B.r]), mat: 0, groove: true },
    { pts: bulletNose0(NN), mat: 0, nose: true },
  ];
  const nose1 = bulletNose1(NN);
  const rings = []; for (const s of segs) for (let k = 0; k < s.pts.length; k++) rings.push({ seg: s, k });
  const nR = rings.length, nV = nR * (RAD + 1);
  const P = new Float32Array(nV * 3), N = new Float32Array(nV * 3), UV = new Float32Array(nV * 2);
  const geo = new THREE.BufferGeometry();
  const idxBrass = [], idxLead = [];
  let base = 0;
  const ringStart = [];
  for (const s of segs) {
    ringStart.push(base);
    for (let k = 0; k < s.pts.length - 1; k++) for (let j = 0; j < RAD; j++) {
      const a = (base + k) * (RAD + 1) + j, b = a + (RAD + 1), c = b + 1, d = a + 1;
      (s.mat ? idxLead : idxBrass).push(a, d, b, b, d, c);
    }
    base += s.pts.length;
  }
  const idx = idxBrass.concat(idxLead);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  geo.setIndex(new THREE.Uint32BufferAttribute(idx, 1));
  geo.addGroup(0, idxBrass.length, 0); geo.addGroup(idxBrass.length, idxLead.length, 1);
  const tw = Math.tan(B.twistDeg * D2R);
  let curM = -1, curLen = B.len;
  function build(m) {
    let ri = 0;
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si], pts = s.nose ? s.pts.map((p, k) => [lerp(p[0], nose1[k][0], m), lerp(p[1], nose1[k][1], m)]) : s.pts;
      for (let k = 0; k < pts.length; k++, ri++) {
        const pa = pts[Math.max(0, k - 1)], pb = pts[Math.min(pts.length - 1, k + 1)];
        let tx = pb[0] - pa[0], tr = pb[1] - pa[1]; const tl = Math.hypot(tx, tr) || 1; tx /= tl; tr /= tl;
        const nx = -tr, nr = tx;    // pháp tuyến ra ngoài của biên dạng
        const x = pts[k][0], r = pts[k][1];
        for (let j = 0; j <= RAD; j++) {
          const ph = (j / RAD) * Math.PI * 2, c = Math.cos(ph), sn = Math.sin(ph), v = ri * (RAD + 1) + j;
          P[v * 3] = x; P[v * 3 + 1] = r * c; P[v * 3 + 2] = r * sn;
          let gx = nx, gy = nr * c, gz = nr * sn;
          if (s.groove && r > 0.1) {            // 6 rãnh xoắn nông bằng pháp tuyến: độ sâu 0,05, rộng 0,9, nghiêng 6,5°
            const off = (x - B.chamfer) * tw / r;
            let dph = ((ph - off) % (Math.PI * 2 / B.grooves) + Math.PI * 2 / B.grooves) % (Math.PI * 2 / B.grooves);
            if (dph > Math.PI / B.grooves) dph -= Math.PI * 2 / B.grooves;
            const u = dph * r, hw = B.grooveW / 2;
            if (Math.abs(u) < hw) { const dd = -2.5 * B.grooveD * 0.5 * Math.PI / hw * Math.sin(Math.PI * u / hw); gy += dd * -sn; gz += dd * c; }   // ×2,5: thấy rãnh ở 36 px/mm
          }
          const gl = Math.hypot(gx, gy, gz) || 1;
          N[v * 3] = gx / gl; N[v * 3 + 1] = gy / gl; N[v * 3 + 2] = gz / gl;
          UV[v * 2] = j / RAD; UV[v * 2 + 1] = x / B.len;
        }
      }
    }
    curLen = lerp(B.len, B.mushLen, m);
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
  build(0); curM = 0;
  const mesh = shadow(new THREE.Mesh(geo, [mBrass, mLead])); mesh.name = (o.name || 'dan') + '_luoi';
  const spin = new THREE.Group(); spin.name = (o.name || 'dan') + '_xoay'; spin.add(mesh);
  const inner = new THREE.Group(); inner.add(spin);
  const unitK = o.unit === 'cm' ? 0.1 : 1;   // sân khấu cm: 15,5 mm = 1,55 u
  const group = new THREE.Group(); group.name = o.name || 'dan'; group.add(inner); group.scale.setScalar(scale * unitK);
  const place = () => { inner.position.x = origin === 'tip' ? -curLen : origin === 'center' ? -B.len / 2 : 0; };
  place();
  const bullet = {
    group, mesh, spin, scale, materials: { brass: mBrass, lead: mLead },
    setMushroom(m) { m = clamp(m); if (Math.abs(m - curM) < 1e-6) return; build(m); curM = m; place(); },
    setSpin(a) { spin.rotation.x = a; },
    setDir(v) { group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), V3(v).normalize()); },
    length: () => curLen * scale * unitK,
    tipLocal: () => new THREE.Vector3(curLen + inner.position.x, 0, 0),
    tipWorld(out = new THREE.Vector3()) { group.updateMatrixWorld(true); return out.set(curLen + inner.position.x, 0, 0).applyMatrix4(group.matrixWorld); },
    anchors() {
      group.updateMatrixWorld(true); const x0 = inner.position.x;
      return { bullet_tip: new THREE.Vector3(x0 + curLen, 0, 0).applyMatrix4(group.matrixWorld), bullet_base: new THREE.Vector3(x0, 0, 0).applyMatrix4(group.matrixWorld),
        bullet_center: new THREE.Vector3(x0 + curLen / 2, 0, 0).applyMatrix4(group.matrixWorld) };
    },
    makeTrail(c, posOfT, t = {}) {
      const ppu = t.pxPerUnit ?? 40;
      return createTrail(c, { path: posOfT, length: 0.10, alpha: 0.45, color: PAL.brassHi, head: '#FFF1DE', width: B.r * scale * unitK * 0.9,
        minSpeed: 300 / ppu * 0.6, fullSpeed: 300 / ppu * 1.4, name: (o.name || 'dan') + '_vet', ...t });
    },
  };
  return bullet;
}

// ======================================================================================================================
// 2.2 GIÁP NGỰC + MANOCANH (cm; gốc = trục manocanh, giữa ngực; mặt trước hướng −x; θ dương = phía +z = phía máy)
// ======================================================================================================================
export const CUIRASS = Object.freeze({ v: [0, 0.25, 0.55, 0.8, 1], a: [14.0, 15.5, 17.5, 17.0, 15.0], b: [10.5, 12.5, 14.5, 12.5, 9.0],
  y0: -17, y1: 17, th: 95, NU: 321, NV: 233, hitTheta: 18, hitV: 0.57 });
function cuiAB(v, era) {
  const C = CUIRASS, vv = clamp(v);
  let a = crInterp(C.v, C.a, vv), b = crInterp(C.v, C.b, vv);
  if (era === 'spaet16') b += 2.0 * Math.exp(-(((vv - 0.2) / 0.13) ** 2));
  return [a, b];
}
const RM_TOP = (() => { const [a, b] = cuiAB(0.9, 'blank15'); return (a + b) / 2; })();   // bán kính trung bình vùng vai (đổi θ ↔ cung)
/** mép trên giáp (y) theo θ: khoét cổ (tròn r 7,5 tâm (θ 0; y 19)), khoét nách (rãnh chữ U nửa rộng 8, đáy y 4 tại θ ±78°) */
function cuiTop(thDeg) {
  const s = thDeg * D2R * RM_TOP; let y = 17;
  const dn = Math.abs(s); if (dn < 7.5) y = Math.min(y, 19 - Math.sqrt(56.25 - dn * dn));
  const sa = 78 * D2R * RM_TOP, da = Math.abs(Math.abs(s) - sa);
  if (da < 8) y = Math.min(y, 4 + 13 * (1 - Math.sqrt(1 - (da / 8) ** 2)));
  return y;
}
/** điểm mặt ngoài giáp tại (θ độ, y cm) — gồm sống giữa (Mittelgrat) theo pháp tuyến */
export function cuirassPoint(thDeg, y, era = 'blank15', out = new THREE.Vector3()) {
  const v = (y - CUIRASS.y0) / (CUIRASS.y1 - CUIRASS.y0), [a, b] = cuiAB(v, era), th = thDeg * D2R, c = Math.cos(th), s = Math.sin(th);
  let x = -b * c, z = a * s;
  const nx = -c / b, nz = s / a, nl = Math.hypot(nx, nz);
  const ridge = (era === 'spaet16' ? 1.2 : 0.8) * Math.exp(-((thDeg / 7) ** 2)) * ss(0.02, 0.15, v);
  x += ridge * nx / nl; z += ridge * nz / nl;
  return out.set(x, y, z);
}
// đoạn GLSL: vết lõm (vòng xước tối 8 % rộng 1,2σ) + vệt chì vành khăn (S08)
const DENT_PARS = 'uniform vec3 uDentC0, uDentC1; uniform vec4 uDent0, uDent1; uniform float uSmear;';
const DENT_COLOR = /* glsl */`
{
  float d0 = length(vHP - uDentC0), s0 = max(uDent0.y, 1e-3);
  float d1 = length(vHP - uDentC1), s1 = max(uDent1.y, 1e-3);
  float ring0 = uDent0.x * exp(-pow((d0 - 1.2 * s0) / (0.6 * s0), 2.0));
  float ring1 = uDent1.x * exp(-pow((d1 - 1.2 * s1) / (0.6 * s1), 2.0));
  float pit0 = uDent0.x * exp(-pow(d0 / max(uDent0.z, 1e-3), 2.0));
  diffuseColor.rgb *= (1.0 - uDent0.w * ring0) * (1.0 - uDent1.w * ring1) * (1.0 - 0.6 * pit0);
  float smr = uSmear * (0.35 + 0.65 * smoothstep(0.2 * s1, 0.5 * s1, d1)) * (1.0 - smoothstep(0.95 * s1, 1.2 * s1, d1));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.485, 0.509, 0.552), 0.85 * smr);
  vDentRough = clamp(0.35 * (ring0 + ring1) + 0.55 * smr + 0.9 * pit0, 0.0, 1.0);
}`;
const DENT_ROUGH = 'roughnessFactor = clamp(max(roughnessFactor, mix(roughnessFactor, 0.7, vDentRough)), 0.0, 1.0);';
/**
 * await createCuirass(ctx, { era = 'blank15' | 'spaet16' }) → cuirass  (1 u = 1 cm)
 *  cuirass.group (con: mặt ngoài 321 × 233 đỉnh (bước ≤ 0,16 cm), mặt trong, mép cuộn r 0,45, 2 tầng tà giáp + 16 đinh tán, 2 đai vai da + khoá đồng thau)
 *  cuirass.hit / hitN (Vector3 hệ giáp, θ +18°, v 0,57) · cuirass.anchors() → { hit, hit_n } (thế giới)
 *  cuirass.setDent(i ∈ {0,1}, { depth, sigma, pit: { depth, sigma }, k = 1, center = hit, ring = 0.08 }) — đỉnh lùi theo pháp tuyến
 *    k·(depth·e^{−(r/σ)²} + pit.depth·e^{−(r/pit.σ)²}); pháp tuyến tính lại; vòng xước tối `ring` (8 %) rộng 1,2σ.  setDent(i, null) = bỏ.
 *  cuirass.setSmear(k) vệt chì #B9BEC4 vành khăn trong lòng vết lõm 1 (S08) · cuirass.outer (Mesh mặt ngoài) · cuirass.era
 *  cuirass.surfacePoint(θ, y) điểm mặt ngoài (đã tính vết lõm? không — hình dạng gốc) · cuirass.dentDepthAt(p) độ sâu lõm hiện tại (cm)
 */
export async function createCuirass(ctx, o = {}) {
  const era = o.era === 'spaet16' ? 'spaet16' : 'blank15', C = CUIRASS, NU = C.NU, NV = C.NV;
  const th = era === 'spaet16' ? 0.45 : 0.2;
  const mOuter = era === 'spaet16'
    ? await steelU(ctx, 'cm', { variant: 'forged', wear: 0.5, hammer: 1, scratches: 0.4, color: PAL.steelDark, rough: [0.38, 0.55] })
    : await steelU(ctx, 'cm', { variant: 'polished', wear: 0.35, scratches: 0.45, color: PAL.steel, rough: [0.16, 0.3] });
  const mInner = await steelU(ctx, 'cm', { variant: 'forged', wear: 0.6, color: era === 'spaet16' ? '#4A535D' : PAL.plateBack });
  mInner.side = THREE.DoubleSide;
  const uD = { uDentC0: { value: new THREE.Vector3() }, uDentC1: { value: new THREE.Vector3() }, uDent0: { value: new THREE.Vector4(0, 1, 0.3, 0.08) }, uDent1: { value: new THREE.Vector4(0, 1, 0.3, 0.08) }, uSmear: { value: 0 } };
  patchHard(mOuter, 'dent', uD, DENT_PARS + '\nfloat vDentRough = 0.0;', DENT_COLOR, DENT_ROUGH);
  // lưới mặt ngoài
  const PO = new Float32Array(NU * NV * 3), NO = new Float32Array(NU * NV * 3), UV = new Float32Array(NU * NV * 2);
  const base = new Float32Array(NU * NV * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < NU; i++) {
    const thd = -C.th + 2 * C.th * i / (NU - 1), yt = cuiTop(thd);
    for (let j = 0; j < NV; j++) {
      const y = lerp(C.y0, yt, j / (NV - 1)), k = j * NU + i;
      cuirassPoint(thd, y, era, p); PO.set([p.x, p.y, p.z], k * 3); base.set([p.x, p.y, p.z], k * 3);
      UV[k * 2] = i / (NU - 1); UV[k * 2 + 1] = j / (NV - 1);
    }
  }
  gridNormals(PO, NO, NU, NV, 1);
  const N0 = NO.slice();
  const PI_ = new Float32Array(NU * NV * 3), NI = new Float32Array(NU * NV * 3);
  const syncInner = (i0 = 0, i1 = NU - 1, j0 = 0, j1 = NV - 1) => {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * NU + i) * 3; for (let c = 0; c < 3; c++) { PI_[k + c] = PO[k + c] - NO[k + c] * th; NI[k + c] = -NO[k + c]; } }
  };
  syncInner();
  const gOut = bufGeo(PO, NO, gridIndex(NU, NV, false), UV), gIn = bufGeo(PI_, NI, gridIndex(NU, NV, true), UV.slice());
  const outer = shadow(new THREE.Mesh(gOut, mOuter)); outer.name = 'giap_ngoai';
  const innerM = shadow(new THREE.Mesh(gIn, mInner)); innerM.name = 'giap_trong';
  const group = new THREE.Group(); group.name = 'giap_' + era; group.add(outer, innerM);
  // mép cạnh hai bên (θ ±95°)
  for (const i of [0, NU - 1]) {
    const g = stripGeo(NV), Pp = g.attributes.position.array;
    for (let j = 0; j < NV; j++) { const k = (j * NU + i) * 3; Pp.set([PO[k], PO[k + 1], PO[k + 2]], j * 6); Pp.set([PI_[k], PI_[k + 1], PI_[k + 2]], j * 6 + 3); }
    if (i === 0) { const ix = g.index.array; for (let q = 0; q < ix.length; q += 3) { const t = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = t; } }
    g.computeVertexNormals(); group.add(shadow(new THREE.Mesh(g, mInner)));
  }
  // mép cuộn (cổ, nách, đáy): ống r 0,45 chạy theo mép, cuộn ra phía trước
  const rollMat = mOuter;
  const rollAlong = (j, sgnUp) => {
    const pts = [];
    for (let i = 0; i < NU; i += 2) {
      const k = (j * NU + i) * 3, k2 = ((j - sgnUp) * NU + i) * 3;
      const up = new THREE.Vector3(PO[k] - PO[k2], PO[k + 1] - PO[k2 + 1], PO[k + 2] - PO[k2 + 2]).normalize();
      pts.push(new THREE.Vector3(PO[k], PO[k + 1], PO[k + 2]).addScaledVector(new THREE.Vector3(NO[k], NO[k + 1], NO[k + 2]), 0.45 - th * 0.5).addScaledVector(up, -0.25));
    }
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 600, 0.45, 14, false);
    const m = shadow(new THREE.Mesh(tg, rollMat)); m.name = 'giap_mep_cuon'; return m;
  };
  group.add(rollAlong(NV - 1, 1), rollAlong(0, -1));
  // tà giáp (Bauchreifen): 2 tầng cao 4,5, chồng 1 cm, tầng dưới nằm SAU tầng trên, loe dần ra hông
  const lameMat = mOuter, rivetMat = era === 'spaet16' ? await brass(ctx, { wear: 0.4, tarnish: 0.3, scale: 0.035, edgeWidth: 0.3 }) : mOuter;
  if (era === 'spaet16') rivetMat.color.copy(lin(PAL.buckle));
  const rivets = [];
  const LAMES = [{ top: -16.0, bot: -20.5, offTop: -(th + 0.12), offBot: 0.45 }, { top: -19.5, bot: -24.0, offTop: 0.0, offBot: 0.95 }];
  LAMES[1].offTop = lerp(LAMES[0].offTop, LAMES[0].offBot, (LAMES[0].top - LAMES[1].top) / (LAMES[0].top - LAMES[0].bot)) - (th + 0.12);
  const lamePoint = (L, thd, y, extra, out) => {
    const v = (y - C.y0) / (C.y1 - C.y0), [a, b] = cuiAB(Math.max(0, v), era), off = lerp(L.offTop, L.offBot, (L.top - y) / (L.top - L.bot)) + extra;
    const t = thd * D2R; return out.set(-(b + off) * Math.cos(t), y, (a + off) * Math.sin(t));
  };
  for (const L of LAMES) {
    const lu = 121, lv = 14, Pl = new Float32Array(lu * lv * 3), Nl = new Float32Array(lu * lv * 3), Pli = new Float32Array(lu * lv * 3), Nli = new Float32Array(lu * lv * 3);
    for (let i = 0; i < lu; i++) for (let j = 0; j < lv; j++) {
      const thd = -86 + 172 * i / (lu - 1), y = lerp(L.top, L.bot, j / (lv - 1)), k = (j * lu + i) * 3;
      lamePoint(L, thd, y, 0, p); Pl.set([p.x, p.y, p.z], k); lamePoint(L, thd, y, -th, p); Pli.set([p.x, p.y, p.z], k);
    }
    gridNormals(Pl, Nl, lu, lv, -1); gridNormals(Pli, Nli, lu, lv, 1);
    group.add(shadow(new THREE.Mesh(bufGeo(Pl, Nl, gridIndex(lu, lv, true)), lameMat)), shadow(new THREE.Mesh(bufGeo(Pli, Nli, gridIndex(lu, lv, false)), mInner)));
    const bpts = []; for (let i = 0; i < lu; i += 2) { lamePoint(L, -86 + 172 * i / (lu - 1), L.bot + 0.25, 0.18, p); bpts.push(p.clone()); }
    group.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bpts, false, 'centripetal'), 300, 0.3, 10, false), lameMat)));
    for (const thd of [-74, -52, -30, -10, 10, 30, 52, 74]) {
      const y = (L.top + L.bot) / 2 + 0.6; lamePoint(L, thd, y, 0, p); const q = new THREE.Vector3(); lamePoint(L, thd, y, 1, q);
      rivets.push({ p: p.clone(), n: q.sub(p).normalize() });
    }
  }
  group.add(rivet(rivetMat, rivets, { radius: 0.35, height: 0.2 }));
  // đai vai da #5E4030 (rộng 2,6, dày 0,3) + khoá đồng thau 3 × 2,4
  const mStrap = await leather(ctx, { color: PAL.leather, scale: 0.05, edgeWidth: 0.3 });
  const mBuckle = await brass(ctx, { wear: 0.5, tarnish: 0.35, scale: 0.035, edgeWidth: 0.3 }); mBuckle.color.copy(lin(PAL.buckle));
  for (const sgn of [-1, 1]) {
    const thd = sgn * 33, q = new THREE.Vector3(), pts = [];
    for (const y of [10.5, 13.5, 16.2]) { cuirassPoint(thd, y, era, q); const n = cuirassNormal(thd, y, era); pts.push(q.clone().addScaledVector(n, th * 0 + 0.5)); }
    const zc = Math.sin(thd * D2R) * 13.2;
    pts.push(new THREE.Vector3(-7.8, 20.4, zc), new THREE.Vector3(-2.5, 23.0, zc * 0.98), new THREE.Vector3(3.5, 22.6, zc * 0.95), new THREE.Vector3(7.6, 18.6, zc * 0.95), new THREE.Vector3(8.6, 13.0, zc * 0.95));
    const sg = strap(pts, { width: 2.6, thickness: 0.3, normalAt: (pp) => new THREE.Vector3(pp.x, pp.y - 6, pp.z).normalize(), segments: 64 });
    group.add(shadow(new THREE.Mesh(sg, mStrap)));
    cuirassPoint(thd, 11.6, era, q); const n = cuirassNormal(thd, 11.6, era);
    const bk = shadow(new THREE.Mesh(bevelBox(3.0, 2.4, 0.35, 0.12), mBuckle)); bk.position.copy(q).addScaledVector(n, 0.75);
    bk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); group.add(bk);
    const bar = shadow(new THREE.Mesh(bevelBox(0.35, 2.0, 0.42, 0.1), mBuckle)); bar.position.copy(bk.position).addScaledVector(n, 0.06); bar.quaternion.copy(bk.quaternion); group.add(bar);
  }
  // điểm chạm
  const hit = cuirassPoint(C.hitTheta, C.y0 + (C.y1 - C.y0) * C.hitV, era), hitN = cuirassNormal(C.hitTheta, C.y0 + (C.y1 - C.y0) * C.hitV, era);
  // vùng đỉnh bị vết lõm (r < 12 cm quanh hit)
  const region = []; let ri0 = NU, ri1 = 0, rj0 = NV, rj1 = 0;
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const k = (j * NU + i) * 3; if (Math.hypot(base[k] - hit.x, base[k + 1] - hit.y, base[k + 2] - hit.z) < 12) { region.push(j * NU + i); ri0 = Math.min(ri0, i); ri1 = Math.max(ri1, i); rj0 = Math.min(rj0, j); rj1 = Math.max(rj1, j); }
  }
  const dents = [null, null];
  let smear = 0;
  function applyDents() {
    for (const v of region) {
      const k = v * 3, bx = base[k], by = base[k + 1], bz = base[k + 2];
      let disp = 0;
      for (const d of dents) {
        if (!d || d.k <= 0) continue;
        const r = Math.hypot(bx - d.c.x, by - d.c.y, bz - d.c.z);
        disp += d.k * (d.depth * Math.exp(-((r / d.sigma) ** 2)) + (d.pit ? d.pit.depth * Math.exp(-((r / d.pit.sigma) ** 2)) : 0));
      }
      PO[k] = bx - N0[k] * disp; PO[k + 1] = by - N0[k + 1] * disp; PO[k + 2] = bz - N0[k + 2] * disp;
    }
    gridNormals(PO, NO, NU, NV, 1, ri0 - 1, ri1 + 1, rj0 - 1, rj1 + 1);
    syncInner(Math.max(0, ri0 - 1), Math.min(NU - 1, ri1 + 1), Math.max(0, rj0 - 1), Math.min(NV - 1, rj1 + 1));
    for (const g of [gOut, gIn]) { g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; }
    for (let i = 0; i < 2; i++) {
      const d = dents[i], U = i ? uD.uDent1 : uD.uDent0, Cc = i ? uD.uDentC1 : uD.uDentC0;
      if (!d || d.k <= 0) { U.value.x = 0; continue; }
      Cc.value.copy(d.c); U.value.set(clamp(d.k), d.sigma, d.pit ? d.pit.sigma * 1.6 : 0.5 * d.sigma, d.ring ?? 0.08);
    }
    uD.uSmear.value = smear;
  }
  const cuirass = {
    group, outer, inner: innerM, era, thickness: th, hit: hit.clone(), hitN: hitN.clone(), materials: { outer: mOuter, inner: mInner },
    positions: PO, normals: NO, NU, NV,
    setDent(i, d) { dents[i] = d ? { depth: d.depth ?? 1, sigma: d.sigma ?? 1.5, pit: d.pit || null, k: d.k ?? 1, c: d.center ? V3(d.center) : hit.clone(), ring: d.ring } : null; applyDents(); },
    setSmear(k) { smear = clamp(k); uD.uSmear.value = smear; },
    dentDepthAt(q) { let disp = 0; const Q = V3(q); for (const d of dents) { if (!d || d.k <= 0) continue; const r = Q.distanceTo(d.c); disp += d.k * (d.depth * Math.exp(-((r / d.sigma) ** 2)) + (d.pit ? d.pit.depth * Math.exp(-((r / d.pit.sigma) ** 2)) : 0)); } return disp; },
    surfacePoint: (thd, y, out) => cuirassPoint(thd, y, era, out),
    anchors() { group.updateMatrixWorld(true); const h = hit.clone().applyMatrix4(group.matrixWorld); const n = hitN.clone().transformDirection(group.matrixWorld); return { hit: h, hit_n: h.clone().add(n) }; },
    onDeform: [],
  };
  return cuirass;
}
/** pháp tuyến mặt ngoài giáp (hình gốc) tại (θ°, y) */
export function cuirassNormal(thDeg, y, era = 'blank15') {
  const e = 0.05, a = cuirassPoint(thDeg + e, y, era), b = cuirassPoint(thDeg - e, y, era), c = cuirassPoint(thDeg, y + e, era), d = cuirassPoint(thDeg, y - e, era);
  return a.sub(b).cross(c.sub(d)).normalize();
}

/**
 * await createBust(ctx, { inset = 0.8 + 0.2 }) → bust  (manocanh không đầu, không tay, nhựa #DADFE4 gloss 0,2; trụ thép chải r 1,6
 *   từ y −30 xuống −125; đế đĩa r 16 cao 2; sàn phông ở y −127)
 *  bust.group (thêm giáp / áo xích làm con của bust.mount để lắc cùng) · bust.setSway(độ, trục = 'z') xoay quanh (0; −125; 0)
 *  bust.torso (Mesh) · bust.surface(θ°, y, off) điểm mặt thân (vòng elip trước/sau) + off theo pháp tuyến · bust.normal(θ°, y)
 */
export async function createBust(ctx, o = {}) {
  const inset = o.inset ?? 1.0;          // nhỏ hơn mặt trong giáp 0,8 cm (+ bề dày)
  const NU = 192, NV = 120;
  const prof = (y) => {   // [aFront, bFront, bBack] theo y
    const v = (y - CUIRASS.y0) / (CUIRASS.y1 - CUIRASS.y0);
    let [a, b] = cuiAB(clamp(v), 'blank15'); a -= inset; b -= inset;
    if (y < -17) { const u = clamp((-17 - y) / 13); a -= 0.6 * u; b -= 0.8 * u; }
    let bb = 0.62 * b + 2.2;
    if (y > 16) { const u = clamp((y - 16) / 6), k = Math.sqrt(Math.max(0, 1 - u * u)); a = 5.5 + (a - 5.5) * k; b = 5.5 + (b - 5.5) * k; bb = 5.5 + (bb - 5.5) * k; }
    return [a, b, bb];
  };
  const surf = (thd, y, out = new THREE.Vector3()) => {
    const [a, b, bb] = prof(y), t = thd * D2R, c = Math.cos(t), s = Math.sin(t);
    return out.set(-(c >= 0 ? b : bb) * c, y, a * s);
  };
  const ys = []; for (let j = 0; j < NV; j++) ys.push(lerp(-30, 22, j / (NV - 1)));
  const P = new Float32Array((NU + 1) * NV * 3), N = new Float32Array((NU + 1) * NV * 3);
  const q = new THREE.Vector3();
  for (let j = 0; j < NV; j++) for (let i = 0; i <= NU; i++) { surf(-180 + 360 * i / NU, ys[j], q); P.set([q.x, q.y, q.z], (j * (NU + 1) + i) * 3); }
  gridNormals(P, N, NU + 1, NV, 1);
  for (let j = 0; j < NV; j++) { const a = (j * (NU + 1)) * 3, b = (j * (NU + 1) + NU) * 3; for (let c = 0; c < 3; c++) { const m = (N[a + c] + N[b + c]) / 2; N[a + c] = m; N[b + c] = m; } }
  const mPl = await plastic(ctx, { color: PAL.bust, gloss: 0.2, scale: 0.08, edgeWidth: 0.5 });
  const torso = shadow(new THREE.Mesh(bufGeo(P, N, gridIndex(NU + 1, NV, false)), mPl)); torso.name = 'manocanh';
  const mount = new THREE.Group(); mount.name = 'manocanh_gan'; mount.add(torso);
  // cổ cụt r 5,5 (y 22 → 26), nắp phẳng; đáy thân phẳng ở y −30
  const neck = shadow(new THREE.Mesh(bevelCylinder(5.5, 4.2, 0.35, { radial: 96 }), mPl)); neck.position.y = 21.8; mount.add(neck);
  const [a0, b0, bb0] = prof(-30);
  const bot = new THREE.Shape(); for (let i = 0; i <= 96; i++) { surf(-180 + 360 * i / 96, -30, q); i ? bot.lineTo(q.x, q.z) : bot.moveTo(q.x, q.z); }
  const botG = new THREE.ShapeGeometry(bot, 4); botG.rotateX(Math.PI / 2); botG.translate(0, -30, 0);
  mount.add(shadow(new THREE.Mesh(botG, mPl)));
  const mPole = await steelU(ctx, 'cm', { variant: 'brushed', wear: 0.3, color: PAL.pole });
  const mBase = await steelU(ctx, 'cm', { variant: 'forged', wear: 0.4, color: PAL.base });
  const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 95, 48, 1), mPole)); pole.position.y = -77.5; pole.name = 'tru';
  const baseD = shadow(new THREE.Mesh(bevelCylinder(16, 2, 0.4, { radial: 128 }), mBase)); baseD.position.y = -127; baseD.name = 'de';
  const pivot = new THREE.Group(); pivot.name = 'manocanh_truc'; pivot.position.set(0, -125, 0);
  const inner = new THREE.Group(); inner.position.set(0, 125, 0); inner.add(mount, pole); pivot.add(inner);
  const group = new THREE.Group(); group.name = 'manocanh_gia'; group.add(pivot, baseD);
  void a0; void b0; void bb0;
  return {
    group, mount, torso, pole, base: baseD, material: mPl,
    setSway(deg, axis = 'z') { pivot.rotation.set(0, 0, 0); pivot.rotation[axis] = deg * D2R; },
    surface: (thd, y, off = 0, out = new THREE.Vector3()) => { surf(thd, y, out); if (off) { const n = bustNormal(thd, y); out.addScaledVector(n, off); } return out; },
    normal: (thd, y) => bustNormal(thd, y),
    prof,
  };
  function bustNormal(thd, y) { const e = 0.05, a = surf(thd + e, y), b = surf(thd - e, y), c = surf(thd, y + e), d = surf(thd, y - e); return a.sub(b).cross(c.sub(d)).normalize(); }
}

// ======================================================================================================================
// 2.3 VỆT LỰC (vỏ sao chép mặt ngoài giáp quanh hit, đẩy ra 0,08 cm; đĩa mềm theo khoảng cách 3D)
// ======================================================================================================================
const FP_VS = /* glsl */`
  varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const FP_FS = /* glsl */`
  uniform vec3 uHit, uWide, uPoint; uniform float uR, uMix, uAlpha, uGain; varying vec3 vP;
  void main(){
    float d = length(vP - uHit), R = max(uR, 1e-3);
    float disc = 1. - smoothstep(R * 0.94, R, d);
    float rim = exp(-pow((d - R * 0.97) / (R * 0.025), 2.));
    vec3 col = mix(uWide, uPoint, uMix); float a0 = mix(0.38, 0.90, uMix) * uAlpha;
    float twin = step(1.5, uGain);
    float a = (1. - twin) * clamp(disc * a0 + rim * 0.55 * uAlpha, 0., 1.) + twin * rim * uAlpha * 0.9;
    vec3 c = col * (1. - twin) * (1. + 0.6 * rim) + col * twin * uGain * rim;
    gl_FragColor = vec4(c * a, a);
  }`;
/**
 * createFootprint(ctx, cuirass, { radius = 16 }) → fp
 *  fp.mesh (con của cuirass.group, qaIgnore/camIgnore/lookIgnore, không ghi depth) · fp.set({ R (cm), mix (0 xanh rộng → 1 đỏ điểm), alpha })
 *  fp.sync() gọi SAU cuirass.setDent để vỏ bám vết lõm (set() tự sync). Mốc R: búa mặt 1,75 → 13,0 · mỏ 0,6 · đạn 0,45 (64 mm²).
 *  Màu/alpha: mix 0 = #9FE6FF 0,38; mix 1 = #FF4D4D 0,90 (nội suy tuyến tính); mép mềm 6 % R; viền sáng 4 % R (bloom).
 */
export function createFootprint(ctx, cuirass, o = {}) {
  const { NU, NV, positions: PO, normals: NO } = cuirass, hit = cuirass.hit, RAD = o.radius ?? 16;
  const map = new Int32Array(NU * NV).fill(-1), list = [];
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = (j * NU + i) * 3; if (Math.hypot(PO[k] - hit.x, PO[k + 1] - hit.y, PO[k + 2] - hit.z) < RAD) { map[j * NU + i] = list.length; list.push(j * NU + i); } }
  const idx = [];
  for (let j = 0; j < NV - 1; j++) for (let i = 0; i < NU - 1; i++) {
    const a = map[j * NU + i], b = map[j * NU + i + 1], c = map[(j + 1) * NU + i], d = map[(j + 1) * NU + i + 1];
    if (a >= 0 && b >= 0 && c >= 0) idx.push(a, b, c); if (b >= 0 && d >= 0 && c >= 0) idx.push(b, d, c);
  }
  const P = new Float32Array(list.length * 3), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx);
  const u = { uHit: { value: hit.clone() }, uWide: { value: lin(PAL.wide) }, uPoint: { value: lin(PAL.point) }, uR: { value: 1 }, uMix: { value: 0 }, uAlpha: { value: 0 }, uGain: { value: 1 } };
  const mat = premulOver(new THREE.ShaderMaterial({ uniforms: u, vertexShader: FP_VS, fragmentShader: FP_FS }));
  mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4;
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'vet_luc'; mesh.renderOrder = 5; mesh.frustumCulled = false;
  tag(mesh, 'qaIgnore', 'camIgnore', 'lookIgnore');
  cuirass.group.add(mesh);
  const twin = bloomTwin(ctx, mesh, 2.2);
  const fp = {
    mesh, twin,
    sync() {
      for (let q = 0; q < list.length; q++) { const k = list[q] * 3; P[q * 3] = PO[k] + NO[k] * 0.08; P[q * 3 + 1] = PO[k + 1] + NO[k + 1] * 0.08; P[q * 3 + 2] = PO[k + 2] + NO[k + 2] * 0.08; }
      g.attributes.position.needsUpdate = true; g.computeBoundingSphere();
    },
    set({ R = u.uR.value, mix = u.uMix.value, alpha = u.uAlpha.value } = {}) {
      u.uR.value = Math.max(0.05, R); u.uMix.value = clamp(mix); u.uAlpha.value = clamp(alpha);
      mesh.visible = u.uAlpha.value > 0.002; fp.sync();
    },
    state: () => ({ R: u.uR.value, mix: u.uMix.value, alpha: u.uAlpha.value }),
  };
  fp.sync(); mesh.visible = false;
  return fp;
}

// ======================================================================================================================
// 2.4 MẶT CẮT THÉP (1 u = 1 mm): tấm 2,0 mm cong R 175 lồi về −x, cao 120, sâu 40 về −z; mặt cắt z = 0 nhìn về +z
// ======================================================================================================================
// LỆCH KẾ HOẠCH (ghi CONTRACT): bản lề cánh r 6,5 (kế hoạch 10,2) — với 10,2 + 75° lỗ còn Ø ≈ 18 mm (gấp đôi đạn), trái điều „lỗ mở theo
// biên dạng đạn + 0,3 mm" và ảnh thử đọc thành lỗ đột có gờ, không thấy cánh. Giữ: 6 cánh, dài 5,0 (vật liệu mất ở tâm rh 1,5), gập ~75°
// (dây cung) + đầu cánh cuộn ra ngoài, đầu mỏng 0,9, mép lởm chởm ± 0,3; cánh ôm theo biên dạng đạn + 0,3 khi đạn đi qua.
export const SECTION = Object.freeze({ t: 2.0, Rc: 175, h: 120, depth: 40, D: 2.4, sigma: 7, thin: 0.45, rh: 1.5, petalL: 5.0, hinge: 6.5, clear: 0.3,
  petalDeg: 95, flareDeg: 45, tipT: 0.9, jag: 0.3, NRP: 40, NRA: 40, NS: 96 });
const frontX0 = (y) => SECTION.Rc - Math.sqrt(SECTION.Rc * SECTION.Rc - y * y);   // mặt trước gốc tại độ cao y
const CUT_PARS = 'varying vec3 vCP; varying vec3 vEdge; uniform float uTipOn;';
const CUT_VS_PARS = 'attribute vec3 aEdge; varying vec3 vCP; varying vec3 vEdge;';
/**
 * await createSection(ctx) → sec
 *  sec.group (mặt trước thép bóng như blank15, mặt sau forged #8A949E, mép nứt sáng #F4F8FB, mặt cắt #E4E9EE gạch chéo 45° bước 0,45,
 *    nét 0,06 #AAB4BE, viền 0,08 #2A3440)
 *  sec.setTear(k ∈ [0, 2], { tipX, m }): 0 → 1 phồng (D = 2,4k·e^{−(r/7)²}, bề dày tâm 2,0(1 − 0,45k)); 1 → 2 xé: 6 cánh (khe nứt
 *    30° + 60°n, mặt cắt đi qua giữa hai cánh), bản lề r 6,5, cánh dài 6,5 → 5,0 (vật liệu mất ở tâm 0 → 1,5), mỏng còn 0,9 ở đầu,
 *    mép nứt lởm chởm ± 0,3 (seed cố định), đầu cánh tù. Có tipX (mũi đạn, mm) + m (độ bẹt): cánh mở THEO ĐẠN — phủ lên mũi khi đạn
 *    đang xuyên, ôm thân đạn + 0,3 mm, mở hết (~95° + đầu cánh cuộn ra 45°) khi mũi đã qua đầu cánh 3 mm. Không có tipX: mở theo k.
 *    Vùng phồng quanh lỗ giữ D của k = 1. stage.set() tự truyền tipX/m.
 *  sec.frontX(k) x mặt trước tại tâm (để mũi đạn chạm khít) · sec.backX(k) · sec.k · sec.stats() { k, rh, petalDeg, tipR }
 *  sec.anchors() → { plate_front, plate_back, cut_face } · sec.subject (hộp) · sec.holeR(k) bán kính lỗ thông (mm)
 */
export async function createSection(ctx) {
  const S = SECTION, NS = S.NS, NRP = S.NRP, NRA = S.NRA;
  const mFront = await steelU(ctx, 'mm', { variant: 'polished', wear: 0.35, scratches: 0.3, color: PAL.steel, rough: [0.18, 0.32], env: 1.15, scaleMul: 3 });
  const mBack = await steelU(ctx, 'mm', { variant: 'forged', wear: 0.6, color: PAL.plateBack });
  const mCrack = await steelU(ctx, 'mm', { variant: 'polished', wear: 0.1, scratches: 0.2, color: PAL.steelHi, rough: [0.18, 0.32] });
  mFront.side = THREE.DoubleSide; mBack.side = THREE.DoubleSide; mCrack.side = THREE.DoubleSide;
  // phản chiếu viên đạn trên mặt trước (kit không có SSR): tia phản xạ từ điểm ảnh ↔ khối đạn giải tích (thân trụ r 4,5 + mũi tròn)
  // → cộng màu đồng vào emissive. Tấm thép phải ở gốc thế giới (không dời group; máy di chuyển thay). sec.setReflect(base, tip, r).
  const uRefl = { uCapA: { value: new THREE.Vector3(-30, 0, 0) }, uCapB: { value: new THREE.Vector3(-15, 0, 0) }, uCapR: { value: 4.5 }, uCapOn: { value: 0 }, uCapC: { value: lin(PAL.brass).multiplyScalar(0.9) } };
  patchHard(mFront, 'refl', uRefl, 'uniform vec3 uCapA, uCapB, uCapC; uniform float uCapR, uCapOn;', '', '');
  { const ob = mFront.onBeforeCompile; mFront.onBeforeCompile = function (sh, r) { ob.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    if (uCapOn > 0.5) {
      vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
      vec3 Vd = normalize(vHP - cameraPosition), Rd = reflect(Vd, nW);
      vec3 ax = uCapB - uCapA; float L = length(ax); vec3 au = ax / max(L, 1e-4);
      vec3 w0 = vHP - uCapA; float b = dot(Rd, au), dd = dot(Rd, w0), ee = dot(au, w0), den = 1.0 - b * b;
      float tr = den > 1e-5 ? (b * ee - dd) / den : 0.0; tr = max(tr, 0.0);
      float sAx = clamp(dot(vHP + Rd * tr - uCapA, au), 0.0, L);
      vec3 q = uCapA + au * sAx; float tq = max(dot(q - vHP, Rd), 0.0); float dist = length(vHP + Rd * tq - q);
      float nose = clamp((sAx - (L - 9.0 * uCapR / 4.5)) / (9.0 * uCapR / 4.5), 0.0, 1.0);
      float rr = uCapR * sqrt(max(1.0 - nose * nose, 0.0));
      float m = (1.0 - smoothstep(rr * 0.82, rr * 1.02, dist)) * step(0.0, tr);
      float shade = 0.45 + 0.55 * (1.0 - dist / max(rr, 1e-3));
      totalEmissiveRadiance += uCapC * shade * m * 0.55;
    }`); }; }
  // mặt cắt: mờ (roughness 0,6, metalness 0,6) + gạch chéo + viền bao (vẽ trong shader theo toạ độ x, y của mặt cắt)
  const mCut = new THREE.MeshStandardMaterial({ color: lin(PAL.cut), roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide });
  const uCut = { uTipOn: { value: 0 }, uHatch: { value: lin(PAL.hatch) }, uEdgeC: { value: lin(PAL.cutEdge) } };
  mCut.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uCut);
    sh.vertexShader = CUT_VS_PARS + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCP = position; vEdge = aEdge;');
    sh.fragmentShader = CUT_PARS + '\nuniform vec3 uHatch, uEdgeC;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        float hp = (vCP.x + vCP.y) / 0.6364;                   // nét 45°, bước vuông góc 0,45 mm
        float hd = abs(fract(hp) - 0.5) * 0.6364;              // khoảng cách (mm) tới nét gần nhất
        float hatch = 1.0 - smoothstep(0.03, 0.045, hd);       // nét rộng 0,06
        diffuseColor.rgb = mix(diffuseColor.rgb, uHatch, hatch);
        float e = min(vEdge.x, vEdge.y); e = min(e, mix(1e3, vEdge.z, uTipOn));
        float edge = 1.0 - smoothstep(0.07, 0.09, e);          // viền bao 0,08
        diffuseColor.rgb = mix(diffuseColor.rgb, uEdgeC, edge);
      }`);
  };
  mCut.customProgramCacheKey = () => 'aa_cut1';
  if (ctx.look?.useEnv) ctx.look.useEnv(mCut, 1.3);
  // ---- hình học: vành ngoài (r ≥ 10,2, liền), 4 mảnh cánh (r ≤ 10,2: A 0…−30°, B −30…−90°, C −90…−150°, D −150…−180°)
  const phiOf = (j) => -Math.PI * j / NS;                      // cột j: φ = −180° · j / 96 (y = r cos φ, z = r sin φ, z ≤ 0)
  const rMax = (ph) => { const c = Math.abs(Math.cos(ph)), s = Math.abs(Math.sin(ph)); return Math.min(c > 1e-6 ? (S.h / 2) / c : 1e9, s > 1e-6 ? S.depth / s : 1e9); };
  const ringA = (i, ph) => {   // vành ngoài: i = 0 (r 10,2) … NRA (biên chữ nhật)
    const nIn = 30; if (i <= nIn) return S.hinge + (30 - S.hinge) * Math.pow(i / nIn, 1.25);
    return 30 + (rMax(ph) - 30) * ((i - nIn) / (NRA - nIn));
  };
  const PIECES = [{ j0: 0, j1: 16, c: 0 }, { j0: 16, j1: 48, c: -60 * D2R }, { j0: 48, j1: 80, c: -120 * D2R }, { j0: 80, j1: 96, c: -Math.PI }];
  const CRACKS = new Set([16, 48, 80]);
  const nuA = NS + 1, nvA = NRA + 1;
  const mk = (n) => ({ P: new Float32Array(n * 3), N: new Float32Array(n * 3) });
  const A = { F: mk(nuA * nvA), B: mk(nuA * nvA) };
  const pieces = PIECES.map((pc) => ({ ...pc, nu: pc.j1 - pc.j0 + 1, F: mk((pc.j1 - pc.j0 + 1) * (NRP + 1)), B: mk((pc.j1 - pc.j0 + 1) * (NRP + 1)) }));
  const group = new THREE.Group(); group.name = 'mat_cat';
  const meshes = [];
  const addGrid = (G, nu, nv, mat, flip, name) => { const g = bufGeo(G.P, G.N, gridIndex(nu, nv, flip)); const m = shadow(new THREE.Mesh(g, mat)); m.name = name; m.frustumCulled = false; group.add(m); meshes.push(m); return g; };
  const gAF = addGrid(A.F, nuA, nvA, mFront, true, 'thep_truoc'), gAB = addGrid(A.B, nuA, nvA, mBack, false, 'thep_sau');
  for (const pc of pieces) { pc.gF = addGrid(pc.F, pc.nu, NRP + 1, mFront, true, 'canh_truoc'); pc.gB = addGrid(pc.B, pc.nu, NRP + 1, mBack, false, 'canh_sau'); }
  // vách: mép nứt (2 phía mỗi khe), đầu cánh (vành lỗ), biên ngoài
  const walls = [];
  const addWall = (n, mat, name) => { const g = stripGeo(n); const m = shadow(new THREE.Mesh(g, mat)); m.name = name; m.frustumCulled = false; group.add(m); walls.push(g); g.userData.mesh = m; return g; };
  for (const pc of pieces) {
    pc.wall0 = pc.j0 === 0 ? null : addWall(NRP + 1, mCrack, 'vach_nut');
    pc.wall1 = pc.j1 === NS ? null : addWall(NRP + 1, mCrack, 'vach_nut');
    pc.wallTip = addWall(pc.nu, mCrack, 'dau_canh');
  }
  const wallOut = addWall(nuA, mBack, 'bien_ngoai');
  // mặt cắt: 2 dải (φ = 0 và φ = −180°), mỗi dải NRP + NRA + 1 vòng × 2 (trước/sau)
  const nCut = NRP + NRA + 1;
  const cutG = [0, 1].map(() => { const g = stripGeo(nCut); g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(nCut * 2 * 3), 3)); const m = new THREE.Mesh(g, mCut); m.name = 'mat_cat_gach'; m.frustumCulled = false; shadow(m); group.add(m); return g; });
  // lởm chởm khe nứt: lệch góc ± 0,3 mm theo r (nhiễu trơn có seed), cùng giá trị cho hai phía → khép kín khi k ≤ 1
  const jagAt = (crack, r0) => { const t = r0 * 1.7, i0 = Math.floor(t), f = t - i0, a = H(4401, crack, i0) * 2 - 1, b = H(4401, crack, i0 + 1) * 2 - 1, s = f * f * (3 - 2 * f); return S.jag * lerp(a, b, s) * ss(0.3, 1.6, r0) * (1 - ss(S.hinge - 1.6, S.hinge - 0.1, r0)); };
  let curK = -1;
  const state = { k: 0, rh: 0, petalDeg: 0, tipR: 0 };
  // phồng: dịch mặt trước Dk(r), bề dày t(r)
  const Dof = (r, kk) => S.D * kk * Math.exp(-((r / S.sigma) ** 2));
  const Tof = (r, kk) => S.t * (1 - S.thin * kk * Math.exp(-((r / S.sigma) ** 2)));
  const cutEdgeTmp = [];
  function setTear(k, o = {}) {
    k = clamp(k, 0, 2); const tipX = o.tipX ?? null, mm = clamp(o.m ?? 0), key = `${k}|${tipX}|${mm}`; if (key === curK) return; curK = key;
    const kb = Math.min(1, k), e = clamp(k - 1);
    const eR = easeOut(e, 1.6), eP = easeOut(e, 1.4);
    const rh = S.rh * eR, L = S.hinge - rh;
    let PSI = S.petalDeg * eP * D2R, FL = S.flareDeg * eP * eP * D2R;
    if (tipX != null) {   // cánh mở THEO ĐẠN: đầu cánh luôn ở ngay trước mặt mũi đạn (phủ lên mũi), mở hết + cuộn khi đạn đã qua
      const xh = Dof(S.hinge, kb) + Tof(S.hinge, kb) / 2, u = clamp((tipX + 0.45 - xh) / (L * 0.98));
      const past = clamp((tipX - (xh + L)) / 3);
      PSI = lerp(Math.asin(u), S.petalDeg * D2R, past) * ss(0, 0.12, e); FL = S.flareDeg * D2R * past * ss(0, 0.12, e);
    }
    state.k = k; state.rh = rh;
    // ---- vành ngoài
    for (let i = 0; i <= NRA; i++) for (let j = 0; j <= NS; j++) {
      const ph = phiOf(j), r = ringA(i, ph), y = r * Math.cos(ph), z = r * Math.sin(ph);
      const xf = frontX0(y) + Dof(r, kb), xb = xf + Tof(r, kb), v = (i * nuA + j) * 3;
      A.F.P[v] = xf; A.F.P[v + 1] = y; A.F.P[v + 2] = z; A.B.P[v] = xb; A.B.P[v + 1] = y; A.B.P[v + 2] = z;
    }
    // ---- đường tâm cánh trong mặt phẳng kinh tuyến: từ bản lề (r 10,2) vào tâm. Hình gốc = mặt phồng ở kb (=1 khi xé).
    const n = NRP, cr = new Float64Array(n + 1), cx = new Float64Array(n + 1), tt = new Float64Array(n + 1), nr = new Float64Array(n + 1), nx = new Float64Array(n + 1);
    // đỉnh i (0 = đầu cánh / tâm, n = bản lề): bán kính vật liệu r0 = 10,2 · i / n
    const mid = (r) => Dof(r, kb) + Tof(r, kb) / 2;
    cr[n] = S.hinge; cx[n] = mid(S.hinge);
    const tH = Tof(S.hinge, kb);
    for (let i = n - 1; i >= 0; i--) {
      const r0a = S.hinge * (i + 1) / n, r0b = S.hinge * i / n;
      let dr = r0b - r0a, dx = mid(r0b) - mid(r0a);
      const sc = L / S.hinge; dr *= sc; dx *= sc;
      const sMid = (S.hinge - (r0a + r0b) / 2) / S.hinge;      // 0 ở bản lề → 1 ở đầu cánh
      const psi = PSI * (1 - Math.pow(1 - sMid, 5)) + FL * sMid * sMid;   // gập nhanh ở bản lề (ôm đạn), đầu cánh cuộn ra ngoài (~140°)
      const c = Math.cos(psi), s = Math.sin(psi);
      cr[i] = cr[i + 1] + (dr * c + dx * s); cx[i] = cx[i + 1] + (dx * c - dr * s);
    }
    for (let i = 0; i <= n; i++) { const r0 = S.hinge * i / n; tt[i] = lerp(Tof(r0, kb), lerp(tH, S.tipT, 1 - i / n), e); }
    // cánh ôm theo biên dạng đạn + 0,3 khi đạn còn ở trong lỗ (lỗ mở theo đạn)
    if (tipX != null && e > 0) for (let i = 0; i < n; i++) { const d = tipX - cx[i]; if (d > 0) { const need = bulletRadiusAt(d, mm) + S.clear + tt[i] / 2; if (need > 0.3 && cr[i] < need) cr[i] = need; } }
    { let a = 0; for (let i = 1; i <= n; i++) a = Math.max(a, Math.atan2(cx[0] - cx[n], cr[n] - cr[0])); state.petalDeg = +(a / D2R).toFixed(1); }
    for (let i = 0; i <= n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n, i + 1);
      let tr = cr[b] - cr[a], tx = cx[b] - cx[a]; const l = Math.hypot(tr, tx) || 1; tr /= l; tx /= l;
      // pháp tuyến kinh tuyến hướng về −x (mặt trước): vuông góc tiếp tuyến
      let qr = tx, qx = -tr; if (qx > 0) { qr = -qr; qx = -qx; }
      nr[i] = qr; nx[i] = qx;
    }
    state.tipR = cr[0];
    const tipT = [cr[1] - cr[0], cx[1] - cx[0]], tipL = Math.hypot(tipT[0], tipT[1]) || 1;   // hướng từ đầu cánh về bản lề
    const jagTip = (j) => (e > 0 ? S.jag * (H(4403, j) * 2 - 1) * ss(0, 0.3, e) : 0);
    for (const pc of pieces) {
      for (let i = 0; i <= n; i++) {
        const r0 = S.hinge * i / n;
        for (let jj = 0; jj < pc.nu; jj++) {
          const j = pc.j0 + jj; let ph = phiOf(j);
          if (CRACKS.has(j)) ph += jagAt(j, r0) / Math.max(r0, 0.4);
          // giữ bề rộng vật liệu: góc lệch so với tâm cánh co theo r0'/r'
          const r0w = Math.max(r0 * (L / S.hinge) + rh, 2.6), rr = Math.max(cr[i], 0.05);   // đầu cánh tù (không tam giác nhọn)
          const phN = e > 0 ? pc.c + (ph - pc.c) * Math.min(1, r0w / rr) : ph;
          const cup = 0.22 * e * (1 - Math.cos((phN - pc.c) * 3)) * (1 - i / n);
          const jt = i < 3 ? jagTip(j) * (1 - i / 3) : 0;
          const cxm = cx[i] + cup + jt * tipT[1] / tipL, crm = cr[i] + jt * tipT[0] / tipL;
          const yb = crm * Math.cos(phN), zb = crm * Math.sin(phN), curv = frontX0(r0 * Math.cos(ph));
          const half = tt[i] / 2, v = (i * pc.nu + jj) * 3;
          const fr = crm + nr[i] * half, fx = cxm + nx[i] * half + curv, br = crm - nr[i] * half, bx = cxm - nx[i] * half + curv;
          pc.F.P[v] = fx; pc.F.P[v + 1] = fr * Math.cos(phN); pc.F.P[v + 2] = fr * Math.sin(phN);
          pc.B.P[v] = bx; pc.B.P[v + 1] = br * Math.cos(phN); pc.B.P[v + 2] = br * Math.sin(phN);
          void yb; void zb;
        }
      }
    }
    // vòng bản lề của cánh = vòng 0 của vành ngoài (trùng tuyệt đối → không khe)
    for (const pc of pieces) for (let jj = 0; jj < pc.nu; jj++) { const a = (NRP * pc.nu + jj) * 3, b = (pc.j0 + jj) * 3; for (let c = 0; c < 3; c++) { pc.F.P[a + c] = A.F.P[b + c]; pc.B.P[a + c] = A.B.P[b + c]; } }
    // ---- pháp tuyến: vành ngoài liền; cánh: khi k ≤ 1 lấy láng giềng của mảnh kề (không lộ đường nối), khi xé thì một phía
    gridNormals(A.F.P, A.F.N, nuA, nvA, -1); gridNormals(A.B.P, A.B.N, nuA, nvA, 1);
    for (const pc of pieces) { gridNormals(pc.F.P, pc.F.N, pc.nu, NRP + 1, -1); gridNormals(pc.B.P, pc.B.N, pc.nu, NRP + 1, 1); }
    if (e <= 1e-6) {   // nối pháp tuyến qua khe nứt + qua bản lề
      for (let q = 0; q < pieces.length - 1; q++) {
        const L1 = pieces[q], R1 = pieces[q + 1];
        for (let i = 0; i <= NRP; i++) for (const side of ['F', 'B']) {
          const a = (i * L1.nu + L1.nu - 1) * 3, b = (i * R1.nu) * 3;
          for (let c = 0; c < 3; c++) { const m = (L1[side].N[a + c] + R1[side].N[b + c]) / 2; L1[side].N[a + c] = m; R1[side].N[b + c] = m; }
        }
      }
    }
    for (const pc of pieces) for (let jj = 0; jj < pc.nu; jj++) for (const side of ['F', 'B']) {   // vòng bản lề: lấy pháp tuyến của vành ngoài
      const a = (NRP * pc.nu + jj) * 3, b = (0 * nuA + pc.j0 + jj) * 3;
      for (let c = 0; c < 3; c++) pc[side].N[a + c] = A[side].N[b + c];
    }
    // ---- vách
    const fillWall = (g, n2, getF, getB) => { const P = g.attributes.position.array; for (let q = 0; q < n2; q++) { P.set(getF(q), q * 6); P.set(getB(q), q * 6 + 3); } g.computeVertexNormals(); g.attributes.position.needsUpdate = true; };
    const at = (arr, v) => [arr[v * 3], arr[v * 3 + 1], arr[v * 3 + 2]];
    for (const pc of pieces) {
      if (pc.wall0) fillWall(pc.wall0, NRP + 1, (q) => at(pc.F.P, q * pc.nu), (q) => at(pc.B.P, q * pc.nu));
      if (pc.wall1) fillWall(pc.wall1, NRP + 1, (q) => at(pc.B.P, q * pc.nu + pc.nu - 1), (q) => at(pc.F.P, q * pc.nu + pc.nu - 1));
      fillWall(pc.wallTip, pc.nu, (q) => at(pc.B.P, q), (q) => at(pc.F.P, q));
    }
    fillWall(wallOut, nuA, (q) => at(A.F.P, NRA * nuA + q), (q) => at(A.B.P, NRA * nuA + q));
    // ---- mặt cắt: dải φ = 0 (mảnh A cột 0 + vành cột 0) và φ = −180° (mảnh D cột cuối + vành cột 96)
    const cutFill = (g, pc, jjP, jA, flipW) => {
      const P = g.attributes.position.array, Ed = g.attributes.aEdge.array, N = g.attributes.normal.array;
      const rows = [];
      for (let i = 0; i <= NRP; i++) rows.push([at(pc.F.P, i * pc.nu + jjP), at(pc.B.P, i * pc.nu + jjP)]);
      for (let i = 1; i <= NRA; i++) rows.push([at(A.F.P, i * nuA + jA), at(A.B.P, i * nuA + jA)]);
      let sAcc = 0;
      for (let q = 0; q < rows.length; q++) {
        const [f, b] = rows[q]; P.set(f, q * 6); P.set(b, q * 6 + 3);
        if (q) { const pf = rows[q - 1][0], pb = rows[q - 1][1]; sAcc += Math.hypot((f[0] + b[0] - pf[0] - pb[0]) / 2, (f[1] + b[1] - pf[1] - pb[1]) / 2); }
        const tq = Math.hypot(f[0] - b[0], f[1] - b[1]);
        Ed.set([0, tq, sAcc], q * 6); Ed.set([tq, 0, sAcc], q * 6 + 3);
        for (let c = 0; c < 2; c++) N.set([0, 0, 1], q * 6 + c * 3);
      }
      const ix = g.index.array;
      if (flipW && !g.userData.flipped) { for (let q = 0; q < ix.length; q += 3) { const t = ix[q + 1]; ix[q + 1] = ix[q + 2]; ix[q + 2] = t; } g.index.needsUpdate = true; g.userData.flipped = true; }
      g.attributes.position.needsUpdate = true; g.attributes.aEdge.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.computeBoundingSphere();
    };
    cutFill(cutG[0], pieces[0], 0, 0, true);
    cutFill(cutG[1], pieces[3], pieces[3].nu - 1, NS, false);
    uCut.uTipOn.value = e > 1e-4 ? 1 : 0;
    for (const pc of pieces) for (const w of [pc.wall0, pc.wall1, pc.wallTip]) if (w) w.userData.mesh.visible = e > 1e-4;   // chưa xé: vách nằm trong tấm → ẩn (không viền sáng lộ ra)
    uRefl.uCapOn.value = 1;
    for (const g of [gAF, gAB, ...pieces.flatMap((pc) => [pc.gF, pc.gB])]) { g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); }
    void cutEdgeTmp;
  }
  setTear(0);
  const sec = {
    group, meshes, materials: { front: mFront, back: mBack, crack: mCrack, cut: mCut },
    setTear,
    /** phản chiếu đạn: base, tip (Vector3 thế giới, mm), r bán kính thân (4,5 × scale). Gọi mỗi khung sau khi đặt đạn (stage tự gọi). */
    setReflect(base, tip, r = 4.5) { uRefl.uCapA.value.copy(base); uRefl.uCapB.value.copy(tip); uRefl.uCapR.value = r; },
    get k() { return state.k; },
    stats: () => ({ ...state }),
    frontX: (k) => Dof(0, Math.min(1, clamp(k))),
    backX: (k) => Dof(0, Math.min(1, clamp(k))) + Tof(0, Math.min(1, clamp(k))),
    holeR: () => (state.k <= 1 ? 0 : Math.max(0, state.tipR)),
    subject: { center: [1, 0, -10], size: [8, 40, 20] },
    anchors() { group.updateMatrixWorld(true); const f = new THREE.Vector3(Dof(0, Math.min(1, state.k)), 0, 0); return { plate_front: f.clone().applyMatrix4(group.matrixWorld), plate_back: f.clone().add(new THREE.Vector3(Tof(0, Math.min(1, state.k)), 0, 0)).applyMatrix4(group.matrixWorld), cut_face: new THREE.Vector3(1, 6, 0).applyMatrix4(group.matrixWorld) }; },
  };
  return sec;
}

/**
 * createGauge(ctx, { y = 8 }) → gauge  (thước vàng #FDE047: 2 vạch dài 2,2 dày 0,12 tại mặt trước / mặt sau tấm thép ở độ cao y,
 *   mũi tên hai đầu nối giữa; nằm ở z = +0,3, không bóng). gauge.set(k 0..1 (khép từ ± 1,5 mm về mép thép), alpha)
 *   gauge.at = { x0, x1, y } toạ độ hai mép thép tại y (mm). Nhãn „≈ 2 mm" là nhãn chữ của project.json (không vẽ ở đây).
 */
export function createGauge(ctx, o = {}) {
  const y = o.y ?? 8, x0 = frontX0(y), x1 = x0 + SECTION.t, z = 0.3;
  const mat = new THREE.MeshBasicMaterial({ color: lin(PAL.gauge), transparent: true, depthWrite: false, toneMapped: false });
  const tick = () => new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.02), mat);
  const a = tick(), b = tick(); a.position.set(x0, y, z); b.position.set(x1, y, z);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.02), mat); shaft.position.set((x0 + x1) / 2, y, z);
  const headG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.32, 0.17, 0), new THREE.Vector3(-0.32, -0.17, 0)]);
  const h0 = new THREE.Mesh(headG, mat), h1 = new THREE.Mesh(headG, mat);
  const group = new THREE.Group(); group.name = 'thuoc_2mm'; group.add(a, b, shaft, h0, h1); tag(group, 'qaIgnore', 'camIgnore', 'lookIgnore');
  group.traverse((m) => { if (m.isMesh) { m.renderOrder = 8; m.frustumCulled = false; } });
  const gauge = {
    group, at: { x0, x1, y },
    set(k = 1, alpha = 1) {
      const kk = clamp(k), xa = x0 - 1.5 * (1 - kk), xb = x1 + 1.5 * (1 - kk);
      a.position.x = xa; b.position.x = xb; shaft.position.x = (xa + xb) / 2; shaft.scale.x = Math.max(0.05, xb - xa - 0.5);
      h0.position.set(xb - 0.06, y, z); h0.rotation.z = 0; h1.position.set(xa + 0.06, y, z); h1.rotation.z = Math.PI;
      mat.opacity = clamp(alpha); group.visible = mat.opacity > 0.002;
    },
  };
  gauge.set(1, 0);
  return gauge;
}

/**
 * await createShards(ctx, { tR, tS, origin = 3.6 }) → shards  (46 mảnh nêm dẹt thép bóng, emissive 0 — KHÔNG dùng hạt `rock` của kit)
 *  12 mảnh nhỏ phát tại tR + 0,10; 34 mảnh (gồm 14 mảnh lớn nhất dài 3–5 mm) phát tại tS − 0,05 (tS = BEATS.splitter).
 *  Xuất phát từ vành lỗ mặt sau (r 5,5–9), hướng trong nón 55° quanh +x, 5–14 mm/s (giờ phim), cản tuyến tính 0,6 /s, không trọng lực,
 *  xoay 0,5–2 vòng/s quanh trục theo seed. shards.update(τ) · shards.count(τ) số mảnh đang hiện · shards.group · 30 hạt bụi #D8DCE0
 *  alpha 0,35 sống 0,6 s ở mặt sau (fx particles, tS − 0,05).
 */
export async function createShards(ctx, o = {}) {
  const tR = o.tR ?? S12.tR, tS = o.tS ?? BEATS.splitter, x0 = o.origin ?? 3.6, N = 46;
  const mat = await steelU(ctx, 'mm', { variant: 'polished', wear: 0.3, scratches: 0.4, color: '#AEB7C0', rough: [0.22, 0.38], scaleMul: 4, env: 1.6 });
  mat.side = THREE.DoubleSide;
  // 3 kiểu nêm dẹt: đường bao 5–6 điểm (dài theo +x, nhọn một đầu), đùn bề dày, mép đầu mỏng (nêm)
  const outlines = [
    [[-0.5, -0.32], [0.05, -0.5], [0.5, -0.08], [0.42, 0.18], [-0.1, 0.5], [-0.5, 0.22]],
    [[-0.5, -0.2], [-0.05, -0.5], [0.5, 0.02], [0.05, 0.42], [-0.45, 0.35]],
    [[-0.5, -0.45], [0.2, -0.35], [0.5, 0.05], [0.15, 0.3], [-0.3, 0.5], [-0.48, 0.05]],
  ];
  const geos = outlines.map((ol, ti) => {
    const nP = ol.length, P = [], idx = [];
    const thick = (x) => 0.5 * (1.0 - 0.75 * (x + 0.5));      // dày ở đuôi, mỏng ở đầu (nêm)
    for (const [x, y] of ol) P.push(x, y, thick(x));
    for (const [x, y] of ol) P.push(x, y, -thick(x) * (0.6 + 0.2 * ti));
    for (let i = 1; i < nP - 1; i++) { idx.push(0, i, i + 1); idx.push(nP, nP + i + 1, nP + i); }
    for (let i = 0; i < nP; i++) { const a = i, b = (i + 1) % nP; idx.push(a, b + nP, b, a, a + nP, b + nP); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx);
    const g2 = g.toNonIndexed(); g2.computeVertexNormals(); return g2;
  });
  const items = [];
  for (let i = 0; i < N; i++) {
    const big = i < 14, early = !big && i >= 34;     // 0–13 lớn (đợt 2), 14–33 vừa/nhỏ (đợt 2), 34–45 nhỏ (đợt 1)
    const Lm = big ? 3 + 2 * H(901, i) : early ? 1.5 + 0.8 * H(901, i) : 1.5 + 1.4 * H(901, i);
    const W = clamp(Lm * (0.32 + 0.16 * H(902, i)), 0.6, 2.0), T = 0.3 + 0.3 * H(903, i);
    const ph = -Math.PI * (0.04 + 0.92 * H(904, i)), rr = 7.5 + 2.5 * H(905, i);   // nửa sau mặt cắt (z < 0), từ vành cánh
    const p0 = new THREE.Vector3(x0 + 1.2 * H(906, i), rr * Math.cos(ph), rr * Math.sin(ph));
    // hướng: nón 55° quanh +x, lệch ra ngoài theo vị trí trên vành
    const cone = 55 * D2R * Math.sqrt(H(907, i)), az = ph + (H(908, i) - 0.5) * 1.2;
    const dir = new THREE.Vector3(Math.cos(cone), Math.sin(cone) * Math.cos(az), Math.min(0.15, Math.sin(cone) * Math.sin(az))).normalize();
    const v = 5 + 9 * H(909, i);
    const axis = new THREE.Vector3(H(910, i) - 0.5, H(911, i) - 0.5, H(912, i) - 0.5).normalize(), w = (0.5 + 1.5 * H(913, i)) * Math.PI * 2;
    const q0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(H(914, i) - 0.5, H(915, i) - 0.5, H(916, i) - 0.5).normalize(), H(917, i) * Math.PI * 2);
    items.push({ type: i % 3, L: Lm, W, T, p0, dir, v, axis, w, q0, t0: early ? tR + 0.10 + 0.04 * H(918, i) : tS - 0.05 + 0.06 * H(918, i) });
  }
  const meshes = geos.map((g, ti) => { const m = new THREE.InstancedMesh(g, mat, items.filter((it) => it.type === ti).length); m.name = 'manh_thep_' + ti; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; });
  const slot = items.map((it) => { const ti = it.type; const c = items.slice(0, items.indexOf(it)).filter((x) => x.type === ti).length; return c; });
  const group = new THREE.Group(); group.name = 'manh'; meshes.forEach((m) => group.add(m)); tag(group, 'qaIgnore');
  const dust = createParticles(ctx, { mode: 'burst', shape: 'dust', at: [x0 + 0.3, 0, -2], dir: [1, 0, 0], cone: 60, t0: tS - 0.05, emit: 0.05, count: 30,
    color: PAL.smoke, speed: [2, 6], drag: 2.5, life: [0.45, 0.6], size: [0.15, 0.45], grow: 1.4, g: 0, spin: [0.3, 1], seed: 77, material: { opacity: 0.35 } });
  group.add(dust.object3D);
  const k = 0.6;
  const shards = {
    group, meshes, items, dust,
    update(tau) {
      for (let i = 0; i < N; i++) {
        const it = items[i], m = meshes[it.type], s = tau - it.t0;
        if (s < 0) { m.setMatrixAt(slot[i], HIDDEN); continue; }
        const d = it.v * (1 - Math.exp(-k * s)) / k;
        _V.copy(it.p0).addScaledVector(it.dir, d);
        _Q.setFromAxisAngle(it.axis, it.w * s); _Q2.copy(_Q).multiply(it.q0);
        const grow = clamp(s / 0.06);    // tách ra khỏi vành (không bật hiện)
        _S.set(it.L * (0.4 + 0.6 * grow), it.W, it.T);
        _M4.compose(_V, _Q2, _S); m.setMatrixAt(slot[i], _M4);
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
      dust.update(tau);
    },
    count: (tau) => items.filter((it) => tau >= it.t0).length,
    countBig: (tau) => items.filter((it, i) => i < 14 && tau >= it.t0).length,
  };
  shards.update(-1e3);
  return shards;
}

// ======================================================================================================================
// 2.5 ÁO XÍCH (cm): mắt xuyến r tâm 0,43, dây 0,07 (Ø ngoài 1,0), 6 × 14 đoạn; đan 4-trong-1, nghiêng xen kẽ ± 26°
// ======================================================================================================================
export const MAIL = Object.freeze({ R: 0.43, r: 0.07, pitchH: 0.86, pitchV: 0.43, tilt: 26 });
/**
 * await createMail(ctx, { shape: 'bust' | 'swatch', bust }) → mail
 *  'bust' (S04): phủ manocanh θ −110…+110, y −24…+20, nổi 0,5 cm trên lớp vải lanh (#C8A772, đường chần dọc mỗi 3 cm #A88A58,
 *     roughness 0,9; thân manocanh + 0,6 cm); mép dưới răng cưa (rộng 6, sâu 3), cổ tròn. Cần bust = await createBust(ctx).
 *  'swatch' (S13): miếng phẳng 30 × 38 trong mặt phẳng x = 0 (pháp tuyến ± x), treo: mép trên ở y +19; gốc nhóm = điểm treo (0; 19; 0).
 *  mail.setWave({ center | path: [p0, p1], t0, t1, amp, speed, decay, freq }) sóng theo pháp tuyến lan từ điểm (hoặc từ điểm chạm đang
 *     trượt dọc path trong [t0, t1]) · mail.setHole({ center, t0, dir = +x }) (swatch) · mail.setSwing(độ) (swatch, quanh mép trên)
 *  mail.update(τ) đặt lại ma trận mắt xích theo sóng / lỗ · mail.count · mail.ringPx(pxPerCm) cỡ mắt trên khung · mail.group
 */
export async function createMail(ctx, o = {}) {
  const M = MAIL, shape = o.shape === 'swatch' ? 'swatch' : 'bust';
  const mat = await steelU(ctx, 'cm', { variant: 'brushed', wear: 0.4, scratches: 0.3, color: o.color || '#6A747F', rough: [0.26, 0.42], scaleMul: 6, env: 1.9 });
  const torus = new THREE.TorusGeometry(M.R, M.r, 6, 14);
  const rings = [];        // { p: Vector3 (vị trí gốc), n (pháp tuyến), th (tiếp tuyến ngang), tilt ± }
  const group = new THREE.Group(); group.name = 'ao_xich_' + shape;
  let linen = null;
  if (shape === 'bust') {
    const bust = o.bust; if (!bust) throw new Error('[createMail] shape bust cần { bust }');
    const off = 0.6 + 0.5;
    for (let row = 0, y = 20; y >= -24 - 3; row++, y = 20 - row * M.pitchV) {
      // bảng cung theo θ của hàng này (trên mặt nổi off)
      const TH = [], S = [0]; const q = new THREE.Vector3(), q2 = new THREE.Vector3();
      for (let k = 0; k <= 440; k++) { TH.push(-110 + 220 * k / 440); }
      bust.surface(TH[0], y, off, q2);
      for (let k = 1; k <= 440; k++) { bust.surface(TH[k], y, off, q); S.push(S[k - 1] + q.distanceTo(q2)); q2.copy(q); }
      const tot = S[440], sOff = (row % 2) * M.pitchH / 2;
      for (let s = sOff; s <= tot; s += M.pitchH) {
        let k = 1; while (k < 440 && S[k] < s) k++;
        const u = (s - S[k - 1]) / Math.max(1e-6, S[k] - S[k - 1]), thd = lerp(TH[k - 1], TH[k], u), sc = s - tot / 2;
        // mép dưới răng cưa (rộng 6, sâu 3); cổ tròn: bỏ mắt trong vòng tròn tâm (s 0; y 21) r 8,5
        const tooth = -24 + 3 * Math.abs(((sc / 6) % 1 + 1) % 1 * 2 - 1);
        if (y < tooth) continue;
        if (Math.hypot(sc, y - 21.5) < 8.5) continue;
        const p = bust.surface(thd, y, off), n = bust.normal(thd, y);
        const tg = bust.surface(thd + 0.5, y, off).sub(bust.surface(thd - 0.5, y, off)).normalize();
        rings.push({ p, n, th: tg, tilt: row % 2 ? 1 : -1, row });
      }
    }
    // lớp vải lanh (thân + 0,6), canvas: nền #C8A772, đường chần dọc mỗi 3 cm
    const { canvas, g } = makeCanvas(1024, 256);
    g.fillStyle = PAL.linen; g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 6000; i++) { const x = H(51, i) * 1024, y = H(52, i) * 256; g.fillStyle = `rgba(${H(53, i) < 0.5 ? '90,70,40' : '235,215,170'},0.10)`; g.fillRect(x, y, 1 + 3 * H(54, i), 1); }
    const nSeam = Math.round(110 / 3); for (let i = 0; i <= nSeam; i++) { const x = (i / nSeam) * 1024; g.fillStyle = PAL.linenSeam; g.fillRect(x - 1.5, 0, 3, 256); for (let y = 0; y < 256; y += 8) { g.fillStyle = 'rgba(70,52,30,0.35)'; g.fillRect(x - 1, y, 2, 4); } }
    const tex = ctx.canvasTexture(canvas, { srgb: true });
    const LU = 160, LV = 70, P = new Float32Array(LU * LV * 3), Nn = new Float32Array(LU * LV * 3), UV = new Float32Array(LU * LV * 2);
    const q = new THREE.Vector3();
    for (let j = 0; j < LV; j++) for (let i = 0; i < LU; i++) { const thd = -116 + 232 * i / (LU - 1), y = lerp(-25.5, 20.5, j / (LV - 1)); bust.surface(thd, y, 0.6, q); const k = j * LU + i; P.set([q.x, q.y, q.z], k * 3); UV.set([i / (LU - 1), j / (LV - 1)], k * 2); }
    gridNormals(P, Nn, LU, LV, 1);
    const mLin = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0 });
    linen = shadow(new THREE.Mesh(bufGeo(P, Nn, gridIndex(LU, LV, false), UV), mLin)); linen.name = 'vai_lanh';
    group.add(linen);
  } else {
    const nz = Math.floor(30 / M.pitchH), nyR = Math.floor(38 / M.pitchV);
    for (let row = 0; row <= nyR; row++) {
      const y = -row * M.pitchV, zOff = (row % 2) * M.pitchH / 2;
      for (let c = 0; c <= nz; c++) { const z = -15 + zOff + c * M.pitchH; if (z > 15.2) continue; rings.push({ p: new THREE.Vector3(0, y, z), n: new THREE.Vector3(-1, 0, 0), th: new THREE.Vector3(0, 0, 1), tilt: row % 2 ? 1 : -1, row }); }
    }
  }
  const N = rings.length;
  const im = new THREE.InstancedMesh(torus, mat, N); im.name = 'mat_xich'; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // mắt hở bay ra (swatch): xuyến cung 300°
  const openG = new THREE.TorusGeometry(M.R, M.r, 6, 12, 300 * D2R);
  const flyN = 12, fly = new THREE.InstancedMesh(openG, mat, flyN); fly.name = 'mat_xich_bung'; fly.castShadow = true; fly.frustumCulled = false; fly.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const holder = new THREE.Group(); holder.add(im, fly);
  if (shape === 'swatch') { holder.position.y = 19; holder.name = 'xich_treo'; }
  const pivot = new THREE.Group(); pivot.name = 'xich_truc';
  if (shape === 'swatch') { pivot.position.y = 19; holder.position.y = 0; for (const rg of rings) rg.p.y += 0; }
  pivot.add(holder); group.add(pivot);
  let wave = null, hole = null;
  const axisX = new THREE.Vector3(1, 0, 0), zAx = new THREE.Vector3(0, 0, 1), basisM = new THREE.Matrix4(), tmpB = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const holeSet = new Map();   // chỉ số mắt → thông tin bung
  function ringQuat(rg, extraTilt, out) {
    // trục z của xuyến = pháp tuyến nghiêng ± 26° quanh tiếp tuyến ngang; trục x = tiếp tuyến ngang
    const n = rg.n, th = rg.th, b = tmpB.crossVectors(n, th).normalize();
    basisM.makeBasis(th, b, n); out.setFromRotationMatrix(basisM);
    tmpQ.setFromAxisAngle(axisX, (rg.tilt * M.tilt + extraTilt) * D2R); out.multiply(tmpQ);
    return out;
  }
  const mail = {
    group, mesh: im, fly, linen, pivot, count: N, rings, shape, material: mat,
    ringPx: (ppc) => 2 * (M.R + M.r) * ppc,
    setWave(w) { wave = w ? { amp: 0.35, speed: 60, decay: 0.25, freq: 7, ...w, center: w.center ? V3(w.center) : null, path: w.path ? w.path.map(V3) : null } : null; },
    setHole(h) {
      hole = h ? { t0: h.t0, center: V3(h.center || [0, -12, 1]), dir: V3(h.dir || [1, 0, 0]).normalize() } : null;
      holeSet.clear(); if (!hole) return;
      const d = rings.map((rg, i) => [i, Math.hypot(rg.p.y + (shape === 'swatch' ? 19 : 0) - hole.center.y, rg.p.z - hole.center.z)]).sort((a, b) => a[1] - b[1]);
      d.slice(0, flyN).forEach(([i], q) => holeSet.set(i, { q, v: 8 + 12 * H(61, q), cone: 50 * D2R * Math.sqrt(H(62, q)), az: H(63, q) * Math.PI * 2, w: (1 + 2 * H(64, q)) * Math.PI * 2, ax: new THREE.Vector3(H(65, q) - 0.5, H(66, q) - 0.5, H(67, q) - 0.5).normalize() }));
    },
    setSwing(deg) { pivot.rotation.z = -deg * D2R; },
    update(tau) {
      for (let i = 0; i < N; i++) {
        const rg = rings[i]; let disp = 0, push = 0, lean = 0;
        if (wave) {
          let d, te;
          if (wave.path) { const a = wave.path[0], b = wave.path[1], ab = _V2.subVectors(b, a), u = clamp(_V.subVectors(rg.p, a).dot(ab) / ab.lengthSq()); d = _V.copy(a).addScaledVector(ab, u).distanceTo(rg.p); te = wave.t0 + u * ((wave.t1 ?? wave.t0) - wave.t0); }
          else { d = rg.p.distanceTo(wave.center); te = wave.t0; }
          const s = tau - te - d / wave.speed;
          if (s > 0) disp = wave.amp * Math.sin(2 * Math.PI * wave.freq * s) * Math.exp(-s / wave.decay) * Math.exp(-d / 30);
        }
        if (hole && holeSet.has(i)) { im.setMatrixAt(i, tau >= hole.t0 ? HIDDEN : (ringQuat(rg, 0, _Q), _M4.compose(rg.p, _Q, _S.set(1, 1, 1)))); continue; }
        if (hole && tau >= hole.t0) {
          const r = Math.hypot(rg.p.y + (shape === 'swatch' ? 19 : 0) - hole.center.y, rg.p.z - hole.center.z);
          if (r < 3.2) { const kk = easeOut(clamp((tau - hole.t0) / 0.12), 2); const f = clamp((3.2 - r) / (3.2 - 1.3)); push = 1.2 * f * kk; lean = 35 * f * kk; }
        }
        _V.copy(rg.p).addScaledVector(rg.n, -disp);
        if (push) _V.addScaledVector(hole.dir, push);
        ringQuat(rg, 0, _Q);
        if (lean) { const rr = _V2.set(0, rg.p.y + 19 - hole.center.y, rg.p.z - hole.center.z).normalize(); tmpQ.setFromAxisAngle(new THREE.Vector3(0, -rr.z, rr.y), lean * D2R); _Q.premultiply(tmpQ); }
        _M4.compose(_V, _Q, _S.set(1, 1, 1)); im.setMatrixAt(i, _M4);
      }
      im.instanceMatrix.needsUpdate = true;
      // mắt bung bay (+x, nón 50°, 8–20 cm/s, xoay 1–3 vòng/s, không trọng lực)
      for (const [i, f] of holeSet) {
        const rg = rings[i];
        if (!hole || tau < hole.t0) { fly.setMatrixAt(f.q, HIDDEN); continue; }
        const s = tau - hole.t0, dir = _V2.set(Math.cos(f.cone), Math.sin(f.cone) * Math.cos(f.az), Math.sin(f.cone) * Math.sin(f.az));
        _V.copy(rg.p).addScaledVector(dir, f.v * s);
        ringQuat(rg, 0, _Q); tmpQ.setFromAxisAngle(f.ax, f.w * s); _Q.premultiply(tmpQ);
        _M4.compose(_V, _Q, _S.set(1, 1, 1)); fly.setMatrixAt(f.q, _M4);
      }
      if (!hole) for (let q = 0; q < flyN; q++) fly.setMatrixAt(q, HIDDEN);
      fly.instanceMatrix.needsUpdate = true;
    },
  };
  mail.update(0);
  void zAx;
  return mail;
}

// ======================================================================================================================
// 2.6 KIẾM, BÚA, BI CHÌ, NÒNG
// ======================================================================================================================
/** await createSword(ctx) → { group, blade, tip (Vector3 hệ kiếm), edgeLine } — cm; gốc = tâm chắn tay, lưỡi theo +y, mặt lưỡi ⟂ z.
 *  Lưỡi dài 82, rộng 4,6 → 2,2 gần mũi, dày 0,5, rãnh giữa rộng 1,2 dài 50, hai mép vát sáng (#D3DAE0, polished); chắn 20 × 1,2 × 1,2;
 *  chuôi da dài 10; quả đối trọng đĩa r 2,4. */
export async function createSword(ctx) {
  const mBlade = await steelU(ctx, 'cm', { variant: 'polished', wear: 0.25, scratches: 0.25, color: PAL.blade, rough: [0.2, 0.34] });
  const mHilt = await steelU(ctx, 'cm', { variant: 'forged', wear: 0.5, color: '#9AA3AD' });
  const mGrip = await leather(ctx, { color: PAL.leather, scale: 0.05, edgeWidth: 0.3 });
  const NL = 90, Lb = 82, P = [], idx = [];
  // tiết diện (nửa rộng hw, nửa dày ht): 8 điểm, mỗi mặt một dải riêng (mép vát bắt sáng sắc)
  const sect = (y) => {
    const u = y / Lb, hw = (u < 0.9 ? lerp(2.3, 1.1, u / 0.9) : 1.1 * Math.sqrt(Math.max(0, 1 - (u - 0.9) / 0.1))) + 0.001, ht = 0.25 * (1 - 0.6 * u);
    const fuller = y > 1 && y < 50 ? ss(1, 4, y) * (1 - ss(46, 50, y)) : 0, fw = 0.6 * Math.min(1, hw / 1.2), bev = Math.min(1.0, hw * 0.55);
    return [[-hw, 0], [-hw + bev, ht], [-fw, ht], [0, ht - 0.12 * fuller], [fw, ht], [hw - bev, ht], [hw, 0], [hw - bev, -ht], [fw, -ht], [0, -ht + 0.12 * fuller], [-fw, -ht], [-hw + bev, -ht]];
  };
  const nS = 12;
  for (let f = 0; f < nS; f++) {
    const base = P.length / 3;
    for (let k = 0; k <= NL; k++) { const y = Lb * k / NL, s = sect(y), a = s[f], b = s[(f + 1) % nS]; P.push(a[0], y, a[1], b[0], y, b[1]); }
    for (let k = 0; k < NL; k++) { const a = base + k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  const blade = shadow(new THREE.Mesh(g, mBlade)); blade.name = 'luoi_kiem'; blade.material.side = THREE.DoubleSide;
  const guard = shadow(new THREE.Mesh(bevelBox(20, 1.2, 1.2, 0.3), mHilt)); guard.position.y = -0.6;
  const grip = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 10, 32), mGrip)); grip.position.y = -6.2;
  const pommel = shadow(new THREE.Mesh(bevelCylinder(2.4, 1.6, 0.4, { radial: 64 }), mHilt)); pommel.rotation.x = Math.PI / 2; pommel.position.set(0, -12.6, -0.8);
  const group = new THREE.Group(); group.name = 'kiem'; group.add(blade, guard, grip, pommel);
  return { group, blade, tip: new THREE.Vector3(0, Lb, 0), length: Lb };
}
/** await createHammer(ctx) → { group, face (tâm mặt đập), beak (mũi mỏ), headCenter } — cm; gốc = tâm đầu búa; mặt đập hướng +x,
 *  mỏ nhọn hướng −x, gai +y, cán xuống −y (sồi oiled r 1,3 dài 60, hai nẹp thép 18). Mặt đập 3,5 × 3,5 vát 0,3; thân đầu dài 11;
 *  mỏ dài 7 thuôn Ø 1,6 → 0,1; gai dài 5. Không có tay cầm. */
export async function createHammer(ctx) {
  const mHead = await steelU(ctx, 'cm', { variant: 'forged', wear: 0.55, scratches: 0.5, color: '#A9B2BB' });
  const mOak = await wood(ctx, { species: 'oak', finish: 'oiled', scale: 0.04, edgeWidth: 0.4, color: PAL.oak });
  const group = new THREE.Group(); group.name = 'bua';
  const socket = shadow(new THREE.Mesh(bevelBox(3.2, 4.6, 3.0, 0.35), mHead)); group.add(socket);
  const neckF = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.55, 1.6, 8), mHead)); neckF.rotation.z = Math.PI / 2; neckF.position.x = 2.3; group.add(neckF);
  const face = shadow(new THREE.Mesh(bevelBox(1.0, 3.5, 3.5, 0.3), mHead)); face.position.x = 3.4; group.add(face);
  // mỏ: thuôn Ø 1,6 → 0,1 dài 7, hơi cong xuống
  const bk = []; for (let k = 0; k <= 24; k++) { const u = k / 24; bk.push(new THREE.Vector3(-1.6 - 7 * u, -0.9 * u * u, 0)); }
  const beakCurve = new THREE.CatmullRomCurve3(bk);
  const beakG = new THREE.TubeGeometry(beakCurve, 48, 1, 10, false), bp = beakG.attributes.position;
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), u = clamp((-1.6 - x) / 7), c = beakCurve.getPointAt(u), rr = lerp(0.8, 0.05, Math.pow(u, 0.9)); bp.setXYZ(i, c.x + (bp.getX(i) - c.x) * rr, c.y + (bp.getY(i) - c.y) * rr, c.z + (bp.getZ(i) - c.z) * rr); }
  beakG.computeVertexNormals();
  group.add(shadow(new THREE.Mesh(beakG, mHead)));
  const spike = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.75, 5, 8), mHead)); spike.position.y = 2.3 + 2.5; group.add(spike);
  const haft = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 60, 32), mOak)); haft.position.y = -2.3 - 30 + 2; group.add(haft);
  for (const sz of [-1, 1]) { const l = shadow(new THREE.Mesh(bevelBox(0.9, 18, 0.25, 0.08), mHead)); l.position.set(0, -2.3 - 9, sz * 1.36); group.add(l); }
  return { group, face: new THREE.Vector3(3.9, 0, 0), beak: new THREE.Vector3(-8.6, -0.9, 0), headCenter: new THREE.Vector3(0, 0, 0) };
}
/** await createLeadBall(ctx) → ball (cm; vẽ ở CỠ TRƯNG BÀY ×3: Ø 1,23 → 3,7) — ball.setSplat(s): 0 → 1 bẹp thành đĩa Ø 6,6 dày 0,9,
 *  mép nhăn; mặt phẳng đĩa ⟂ trục x cục bộ (mặt chạm ở −x... đặt ball.group sao cho +x cục bộ = hướng bay). `lead({ oxide 0.4 })`. */
export async function createLeadBall(ctx) {
  const m = await lead(ctx, { oxide: 0.4, scale: 0.05, edgeWidth: 0.3 }); m.color.copy(lin(PAL.leadBall));
  const R = 1.23 * 3 / 2, g = new THREE.SphereGeometry(1, 64, 40), base = g.attributes.position.array.slice();
  const mesh = shadow(new THREE.Mesh(g, m)); mesh.name = 'bi_chi';
  const group = new THREE.Group(); group.name = 'bi_chi_nhom'; group.add(mesh);
  let cur = -1;
  const ball = {
    group, mesh, radius: R, displayScale: 3,
    setSplat(s) {
      s = clamp(s); if (Math.abs(s - cur) < 1e-6) return; cur = s;
      const P = g.attributes.position.array;
      for (let i = 0; i < P.length; i += 3) {
        const x = base[i], y = base[i + 1], z = base[i + 2], rho = Math.hypot(y, z), ph = Math.atan2(z, y);
        const wr = 1 + 0.07 * Math.sin(9 * ph + 1.3) * rho ** 4 + 0.04 * Math.sin(17 * ph) * rho ** 6;
        const xs = 0.45 * x * (0.7 + 0.3 * Math.sqrt(Math.max(0, 1 - rho * rho))) + 0.45 * (x > 0 ? 0.3 : -0.3) * (1 - rho);  // dày 0,9
        const rs = 3.3 * rho * wr;
        P[i] = lerp(R * x, xs, s); P[i + 1] = lerp(R * y, rs * Math.cos(ph), s); P[i + 2] = lerp(R * z, rs * Math.sin(ph), s);
      }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    },
  };
  ball.setSplat(0);
  return ball;
}
/** await createOldBarrel(ctx) → { group, muzzle (Vector3 tâm miệng, hệ nòng) } — cm, CỠ TRƯNG BÀY ×3: ống bát giác chuyển tròn,
 *  Ø ngoài 6,6, lòng 3,75, chỉ dựng 14 cm cuối (x −14 → 0, miệng ở x = 0, vát); thép forged sẫm. Không cò, không báng. */
export async function createOldBarrel(ctx) {
  const m = await steelU(ctx, 'cm', { variant: 'forged', wear: 0.6, scratches: 0.5, color: '#5A626B' });
  const mBore = new THREE.MeshStandardMaterial({ color: lin('#1B1F24'), roughness: 0.7, metalness: 0.5, side: THREE.BackSide });
  const Ro = 3.3, Rb = 1.875, NA = 64, NX = 40, P = [], idx = [];
  const prof = (x, a) => {   // bán kính ngoài theo góc: bát giác (x < −5) → tròn (x > −3), vòng gờ miệng
    const oct = Ro / Math.cos(((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4) - Math.PI / 8) * Math.cos(Math.PI / 8);
    const k = ss(-5, -3, x); let r = lerp(oct, Ro, k);
    r += 0.25 * Math.exp(-(((x + 1.0) / 0.45) ** 2)); if (x > -0.35) r -= (x + 0.35) * 0.9;
    return r;
  };
  for (let i = 0; i <= NX; i++) { const x = -14 + 14 * i / NX; for (let j = 0; j <= NA; j++) { const a = j / NA * Math.PI * 2, r = prof(x, a); P.push(x, r * Math.cos(a), r * Math.sin(a)); } }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  const tube = shadow(new THREE.Mesh(g, m)); tube.name = 'nong_co';
  const face = new THREE.RingGeometry(Rb, prof(0, 0) * 0.98, 64, 1); face.rotateY(Math.PI / 2);
  const fm = shadow(new THREE.Mesh(face, m)); fm.position.x = 0.001;
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(Rb, Rb, 14, 48, 1, true), mBore); bore.rotation.z = Math.PI / 2; bore.position.x = -7;
  const group = new THREE.Group(); group.name = 'nong_co_nhom'; group.add(tube, fm, bore);
  return { group, muzzle: new THREE.Vector3(0, 0, 0), radius: Ro };
}
/** await createMuzzle(ctx) → { group, muzzle } — mm, sân khấu BAY: ống Ø ngoài 14, lòng 9,1, dài 40 (x −40 → 0), steel blued, miệng vát. */
export async function createMuzzle(ctx) {
  const m = await steelU(ctx, 'mm', { variant: 'blued', wear: 0.3, scratches: 0.3 });
  const mBore = new THREE.MeshStandardMaterial({ color: lin('#15181C'), roughness: 0.55, metalness: 0.6, side: THREE.BackSide });
  const pts = [new THREE.Vector2(4.55, 0), new THREE.Vector2(6.2, 0), new THREE.Vector2(7.0, -0.8), new THREE.Vector2(7.0, -40)];
  const g = new THREE.LatheGeometry(pts.map((v) => new THREE.Vector2(v.x, v.y)), 96); g.rotateZ(-Math.PI / 2);
  const outer = shadow(new THREE.Mesh(g, m)); outer.name = 'nong_moi';
  outer.material.side = THREE.DoubleSide;
  const bore = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.55, 40, 64, 1, true), mBore); bore.rotation.z = Math.PI / 2; bore.position.x = -20;
  const group = new THREE.Group(); group.name = 'nong_moi_nhom'; group.add(outer, bore);
  return { group, muzzle: new THREE.Vector3(0, 0, 0) };
}

// ======================================================================================================================
// vạch tốc độ, vòng + đĩa tiết diện (BAY, mm)
// ======================================================================================================================
/** createSpeedLines(ctx, { count = 60 }) → sl.update(T, { t0, boostAt, boost = 1.6 }): 60 dải mỏng (dài 6–18, dày 0,08–0,2, trắng
 *  alpha 0,10–0,28) ở z −30…−8, y ± 26, trôi về −x 90–220 mm/s, quấn vòng trong x [−70, 70]. */
export function createSpeedLines(ctx, o = {}) {
  const N = o.count ?? 60, geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const im = new THREE.InstancedMesh(geo, mat, N); im.name = 'vach_toc_do'; im.frustumCulled = false; tag(im, 'qaIgnore', 'camIgnore', 'lookIgnore');
  const c = new THREE.Color();
  const items = Array.from({ length: N }, (_, i) => ({ L: 6 + 12 * H(71, i), T: 0.08 + 0.12 * H(72, i), a: 0.10 + 0.18 * H(73, i), y: -26 + 52 * H(74, i), z: -30 + 22 * H(75, i), x0: -70 + 140 * H(76, i), v: 90 + 130 * H(77, i) }));
  items.forEach((it, i) => { c.setRGB(it.a, it.a, it.a); im.setColorAt(i, c); });
  const sl = {
    mesh: im, items,
    update(T, { t0 = 0, boostAt = Infinity, boost = 1.6 } = {}) {
      const dt = T - t0, extra = Math.max(0, T - boostAt) * (boost - 1);
      items.forEach((it, i) => { const x = ((it.x0 - it.v * (dt + extra) + 70) % 140 + 140) % 140 - 70; _M4.compose(_V.set(x, it.y, it.z), _Q.identity(), _S.set(it.L, it.T, 1)); im.setMatrixAt(i, _M4); });
      im.instanceMatrix.needsUpdate = true;
    },
  };
  sl.update(0);
  return sl;
}
/** createAreaRing(ctx) → ar.set({ ring 0..1, disc 0..1, discX (mm, dịch về +x) }) — vòng vàng (xuyến R 4,6, dây 0,12, emissive #FDE047)
 *  và đĩa vàng trong (r 4,5, alpha 0,45) ⟂ trục x; đặt ar.group tại chỗ to nhất của đạn. */
export function createAreaRing(ctx) {
  const ringM = new THREE.MeshStandardMaterial({ color: lin(PAL.key), emissive: lin(PAL.key), emissiveIntensity: 1.6, roughness: 0.4, transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.12, 12, 128), ringM); ring.rotation.y = Math.PI / 2; ring.name = 'vong_tiet_dien';
  const discM = new THREE.MeshBasicMaterial({ color: lin(PAL.key), transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.5, 96), discM); disc.rotation.y = Math.PI / 2; disc.name = 'dia_tiet_dien';
  const group = new THREE.Group(); group.name = 'tiet_dien'; group.add(ring, disc); tag(group, 'qaIgnore', 'camIgnore', 'lookIgnore');
  if (ctx.look?.markBloom) ctx.look.markBloom(ring);
  const ar = {
    group, ring, disc,
    set({ ring: a = 0, disc: d = 0, discX = 0 } = {}) { ringM.opacity = clamp(a); ring.visible = a > 0.002; discM.opacity = 0.45 * clamp(d); disc.visible = d > 0.002; disc.position.x = discX; },
  };
  ar.set({});
  return ar;
}

// ======================================================================================================================
// 2.7 THẺ SỐ KIỂU ĐỨC + NHÃN HAI DÒNG (lớp 2D)
// ======================================================================================================================
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); };
/**
 * createStatCard(facts, { id, group, header, footer, prefix, unit, from, to, dec, x, y | right, top, scale, minW, t0, t1, count: [tA, tB], valueAt(T), lockAt, widest })
 *  Như createKmCounter của video 03: khung rgba(11,18,32,.88) bo 22, đệm 28; số Archivo 800 tnum 96 #FDE047 căn phải theo số rộng nhất;
 *  đơn vị 52 #9FE6FF cách số 0,18 em (U+202F); header Archivo 700 wdth 88 38 trắng; footer 30 #9FE6FF; prefix cỡ đơn vị.
 *  from / to = số hoặc mã fact ('F07' → value); header/footer có {F08:lo} {F08:hi} {F07} → số Đức từ facts. dec: chữ số thập phân
 *  (dấu phẩy „7,8"); nghìn có dấu chấm từ 1.000 („1.400"). Chạy from → to trong count (ease in-out) rồi chốt; valueAt(T) ghi đè.
 *  lockAt (mặc định count[1]): bật lò xo 1 → 1,06 → 1 trong 0,2 s. Hộp textBoxes kind 'counter', group = o.group ?? id (MỘT phần tử).
 *  draw(g, T, ctx) trong overlay · boxes(T, ctx) trong textBoxes · valueAt(T) (đã làm tròn theo dec) · text(T).
 */
export function createStatCard(facts, o = {}) {
  const fv = (v) => (typeof v === 'string' && /^F\d+$/.test(v) ? factValue(facts, v) : Number(v ?? 0));
  const dec = o.dec ?? 0, from = fv(o.from ?? 0), to = fv(o.to);
  const fill = (s) => String(s || '').replace(/\{(F\d+)(?::(lo|hi))?\}/g, (_, id, k) => { if (!k) return fmtDE(factValue(facts, id), dec); const r = factRange(facts, id); return fmtDE(r[k === 'lo' ? 0 : 1]); })
    .replace(/(\d)\s*-\s*(\d)/g, '$1–$2');
  const header = fill(o.header), footer = fill(o.footer), prefix = o.prefix || '', unit = o.unit || '';
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity, cnt = o.count || [t0 + 0.1, t0 + 0.9], lockAt = o.lockAt ?? cnt[1];
  const ease = o.ease || ((u) => u * u * (3 - 2 * u));
  const q = Math.pow(10, dec);
  const value = (T) => (o.valueAt ? o.valueAt(T) : from + (to - from) * ease(clamp((T - cnt[0]) / Math.max(1e-6, cnt[1] - cnt[0]))));
  const D = { numU: 96, unitU: 52, headU: 38, footU: 30, padU: 28, radU: 22 };
  let L = null;
  const layout = (g, u) => {
    if (L && L.u === u) return L;
    const fNum = `800 ${D.numU * u}px ${NUM_FONT}, KitSpaceGroteskT, sans-serif`, fUnit = `600 ${D.unitU * u}px KitSpaceGrotesk, "Space Grotesk", sans-serif`;
    const fHead = `700 ${D.headU * u}px KitArchivoL_w88, Archivo, sans-serif`, fFoot = `700 ${D.footU * u}px KitArchivoL_w88, Archivo, sans-serif`;
    g.save(); g.letterSpacing = '0px';
    g.font = fNum; const numW = Math.max(g.measureText(fmtDE(from, dec)).width, g.measureText(fmtDE(to, dec)).width, ...(o.widest != null ? [g.measureText(fmtDE(o.widest, dec)).width] : []));
    g.font = fUnit; const unitW = unit ? g.measureText(unit).width : 0, preW = prefix ? g.measureText(prefix).width : 0;
    g.font = fHead; const headW = header ? g.measureText(header).width : 0;
    g.font = fFoot; const footW = footer ? g.measureText(footer).width : 0;
    g.restore();
    const gap = 0.18 * D.numU * u, pad = D.padU * u;
    const rowW = (prefix ? preW + gap : 0) + numW + (unit ? gap + unitW : 0);
    const w = Math.max((o.minW ?? 0) * u, pad * 2 + Math.max(rowW, headW, footW)), headH = header ? D.headU * u * 1.25 : 0, footH = footer ? D.footU * u * 1.35 : 0, numH = D.numU * u * 0.98;
    const h = pad * 0.8 + headH + numH + footH + pad * 0.8;
    const K = o.scale ?? 1, wS = w * K, hS = h * K;
    const cx = (o.right != null ? o.right - wS / u / 2 : (o.x ?? 540)) * u, cy = (o.top != null ? o.top + hS / u / 2 : (o.y ?? 385)) * u;
    return (L = { K, u, fNum, fUnit, fHead, fFoot, numW, unitW, preW, headW, footW, gap, pad, rowW, w, h, headH, footH, numH, cx, cy, box: { x: cx - wS / 2, y: cy - hS / 2, w: wS, h: hS } });
  };
  const alphaAt = (T) => (T < t0 || T >= t1 ? 0 : clamp((T - t0) / 0.083) * clamp((t1 - T) / 0.083));
  const scaleAt = (T) => { const a = 0.94 + 0.06 * clamp((T - t0) / 0.083) - 0.06 * (1 - clamp((t1 - T) / 0.083)); const k = T - lockAt; const pop = k >= 0 && k <= 0.2 ? 0.06 * Math.sin(Math.PI * k / 0.2) : 0; return a + pop; };
  const c = {
    id: o.id || 'stat_card', header, footer, prefix, unit, from, to, dec,
    valueAt: (T) => Math.round(value(T) * q) / q,
    text: (T) => [header, `${prefix ? prefix + ' ' : ''}${fmtDE(c.valueAt(T), dec)}${unit ? ' ' + unit : ''}`, footer].filter(Boolean).join(' '),
    draw(g, T, ctx) {
      const a = alphaAt(T); if (a <= 0.002) return;
      const u = ctx.format.u, Ly = layout(g, u), s = scaleAt(T);
      // phóng (vào + lò xo chốt) quanh MÉP TRÊN giữa thẻ → mép trên không bao giờ lấn lên vùng chết y < 288
      g.save(); g.globalAlpha *= a; g.translate(Ly.cx, Ly.cy - Ly.h * Ly.K / 2); g.scale(s * Ly.K, s * Ly.K); g.translate(0, Ly.h / 2);
      g.fillStyle = 'rgba(11,18,32,0.88)'; rrect(g, -Ly.w / 2, -Ly.h / 2, Ly.w, Ly.h, D.radU * u); g.fill();
      g.lineWidth = 2 * u; g.strokeStyle = 'rgba(159,230,255,0.35)'; g.stroke();
      const x0 = -Ly.w / 2 + Ly.pad, inner = Ly.w - Ly.pad * 2; let y = -Ly.h / 2 + Ly.pad * 0.8;
      g.textBaseline = 'alphabetic'; g.letterSpacing = '0px';
      if (header) { g.font = Ly.fHead; g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.fillText(header, 0, y + D.headU * u * 0.92); y += Ly.headH; }
      const base = y + D.numU * u * 0.76, rx = x0 + (inner - Ly.rowW) / 2;
      let xx = rx;
      if (prefix) { g.font = Ly.fUnit; g.fillStyle = PAL.info; g.textAlign = 'left'; g.fillText(prefix, xx, base); xx += Ly.preW + Ly.gap; }
      g.font = Ly.fNum; g.fillStyle = PAL.key; g.textAlign = 'right'; g.fillText(fmtDE(c.valueAt(T), dec), xx + Ly.numW, base); xx += Ly.numW;
      if (unit) { g.font = Ly.fUnit; g.fillStyle = PAL.info; g.textAlign = 'left'; g.fillText(unit, xx + Ly.gap, base); }
      y += Ly.numH;
      if (footer) { g.font = Ly.fFoot; g.fillStyle = PAL.info; g.textAlign = 'center'; g.fillText(footer, 0, y + D.footU * u * 1.0); }
      g.restore();
    },
    boxes(T, ctx) {
      if (alphaAt(T) <= 0.002) return [];
      if (!L || L.u !== ctx.format.u) layout(makeCanvas(8, 8).g, ctx.format.u);
      const s = Math.max(1, scaleAt(T)), b = L.box, w = b.w * s, h = b.h * s;
      return [{ id: c.id, text: c.text(T), kind: 'counter', group: o.group || c.id, x: L.cx - w / 2, y: b.y, w, h }];
    },
    box() { return L ? { ...L.box } : null; },
  };
  return c;
}
/**
 * createNote({ id, lines: [dòng1, dòng2?], x, y (tâm px khung 1080) | box: [x0, y0, x1, y1], key = 'info'|'key'|'warn', t0, t1 })
 *  nhãn thẻ kiểu labels của kit (rgba(11,18,32,.90), bo 14, vạch trái 6 màu key) — dòng 1 Archivo 700 wdth 88 40u trắng,
 *  dòng 2 32u #9FE6FF. Co chữ (≥ 85 %) cho vừa hộp. Hộp kind 'label' (MỘT phần tử). Dùng cho nhãn „Simulation, 2-mm-Stahl / …" (S12).
 */
export function createNote(o = {}) {
  const lines = (o.lines || []).filter(Boolean), keyC = { info: PAL.info, key: PAL.key, warn: PAL.warn }[o.key || 'info'] || o.key;
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity;
  const alphaAt = (T) => (T < t0 || T >= t1 ? 0 : clamp((T - t0) / 0.15) * clamp((t1 - T) / 0.12));
  let L = null;
  const layout = (g, u) => {
    if (L && L.u === u) return L;
    const pad = 22 * u, bar = 6 * u;
    const want = o.box ? (o.box[2] - o.box[0]) * u : null;
    let k = 1, w1, w2;
    for (let it = 0; it < 8; it++) {
      g.save(); g.font = `700 ${40 * k * u}px KitArchivoL_w88, Archivo, sans-serif`; w1 = g.measureText(lines[0] || '').width;
      g.font = `700 ${32 * k * u}px KitArchivoL_w88, Archivo, sans-serif`; w2 = lines[1] ? g.measureText(lines[1]).width : 0; g.restore();
      const need = Math.max(w1, w2) + pad * 2 + bar;
      if (!want || need <= want || k <= 0.85) break; k = Math.max(0.85, k * want / need);
    }
    const w = want ?? Math.max(w1, w2) + pad * 2 + bar, h = o.box ? (o.box[3] - o.box[1]) * u : (lines[1] ? 104 : 66) * u;
    const cx = o.box ? (o.box[0] + o.box[2]) / 2 * u : (o.x ?? 540) * u, cy = o.box ? (o.box[1] + o.box[3]) / 2 * u : (o.y ?? 350) * u;
    return (L = { u, k, w, h, cx, cy, pad, bar, box: { x: cx - w / 2, y: cy - h / 2, w, h } });
  };
  const note = {
    id: o.id || 'note', lines,
    draw(g, T, ctx) {
      const a = alphaAt(T); if (a <= 0.002) return;
      const u = ctx.format.u, Ly = layout(g, u);
      g.save(); g.globalAlpha *= a; g.translate(Ly.cx, Ly.cy);
      g.fillStyle = 'rgba(11,18,32,0.90)'; rrect(g, -Ly.w / 2, -Ly.h / 2, Ly.w, Ly.h, 14 * u); g.fill();
      g.fillStyle = keyC; g.fillRect(-Ly.w / 2, -Ly.h / 2 + 10 * u, Ly.bar, Ly.h - 20 * u);
      g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.letterSpacing = '0px';
      const x = -Ly.w / 2 + Ly.bar + Ly.pad;
      if (lines[1]) {
        g.font = `700 ${40 * Ly.k * u}px KitArchivoL_w88, Archivo, sans-serif`; g.fillStyle = '#FFFFFF'; g.fillText(lines[0], x, -Ly.h / 2 + Ly.h * 0.43);
        g.font = `700 ${32 * Ly.k * u}px KitArchivoL_w88, Archivo, sans-serif`; g.fillStyle = PAL.info; g.fillText(lines[1], x, -Ly.h / 2 + Ly.h * 0.80);
      } else { g.font = `700 ${40 * Ly.k * u}px KitArchivoL_w88, Archivo, sans-serif`; g.fillStyle = '#FFFFFF'; g.fillText(lines[0], x, 14 * u); }
      g.restore();
    },
    boxes(T, ctx) {
      if (alphaAt(T) <= 0.002) return [];
      if (!L || L.u !== ctx.format.u) layout(makeCanvas(8, 8).g, ctx.format.u);
      return [{ id: note.id, text: lines.join(' / '), kind: 'label', group: note.id, x: L.box.x, y: L.box.y, w: L.box.w, h: L.box.h }];
    },
  };
  return note;
}

// ======================================================================================================================
// BA SÂN KHẤU
// ======================================================================================================================
/**
 * await createSectionStage(ctx, { shards = true, gauge = true }) → st  (MẶT CẮT, 1 u = 1 mm; S01, S12, S14b)
 *  st.section (createSection) · st.bullet (createBullet scale 1, gốc ở MŨI) · st.gauge · st.shards (tR = S12.tR, tS = BEATS.splitter)
 *  st.set({ k, tipX, mushroom, spin, gauge: [k, alpha], tau }) đặt toàn bộ · st.anchors() (bullet_tip, plate_front, plate_back, cut_face)
 *  st.physics(tWin) → config.physics (intentional_embed đạn ↔ tấm thép trong tWin) · st.subject (hộp cho M5)
 */
export async function createSectionStage(ctx, o = {}) {
  const section = await createSection(ctx); ctx.scene.add(section.group);
  const bullet = await createBullet(ctx, { scale: 1, origin: 'tip', unit: 'mm', name: 'dan_9mm' }); ctx.scene.add(bullet.group);
  const gauge = o.gauge === false ? null : createGauge(ctx); if (gauge) ctx.scene.add(gauge.group);
  const shards = o.shards === false ? null : await createShards(ctx, {}); if (shards) ctx.scene.add(shards.group);
  const st = {
    section, bullet, gauge, shards, subject: { center: [0, 0, -6], size: [30, 20, 14] },
    set({ k, tipX, mushroom, spin, gaugeK, gaugeAlpha, tau } = {}) {
      if (mushroom != null) bullet.setMushroom(mushroom);
      if (tipX != null) bullet.group.position.set(tipX, 0, 0);
      if (k != null) section.setTear(k, { tipX: bullet.group.position.x, m: mushroom ?? 0 });
      if (spin != null) bullet.setSpin(spin);
      if (gauge && gaugeAlpha != null) gauge.set(gaugeK ?? 1, gaugeAlpha);
      if (shards && tau != null) shards.update(tau);
      const an = bullet.anchors(); section.setReflect(an.bullet_base, an.bullet_tip, BULLET.r);
    },
    anchors() { return { ...bullet.anchors(), ...section.anchors() }; },
    physics(tWin = [S12.tC - 0.05, BEATS.s13]) {
      return physicsConfig('section', [
        { name: 'dan_9mm', object: bullet.group, role: 'solid', support: 'none' },
        { name: 'tam_thep', object: section.group, role: 'solid', support: 'fixed' },
      ], [{ a: 'dan_9mm', b: 'tam_thep', type: 'intentional_embed', timeWindow: tWin }]);
    },
  };
  return st;
}
/**
 * await createStandStage(ctx, { era = 'blank15' | 'spaet16' | null, mail = false, footprint = true }) → st  (GIÁ, 1 u = 1 cm)
 *  st.bust (manocanh + trụ + đế) · st.cuirass (gắn vào st.bust.mount → lắc cùng) · st.footprint · st.mail (shape bust nếu mail: true)
 *  st.standBullet(cam = STAND_CAM) → { tip, dir } vị trí mũi đạn ×4 treo (khung ≈ (300, 810) ở STAND_CAM) và hướng chĩa vào hit
 *  st.anchors() (hit, hit_n) · st.physics(relations) — resting_on giáp ↔ manocanh có sẵn
 */
export async function createStandStage(ctx, o = {}) {
  const bust = await createBust(ctx); ctx.scene.add(bust.group);
  const era = o.era === undefined ? 'blank15' : o.era;
  const cuirass = era ? await createCuirass(ctx, { era }) : null; if (cuirass) bust.mount.add(cuirass.group);
  const footprint = cuirass && o.footprint !== false ? createFootprint(ctx, cuirass) : null;
  const mail = o.mail ? await createMail(ctx, { shape: 'bust', bust }) : null; if (mail) bust.mount.add(mail.group);
  const st = {
    bust, cuirass, footprint, mail, subject: STAND_SUBJECT,
    standBullet(cam = STAND_CAM, px = [300, 810]) {
      const h = cuirass.anchors().hit, d = camProject(cam, h)[2];
      const tip = camUnproject(cam, px[0], px[1], d);
      return { tip, dir: h.clone().sub(tip).normalize(), dist: h.distanceTo(tip) };
    },
    anchors() { return cuirass ? cuirass.anchors() : {}; },
    physics(objects = [], relations = []) {
      // giáp / áo xích gắn cứng vào manocanh (mount) — support 'fixed': cách mặt manocanh 0,8–1,1 cm theo thiết kế, resting_on báo FLOATING
      const base = [{ name: 'manocanh', object: bust.torso, role: 'solid', support: 'fixed' }];
      const rel = [];
      if (cuirass) base.push({ name: 'giap', object: cuirass.outer, role: 'solid', support: 'fixed' });
      if (mail) base.push({ name: 'ao_xich', object: mail.mesh, role: 'solid', support: 'fixed' });
      return physicsConfig('stand', base.concat(objects), rel.concat(relations));
    },
  };
  return st;
}
/**
 * await createFlightStage(ctx, { muzzle = true, lines = true, ring = true }) → st  (BAY, 1 u = 1 mm; S09, S10)
 *  Đạn ×1 đứng yên ở gốc (gốc = TÂM đạn), thế giới trôi về −x: st.bullet · st.muzzle (nòng hiện đại, đặt st.muzzle.group.position.x)
 *  st.lines (createSpeedLines) · st.area (createAreaRing, đặt sẵn ở chỗ to nhất: x = −7,75 + 6,5 = −1,25)
 */
export async function createFlightStage(ctx, o = {}) {
  const bullet = await createBullet(ctx, { scale: 1, origin: 'center', unit: 'mm', name: 'dan_9mm' }); ctx.scene.add(bullet.group);
  const muzzle = o.muzzle === false ? null : await createMuzzle(ctx); if (muzzle) ctx.scene.add(muzzle.group);
  const lines = o.lines === false ? null : createSpeedLines(ctx); if (lines) ctx.scene.add(lines.mesh);
  const area = o.ring === false ? null : createAreaRing(ctx); if (area) { area.group.position.x = -BULLET.len / 2 + BULLET.body; ctx.scene.add(area.group); }
  return { bullet, muzzle, lines, area, subject: { center: [0, 0, 0], size: [15.5, 9, 9] },
    anchors() { return bullet.anchors(); },
    physics(objects = [], relations = []) { return physicsConfig('flight', [{ name: 'dan_9mm', object: bullet.group, role: 'solid', support: 'none' }].concat(objects), relations); } };
}
