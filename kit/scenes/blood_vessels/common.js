// blood_vessels / common.js — TÀI SẢN DÙNG CHUNG DUY NHẤT của video 03 "Blood Vessels" (Wie lang sind deine Blutgefäße?).
// Hợp đồng cho người dựng shot: kit/scenes/blood_vessels/CONTRACT.md. Kế hoạch: videos/03_blood_vessels/02_dao_dien_hinh/KE_HOACH_CHI_TIET.md.
// Tất định: ngẫu nhiên chỉ qua H(seed, i, j); mọi chuyển động là hàm của giây phim T = filmT(ctx, t).
// LUẬT MỘT NGUỒN: shot KHÔNG tự dựng lại bất kỳ tài sản nào dưới đây; thiếu gì → ghi vào báo cáo, lead thêm vào đây.
//
//   PAL, BEATS, F_PULSE, filmT, LOOK(kind)     bảng màu, mốc giây (giọng v3), tần số nhịp, giờ phim, cấu hình look/post (mục 3)
//   loadFacts / factValue / factRange / fmtDE   sổ số liệu projects/blood_vessels/facts.json, số kiểu Đức „13.200"
//   nanGuard / guardScene                       chặn điểm ảnh NaN/Inf (bài học video 02)
//   createThread        2.1  sợi chỉ mạch (drawRange theo chiều dài cung, đầu sợi phát sáng, vệt)
//   createHandRig       2.2  bàn tay + mạch nhìn xuyên da + nhịp + rút cạn; HAND_CAM / HAND_SHOT (S01 khung 0 = S11 khung cuối)
//   createKmCounter     2.3  thẻ đếm kiểu Đức (lớp 2D, header/footer/prefix, hộp chữ kind 'counter')
//   createPitch         2.4  sân Bundesliga 105 × 68
//   createArmSection    2.5  khối da–cơ, 2 mạng mạch, lộ theo cấp
//   createGermanyMap    2.6  bản đồ Đức (Natural Earth), Alpen, mạng Autobahn lan từ Berlin, Fernsehturm, cuộn chỉ
//   createGlobe, GC     2.7  địa cầu (Natural Earth), miếng dán Đức, cung lớn từ Berlin, hạt, vạch „Hälfte", vòng thước
//   createMuscleSection 2.8  mặt cắt cơ, ô 1 mm² (324 sợi, 350 mao mạch), tóc 70 µm, mao mạch chính
//   createCylinder      2.9  ống đong 5 lít + máu
//   createCircuit       2.10 tim + sơ đồ 5 nhánh song song + sóng máu
import * as THREE from 'three';
import { hash01, clamp, makeCanvas } from '../../core/util.js';
import { tube, lathe } from '../../anatomy/geo.js';
import { createSoft } from '../../materials/soft.js';
import { createTrail } from '../../fx/trails.js';
import { glassMaterial } from '../../materials/liquid.js';
import { LAND_50M, DEU_50M } from './assets/geo_data.js';

export const D2R = Math.PI / 180;
export const sm = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
export const ss = (a, b, x) => sm((x - a) / (b - a));
export const H = (seed, i, j = 0) => hash01(seed, i, j);
export const lerp = (a, b, k) => a + (b - a) * k;
const V3 = (p) => (p && p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2]));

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
  thread: '#E0222E', threadHi: '#FF8A80',
  artery: '#D4202B', vein: '#7A2A55', capillary: '#FF3B30',
  blood: '#B3121E', bloodRim: '#E0222E',
  skinLight: '#EDB194', skinMid: '#D08A6C', skinDark: '#8E4F3A',
  epidermis: '#F7B9AE', dermis: '#D9574C', fat: '#E89A3C', muscle: '#C4474B', muscleGap: '#F3C9BC', hair: '#4A3426',   // DUYET_NHAP_1 mục 1–2: khe sáng kiểu lát cắt mô học, tóc nâu ấm hơn
  grassA: '#4FB24A', grassB: '#3E9A3D', line: '#F4F8F2', pitchSide: '#6B4A2F',
  germany: '#EFE6D2', neighbors: '#D5E6F2', road: '#9AA3A6', alps: '#B9C4CC', snow: '#F4F8FB',
  concrete: '#D9D6CF', steelBall: '#B9C4CC', window: '#2A3440', antennaW: '#F4F4F2', wood: '#C9A26B',
  sea: '#1565B8', seaDeep: '#0F4F96', land: '#EADFC6', coast: '#F7F1DE', ice: '#F4F8FB', atmo: '#BFE6FF', decal: '#F6EEDC',
  heart: '#B3262E', bgCenter: '#BFEBFF', bgBody: '#5BB6F2', bgCorner: '#1F7FCC',
  key: '#FDE047', warn: '#FB7185', info: '#9FE6FF', ink: '#0B1220',
});

// ---------------- mốc giây PHIM (giọng v3: projects/blood_vessels/voice/voice.json, 37,017 s) ----------------
// In lại 08/12/2026 từ mốc TỪ (faster-whisper) của voice.json; chỗ một từ đứng ngay sau khoảng lặng thì lấy mép tiếng thật
// (silencedetect −40 dB) vì mốc whisper sớm 0,1–0,15 s ở đó: falsch, zehnmal, kontinente, pumpt, jetzt; meter105 / durch = mép
// cuối tiếng. Ranh shot (s02…s11) = giữa khoảng lặng giữa hai câu (s04: khoảng lặng ở dấu „–" 9,27–9,44 của câu 3).
// T = 37,10 s (2226 khung): giọng 37,017 s + đuôi, F_PULSE = 45 / T → pha nhịp ở T trùng pha ở 0 (vòng lặp).
// Cảnh KHÔNG ghi cứng giây phim: luôn đọc BEATS (sửa ở đây → mọi shot theo; shot import file này sẽ chụp lại).
export const BEATS = Object.freeze({
  blutgefaesse: 1.02,  // đầu „Blutgefäße"
  heraus: 1.88,        // đầu „wenn du sie alle herausziehst"
  s02: 3.35,           // ranh S01/S02 (lặng 3,22–3,49)
  meter105: 6.17,      // CUỐI từ „Meter" câu 2
  falsch: 6.42,        // đầu „Falsch." (sau lặng 6,17–6,42)
  s03: 7.44,           // ranh S02/S03 (lặng 7,18–7,71)
  milliarden: 8.255,   // đầu „Milliarden"
  s04: 9.35,           // ranh S03/S04: lặng ở „–" 9,27–9,44; „pro Quadratmillimeter" bắt đầu 9,44
  hunderte: 10.97,     // đầu „Hunderte"
  zehnmal: 12.21,      // đầu „zehnmal dünner" (sau lặng 12,02–12,21)
  s05: 13.63,          // ranh S04/S05 (lặng 13,51–13,75)
  spulen: 15.58,       // đầu „spulen alles ab"
  s06: 16.47,          // ranh S05/S06 (lặng 16,35–16,59; cùng cảnh, đổi cú máy)
  nach: 16.6,          // đầu câu 5
  autobahnen: 19.595,  // ĐẦU từ „Autobahnen"
  hinterDir: 20.055,   // đầu „hinter dir"
  s07: 20.62,          // ranh S06/S07 (lặng 20,50–20,73)
  kontinente: 21.88,   // đầu „über Kontinente" (sau lặng 21,74–21,88)
  s08: 23.34,          // ranh S07/S08 (lặng 23,21–23,47; cùng cảnh)
  amEnde: 23.475,      // đầu „Am Ende:"
  geschaetzt: 24.045,  // đầu „geschätzt"
  km19: 26.215,        // CUỐI từ „Kilometer" câu 7
  fastHalb: 26.215,    // đầu „fast halb"
  s09: 27.55,          // ranh S08/S09 (lặng 27,42–27,68)
  s10: 28.94,          // ranh S09/S10 (lặng 28,82–29,07)
  parallel: 29.77,     // đầu „parallel"
  pumpt: 30.9,         // đầu „pumpt dein Herz" (sau lặng 30,80–30,90)
  durch: 33.36,        // CUỐI từ „durch"
  s11: 33.63,          // ranh S10/S11 (lặng 33,36–33,90)
  sechzig: 33.905,     // đầu „Sechzig"
  jetzt: 35.13,        // đầu „Genau jetzt" (sau lặng 34,90–35,13)
  T: 37.1,             // hết phim
});
export const F_PULSE = Math.round(1.2 * BEATS.T) / BEATS.T;   // 45 nhịp / 37,10 s = 1,2129 Hz
/** ranh shot theo thứ tự S01…S11: [t0, t1] */
export const SHOT_BOUNDS = Object.freeze([0, BEATS.s02, BEATS.s03, BEATS.s04, BEATS.s05, BEATS.s06, BEATS.s07, BEATS.s08, BEATS.s09, BEATS.s10, BEATS.s11, BEATS.T]);

/** giây phim của khung: params.t0 (build_project ghi vào mọi shot) rồi entry.start */
export function filmT(ctx, t) { return (ctx.params?.t0 ?? ctx.entry?.start ?? 0) + t; }

// ---------------- look / post (mục 3) ----------------
// Rig studio_soft của kit đã cho key:fill ≈ 8:1 và key ấm #FFF2E2 / hemi #E2F1FF–#A77C64 / rim #74D0FF → không ghi đè cường độ;
// chỉ đặt hướng key theo kế hoạch (cao 40°, lệch trái 35° so với trục máy), rim 2,2, exposure / AO / bloom / grain theo shot.
const keyDir = (elev = 40, left = 35) => [-Math.sin(left * D2R) * Math.cos(elev * D2R), Math.sin(elev * D2R), Math.cos(left * D2R) * Math.cos(elev * D2R)];
const LOOK_KINDS = {
  hand:     { unitScale: 0.01, exposure: 1.0, ao: 0.9, floor: false },
  pitch:    { unitScale: 1, exposure: 1.05, keyElev: 55, ao: 0.8, floorY: -2, sss: false },
  tissue:   { unitScale: 1, exposure: 0.95, bloom: { strength: 0.35, threshold: 0.85 }, ao: 0.9, preset: 'macro_wet' },
  muscle:   { unitScale: 0.02, exposure: 0.95, bloom: { strength: 0.35, threshold: 0.85 }, ao: 0.6, sss: false },
  map:      { unitScale: 1, exposure: 1.05, ao: 0.5, floorY: -0.1, sss: false },
  globe:    { unitScale: 1, exposure: 1.0, ao: 0.4, bloom: { strength: 0.25 }, floor: false, sss: false },
  cylinder: { unitScale: 0.01, exposure: 1.0, ao: 0.8, sss: false },
  circuit:  { unitScale: 0.01, exposure: 1.0, bloom: { strength: 0.35, threshold: 0.8 }, ao: 0.6, floor: false, sss: false },
};
/** LOOK(kind, { subject:{center,radius}, look:{…}, post:{…} }) → { look, post } cho `export const config = { ...LOOK('map'), camera, … }` */
export function LOOK(kind, o = {}) {
  const k = LOOK_KINDS[kind] || LOOK_KINDS.hand;
  const look = { preset: k.preset || 'studio_soft', unitScale: k.unitScale, exposure: k.exposure, key: { dirCam: keyDir(k.keyElev ?? 40, 35) }, rim: { intensity: 2.2 } };
  if (k.floor === false) look.backdrop = { floor: false };
  else if (k.floorY != null) look.backdrop = { floor: true, floorY: k.floorY };
  if (o.subject) look.subject = o.subject;
  const post = { ao: { intensity: k.ao ?? 1 }, grain: 0.008 };
  if (k.bloom) post.bloom = { ...k.bloom }; else post.bloom = { strength: 0.3 };
  if (k.sss === false) post.sss = false;   // SSS màn hình của kit nhoè theo cỡ chủ thể — tắt ở cảnh không có da
  return { look: { ...look, ...(o.look || {}) }, post: { ...post, ...(o.post || {}) } };
}

// ---------------- sổ số liệu ----------------
const FACTS_URL = new URL('../../../projects/blood_vessels/facts.json', import.meta.url).href;
/** await loadFacts(ctx) → { F01: {…}, … } (projects/blood_vessels/facts.json, giữ ở ctx.state.facts) */
// Số của thẻ đếm: Archivo 800 wdth 100 tnum (DUYET 2.4) — glyph „1" của Space Grotesk (font biến thiên, đường bao chồng) bị Chrome tô thủng
// một khe chéo ở chỗ cờ nối thân; tô + viền vẫn còn vệt. Nạp một lần (FontFace, file font của kit), loadFacts tự gọi.
const NUM_FONT = 'BvArchivoNum';
let _numFont = null;
export function loadCounterFont() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return Promise.resolve();
  if (!_numFont) _numFont = (async () => { const f = new FontFace(NUM_FONT, `url("${new URL('../../text/fonts/Archivo/Archivo[wdth,wght].ttf', import.meta.url).href}")`, { weight: '800', stretch: '100%', featureSettings: '"tnum" 1' });
    await f.load(); document.fonts.add(f); })();
  return _numFont;
}
export async function loadFacts(ctx) {
  await loadCounterFont();
  if (ctx.state.facts) return ctx.state.facts;
  const j = await ctx.assets.json(FACTS_URL);
  const map = {}; for (const f of j.facts || j) map[f.id] = f;
  ctx.state.facts = map;
  return map;
}
export function factValue(facts, id) {
  const f = facts[id]; if (!f || f.value == null) throw new Error(`[blood_vessels] facts.json thiếu ${id}.value`);
  if (f.status === 'unverified') throw new Error(`[blood_vessels] ${id} là unverified — không được lên hình`);
  return Number(f.value);
}
/** khoảng „9.000-19.000" ghi trong unit / claim của fact → [9000, 19000] */
export function factRange(facts, id) {
  const f = facts[id]; if (!f) throw new Error(`[blood_vessels] facts.json thiếu ${id}`);
  for (const s of [f.unit, f.claim, f.note]) {
    const m = String(s || '').match(/(\d{1,3}(?:\.\d{3})+|\d+)\s*[-–]\s*(\d{1,3}(?:\.\d{3})+|\d+)/);
    if (m) return [Number(m[1].replace(/\./g, '')), Number(m[2].replace(/\./g, ''))];
  }
  throw new Error(`[blood_vessels] ${id}: không thấy khoảng a–b`);
}
/** số nguyên kiểu Đức: ≥ 10.000 nhóm nghìn bằng dấu chấm („13.200"); < 10.000 không nhóm („105"). Không dùng U+202F. */
export function fmtDE(n, minGroup = 10000) {
  const i = Math.round(n), s = String(Math.abs(i));
  return (i < 0 ? '−' : '') + (Math.abs(i) >= minGroup ? s.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : s);
}
/** quy đổi km → góc cung trên Trái Đất (độ), chu vi = F09 */
export const kmToDeg = (km, facts) => (km / factValue(facts, 'F09')) * 360;

// ---------------- chặn NaN ----------------
/** vá vật liệu: điểm ảnh NaN/Inf → màu trung tính (không lan qua DOF/bloom thành ô đen). Gọi nhiều lần vô hại. */
export function nanGuard(m) {
  if (!m || m.userData?.nanGuard || m.isShaderMaterial || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshBasicMaterial)) return m;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, `  if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) gl_FragColor = vec4(0.55, 0.12, 0.10, 1.0);
}`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|nan';
  m.userData.nanGuard = true; m.needsUpdate = true;
  return m;
}
/** vá mọi vật liệu đang có trong cảnh — gọi CUỐI setup của mọi shot */
export function guardScene(ctx) { ctx.scene.traverse((o) => { if (o.isMesh || o.isInstancedMesh) for (const mt of [].concat(o.material)) nanGuard(mt); }); }
/** ẩn instance: KHÔNG dùng scale 0 (ma trận pháp tuyến suy biến → NaN) — dời xa + thu 1e-4 */
export const HIDDEN = new THREE.Matrix4().compose(new THREE.Vector3(0, -1e4, 0), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));
const _M4 = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _V = new THREE.Vector3(), _S = new THREE.Vector3();
const _V2 = new THREE.Vector3(), _C1 = new THREE.Color();
const tag = (o, ...k) => { for (const x of k) o.userData[x] = true; return o; };

async function softOf(ctx) { if (!ctx.state.soft) ctx.state.soft = await createSoft(ctx); return ctx.state.soft; }

// ======================================================================================================================
// 2.1 SỢI CHỈ MẠCH
// ======================================================================================================================
/** vật liệu sợi chỉ: #E0222E bóng ướt, clearcoat 0,6, emissive 0,12 (không chìm trong bóng), sss 0,4 */
export function threadMaterial(o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: PAL.thread, roughness: 0.22, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.15,
    emissive: new THREE.Color(o.emissiveColor || PAL.thread), emissiveIntensity: o.emissive ?? 0.12 });
  m.userData.sss = 0.4;
  return m;
}

/**
 * createThread(ctx, { points, radius, closed, name, tip = true, bloomTip = true, material, maxSegments }) → thread
 *  Ống Catmull-Rom (centripetal) 12 cạnh, phân đoạn dọc ≤ 0,5 × bán kính, vẽ dần theo CHIỀU DÀI CUNG.
 *  thread.setProgress(p ∈ [0,1])  · thread.pointAt(p) / tangentAt(p) (Vector3 hệ cha) · thread.length · thread.tipPos
 *  thread.group (thêm vào cảnh/nhóm cha) · thread.mesh · thread.tip (đầu sợi: cầu phát sáng r 1,6 × bán kính, #FF8A80, emissive 1,2)
 *  thread.makeTrail(ctx, pOfT, { minSpeed }) → fx trail (0,10 s, alpha 0,5, màu sợi) bám đầu sợi; shot tự add + update(T).
 */
export function createThread(ctx, o = {}) {
  const r = o.radius ?? 0.05, pts = (o.points || []).map(V3);
  if (pts.length < 2) throw new Error('[createThread] cần ≥ 2 điểm');
  const curve = new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal', 0.5);
  const L = curve.getLength();
  const segs = Math.round(clamp(Math.ceil(L / (0.5 * r)), 24, o.maxSegments ?? 2400));
  const sp = curve.getSpacedPoints(segs);
  const RAD = 12;
  const geo = tube(sp, r, { segments: segs, radial: RAD });
  const mat = o.material || threadMaterial(o);
  const mesh = new THREE.Mesh(geo, mat); mesh.name = o.name || 'soi_chi'; mesh.castShadow = o.castShadow ?? true; mesh.receiveShadow = true;
  mesh.userData.sss = 0.4; mesh.userData.sssWorld = r * 0.5; mesh.frustumCulled = false;   // bề rộng tán xạ tuyệt đối theo bán kính sợi (không nhoè theo cỡ chủ thể)
  const group = new THREE.Group(); group.name = mesh.name + '_nhom'; group.add(mesh);
  const tip = new THREE.Group(); tip.name = mesh.name + '_dau';
  if (o.tip !== false) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); cap.castShadow = mesh.castShadow; tip.add(cap);
    const glowM = new THREE.MeshStandardMaterial({ color: PAL.threadHi, emissive: new THREE.Color(PAL.threadHi), emissiveIntensity: 1.2, roughness: 0.3 });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(r * 1.6, 20, 14), glowM); glow.name = mesh.name + '_dau_sang'; tip.add(glow);
    if (o.bloomTip !== false && ctx.look?.markBloom) ctx.look.markBloom(glow);
    tag(glow, 'camIgnore');
  }
  group.add(tip);
  const ringIdx = RAD * 6, nr = segs + 7;
  const thread = {
    group, mesh, tip, curve, length: L, radius: r, segments: segs, material: mat, progress: 1, tipPos: new THREE.Vector3(),
    pointAt(p, out = new THREE.Vector3()) { return curve.getPointAt(clamp(p), out); },
    tangentAt(p, out = new THREE.Vector3()) { return curve.getTangentAt(clamp(p), out); },
    setProgress(p) {
      p = clamp(p); this.progress = p;
      const vis = p > 1e-4; mesh.visible = vis; tip.visible = vis && o.tip !== false;
      if (!vis) return;
      const ib = p >= 1 ? nr - 1 : 3 + Math.max(1, Math.round(p * segs));
      geo.setDrawRange(0, ib * ringIdx);
      curve.getPointAt(p, this.tipPos); tip.position.copy(this.tipPos);
    },
    makeTrail(c, pOfT, t = {}) {
      return createTrail(c, { path: (tt) => this.group.localToWorld(curve.getPointAt(clamp(pOfT(tt)), new THREE.Vector3())), length: 0.10, alpha: 0.5,
        color: PAL.thread, head: PAL.threadHi, width: r * 1.4, minSpeed: t.minSpeed, fullSpeed: t.fullSpeed, name: mesh.name + '_vet', ...t });
    },
  };
  thread.setProgress(o.progress ?? 1);
  return thread;
}

