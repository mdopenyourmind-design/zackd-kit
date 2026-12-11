// post.js — M2: chuỗi hậu kỳ cắm vào hooks.setPost. Mỗi bước bật/tắt qua config.post của cảnh.
//   sceneRT (HDR tuyến tính, RW×RH, depth Float)
//     → [AO từ depth] → lọc hộp SS×SS xuống W×H (gộp chung với nhân AO)
//     → [SSS: tán xạ dưới bề mặt, tách 2 lượt, chỉ vật có mesh.userData.sss > 0]
//     → [DOF: CoC từ depth, gom mẫu có xét trước/sau]
//     → [nhòe hướng whip: camera.userData.whip = { px, dir }]
//     → [bloom có ngưỡng: chỉ vật ở BLOOM_LAYER, có kiểm che khuất bằng depth]
//     → tone map Khronos Neutral (điểm đen = POST.blackPoint) → grade (saturation, sCurve) → vignette ≤ 12 % → grain tất định
//     → OETF sRGB → f.output (W×H). Lớp chữ / overlay do lõi ghép SAU bước này → không bao giờ bị nhòe.
// Lọc xuống W×H làm NGAY ở bước đầu (gộp với AO) để các bước sau chạy ở W×H — tương đương về hình, rẻ hơn SS² lần.
// Phông (alpha 0 trong sceneRT) giữ đúng màu token: không tone map / saturation / sCurve / exposure.
// Thuần theo t: không target nào mang dữ liệu từ khung trước sang khung sau; grain = hash(điểm ảnh, số khung).
//
// TẤT ĐỊNH TRƯỚC SAI SỐ ULP: driver GPU có thể thay bản biên dịch của cùng một shader sau vài giây chạy (đo được:
// cùng depth, cùng uniform, AO ra khác ở mức ulp). Mọi bước ở đây vì thế phải LIÊN TỤC theo đầu vào số thực:
//   - vị trí mẫu là số nguyên tính sẵn trong JS (AO, DOF, blur bloom) hoặc nội suy song tuyến TỰ VIẾT (SSS, whip) —
//     không có phép cắt float → chỉ số texel trong shader (phép cắt biến lệch ulp thành chọn texel khác → ±1 LSB);
//   - so sánh cứng (a > b) thay bằng smoothstep hẹp.
import * as THREE from 'three';
import { createAO, diskTable } from './ao.js';
import { resolveLook, merge } from './lights.js';

export const BLOOM_LAYER = 10;
// Đánh dấu vật phát sáng nhận bloom (vẫn vẽ bình thường ở lớp 0).
export function markBloom(obj, on = true) {
  obj.traverse((o) => { if (on) o.layers.enable(BLOOM_LAYER); else o.layers.disable(BLOOM_LAYER); });
  return obj;
}

const OFF = { ao: false, dof: false, bloom: false, grade: false, vignette: false, grain: false, motion: false, sss: false };
const flag = (v, def) => (v === false ? false : v === true || v === undefined ? (def === false ? false : {}) : v);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Gom tham số hậu kỳ của một cảnh ở khung hiện tại. Ưu tiên (cao → thấp):
//   ctx.postOverride của công cụ QA  >  camera.userData (M5: fStop, aperture, focusDistance/focus, whip)  >  config.post  >  preset  >  tokens.POST
// ctx.postOverride có cờ __m5 (cách cũ của M5) được coi là dữ liệu camera, không phải ghi đè QA.
export function resolvePost(ctx, camera = ctx.camera) {
  const T = ctx.tokens.POST, look = ctx.look && ctx.look.__resolved ? ctx.look : resolveLook(ctx);
  const user = ctx.config.post === false ? OFF : merge(ctx.config.post || {});
  const pre = look.presetPost || {}, rawOv = ctx.postOverride || null;
  const ov = rawOv && !rawOv.__m5 ? rawOv : {};
  const ud = (camera && camera.userData) || {};
  const pick = (k) => (ov[k] !== undefined ? ov[k] : user[k] !== undefined ? user[k] : pre[k]);
  const R = look.subject ? look.subject.radius : 1;
  const out = {};
  const ao = flag(pick('ao'), true);
  out.ao = ao && merge({ intensity: 1.25, radius: R * 0.32, radius2: R * 0.07, bias: 0.1, maxPx: 160 }, pre.ao, user.ao, ov.ao);
  // DOF: camera khai fStop / aperture → bật DOF với khẩu độ đó (trừ khi QA tắt)
  const camF = num(ud.fStop) ?? (rawOv && rawOv.__m5 ? num(rawOv.dof?.fStop) : null), camA = num(ud.aperture);
  const camDof = camF != null || camA != null ? (camA != null ? { aperture: camA } : { fStop: camF, aperture: null }) : null;
  const dofU = ov.dof !== undefined ? ov.dof : camDof ? true : pick('dof');
  out.dof = dofU ? merge({ focus: 'subject', fStop: 4, aperture: null, maxBlur: 14, unitScale: look.unitScale ?? 1, sensorH: 36, taps: 48 },
    pre.dof, user.dof, camDof, ov.dof) : false;
  if (out.dof) out.dof.focusSource = ov.dof && ov.dof.focus !== undefined ? 'override' : null;
  const bl = flag(pick('bloom'), true);
  out.bloom = bl && merge({ threshold: T.bloom.threshold, strength: T.bloom.strength, source: 'layer', radius: 1 }, pre.bloom, user.bloom, ov.bloom);
  const gr = flag(pick('grade'), true);
  out.grade = gr ? merge({ blackPoint: T.blackPoint, saturation: T.saturation, sCurve: T.sCurve }, pre.grade, user.grade, ov.grade) : { blackPoint: T.blackPoint, saturation: 1, sCurve: 0 };
  const vg = pick('vignette');
  out.vignette = vg === false ? 0 : Math.min(0.12, typeof vg === 'number' ? vg : T.vignette);
  const gn = pick('grain');
  out.grain = gn === false ? 0 : typeof gn === 'number' ? gn : T.grain;
  // nhòe hướng (whip của M5): bật mặc định, chỉ chạy khi camera có whip.px ≥ 0,5 px
  const mo = flag(pick('motion'), true);
  out.motion = mo && merge({ whip: true, maxPx: 60, taps: 24 }, pre.motion, user.motion, ov.motion);
  // SSS: bật mặc định, chỉ chạy khi có mesh.userData.sss > 0 đang hiện
  const ss = flag(pick('sss'), true);
  out.sss = ss && merge({ strength: 1, widthWorld: R * 0.05, specThreshold: 0.85, follow: 1, maskScale: 0.5 }, pre.sss, user.sss, ov.sss);
  out.exposure = ov.exposure ?? user.exposure ?? look.exposure ?? ctx.config.exposure ?? 1;
  out.view = ov.view ?? user.view ?? null;      // QA: 'ao' | 'coc' | 'sss' → xuất bộ đệm thay cho ảnh
  return out;
}

