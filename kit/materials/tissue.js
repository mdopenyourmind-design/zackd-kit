// tissue.js — M7 "Da và mô mềm": LÕI vật liệu mềm (softMaterial) + mô cắt lớp (tissue) + mạch máu (vesselMaterial)
// + tiện ích hình học (displaceByField, domeField, lobules, fiberBundle, setSoftAttr).
//
// Mọi vật liệu của M7 là MeshPhysicalMaterial r186 được vá bằng onBeforeCompile, nên vẫn nhận đèn / bóng đổ / env của M2.
// Phần vá (bật theo define, tham số qua uniform riêng của từng vật liệu):
//   SOFT_SSS    tán xạ giả: wrap lighting theo kênh màu (đỏ loang xa nhất) × độ cong màn hình, mép bóng đổ ngả đỏ
//   SOFT_TRANS  thấu quang nhanh kiểu DICE: ánh sáng KHÔNG bị che (trước khi nhân bóng) đi xuyên phần mỏng, ngược sáng
//   SOFT_LOBE2  thùy specular thứ hai (dầu da / màng ướt: thùy rộng + thùy sắc)
//   SOFT_PAT    vi cấu trúc thủ tục 3D theo hệ vật thể: cells (tiểu thùy / tế bào), fibers (collagen), muscle (thớ), pores, mottle
//               → bump theo đơn vị thế giới + tối khe (cavity) + đổi tông từng ô
//   SOFT_INNER  lớp bên trong nhìn xuyên (parallax theo hướng nhìn): cảm giác thạch có chiều sâu khi máy di chuyển
//   SOFT_CAP    mao mạch / tĩnh mạch dưới bề mặt từ texture (triplanar, có parallax chiều sâu)
//   SOFT_COAT   màng ướt: pháp tuyến clearcoat bám dáng lớn nhưng làm mượt vi cấu trúc + gợn + vệt chảy (wet.js)
//   SOFT_GLOW   phát sáng lõi (mủ), SOFT_PULSE nhịp mạch (đẩy đỉnh theo sóng dọc ống), SOFT_ATTR thuộc tính aSoft
// Lọc specular theo phương sai pháp tuyến (chống lấp lánh ở macro) luôn bật.
// Tất định: không ngẫu nhiên / đồng hồ; mọi thay đổi theo thời gian qua setSoftTime(materials, t).
import * as THREE from 'three';
import { COLOR } from '../core/tokens.js';
import { mulberry32, createNoise } from '../core/util.js';

export const SOFT_VERSION = '0.8.0';

// ------------------------------------------------------------------------------------------
// GLSL dùng chung
// ------------------------------------------------------------------------------------------
const GLSL_NOISE = /* glsl */`
float sk_h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 sk_h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float sk_gn(vec3 p){                       // gradient noise, -1..1
  vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  #define SKG(o) dot(sk_h33(i + o) * 2. - 1., f - o)
  float a = SKG(vec3(0,0,0)), b = SKG(vec3(1,0,0)), c = SKG(vec3(0,1,0)), d = SKG(vec3(1,1,0));
  float e = SKG(vec3(0,0,1)), g = SKG(vec3(1,0,1)), h = SKG(vec3(0,1,1)), k = SKG(vec3(1,1,1));
  #undef SKG
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z) * 1.6;
}
float sk_fbm(vec3 p){ float s = 0., a = 0.5; for (int i = 0; i < 4; i++) { s += a * sk_gn(p); p = p * 2.03 + 11.7; a *= 0.5; } return s * 0.5 + 0.5; }
vec3 sk_vor(vec3 p, float jit){            // x = F1, y = F2, z = id ô
  vec3 i = floor(p), f = fract(p); float d1 = 8., d2 = 8., id = 0.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 o = vec3(float(x), float(y), float(z)), r = o + sk_h33(i + o) * jit - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = sk_h13(i + o + 7.13); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
`;

// Vá RE_Direct_Physical: diffuse dùng wrap theo kênh + bóng loang đỏ; thêm thấu quang và thùy specular 2.
function patchedPhysicalPars() {
  const src = THREE.ShaderChunk.lights_physical_pars_fragment;
  const a = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;';
  const b = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );\n}';
  const i1 = src.indexOf('void RE_Direct_Physical'), ia = src.indexOf(a, i1), ib = src.indexOf(b, i1);
  if (i1 < 0 || ia < 0 || ib < 0) { console.warn('[soft] không vá được RE_Direct_Physical (three đổi chunk?) — dùng chiếu sáng chuẩn'); return src; }
  const head = /* glsl */`
	float dotNLr = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( dotNLr );
	vec3 irradiance = dotNL * directLight.color;
	vec3 diffIrr = irradiance;
	#ifdef SOFT_SSS
	{
		float lu = max( max( softLightU.r, softLightU.g ), max( softLightU.b, 1e-6 ) );
		float sh = clamp( max( max( directLight.color.r, directLight.color.g ), directLight.color.b ) / lu, 0., 1. );
		vec3 bleed = 1. / ( 1. + uSssBleed * uSssScatter );
		vec3 shT = pow( vec3( sh ), bleed );                              // mép bóng ngả đỏ: kênh đỏ "lọt" vào vùng tối xa hơn
		vec3 w = uSssWrap * uSssScatter * softCurv;
		vec3 wr = saturate( ( dotNLr + w ) / ( 1. + w ) );
		wr = wr * wr * ( 1. + 0.5 * w ) / ( 1. + 0.5 * w * wr + 1e-4 ); // giữ năng lượng gần đúng, dáng mềm
		diffIrr = wr * softLightU * shT;
	}
	#endif`;
  const tail = /* glsl */`
	reflectedLight.directDiffuse += diffIrr * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
	#ifdef SOFT_TRANS
	{
		vec3 Lt = normalize( directLight.direction + geometryNormal * uTrans.z );
		float vt = pow( saturate( dot( geometryViewDir, -Lt ) ), uTrans.y ) * uTrans.x + uTrans.w;
		float back = 0.35 + 0.65 * saturate( -dotNLr );
		reflectedLight.directDiffuse += softLightU * vt * back * softThin * uTransColor;
		float fw = saturate( -dotNLr * 0.6 + 0.4 );                       // ánh sáng xuyên khối nhỏ: phía khuất đèn sáng lên (giọt, mỡ)
		reflectedLight.directDiffuse += softLightU * fw * fw * uTransFwd * uTransColor * ( 0.4 + 0.6 * softThin );
	}
	#endif
	#ifdef SOFT_LOBE2
	{
		PhysicalMaterial m2 = material;
		m2.roughness = clamp( uLobe2.x, 0.04, 1. );
		reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, m2 ) * uLobe2.y * softLobeMask;
	}
	#endif
}`;
  return src.slice(0, ia) + head + src.slice(ia + a.length, ib) + tail + src.slice(ib + b.length);
}

// Lưu màu đèn TRƯỚC khi nhân bóng (cho thấu quang và bóng loang).
function patchedLightsBegin() {
  let src = THREE.ShaderChunk.lights_fragment_begin;
  for (const f of ['getPointLightInfo( pointLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );']) {
    if (src.includes(f)) src = src.replace(f, f + '\n\t\tsoftLightU = directLight.color;');
  }
  return src;
}