// ======================================================================================================================
// 2.2 BÀN TAY + MẠCH XUYÊN DA (S01, S11)
// ======================================================================================================================
// 1 u = 1 cm. Tay phải dựng đứng: cổ tay ở gốc, ngón lên +y, lòng bàn tay nhìn +z.
export const HAND_SUBJECT = Object.freeze({ center: [0, 9.5, 0], size: [10, 19, 3] });
export const HAND_CAM = Object.freeze({ fill: 0.47, azim: 12, elev: 6, frameY: 830, fStop: 5.6, fov: 30 });
/** cú máy giữ đúng HAND_CAM (S01 0–0,30 s; S11 khung cuối): params.camera = HAND_SHOT({ t0, t1 }) */
export function HAND_SHOT(o = {}) {
  const pose = { fill: HAND_CAM.fill, azim: HAND_CAM.azim, elev: HAND_CAM.elev, frameY: HAND_CAM.frameY };
  return { preset: 'custom', target: [...HAND_SUBJECT.center], subject: { ...HAND_SUBJECT }, from: pose, to: pose, fStop: HAND_CAM.fStop, focus: 'surface', drift: 0, ...o };
}
const VESSEL_VS = /* glsl */`
  attribute float aPath; attribute float aWrist; attribute float aKind;
  varying float vPath; varying float vWrist; varying float vKind; varying vec3 vN; varying vec3 vV; varying float vWy;
  uniform float uPull;
  void main(){
    vec4 wp = modelMatrix * vec4(position, 1.0); vWy = wp.y;
    vec4 mv = viewMatrix * wp;
    vec3 toCam = normalize(-mv.xyz);
    mv.xyz += toCam * uPull;
    vN = normalize(normalMatrix * normal); vV = toCam;
    vPath = aPath; vWrist = aWrist; vKind = aKind;
    gl_Position = projectionMatrix * mv;
  }`;
const VESSEL_FS = /* glsl */`
  uniform vec3 uArt, uVein, uSkin, uL, uEdgeC; uniform float uDrain, uBase, uGlow, uT, uF, uSpeed, uWaveW, uAmp, uX0, uXA, uFill0, uFill, uOpacity, uLight, uEmis, uFadeY0, uFadeY1;
  varying float vPath; varying float vWrist; varying float vKind; varying vec3 vN; varying vec3 vV; varying float vWy;
  void main(){
    float cutAt = 1.0 - uDrain;
    if (uDrain > 0.0005 && vPath > cutAt) discard;
    vec3 n = normalize(vN);
    float fr = clamp(abs(dot(n, normalize(vV))), 0.0, 1.0);
    float a = uOpacity * mix(0.25, 1.0, smoothstep(0.05, 0.9, fr)) * smoothstep(uFadeY0, uFadeY1, vWy);
    vec3 base = mix(mix(uArt, uVein, vKind), uSkin, mix(0.25, 0.10, vKind));   // tĩnh mạch pha da 10 % → đọc ra tím (DUYET 2.5)
    float lam = 0.62 + 0.38 * max(dot(n, uL), 0.0);
    float g = fract((uT - vWrist / uSpeed) * uF); g = g > 0.5 ? g - 1.0 : g;
    float dcm = g * uSpeed / uF;
    float pulse = exp(-pow(dcm / (0.5 * uWaveW), 2.0));
    float ex = uXA > 0.0 ? exp(-pow(((uT - uX0) * uSpeed - vWrist) / (0.5 * uWaveW), 2.0)) : 0.0;
    float fill = uFill > 0.0 ? uFill * (1.0 - smoothstep(-1.5, 0.0, vWrist - (uT - uFill0) * uSpeed)) : 0.0;
    float em = max(uBase + uAmp * pulse, fill) + uGlow + uXA * ex;
    float edge = uDrain > 0.0005 ? 1.0 - smoothstep(0.0, 0.04, cutAt - vPath) : 0.0;
    vec3 col = base * lam * uLight + base * em * uEmis + uEdgeC * edge * 0.8;
    gl_FragColor = vec4(col, clamp(a + edge * 0.2, 0.0, 1.0));
  }`;

/**
 * createHandRig(ctx, { tone, name, side = 'right' }) → rig   (async)
 *  rig.hand (createModelHand, tư thế 'open'), rig.vessels (Mesh mạch, 1 geometry, thuộc tính aPath / aWrist / aKind), rig.segments (số đoạn)
 *  rig.update(T, { drain = 0, glow = 0, wave: { t0, amp } | null, fill: { t0, level } | null }) — đặt mọi uniform theo giờ phim
 *     nền emissive 0,10, nhịp F_PULSE từ cổ tay lên đầu ngón (đỉnh 0,45, sóng rộng 3 cm, 36 cm/s; pha theo T toàn phim)
 *     wave: một sóng riêng (S01 0,35 s: amp 0,5 → đỉnh ≈ 0,6) · fill: mặt sóng phủ toàn mạng lên `level` và giữ (S01 BEATS.blutgefaesse: 0,35)
 *     drain 0 → 1: bỏ phần aPath > 1 − drain (ngón út, cổ tay trước; dồn về đầu ngón trỏ), mép cắt sáng trong dải 0,04
 *  rig.anchors() → { index_tip, index_pad, palm, wrist } (Vector3 thế giới)  · rig.indexTip / rig.indexNormal (đầu ngón trỏ + pháp tuyến đệm)
 *  rig.physics → khai config.physics
 */
export async function createHandRig(ctx, o = {}) {
  const soft = await softOf(ctx);
  const { createModelHand } = await import('../../characters/model_hand.js');
  const name = o.name || 'tay';
  // cẳng tay: đoạn nối của kit giữ ĐẶC thêm 5,5 cm sau vòm cắt, không thuôn → liền mạch, không bậc phình, không ám tím trong khung
  // (mờ dần chỉ bắt đầu ≈ y_px 1860 ở HAND_CAM, dưới đáy vùng an toàn); o.ending ghi đè
  const hand = await createModelHand(ctx, { side: o.side || 'right', soft, tone: o.tone || 'peach', name, pose: 'open', ending: o.ending || { type: 'fade', hold: 5.5, length: 6, taper: 0, ramp: 0.6 } });
  ctx.scene.add(hand.group);
  for (const m of hand.meshes) if (m.userData.mhNail) m.visible = false;   // nhìn từ gan tay: mép móng ngón cái thành đốm trắng (DUYET 2.5)
  hand.group.traverse((m) => { if (m.isMesh) m.userData.camIgnore = true; });
  hand.setPose('open');
  hand.group.position.set(0, 0, 0); hand.group.quaternion.identity(); hand.group.updateMatrixWorld(true);
  // --- hướng: cổ tay → gốc ngón giữa = +y; lòng bàn tay (−mu) = +z
  const W0 = hand.wrist(), M0 = hand.point('middle1', hand.head('middle1'));
  const hd = hand.head('hand'), dorsR = hand.axes.hand.dorsW;
  const dorsP = hand.point('hand', hd.clone().add(dorsR)).sub(hand.point('hand', hd));
  const U = M0.clone().sub(W0).normalize(), Fp = dorsP.clone().negate();
  const F = Fp.sub(U.clone().multiplyScalar(Fp.dot(U))).normalize(), X = new THREE.Vector3().crossVectors(U, F).normalize();
  const Mloc = new THREE.Matrix4().makeBasis(X, U, F);
  hand.group.quaternion.setFromRotationMatrix(Mloc).invert();
  hand.group.updateMatrixWorld(true);
  const Ww = W0.clone().applyMatrix4(hand.group.matrixWorld);
  hand.group.position.sub(Ww); hand.group.updateMatrixWorld(true);
  const toW = (p) => p.clone().applyMatrix4(hand.group.matrixWorld);

  // --- truy mặt da phía gan trong hệ REST (cùng hệ với meta khớp)
  const P = hand.skin.geometry.attributes.position, NV = P.count, vx = new Float32Array(NV * 3);
  for (let i = 0; i < NV; i++) { vx[i * 3] = P.getX(i); vx[i * 3 + 1] = P.getY(i); vx[i * 3 + 2] = P.getZ(i); }
  const AX = {};
  const axOf = (b) => {
    if (AX[b]) return AX[b];
    const ax = hand.axes[b], h = hand.head(b), S = new THREE.Vector3().crossVectors(ax.dirW, ax.dorsW).normalize();
    // bề rộng nửa (phía gan) theo tỉ lệ dọc xương: 12 lát
    const half = new Float32Array(13).fill(0.4), hp = new Float32Array(13).fill(0.4), hn = new Float32Array(13).fill(0.4), L = ax.len;
    for (let i = 0; i < NV; i++) {
      const rx = vx[i * 3] - h.x, ry = vx[i * 3 + 1] - h.y, rz = vx[i * 3 + 2] - h.z;
      const a = rx * ax.dirW.x + ry * ax.dirW.y + rz * ax.dirW.z, d = rx * ax.dorsW.x + ry * ax.dorsW.y + rz * ax.dorsW.z;
      if (a < -0.1 * L || a > 1.1 * L || d > 0.1) continue;
      const sdv = rx * S.x + ry * S.y + rz * S.z, sd = Math.abs(sdv); const k = Math.round(clamp(a / L) * 12);
      if (sd < (b === 'hand' ? 5 : 1.3)) { if (sd > half[k]) half[k] = sd; if (sdv > 0 && sdv > hp[k]) hp[k] = sdv; if (sdv < 0 && -sdv > hn[k]) hn[k] = -sdv; }
    }
    return (AX[b] = { ax, h, S, L, half, hp, hn });
  };
  // bề rộng nửa phía gan: sign > 0 → phía +S, < 0 → phía −S, 0 → max hai phía
  const halfAt = (b, s, sign = 0) => { const A = axOf(b), arr = sign > 0 ? A.hp : sign < 0 ? A.hn : A.half, f = clamp(s) * 12, i = Math.min(11, Math.floor(f)); return lerp(arr[i], arr[i + 1], f - i); };
  const hw = (s, sign = 0) => halfAt('hand', s, sign);
  /** điểm dưới da phía gan (hệ thế giới): xương b, tỉ lệ dọc s, lệch ngang lat (cm, + = phía S), lún vào trong inset cm */
  const surf = (b, s, lat, inset = 0.22) => {
    const A = axOf(b), a0 = s * A.L, wA = Math.max(0.35, 0.1 * A.L), wS = 0.3;
    let dmin = 0, hit = false;
    for (let i = 0; i < NV; i++) {
      const rx = vx[i * 3] - A.h.x, ry = vx[i * 3 + 1] - A.h.y, rz = vx[i * 3 + 2] - A.h.z;
      const a = rx * A.ax.dirW.x + ry * A.ax.dirW.y + rz * A.ax.dirW.z; if (Math.abs(a - a0) > wA) continue;
      const sd = rx * A.S.x + ry * A.S.y + rz * A.S.z; if (Math.abs(sd - lat) > wS) continue;
      const d = rx * A.ax.dorsW.x + ry * A.ax.dorsW.y + rz * A.ax.dorsW.z; if (d < dmin) { dmin = d; hit = true; }
    }
    if (!hit) dmin = -0.5;
    const pr = A.h.clone().addScaledVector(A.ax.dirW, a0).addScaledVector(A.S, lat).addScaledVector(A.ax.dorsW, dmin + inset);
    return toW(hand.point(b, pr));
  };
  // --- dựng mạng (polyline thế giới, mỗi đoạn: pts, r0, r1, kind 0 động / 1 tĩnh, parent)
  const segs = [];
  const add = (pts, r0, r1, kind, parent = -1) => { segs.push({ pts, r0, r1, kind, parent }); return segs.length - 1; };
  const path = (b, s0, s1, latF, n, inset) => { const out = []; for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n); out.push(surf(b, s, latF(s), inset)); } return out; };
  const thumbSide = Math.sign(hand.head('thumb1').clone().sub(axOf('hand').h).dot(axOf('hand').S)) || 1;
  // thân cổ tay (quay = phía ngón cái, trụ = phía ngón út), từ cẳng tay (s âm) lên giữa gan tay
  const trunkR = add(path('hand', -0.32, 0.42, (s) => thumbSide * hw(clamp(s, 0, 1), thumbSide) * 0.42, 14, 0.3), 0.13, 0.11, 0);
  const trunkU = add(path('hand', -0.32, 0.46, (s) => -thumbSide * hw(clamp(s, 0, 1), -thumbSide) * 0.5, 14, 0.3), 0.13, 0.11, 1);
  // cung gan tay: nối hai thân, phình về phía ngón ở giữa
  const arch = add(path('hand', 0, 1, (u) => thumbSide * lerp(hw(0.42) * 0.42, -hw(0.46) * 0.5, u), 16, 0.28).map((p, i, A) => p), 0.09, 0.09, 0, trunkR);
  { // dời cung: s chạy 0,42 → 0,62 (giữa) → 0,46
    const A = segs[arch], n = A.pts.length - 1;
    for (let i = 0; i <= n; i++) { const u = i / n, s = lerp(0.42, 0.46, u) + 0.17 * Math.sin(Math.PI * u); A.pts[i] = surf('hand', s, thumbSide * lerp(hw(0.42, thumbSide) * 0.42, -hw(0.46, -thumbSide) * 0.5, u), 0.28); }
  }
  // ngón: 2 mạch dọc hai bên (1 động, 1 tĩnh), từ cung lên tới 0,85 đốt xa; nhánh nhỏ 3 / đốt
  const fingers = ['index', 'middle', 'ring', 'pinky'];
  const fingerLines = {};
  fingers.forEach((f, fi) => {
    const lines = [];
    for (const side of [-1, 1]) {
      const kind = (fi + (side > 0 ? 1 : 0)) % 2;
      const pts = [];
      // đoạn gan tay: từ cung (s 0,6) tới gốc ngón
      const head1 = hand.head(f + '1'), A = axOf('hand');
      const latF = head1.clone().sub(A.h).dot(A.S), sF = clamp(head1.clone().sub(A.h).dot(A.ax.dirW) / A.L, 0, 1.2);
      for (let i = 0; i <= 5; i++) { const u = i / 5, s = lerp(0.6, Math.min(0.98, sF), u); pts.push(surf('hand', s, clamp(latF + side * lerp(0.08, 0.3, u), -hw(s, -1) * 0.7, hw(s, 1) * 0.7), 0.26)); }
      for (const [b, s0, s1] of [[f + '1', 0.05, 1], [f + '2', 0, 1], [f + '3', 0, 0.86]]) {
        const p = path(b, s0, s1, (s) => side * halfAt(b, s) * 0.42, 6, 0.2); pts.push(...p.slice(b.endsWith('1') ? 0 : 1));
      }
      const id = add(pts, 0.07, 0.045, kind, arch); lines.push(id);
    }
    // nhánh nhỏ: 3 mỗi đốt (tổng, xen kẽ hai bên), chéo vào giữa ngón và về phía đầu ngón, góc / dài theo seed
    [f + '1', f + '2', f + '3'].forEach((b, bi) => {
      for (let k = 0; k < 3; k++) {
        const q = fi * 10 + bi * 3 + k, side = (k + bi + fi) % 2 ? 1 : -1, par = lines[side > 0 ? 1 : 0];
        const s0 = 0.14 + 0.28 * k + 0.12 * (H(31, q) - 0.5), len = 0.5 + 0.4 * H(32, q);
        const Lb = axOf(b).L, ds = (len * (0.55 + 0.35 * H(33, q))) / Lb, lat0 = side * halfAt(b, s0) * 0.46, lat1 = lat0 * (0.1 + 0.35 * H(34, q));
        if (s0 + ds > 0.97) continue;
        const p = path(b, s0, s0 + ds, (s) => lerp(lat0, lat1, (s - s0) / Math.max(1e-3, ds)), 4, 0.2);
        add(p, 0.03, 0.022, segs[par].kind, par);
      }
    });
    fingerLines[f] = lines;
  });
  // ngón cái: 2 mạch từ thân quay
  const thumbLines = [];
  for (const side of [-1, 1]) {
    const kind = side > 0 ? 1 : 0, pts = [];
    for (const [b, s0, s1] of [['thumb1', 0.3, 1], ['thumb2', 0, 1], ['thumb3', 0, 0.86]]) {
      const p = path(b, s0, s1, (s) => side * halfAt(b, s, side) * 0.34, 6, 0.26); pts.push(...p.slice(b === 'thumb1' ? 0 : 1));
    }
    const id = add(pts, 0.07, 0.045, kind, trunkR);
    if (side > 0) thumbLines.push(id); else thumbLines.unshift(id);
  }
  ['thumb2', 'thumb3'].forEach((b, bi) => { for (let k = 0; k < 3; k++) {
    const side = (k + bi) % 2 ? 1 : -1, par = thumbLines[side > 0 ? 1 : 0], s0 = 0.18 + 0.26 * k + 0.1 * (H(35, bi * 3 + k) - 0.5);
    const lat0 = side * halfAt(b, s0) * 0.42, ds = (0.45 + 0.3 * H(36, bi * 3 + k)) / axOf(b).L;
    if (s0 + ds > 0.97) continue;
    add(path(b, s0, s0 + ds, (s) => lerp(lat0, lat0 * 0.3, (s - s0) / ds), 4, 0.22), 0.03, 0.022, segs[par].kind, par); } });
  // nhánh gan tay (DUYET 2.5): 12 nhánh mọc TỪ cung (8) / thân (2 + 2), cong nhẹ (lệch giữa 10–15 % chiều dài), thuôn 0,05 → 0,03,
  // không hai nhánh nào cắt nhau (kiểm trên mặt phẳng tham số gan tay (s·L, lat) cm)
  {
    const LH = axOf('hand').L, archSL = (u) => [lerp(0.42, 0.46, u) + 0.17 * Math.sin(Math.PI * u), thumbSide * lerp(hw(0.42, thumbSide) * 0.42, -hw(0.46, -thumbSide) * 0.5, u)];
    const trSL = (sgn, s) => [s, sgn * thumbSide * hw(s, sgn * thumbSide) * (sgn > 0 ? 0.42 : 0.5)];
    const placed = [];   // các polyline 2D (cm) đã đặt
    const segX = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
    const hits = (P) => placed.some((Q) => { for (let i = 1; i < P.length; i++) for (let j = 1; j < Q.length; j++) if (segX(P[i - 1], P[i], Q[j - 1], Q[j])) return true; return false; });
    const starts = [...[0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82, 0.92].map((u) => ({ sl: archSL(u), par: arch, down: true })),
      ...[0.16, 0.3].map((sv) => ({ sl: trSL(1, sv), par: trunkR, inward: 1 })), ...[0.18, 0.32].map((sv) => ({ sl: trSL(-1, sv), par: trunkU, inward: -1 }))];
    starts.forEach((st, k) => {
      for (let tryN = 0; tryN < 6; tryN++) {
        const len = (1.2 + 0.8 * H(43, k)) * (1 - 0.12 * tryN), bend = (0.10 + 0.05 * H(45, k)) * (H(46, k) < 0.5 ? -1 : 1) * (tryN % 2 ? -1 : 1);
        // hướng (cm): cung → xuống phía cổ tay ± 25°; thân → vào giữa gan tay, chếch lên
        let ang = st.down ? Math.PI + (H(42, k + tryN * 7) - 0.5) * 0.9 : (st.inward * thumbSide > 0 ? -1 : 1) * (Math.PI / 2 - 0.5 - 0.4 * H(42, k));
        const dx = Math.cos(ang), dy = Math.sin(ang);   // dx theo s·L (dọc bàn tay), dy theo lat
        const a = [st.sl[0] * LH, st.sl[1]], b = [a[0] + dx * len, a[1] + dy * len], m = [(a[0] + b[0]) / 2 - dy * bend * len, (a[1] + b[1]) / 2 + dx * bend * len];
        const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * m[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * m[1] + t * t * b[1]]); }
        const ok = P.every(([x, y]) => { const sv = x / LH; return sv > 0.06 && sv < 0.9 && y > -hw(sv, -1) * 0.62 && y < hw(sv, 1) * 0.62; });
        if (!ok || hits(P.slice(1))) continue;
        placed.push(P);
        add(P.map(([x, y]) => surf('hand', x / LH, y, 0.3)), 0.05, 0.03, k % 2, st.par);
        break;
      }
    });
  }
  // --- đồ thị: khoảng cách theo mạng tới đầu ngón trỏ (aPath) và từ cổ tay (aWrist)
  const nodes = [], adj = [];
  const nodeOf = segs.map((sg) => sg.pts.map((p) => { nodes.push(p); adj.push([]); return nodes.length - 1; }));
  const link = (a, b) => { const w = nodes[a].distanceTo(nodes[b]); adj[a].push([b, w]); adj[b].push([a, w]); };
  segs.forEach((sg, si) => {
    for (let i = 1; i < sg.pts.length; i++) link(nodeOf[si][i - 1], nodeOf[si][i]);
    if (sg.parent >= 0) { let best = -1, bd = 1e9; for (const j of nodeOf[sg.parent]) { const d = nodes[j].distanceTo(sg.pts[0]); if (d < bd) { bd = d; best = j; } } link(nodeOf[si][0], best); }
  });
  // cung gan tay nối CẢ HAI thân (thân trụ không có cha → trước đây rời khỏi đồ thị, dRef = ∞ và rút cạn không chạy)
  { const ae = nodeOf[arch][nodeOf[arch].length - 1]; let best = -1, bd = 1e9; for (const j of nodeOf[trunkU]) { const d = nodes[j].distanceTo(nodes[ae]); if (d < bd) { bd = d; best = j; } } link(ae, best); }
  const dijkstra = (src) => {
    const D = new Float64Array(nodes.length).fill(Infinity), done = new Uint8Array(nodes.length);
    for (const s of src) D[s] = 0;
    for (let it = 0; it < nodes.length; it++) {
      let u = -1, best = Infinity; for (let i = 0; i < nodes.length; i++) if (!done[i] && D[i] < best) { best = D[i]; u = i; }
      if (u < 0) break; done[u] = 1;
      for (const [v, w] of adj[u]) if (D[u] + w < D[v]) D[v] = D[u] + w;
    }
    return D;
  };
  const tipNodes = fingerLines.index.map((id) => nodeOf[id][nodeOf[id].length - 1]);
  const dTip = dijkstra(tipNodes), dWr = dijkstra([nodeOf[trunkR][0], nodeOf[trunkU][0]]);
  const dRef = Math.max(...[dTip[nodeOf[trunkR][0]], dTip[nodeOf[trunkU][0]]].filter(Number.isFinite), 1);
  // --- hình học: 1 ống / đoạn (8 cạnh), thuộc tính theo vòng
  const parts = [], halos = [];
  segs.forEach((sg, si) => {
    const pts = sg.pts, n = pts.length, rad = 8;
    for (const halo of [false, true]) {
    const k0 = halo ? 2.6 : 1;
    const g = tube(pts, (u) => lerp(sg.r0, sg.r1, u) * k0, { segments: n - 1, radial: rad });
    const cnt = g.attributes.position.count, rings = cnt / (rad + 1);
    const aP = new Float32Array(cnt), aW = new Float32Array(cnt), aK = new Float32Array(cnt).fill(sg.kind);
    // ống lấy mẫu lại đều theo chiều dài: vòng thân k ∈ [0, n−1] ↔ tỉ lệ k/(n−1) của polyline (nội suy theo chiều dài cung)
    const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const at = (arr, u) => { const s = u * cum[n - 1]; let k = 0; while (k < n - 2 && cum[k + 1] < s) k++; const f = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]); return lerp(arr[nodeOf[si][k]], arr[nodeOf[si][k + 1]], clamp(f)); };
    for (let ri = 0; ri < rings; ri++) {
      const u = clamp((ri - 3) / Math.max(1, rings - 7));
      const vp = Math.min(1, at(dTip, u) / dRef), vw = at(dWr, u);
      for (let j = 0; j <= rad; j++) { const k = ri * (rad + 1) + j; aP[k] = vp; aW[k] = vw; }
    }
    g.setAttribute('aPath', new THREE.BufferAttribute(aP, 1)); g.setAttribute('aWrist', new THREE.BufferAttribute(aW, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(aK, 1));
    (halo ? halos : parts).push(g);
    }
  });
  const geo = mergeGeometries(parts, ['position', 'normal', 'aPath', 'aWrist', 'aKind']);
  const U0 = {
    uArt: { value: new THREE.Color(PAL.artery) }, uVein: { value: new THREE.Color(o.veinColor || '#A8508E') }, uSkin: { value: new THREE.Color(PAL.skinMid) },
    uL: { value: new THREE.Vector3(...keyDir()).normalize() }, uEdgeC: { value: new THREE.Color(PAL.threadHi) },
    uDrain: { value: 0 }, uBase: { value: 0.10 }, uGlow: { value: 0 }, uT: { value: 0 }, uF: { value: F_PULSE }, uSpeed: { value: 36 }, uWaveW: { value: 3 },
    uAmp: { value: 0.35 }, uX0: { value: -1e4 }, uXA: { value: 0 }, uFill0: { value: -1e4 }, uFill: { value: 0 }, uOpacity: { value: o.opacity ?? 0.9 },
    uLight: { value: o.light ?? 0.62 }, uEmis: { value: o.emis ?? 1.3 }, uPull: { value: o.pull ?? -0.35 }, uFadeY0: { value: -3.6 }, uFadeY1: { value: -0.6 },
  };
  // mặt nạ da bằng depth: mạch đẩy lùi sau mặt da 0,35 cm và chỉ vẽ chỗ depth đã có (da) ở TRƯỚC nó (GreaterDepth) → không bao giờ ló ra
  // ngoài viền tay / kẽ ngón (DUYET 2.5: vệt ở kẽ ngón cái), không cần đẩy mạch lên trước da
  const vmat = new THREE.ShaderMaterial({ vertexShader: VESSEL_VS, fragmentShader: VESSEL_FS, uniforms: U0, transparent: true, depthWrite: false, depthTest: true, depthFunc: THREE.GreaterDepth });
  vmat.name = 'mach_xuyen_da';
  const vessels = new THREE.Mesh(geo, vmat); vessels.name = name + '_mach'; vessels.renderOrder = 10; vessels.frustumCulled = false;
  tag(vessels, 'camIgnore', 'qaIgnore', 'lookIgnore');
  ctx.scene.add(vessels);
  // quầng tán xạ dưới da: cùng mạng, bán kính × 2,6, độ đục 0,2 → mạng đọc được ở ô 160 px mà lõi vẫn mảnh
  const hmat = new THREE.ShaderMaterial({ vertexShader: VESSEL_VS, fragmentShader: VESSEL_FS, uniforms: { ...U0, uOpacity: { value: o.haloOpacity ?? 0.2 }, uEdgeC: { value: new THREE.Color('#000000') } }, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.BackSide });   // mặt sau: quầng không bị mặt da cắt
  const halo = new THREE.Mesh(mergeGeometries(halos, ['position', 'normal', 'aPath', 'aWrist', 'aKind']), hmat); halo.name = name + '_mach_quang'; halo.renderOrder = 9; halo.frustumCulled = false;
  tag(halo, 'camIgnore', 'qaIgnore', 'lookIgnore'); ctx.scene.add(halo);
  // neo
  const pad = toW(hand.pad('index'));
  const i3h = toW(hand.point('index3', hand.head('index3'))), i3t = toW(hand.point('index3', hand.tail('index3')));
  const idxDir = i3t.clone().sub(i3h).normalize();
  const palm = surf('hand', 0.5, 0, 0);
  const rig = {
    hand, vessels, halo, material: vmat, segments: segs.length, nodes: nodes.length, indexTip: pad.clone(), indexDir: idxDir, indexNormal: new THREE.Vector3(0, 0, 1),
    subject: { ...HAND_SUBJECT },
    update(T, u = {}) {
      U0.uT.value = T; U0.uDrain.value = clamp(u.drain ?? 0); U0.uGlow.value = u.glow ?? 0;
      U0.uBase.value = u.base ?? 0.10;
      if (u.wave) { U0.uX0.value = u.wave.t0; U0.uXA.value = u.wave.amp ?? 0.5; } else { U0.uXA.value = 0; }
      if (u.fill) { U0.uFill0.value = u.fill.t0; U0.uFill.value = u.fill.level ?? 0.35; } else { U0.uFill.value = 0; }
    },
    anchors() { return { index_tip: pad.clone(), palm: palm.clone(), wrist: new THREE.Vector3(0, 0, 0.6) }; },
    physics: { metersPerUnit: 0.01, objects: [{ name, role: 'soft', support: 'fixed' }] },
    bounds() { const b = new THREE.Box3(); hand.group.traverse((m) => { if (m.isMesh && m.name === name) { m.geometry.computeBoundingBox(); } }); b.setFromObject(hand.group); return b; },
  };
  rig.update(0);
  return rig;
}