// Hồ sơ tán xạ da: tổng 6 Gauss (phương sai mm², trọng số r/g/b — số liệu đo công bố của d'Eon & Luebke 2007).
// Đỏ có thành phần phương sai lớn → lan rộng hơn lục/lam.
const SKIN_PROFILE = [
  [0.0064, 0.233, 0.455, 0.649], [0.0484, 0.100, 0.336, 0.344], [0.187, 0.118, 0.198, 0.0],
  [0.567, 0.113, 0.007, 0.007], [1.99, 0.358, 0.004, 0.0], [7.41, 0.078, 0.0, 0.0],
];
export const SSS_TAPS = 17;
// Nhân 1 chiều: offset x ∈ [−3, 3] (mm hồ sơ), dày ở tâm; trọng số = hồ sơ × bề rộng ô, chuẩn hóa từng kênh.
export function sssKernel(n = SSS_TAPS) {
  const h = (n - 1) / 2, xs = [];
  for (let i = -h; i <= h; i++) xs.push(3 * Math.sign(i) * (Math.abs(i) / h) ** 2);
  const prof = (r, c) => SKIN_PROFILE.reduce((s, g) => s + g[c + 1] * Math.exp(-r * r / (2 * g[0])) / Math.sqrt(2 * Math.PI * g[0]), 0);
  const k = xs.map((x, i) => {
    const a = i > 0 ? xs[i - 1] : x - (xs[i + 1] - x), b = i < n - 1 ? xs[i + 1] : x + (x - xs[i - 1]), area = (b - a) / 2;
    return [prof(Math.abs(x), 0) * area, prof(Math.abs(x), 1) * area, prof(Math.abs(x), 2) * area, x];
  });
  const s = [0, 1, 2].map((c) => k.reduce((acc, e) => acc + e[c], 0));
  return k.map((e) => [e[0] / s[0], e[1] / s[1], e[2] / s[2], e[3]]);
}

// Nội suy song tuyến tự viết bằng texelFetch: liên tục theo tọa độ (không phụ thuộc độ chính xác lọc của phần cứng).
const GLSL_BILIN = /* glsl */`
  vec4 bilin(sampler2D t, vec2 c){
    ivec2 sz = textureSize(t, 0); vec2 g = c - 0.5, f0 = floor(g), fr = g - f0; ivec2 i0 = ivec2(f0);
    ivec2 a = clamp(i0, ivec2(0), sz - 1), b = clamp(i0 + 1, ivec2(0), sz - 1);
    return mix(mix(texelFetch(t, a, 0), texelFetch(t, ivec2(b.x, a.y), 0), fr.x), mix(texelFetch(t, ivec2(a.x, b.y), 0), texelFetch(t, b, 0), fr.x), fr.y);
  }`;