const FRAG_HEAD = /* glsl */`
varying vec3 vSoftP; varying vec3 vSoftN; varying vec3 vSoftVo; varying vec3 vSoftAX; varying vec3 vSoftAY; varying vec3 vSoftAZ;
#ifdef SOFT_ATTR
varying vec2 vSoftA;
#endif
uniform sampler2D tTriN, tTriC, tTriS; uniform vec4 uTri; uniform vec4 uTri2;   // scale, strength, detailMul, detailStrength | colorAmt, specAmt, specRough, -
uniform float uSssWrap, uSssBleed, uCurvScale; uniform vec3 uSssScatter;
uniform vec4 uTrans; uniform vec3 uTransColor; uniform float uTransFwd;
uniform vec2 uLobe2;
uniform vec4 uThin;              // base, edge, edgePow, attrGain
uniform vec4 uPat;               // scale, bump(đv thế giới), cavity, cellEdge
uniform vec3 uPatDir; uniform vec4 uPatVar;   // xyz = hệ số tông ô, w = jitter
uniform vec3 uDeepColor, uEdgeColor; uniform float uDepthAmt;
uniform vec4 uInner; uniform vec3 uInnerDark, uInnerLight;   // amount, depth, scale, contrast
uniform sampler2D tCap; uniform vec4 uCap; uniform vec3 uCapColor;  // amount, scale, depth, bump
uniform vec4 uCoat; uniform vec4 uCoat2; uniform vec3 uCoatDir;      // follow, ripple, rippleScale, streak | streakScale, flow, roughStreak, -
uniform vec3 uMaskColor; uniform vec4 uMask;                         // amount, roughness, clearcoatRough, glowAdd
uniform vec3 uGlowColor; uniform vec2 uGlow;                         // intensity, power
uniform float uTime, uSAA, uRoughVar;
float softThin = 0.; float softCurv = 1.; float softLobeMask = 1.; vec3 softLightU = vec3(0.);
float softH = 0.5; float softCell = 0.; float softMaskV = 0.;
` + GLSL_NOISE;

const FRAG_FUNCS = /* glsl */`
vec3 sk_perturb(vec3 N, float Hw, float fd){
  vec3 sp = -vViewPosition, sX = dFdx(sp), sY = dFdy(sp);
  vec2 dH = vec2(dFdx(Hw), dFdy(Hw));
  vec3 R1 = cross(sY, N), R2 = cross(N, sX);
  float det = dot(sX, R1) * fd;
  vec3 g = sign(det) * (dH.x * R1 + dH.y * R2);
  return normalize(abs(det) * N - g);
}
vec3 sk_tri(sampler2D t, vec3 p, vec3 n){
  vec3 w = pow(abs(n), vec3(4.)); w /= (w.x + w.y + w.z + 1e-5);
  return texture2D(t, p.yz).rgb * w.x + texture2D(t, p.xz).rgb * w.y + texture2D(t, p.xy).rgb * w.z;
}
vec3 sk_unpack(vec3 c){ return c * 2. - 1.; }
// pháp tuyến triplanar (whiteout) trong hệ vật thể → hệ nhìn; không cần UV, tỉ lệ đúng theo đơn vị cảnh
vec3 sk_triNormal(vec3 p, vec3 N, float sc, float st, float dmul, float dst){
  vec3 w = pow(abs(N), vec3(4.)); w /= (w.x + w.y + w.z + 1e-5);
  vec3 q = p * sc, q2 = p * sc * dmul + 0.37;
  vec3 tX = sk_unpack(texture2D(tTriN, q.zy).rgb), tY = sk_unpack(texture2D(tTriN, q.xz).rgb), tZ = sk_unpack(texture2D(tTriN, q.xy).rgb);
  vec3 dX = sk_unpack(texture2D(tTriN, q2.zy).rgb), dY = sk_unpack(texture2D(tTriN, q2.xz).rgb), dZ = sk_unpack(texture2D(tTriN, q2.xy).rgb);
  vec2 gX = tX.xy * st + dX.xy * dst, gY = tY.xy * st + dY.xy * dst, gZ = tZ.xy * st + dZ.xy * dst;
  vec3 nX = vec3(gX + N.zy, abs(N.x)), nY = vec3(gY + N.xz, abs(N.y)), nZ = vec3(gZ + N.xy, abs(N.z));
  nX.z *= sign(N.x); nY.z *= sign(N.y); nZ.z *= sign(N.z);
  vec3 n = normalize(nX.zyx * w.x + nY.xzy * w.y + nZ.xyz * w.z);
  return normalize(n.x * vSoftAX + n.y * vSoftAY + n.z * vSoftAZ);
}
#ifdef SOFT_HOOK_FUNCS
SOFT_HOOK_FUNCS_CODE
#endif
// vi cấu trúc: trả chiều cao 0..1 (1 = đỉnh), softCell = id ô
float sk_pattern(vec3 p){
  float h = 0.5;
#if SOFT_PAT == 1
  // cells: vòm tròn mọng, khe sâu giữa các ô (tiểu thùy mỡ, tế bào biểu bì, mô hạt)
  vec3 v = sk_vor(p * uPat.x, uPatVar.w);
  float e = v.y - v.x; softCell = v.z;
  float sc = clamp(e / uPat.w, 0., 1.);
  h = (1. - (1. - sc) * (1. - sc)) * (0.8 + 0.2 * v.z);                     // vòm tròn, độ dốc hữu hạn ở khe (không viền đen)
  h -= 0.06 * sk_gn(p * uPat.x * 2.7);
#elif SOFT_PAT == 2
  // fibers: bó collagen gợn sóng, chạy theo uPatDir
  vec3 d = normalize(uPatDir), b = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0))), c = cross(d, b);
  vec3 q = vec3(dot(p, d) * 0.22, dot(p, b), dot(p, c)) * uPat.x;
  q.y += 0.35 * sin(q.x * 2.3 + sk_gn(q * 0.5) * 2.0);
  float r1 = 1. - abs(sk_gn(q * vec3(1., 1.6, 1.6)));
  float r2 = 1. - abs(sk_gn(q * vec3(2.1, 3.4, 3.4) + 5.3));
  h = pow(r1, 3.) * 0.7 + pow(r2, 4.) * 0.3;
  softCell = sk_h13(floor(q * vec3(0.5, 1.6, 1.6)));
#elif SOFT_PAT == 3
  // muscle: bó cơ dài (ô kéo giãn theo uPatDir) + thớ mảnh dọc
  vec3 d = normalize(uPatDir), b = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0))), c = cross(d, b);
  vec3 q = vec3(dot(p, d) * 0.12, dot(p, b), dot(p, c)) * uPat.x;
  vec3 v = sk_vor(q, uPatVar.w); softCell = v.z;
  float sc = clamp((v.y - v.x) / uPat.w, 0., 1.); float e = 1. - (1. - sc) * (1. - sc);
  float fib = 0.5 + 0.5 * sin(dot(p, b) * uPat.x * 9.0 + sk_gn(q * 2.) * 1.5);
  h = e * (0.82 + 0.18 * fib);
#elif SOFT_PAT == 4
  // da: nếp mịn CÓ HƯỚNG (họ chính vuông góc uPatDir = vân ngang ở khớp; họ phụ dọc, mờ) — biên độ nhỏ, chỉ lộ ở highlight;
  // lỗ chân lông rất nhỏ, thưa, ngẫu nhiên (~40 % ô). Không dùng lưới đa giác / gân nhiễu (trông như da bò sát).
  vec3 d = normalize(uPatDir), b = normalize(cross(d, abs(d.y) < 0.9 ? vec3(0,1,0) : vec3(1,0,0))), c = cross(d, b);
  vec3 q = vec3(dot(p, d), dot(p, b), dot(p, c)) * uPat.x;
  float w1 = 1. - abs(sk_gn(q * vec3(0.9, 0.12, 0.12) + 1.7));
  float w2 = 1. - abs(sk_gn(q * vec3(0.1, 0.6, 0.6) + 6.1));
  float gro = smoothstep(0.86, 1.0, w1) * 0.7 + smoothstep(0.9, 1.0, w2) * 0.3;
  vec3 v = sk_vor(p * uPat.x * 2.5, 0.9);
  float pit = (1. - smoothstep(0.04, 0.12, v.x)) * step(0.6, v.z);
  h = 1. - 0.35 * gro - 0.45 * pit + 0.05 * sk_gn(p * uPat.x * 1.3);
  softCell = sk_fbm(p * uPat.x * 0.12);                                 // tông loang tần thấp (hồng / vàng nhạt) qua pattern.tint
#elif SOFT_PAT == 5
  // mottle: bề mặt căng phồng (viêm): nhấp nhô mềm + nốt nhỏ
  float m = sk_fbm(p * uPat.x);
  vec3 v = sk_vor(p * uPat.x * 4., 0.9);
  h = m * 0.8 + 0.2 * sqrt(smoothstep(0., 0.5, v.y - v.x));
  softCell = m;
#endif
  return h;
}
`;