/** gộp geometry (không index hoặc có index) giữ các thuộc tính nêu tên */
function mergeGeometries(list, names) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), arrs = {};
  for (const n of names) { const sz = list[0].attributes[n].itemSize; arrs[n] = { a: new Float32Array(nv * sz), sz }; }
  const idx = new Uint32Array(ni); let ov = 0, oi = 0;
  for (const g of list) {
    for (const n of names) arrs[n].a.set(g.attributes[n].array, ov * arrs[n].sz);
    const c = g.attributes.position.count;
    if (g.index) { const I = g.index.array; for (let i = 0; i < I.length; i++) idx[oi + i] = I[i] + ov; oi += I.length; } else { for (let i = 0; i < c; i++) idx[oi + i] = ov + i; oi += c; }
    ov += c;
  }
  for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(arrs[n].a, arrs[n].sz));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

// ======================================================================================================================
// 2.3 THẺ ĐẾM KIỂU ĐỨC (lớp 2D)
// ======================================================================================================================
const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); };
/**
 * createKmCounter(facts, { id, header, footer, prefix, unit, from, to, x, y | right, top, scale, minW, t0, t1, count: [tA, tB], ease, valueAt, lockAt })
 *  Vị trí: tâm (x, y) px khung 1080, hoặc mép phải `right` / mép trên `top` (đã tính scale). scale (mặc định 1) phóng cả thẻ; minW = bề rộng tối thiểu
 *  (360 = như thẻ counters của kit, dùng cho S09 „Blut" / S10 „in Ruhe, ca." thay thẻ kit — xem CONTRACT mục 4).
 *  Số đọc từ facts: from / to là số HOẶC mã fact ('F06' → value). footer: chuỗi có {F08:lo} {F08:hi} {F08} → số kiểu Đức từ facts.
 *  Mặc định số chạy from → to trong count = [tA, tB] (giây phim, ease in-out) rồi chốt; valueAt(T) ghi đè (vd. 13.200 × tỉ lệ phủ).
 *  lockAt (mặc định tB): bật lò xo 1 → 1,06 → 1 trong 0,2 s. Vào/ra: scale 0,94 → 1 trong 83 ms + alpha.
 *  Hộp: tâm (x, y) px khung 1080; khung rgba(11,18,32,.88) bo 22, đệm 28; số Space Grotesk 700 tnum 96 #FDE047 căn phải theo bề rộng
 *  lớn nhất; đơn vị 52 #9FE6FF cách ≥ 0,18 em; header Archivo 700 wdth 88 38 trắng; footer 30 #9FE6FF.
 *  Dùng trong cảnh: overlay(g, t, ctx) { c.draw(g, filmT(ctx, t), ctx) } · textBoxes(t, ctx) { return c.boxes(filmT(ctx, t), ctx) }
 *  c.valueAt(T) (số đang hiện, đã làm tròn) cho bảng "Tự kiểm".
 */
export function createKmCounter(facts, o = {}) {
  const fv = (v) => (typeof v === 'string' && /^F\d+$/.test(v) ? factValue(facts, v) : Number(v ?? 0));
  const from = fv(o.from ?? 0), to = fv(o.to);
  // trong một khoảng a–b, hai đầu cùng kiểu: nhóm cả hai khi đầu lớn ≥ 10.000 („9.000–19.000")
  const fill = (s) => String(s || '').replace(/\{(F\d+)(?::(lo|hi))?\}/g, (_, id, k) => { if (!k) return fmtDE(factValue(facts, id)); const r = factRange(facts, id); return fmtDE(r[k === 'lo' ? 0 : 1], r[1] >= 10000 ? 1000 : 10000); })
    .replace(/(\d)\s*-\s*(\d)/g, '$1–$2');
  const header = fill(o.header), footer = fill(o.footer), prefix = o.prefix || '', unit = o.unit || '';
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? Infinity, cnt = o.count || [t0 + 0.1, t0 + 0.9], lockAt = o.lockAt ?? cnt[1];
  const ease = o.ease || ((u) => u * u * (3 - 2 * u));
  const value = (T) => (o.valueAt ? o.valueAt(T) : from + (to - from) * ease(clamp((T - cnt[0]) / Math.max(1e-6, cnt[1] - cnt[0]))));
  const D = { numU: 96, unitU: 52, headU: 38, footU: 30, padU: 28, radU: 22 };
  let L = null;   // bố cục (đo một lần theo ctx.format.u)
  const layout = (g, u) => {
    if (L && L.u === u) return L;
    const fNum = `800 ${D.numU * u}px ${NUM_FONT}, KitSpaceGroteskT, sans-serif`, fUnit = `600 ${D.unitU * u}px KitSpaceGrotesk, "Space Grotesk", sans-serif`;
    const fHead = `700 ${D.headU * u}px KitArchivoL_w88, Archivo, sans-serif`, fFoot = `700 ${D.footU * u}px KitArchivoL_w88, Archivo, sans-serif`;
    g.save(); g.letterSpacing = '0px';
    g.font = fNum; const numW = Math.max(g.measureText(fmtDE(from)).width, g.measureText(fmtDE(to)).width, ...(o.widest ? [g.measureText(fmtDE(o.widest)).width] : []));
    g.font = fUnit; const unitW = unit ? g.measureText(unit).width : 0, preW = prefix ? g.measureText(prefix).width : 0;
    g.font = fHead; const headW = header ? g.measureText(header).width : 0;
    g.font = fFoot; const footW = footer ? g.measureText(footer).width : 0;
    g.restore();
    const gap = 0.18 * D.numU * u, pad = D.padU * u;
    const rowW = (prefix ? preW + gap : 0) + numW + (unit ? gap + unitW : 0);
    const w = Math.max((o.minW ?? 0) * u, pad * 2 + Math.max(rowW, headW, footW)), headH = header ? D.headU * u * 1.25 : 0, footH = footer ? D.footU * u * 1.35 : 0, numH = D.numU * u * 0.98;
    const h = pad * 0.8 + headH + numH + footH + pad * 0.8;
    const K = o.scale ?? 1, wS = w * K, hS = h * K;
    const cx = (o.right != null ? o.right - wS / u / 2 : (o.x ?? 735)) * u, cy = (o.top != null ? o.top + hS / u / 2 : (o.y ?? 385)) * u;
    return (L = { K, u, fNum, fUnit, fHead, fFoot, numW, unitW, preW, headW, footW, gap, pad, rowW, w, h, headH, footH, numH, cx, cy, box: { x: cx - wS / 2, y: cy - hS / 2, w: wS, h: hS } });
  };
  const alphaAt = (T) => (T < t0 || T >= t1 ? 0 : clamp((T - t0) / 0.083) * clamp((t1 - T) / 0.083));
  const scaleAt = (T) => { const a = 0.94 + 0.06 * clamp((T - t0) / 0.083) - 0.06 * (1 - clamp((t1 - T) / 0.083)); const k = T - lockAt; const pop = k >= 0 && k <= 0.2 ? 0.06 * Math.sin(Math.PI * k / 0.2) : 0; return a + pop; };
  const c = {
    id: o.id || 'km_counter', header, footer, prefix, unit, from, to,
    valueAt: (T) => Math.round(value(T)),
    text: (T) => [header, `${prefix ? prefix + ' ' : ''}${fmtDE(c.valueAt(T))}${unit ? ' ' + unit : ''}`, footer].filter(Boolean).join(' '),
    draw(g, T, ctx) {
      const a = alphaAt(T); if (a <= 0.002) return;
      const u = ctx.format.u, Ly = layout(g, u), s = scaleAt(T);
      g.save(); g.globalAlpha *= a; g.translate(Ly.cx, Ly.cy); g.scale(s * Ly.K, s * Ly.K);
      g.fillStyle = 'rgba(11,18,32,0.88)'; rrect(g, -Ly.w / 2, -Ly.h / 2, Ly.w, Ly.h, D.radU * u); g.fill();
      g.lineWidth = 2 * u; g.strokeStyle = 'rgba(159,230,255,0.35)'; g.stroke();
      const x0 = -Ly.w / 2 + Ly.pad, inner = Ly.w - Ly.pad * 2; let y = -Ly.h / 2 + Ly.pad * 0.8;
      g.textBaseline = 'alphabetic'; g.letterSpacing = '0px';
      if (header) { g.font = Ly.fHead; g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.fillText(header, 0, y + D.headU * u * 0.92); y += Ly.headH; }
      const base = y + D.numU * u * 0.76, rx = x0 + (inner - Ly.rowW) / 2;
      let xx = rx;
      if (prefix) { g.font = Ly.fUnit; g.fillStyle = PAL.info; g.textAlign = 'left'; g.fillText(prefix, xx, base); xx += Ly.preW + Ly.gap; }
      // số: Archivo 800 wdth 100 tnum (xem loadCounterFont)
      g.font = Ly.fNum; g.fillStyle = PAL.key; g.textAlign = 'right'; g.fillText(fmtDE(c.valueAt(T)), xx + Ly.numW, base); xx += Ly.numW;
      if (unit) { g.font = Ly.fUnit; g.fillStyle = PAL.info; g.textAlign = 'left'; g.fillText(unit, xx + Ly.gap, base); }
      y += Ly.numH;
      if (footer) { g.font = Ly.fFoot; g.fillStyle = PAL.info; g.textAlign = 'center'; g.fillText(footer, 0, y + D.footU * u * 1.0); }
      g.restore();
    },
    boxes(T, ctx) {
      if (alphaAt(T) <= 0.002) return [];
      if (!L || L.u !== ctx.format.u) layout(makeCanvas(8, 8).g, ctx.format.u);
      const s = Math.max(1, scaleAt(T)), b = L.box, w = b.w * s, h = b.h * s;
      return [{ id: c.id, text: c.text(T), kind: 'counter', group: c.id, x: L.cx - w / 2, y: L.cy - h / 2, w, h }];
    },
    /** hộp (px khung 1080) để shot kiểm khoảng hở tới chủ thể — cần một lần draw trước */
    box() { return L ? { ...L.box } : null; },
  };
  return c;
}

// ======================================================================================================================
// 2.4 SÂN BÓNG (S02) — 1 u = 1 m
// ======================================================================================================================
/**
 * createPitch(ctx) → { group, threadPath, threadRadius, goals, subject, progressAtZ(z) }
 *  Khối 84 (x) × 2 × 121 (z), mặt trên y = 0, hông #6B4A2F; canvas 1422 × 2048 (x × z): 14 sọc cắt cỏ 7,5 m, vạch trắng 0,35 m
 *  (biên 105 × 68, giữa sân, vòng giữa r 9,15, khu 16,5 m, khu 5,5 m, chấm 11 m, vòng cung khu cấm, cung góc).
 *  2 khung thành 7,32 × 2,44 (ống r 0,12) ở z = ±52,5. threadPath: sợi chỉ x = −22, y = 0,55, z +75 → −160 (2 điểm, dài 235).
 *  Tiến độ sợi tới mặt phẳng z: pitch.progressAtZ(z) = (75 − z) / 235.
 */