export function createPost({ renderer, format, tokens, makePass, GLSL_COMMON }) {
  const { W, H, RW, RH, SS } = format;
  const half = (w, h, filter = THREE.LinearFilter, depth = false) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: depth, samples: 0, minFilter: filter, magFilter: filter, generateMipmaps: false });
  const rtColor = half(W, H), rtDof = half(W, H), rtCoc = half(W, H, THREE.NearestFilter), rtTmp = half(W, H);
  const bw = [Math.ceil(W / 2), Math.ceil(W / 4), Math.ceil(W / 8)], bh = [Math.ceil(H / 2), Math.ceil(H / 4), Math.ceil(H / 8)];
  const bA = bw.map((w, i) => half(w, bh[i])), bB = bw.map((w, i) => half(w, bh[i]));
  let bloomRT = null;   // RW×RH + depth, tạo khi cảnh có vật phát sáng
  let sssMaskRT = null, sssZ = null;   // tạo khi cảnh có vật sss
  const statRT = new THREE.WebGLRenderTarget(Math.ceil(W / 8), Math.ceil(H / 8), { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const ao = createAO({ renderer, THREE, format, makePass });
  const dataTex = (w, h) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };

  // 1) lọc hộp SS×SS + nhân AO (AO ngả lạnh nhẹ)
  const resolve = makePass(/* glsl */`
    uniform sampler2D tScene, tAO; uniform float uAO; uniform vec3 uAOTint;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), b = p * SS; vec4 acc = vec4(0.);
      for (int y = 0; y < SS; y++) for (int x = 0; x < SS; x++) acc += texelFetch(tScene, b + ivec2(x, y), 0);
      acc /= float(SS * SS);
      if (uAO > 0.5) { float a = texelFetch(tAO, p, 0).r; acc.rgb *= pow(vec3(a), uAOTint); }
      gl_FragColor = acc;
    }`, { tScene: { value: null }, tAO: { value: null }, uAO: { value: 0 }, uAOTint: { value: new THREE.Vector3(1.0, 0.96, 0.88) } }, { defines: { SS } });

  // 2) SSS — 2a) độ sâu nhìn tuyến tính W×H (cho dừng ở mép vật)
  const zPass = makePass(/* glsl */`
    uniform sampler2D tDepth; uniform float uNear, uFar;
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy); float d = texelFetch(tDepth, p * SS + ivec2(SS / 2), 0).x;
      float z = d >= 1. ? 60000. : min(uNear * uFar / (uFar - d * (uFar - uNear)), 60000.);
      gl_FragColor = vec4(z, 0., 0., 1.); }`, { tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 100 } }, { defines: { SS } });
  // 2b) blur tách 2 lượt theo hồ sơ da; bán kính theo độ sâu (đơn vị thế giới); chỉ phần dưới ngưỡng sáng (giữ highlight)
  const kern = sssKernel(SSS_TAPS);
  const sssPass = makePass(GLSL_BILIN + /* glsl */`
    uniform sampler2D tColor, tMask, tZ; uniform vec4 uK[TAPS]; uniform vec2 uDir; uniform float uPxPerUnit, uWidth, uThr, uFollow, uMaskScale;
    vec3 baseOf(vec3 c){ float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return c * min(1., uThr / max(l, 1e-4)); }
    void main(){
      vec2 c = gl_FragCoord.xy;
      vec4 c0 = texelFetch(tColor, ivec2(c), 0);
      vec2 m0 = bilin(tMask, c * uMaskScale).rg;
      if (m0.r <= 0.001 || c0.a <= 0.) { gl_FragColor = c0; return; }
      float z0 = texelFetch(tZ, ivec2(c), 0).r;
      float wW = uWidth * m0.g;                                   // bề rộng tán xạ (thế giới) của điểm này
      vec2 stepPx = uDir * (wW * m0.r * uPxPerUnit / z0) / 3.;    // offset nhân −3..3 → ±bề rộng
      vec3 b0 = baseOf(c0.rgb), acc = b0 * uK[CENTER].rgb;
      for (int i = 0; i < TAPS; i++) { if (i == CENTER) continue;
        vec2 q = c + uK[i].a * stepPx;
        vec3 bs = baseOf(bilin(tColor, q).rgb);
        float zs = bilin(tZ, q).r, ms = bilin(tMask, q * uMaskScale).r;
        float keep = clamp(uFollow * abs(zs - z0) / max(wW, 1e-6), 0., 1.);          // khác mặt (chênh sâu) → dùng lại màu tâm
        bs = mix(bs, b0, max(keep, 1. - clamp(ms / max(m0.r, 1e-3), 0., 1.)));      // mẫu ngoài mặt nạ không lem vào
        acc += bs * uK[i].rgb;
      }
      gl_FragColor = vec4(acc + (c0.rgb - b0), c0.a);
    }`, {
    tColor: { value: null }, tMask: { value: null }, tZ: { value: null },
    uK: { value: kern.map((e) => new THREE.Vector4(e[0], e[1], e[2], e[3])) }, uDir: { value: new THREE.Vector2(1, 0) },
    uPxPerUnit: { value: 1 }, uWidth: { value: 0.01 }, uThr: { value: 0.85 }, uFollow: { value: 1 }, uMaskScale: { value: 0.5 },
  }, { defines: { TAPS: SSS_TAPS, CENTER: (SSS_TAPS - 1) / 2 } });
  const sssMat = new Map();   // mesh → vật liệu mặt nạ (r = cường độ, g = hệ số bề rộng)
  const maskBlack = { 0: null, 1: null, 2: null };
  const blackOf = (side) => (maskBlack[side] = maskBlack[side] || new THREE.MeshBasicMaterial({ color: 0x000000, side, toneMapped: false }));
  const _hidden = [], _swapped = [];
  // cường độ / bề rộng SSS của một mesh: mesh.userData thắng material.userData (vật liệu da/mô tự khai trên material)
  const matOf = (o) => (Array.isArray(o.material) ? o.material[0] : o.material);
  const sssOf = (o) => { const v = o.userData?.sss ?? matOf(o)?.userData?.sss; return v > 0 ? v : 0; };
  // sssWorld = bề rộng tuyệt đối (đơn vị thế giới, ứng với hồ sơ ±3 mm) — vật liệu biết thang cảnh (skin scale) dùng cái này
  const sssWidthOf = (o, wW) => {
    const m = matOf(o)?.userData || {}, u = o.userData || {};
    if (u.sssWidth != null) return u.sssWidth;
    if (u.sssWorld > 0) return u.sssWorld / wW;
    if (m.sssWidth != null) return m.sssWidth;
    if (m.sssWorld > 0) return m.sssWorld / wW;
    return 1;
  };
  function renderSSSMask(f, list, rt, wW) {
    // vẽ lại cảnh ở độ phân giải thấp: vật sss = màu mặt nạ, vật khác = đen (che khuất đúng), vật của look / điểm / đường ẩn
    const scene = f.scene;
    scene.traverseVisible((o) => {
      if (o.userData && o.userData.lookIgnore) { _hidden.push(o); return; }
      if (o.isPoints || o.isLine || o.isSprite) { _hidden.push(o); return; }
      if (!o.isMesh) return;
      const s = Math.min(1, sssOf(o));
      const side = Array.isArray(o.material) ? o.material[0].side : o.material.side;
      let m;
      if (s > 0) {
        m = sssMat.get(o);
        if (!m) { m = new THREE.MeshBasicMaterial({ toneMapped: false }); sssMat.set(o, m); }
        m.color.setRGB(s, sssWidthOf(o, wW), 0, THREE.LinearSRGBColorSpace); m.side = side;
      } else m = blackOf(side);
      _swapped.push(o, o.material); o.material = m;
    });
    for (const o of _hidden) o.visible = false;
    const keepBg = scene.background, keepEnv = scene.environment, keepO = scene.overrideMaterial;
    scene.background = null; scene.overrideMaterial = null;
    f.renderScene(rt, { clearAlpha: 0 });
    scene.background = keepBg; scene.environment = keepEnv; scene.overrideMaterial = keepO;
    for (const o of _hidden) o.visible = true;
    for (let i = 0; i < _swapped.length; i += 2) _swapped[i].material = _swapped[i + 1];
    _hidden.length = 0; _swapped.length = 0;
  }
  const sssList = (scene) => { const L = []; scene.traverseVisible((o) => { if (o.isMesh && sssOf(o) > 0) L.push(o); }); return L; };

  // 3a) CoC có dấu (px đầu ra, âm = tiền cảnh) + độ sâu tuyến tính
  const cocPass = makePass(/* glsl */`
    uniform sampler2D tDepth; uniform float uNear, uFar, uFocus, uScale, uMax;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), b = p * SS; float d = 1.;
      for (int y = 0; y < SS; y++) for (int x = 0; x < SS; x++) d = min(d, texelFetch(tDepth, b + ivec2(x, y), 0).x);
      float z = uNear * uFar / (uFar - d * (uFar - uNear));
      gl_FragColor = vec4(clamp(uScale * (1. - uFocus / z), -uMax, uMax), z, 0., 1.);
    }`, { tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 5 }, uScale: { value: 0 }, uMax: { value: 14 } }, { defines: { SS } });

  // 3b) DOF gom mẫu: đĩa Vogel, vị trí mẫu NGUYÊN tính sẵn (bảng 8×8 kiểu xoay × 48 mẫu, theo bán kính tối đa)
  const DOF_TAPS = 48, dofTaps = dataTex(DOF_TAPS, 64);
  let dofKey = -1;
  const dofPass = makePass(/* glsl */`
    uniform sampler2D tColor, tCoc, tTaps;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), sz = textureSize(tColor, 0);
      vec4 c0 = texelFetch(tColor, p, 0); vec2 k0 = texelFetch(tCoc, p, 0).rg; float a0 = abs(k0.x);
      vec4 acc = c0; float ws = 1.; int cell = (p.x & 7) + (p.y & 7) * 8;
      for (int i = 0; i < TAPS; i++) {
        vec3 tp = texelFetch(tTaps, ivec2(i, cell), 0).xyz; float r = tp.z;
        ivec2 q = clamp(p + ivec2(tp.xy), ivec2(0), sz - 1);
        vec2 ks = texelFetch(tCoc, q, 0).rg; float as = abs(ks.x);
        float w = clamp(as - r + 1., 0., 1.);
        float behind = smoothstep(1.001, 1.005, ks.y / max(k0.y, 1e-6));          // nền sau không lem lên vật nét phía trước
        w = mix(w, min(w, clamp(a0 - r + 1., 0., 1.)), behind);
        acc += texelFetch(tColor, q, 0) * w; ws += w;
      }
      gl_FragColor = acc / ws;
    }`, { tColor: { value: null }, tCoc: { value: null }, tTaps: { value: dofTaps } }, { defines: { TAPS: DOF_TAPS } });

  // 4) nhòe hướng (whip): hộp dọc dir, dài len px (màn trập 180° của M5), lệch mẫu theo IGN, nội suy song tuyến tự viết
  const whipPass = makePass(GLSL_BILIN + /* glsl */`
    uniform sampler2D tSrc; uniform vec2 uDir; uniform float uLen;
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main(){
      vec2 c = gl_FragCoord.xy; float j = ign(c) - 0.5; vec4 acc = vec4(0.);
      for (int i = 0; i < TAPS; i++) acc += bilin(tSrc, c + uDir * (((float(i) + 0.5 + j) / float(TAPS) - 0.5) * uLen));
      gl_FragColor = acc / float(TAPS);
    }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uLen: { value: 0 } }, { defines: { TAPS: 24 } });

  // 5a) bloom: lọc sáng + xuống 1/2, chỉ giữ điểm ảnh của vật phát sáng KHÔNG bị vật khác che
  const bright = makePass(/* glsl */`
    uniform sampler2D tSrc, tSrcDepth, tDepth; uniform float uThr, uLayer;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy), b = p * (2 * SS), lim = textureSize(tSrc, 0) - 1; vec3 acc = vec3(0.);
      for (int y = 0; y < 2 * SS; y++) for (int x = 0; x < 2 * SS; x++) {
        ivec2 q = min(b + ivec2(x, y), lim); vec3 c = texelFetch(tSrc, q, 0).rgb; float vis = 1.;
        if (uLayer > 0.5) { float db = texelFetch(tSrcDepth, q, 0).x, dm = texelFetch(tDepth, q, 0).x; vis = db < 1. ? 1. - smoothstep(2e-6, 8e-6, db - dm) : 0.; }
        acc += max(c - uThr, 0.) * vis;
      }
      gl_FragColor = vec4(acc / float(4 * SS * SS), 1.);
    }`, { tSrc: { value: null }, tSrcDepth: { value: null }, tDepth: { value: null }, uThr: { value: 1 }, uLayer: { value: 1 } }, { defines: { SS } });
  // blur Gauss 13 mẫu, bước NGUYÊN (texel) — uStep = hướng × bước làm tròn trong JS
  const blur = makePass(/* glsl */`
    uniform sampler2D tSrc; uniform ivec2 uStep;
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy), sz = textureSize(tSrc, 0); vec3 acc = vec3(0.); float ws = 0.;
      for (int i = -6; i <= 6; i++) { float fi = float(i), w = exp(-fi * fi / 12.); acc += texelFetch(tSrc, clamp(p + uStep * i, ivec2(0), sz - 1), 0).rgb * w; ws += w; }
      gl_FragColor = vec4(acc / ws, 1.); }`, { tSrc: { value: null }, uStep: { value: new THREE.Vector2(1, 0) } });
  // xuống 1/2: trung bình 2×2 texel (chính xác, không lọc phần cứng)
  const down = makePass(/* glsl */`uniform sampler2D tSrc;
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * 2, lim = textureSize(tSrc, 0) - 1;
      vec3 a = texelFetch(tSrc, min(p, lim), 0).rgb + texelFetch(tSrc, min(p + ivec2(1, 0), lim), 0).rgb + texelFetch(tSrc, min(p + ivec2(0, 1), lim), 0).rgb + texelFetch(tSrc, min(p + ivec2(1, 1), lim), 0).rgb;
      gl_FragColor = vec4(a * 0.25, 1.); }`, { tSrc: { value: null } });

  // 6) tone map + grade + vignette + grain + OETF
  const final = makePass(GLSL_COMMON + /* glsl */`
    uniform sampler2D tColor, tB0, tB1, tB2; uniform float uBloom, uExposure, uBP, uSat, uSCurve, uVig, uGrain; uniform vec3 uBW;
    uniform int uFrame; uniform vec2 uRes; varying vec2 vUv;
    vec3 neutralBP(vec3 color, float bp){              // Khronos PBR Neutral, điểm đen tham số (bp = 0,04 → đúng bản gốc)
      float sc = 0.8 - bp; const float desat = 0.15;
      float x = min(color.r, min(color.g, color.b));
      float off = x < 2. * bp ? x - x * x / (4. * bp) : bp; color -= off;
      float peak = max(color.r, max(color.g, color.b));
      if (peak < sc) return color;
      float d = 1. - sc; float np = 1. - d * d / (peak + d - sc);
      color *= np / peak; float g = 1. - 1. / (desat * (peak - np) + 1.);
      return mix(color, vec3(np), g);
    }
    uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy);
      vec4 s = texelFetch(tColor, p, 0);
      float a0 = clamp(s.a, 0., 1.);
      vec3 lin = s.rgb * mix(1., uExposure, a0);
      vec3 bl = vec3(0.);
      if (uBloom > 0.) bl = (texture(tB0, vUv).rgb * uBW.x + texture(tB1, vUv).rgb * uBW.y + texture(tB2, vUv).rgb * uBW.z) * uBloom;
      float a = clamp(a0 + dot(bl, vec3(0.6)), 0., 1.);
      lin += bl;
      vec3 c = mix(lin, neutralBP(lin, uBP), a);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, mix(1., uSat, a)), 0.);
      c = kitOETF(clamp(c, 0., 1.));
      c = mix(c, c * c * (3. - 2. * c), uSCurve * a);
      c *= 1. - uVig * smoothstep(0.55, 1.2, length((vUv - 0.5) * vec2(0.75, 1.)) * 1.5);
      if (uGrain > 0.) {                               // grain tam giác tất định theo (điểm ảnh, số khung)
        uint h1 = pcg(uint(p.x) + pcg(uint(p.y) + pcg(uint(uFrame))));
        uint h2 = pcg(h1 ^ 0x9E3779B9u);
        c += (float(h1) / 4294967295. + float(h2) / 4294967295. - 1.) * uGrain;
      }
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`, {
    tColor: { value: null }, tB0: { value: bA[0].texture }, tB1: { value: bA[1].texture }, tB2: { value: bA[2].texture },
    uBloom: { value: 0 }, uBW: { value: new THREE.Vector3(0.5, 0.3, 0.2) }, uExposure: { value: 1 }, uBP: { value: 0.04 }, uSat: { value: 1 }, uSCurve: { value: 0 },
    uVig: { value: 0 }, uGrain: { value: 0 }, uFrame: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) },
  });

  // thống kê (QA): tỉ lệ điểm ảnh mờ tiền cảnh / mờ nói chung của khung vừa vẽ
  const statPass = makePass(/* glsl */`
    uniform sampler2D tCoc; uniform float uThr, uOn;
    void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * 8 + 4; ivec2 sz = textureSize(tCoc, 0); float k = uOn > .5 ? texelFetch(tCoc, min(p, sz - 1), 0).r : 0.;
      gl_FragColor = vec4(k < -uThr ? 1. : 0., abs(k) > uThr ? 1. : 0., 0., 1.); }`, { tCoc: { value: rtCoc.texture }, uThr: { value: 1.5 }, uOn: { value: 0 } });

  const viewPass = makePass(/* glsl */`
    uniform sampler2D tSrc; uniform int uMode; uniform float uScale; uniform vec2 uSrcScale;
    void main(){ vec4 v = texelFetch(tSrc, ivec2(gl_FragCoord.xy * uSrcScale), 0);
      gl_FragColor = uMode == 0 ? vec4(vec3(v.r), 1.) : uMode == 1 ? vec4(max(-v.r, 0.) * uScale, max(v.r, 0.) * uScale, 0., 1.) : vec4(v.r, v.g * 0.5, 0., 1.); }`,
  { tSrc: { value: null }, uMode: { value: 0 }, uScale: { value: 1 }, uSrcScale: { value: new THREE.Vector2(1, 1) } });
  const bloomObjects = new WeakMap();   // ctx → danh sách vật ở BLOOM_LAYER (dựng sẵn ở setup, chỉ đọc visible mỗi khung)
  const anyBloomVisible = (ctx) => {
    let list = bloomObjects.get(ctx);
    if (!list) { list = []; ctx.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && (o.layers.mask & (1 << BLOOM_LAYER))) list.push(o); }); bloomObjects.set(ctx, list); }
    for (const o of list) { let v = true; for (let q = o; q; q = q.parent) if (!q.visible) { v = false; break; } if (v) return true; }
    return false;
  };
  const _v = new THREE.Vector3();
  let last = { dof: false, cfg: null };

  // Độ sâu lấy nét. Ưu tiên: override QA (cfg.dof.focusSource) > camera.userData.focusDistance > camera.userData.focus > config.
  function focusDistance(f, d) {
    const cam = f.camera, ud = cam.userData || {};
    let foc = d.focusSource === 'override' ? d.focus : (num(ud.focusDistance) ?? num(ud.focus) ?? d.focus);
    if (typeof foc === 'function') foc = foc(f.tLocal, f.ctx);
    if (typeof foc === 'number') return foc;
    let pt = null;
    if (foc === 'subject' || foc == null) pt = f.ctx.look?.subject?.center;
    else if (foc.isVector3) pt = foc;
    else if (Array.isArray(foc)) pt = _v.set(foc[0], foc[1], foc[2]);
    if (!pt) return cam.position.length();
    return Math.max(cam.near * 1.01, -_v.copy(pt).applyMatrix4(cam.matrixWorldInverse).z);
  }

  return {
    name: 'm2-post',
    render(f) {
      const ctx = f.ctx, cam = f.camera, cfg = resolvePost(ctx, cam), ud = cam.userData || {};
      last = { dof: false, cfg, whipPx: 0, sss: 0 };
      // AO
      let aoTex = null;
      if (cfg.ao && cfg.ao.intensity > 0) aoTex = ao.render(f, cfg.ao);
      const ru = resolve.uniforms;
      ru.tScene.value = f.sceneRT.texture; ru.tAO.value = aoTex; ru.uAO.value = aoTex ? 1 : 0;
      resolve.render(renderer, rtColor);
      let colorTex = rtColor.texture;
      const other = (tex) => (tex === rtColor.texture ? rtTmp : rtColor);
      // SSS (chỉ khi có vật khai userData.sss > 0 đang hiện)
      if (cfg.sss && cfg.sss.strength > 0) {
        const list = sssList(f.scene);
        if (list.length) {
          const ms = Math.min(1, Math.max(0.25, cfg.sss.maskScale ?? 0.5));
          const mw = Math.max(1, Math.round(W * ms)), mh = Math.max(1, Math.round(H * ms));
          if (!sssMaskRT || sssMaskRT.width !== mw || sssMaskRT.height !== mh) { sssMaskRT?.dispose(); sssMaskRT = half(mw, mh, THREE.NearestFilter, true); }
          if (!sssZ) sssZ = half(W, H, THREE.NearestFilter);
          renderSSSMask(f, list, sssMaskRT, Math.max(1e-9, cfg.sss.widthWorld));
          const zu = zPass.uniforms; zu.tDepth.value = f.sceneRT.depthTexture; zu.uNear.value = cam.near; zu.uFar.value = cam.far; zPass.render(renderer, sssZ);
          const su = sssPass.uniforms, S = cfg.sss;
          su.tMask.value = sssMaskRT.texture; su.tZ.value = sssZ.texture; su.uMaskScale.value = mw / W;
          su.uPxPerUnit.value = cam.projectionMatrix.elements[5] * 0.5 * H; su.uWidth.value = S.widthWorld * S.strength;
          su.uThr.value = S.specThreshold; su.uFollow.value = S.follow;
          su.tColor.value = colorTex; su.uDir.value.set(1, 0); sssPass.render(renderer, other(colorTex)); colorTex = other(colorTex).texture;
          su.tColor.value = colorTex; su.uDir.value.set(0, 1); sssPass.render(renderer, other(colorTex)); colorTex = other(colorTex).texture;
          last.sss = list.length;
        }
      }
      // DOF
      if (cfg.dof) {
        const d = cfg.dof, zf = focusDistance(f, d);
        let scale;
        if (d.aperture != null) scale = d.aperture * format.u;
        else {
          const fmm = (d.sensorH / 2) / Math.tan((cam.fov * Math.PI / 180) / 2), fm = fmm / 1000, zfm = zf * d.unitScale;
          scale = (fm * fm) / (d.fStop * Math.max(1e-4, zfm - fm)) / (d.sensorH / 1000) * H;
        }
        const maxR = d.maxBlur * format.u;
        const cu = cocPass.uniforms;
        cu.tDepth.value = f.sceneRT.depthTexture; cu.uNear.value = cam.near; cu.uFar.value = cam.far; cu.uFocus.value = zf; cu.uScale.value = scale; cu.uMax.value = maxR;
        cocPass.render(renderer, rtCoc);
        if (Math.min(Math.abs(scale), maxR) >= 0.5) {
          if (dofKey !== maxR) { dofKey = maxR; diskTable(maxR, DOF_TAPS, 0, dofTaps.image.data, 0, DOF_TAPS); dofTaps.needsUpdate = true; }
          const du = dofPass.uniforms; du.tColor.value = colorTex; du.tCoc.value = rtCoc.texture;
          dofPass.render(renderer, rtDof); colorTex = rtDof.texture;
        }
        last.dof = true; last.focus = zf; last.cocScale = scale; last.fStop = d.aperture != null ? null : d.fStop;
      }
      // whip (M5): camera.userData.whip = { px (px@1080 rộng, cả vệt trong 1 khung), dir: [x, y] (y xuống) }
      const wp = ud.whip;
      if (cfg.motion && cfg.motion.whip !== false && wp && wp.px > 0) {
        const len = Math.min(wp.px, cfg.motion.maxPx ?? 60) * format.u;
        const dx = wp.dir ? wp.dir[0] : 1, dy = wp.dir ? -wp.dir[1] : 0, dl = Math.hypot(dx, dy);
        if (len >= 0.5 && dl > 0) {
          const wu = whipPass.uniforms; wu.tSrc.value = colorTex; wu.uDir.value.set(dx / dl, dy / dl); wu.uLen.value = len;
          const dst = colorTex === rtDof.texture ? rtTmp : (colorTex === rtColor.texture ? rtDof : rtColor);
          whipPass.render(renderer, dst); colorTex = dst.texture; last.whipPx = len;
        }
      }
      // bloom
      let bloomOn = false;
      if (cfg.bloom && cfg.bloom.strength > 0) {
        const layer = cfg.bloom.source !== 'scene';
        if (!layer || anyBloomVisible(ctx)) {
          let src = f.sceneRT;
          if (layer) {
            if (!bloomRT) bloomRT = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(RW, RH, THREE.FloatType) });
            f.renderScene(bloomRT, { clearAlpha: 0, layers: 1 << BLOOM_LAYER });
            src = bloomRT;
          }
          const bu = bright.uniforms;
          bu.tSrc.value = src.texture; bu.tSrcDepth.value = src.depthTexture; bu.tDepth.value = f.sceneRT.depthTexture;
          bu.uThr.value = cfg.bloom.threshold; bu.uLayer.value = layer ? 1 : 0;
          bright.render(renderer, bA[0]);
          const r = Math.max(1, Math.round(cfg.bloom.radius ?? 1));
          for (let i = 0; i < 3; i++) {
            if (i > 0) { down.uniforms.tSrc.value = bA[i - 1].texture; down.render(renderer, bA[i]); }
            const g = blur.uniforms; g.tSrc.value = bA[i].texture;
            g.uStep.value.set(r, 0); blur.render(renderer, bB[i]);
            g.tSrc.value = bB[i].texture; g.uStep.value.set(0, r); blur.render(renderer, bA[i]);
          }
          bloomOn = true;
        }
      }
      const fu = final.uniforms, G = cfg.grade;
      fu.tColor.value = colorTex; fu.uBloom.value = bloomOn ? cfg.bloom.strength : 0;
      fu.uExposure.value = cfg.exposure; fu.uBP.value = Math.max(1e-4, G.blackPoint); fu.uSat.value = G.saturation; fu.uSCurve.value = G.sCurve;
      fu.uVig.value = cfg.vignette; fu.uGrain.value = cfg.grain; fu.uFrame.value = Math.round(f.t * format.FPS);
      final.render(renderer, f.output);
      if (cfg.view === 'ao' || cfg.view === 'coc' || (cfg.view === 'sss' && sssMaskRT && last.sss)) {
        const vu = viewPass.uniforms, mode = cfg.view === 'ao' ? 0 : cfg.view === 'coc' ? 1 : 2;
        vu.tSrc.value = mode === 0 ? (aoTex || null) : mode === 1 ? rtCoc.texture : sssMaskRT.texture; vu.uMode.value = mode;
        vu.uSrcScale.value.set(mode === 2 ? sssMaskRT.width / W : 1, mode === 2 ? sssMaskRT.height / H : 1);
        vu.uScale.value = 1 / (14 * format.u); viewPass.render(renderer, f.output);
      }
    },
    // QA: { fgBlurPct, blurPct, ... } của khung vừa vẽ (cảnh cuối cùng được vẽ). Không ảnh hưởng hình.
    stats({ thresholdPx = 1.5 } = {}) {
      statPass.uniforms.uOn.value = last.dof ? 1 : 0; statPass.uniforms.uThr.value = thresholdPx * format.u;
      statPass.render(renderer, statRT);
      const w = statRT.width, h = statRT.height, buf = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(statRT, 0, 0, w, h, buf);
      let fg = 0, any = 0; for (let i = 0; i < w * h; i++) { if (buf[i * 4] > 127) fg++; if (buf[i * 4 + 1] > 127) any++; }
      return { fgBlurPct: +(100 * fg / (w * h)).toFixed(2), blurPct: +(100 * any / (w * h)).toFixed(2), focus: last.focus ?? null, cocScalePx: last.cocScale ?? null,
        fStop: last.fStop ?? null, whipPx: last.whipPx || 0, sssObjects: last.sss || 0, cfg: last.cfg };
    },
    dispose() {
      for (const r of [rtColor, rtDof, rtCoc, rtTmp, statRT, ...bA, ...bB, bloomRT, sssMaskRT, sssZ]) r?.dispose();
      for (const p of [resolve, zPass, sssPass, cocPass, dofPass, whipPass, bright, blur, down, final, statPass, viewPass]) p.dispose();
      for (const m of sssMat.values()) m.dispose();
      for (const m of Object.values(maskBlack)) m?.dispose();
      dofTaps.dispose(); ao.dispose();
    },
  };
}