const VERT_HEAD = /* glsl */`
varying vec3 vSoftP; varying vec3 vSoftN; varying vec3 vSoftVo; varying vec3 vSoftAX; varying vec3 vSoftAY; varying vec3 vSoftAZ;
#ifdef SOFT_ATTR
attribute vec2 aSoft; varying vec2 vSoftA;
#endif
#ifdef SOFT_PULSE
uniform float uTime; uniform vec4 uPulse;   // amp, freq(sóng / đơn vị uv.x), speed (chu kỳ/s), sharp
#endif
`;

// ------------------------------------------------------------------------------------------
// softMaterial — lõi
// ------------------------------------------------------------------------------------------
const col = (c, d) => (c == null ? new THREE.Color(d) : c.isColor ? c.clone() : new THREE.Color(c));
const vec3 = (v, d) => { const a = v == null ? d : v; return Array.isArray(a) ? new THREE.Vector3(...a) : a.isVector3 ? a.clone() : new THREE.Vector3(a, a, a); };
const PAT = { none: 0, cells: 1, fibers: 2, muscle: 3, pores: 4, mottle: 5 };

/**
 * softMaterial(cfg) → MeshPhysicalMaterial đã vá. Mọi khối con tùy chọn: bỏ = tắt.
 * cfg: { color, roughness, clearcoat, clearcoatRoughness, sheen, sheenColor, sheenRoughness, specularIntensity, ior,
 *        map, normalMap, normalScale, roughnessMap, ..., (truyền thẳng cho MeshPhysicalMaterial)
 *        sss:{ wrap, scatter:[r,g,b], bleed, curv }, trans:{ color, scale, power, distort, ambient },
 *        thin:{ base, edge, edgePow, attr }, lobe2:{ rough, weight }, pattern:{ type, scale, bump, cavity, edge, dir, tint:[r,g,b], jitter },
 *        depth:{ deep, edge, amount }, inner:{ amount, depth, scale, contrast, dark, light }, cap:{ tex, amount, scale, depth, bump, color },
 *        coat:{ follow, ripple, rippleScale, streak, streakScale, flow, roughStreak, dir }, mask:{ color, amount, roughness, clearcoatRoughness, glow },
 *        glow:{ color, intensity, power }, pulse:{ amp, freq, speed, sharp }, attr:bool, saa, roughVar }
 */
export function softMaterial(cfg = {}) {
  const P = {};
  for (const k of ['color', 'roughness', 'metalness', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenColor', 'sheenRoughness', 'specularIntensity', 'specularColor', 'ior',
    'map', 'normalMap', 'normalScale', 'roughnessMap', 'aoMap', 'aoMapIntensity', 'transparent', 'opacity', 'side', 'depthWrite', 'emissive', 'emissiveIntensity', 'flatShading'])
    if (cfg[k] !== undefined) P[k] = cfg[k];
  if (P.clearcoat === undefined) P.clearcoat = cfg.coat ? 1 : 0;
  if (P.roughness === undefined) P.roughness = 0.45;
  if (P.metalness === undefined) P.metalness = 0;
  const m = new THREE.MeshPhysicalMaterial(P);
  softify(m, cfg);
  return m;
}