export function createPitch(ctx) {
  const group = new THREE.Group(); group.name = 'san_bong';
  const PX = 1422 / 84, W = 1422, Hh = 2048;
  const { canvas, g } = makeCanvas(W, Hh);
  const X = (x) => (x + 42) * PX, Z = (z) => (z + 60.5) * PX;
  for (let k = -2; k < 17; k++) { const z0 = -52.5 + k * 7.5; g.fillStyle = (k & 1) ? PAL.grassB : PAL.grassA; g.fillRect(0, Z(z0), W, 7.5 * PX + 1); }
  for (let i = 0; i < 26000; i++) { const x = H(601, i) * W, y = H(602, i) * Hh, a = 0.05 + 0.07 * H(603, i); g.fillStyle = H(604, i) > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,40,0,${a})`; g.fillRect(x, y, 1.4, 2.6); }
  g.strokeStyle = PAL.line; g.fillStyle = PAL.line; g.lineWidth = 0.35 * PX; g.lineJoin = 'miter';
  const rectL = (x0, z0, x1, z1) => { g.strokeRect(X(x0), Z(z0), (x1 - x0) * PX, (z1 - z0) * PX); };
  rectL(-34, -52.5, 34, 52.5);
  g.beginPath(); g.moveTo(X(-34), Z(0)); g.lineTo(X(34), Z(0)); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 9.15 * PX, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(X(0), Z(0), 0.3 * PX, 0, Math.PI * 2); g.fill();
  for (const sg of [-1, 1]) {
    const zg = 52.5 * sg;
    rectL(-20.16, Math.min(zg, zg - sg * 16.5), 20.16, Math.max(zg, zg - sg * 16.5));
    rectL(-9.16, Math.min(zg, zg - sg * 5.5), 9.16, Math.max(zg, zg - sg * 5.5));
    const zs = zg - sg * 11; g.beginPath(); g.arc(X(0), Z(zs), 0.25 * PX, 0, Math.PI * 2); g.fill();
    const zb = zg - sg * 16.5, dz = Math.abs(zb - zs), a = Math.acos(dz / 9.15);
    g.beginPath(); if (sg > 0) g.arc(X(0), Z(zs), 9.15 * PX, -Math.PI / 2 - a, -Math.PI / 2 + a); else g.arc(X(0), Z(zs), 9.15 * PX, Math.PI / 2 - a, Math.PI / 2 + a); g.stroke();
    for (const sx of [-1, 1]) { g.beginPath(); const st = sx > 0 ? (sg > 0 ? Math.PI : Math.PI / 2) : (sg > 0 ? -Math.PI / 2 : 0); g.arc(X(34 * sx), Z(zg), 1 * PX, st, st + Math.PI / 2); g.stroke(); }
  }
  const tex = ctx.canvasTexture(canvas, { srgb: true }); tex.anisotropy = 8;
  const bmp = makeCanvas(512, 512); for (let i = 0; i < 9000; i++) { const v = Math.round(110 + 120 * H(611, i)); bmp.g.fillStyle = `rgb(${v},${v},${v})`; bmp.g.fillRect(H(612, i) * 512, H(613, i) * 512, 1.5, 3); }
  const bumpT = ctx.canvasTexture(bmp.canvas, { srgb: false, repeat: true }); bumpT.repeat.set(24, 34);
  const topM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, bumpMap: bumpT, bumpScale: 0.6 });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(84, 121), topM); top.rotation.x = -Math.PI / 2; top.position.y = 0; top.receiveShadow = true; top.name = 'san_mat'; group.add(top);
  const body = new THREE.Mesh(new THREE.BoxGeometry(84, 1.92, 121), new THREE.MeshStandardMaterial({ color: PAL.pitchSide, roughness: 0.95 }));
  body.position.y = -1.04; body.castShadow = true; body.receiveShadow = true; body.name = 'san_khoi'; group.add(body);
  const white = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.08 });
  const goals = [];
  for (const sg of [-1, 1]) {
    const z = 52.5 * sg, gp = new THREE.Group(); gp.name = 'khung_thanh_' + (sg > 0 ? 'gan' : 'xa');
    const post = (a, b, r = 0.12) => { const m = new THREE.Mesh(tube([a, b], r, { segments: 2, radial: 10 }), white); m.castShadow = true; gp.add(m); };
    post([-3.66, 0, z], [-3.66, 2.44, z]); post([3.66, 0, z], [3.66, 2.44, z]); post([-3.66 - 0.12, 2.44, z], [3.66 + 0.12, 2.44, z]);
    const d = 2 * sg;
    post([-3.66, 2.44, z], [-3.66, 0, z + d], 0.05); post([3.66, 2.44, z], [3.66, 0, z + d], 0.05); post([-3.66, 0.02, z + d], [3.66, 0.02, z + d], 0.05);
    group.add(gp); goals.push(gp);
  }
  return {
    group, goals, subject: { center: [0, 0, 0], size: [68, 0.1, 105] },
    // KE_HOACH 2.4 ghi r 0,55 → chỉ ≈ 8,7 px ở cỡ S02 (dưới dải 10–18 px của 2.1) → dùng 0,7 (≈ 11 px), sợi nằm trên cỏ y = r
    threadPath: [[-22, 0.8, 75], [-22, 0.8, -160]], threadRadius: 0.8,   // DUYET 2.4: 0,8 (S02 lùi máy, ≈ 11,6 px)
    progressAtZ: (z) => (75 - z) / 235,
  };
}

// ======================================================================================================================
// 2.5 KHỐI DA–CƠ (S03)
// ======================================================================================================================
/**
 * createArmSection(ctx, { seed }) → sec   (async)
 *  buildAnatomy: lớp 0,02 / 0,08 / 0,42 / 0,30 / 0,60, khối 2,4 × 1,2; 2 lông mặt cắt + 8 lông mặt da; mạng 1 (trung bì–mỡ, 4 cấp,
 *  mao mạch r 0,006 / cách 0,05), mạng 2 (cơ, 4 cấp, mao mạch 0,005 / 0,03); 220 hồng cầu.
 *  sec.update(T, { reveal: [cấp1, cấp2, cấp3, maoMạch] (0..1 theo chiều dài nhánh), capGlow (emissive thêm của mao mạch, 0,5 → 0,25) })
 *  sec.anchors() { block_face, skin_top, dermis_center, muscle_center, vessels_capillary, vessels_artery } · sec.subject · sec.physics()
 *  sec.levelOK = true khi dựng lại được bảng cấp theo đỉnh (false → mọi cấp hiện cùng nhau, không lộ dần; báo lead).
 */
export async function createArmSection(ctx, o = {}) {
  const soft = await softOf(ctx);
  const { buildAnatomy, vesselNetwork, bloodCells } = await import('../../anatomy/anatomy.js');
  const layers = { corneum: 0.02, epidermis: 0.08, dermis: 0.42, fat: 0.30, muscle: 0.60 };
  const spec = {
    seed: o.seed ?? 23,
    block: { layers, relief: 0.6, size: { w: 2.4, d: 1.2 }, dermisColor: PAL.dermis, papillae: { amp: 0.03, scale: 1 },
      skin: { tone: PAL.skinLight, pores: 1, wetness: 0.15, dir: [0, 0, 1], scale: 0.22 },
      materials: { muscle: soft.tissue({ type: 'muscle', color: PAL.muscle, wet: 0.8 }), fat: soft.tissue({ type: 'fat', color: PAL.fat, wet: 1, bump: 0.5 }) } },
    hairs: { seed: 31, face: [{ x: -0.7, tilt: -12 }, { x: 0.8, tilt: 9 }], top: { count: 8 }, maxRise: 0.35 },
    vessels: { seed: 7, layers: ['dermis', 'fat'], levels: 4, face: { embed: 0.3 }, spacing: 0.2, branchProb: [1, 0.95, 0.85, 0.75], maxLen: [1.4, 0.8, 0.45, 0.25, 0.15],
      trunks: [{ kind: 'artery', radius: 0.034, layer: 'fat', at: 0.62 }, { kind: 'vein', radius: 0.044, layer: 'fat', at: 0.3 }],
      capillaries: { radius: 0.008, spacing: 0.02, length: [0.1, 0.22], twigs: 4, depth: 0.46, fork: 0.9 },
      pulse: { artery: 0.7, vein: 0.2, capillary: 0, waves: 0.7, speed: 1.0 }, arteryColor: PAL.artery, veinColor: PAL.vein, capillaryColor: PAL.capillary },
    shade: { rim: 0.4, shadow: 0.4, depth: 0.5, edge: 0.4, mottle: 0.2, mottleScale: 7, lighten: 0.6, focusR: 0.6 },
  };
  const anat = await buildAnatomy(ctx, spec);
  const block = anat.block;
  const bounds = block.bounds('muscle', 'muscle', 0.01), face = { z: block.Z1, embed: 0.45, zAt: block.faceZ };
  const tr = (kind, radius, at) => { const xr = [block.X0 + 0.02, block.X1 - 0.02]; const yAt = (x) => { const y0 = block.yBot('muscle', x, block.Z1), y1 = block.y('muscle', x, block.Z1); return y0 + (y1 - y0) * at; };
    return { kind, radius, from: [xr[0], yAt(xr[0]), block.Z1], to: [xr[1], yAt(xr[1]), block.Z1] }; };
  const net2 = vesselNetwork(ctx, { seed: 17, levels: 4, spacing: 0.13, branchProb: [1, 0.95, 0.9, 0.8], maxLen: [1.4, 0.7, 0.4, 0.25, 0.15], bounds, face, block, soft, name: 'vessels_co',
    trunks: [tr('artery', 0.022, 0.55), tr('vein', 0.028, 0.3)], capillaries: { radius: 0.007, spacing: 0.016, length: [0.1, 0.2], twigs: 3, depth: 0.62, fork: 0.9 },
    pulse: { artery: 0.7, vein: 0.2, capillary: 0, waves: 0.7 }, arteryColor: PAL.artery, veinColor: PAL.vein, capillaryColor: PAL.capillary,
    containedWithin: 'skin_muscle', overlapWith: ['skin_muscle'] });
  anat.group.add(net2.group);
  const nets = [anat.vessels, net2].filter(Boolean);
  const U = { uRev: { value: [1, 0, 0, 0, 0] }, uCapGlow: { value: 0 } };
  let levelOK = true, dropped = 0;
  for (const net of nets) for (const kind of Object.keys(net.meshes)) {
    const m = net.meshes[kind], cnt = m.geometry.attributes.position.count;
    const list = net.branches.filter((b) => (['artery', 'vein', 'capillary'].includes(b.kind) ? b.kind : 'artery') === kind);
    const lv = new Float32Array(cnt), au = new Float32Array(cnt); let off = 0;
    // DUYET 2.6: bỏ (cấp 9 → discard) mọi đoạn không nối vào cây (đầu nhánh xa đường tâm nhánh cha) và mọi đoạn ngắn hơn 0,1 u
    const near = (b) => { if (b.level === 0 || !b.parent || !b.parent.pts) return b.level === 0; const p = b.pts[0]; let m = Infinity;
      for (const q of b.parent.pts) m = Math.min(m, p.distanceTo(q)); return m <= (b.parent.r0 ?? 0.02) * 2.5 + 0.03; };
    for (const b of list) {
      const n = Math.max(4, Math.round(b.len / 0.004)), radial = b.r0 > 0.03 ? 24 : b.r0 > 0.012 ? 16 : 8, rings = n + 7, nv = rings * (radial + 1);
      // + nhánh tĩnh mạch ngắn (< 0,25 u) hoặc có đoạn lặn sau mạch khác: trên mặt cắt chỉ còn thấy mẩu tím cụt
      const orphan = b.level > 0 && (b.len < 0.1 && kind !== 'capillary' || !near(b) || (kind === 'vein' && (b.len < 0.25 || b.behind)));
      const L = orphan ? 9 : kind === 'capillary' ? 4 : Math.min(3, b.level);
      if (orphan) dropped++;
      for (let r = 0; r < rings; r++) { const u = clamp((r - 3) / Math.max(1, n)); for (let j = 0; j <= radial; j++) { const k = off + r * (radial + 1) + j; if (k < cnt) { lv[k] = L; au[k] = u; } } }
      off += nv;
    }
    if (off !== cnt) { levelOK = false; lv.fill(0); au.fill(0); }
    m.geometry.setAttribute('aLv', new THREE.BufferAttribute(lv, 1)); m.geometry.setAttribute('aU', new THREE.BufferAttribute(au, 1));
    const mt = m.material, ob = mt.onBeforeCompile, ok = mt.customProgramCacheKey;
    mt.onBeforeCompile = function (sh, r) {
      if (ob) ob.call(this, sh, r);
      sh.uniforms.uRev = U.uRev; sh.uniforms.uCapGlow = U.uCapGlow;
      sh.vertexShader = 'attribute float aLv; attribute float aU; varying float vLv; varying float vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLv = aLv; vU = aU;');
      sh.fragmentShader = 'uniform float uRev[5]; uniform float uCapGlow; varying float vLv; varying float vU;\n' + sh.fragmentShader
        .replace(/void main\(\)\s*\{/, 'void main() {\n  { if (vLv > 8.5) discard; float rv = vLv < 0.5 ? uRev[0] : vLv < 1.5 ? uRev[1] : vLv < 2.5 ? uRev[2] : vLv < 3.5 ? uRev[3] : uRev[4]; if (vU > rv + 1e-4 || rv <= 0.0) discard; }')
        .replace('#include <opaque_fragment>', '  outgoingLight += diffuseColor.rgb * uCapGlow * step(3.5, vLv);\n#include <opaque_fragment>');
    };
    mt.customProgramCacheKey = () => (ok ? ok.call(mt) : '') + '|bv_rev';
    mt.needsUpdate = true;
  }
  // DUYET 2.6 — lưới mao mạch phủ mặt cắt (≥ 60 % ô 40 px ở trung bì + cơ): mao mạch của vesselNetwork chỉ mọc dọc nhánh động mạch cấp ≥ 1
  // phía trên thân nên để trống nửa dưới mỗi lớp → thêm "giường mao mạch": ống r 0,008 (trung bì, uốn lượn) / 0,007 (cơ, gần song song thớ = x),
  // điểm đặt Poisson (cách ≥ 0,055 u, seed), bám mặt cắt (lún 0,6 r). Lộ theo uRev[4] (cùng cấp mao mạch): thứ tự = khoảng cách tới thân + dọc ống.
  const bed = (() => {
    const parts = [], X0 = block.X0 + 0.03, X1 = block.X1 - 0.03, pts = [];
    for (const [layer, r, len, wig, seed] of [['dermis', 0.008, [0.1, 0.18], 0.9, 301], ['muscle', 0.007, [0.12, 0.22], 0.25, 302]]) {
      const cand = []; for (let i = 0; i < 2600; i++) { const x = lerp(X0, X1, H(seed, i)), yb = block.yBot(layer, x, block.Z1) + 0.02, yt = block.y(layer, x, block.Z1) - 0.02, y = lerp(yb, yt, H(seed + 1, i)); cand.push([x, y, H(seed + 2, i)]); }
      const kept = []; for (const c of cand) if (kept.every((k) => (k[0] - c[0]) ** 2 + (k[1] - c[1]) ** 2 >= 0.055 * 0.055)) kept.push(c);
      const trY = (x) => { const t = nets[layer === 'dermis' ? 0 : 1]?.centerlines?.find((cl) => cl.level === 0 && cl.kind === 'artery'); if (!t) return block.yBot(layer, x, block.Z1); let best = t.points[0]; for (const q of t.points) if (Math.abs(q[0] - x) < Math.abs(best[0] - x)) best = q; return best[1]; };
      kept.forEach(([x, y, h], k) => {
        const L = lerp(len[0], len[1], H(seed + 3, k)), ang = layer === 'muscle' ? (H(seed + 4, k) - 0.5) * 0.5 : H(seed + 4, k) * Math.PI, P = [];
        for (let i = 0; i <= 8; i++) { const u = i / 8 - 0.5, w = Math.sin((i / 8) * Math.PI * 2 + h * 6.28) * 0.02 * wig;
          const px = x + Math.cos(ang) * u * L - Math.sin(ang) * w, py = y + Math.sin(ang) * u * L + Math.cos(ang) * w;
          const yb = block.yBot(layer, px, block.Z1) + 0.01, yt = block.y(layer, px, block.Z1) - 0.01, qy = clamp(py, yb, yt);
          P.push(new THREE.Vector3(px, qy, block.faceZ(px, qy) - r * 0.6)); }
        const g = tube(P, r, { segments: 8, radial: 6 }), n = g.attributes.position.count, aD = new Float32Array(n), aU = new Float32Array(n);
        const d = clamp(Math.abs(y - trY(x)) / 0.6);
        for (let v = 0; v < n; v++) { const ring = Math.floor(v / 7); aD[v] = d; aU[v] = clamp((ring - 3) / 8); }
        g.setAttribute('aD', new THREE.BufferAttribute(aD, 1)); g.setAttribute('aU', new THREE.BufferAttribute(aU, 1)); parts.push(g);
      });
    }
    const bm = new THREE.MeshStandardMaterial({ color: PAL.capillary, roughness: 0.4, emissive: new THREE.Color(PAL.capillary), emissiveIntensity: 0.25 });
    bm.onBeforeCompile = (sh) => { sh.uniforms.uRev = U.uRev; sh.uniforms.uCapGlow = U.uCapGlow;
      sh.vertexShader = 'attribute float aD; attribute float aU; varying float vD; varying float vU;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vD = aD; vU = aU;');
      sh.fragmentShader = 'uniform float uRev[5]; uniform float uCapGlow; varying float vD; varying float vU;\n' + sh.fragmentShader
        .replace(/void main\(\)\s*\{/, 'void main() {\n  if (vD * 0.7 + vU * 0.3 > uRev[4] + 1e-4 || uRev[4] <= 0.0) discard;')
        .replace('#include <opaque_fragment>', '  outgoingLight += diffuseColor.rgb * uCapGlow;\n#include <opaque_fragment>'); };
    bm.customProgramCacheKey = () => 'bv_capbed';
    const m = new THREE.Mesh(mergeGeometries(parts, ['position', 'normal', 'aD', 'aU']), bm); m.name = 'giuong_mao_mach'; tag(m, 'camIgnore', 'qaIgnore'); anat.group.add(m);
    if (ctx.look?.markBloom) ctx.look.markBloom(m);
    return { mesh: m, count: parts.length };
  })();
  // DUYET 2.6: không còn hồng cầu — bloodCells của kit đặt hạt theo đường tâm CHƯA bám mặt cắt nên nhiều hạt nằm ngoài lòng mạch;
  // thành mạch đục nên hạt trong lòng cũng không thấy. Kit cần bổ sung: bloodCells theo đường tâm đã bám mặt cắt.
  const cells = [];
  if (ctx.look?.markBloom) for (const net of nets) if (net.meshes.capillary) ctx.look.markBloom(net.meshes.capillary);
  const X0 = block.X0, X1 = block.X1, cx = (X0 + X1) / 2, Z1 = block.Z1, A = anat.anchors();
  const sec = {
    anat, block, nets, cells, levelOK, dropped, bed,
    subject: { center: [cx, block.y('fat', cx, Z1), Z1], size: [2.4, 1.4, 0.2] },
    update(T, u = {}) {
      anat.update(T); net2.update(T); for (const c of cells) c.update(T);
      const rv = u.reveal || [1, 1, 1, 1]; U.uRev.value = [1, rv[0], rv[1], rv[2], rv[3]]; U.uCapGlow.value = u.capGlow ?? 0.25;
    },
    anchors() {
      return { block_face: new THREE.Vector3(...A.block_face), skin_top: new THREE.Vector3(...A.skin_top),
        dermis_center: new THREE.Vector3(cx, (block.y('dermis', cx, Z1) + block.yBot('dermis', cx, Z1)) / 2, Z1),
        muscle_center: new THREE.Vector3(cx, (block.y('muscle', cx, Z1) + block.yBot('muscle', cx, Z1)) / 2, Z1),
        dermis_top: new THREE.Vector3(cx, block.y('dermis', cx, Z1), Z1), dermis_bot: new THREE.Vector3(cx, block.yBot('dermis', cx, Z1), Z1),
        muscle_top: new THREE.Vector3(cx, block.y('muscle', cx, Z1), Z1), muscle_bot: new THREE.Vector3(cx, block.yBot('muscle', cx, Z1), Z1),
        vessels_capillary: A.vessels_capillary ? new THREE.Vector3(...A.vessels_capillary) : new THREE.Vector3(cx, block.y('dermis', cx, Z1) - 0.1, Z1) };
    },
    physics() { return [...anat.physics(), ...net2.physics]; },
  };
  sec.update(0);
  return sec;
}

// ======================================================================================================================
// 2.6 BẢN ĐỒ ĐỨC (S05, S06) — 1 u = 100 km, phép chiếu phẳng tâm (51,2° B; 10,4° Đ)
// ======================================================================================================================
export const MAP = Object.freeze({ lat0: 51.2, lon0: 10.4, kx: 0.6975, kz: 1.1132 });
export const mapXZ = (lat, lon) => [(lon - MAP.lon0) * MAP.kx, -(lat - MAP.lat0) * MAP.kz];
export const mapLatLon = (x, z) => [MAP.lat0 - z / MAP.kz, x / MAP.kx + MAP.lon0];
const DEU_FALLBACK = [6.1, 50.8, 5.9, 51.05, 6.0, 51.8, 6.7, 51.9, 7.0, 52.3, 7.05, 53.2, 7.2, 53.7, 8.0, 53.7, 8.6, 53.9, 8.9, 54.4, 8.6, 54.9, 9.4, 54.8, 9.9, 54.8, 10.0, 54.5, 10.9, 54.4,
  11.1, 54.0, 12.1, 54.2, 12.5, 54.45, 13.4, 54.65, 13.9, 54.1, 14.2, 53.9, 14.4, 53.3, 14.1, 52.9, 14.65, 52.6, 14.6, 52.1, 14.75, 51.6, 15.0, 51.2, 14.8, 50.85, 14.3, 51.0, 13.5, 50.7,
  12.5, 50.4, 12.1, 50.3, 12.3, 50.1, 12.6, 49.5, 13.4, 49.0, 13.8, 48.75, 13.4, 48.55, 12.75, 48.1, 13.0, 47.6, 12.2, 47.65, 11.4, 47.5, 10.9, 47.5, 10.45, 47.5, 10.2, 47.3, 9.6, 47.55,
  8.6, 47.7, 7.6, 47.6, 7.55, 48.3, 8.2, 49.0, 7.4, 49.15, 6.7, 49.2, 6.35, 49.5, 6.1, 50.1, 6.35, 50.45];
/** vành biên Đức [lon, lat, …]: Natural Earth 50m (assets/geo_data.js) — dự phòng: 54 điểm của kế hoạch */
export const DEU_RINGS = (DEU_50M && DEU_50M.length) ? DEU_50M : [DEU_FALLBACK];
export const DEU_SOURCE = (DEU_50M && DEU_50M.length) ? 'Natural Earth 1:50m admin_0 (DEU)' : 'dự phòng 54 điểm (KE_HOACH 2.6)';
const DEU_MAIN = DEU_RINGS.reduce((a, b) => (b.length > a.length ? b : a));
const DEU_XZ = (() => { const r = DEU_MAIN, out = []; for (let i = 0; i < r.length / 2; i++) out.push(mapXZ(r[2 * i + 1], r[2 * i])); return out; })();
/** khoảng cách (u bản đồ) từ (x, z) tới đường biên Đức (đất liền) */
export function distToDeu(x, z) { let m = Infinity; const n = DEU_XZ.length; for (let i = 0; i < n; i++) { const [x1, z1] = DEU_XZ[i], [x2, z2] = DEU_XZ[(i + 1) % n], dx = x2 - x1, dz = z2 - z1, t = clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)); m = Math.min(m, Math.hypot(x - x1 - t * dx, z - z1 - t * dz)); } return m; }
const insideDeuXZ = (x, z, margin = 0.03) => { const [la, lo] = mapLatLon(x, z); return inGermany(la, lo) && distToDeu(x, z) >= margin; };
export function inGermany(lat, lon) {
  for (const r of DEU_RINGS) { let c = false; const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = r[2 * i], yi = r[2 * i + 1], xj = r[2 * j], yj = r[2 * j + 1]; if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c; } if (c) return true; }
  return false;
}
export const AUTOBAHN_NODES = Object.freeze({
  Berlin: [52.52, 13.40], Hamburg: [53.55, 10.00], Bremen: [53.08, 8.80], Hannover: [52.37, 9.73], Dortmund: [51.51, 7.47], Oberhausen: [51.47, 6.85], Koeln: [50.94, 6.96],
  Aachen: [50.78, 6.08], Frankfurt: [50.11, 8.68], Kassel: [51.32, 9.50], Wuerzburg: [49.79, 9.94], Nuernberg: [49.45, 11.08], Stuttgart: [48.78, 9.18], Karlsruhe: [49.01, 8.40],
  Mannheim: [49.49, 8.47], Muenchen: [48.14, 11.58], Ulm: [48.40, 9.99], Leipzig: [51.34, 12.37], Dresden: [51.05, 13.74], Erfurt: [50.98, 11.03], Chemnitz: [50.83, 12.92],
  Hof: [50.31, 11.92], Magdeburg: [52.13, 11.63], Bielefeld: [52.02, 8.53], Osnabrueck: [52.28, 8.05], Muenster: [51.96, 7.63], Luebeck: [53.87, 10.69], Rostock: [54.09, 12.14],
  Schwerin: [53.63, 11.41], Flensburg: [54.78, 9.44], Emden: [53.37, 7.21], Koblenz: [50.36, 7.60], Trier: [49.75, 6.64], Saarbruecken: [49.24, 7.00], Regensburg: [49.01, 12.10],
  Passau: [48.57, 13.43], Goerlitz: [51.15, 14.99], Cottbus: [51.76, 14.33], FrankfurtOder: [52.34, 14.55], Pomellen: [53.33, 14.38], BaselGrenze: [47.59, 7.61], Singen: [47.76, 8.84],
  Lindau: [47.55, 9.69], Fuessen: [47.57, 10.70], Kiefersfelden: [47.61, 12.19], SalzburgGrenze: [47.80, 12.98],
});
export const AUTOBAHN_ROUTES = Object.freeze([
  ['A1', 'Luebeck Hamburg Bremen Osnabrueck Muenster Dortmund Koeln Trier Saarbruecken'], ['A2', 'Oberhausen Dortmund Bielefeld Hannover Magdeburg Berlin'],
  ['A3', 'Oberhausen Koeln Frankfurt Wuerzburg Nuernberg Regensburg Passau'], ['A4', 'Aachen Koeln'], ['A4', 'Kassel Erfurt Chemnitz Dresden Goerlitz'],
  ['A5', 'Kassel Frankfurt Karlsruhe BaselGrenze'], ['A6', 'Saarbruecken Mannheim Nuernberg'], ['A7', 'Flensburg Hamburg Hannover Kassel Wuerzburg Ulm Fuessen'],
  ['A8', 'Karlsruhe Stuttgart Ulm Muenchen SalzburgGrenze'], ['A9', 'Berlin Leipzig Hof Nuernberg Muenchen'], ['A11', 'Berlin Pomellen'], ['A12', 'Berlin FrankfurtOder'],
  ['A13', 'Berlin Dresden'], ['A14', 'Magdeburg Leipzig Dresden'], ['A15', 'Berlin Cottbus'], ['A19', 'Berlin Rostock'], ['A20', 'Luebeck Rostock Pomellen'],
  ['A24', 'Berlin Schwerin Hamburg'], ['A31', 'Emden Oberhausen'], ['A45', 'Dortmund Frankfurt'], ['A61', 'Koeln Koblenz Mannheim'], ['A71', 'Erfurt Wuerzburg'],
  ['A72', 'Hof Chemnitz'], ['A81', 'Wuerzburg Stuttgart Singen'], ['A93', 'Hof Regensburg Kiefersfelden'], ['A96', 'Muenchen Lindau'],
  // DUYET 2.2: thêm 7 cạnh (miền tây / nam thưa)
  ['A28', 'Emden Bremen'], ['A30', 'Osnabrueck Hannover'], ['A38', 'Kassel Leipzig'], ['A44', 'Dortmund Kassel'], ['A48', 'Koblenz Trier'], ['A70', 'Wuerzburg Hof'], ['A92', 'Muenchen Passau'],
]);
let _NET = null;
/**
 * autobahnNetwork() → { edges: [{ a, b, pts: [[x, z]…] (hệ bản đồ), cum, len, d: [khoảng cách tới Berlin mỗi điểm], ring }], dMax, total,
 *   coveredAt(g), nodes, latlon(edge) }
 *  Thuần dữ liệu, dùng chung cho bản đồ (S05–S06) và miếng dán địa cầu (S07–S08). Cạnh uốn nhẹ 4–8 % (seed 51/52).
 *  d = khoảng cách theo đồ thị tới Berlin (Dijkstra trên chiều dài sơ đồ); vòng Berlin r 0,28 u (16 đoạn) nối Berlin bằng nan ảo r.
 *  coveredAt(g) = chiều dài đã phủ khi mặt sóng ở d / dMax = g (tuyến tính trong từng đoạn mẫu — khớp đúng phép discard của shader).
 */
export function autobahnNetwork() {
  if (_NET) return _NET;
  const P = {}; for (const [k, v] of Object.entries(AUTOBAHN_NODES)) P[k] = mapXZ(v[0], v[1]);
  // DUYET 2.2: mọi điểm của mạng nằm trong biên Đức, cách biên ≥ 0,03 u — nút biên giới kéo vào trong (về tâm nước Đức)
  const GC0 = mapXZ(51.16, 10.45);
  const pullIn = (p) => { let [x, z] = p; for (let it = 0; it < 120 && !insideDeuXZ(x, z); it++) { const dx = GC0[0] - x, dz = GC0[1] - z, l = Math.hypot(dx, dz) || 1; x += (dx / l) * 0.01; z += (dz / l) * 0.01; } return [x, z]; };
  for (const k of Object.keys(P)) P[k] = pullIn(P[k]);
  const pairs = new Map();
  for (const [, r] of AUTOBAHN_ROUTES) { const a = r.split(' '); for (let i = 1; i < a.length; i++) { const k = [a[i - 1], a[i]].sort().join('|'); if (!pairs.has(k)) pairs.set(k, [a[i - 1], a[i]]); } }
  const edges = []; let ei = 0;
  for (const [a, b] of pairs.values()) {
    const A = P[a], B = P[b], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), n = Math.max(6, Math.ceil(L / 0.03));
    const build = (off) => { const C = [(A[0] + B[0]) / 2 - (dz / L) * off, (A[1] + B[1]) / 2 + (dx / L) * off], pts = [];
      for (let i = 0; i <= n; i++) { const u = i / n, w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u; pts.push([w0 * A[0] + w1 * C[0] + w2 * B[0], w0 * A[1] + w1 * C[1] + w2 * B[1]]); } return pts; };
    // uốn 2–4 % (lệch điểm giữa); vượt biên thì đảo chiều uốn, rồi thẳng, rồi kéo từng điểm vào trong
    const off0 = (0.02 + 0.02 * H(51, ei)) * L * (H(52, ei) < 0.5 ? -1 : 1) * 2;
    let pts = null; for (const off of [off0, -off0, 0]) { const c = build(off); if (c.every(([x, z]) => insideDeuXZ(x, z))) { pts = c; break; } }
    if (!pts) pts = build(0).map(pullIn);
    edges.push({ a, b, pts }); ei++;
  }
  const RB = 0.28, BZ = P.Berlin, ringNodes = [];
  for (let k = 0; k < 16; k++) { const nm = 'Ring' + k; ringNodes.push(nm); P[nm] = [BZ[0] + RB * Math.cos((k / 16) * Math.PI * 2), BZ[1] + RB * Math.sin((k / 16) * Math.PI * 2)]; }
  for (let k = 0; k < 16; k++) { const pts = []; for (let i = 0; i <= 4; i++) { const t = ((k + i / 4) / 16) * Math.PI * 2; pts.push([BZ[0] + RB * Math.cos(t), BZ[1] + RB * Math.sin(t)]); } edges.push({ a: ringNodes[k], b: ringNodes[(k + 1) % 16], pts, ring: true }); }
  for (const e of edges) { const c = [0]; for (let i = 1; i < e.pts.length; i++) c.push(c[i - 1] + Math.hypot(e.pts[i][0] - e.pts[i - 1][0], e.pts[i][1] - e.pts[i - 1][1])); e.cum = c; e.len = c[c.length - 1]; }
  const names = Object.keys(P), adj = {}; for (const n of names) adj[n] = [];
  for (const e of edges) { adj[e.a].push([e.b, e.len]); adj[e.b].push([e.a, e.len]); }
  for (const r of ringNodes) { adj.Berlin.push([r, RB]); adj[r].push(['Berlin', RB]); }
  const D = {}; for (const n of names) D[n] = Infinity; D.Berlin = 0; const done = new Set();
  for (;;) { let u = null, best = Infinity; for (const n of names) if (!done.has(n) && D[n] < best) { best = D[n]; u = n; } if (!u) break; done.add(u); for (const [v, w] of adj[u]) if (D[u] + w < D[v]) D[v] = D[u] + w; }
  let dMax = 0, total = 0;
  for (const e of edges) { e.dA = D[e.a]; e.dB = D[e.b]; e.d = e.cum.map((s) => Math.min(e.dA + s, e.dB + e.len - s)); for (const v of e.d) dMax = Math.max(dMax, v); total += e.len; }
  const coveredAt = (g) => {
    const Dg = g * dMax; let c = 0;
    for (const e of edges) for (let i = 1; i < e.pts.length; i++) {
      const d0 = e.d[i - 1], d1 = e.d[i], l = e.cum[i] - e.cum[i - 1];
      if (d0 <= Dg && d1 <= Dg) c += l; else if (d0 <= Dg || d1 <= Dg) c += l * Math.abs(Dg - Math.min(d0, d1)) / Math.max(1e-9, Math.abs(d1 - d0));
    }
    return c;
  };
  _NET = { edges, dMax, total, coveredAt, nodes: P, latlon: (e) => e.pts.map(([x, z]) => mapLatLon(x, z)) };
  return _NET;
}

/**
 * createTower(ctx, { height = 0.90, name }) → Group Fernsehturm cách điệu (chân ở gốc, trục +y). Tỉ lệ theo height / 0,90:
 *  thân tiện r 0,045 → 0,020 ở 0,50 (#D9D6CF); cầu r 0,085 tâm 0,56 (thép #B9C4CC, múi 24 × 12) + đai cửa sổ #2A3440 cao 0,012;
 *  trụ trên r 0,014 tới 0,68; ăng-ten r 0,006 tới 0,90, 6 khoang sọc #E0222E / #F4F4F2. group.userData.ball / top = điểm cục bộ.
 */
export function createTower(ctx, o = {}) {
  const k = (o.height ?? 0.9) / 0.9, grp = new THREE.Group(); grp.name = o.name || 'fernsehturm';
  const conc = new THREE.MeshStandardMaterial({ color: PAL.concrete, roughness: 0.8 });
  const steel = new THREE.MeshPhysicalMaterial({ color: PAL.steelBall, metalness: 0.9, roughness: 0.3, flatShading: true, clearcoat: 0.2 });
  if (ctx.look?.useEnv) ctx.look.useEnv(steel, 2.2);
  const prof = [[0.0001, 0]]; for (let i = 0; i <= 12; i++) { const u = i / 12; prof.push([(0.045 - 0.025 * Math.pow(u, 0.8)) * k, 0.5 * u * k]); } prof.push([0.0001, 0.5 * k]);
  const shaft = new THREE.Mesh(lathe(prof, { radial: 28 }), conc); shaft.castShadow = true; shaft.receiveShadow = true; shaft.name = grp.name + '_than'; grp.add(shaft);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * k, 0.02 * k, 0.04 * k, 20), conc); neck.position.y = 0.5 * k; grp.add(neck);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.085 * k, 24, 12), steel); ball.position.y = 0.56 * k; ball.castShadow = true; ball.name = grp.name + '_cau'; grp.add(ball);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0862 * k, 0.0862 * k, 0.012 * k, 32, 1, true), new THREE.MeshStandardMaterial({ color: PAL.window, roughness: 0.25, metalness: 0.3, emissive: new THREE.Color('#1B2633'), emissiveIntensity: 0.3 }));
  band.position.y = 0.56 * k; grp.add(band);
  const up = new THREE.Mesh(new THREE.CylinderGeometry(0.014 * k, 0.014 * k, 0.04 * k, 16), conc); up.position.y = 0.66 * k; grp.add(up);
  const red = new THREE.MeshStandardMaterial({ color: PAL.thread, roughness: 0.5 }), wht = new THREE.MeshStandardMaterial({ color: PAL.antennaW, roughness: 0.5 });
  for (let i = 0; i < 6; i++) { const h0 = 0.68 + (0.22 * i) / 6, ra = 0.006 * k * (1 - 0.25 * i / 6), rb = 0.006 * k * (1 - 0.25 * Math.max(0, i - 1) / 6);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(ra, rb, (0.22 / 6) * k, 10), i % 2 ? wht : red); m.position.y = (h0 + 0.22 / 12) * k; m.castShadow = true; grp.add(m); }
  grp.userData.ball = new THREE.Vector3(0, 0.56 * k, 0); grp.userData.top = new THREE.Vector3(0, 0.9 * k, 0);
  return grp;
}

/**
 * createSpool(ctx) → { group, rot, setFill(f), setAngle(rad) } cuộn chỉ trục x: lõi gỗ r 0,05 dài 0,22 #C9A26B, hai má r 0,17 dày 0,02,
 *  khối chỉ đỏ (vật liệu sợi chỉ, bump xoắn) bán kính 0,08 + 0,08·f (f = 1 → 0,16). Gốc nhóm = tâm trục. Góc quay là hàm của t (shot tính).
 */
export function createSpool(ctx) {
  const group = new THREE.Group(); group.name = 'cuon_chi'; const rot = new THREE.Group(); group.add(rot);
  const wood = new THREE.MeshStandardMaterial({ color: PAL.wood, roughness: 0.7 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 24), wood); core.rotation.z = Math.PI / 2; core.castShadow = true; rot.add(core);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 40), wood); f.rotation.z = Math.PI / 2; f.position.x = sx * 0.1; f.castShadow = true; f.receiveShadow = true; rot.add(f); }
  const bc = makeCanvas(256, 64); bc.g.fillStyle = '#808080'; bc.g.fillRect(0, 0, 256, 64);
  for (let i = -8; i < 40; i++) { bc.g.strokeStyle = i % 2 ? '#B0B0B0' : '#505050'; bc.g.lineWidth = 3; bc.g.beginPath(); bc.g.moveTo(i * 8, 0); bc.g.lineTo(i * 8 + 10, 64); bc.g.stroke(); }
  const bump = ctx.canvasTexture(bc.canvas, { srgb: false, repeat: true }); bump.repeat.set(3, 1);
  const tm = threadMaterial(); tm.bumpMap = bump; tm.bumpScale = 1.2;
  const wound = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.18, 40, 1), tm); wound.rotation.z = Math.PI / 2; wound.castShadow = true; wound.name = 'cuon_chi_khoi'; rot.add(wound);
  const sp = { group, rot, wound, setFill(f) { const r = 0.08 + 0.08 * clamp(f); wound.scale.set(r, 1, r); }, setAngle(a) { rot.rotation.x = a; } };
  sp.setFill(1); return sp;
}

/**
 * createGermanyMap(ctx) → map
 *  Tấm láng giềng lon 3–18 / lat 45,5–56 (#D5E6F2, dày 0,10, mặt trên y = 0); tấm Đức đùn từ biên Natural Earth cao 0,06 (#EFE6D2);
 *  Alpen ≈ 70 chóp (thân #B9C4CC, 35 % trên trắng); đường nền xám ống r 0,022 ở y 0,082; đường đã phủ = sợi chỉ r 0,05 lộ theo mặt
 *  sóng từ Berlin; Fernsehturm 0,90 u tại Berlin; cuộn chỉ lệch (+0,22; 0; +0,12) từ chân tháp.
 *  map.setCover(g ∈ [0,1]) · map.coveredFrac(g) / map.kmAt(g, facts) (= F06 × tỉ lệ phủ) · map.setFlash(k) (emissive 0,12 → 0,5)
 *  map.setSpool(f, angle) · map.anchors() { berlin, tower_ball, tower_top, spool, kiefersfelden, alps, germany_center } · map.subject
 *  map.network (autobahnNetwork) · map.toWorldLL(lat, lon, y) → Vector3 (đặt sợi chỉ S06 Kiefersfelden → Alpen)
 */
export function createGermanyMap(ctx) {
  const group = new THREE.Group(); group.name = 'ban_do_duc';
  const [xa, za] = mapXZ(56, 3), [xb, zb] = mapXZ(45.5, 18);
  const shp = new THREE.Shape(); { const x0 = xa, x1 = xb, y0 = -zb, y1 = -za, r = 0.18; shp.moveTo(x0 + r, y0); shp.lineTo(x1 - r, y0); shp.quadraticCurveTo(x1, y0, x1, y0 + r); shp.lineTo(x1, y1 - r); shp.quadraticCurveTo(x1, y1, x1 - r, y1); shp.lineTo(x0 + r, y1); shp.quadraticCurveTo(x0, y1, x0, y1 - r); shp.lineTo(x0, y0 + r); shp.quadraticCurveTo(x0, y0, x0 + r, y0); }
  const bg = new THREE.ExtrudeGeometry(shp, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 3, curveSegments: 6 });
  bg.rotateX(-Math.PI / 2); bg.translate(0, -0.07, 0);
  const base = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: PAL.neighbors, roughness: 0.8 })); base.name = 'nen_lang_gieng'; base.receiveShadow = true; base.castShadow = true; group.add(base);
  const shapes = DEU_RINGS.map((r) => { const s = new THREE.Shape(); for (let i = 0; i < r.length / 2; i++) { const [x, z] = mapXZ(r[2 * i + 1], r[2 * i]); i ? s.lineTo(x, -z) : s.moveTo(x, -z); } s.closePath(); return s; });
  const dg = new THREE.ExtrudeGeometry(shapes, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 1 });
  dg.rotateX(-Math.PI / 2); dg.translate(0, 0.015, 0);
  const deu = new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: PAL.germany, roughness: 0.75 })); deu.name = 'tam_duc'; deu.castShadow = true; deu.receiveShadow = true; group.add(deu);
  // DUYET 2.2 — Alpen thành MỘT dãy liền: nền khối núi (dải đùn 0,05 u #C3CED6, bo mép) lat 46,35–47,35 / lon 6,8–14,8 + 150 chóp
  // xếp 4 hàng so le (7 cạnh, flatShading), đáy r 0,16–0,26, cao 0,28–0,50 (2 hàng giữa cao nhất), tâm cách ≤ 0,75 × đường kính đáy
  // (chồng nhau); thân #9FADB8, 40 % trên trắng. Không lấn tấm Đức quá 0,1 u (chóp lấn thì dời xuống nam).
  const AL = { lat0: 46.35, lat1: 47.35, lon0: 6.8, lon1: 14.8 };
  { const [x0, z1] = mapXZ(AL.lat0, AL.lon0), [x1, z0] = mapXZ(AL.lat1, AL.lon1), r = 0.25, sh = new THREE.Shape(), y0 = -z1, y1 = -z0;
    sh.moveTo(x0 + r, y0); sh.lineTo(x1 - r, y0); sh.quadraticCurveTo(x1, y0, x1, y0 + r); sh.lineTo(x1, y1 - r); sh.quadraticCurveTo(x1, y1, x1 - r, y1); sh.lineTo(x0 + r, y1); sh.quadraticCurveTo(x0, y1, x0, y1 - r); sh.lineTo(x0, y0 + r); sh.quadraticCurveTo(x0, y0, x0 + r, y0);
    const rg = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.04, bevelSegments: 2, curveSegments: 4 }); rg.rotateX(-Math.PI / 2); rg.translate(0, 0.01, 0);
    const ridge = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: '#A9B7C2', roughness: 0.85 })); ridge.name = 'alpen_nen'; ridge.receiveShadow = true; group.add(ridge); }
  // DUYET_NHAP_1 mục 3: 34 đỉnh lớn 3 hàng (sống núi 12 / bắc 11 / nam 11), chóp 5 cạnh, đáy elip x : z = 1 : 0,7 xoay dọc dãy ± 20°, thân #8796A6, tuyết từ 55 %
  const coneG = (() => { let g = new THREE.ConeGeometry(1, 1, 5, 1); g.translate(0, 0.5, 0); g = g.toNonIndexed(); const P = g.attributes.position, col = new Float32Array(P.count * 3), a = new THREE.Color('#8796A6'), w = new THREE.Color('#FFFFFF');
    // ConeGeometry(…, 1 hàng) chỉ có đáy và đỉnh: tách tam giác hông thành 2 dải bằng cách cắt ở 60 % chiều cao
    const pos = [], cols = [];
    for (let t = 0; t < P.count; t += 3) { const v = [0, 1, 2].map((q) => new THREE.Vector3().fromBufferAttribute(P, t + q)), ys = v.map((p) => p.y);
      if (Math.max(...ys) < 0.01) { v.forEach((p) => { pos.push(p.x, p.y, p.z); cols.push(a.r, a.g, a.b); }); continue; }   // đáy
      const apex = v.find((p) => p.y > 0.99), base = v.filter((p) => p.y < 0.01), cut = (p) => p.clone().lerp(apex, 0.55);
      if (!apex || base.length !== 2) { v.forEach((p) => { pos.push(p.x, p.y, p.z); cols.push(a.r, a.g, a.b); }); continue; }
      const [b0, b1] = base, c0 = cut(b0), c1 = cut(b1), push = (p, c) => { pos.push(p.x, p.y, p.z); cols.push(c.r, c.g, c.b); };
      const ord = v.indexOf(apex), next = v[(ord + 1) % 3] === b0 ? [b0, b1] : [b1, b0], [q0, q1] = next, k0 = cut(q0), k1 = cut(q1);
      push(apex, w); push(k0, w); push(k1, w); push(k0, a); push(q0, a); push(q1, a); push(k0, a); push(q1, a); push(k1, a);
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); out.computeVertexNormals(); return out; })();
  const cones = [];
  const intrude = (lat, lon, r) => { const [x, z] = mapXZ(lat, lon); if (inGermany(lat, lon)) return Infinity; return r - distToDeu(x, z); };
  // hàng: [số đỉnh, lat tâm hàng, r min, r max, h min, h max] — vẽ hàng nam trước, sống núi giữa, bắc sau
  const ROWS = [[11, 46.55, 0.28, 0.40, 0.40, 0.60], [12, 46.85, 0.42, 0.58, 0.80, 1.10], [11, 47.15, 0.30, 0.42, 0.45, 0.65]];
  ROWS.forEach(([cnt, lat0, r0, r1, h0, h1], row) => {
    const step = (AL.lon1 - AL.lon0 - 0.5) / cnt;
    for (let k = 0; k < cnt; k++) {
      const q = row * 40 + k, ue = (k + 0.5) / cnt, taper = 0.72 + 0.28 * Math.pow(Math.sin(Math.PI * ue), 0.5);   // hai đầu dãy thấp dần
      const r = r0 + (r1 - r0) * H(73, q), h = (h0 + (h1 - h0) * H(74, q)) * taper;
      let lon = AL.lon0 + 0.25 + (k + 0.5 + (row === 1 ? 0 : 0.5 * (row - 1)) + (H(75, q) - 0.5) * 0.3) * step, lat = lat0 + (H(76, q) - 0.5) * 0.12;
      lon = Math.min(AL.lon1 - 0.2, Math.max(AL.lon0 + 0.2, lon));
      for (let it = 0; it < 60 && intrude(lat, lon, r) > 0.1; it++) lat -= 0.02;
      cones.push({ lat, lon, h, r, rot: (H(77, q) - 0.5) * 2 * 20 * D2R });
    }
  });
  const im = new THREE.InstancedMesh(coneG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }), cones.length); im.name = 'alpen'; im.castShadow = true; im.receiveShadow = true;
  cones.forEach((c, i) => { const [x, z] = mapXZ(c.lat, c.lon); im.setMatrixAt(i, _M4.compose(_V.set(x, 0.045, z), _Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rot), _S.set(c.r, c.h, 0.7 * c.r))); });
  im.instanceMatrix.needsUpdate = true; group.add(im);
  const NET = autobahnNetwork();
  const roadM = new THREE.MeshStandardMaterial({ color: PAL.road, roughness: 0.6 });
  const covM = threadMaterial({ emissive: 0.12 });
  const U = { uG: { value: 0 } };
  covM.onBeforeCompile = (sh) => {
    sh.uniforms.uG = U.uG;
    sh.vertexShader = 'attribute float aD; varying float vD;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vD = aD;');
    sh.fragmentShader = 'uniform float uG; varying float vD;\n' + sh.fragmentShader.replace(/void main\(\)\s*\{/, 'void main() {\n  if (uG <= 0.0 || vD > uG) discard;');
  };
  covM.customProgramCacheKey = () => 'bv_autobahn_cov';
  const gParts = [], cParts = [];
  for (const e of NET.edges) {
    const yR = 0.06 + 0.022, yC = 0.06 + 0.05, n = e.pts.length - 1;
    { const g = tube(e.pts.map(([x, z]) => new THREE.Vector3(x, yR, z)), 0.022, { segments: n, radial: 8 }), Pp = g.attributes.position;   // đường nền dẹt (scale y 0,4): mặt đường, không phải ống
      for (let q = 0; q < Pp.count; q++) Pp.setY(q, yR + (Pp.getY(q) - yR) * 0.4); g.computeVertexNormals(); gParts.push(g); }
    const tg = tube(e.pts.map(([x, z]) => new THREE.Vector3(x, yC, z)), 0.05, { segments: n, radial: 10 }), cnt = tg.attributes.position.count, rings = cnt / 11, aD = new Float32Array(cnt);
    for (let r = 0; r < rings; r++) { const k = clamp(r - 3, 0, n); const v = e.d[k] / NET.dMax; for (let j = 0; j <= 10; j++) aD[r * 11 + j] = v; }
    tg.setAttribute('aD', new THREE.BufferAttribute(aD, 1)); cParts.push(tg);
  }
  const roads = new THREE.Mesh(mergeGeometries(gParts, ['position', 'normal']), roadM); roads.name = 'autobahn_nen'; roads.receiveShadow = true; group.add(roads);
  const cov = new THREE.Mesh(mergeGeometries(cParts, ['position', 'normal', 'aD']), covM); cov.name = 'autobahn_phu'; cov.userData.sss = 0.4; group.add(cov);
  const [bx, bz] = mapXZ(AUTOBAHN_NODES.Berlin[0], 13.405);
  const tower = createTower(ctx, { height: 0.9 }); tower.position.set(bx, 0.06, bz); group.add(tower);
  const spool = createSpool(ctx); spool.group.position.set(bx + 0.22, 0.06 + 0.17, bz + 0.12); group.add(spool.group);
  const gc = mapXZ(51.16, 10.45);
  const map = {
    group, tower, spool, roads, covered: cov, network: NET, totalLength: NET.total, edgeCount: NET.edges.length, nodeCount: Object.keys(NET.nodes).length, coneCount: cones.length,
    borderRings: DEU_RINGS.length, border: DEU_SOURCE,
    subject: { center: [gc[0], 0.05, gc[1]], size: [6.4, 0.1, 8.7] },
    setCover(g) { U.uG.value = clamp(g); },
    coveredFrac(g) { return NET.coveredAt(clamp(g)) / NET.total; },
    kmAt(g, facts) { return factValue(facts, 'F06') * this.coveredFrac(g); },
    setFlash(k) { covM.emissiveIntensity = 0.12 + (0.5 - 0.12) * clamp(k); },
    setSpool(f, angle) { spool.setFill(f); spool.setAngle(angle); },
    toWorldLL(lat, lon, y = 0.11) { const [x, z] = mapXZ(lat, lon); return group.localToWorld(new THREE.Vector3(x, y, z)); },
    anchors() {
      const w = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
      const kf = mapXZ(...AUTOBAHN_NODES.Kiefersfelden), al = mapXZ(47.4, 11.8);
      return { berlin: w(bx, 0.06, bz), tower_ball: w(bx, 0.06 + 0.56, bz), tower_top: w(bx, 0.96, bz), spool: w(bx + 0.22, 0.23, bz + 0.12),
        kiefersfelden: w(kf[0], 0.11, kf[1]), alps: w(al[0], 0.15, al[1]), germany_center: w(gc[0], 0.06, gc[1]) };
    },
  };
  map.setCover(0); map.setSpool(1, 0);
  return map;
}

// ======================================================================================================================
// 2.7 ĐỊA CẦU (S07, S08) — R = 1
// ======================================================================================================================
export const BERLIN = Object.freeze({ lat: 52.52, lon: 13.405 });
/** hướng đơn vị (hệ cầu) của (lat, lon) độ: lon 0 ở +z, lon 90° Đ ở +x, bắc +y */
export function geoDir(lat, lon, out = new THREE.Vector3()) { const a = lat * D2R, b = lon * D2R; return out.set(Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)); }
/** điểm trên đường cung lớn từ Berlin, phương vị đầu 190°, ở góc cung δ (độ) → { lat, lon } độ (lon trong [−180, 180)) */
export function GC(delta, theta = 190) {
  const p1 = BERLIN.lat * D2R, l1 = BERLIN.lon * D2R, th = theta * D2R, d = delta * D2R;
  const lat = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th));
  const lon = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(lat));
  let L = lon / D2R; L = ((L + 540) % 360) - 180;
  return { lat: lat / D2R, lon: L };
}
export const gcDir = (d, out = new THREE.Vector3()) => { const g = GC(d); return geoDir(g.lat, g.lon, out); };

function drawLand(g, W, Hh, lon0, lon1, lat0, lat1, sc) {
  const X = (lon) => ((lon - lon0) / (lon1 - lon0)) * W, Y = (lat) => ((lat1 - lat) / (lat1 - lat0)) * Hh;
  const path = () => { g.beginPath(); for (const r of LAND_50M) { for (let i = 0; i < r.length / 2; i++) { const x = X(r[2 * i]), y = Y(r[2 * i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); } };
  g.fillStyle = PAL.seaDeep; g.fillRect(0, 0, W, Hh);
  g.save(); g.filter = `blur(${Math.round(26 * sc)}px)`; g.fillStyle = PAL.sea; g.strokeStyle = PAL.sea; g.lineWidth = 34 * sc; path(); g.fill(); g.stroke(); g.restore();
  g.save(); g.filter = `blur(${Math.max(1, Math.round(6 * sc))}px)`; g.strokeStyle = '#2C80CC'; g.lineWidth = 7 * sc; path(); g.stroke(); g.restore();
  g.fillStyle = PAL.land; path(); g.fill();
  g.save(); path(); g.clip();
  g.fillStyle = PAL.ice; g.fillRect(0, Y(90), W, Y(78) - Y(90)); g.fillRect(0, Y(-60), W, Y(-90) - Y(-60));
  g.filter = `blur(${Math.max(1, Math.round(3 * sc))}px)`; g.fillStyle = PAL.snow; g.beginPath(); g.ellipse(X(10.75), Y(46.9), (X(15) - X(6.5)) / 2, (Y(46.3) - Y(47.5)) / 2, -0.06, 0, Math.PI * 2); g.fill(); g.filter = 'none';
  g.restore();
  g.strokeStyle = PAL.coast; g.lineWidth = 2 * sc; g.lineJoin = 'round'; path(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2 * sc;
  for (let lon = -180; lon <= 180; lon += 30) { if (lon < lon0 || lon > lon1) continue; g.beginPath(); g.moveTo(X(lon), 0); g.lineTo(X(lon), Hh); g.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) { if (lat < lat0 || lat > lat1) continue; g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); g.stroke(); }
}
/** chỏm cầu hệ cầu (lon0..lon1, lat0..lat1) bán kính r — uv khớp equirect của vùng (cùng quy ước với quả cầu chính) */
function capGeometry(r, lon0, lon1, lat0, lat1, wSeg, hSeg) {
  const g = new THREE.SphereGeometry(r, wSeg, hSeg, ((lon0 + 180) / 360) * Math.PI * 2, ((lon1 - lon0) / 360) * Math.PI * 2, ((90 - lat1) / 180) * Math.PI, ((lat1 - lat0) / 180) * Math.PI);
  g.rotateY(-Math.PI / 2);
  return g;
}

/**
 * createGlobe(ctx, facts) → globe   (async)
 *  globe.group (xoay = xoay cả quả cầu) · texture equirect 4096×2048 + chỏm chi tiết châu Âu–Phi (lon −30…50, lat −20…70, 3640×4096)
 *  từ Natural Earth 1:50m land; khí quyển 1,035 R; miếng dán Đức 1,002 R (#F6EEDC) + lớp mạng đỏ (độ đậm = tangle); Alpen 25 chóp;
 *  ghim Fernsehturm 0,10 R tại Berlin; cung chỉ r 0,016 R dọc GC(δ); hạt vàng r 0,03 R ở δ = kmToDeg(F06); vạch nửa vòng 0,09 R ở
 *  δ = 180°; vòng thước nét đứt 72 nét ở 1,10 R trong mặt phẳng cung lớn (depth test bật).
 *  globe.setArc({ tipDeg, height, tangle, bead (0..1 cỡ; mặc định hiện khi tip ≥ hạt), half (0..1), ring (0..1) })
 *  globe.faceQuat(lat, lon, roll) / globe.s08Quat(roll = 20) → Quaternion cho globe.group (máy đặt azim 0, elev 0 nhìn về gốc)
 *  globe.anchors() → { arc_tip, berlin, tower_top, bead, half_mark, alps, africa } (thế giới) · globe.arcTipLatLon()
 */
export async function createGlobe(ctx, facts) {
  const group = new THREE.Group(); group.name = 'dia_cau';
  const W = 4096, Hh = 2048, base = makeCanvas(W, Hh); drawLand(base.g, W, Hh, -180, 180, -90, 90, 1);
  const tex = ctx.canvasTexture(base.canvas, { srgb: true }); tex.anisotropy = 8;
  const rc = makeCanvas(1024, 512); { const g = rc.g; g.fillStyle = 'rgb(89,89,89)'; g.fillRect(0, 0, 1024, 512); g.fillStyle = 'rgb(204,204,204)'; g.beginPath();
    for (const r of LAND_50M) { for (let i = 0; i < r.length / 2; i++) { const x = ((r[2 * i] + 180) / 360) * 1024, y = ((90 - r[2 * i + 1]) / 180) * 512; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); } g.fill(); }
  const rough = ctx.canvasTexture(rc.canvas, { srgb: false });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 80), new THREE.MeshStandardMaterial({ map: tex, roughnessMap: rough, roughness: 1, metalness: 0 }));
  earth.rotation.y = -Math.PI / 2; earth.name = 'erde'; earth.castShadow = true; earth.receiveShadow = true; group.add(earth);
  const DW = 3640, DH = 4096, det = makeCanvas(DW, DH); drawLand(det.g, DW, DH, -30, 50, -20, 70, DW / (W * 80 / 360));
  const dtex = ctx.canvasTexture(det.canvas, { srgb: true }); dtex.anisotropy = 8;
  const detail = new THREE.Mesh(capGeometry(1.0006, -30, 50, -20, 70, 96, 108), new THREE.MeshStandardMaterial({ map: dtex, roughness: 0.62, metalness: 0 }));
  detail.name = 'erde_chi_tiet'; detail.receiveShadow = true; tag(detail, 'camIgnore', 'qaIgnore'); group.add(detail);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(1.035, 96, 48), new THREE.MeshBasicMaterial({ color: PAL.atmo, transparent: true, opacity: 0.16, depthWrite: false }));
  atm.name = 'khi_quyen'; tag(atm, 'qaIgnore', 'camIgnore', 'lookIgnore'); group.add(atm);
  const DL = [5.0, 16.0, 46.8, 55.5], dc = makeCanvas(1024, 1024), nc = makeCanvas(1024, 1024);
  const dX = (lon) => ((lon - DL[0]) / (DL[1] - DL[0])) * 1024, dY = (lat) => ((DL[3] - lat) / (DL[3] - DL[2])) * 1024;
  dc.g.fillStyle = PAL.decal; dc.g.beginPath(); for (const r of DEU_RINGS) { for (let i = 0; i < r.length / 2; i++) { const x = dX(r[2 * i]), y = dY(r[2 * i + 1]); i ? dc.g.lineTo(x, y) : dc.g.moveTo(x, y); } dc.g.closePath(); } dc.g.fill();
  const NET = autobahnNetwork();
  nc.g.strokeStyle = PAL.thread; nc.g.lineWidth = 5; nc.g.lineCap = 'round'; nc.g.lineJoin = 'round';
  for (const e of NET.edges) { const ll = NET.latlon(e); nc.g.beginPath(); ll.forEach(([la, lo], i) => (i ? nc.g.lineTo(dX(lo), dY(la)) : nc.g.moveTo(dX(lo), dY(la)))); nc.g.stroke(); }
  const decal = new THREE.Mesh(capGeometry(1.002, DL[0], DL[1], DL[2], DL[3], 48, 48), new THREE.MeshStandardMaterial({ map: ctx.canvasTexture(dc.canvas, { srgb: true }), transparent: true, alphaTest: 0.5, roughness: 0.8 }));
  decal.name = 'mieng_dan_duc'; decal.receiveShadow = true; tag(decal, 'camIgnore', 'qaIgnore'); group.add(decal);
  const ntex = ctx.canvasTexture(nc.canvas, { srgb: true });
  const netM = new THREE.MeshStandardMaterial({ map: ntex, emissiveMap: ntex, transparent: true, depthWrite: false, roughness: 0.5, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.25 });
  const netMesh = new THREE.Mesh(capGeometry(1.0028, DL[0], DL[1], DL[2], DL[3], 48, 48), netM); netMesh.name = 'mang_do_duc'; netMesh.renderOrder = 3; tag(netMesh, 'camIgnore', 'qaIgnore', 'lookIgnore'); group.add(netMesh);
  // DUYET_NHAP_1 mục 3: 12 chóp nhỏ xám-tuyết #C9D3DB xếp một vòng cung (lat 46,4–47,3 / lon 6,8–14,8), không đổ bóng
  const cg = new THREE.ConeGeometry(0.0045, 0.010, 8); cg.translate(0, 0.005, 0);
  const ac = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: '#C9D3DB', roughness: 0.8, flatShading: true }), 12); ac.name = 'alpen_cau'; ac.castShadow = false;
  for (let n = 0; n < 12; n++) { const u = n / 11, lon = 6.8 + 8.0 * u, lat = 46.4 + 0.9 * Math.sin(0.5 * Math.PI * Math.min(1, u / 0.5)) - 0.1 * Math.max(0, u - 0.6);
    const d = geoDir(lat, lon), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), sc = 0.8 + 0.4 * H(83, n); ac.setMatrixAt(n, _M4.compose(d.clone().multiplyScalar(1.0008), q, _S.set(sc, sc, sc))); }
  ac.instanceMatrix.needsUpdate = true; group.add(ac);
  const bd = geoDir(BERLIN.lat, BERLIN.lon), tower = createTower(ctx, { height: 0.10, name: 'ghim_thap' });
  tower.traverse((o) => { o.castShadow = false; });   // hết vệt bóng xám nhoè bên phải tháp trên địa cầu
  tower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bd); tower.position.copy(bd).multiplyScalar(1.002); group.add(tower);
  const arcPts = []; for (let d = 0; d <= 180.001; d += 0.5) arcPts.push(gcDir(d));
  const arcG = new THREE.Group(); arcG.name = 'cung_nhom'; group.add(arcG);
  const arc = createThread(ctx, { points: arcPts, radius: 0.016 / 1.05, name: 'cung_chi', maxSegments: 1600 }); arcG.add(arc.group);
  const dBead = kmToDeg(factValue(facts, 'F06'), facts);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.03, 24, 16), new THREE.MeshStandardMaterial({ color: PAL.key, roughness: 0.35, emissive: new THREE.Color(PAL.key), emissiveIntensity: 0.6 }));
  bead.name = 'hat_autobahn'; bead.position.copy(gcDir(dBead)); arcG.add(bead);
  if (ctx.look?.markBloom) ctx.look.markBloom(bead);
  const p0 = bd.clone(), q90 = gcDir(90), anti = p0.clone().negate();
  const white = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 1 });
  const half = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 12), white); half.name = 'vach_nua_vong';   // DUYET 2.4: dài 0,16 R, dày 0,018 R
  half.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), anti); half.position.copy(anti).multiplyScalar(1.10); tag(half, 'camIgnore'); group.add(half);
  const dashes = []; for (let k = 0; k < 72; k++) { const pts = []; for (let i = 0; i <= 4; i++) { const t = ((k + 0.5 * i / 4) / 72) * Math.PI * 2; pts.push(p0.clone().multiplyScalar(Math.cos(t) * 1.10).addScaledVector(q90, Math.sin(t) * 1.10)); } dashes.push(tube(pts, 0.003, { segments: 4, radial: 6 })); }
  const ringM = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, depthWrite: false });
  const ring = new THREE.Mesh(mergeGeometries(dashes, ['position', 'normal']), ringM); ring.name = 'vong_thuoc'; tag(ring, 'camIgnore', 'qaIgnore', 'lookIgnore'); group.add(ring);
  const st = { tip: 0, h: 1.006 };
  const globe = {
    group, earth, detail, decal, netMesh, tower, arc, arcGroup: arcG, bead, half, ring, beadDeg: dBead,
    subject: { center: [0, 0, 0], size: [2.2, 2.2, 2.2] },
    setArc(u = {}) {
      const tip = clamp(u.tipDeg ?? st.tip, 0, 180); st.tip = tip; st.h = u.height ?? st.h;
      arcG.scale.setScalar(st.h); arc.setProgress(tip / 180);
      netM.opacity = clamp(u.tangle ?? 1);
      const bk = u.bead ?? (tip >= dBead ? 1 : 0); bead.visible = bk > 0.002; bead.scale.setScalar(Math.max(0.002, bk));
      const hk = u.half ?? 1; half.visible = hk > 0.002; white.opacity = clamp(hk);
      const rk = u.ring ?? 1; ring.visible = rk > 0.002; ringM.opacity = 0.45 * clamp(rk);
    },
    arcTipLatLon() { return GC(st.tip); },
    faceQuat(lat, lon, roll = 0) {
      const z = geoDir(lat, lon), up = new THREE.Vector3(0, 1, 0), y = up.sub(z.clone().multiplyScalar(up.dot(z))).normalize(), x = new THREE.Vector3().crossVectors(y, z);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert();
      return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll * D2R).multiply(q);
    },
    /** tư thế cuối S08: trục máy c = cos38°·m + sin38°·n (m = GC(85,35°), n = pháp tuyến mặt phẳng cung, phía ĐÔNG), lên = Berlin ⟂ trục, rồi roll */
    s08Quat(roll = 20) {
      const g = GC(85.35), m = geoDir(g.lat, g.lon), n = new THREE.Vector3().crossVectors(p0, q90).normalize();
      const east = new THREE.Vector3(Math.cos(g.lon * D2R), 0, -Math.sin(g.lon * D2R));
      if (n.dot(east) < 0) n.negate();
      const c = m.clone().multiplyScalar(Math.cos(38 * D2R)).addScaledVector(n, Math.sin(38 * D2R)).normalize();
      const y = p0.clone().sub(c.clone().multiplyScalar(p0.dot(c))).normalize(), x = new THREE.Vector3().crossVectors(y, c);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, c)).invert();
      return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll * D2R).multiply(q);
    },
    anchors() {
      const w = (v) => group.localToWorld(v.clone());
      return { arc_tip: w(gcDir(st.tip).multiplyScalar(st.h)), berlin: w(bd.clone().multiplyScalar(1.002)), tower_top: w(bd.clone().multiplyScalar(1.10)),
        bead: w(gcDir(dBead).multiplyScalar(st.h)), half_mark: w(anti.clone().multiplyScalar(1.10)), alps: w(geoDir(46.9, 10.75)), africa: w(geoDir(8, 20)) };
    },
  };
  globe.setArc({ tipDeg: 0, height: 1.006, tangle: 1, ring: 0, half: 0 });
  return globe;
}

// ======================================================================================================================
// 2.8 MẶT CẮT CƠ (S04) — 1 u = 0,1 mm, mặt cắt z = 0 nhìn về +z
// ======================================================================================================================
/**
 * createMuscleSection(ctx) → mus   (async)
 *  Sợi cơ lăng trụ lục giác r 0,265, lưới so le dx 0,556 / dy 0,54 (đúng 18 × 18 = 324 tâm trong ô 10 × 10 u tâm gốc), dài 3 u về −z,
 *  phủ 16 × 26 u; khe #7E1F2A; ô 1 mm²: 4 ngoặc góc trắng (dày 0,06, cạnh 1,2, z +0,05); mao mạch ống dọc z tại đỉnh tam giác giữa ba
 *  sợi: ĐÚNG 350 trong ô (chọn có seed), ngoài ô cùng mật độ; #FF3B30 emissive 0,9 + bloom; tóc r 0,35 dài 16 trục x ở y −0,9, z +0,7;
 *  mao mạch chính từ (2,2; −2,0) duỗi ra z +0,7 rồi chạy +x 5 u, r 0,035 (tóc : mao mạch = 10 : 1).
 *  mus.update(T, { dim (0..1 → ngoài ô tối 35 %), brackets (0..1), capDim (0..1: mao mạch thường × 0,45 ở nhịp b), pop: [t0, t1] (350 chấm bật theo sóng từ tâm, mỗi chấm
 *                  0 → 1,25 → 1 trong 0,12 s), capR (0,060 → 0,035), hair (0..1: tóc trượt từ trái vào), main (0..1: mao mạch chính duỗi) })
 *  mus.fibersIn (= 324), mus.capsIn (= 350), mus.capsTotal · mus.anchors() { square_tl, square_center, hair, capillary_main }
 */
export async function createMuscleSection(ctx) {
  const soft = await softOf(ctx);
  const group = new THREE.Group(); group.name = 'mat_cat_co';
  // DUYET 2.1: lục giác đỉnh lên/xuống, bán kính ngoại tiếp 0,292, giãn dọc × 1,12, bo góc 0,06 → khe đều ≈ 0,05 u, xếp khít như mô cơ
  const R = 0.292, SY = 1.12, RC = 0.06, DX = 0.556, DY = 0.54, AX = -4.86, AY = -4.59;
  const fib = [];
  for (let j = -24; j <= 42; j++) { const y = AY + j * DY; if (Math.abs(y) > 16.5) continue; const sx = (j & 1) ? DX / 2 : 0;
    for (let i = -12; i <= 30; i++) { const x = AX + i * DX + sx; if (Math.abs(x) > 10.5) continue; fib.push({ x, y, i, j, inS: Math.abs(x) <= 5 && Math.abs(y) <= 5 }); } }
  // DUYET_NHAP_1 mục 1: đa giác 12 cạnh (hết đều như gạch); mỗi sợi thu 0,90 quanh tâm, bán kính lệch ± 6 % theo hạt giống (ở ma trận instance) → khe rộng ≈ gấp đôi
  void RC;
  const hexShape = (() => {
    const sh = new THREE.Shape();
    for (let k = 0; k < 12; k++) { const a = Math.PI / 2 + (k * Math.PI) / 6, x = R * 0.87 * Math.cos(a), y = R * 0.87 * SY * Math.sin(a); k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    sh.closePath(); return sh;
  })();
  const faceG = new THREE.ShapeGeometry(hexShape, 4); faceG.translate(0, 0, 0.002);
  const sideG = new THREE.ExtrudeGeometry(hexShape, { depth: 3, bevelEnabled: false, curveSegments: 4 }); sideG.translate(0, 0, -3);
  // mặt đầu sợi: PBR thường (ướt nhẹ, vân mịn), màu theo loại sợi qua màu instance; hông + khe: #7E1F2A không ăn đèn (không viền rim xám-xanh)
  const fbc = makeCanvas(256, 256); for (let i = 0; i < 5000; i++) { const v = Math.round(100 + 110 * H(96, i)); fbc.g.fillStyle = `rgb(${v},${v},${v})`; fbc.g.beginPath(); fbc.g.arc(H(97, i) * 256, H(98, i) * 256, 0.8 + 1.6 * H(99, i), 0, 6.283); fbc.g.fill(); }
  const fbt = ctx.canvasTexture(fbc.canvas, { srgb: false, repeat: true }); fbt.repeat.set(1.6, 1.6);
  const mIn = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.32, sheen: 0.2, sheenColor: new THREE.Color('#F2A0A0') });   // không bump: ở cỡ 40 px bump của canvas thành vệt kẻ chéo (moiré)
  const gapM = new THREE.MeshBasicMaterial({ color: PAL.muscleGap, toneMapped: false });
  const fibIM = new THREE.InstancedMesh(faceG, mIn, fib.length); fibIM.name = 'soi_co'; fibIM.receiveShadow = false; fibIM.castShadow = false; fibIM.userData.sss = 0;
  const sideIM = new THREE.InstancedMesh(sideG, gapM, fib.length); sideIM.name = 'soi_co_hong'; tag(sideIM, 'camIgnore', 'qaIgnore');
  const TYPES = [new THREE.Color('#C4474B'), new THREE.Color('#B23C42'), new THREE.Color('#D4605F')];
  fib.forEach((f, k) => {
    const h = (n) => H(n, f.i + 100, f.j + 100), sx = 0.90 * (1 + 0.06 * (2 * h(91) - 1)), sy = 0.90 * (1 + 0.06 * (2 * h(87) - 1)), jx = (h(88) - 0.5) * 0.024, jy = (h(89) - 0.5) * 0.024;
    _M4.compose(_V.set(f.x + jx, f.y + jy, 0), _Q.setFromAxisAngle(_V2.set(0, 0, 1), (h(86) - 0.5) * 0.5), _S.set(sx, sy, 1)); fibIM.setMatrixAt(k, _M4); sideIM.setMatrixAt(k, _M4);
    const t = h(90); f.c = TYPES[t < 0.55 ? 0 : t < 0.85 ? 1 : 2].clone().multiplyScalar(1 + 0.08 * (h(92) - 0.5) * 2); fibIM.setColorAt(k, f.c);
  });
  fibIM.instanceMatrix.needsUpdate = true; fibIM.instanceColor.needsUpdate = true; sideIM.instanceMatrix.needsUpdate = true; group.add(fibIM, sideIM);
  const fIn = fib.filter((f) => f.inS);
  let lastDim = -1; const tmpC = new THREE.Color();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(26, 38), gapM); back.position.z = -0.004; back.name = 'khe_co'; group.add(back);   // sát sau mặt sợi: khe phẳng sáng, không thành hố tối dưới AO
  const key = (i, j) => (i + 100) * 1000 + (j + 100), at = new Map(); for (const f of fib) at.set(key(f.i, f.j), f);
  const cand = [];
  for (const f of fib) {
    const up = (f.j & 1) ? [f.i, f.i + 1] : [f.i - 1, f.i];
    const r1 = at.get(key(f.i + 1, f.j)), u0 = at.get(key(up[0], f.j + 1)), u1 = at.get(key(up[1], f.j + 1));
    if (r1 && u1) cand.push([(f.x + r1.x + u1.x) / 3, (f.y + r1.y + u1.y) / 3]);
    if (u0 && u1) cand.push([(f.x + u0.x + u1.x) / 3, (f.y + u0.y + u1.y) / 3]);
  }
  const inSq = ([x, y]) => Math.abs(x) <= 5 && Math.abs(y) <= 5;
  const inC = cand.filter(inSq), outC = cand.filter((c) => !inSq(c));
  // chọn có seed, ưu tiên cách nhau ≥ 0,42 u (chấm không dính nhau), thiếu thì lấp ngẫu nhiên → đúng n
  const pick = (list, n, seed) => {
    const ord = list.map((c, k) => ({ c, h: H(seed, k) })).sort((a, b) => a.h - b.h), out = [], used = new Uint8Array(ord.length);
    for (let k = 0; k < ord.length && out.length < n; k++) { const [x, y] = ord[k].c; if (out.every(([u, v]) => (u - x) ** 2 + (v - y) ** 2 >= 0.42 * 0.42)) { out.push(ord[k].c); used[k] = 1; } }
    for (let k = 0; k < ord.length && out.length < n; k++) if (!used[k]) out.push(ord[k].c);
    return out;
  };
  const NIN = 350, capsIn = pick(inC, NIN, 93), capsOut = pick(outC, Math.round(outC.length * NIN / inC.length), 94);
  const caps = [...capsIn.map((c) => ({ x: c[0], y: c[1], inS: true })), ...capsOut.map((c) => ({ x: c[0], y: c[1], inS: false }))];
  caps.forEach((c, k) => { c.order = clamp((Math.hypot(c.x, c.y) / 7.1) * 0.8 + 0.2 * H(95, k)); });
  const cgeo = new THREE.CylinderGeometry(1, 1, 3.03, 12, 1); cgeo.rotateX(Math.PI / 2); cgeo.translate(0, 0, -1.5 + 0.03);   // nhô +0,03 u trước mặt sợi
  // DUYET_NHAP_1 mục 1: mao mạch là chấm đỏ sẫm #B3121F viền #6E0A14 (15 % bán kính) trong khe sáng, không phát sáng (màu phẳng, không tone map)
  const CAP_CORE = new THREE.Color('#B3121F'), CAP_RIM = new THREE.Color('#6E0A14'), GAP_C = new THREE.Color(PAL.muscleGap);
  const capM = new THREE.MeshBasicMaterial({ color: CAP_RIM.clone(), toneMapped: false }), capCoreM = new THREE.MeshBasicMaterial({ color: CAP_CORE.clone(), toneMapped: false });
  const capIM = new THREE.InstancedMesh(cgeo, capM, caps.length); capIM.name = 'mao_mach'; capIM.frustumCulled = false; tag(capIM, 'camIgnore', 'qaIgnore'); group.add(capIM);
  const coreG = cgeo.clone(); coreG.scale(0.85, 0.85, 1); coreG.translate(0, 0, 0.006);
  const capCore = new THREE.InstancedMesh(coreG, capCoreM, caps.length); capCore.name = 'mao_mach_loi'; capCore.frustumCulled = false; tag(capCore, 'camIgnore', 'qaIgnore'); group.add(capCore);
  const brM = new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.35, roughness: 0.4, transparent: true });
  const brackets = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const gp = new THREE.Group(); gp.position.set(5 * sx, 5 * sy, 0.05);
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.04), brM); a.position.set(-sx * 0.6 + sx * 0.03, 0, 0);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.2, 0.04), brM); b.position.set(0, -sy * 0.6 + sy * 0.03, 0);
    gp.add(a, b); tag(gp, 'camIgnore'); group.add(gp); brackets.push(gp);
  }
  const hc = makeCanvas(512, 32); for (let x = 0; x < 512; x++) { const ph = ((x / 512) * (16 / 0.12)) % 1, v = Math.round(128 + 90 * Math.pow(1 - ph, 3) - 40 * ph); hc.g.fillStyle = `rgb(${v},${v},${v})`; hc.g.fillRect(x, 0, 1, 32); }
  const hb = ctx.canvasTexture(hc.canvas, { srgb: false, repeat: true });
  // DUYET_NHAP_1 mục 2: tóc dừng bằng đầu mút thon TRONG khung (mút ở x cục bộ HAIR_TIP, thon trên 0,75 u cuối ≈ 120 px), vệt bóng dọc sáng hơn 25 %
  // rộng 15 % bề dày ở phía trên-trước (map màu theo chu vi); bề dày giữ 0,70 u
  const HAIR_TIP = 2.2, HAIR_TAPER = 0.75, HL = HAIR_TIP + 14;
  const sc2 = makeCanvas(8, 256); { const base = new THREE.Color(PAL.hair), hi = base.clone().multiplyScalar(1.25); for (let y = 0; y < 256; y++) { const v = y / 256, d = Math.abs(v - 0.08), k = 1 - sm(clamp((d - 0.025) / 0.02)); sc2.g.fillStyle = '#' + base.clone().lerp(hi, k).getHexString(); sc2.g.fillRect(0, y, 8, 1); } }
  const hcol = ctx.canvasTexture(sc2.canvas, { srgb: true });
  const hairM = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', map: hcol, roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.35, bumpMap: hb, bumpScale: 2.5, sheen: 0.3, sheenColor: new THREE.Color('#8A6A50') });
  const hg = new THREE.CylinderGeometry(0.35, 0.35, HL, 40, 120); hg.rotateZ(Math.PI / 2); hg.translate(HAIR_TIP - HL / 2, 0, 0);
  { const uv = hg.attributes.uv, P = hg.attributes.position;
    for (let i = 0; i < uv.count; i++) { const x = P.getX(i); uv.setXY(i, (x + 14) / 16, uv.getX(i));
      const s = clamp((x - (HAIR_TIP - HAIR_TAPER)) / HAIR_TAPER), k = Math.max(0.06, Math.pow(1 - s, 0.6)); P.setY(i, P.getY(i) * k); P.setZ(i, P.getZ(i) * k); }
    hg.computeVertexNormals(); }
  const hair = new THREE.Mesh(hg, hairM); hair.name = 'soi_toc'; hair.castShadow = true; group.add(hair);
  // mao mạch chính (DUYET 2.1): chui ra ở đỉnh lưới gần (0,05; −2,0) (dời trái ≈ 2,2 u), duỗi ra z +0,7 rồi chạy +x → đoạn ngang trong x 140–940 ở nhịp b
  // DUYET_NHAP_1 mục 2: mao mạch chính cùng kiểu chấm (#B3121F viền #6E0A14), dày 8–10 px (r 0,042 → tóc : mao mạch ≈ 8,3), dài x ≈ 170–900 ở nhịp b
  const MC = cand.reduce((b, c) => ((c[0] - 0.05) ** 2 + (c[1] + 2.0) ** 2 < (b[0] - 0.05) ** 2 + (b[1] + 2.0) ** 2 ? c : b)), MX = MC[0], MY = MC[1], HY = MY + 1.1;
  const MR = 0.042, mpts = (dz) => [[MX, MY, -0.05], [MX, MY, 0.42 + dz], [MX + 0.16, MY, 0.64 + dz], [MX + 0.5, MY, 0.7 + dz], [MX + 2.3, MY, 0.7 + dz], [MX + 4.1, MY, 0.7 + dz]];
  const main = createThread(ctx, { points: mpts(0), radius: MR, tip: false, name: 'mao_mach_chinh', material: new THREE.MeshBasicMaterial({ color: CAP_RIM, toneMapped: false }), castShadow: false });
  const mainCore = createThread(ctx, { points: mpts(0.3 * MR), radius: 0.72 * MR, tip: false, name: 'mao_mach_chinh_loi', material: new THREE.MeshBasicMaterial({ color: CAP_CORE, toneMapped: false }), castShadow: false });
  group.add(main.group, mainCore.group);
  const HX = 2.2;
  const mus = {
    group, hair, main, capsMesh: capIM, fibersIn: fIn.length, capsIn: capsIn.length, capsTotal: caps.length, brackets,
    subject: { center: [0, 0, 0], size: [10, 10, 0.2] },
    update(T, u = {}) {
      const dim = clamp(u.dim ?? 0);
      // ngoài ô: tối 25 % + giảm bão hoà 30 % (DUYET_NHAP_1 mục 1)
      if (Math.abs(dim - lastDim) > 1e-4) { lastDim = dim; fib.forEach((f, k) => { tmpC.copy(f.c); if (!f.inS) { tmpC.multiplyScalar(1 - 0.25 * dim); const L = 0.2126 * tmpC.r + 0.7152 * tmpC.g + 0.0722 * tmpC.b; tmpC.lerp(_C1.setRGB(L, L, L), 0.3 * dim); } fibIM.setColorAt(k, tmpC); }); fibIM.instanceColor.needsUpdate = true; }
      const bk = clamp(u.brackets ?? 0), ba = clamp(u.bracketAlpha ?? 1); brM.opacity = ba; brackets.forEach((b) => { b.visible = bk > 0.002 && ba > 0.002; b.scale.setScalar(Math.max(0.002, bk)); });
      const r = u.capR ?? 0.06, pop = u.pop || [-1e9, -1e9 + 1];
      { const cd = 0.55 * clamp(u.capDim ?? 0); capM.color.copy(CAP_RIM).lerp(GAP_C, cd * 0.8); capCoreM.color.copy(CAP_CORE).lerp(GAP_C, cd * 0.8); }   // nhịp b: mao mạch thường nhạt về màu khe, mao mạch chính giữ nguyên
      caps.forEach((c, k) => {
        const tA = lerp(pop[0], pop[1], c.order), x = (T - tA) / 0.12;
        const s = x <= 0 ? 0 : x >= 1 ? 1 : (x < 0.6 ? 1.25 * sm(x / 0.6) : 1.25 - 0.25 * sm((x - 0.6) / 0.4));
        const M = s < 0.01 ? HIDDEN : _M4.compose(_V.set(c.x, c.y, 0), _Q.identity(), _S.set(r * s, r * s, 1)); capIM.setMatrixAt(k, M); capCore.setMatrixAt(k, M);
      });
      capIM.instanceMatrix.needsUpdate = true; capCore.instanceMatrix.needsUpdate = true;
      const hk = clamp(u.hair ?? 0); hair.visible = hk > 0.002; hair.position.set(HX - 18 * (1 - hk), HY, 0.7);
      main.setProgress(u.main ?? 0); mainCore.setProgress(u.main ?? 0);
    },
    anchors() {
      const w = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z));
      return { square_tl: w(-5, 5, 0.05), square_center: w(0, 0, 0), hair: w(hair.position.x - 1.5, HY, 0.7), capillary_main: main.progress > 0.5 ? w(MX + 2.5, MY, 0.7) : w(MX, MY, 0) };
    },
  };
  mus.update(0, {});
  return mus;
}

// ======================================================================================================================
// 2.9 ỐNG ĐONG (S09) — 1 u = 1 cm
// ======================================================================================================================
/**
 * createCylinder(ctx) → cyl
 *  Kính (liquid.js glassMaterial) r trong 6,0, dày 0,35, cao 50 trên đế thép r 8 cao 1,5; 5 vạch khắc trắng ở 8,84 × k cm trên đáy trong
 *  (vạch 5 dày gấp đôi; không chữ số). Máu #B3121E, mép #E0222E (fresnel), mặt khum 0,25 cm.
 *  cyl.setLevel(L cm, waveAmp cm, T) — sóng mặt là hàm của T (shot tự cho biên độ tắt dần 0,6 → 0 trong 0,6 s) · cyl.levelForLiters(l) = 8,84 × l
 *  cyl.anchors() { surface, mouth, mark5, base } · cyl.subject = { center: [0, 26, 0], size: [16, 52, 16] }
 */
export function createCylinder(ctx) {
  const group = new THREE.Group(); group.name = 'ong_dong';
  const RI = 6.0, RO = 6.35, Y0 = 1.5, FLOOR = 0.5, TOP = Y0 + 50, Lmark = 8.84;
  const prof = [[0.001, Y0], [RO - 0.2, Y0], [RO, Y0 + 0.2], [RO, TOP - 0.1], [RO - 0.05, TOP], [RI + 0.05, TOP], [RI, TOP - 0.1], [RI, Y0 + FLOOR + 0.2], [RI - 0.2, Y0 + FLOOR], [0.001, Y0 + FLOOR]];
  const glassG = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96);
  const gm = glassMaterial(ctx, { env: 1.3, base: 0.02, edge: '#7FA9B0' }); gm.side = THREE.FrontSide; gm.depthWrite = true;   // ghi depth: DOF không nhoè kính
  const glass = new THREE.Mesh(glassG, gm); glass.name = 'ong_kinh'; glass.renderOrder = 20; tag(glass, 'camIgnore'); group.add(glass);
  const steel = new THREE.MeshPhysicalMaterial({ color: '#9AA3A6', metalness: 0.9, roughness: 0.3, clearcoat: 0.3 }); if (ctx.look?.useEnv) ctx.look.useEnv(steel, 2.4);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, Y0, 64), steel); base.position.y = Y0 / 2; base.castShadow = true; base.receiveShadow = true; base.name = 'de_thep'; group.add(base);
  const markM = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5, emissive: new THREE.Color('#FFFFFF'), emissiveIntensity: 0.3 });
  const lip = new THREE.Mesh(new THREE.TorusGeometry((RI + RO) / 2, (RO - RI) / 2 + 0.03, 10, 96), new THREE.MeshPhysicalMaterial({ color: '#EAF6F8', roughness: 0.08, transmission: 0, transparent: true, opacity: 0.55, clearcoat: 1 }));
  lip.rotation.x = Math.PI / 2; lip.position.y = TOP; lip.name = 'mieng_ong'; lip.renderOrder = 22; group.add(lip);
  for (let k = 1; k <= 5; k++) { const h = k === 5 ? 0.24 : 0.12, m = new THREE.Mesh(new THREE.CylinderGeometry(RO + 0.02, RO + 0.02, h, 96, 1, true), markM); m.position.y = Y0 + FLOOR + Lmark * k; m.name = 'vach_' + k; m.renderOrder = 21; group.add(m); }
  const bloodM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(PAL.blood).multiplyScalar(0.8), roughness: 0.3, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.18, specularIntensity: 0.6 });
  bloodM.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    { float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0); totalEmissiveRadiance += vec3(0.75, 0.016, 0.027) * fr * 0.25; }`); };
  bloodM.customProgramCacheKey = () => 'bv_blood';
  const side = new THREE.Mesh(new THREE.CylinderGeometry(RI - 0.03, RI - 0.03, 1, 96, 1, true), bloodM); side.name = 'mau_than'; group.add(side);
  const NR = 14, NA = 72, sg = new THREE.BufferGeometry(), sp = new Float32Array((NR * NA + 1) * 3), idx = [];
  for (let a = 0; a < NA; a++) { idx.push(0, 1 + (a + 1) % NA, 1 + a); for (let r = 0; r < NR - 1; r++) { const i0 = 1 + r * NA + a, i1 = 1 + r * NA + (a + 1) % NA, j0 = i0 + NA, j1 = i1 + NA; idx.push(i0, i1, j0, i1, j1, j0); } }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setIndex(idx);
  const surf = new THREE.Mesh(sg, bloodM); surf.name = 'mau_mat'; group.add(surf);
  const floorY = Y0 + FLOOR;
  const cyl = {
    group, glass, blood: { side, surf }, subject: { center: [0, 26, 0], size: [16, 52, 16] }, level: 0, markStep: Lmark,
    levelForLiters: (l) => Lmark * l,
    setLevel(L, amp = 0, T = 0) {
      L = Math.max(0, L); this.level = L; const vis = L > 0.05; side.visible = surf.visible = vis; if (!vis) return;
      side.scale.y = L; side.position.y = floorY + L / 2;
      const P = sg.attributes.position; P.setXYZ(0, 0, floorY + L, 0);
      for (let r = 0; r < NR; r++) { const rr = ((r + 1) / NR) * (RI - 0.03); for (let a = 0; a < NA; a++) { const th = (a / NA) * Math.PI * 2, x = Math.cos(th) * rr, z = Math.sin(th) * rr;
        const men = 0.25 * Math.pow(rr / (RI - 0.03), 8), wv = amp * (Math.sin(T * 9.0 + x * 0.5) * 0.7 + Math.cos(T * 7.3 - z * 0.6) * 0.3) * (rr / RI);
        P.setXYZ(1 + r * NA + a, x, floorY + L + men + wv, z); } }
      P.needsUpdate = true; sg.computeVertexNormals(); sg.computeBoundingSphere();
    },
    anchors() { const w = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)); return { surface: w(0, floorY + this.level, 0), mouth: w(0, TOP, 0), mark5: w(RO, floorY + Lmark * 5, 0), base: w(0, Y0, 0) }; },
  };
  cyl.setLevel(0);
  return cyl;
}