/** softify(material, cfg): vá một MeshPhysicalMaterial bất kỳ (gọi lại để đổi cấu hình; nhớ material.needsUpdate). */
export function softify(m, cfg = {}) {
  const defines = { SOFT: '' };
  const U = m.userData.softU || {
    uSssWrap: { value: 0 }, uSssBleed: { value: 0 }, uSssScatter: { value: new THREE.Vector3(1, 0.4, 0.25) }, uCurvScale: { value: 0 },
    uTrans: { value: new THREE.Vector4(0, 4, 0.3, 0) }, uTransColor: { value: new THREE.Color(1, 0.3, 0.2) }, uTransFwd: { value: 0 },
    uLobe2: { value: new THREE.Vector2(0.2, 0) },
    uThin: { value: new THREE.Vector4(0, 0, 2, 1) },
    uPat: { value: new THREE.Vector4(10, 0, 0, 0.3) }, uPatDir: { value: new THREE.Vector3(1, 0, 0) }, uPatVar: { value: new THREE.Vector4(0, 0, 0, 1) },
    uDeepColor: { value: new THREE.Color(0.5, 0.1, 0.1) }, uEdgeColor: { value: new THREE.Color(1, 0.6, 0.5) }, uDepthAmt: { value: 0 },
    uInner: { value: new THREE.Vector4(0, 0.05, 6, 1) }, uInnerDark: { value: new THREE.Color(0.7, 0.55, 0.55) }, uInnerLight: { value: new THREE.Color(1.1, 1.05, 1.0) },
    tCap: { value: null }, uCap: { value: new THREE.Vector4(0, 1, 0, 0) }, uCapColor: { value: new THREE.Color(0.55, 0.05, 0.08) },
    uCoat: { value: new THREE.Vector4(0.6, 0, 20, 0) }, uCoat2: { value: new THREE.Vector4(8, 0.05, 0.25, 0) }, uCoatDir: { value: new THREE.Vector3(0, -1, 0) },
    uMaskColor: { value: new THREE.Color(1, 0.2, 0.1) }, uMask: { value: new THREE.Vector4(0, 0.3, 0.05, 0) },
    uGlowColor: { value: new THREE.Color(1, 0.9, 0.4) }, uGlow: { value: new THREE.Vector2(0, 1) },
    uTime: { value: 0 }, uSAA: { value: 1 }, uRoughVar: { value: 0 },
    uPulse: { value: new THREE.Vector4(0, 3, 1, 4) },
    tTriN: { value: null }, tTriC: { value: null }, tTriS: { value: null }, uTri: { value: new THREE.Vector4(1, 1, 3.7, 0.3) }, uTri2: { value: new THREE.Vector4(0, 0, 0.3, 0) },
  };
  m.userData.softU = U;
  m.userData.softCfg = cfg;
  const s = cfg.sss;
  if (s) {
    defines.SOFT_SSS = '';
    U.uSssWrap.value = s.wrap ?? 0.6; U.uSssBleed.value = s.bleed ?? 2.0; U.uSssScatter.value.copy(vec3(s.scatter, [1, 0.42, 0.26])); U.uCurvScale.value = s.curv ?? 0;
  }
  const t = cfg.trans;
  if (t) { defines.SOFT_TRANS = ''; U.uTrans.value.set(t.scale ?? 1, t.power ?? 3, t.distort ?? 0.35, t.ambient ?? 0.05); U.uTransColor.value.copy(col(t.color, '#ff5a3c')); U.uTransFwd.value = t.forward ?? 0; }
  const th = cfg.thin || {};
  U.uThin.value.set(th.base ?? 0.25, th.edge ?? 0.5, th.edgePow ?? 2.2, th.attr ?? 1);
  if (cfg.lobe2) { defines.SOFT_LOBE2 = ''; U.uLobe2.value.set(cfg.lobe2.rough ?? 0.2, cfg.lobe2.weight ?? 0.5); }
  const pt = cfg.pattern;
  defines.SOFT_PAT = pt && PAT[pt.type] ? PAT[pt.type] : 0;
  if (pt) {
    U.uPat.value.set(pt.scale ?? 10, pt.bump ?? 0.01, pt.cavity ?? 0.4, pt.edge ?? 0.3);
    U.uPatDir.value.copy(vec3(pt.dir, [1, 0, 0])).normalize();
    const tv = pt.tint ?? [0.12, 0.08, 0.06]; U.uPatVar.value.set(tv[0], tv[1], tv[2], pt.jitter ?? 1);
  }
  const d = cfg.depth;
  if (d) { U.uDepthAmt.value = d.amount ?? 1; U.uDeepColor.value.copy(col(d.deep, '#5a0f10')); U.uEdgeColor.value.copy(col(d.edge, '#ff9a80')); }
  const inn = cfg.inner;
  if (inn) {
    defines.SOFT_INNER = '';
    U.uInner.value.set(inn.amount ?? 0.4, inn.depth ?? 0.05, inn.scale ?? 6, inn.contrast ?? 1);
    U.uInnerDark.value.copy(col(inn.dark, '#b08080')); U.uInnerLight.value.copy(col(inn.light, '#ffffff'));
  }
  const cp = cfg.cap;
  if (cp && cp.tex) {
    defines.SOFT_CAP = ''; U.tCap.value = cp.tex;
    U.uCap.value.set(cp.amount ?? 0.5, cp.scale ?? 1, cp.depth ?? 0.02, cp.bump ?? 0.002); U.uCapColor.value.copy(col(cp.color, '#7a0a10'));
  }
  const co = cfg.coat;
  if (co) {
    defines.SOFT_COAT = '';
    U.uCoat.value.set(co.follow ?? 0.55, co.ripple ?? 0.0015, co.rippleScale ?? 18, co.streak ?? 0.4);
    U.uCoat2.value.set(co.streakScale ?? 9, co.flow ?? 0.0, co.roughStreak ?? 0.35, 0);
    U.uCoatDir.value.copy(vec3(co.dir, [0, -1, 0])).normalize();
  }
  const mk = cfg.mask;
  if (mk) { U.uMaskColor.value.copy(col(mk.color, COLOR.dermisInflamed)); U.uMask.value.set(mk.amount ?? 1, mk.roughness ?? -1, mk.clearcoatRoughness ?? -1, mk.glow ?? 0); }
  const gl = cfg.glow;
  if (gl) { defines.SOFT_GLOW = ''; U.uGlowColor.value.copy(col(gl.color, COLOR.pus)); U.uGlow.value.set(gl.intensity ?? 0.5, gl.power ?? 1.5); }
  const pu = cfg.pulse;
  if (pu) { defines.SOFT_PULSE = ''; U.uPulse.value.set(pu.amp ?? 0.01, pu.freq ?? 3, pu.speed ?? 1.2, pu.sharp ?? 4); }
  if (cfg.attr) defines.SOFT_ATTR = '';
  const tri = cfg.tri;
  if (tri && tri.normal) {
    defines.SOFT_TRI = '';
    U.tTriN.value = tri.normal; U.tTriC.value = tri.color || tri.normal; U.tTriS.value = tri.spec || tri.normal;
    U.uTri.value.set(tri.scale ?? 1, tri.strength ?? 1, tri.detail ?? 3.7, tri.detailStrength ?? 0.35);
    U.uTri2.value.set(tri.color ? (tri.colorAmt ?? 0.5) : 0, tri.spec ? (tri.specAmt ?? 0.6) : 0, tri.specRough ?? 0.25, 0);
  }
  const hk = cfg.hook;
  if (hk) {
    for (const [k, v] of Object.entries(hk.uniforms || {})) U[k] = v.value !== undefined ? v : { value: v };
    for (const st of ['funcs', 'map', 'rough', 'height']) if (hk[st]) defines['SOFT_HOOK_' + st.toUpperCase()] = '';
  }
  m.userData.softHook = hk || null;
  U.uSAA.value = cfg.saa ?? 1;
  U.uRoughVar.value = cfg.roughVar ?? 0;
  const old = m.defines || {}; for (const k of Object.keys(old)) if (k.startsWith('SOFT')) delete old[k];
  m.defines = Object.assign(old, defines);
  m.onBeforeCompile = softCompile;
  // softTag (createSoft gán = id cảnh): mỗi cảnh có chương trình shader riêng → kết quả không phụ thuộc cảnh nào biên dịch trước
  m.customProgramCacheKey = () => 'soft:' + (m.userData.softTag || '') + JSON.stringify(m.defines) + (hk ? JSON.stringify([hk.funcs, hk.map, hk.rough, hk.height, hk.head]) : '');
  m.needsUpdate = true;
  return m;
}

function softCompile(sh) {
  Object.assign(sh.uniforms, this.userData.softU);
  // ---------- vertex
  sh.vertexShader = VERT_HEAD + sh.vertexShader
    .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
#ifdef SOFT_PULSE
  { float ph = fract(uv.x * uPulse.y - uTime * uPulse.z); float w = pow(0.5 + 0.5 * cos(ph * 6.2831853), uPulse.w);
    transformed += objectNormal * uPulse.x * w; }
#endif`)
    .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
  {
    vec3 sp = transformed;
    #ifdef USE_INSTANCING
      sp += instanceMatrix[3].xyz;
    #endif
    vSoftP = sp; vSoftN = objectNormal;
    vec3 camO = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    vSoftVo = camO - sp;
    vSoftAX = normalMatrix * vec3(1., 0., 0.); vSoftAY = normalMatrix * vec3(0., 1., 0.); vSoftAZ = normalMatrix * vec3(0., 0., 1.);
    #ifdef SOFT_ATTR
      vSoftA = aSoft;
    #endif
  }`);
  // ---------- fragment
  let f = sh.fragmentShader;
  f = FRAG_HEAD + f.replace('void main() {', FRAG_FUNCS + '\nvoid main() {');
  f = f.replace('#include <lights_physical_pars_fragment>', patchedPhysicalPars());
  f = f.replace('#include <lights_fragment_begin>', patchedLightsBegin());
  f = f.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
  {
    #ifdef SOFT_TRI
    if (uTri2.x > 0.) {
      vec3 tc = sk_tri(tTriC, vSoftP * uTri.x, normalize(vSoftN));
      float l = dot(tc, vec3(0.3, 0.59, 0.11));
      diffuseColor.rgb *= mix(vec3(1.), tc / max(l, 1e-3) * (0.55 + 0.45 * l / 0.5), uTri2.x);
    }
    #endif
    #ifdef SOFT_ATTR
      softMaskV = clamp(vSoftA.y * uMask.x, 0., 1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, uMaskColor, softMaskV);
    #endif
    #if SOFT_PAT > 0
      softH = sk_pattern(vSoftP);
      diffuseColor.rgb *= 1. + (softCell - 0.5) * 2. * uPatVar.xyz;           // tông từng ô
      vec3 crev = mix(diffuseColor.rgb * vec3(0.62, 0.42, 0.4), uDeepColor, 0.25);   // khe: sẫm và ngả đỏ (không đen)
      diffuseColor.rgb = mix(diffuseColor.rgb, crev, uPat.z * (1. - smoothstep(0.0, 0.65, softH)));
    #endif
    #ifdef SOFT_INNER
    {
      vec3 Vo = normalize(vSoftVo);
      vec3 q = (vSoftP - Vo * uInner.y) * uInner.z;
      float n1 = sk_fbm(q), n2 = sk_fbm(q * 2.3 + 4.1 - Vo * uInner.y * uInner.z * 0.6);
      float n = smoothstep(0.5 - 0.25 * uInner.w, 0.5 + 0.25 * uInner.w, n1 * 0.65 + n2 * 0.35);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(uInnerDark, uInnerLight, n), uInner.x);
    }
    #endif
    #ifdef SOFT_CAP
    {
      vec3 Vo = normalize(vSoftVo);
      vec3 q = (vSoftP - Vo * uCap.z) * uCap.y;
      vec3 c = sk_tri(tCap, q, normalize(vSoftN));
      float line = clamp((c.g * 1.6 - c.r * 0.9) * -2.2 + 0.1, 0., 1.);      // texture Organic_Matter_001: mạch = đỏ đậm, xanh thấp
      line = smoothstep(0.15, 0.8, line);
      diffuseColor.rgb = mix(diffuseColor.rgb, uCapColor, line * uCap.x);
    }
    #endif
    #ifdef SOFT_HOOK_MAP
    SOFT_HOOK_MAP_CODE
    #endif
  }`);
  f = f.replace('#include <roughnessmap_fragment>', /* glsl */`#include <roughnessmap_fragment>
  #ifdef SOFT_ATTR
    if (uMask.y >= 0.) roughnessFactor = mix(roughnessFactor, uMask.y, softMaskV);
  #endif
  #if SOFT_PAT > 0
    roughnessFactor = clamp(roughnessFactor + uRoughVar * (0.5 - softH), 0.04, 1.);
  #endif
  #ifdef SOFT_TRI
  if (uTri2.y > 0.) {
    float sp = dot(sk_tri(tTriS, vSoftP * uTri.x * 0.5, normalize(vSoftN)), vec3(0.333));
    roughnessFactor = clamp(roughnessFactor + (0.5 - sp) * uTri2.z, 0.05, 1.);
    softLobeMask = mix(1., smoothstep(0.2, 0.8, sp), uTri2.y);
  }
  #endif
  #ifdef SOFT_HOOK_ROUGH
  SOFT_HOOK_ROUGH_CODE
  #endif`);
  f = f.replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  #ifdef SOFT_TRI
    normal = sk_triNormal(vSoftP, normalize(vSoftN), uTri.x, uTri.y, uTri.z, uTri.w) * (gl_FrontFacing ? 1. : -1.);
  #endif
  {
    float Hw = 0.;
    #ifdef SOFT_HOOK_HEIGHT
    SOFT_HOOK_HEIGHT_CODE
    #endif
    #if SOFT_PAT > 0
      Hw += softH * uPat.y;
    #endif
    #ifdef SOFT_CAP
    {
      vec3 Vo = normalize(vSoftVo);
      vec3 c = sk_tri(tCap, (vSoftP - Vo * uCap.z) * uCap.y, normalize(vSoftN));
      Hw += smoothstep(0.15, 0.8, clamp((c.g * 1.6 - c.r * 0.9) * -2.2 + 0.1, 0., 1.)) * uCap.w;
    }
    #endif
    normal = sk_perturb(normal, Hw, faceDirection);
  }`);
  f = f.replace('#include <clearcoat_normal_fragment_maps>', /* glsl */`#include <clearcoat_normal_fragment_maps>
  #if defined(USE_CLEARCOAT) && defined(SOFT_COAT)
  {
    clearcoatNormal = normalize(mix(nonPerturbedNormal, normal, uCoat.x));
    vec3 d = uCoatDir;
    vec3 p = vSoftP;
    float rip = sk_gn(p * uCoat.z) * 0.6 + sk_gn(p * uCoat.z * 2.3 + 3.7) * 0.4;
    float along = dot(p, d);
    vec3 pp = p - d * along;
    float st = 1. - abs(sk_gn(vec3(pp * uCoat2.x * vec3(1.0)) + vec3(0., along * uCoat2.x * 0.08 + uTime * uCoat2.y, 0.)));
    st = smoothstep(0.82, 1.0, st);
    float Hc = rip * uCoat.y + st * uCoat.w * 0.004;
    clearcoatNormal = sk_perturb(clearcoatNormal, Hc, faceDirection);
    softLobeMask = 1. - 0.5 * st;
  }
  #endif`);
  f = f.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
  {
    // độ mỏng (thấu quang + màu theo độ sâu): nền + mép nhìn xiên + thuộc tính aSoft.x
    vec3 Vv = normalize(vViewPosition);
    float nv = abs(dot(nonPerturbedNormal, Vv));
    softThin = uThin.x + uThin.y * pow(1. - nv, uThin.z);
    #ifdef SOFT_ATTR
      softThin += vSoftA.x * uThin.w;
    #endif
    softThin = clamp(softThin, 0., 1.);
    // độ cong màn hình (1 / bán kính, đơn vị thế giới) → wrap mạnh hơn ở chỗ cong gắt (pre-integrated giả)
    float dn = length(fwidth(nonPerturbedNormal)), dp = length(fwidth(vViewPosition));
    softCurv = uCurvScale > 0. ? mix(0.65, 1.5, clamp(dn / max(dp, 1e-6) * uCurvScale, 0., 1.)) : 1.;
    // hấp thụ giả: phần mỏng sáng + bão hòa hơn, phần dày sẫm
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * uDeepColor * 1.6, uEdgeColor, smoothstep(0.05, 0.85, softThin)), uDepthAmt * 0.5);
    #ifdef SOFT_GLOW
      totalEmissiveRadiance += uGlowColor * uGlow.x * pow(nv, uGlow.y) * (0.6 + 0.4 * softH);
    #endif
    #ifdef SOFT_ATTR
      totalEmissiveRadiance += uMaskColor * uMask.w * softMaskV;
    #endif
  }`);
  f = f.replace('#include <lights_physical_fragment>', /* glsl */`#include <lights_physical_fragment>
  {
    // lọc specular theo phương sai pháp tuyến (Tokuyoshi–Kaplanyan): chống lấp lánh khi vi cấu trúc nhỏ hơn điểm ảnh
    vec3 ndx = dFdx(normal), ndy = dFdy(normal);
    float k = min(uSAA * (dot(ndx, ndx) + dot(ndy, ndy)), 0.2);
    float a2 = pow(material.roughness, 4.) + k;
    material.roughness = min(1., pow(a2, 0.25));
    #ifdef USE_CLEARCOAT
      #ifdef SOFT_ATTR
        if (uMask.z >= 0.) material.clearcoatRoughness = mix(material.clearcoatRoughness, uMask.z, softMaskV);
      #endif
      vec3 cdx = dFdx(clearcoatNormal), cdy = dFdy(clearcoatNormal);
      float kc = min(uSAA * (dot(cdx, cdx) + dot(cdy, cdy)), 0.2);
      #ifdef SOFT_COAT
        material.clearcoatRoughness = mix(material.clearcoatRoughness, material.clearcoatRoughness * (1. - uCoat2.z), 1. - softLobeMask);
      #endif
      material.clearcoatRoughness = min(1., pow(pow(material.clearcoatRoughness, 4.) + kc, 0.25));
    #endif
  }`);
  const hk = this.userData.softHook;
  if (hk) {
    if (hk.head) f = hk.head + '\n' + f;
    f = f.replace('SOFT_HOOK_FUNCS_CODE', hk.funcs || '').replace('SOFT_HOOK_MAP_CODE', hk.map || '').replace('SOFT_HOOK_ROUGH_CODE', hk.rough || '').replace('SOFT_HOOK_HEIGHT_CODE', hk.height || '');
  }
  sh.fragmentShader = f;
}

/** Đặt thời gian (giây, tLocal) cho mọi vật liệu mềm có hoạt ảnh (pulse, vệt chảy). Gọi trong update(t). */
export function setSoftTime(materials, t) {
  for (const m of [].concat(materials)) if (m && m.userData.softU) m.userData.softU.uTime.value = t;
}

// ------------------------------------------------------------------------------------------
// tissue — mô cắt lớp
// ------------------------------------------------------------------------------------------
const lighten = (hex, k) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); return new THREE.Color().setHSL(h.h, Math.min(1, h.s * (1 + 0.35 * k)), Math.min(0.92, h.l + (1 - h.l) * 0.4 * k)); };
const darken = (hex, k, hueShift = 0) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); return new THREE.Color().setHSL((h.h + hueShift + 1) % 1, Math.min(1, h.s * 1.1), h.l * (1 - k)); };

// Có pass SSS màn hình của M2 (core/post.js): wrap của vật liệu giảm một nửa để không tán xạ hai lần.
const SCREEN_SSS_WRAP = 0.5;
// cường độ SSS màn hình theo loại mô (mỡ trong nhất, cơ đục nhất)
const TISSUE_SSS = { epidermis: 0.6, dermis: 0.75, inflamed: 0.8, fat: 0.8, muscle: 0.55, granulation: 0.7 };

export const TISSUE_TYPES = Object.freeze({
  epidermis: { color: '#F4A89C', roughness: 0.36, cc: 0.9, ccR: 0.07, pattern: { type: 'cells', scale: 18, bump: 0.006, cavity: 0.7, edge: 0.38, tint: [0.05, 0.07, 0.07], jitter: 0.85 },
    sss: { wrap: 0.55, scatter: [1, 0.5, 0.38] }, trans: 0.35, deep: '#B04A44', edge: '#FFD8CC', inner: 0.15, follow: 0.7, roughVar: 0.12 },
  dermis: { color: COLOR.dermis, roughness: 0.5, cc: 1, ccR: 0.12, specI: 0.3, ripple: 0, streak: 0.25, saa: 2.5, pattern: { type: 'fibers', scale: 9, bump: 0.006, cavity: 0.45, edge: 0.3, tint: [0.08, 0.1, 0.1] },
    sss: { wrap: 0.75, scatter: [1, 0.38, 0.3] }, trans: 0.5, deep: '#6E1012', edge: '#FF8A6E', inner: 0.35, follow: 0.1, roughVar: 0.06 },
  inflamed: { color: COLOR.dermisInflamed, roughness: 0.46, cc: 1, ccR: 0.11, specI: 0.3, ripple: 0, streak: 0.25, saa: 2.5, pattern: { type: 'mottle', scale: 3.2, bump: 0.008, cavity: 0.35, edge: 0.3, tint: [0.1, 0.12, 0.12] },
    sss: { wrap: 0.85, scatter: [1, 0.33, 0.25] }, trans: 0.6, deep: '#7A0C0A', edge: '#FF7A55', inner: 0.4, follow: 0.12, roughVar: 0.05 },
  fat: { color: COLOR.fat, roughness: 0.3, cc: 1, ccR: 0.055, pattern: { type: 'cells', scale: 22, bump: 0.0012, cavity: 0.2, edge: 0.6, tint: [0.06, 0.08, 0.14], jitter: 1 },
    sss: { wrap: 0.95, scatter: [1, 0.78, 0.32] }, trans: 0.85, fwd: 0.3, transColor: '#FFB238', deep: '#C2561C', edge: '#FFCF6A', inner: 0.3, follow: 0.6, roughVar: 0.12 },
  muscle: { color: COLOR.muscle, roughness: 0.42, cc: 0.7, ccR: 0.12, pattern: { type: 'muscle', scale: 13, bump: 0.008, cavity: 0.6, edge: 0.22, tint: [0.1, 0.12, 0.12], jitter: 1 },
    sss: { wrap: 0.55, scatter: [1, 0.3, 0.26] }, trans: 0.3, deep: '#4A0A0E', edge: '#E8665C', inner: 0.2, follow: 0.5, roughVar: 0.15, sheen: 0.45 },
  granulation: { color: '#D2303A', roughness: 0.3, cc: 1, ccR: 0.04, pattern: { type: 'cells', scale: 40, bump: 0.005, cavity: 0.6, edge: 0.4, tint: [0.1, 0.1, 0.1], jitter: 1 },
    sss: { wrap: 0.8, scatter: [1, 0.3, 0.3] }, trans: 0.5, deep: '#5E0810', edge: '#FF6A6A', inner: 0.25, follow: 0.55, roughVar: 0.1 },
});

/**
 * tissue({ type, wet, translucency, scale, color, dir, inflame, cap, bump }) → vật liệu mô cắt lớp.
 *  type: 'epidermis' | 'dermis' | 'fat' | 'muscle' | 'inflamed' | 'granulation'
 *  wet 0..1 (clearcoat + màng ướt), translucency 0..1 (wrap + thấu quang), scale = nhân mật độ vi cấu trúc (theo đơn vị cảnh),
 *  dir = hướng sợi / thớ (hệ vật thể), inflame = { color, amount } trộn theo aSoft.y (cần geometry có aSoft — setSoftAttr),
 *  cap = texture mao mạch (Organic_Matter_001 COLOR) hoặc { tex, amount, scale }.
 */
export function tissue(o = {}) {
  const T = TISSUE_TYPES[o.type] || TISSUE_TYPES.dermis;
  const wet = o.wet ?? 1, tr = o.translucency ?? 1, sc = o.scale ?? 1;
  const color = o.color || T.color;
  const pat = { ...T.pattern, scale: T.pattern.scale * sc, bump: (o.bump ?? 1) * T.pattern.bump / Math.sqrt(sc), dir: o.dir || T.pattern.dir || [1, 0, 0] };
  const cfg = {
    color, roughness: T.roughness + (1 - wet) * 0.25, clearcoat: T.cc * wet, clearcoatRoughness: T.ccR + (1 - wet) * 0.2,
    specularIntensity: T.specI ?? 0.75, ior: 1.42,     // trung bì: specular lớp nền thấp → highlight chỉ từ clearcoat bám dáng lớn (dải liền, không vụn)
    sheen: T.sheen ? T.sheen : 0.25, sheenColor: lighten(color, 0.8), sheenRoughness: 0.5,
    sss: { wrap: T.sss.wrap * tr * SCREEN_SSS_WRAP, scatter: T.sss.scatter, bleed: 2.2 * tr, curv: 0.12 },
    trans: { color: T.transColor ? new THREE.Color(T.transColor).multiplyScalar(0.9) : lighten(color, 0.5).multiplyScalar(0.8), scale: 1.4 * T.trans * tr, power: 3, distort: 0.4, ambient: 0.04 * tr, forward: (T.fwd ?? 0.08) * tr },
    thin: { base: 0.2 * tr, edge: 0.55 * tr, edgePow: 2.5, attr: 1 },
    lobe2: { rough: 0.6, weight: T.specI ? 0.12 : 0.35 },          // thùy rộng mềm; thùy sắc = clearcoat
    pattern: pat, roughVar: T.roughVar,
    depth: { deep: T.deep, edge: T.edge, amount: 0.8 * tr },
    inner: T.inner ? { amount: T.inner * tr, depth: 0.05 / sc, scale: 7 * sc, contrast: 1.2, dark: darken(color, 0.3), light: '#ffffff' } : null,
    coat: wet > 0 ? { follow: T.follow, ripple: (T.ripple ?? 1) * 0.0006 * wet, rippleScale: 9 * sc, streak: (T.streak ?? 1) * 0.35 * wet, streakScale: 5 * sc, flow: 0.03, roughStreak: T.streak ? 0.15 : 0.4 } : null,
    attr: !!o.inflame || !!o.attr,
    saa: T.saa ?? 1,
  };
  if (cfg.inner) { const dk = new THREE.Color(T.deep); cfg.inner.dark = new THREE.Color(0.6 + 0.4 * dk.r, 0.45 + 0.4 * dk.g, 0.45 + 0.4 * dk.b); }
  if (o.inflame) {
    const inf = o.inflame === true ? {} : o.inflame;
    cfg.mask = { color: inf.color || COLOR.dermisInflamed, amount: inf.amount ?? 1, roughness: inf.roughness ?? 0.44, clearcoatRoughness: inf.clearcoatRoughness ?? 0.11, glow: inf.glow ?? 0.0 };
  }
  const capTex = o.cap && (o.cap.isTexture ? o.cap : o.cap.tex);
  if (capTex) cfg.cap = { tex: capTex, amount: (o.cap.amount ?? 0.55), scale: (o.cap.scale ?? 1.2) * sc, depth: 0.03 / sc, bump: 0.0015, color: o.cap.color || darken(color, 0.4, -0.01) };
  const m = softMaterial(cfg);
  m.name = 'tissue:' + (o.type || 'dermis');
  m.userData.softKind = 'tissue';
  m.userData.envBoost = 1.6 + 1.4 * wet;      // createSoft dùng cho ctx.look.useEnv
  // pass SSS màn hình (M2): cường độ theo loại mô × translucency; bề rộng tương đối (× widthWorld của post) hoặc o.sssWidth
  m.userData.sss = Math.min(1, (TISSUE_SSS[o.type] ?? 0.7) * tr);
  m.userData.sssWidth = o.sssWidth ?? 0.5;
  return m;
}

// ------------------------------------------------------------------------------------------
// vesselMaterial — mạch máu: ướt, hơi bán trong (thành mỏng ở mép sáng + bão hòa, lõi máu sẫm), có nhịp
// ------------------------------------------------------------------------------------------
export function vesselMaterial(o = {}) {
  const vein = o.type === 'vein';
  const base = o.color || (vein ? COLOR.vein : COLOR.artery);
  const pulse = o.pulse ?? (vein ? 0.3 : 1);
  const m = softMaterial({
    color: base, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 0.8, ior: 1.4,
    sheen: 0.35, sheenColor: lighten(base, 0.9), sheenRoughness: 0.4,
    sss: { wrap: 0.8 * SCREEN_SSS_WRAP, scatter: vein ? [1, 0.45, 0.6] : [1, 0.3, 0.28], bleed: 2, curv: 0.15 },
    trans: { color: vein ? '#C04A86' : '#FF4A3A', scale: 1.1, power: 2.5, distort: 0.5, ambient: 0.06, forward: 0.12 },
    thin: { base: 0.1, edge: 0.9, edgePow: 1.6, attr: 0 },
    lobe2: { rough: 0.55, weight: 0.3 },
    depth: { deep: vein ? '#2A0A2A' : '#5A0408', edge: vein ? '#C76AA8' : '#FF6A5A', amount: 1.0 },
    // dòng máu nhìn xuyên thành mạch: lớp trong chạy dọc ống
    inner: { amount: 0.35, depth: 0.012, scale: 30, contrast: 1.5, dark: vein ? '#7a5070' : '#8a4848', light: '#ffffff' },
    pattern: { type: 'fibers', scale: 40, bump: 0.00012, cavity: 0.06, edge: 0.3, dir: [1, 0, 0], tint: [0.03, 0.03, 0.03] },
    coat: { follow: 0.2, ripple: 0.0002, rippleScale: 25, streak: 0.0, streakScale: 10, flow: 0, roughStreak: 0.2 },
    pulse: pulse > 0 ? { amp: 0.06 * pulse * (o.radius ?? 0.05), freq: o.waves ?? 2, speed: o.speed ?? 1.15, sharp: 6 } : null,
    saa: 1,
  });
  m.name = 'vessel:' + (vein ? 'vein' : 'artery');
  m.userData.softKind = 'vessel';
  m.userData.envBoost = 2.6;
  m.userData.sss = o.sss ?? 0.6;            // pass SSS màn hình (M2); thành mạch mỏng → bề rộng nhỏ
  m.userData.sssWidth = o.sssWidth ?? 0.4;
  return m;
}

// ------------------------------------------------------------------------------------------
// Tiện ích hình học
// ------------------------------------------------------------------------------------------
/** Tính lại pháp tuyến mượt, gộp các đỉnh trùng vị trí (đường nối UV không lộ). */
export function recomputeSmoothNormals(geometry, eps = 1e-5) {
  const g = geometry; g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), inv = 1 / eps;
  const key = (i) => `${Math.round(p.getX(i) * inv)},${Math.round(p.getY(i) * inv)},${Math.round(p.getZ(i) * inv)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); let a = map.get(k); if (!a) map.set(k, a = [0, 0, 0, []]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); a[3].push(i); }
  for (const [, a] of map) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  n.needsUpdate = true;
  return g;
}