// ======================================================================================================================
// 2.10 TIM + SƠ ĐỒ TUẦN HOÀN (S10) — 1 u = 1 cm, mặt phẳng z = 0; tư thế cuối: x_px = 540 + 24 x, y_px = 900 − 24 y
// ======================================================================================================================
export const CIRCUIT = Object.freeze({ branchY: [4, 0.25, -3.5, -7.25, -11], xL: -13, xR: 13, heart: [0, 11, 1], heartH: 7.5 });
/**
 * createCircuit(ctx) → cir   (async)
 *  Tim SDF (2 thuỳ ellipsoid 2,3 × 2,6 × 2,0 lệch ± 1,5, nghiêng 12°, mỏm nón dưới-trái, smooth-min 0,8), cao 7,5, tâm (0; 11; 1),
 *  soft.tissue cơ #B3262E ướt 1 + mạch vành #7A2A55; ống góp động mạch đỏ r 0,9 (tim → x −13 → y −11), ống góp tĩnh mạch tím r 0,9
 *  (x +13, y −11 → tim); 5 nhánh r 0,55 ở y 4 / 0,25 / −3,5 / −7,25 / −11, giữa (x −3…3) tách bó 5 mao mạch r 0,14 toả ± 0,9 rồi chập
 *  (nửa trái đỏ, nửa phải tím). Thành bán trong (soft.vessel, opacity 0,55) + 600 hồng cầu size 0,28 chạy theo t.
 *  cir.update(T, { phase (sóng máu 0..1: 0–0,25 phủ ống góp đỏ → ở 0,25 cả 5 cửa nhánh cùng sáng; 0,25–0,75 năm đoạn sáng cùng hoành độ;
 *                   0,75–1 gom lên ống góp tím), flash (0..1: cả 5 nhánh loé 0,6), beat (biên độ thêm của nhịp tim: 0,05 → scale 1,12) })
 *  cir.bandX(phase) → hoành độ đoạn sáng (cho "Tự kiểm") · cir.heartScale(T, beat) · cir.anchors() { heart, top_branch, bottom_branch, aorta, vein }
 */