/**
 * displaceByField(geometry, fieldFn, { along = 'normal' | [x,y,z], smooth = true })
 * fieldFn(x, y, z, nx, ny, nz, i) → số (đẩy theo hướng) hoặc [dx, dy, dz]. Pháp tuyến tính lại (gộp đỉnh trùng).
 */
export function displaceByField(geometry, fieldFn, opt = {}) {
  const g = geometry.index ? geometry : geometry;
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const al = Array.isArray(opt.along) ? opt.along : null;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const v = fieldFn(x, y, z, nx, ny, nz, i);
    if (Array.isArray(v)) p.setXYZ(i, x + v[0], y + v[1], z + v[2]);
    else if (v) { const d = al || [nx, ny, nz]; p.setXYZ(i, x + d[0] * v, y + d[1] * v, z + d[2] * v); }
  }
  p.needsUpdate = true;
  if (opt.smooth !== false) recomputeSmoothNormals(g); else g.computeVertexNormals();
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

/** setSoftAttr(geometry, fn(x,y,z,i) → [thin, mask]): thuộc tính aSoft cho vật liệu có attr (độ mỏng thêm, mặt nạ viêm / ửng). */
export function setSoftAttr(geometry, fn) {
  const p = geometry.attributes.position, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i), i) || [0, 0]; a[i * 2] = v[0]; a[i * 2 + 1] = v[1]; }
  geometry.setAttribute('aSoft', new THREE.BufferAttribute(a, 2));
  return geometry;
}

/**
 * domeField({ seed, cell, jitter, height, gap, axes:['x','y'] }) → f(x, y) chiều cao vòm (0 ở khe, ≈height ở đỉnh):
 * trường Voronoi 2D tất định cho tiểu thùy mỡ / búi mô hạt / đá cuội biểu bì đẩy bằng displaceByField. Kích thước ô không đều.
 */
export function domeField({ seed = 1, cell = 0.12, jitter = 0.9, height = 0.03, gap = 0.18, sizeVar = 0.35, blob = 0 } = {}) {
  if (blob > 0) return blobField({ seed, cell, jitter, height, sizeVar, soft: blob });
  const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144269504) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  return (x, y) => {
    const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy);
    let d1 = 1e9, d2 = 1e9, w1 = 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, s = 1 + sizeVar * (hash(cx, cy, 3) - 0.5) * 2;
      const px = cx + 0.5 + (hash(cx, cy, 1) - 0.5) * jitter, py = cy + 0.5 + (hash(cx, cy, 2) - 0.5) * jitter;
      const d = Math.hypot(gx - px, gy - py) / s;                 // khoảng cách có trọng số → ô to nhỏ khác nhau
      if (d < d1) { d2 = d1; d1 = d; w1 = s; } else if (d < d2) d2 = d;
    }
    const e = (d2 - d1) * 0.5;                                     // ≈ khoảng cách tới biên ô (đơn vị ô)
    const t = Math.min(1, e / gap);
    return height * Math.sqrt(t * (2 - t)) * (0.75 + 0.25 * w1);   // mặt cắt tròn: mọng ở đỉnh, khe hẹp sâu
  };
}