export async function createCircuit(ctx) {
  const soft = await softOf(ctx);
  const { polygonize, sdEllipsoid, smin } = await import('../../characters/sdf.js');
  const group = new THREE.Group(); group.name = 'so_do_tuan_hoan';
  const tilt = 12 * D2R, ct = Math.cos(tilt), st2 = Math.sin(tilt);
  const roundCone = (p, a, b, r0, r1) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2);
    return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - lerp(r0, r1, t); };
  const sdf = (x, y, z) => {
    const X = x * ct + y * st2, Y = -x * st2 + y * ct;
    const l1 = sdEllipsoid([X + 1.5, Y - 1.1, z], [2.3, 2.6, 2.0]), l2 = sdEllipsoid([X - 1.5, Y - 1.1, z], [2.3, 2.6, 2.0]);
    const cone = roundCone([X, Y, z], [0.0, 0.2, 0], [-0.6, -3.8, 0.1], 2.4, 0.35);
    return smin(smin(l1, l2, 0.8), cone, 0.8);
  };
  const pm = polygonize(sdf, { min: [-4.6, -5, -2.6], max: [4.6, 4.4, 2.6], h: 0.12 });
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(pm.positions, 3)); hg.setAttribute('normal', new THREE.BufferAttribute(pm.normals, 3)); hg.setIndex(new THREE.BufferAttribute(pm.indices, 1));
  hg.computeBoundingBox(); const hb = hg.boundingBox.clone(), hc = new THREE.Vector3(); hb.getCenter(hc); hg.translate(-hc.x, -hc.y, -hc.z);
  const hScale = CIRCUIT.heartH / (hb.max.y - hb.min.y);
  const heart = new THREE.Mesh(hg, soft.tissue({ type: 'muscle', color: PAL.heart, wet: 1, scale: 2 })); heart.name = 'tim'; heart.castShadow = true; heart.receiveShadow = true;
  const heartG = new THREE.Group(); heartG.name = 'tim_nhom'; heartG.position.set(...CIRCUIT.heart); heartG.scale.setScalar(hScale); heartG.add(heart); group.add(heartG);
  const proj = (p) => { let [x, y, z] = p; for (let i = 0; i < 6; i++) { const e = 0.01, d = sdf(x, y, z), gx = (sdf(x + e, y, z) - d) / e, gy = (sdf(x, y + e, z) - d) / e, gz = (sdf(x, y, z + e) - d) / e, g2 = gx * gx + gy * gy + gz * gz || 1; x -= (d * gx) / g2; y -= (d * gy) / g2; z -= (d * gz) / g2; } return new THREE.Vector3(x - hc.x, y - hc.y, z - hc.z); };
  const corM = new THREE.MeshStandardMaterial({ color: PAL.vein, roughness: 0.4 });
  for (const line of [[[0.3, 2.6, 2.2], [0.1, 0.5, 2.6], [-0.4, -1.8, 2.2], [-0.6, -3.4, 1.0]], [[-1.8, 2.0, 1.8], [-2.6, 0.2, 1.6], [-2.4, -1.6, 1.4]], [[1.9, 1.8, 1.8], [2.4, 0.0, 1.4], [1.4, -1.9, 1.5]]]) {
    const pts = []; for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < 6; k++) { const a = line[i], b = line[i + 1], u = k / 6; pts.push(proj([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u) + 0.3])); }
    pts.push(proj(line[line.length - 1]));
    heart.add(new THREE.Mesh(tube(pts, 0.07, { segments: pts.length * 2, radial: 6 }), corM));
  }
  const BY = CIRCUIT.branchY, XL = CIRCUIT.xL, XR = CIRCUIT.xR;
  // DUYET 2.3: vòm hai cuống hạ thấp — đường tâm y ≤ 14,1 u (mép ngoài y_px ≥ 540); cuống rời / vào tim ở hông tim
  const artPath = [[-2.0, 12.3, 0.9], [-3.6, 13.5, 0.5], [-6.6, 13.95, 0.2], [-10.4, 13.8, 0], [-12.5, 12.6, 0], [XL, 10.6, 0], [XL, 6, 0], [XL, BY[4], 0]];
  const veinPath = [[XR, BY[4], 0], [XR, 6, 0], [XR, 10.6, 0], [12.5, 12.6, 0], [10.4, 13.8, 0], [6.6, 13.95, 0.2], [3.6, 13.3, 0.5], [2.0, 12.0, 0.9]];
  const curveOf = (pts) => new THREE.CatmullRomCurve3(pts.map(V3), false, 'centripetal', 0.5);
  const cA = curveOf(artPath), cV = curveOf(veinPath), LA = cA.getLength(), LV = cV.getLength();
  const partsR = [], partsP = [];
  const withAttr = (g, fB, fS) => { const P = g.attributes.position, n = P.count, aB = new Float32Array(n), aS = new Float32Array(n); for (let i = 0; i < n; i++) { aB[i] = fB(P.getX(i), P.getY(i)); aS[i] = fS(P.getX(i), P.getY(i), i); } g.setAttribute('aB', new THREE.BufferAttribute(aB, 1)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1)); return g; };
  { const n = 220, g = tube(cA.getSpacedPoints(n), 0.9, { segments: n, radial: 20 }); withAttr(g, () => -1, (x, y, i) => clamp((Math.floor(i / 21) - 3) / n)); partsR.push(g); }
  { const n = 220, g = tube(cV.getSpacedPoints(n), 0.9, { segments: n, radial: 20 }); withAttr(g, () => 5, (x, y, i) => clamp((Math.floor(i / 21) - 3) / n)); partsP.push(g); }
  const bundles = [];
  const sx = (x) => clamp((x - XL) / (XR - XL));
  BY.forEach((y, bi) => {
    partsR.push(withAttr(tube([[XL, y, 0], [-3, y, 0]], 0.55, { segments: 40, radial: 14 }), () => bi, (x) => sx(x)));
    partsP.push(withAttr(tube([[3, y, 0], [XR, y, 0]], 0.55, { segments: 40, radial: 14 }), () => bi, (x) => sx(x)));
    const caps5 = [];
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 0.45, mid = []; for (let i = 0; i <= 24; i++) { const x = lerp(-3.3, 3.3, i / 24), w = Math.sin(Math.PI * clamp((x + 3.0) / 6.0)); mid.push(new THREE.Vector3(x, y + off * Math.pow(Math.max(0, w), 0.6), 0)); }
      caps5.push(mid);
      partsR.push(withAttr(tube(mid.slice(0, 13), 0.14, { segments: 24, radial: 8 }), () => bi, (x) => sx(x)));
      partsP.push(withAttr(tube(mid.slice(12), 0.14, { segments: 24, radial: 8 }), () => bi, (x) => sx(x)));
    }
    bundles.push(caps5);
  });
  for (const y of BY) { partsR.push(withAttr(new THREE.SphereGeometry(0.62, 16, 12).translate(-3.05, y, 0), () => -9, () => 0)); partsP.push(withAttr(new THREE.SphereGeometry(0.62, 16, 12).translate(3.05, y, 0), () => -9, () => 0)); }
  partsR.push(withAttr(new THREE.SphereGeometry(0.95, 20, 14).translate(XL, BY[4], 0), () => -9, () => 0)); partsP.push(withAttr(new THREE.SphereGeometry(0.95, 20, 14).translate(XR, BY[4], 0), () => -9, () => 0));
  const U = { uPhase: { value: 0 }, uFlash: { value: 0 }, uLA: { value: LA }, uLV: { value: LV } };
  const glowPatch = (m) => { const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { if (ob) ob.call(this, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'attribute float aB; attribute float aS; varying float vB; varying float vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = aB; vS = aS;');
      sh.fragmentShader = 'uniform float uPhase, uFlash, uLA, uLV; varying float vB; varying float vS;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      { float ph = uPhase, e = 0.0;
        if (vB < -0.5 && vB > -1.5) { float f = clamp(ph / 0.25, 0.0, 1.0) * uLA, s = vS * uLA; float on = step(0.001, ph) * step(s, f + 0.01);
          float band = (1.0 - smoothstep(0.0, 3.0, f - s)) * on * (1.0 - smoothstep(0.25, 0.32, ph)); float fillk = on * 0.45 * (1.0 - smoothstep(0.25, 0.4, ph)); e = max(band * 0.9, fillk); }
        else if (vB > 4.5) { float g = clamp((ph - 0.75) / 0.25, 0.0, 1.0), f = g * uLV, s = vS * uLV; float on = step(0.75, ph) * step(s, f + 0.01);
          e = max((1.0 - smoothstep(0.0, 3.0, f - s)) * on * 0.9, on * 0.4); }
        else if (vB > -0.5) { float xc = mix(-13.0, 13.0, clamp((ph - 0.25) / 0.5, 0.0, 1.0)), x = mix(-13.0, 13.0, vS);
          e = (1.0 - smoothstep(0.6, 1.5, abs(x - xc))) * 0.9 * step(0.25, ph) * (1.0 - step(0.77, ph)); e = max(e, uFlash * 0.6); }
        outgoingLight += vec3(1.0, 0.32, 0.26) * e * 2.4; diffuseColor.a = max(diffuseColor.a, min(1.0, e * 1.15)); }
      #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|bv_wave'; m.needsUpdate = true; return m; };
  // thành bán trong: GHI depth (DOF của post đọc depth — không ghi thì thành ống bị nhoè như phông); hồng cầu đục vẽ trước
  // DUYET 2.3: thành đục 0,80 (phía tĩnh mạch dùng nền #551D51: sau đèn + 20 % phông xanh đọc ra ≈ #7A2A55), màu đọc ra đúng #D4202B / #7A2A55 (PBR thường + tự sáng nhẹ theo màu — soft.vessel bạc màu trên phông xanh)
  const mkWall = (color, o2) => { const c = new THREE.Color(color); const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0, emissive: c, emissiveIntensity: o2 ?? 0.3, transparent: true, opacity: 0.8, depthWrite: true }); return glowPatch(m); };
  const meshR = new THREE.Mesh(mergeGeometries(partsR, ['position', 'normal', 'aB', 'aS']), mkWall(PAL.artery)); meshR.name = 'ong_do'; meshR.renderOrder = 5; meshR.userData.sss = 0; group.add(meshR);
  const meshP = new THREE.Mesh(mergeGeometries(partsP, ['position', 'normal', 'aB', 'aS']), mkWall('#551D51', 0.05)); meshP.name = 'ong_tim'; meshP.renderOrder = 5; meshP.userData.sss = 0; group.add(meshP);
  if (ctx.look?.markBloom) { ctx.look.markBloom(meshR); ctx.look.markBloom(meshP); }
  const findS = (curve, y, down) => { let lo = 0, hi = 1; for (let it = 0; it < 30; it++) { const m = (lo + hi) / 2, py = curve.getPointAt(m).y; if (down ? py > y : py < y) lo = m; else hi = m; } return lo; };
  const loops = BY.map((y, bi) => { const sA = findS(cA, y, true), sV = findS(cV, y, false); return { bi, sA, sV, lens: [sA * LA, 9.7, 6.6, 9.7, (1 - sV) * LV] }; });
  const NC = 600, cellG = new THREE.TorusGeometry(0.28 * 0.42, 0.28 * 0.3, 8, 16); cellG.scale(1, 1, 0.6);
  const cells = new THREE.InstancedMesh(cellG, new THREE.MeshStandardMaterial({ color: '#FF8A80', roughness: 0.45, emissive: new THREE.Color('#FF8A80'), emissiveIntensity: 0.3 }), NC);
  cells.name = 'hong_cau'; cells.frustumCulled = false; tag(cells, 'camIgnore', 'qaIgnore'); group.add(cells);
  const cellAt = (k, T, out) => {
    const lp = loops[k % 5], cap = bundles[lp.bi][Math.floor(k / 5) % 5], tot = lp.lens.reduce((a, b) => a + b, 0);
    let s = (((T * 7.5 + H(97, k) * tot) % tot) + tot) % tot; const off = (H(98, k) - 0.5) * 0.5;
    if (s < lp.lens[0]) { cA.getPointAt((s / lp.lens[0]) * lp.sA, out); out.x += off * 0.8; return out; } s -= lp.lens[0];
    if (s < lp.lens[1]) return out.set(lerp(XL, -3.3, s / lp.lens[1]), BY[lp.bi] + off * 0.6, off * 0.3); s -= lp.lens[1];
    if (s < lp.lens[2]) { const f = (s / lp.lens[2]) * 24, i = Math.min(23, Math.floor(f)); return out.copy(cap[i]).lerp(cap[i + 1], f - i); } s -= lp.lens[2];
    if (s < lp.lens[3]) return out.set(lerp(3.3, XR, s / lp.lens[3]), BY[lp.bi] + off * 0.6, off * 0.3); s -= lp.lens[3];
    cV.getPointAt(lp.sV + (s / lp.lens[4]) * (1 - lp.sV), out); out.x += off * 0.8; return out;
  };
  const heartScale = (T, extra = 0) => { const f = (((T * 2) % 1) + 1) % 1, tt = f / 2; const up = tt < 0.08 ? sm(tt / 0.08) : 1 - sm((tt - 0.08) / 0.25); return 1 + (0.07 + extra) * clamp(up); };
  const q = new THREE.Quaternion(), ax = new THREE.Vector3(0.3, 1, 0.2).normalize(), one = new THREE.Vector3(1, 1, 1);
  const cir = {
    group, heart: heartG, walls: [meshR, meshP], cells, loops, subject: { center: [0, 0, 0], size: [30, 30, 4] },
    bandX: (ph) => lerp(XL, XR, clamp((ph - 0.25) / 0.5)), heartScale,
    update(T, u = {}) {
      U.uPhase.value = u.phase ?? 0; U.uFlash.value = u.flash ?? 0;
      heartG.scale.setScalar(hScale * heartScale(T, u.beat ?? 0));
      for (let k = 0; k < NC; k++) { cellAt(k, T, _V); q.setFromAxisAngle(ax, T * 3 + k); cells.setMatrixAt(k, _M4.compose(_V, q, one)); }
      cells.instanceMatrix.needsUpdate = true;
    },
    anchors() { const w = (x, y, z) => group.localToWorld(new THREE.Vector3(x, y, z)); return { heart: w(...CIRCUIT.heart), top_branch: w(0, BY[0], 0), bottom_branch: w(0, BY[4], 0), aorta: w(-8, 16.4, 0), vein: w(7.4, 15.4, 0) }; },
  };
  cir.update(0, {});
  return cir;
}