/**
 * blobField: hợp mềm (log-sum-exp) các chỏm cầu đặt theo lưới lệch → tiểu thùy tròn mọng, thung lũng chữ U có bo (không khe chữ V
 * đen như vết nứt). soft = độ bo (0,05–0,2 theo cỡ ô). Dùng qua domeField({ blob: 0.12 }).
 */
export function blobField({ seed = 1, cell = 0.1, jitter = 0.9, height = 0.04, sizeVar = 0.35, soft = 0.12 } = {}) {
  const hash = (i, j, k) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 144269504) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const k = soft;
  return (x, y) => {
    const gx = x / cell, gy = y / cell, ix = Math.floor(gx), iy = Math.floor(gy);
    let acc = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, r = 0.62 * (1 + sizeVar * (hash(cx, cy, 3) - 0.5) * 2);
      const px = cx + 0.5 + (hash(cx, cy, 1) - 0.5) * jitter, py = cy + 0.5 + (hash(cx, cy, 2) - 0.5) * jitter;
      const d2 = (gx - px) ** 2 + (gy - py) ** 2;
      const hc = Math.sqrt(Math.max(0, r * r - d2)) - 0.25;      // chỏm cầu (đơn vị ô)
      acc += Math.exp(hc / k);
    }
    return Math.max(0, k * Math.log(acc + 1e-9) + 0.1) * height / 0.5;
  };
}

/**
 * lobules({ seed, count, box:[x0,y0,z0,x1,y1,z1], rMin, rMax, detail }) → BufferGeometry gộp các tiểu thùy (cầu méo, mỗi cái một dáng)
 * dùng để rải tiểu thùy nổi lên trên mặt cắt mỡ. Tất định theo seed.
 */
export function lobules({ seed = 3, count = 40, box = [-1, 0, -0.05, 1, 0.4, 0.05], rMin = 0.035, rMax = 0.08, detail = 3, squash = 0.7 } = {}) {
  const R = mulberry32(seed), nz = createNoise(seed + 11);
  const geos = [];
  for (let k = 0; k < count; k++) {
    const r = rMin + (rMax - rMin) * Math.pow(R(), 1.3);
    const g = new THREE.IcosahedronGeometry(r, detail);
    const ox = R() * 10, sx = 1 + (R() - 0.5) * 0.3, sy = 1 + (R() - 0.5) * 0.3;
    displaceByField(g, (x, y, z) => [x * (sx - 1) + x * 0.12 * nz.noise3(x / r + ox, y / r, z / r), y * (sy - 1) + y * 0.12 * nz.noise3(x / r, y / r + ox, z / r), z * (squash - 1)]);                     // hàn đỉnh trùng vị trí → pháp tuyến mượt (Icosahedron không có index)
    g.translate(box[0] + (box[3] - box[0]) * R(), box[1] + (box[4] - box[1]) * R(), box[2] + (box[5] - box[2]) * R());
    geos.push(g);
  }
  return mergeGeos(geos);
}

/**
 * fiberBundle({ path:[[x,y,z],...], count, radius, strand, twist, seed, segments }) → geometry các sợi (tube) bó quanh một đường:
 * bó collagen, bó cơ, dây thần kinh. aSoft.x = 0..1 dọc sợi (cho pulse/biến thiên).
 */
export function fiberBundle({ path, count = 12, radius = 0.05, strand = 0.012, twist = 1.2, seed = 5, segments = 96, radial = 10 } = {}) {
  const R = mulberry32(seed);
  const pts = path.map((p) => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(segments, false);
  const geos = [];
  for (let k = 0; k < count; k++) {
    const a0 = R() * Math.PI * 2, rr = radius * Math.sqrt(R()), ph = R() * 6.28, sr = strand * (0.7 + 0.6 * R());
    const sp = [];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, c = curve.getPointAt(u), a = a0 + twist * u * Math.PI * 2;
      const wob = 1 + 0.15 * Math.sin(u * 17 + ph);
      sp.push(c.clone().addScaledVector(frames.normals[i], Math.cos(a) * rr * wob).addScaledVector(frames.binormals[i], Math.sin(a) * rr * wob));
    }
    geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), segments, sr, radial, false));
  }
  return mergeGeos(geos);
}

/** Gộp nhiều BufferGeometry (cùng thuộc tính position/normal/uv, có hoặc không index). */
export function mergeGeos(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += c;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

/** Tube mạch máu theo đường (uv.x dọc ống cho pulse); đầu ống đóng bằng nắp tròn mềm. */
export function vesselGeometry(points, { radius = 0.05, segments = 160, radial = 24, taper = 0.15, cap = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, segments, radius, radial, false);
  // thon nhẹ dọc ống + gợn nhẹ để không như ống nhựa đều
  const p = g.attributes.position, uv = g.attributes.uv, c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i); curve.getPointAt(Math.min(1, Math.max(0, u)), c);
    v.fromBufferAttribute(p, i).sub(c);
    const k = 1 - taper * u + 0.04 * Math.sin(u * 37.0) + 0.03 * Math.sin(u * 91.0 + uv.getY(i) * 6.283);
    p.setXYZ(i, c.x + v.x * k, c.y + v.y * k, c.z + v.z * k);
  }
  recomputeSmoothNormals(g);
  if (!cap) return g;
  const caps = [];
  for (const end of [0, 1]) {
    const r = radius * (1 - taper * end), s = new THREE.SphereGeometry(r, radial, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const pt = curve.getPointAt(end), tn = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
    s.applyMatrix4(new THREE.Matrix4().makeScale(1, 0.6, 1));
    s.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tn));
    s.translate(pt.x, pt.y, pt.z);
    const su = s.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, end, su.getY(i));
    caps.push(s);
  }
  return mergeGeos([g, ...caps]);
}
