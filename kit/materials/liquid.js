// liquid.js — M8 "Chất lỏng". Xem materials/README_LIQUID.md.
// Mọi thứ là hàm thuần của t (uniform uLqTime + hình học tính lại từ t), tất định, không mô phỏng bước thời gian.
//  • liquidPasses(ctx): ảnh nền của CHÍNH khung đang vẽ (pre-pass tất định, chạy trong onBeforeRender của vật lỏng đầu tiên):
//      A = cảnh không có mọi vật lỏng (+ depth)  → mặt nước, khối nước trong cốc, giọt nước trên da khúc xạ ảnh này
//      B = cảnh có mặt nước nhưng không có vật "bay" (vương miện, giọt, cột) → vật bay khúc xạ ảnh này
//  • water(ctx, opts): mặt nước giải tích (Gerstner có seed + gợn nhỏ + hố/vòng sóng của splash + mặt khum + sóng sánh),
//      Fresnel + phản chiếu bầu trời (PMREM dựng từ token màu phông), khúc xạ bằng tia đi trong ảnh A (ray-march theo depth),
//      hấp thụ theo quãng đường trong nước, bọt (đỉnh sóng / mép tiếp xúc / sau va chạm), đáy cát hoặc gạch có caustics.
//  • liquidMaterial(ctx, { mode: 'thick' | 'sheet' | 'body' }) cho giọt / cột nước / màng vương miện / khối nước trong cốc.
//  • container(ctx, opts): cốc thủy tinh + khối nước, mức nước bảo toàn thể tích theo vật chìm (giải lặp, thuần theo t).
import * as THREE from 'three';
import { rng, clamp, smoothstep } from '../core/util.js';
import { GLSL_BACKDROP as GLSL_BACKDROP0 } from '../core/backdrop.js';
const GLSL_BACKDROP = GLSL_BACKDROP0 + '\n';

export const LIQUID_VERSION = '0.1.0';
export const G = 9.80665;
const MAX_SP = 4, MAX_DR = 64, NGW = 8, NRW = 16;

const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const v3 = (a) => (Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2]) : a.clone());

// =============================================================================================
// 1. Pre-pass tất định (ảnh nền của khung)
// =============================================================================================
/**
 * liquidPasses(ctx) → bộ quản lý pre-pass của một bản dựng cảnh (tạo một lần, giữ trong ctx.state).
 *  register(mesh, cls): cls 'surface' (ẩn ở A, hiện ở B) | 'over' (ẩn ở A và B). Gắn onBeforeRender để kích pre-pass.
 *  begin(): gọi trong update(t) của cảnh (water.update / splash.update / drops.update đều gọi) → khung sau vẽ lại A/B.
 *  U: uniform dùng chung (tLqA, tLqADepth, tLqB, ma trận camera) — mọi vật liệu lỏng của ctx dùng cùng đối tượng.
 */
export function liquidPasses(ctx) {
  if (ctx.state.__lqPasses) return ctx.state.__lqPasses;
  const f = ctx.format, W = f.W, H = f.H, GBX = 1.3, GBY = 1.9, RS = 0.8;   // A: dải bảo vệ (ngang ×1,3, dọc ×1,9 — tia khúc xạ tiền cảnh đi xuống dưới khung), độ phân giải ×0,8
  const WA = Math.round(W * GBX * RS), HA = Math.round(H * GBY * RS);
  const mk = (withDepth, w = W, h = H) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      depthBuffer: true, stencilBuffer: false, generateMipmaps: false, samples: 0 });
    rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    if (withDepth) rt.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    return rt;
  };
  const A = mk(true, WA, HA), B = mk(false), camA = new THREE.PerspectiveCamera();
  const U = {
    tLqA: { value: A.texture }, tLqADepth: { value: A.depthTexture }, tLqB: { value: B.texture },
    uLqVP: { value: new THREE.Matrix4() }, uLqCamW: { value: new THREE.Matrix4() }, uLqCam: { value: new THREE.Vector4(0.1, 100, 1, 1) }, uLqGB: { value: new THREE.Vector2(1 / GBX, 1 / GBY) },
    uLqTime: { value: 0 },
  };
  const surfaces = new Set(), overs = new Set(), stash = [], tmpC = new THREE.Color();
  const mgr = {
    A, B, U, surfaces, overs, done: false, busy: false, passes: 0,
    begin(t) { this.done = false; if (t !== undefined) U.uLqTime.value = t; },
    register(mesh, cls = 'surface') {
      (cls === 'over' ? overs : surfaces).add(mesh);
      mesh.onBeforeRender = (r, s, cam) => mgr.ensure(r, s, cam);
      return mesh;
    },
    setCamera(cam) {
      cam.updateMatrixWorld();
      U.uLqVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      U.uLqCamW.value.copy(cam.matrixWorld);
      const ty = Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1);
      U.uLqCam.value.set(cam.near, cam.far, ty * cam.aspect, ty);
    },
    ensure(renderer, scene, camera) {
      if (mgr.done || mgr.busy) return;
      mgr.busy = true;
      mgr.setCamera(camera);
      const keepRT = renderer.getRenderTarget(), keepAuto = renderer.shadowMap.autoUpdate;
      renderer.getClearColor(tmpC); const keepA = renderer.getClearAlpha();
      const bg = scene.getObjectByName('look.backdrop'), bgRes = bg && bg.material.uniforms && bg.material.uniforms.uBgRes;
      const keepRes = bgRes ? bgRes.value.clone() : null;
      renderer.shadowMap.autoUpdate = false;
      if (bgRes) bgRes.value.set(WA, HA);                // phông vẽ theo gl_FragCoord / uBgRes: đổi tạm theo cỡ pre-pass
      const hide = (set) => { for (const o of set) { stash.push(o, o.visible); o.visible = false; } };
      try {
        hide(surfaces); hide(overs);
        camA.copy(camera); camA.fov = (2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * GBY) * 180) / Math.PI; camA.aspect = (camera.aspect * GBX) / GBY; camA.updateProjectionMatrix(); camA.updateMatrixWorld();
        renderer.setRenderTarget(A); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camA);
        if (bgRes) bgRes.value.set(W, H);
        if (overs.size) {
          for (let i = 0; i < stash.length; i += 2) if (surfaces.has(stash[i])) stash[i].visible = stash[i + 1];
          renderer.setRenderTarget(B); renderer.clear(); renderer.render(scene, camera);
        }
        mgr.passes++;
      } finally {
        for (let i = 0; i < stash.length; i += 2) stash[i].visible = stash[i + 1];
        stash.length = 0;
        if (bgRes) bgRes.value.copy(keepRes);
        renderer.shadowMap.autoUpdate = keepAuto;
        renderer.setRenderTarget(keepRT); renderer.setClearColor(tmpC, keepA);
        mgr.done = true; mgr.busy = false;
      }
    },
    dispose() { A.dispose(); B.dispose(); },
  };
  ctx.state.__lqPasses = mgr;
  return mgr;
}

// =============================================================================================
// 2. Bầu trời phản chiếu (PMREM dựng trên CPU từ token màu phông — tất định)
// =============================================================================================
/**
 * skyEnvironment(ctx, { horizon, mid, zenith, below, sunDir, sunColor, sunSize, clouds, seed }) → texture PMREM (cache theo khóa).
 * Màu mặc định = tokens.COLOR.bgCenter / bgMid / bgEdge để phản chiếu khớp phông studio.
 */
export function skyEnvironment(ctx, o = {}) {
  const C = ctx.tokens.COLOR;
  const key = JSON.stringify(o);
  ctx.state.__lqSky = ctx.state.__lqSky || new Map();
  if (ctx.state.__lqSky.has(key)) return ctx.state.__lqSky.get(key);
  const Wd = 512, Hd = 256, data = new Float32Array(Wd * Hd * 4);
  const hz = lin(o.horizon || C.bgCenter, o.gain ?? 1.15), md = lin(o.mid || C.bgMid, o.gain ?? 1.15), zn = lin(o.zenith || C.bgEdge, o.gain ?? 1.15);
  const bl = lin(o.below || '#1D5F86', 0.6);
  const sun = new THREE.Vector3(...(o.sunDir || [-0.4, 0.55, -0.73])).normalize(), sunC = lin(o.sunColor || '#FFF2E2', o.sunIntensity ?? 9);
  const sunSize = o.sunSize ?? 0.035, clouds = o.clouds ?? 0.55;
  const R = rng(o.seed ?? 77);
  const blobs = []; for (let i = 0; i < 26; i++) blobs.push([R.range(0, Math.PI * 2), R.range(0.04, 0.5), R.range(0.05, 0.22), R.range(0.4, 1)]);
  const c = new THREE.Color(), d = new THREE.Vector3();
  for (let y = 0; y < Hd; y++) {
    const el = (0.5 - (y + 0.5) / Hd) * Math.PI;          // +π/2 = thiên đỉnh
    for (let x = 0; x < Wd; x++) {
      const az = ((x + 0.5) / Wd) * Math.PI * 2 - Math.PI;
      d.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
      if (el >= 0) {
        c.copy(hz).lerp(md, smoothstep(0.0, 0.42, el)).lerp(zn, smoothstep(0.35, 1.25, el));
        // mây: đốm mềm theo phương vị/độ cao (để phản chiếu trên mặt nước có cấu trúc, không phẳng như kính màu)
        let cl = 0;
        for (const [baz, bel, bw, ba] of blobs) {
          let da = az - baz; da = Math.atan2(Math.sin(da), Math.cos(da));
          const q = (da * Math.cos(el)) ** 2 / (bw * bw * 4) + ((el - bel) ** 2) / (bw * bw * 0.35);
          cl = Math.max(cl, ba * Math.exp(-q));
        }
        c.lerp(lin('#FFFFFF', 1.35), clouds * cl * smoothstep(0.0, 0.08, el));
      } else {
        c.copy(hz).lerp(bl, smoothstep(0.0, 0.25, -el));
      }
      const sd = d.dot(sun);
      const s = Math.exp(-(1 - sd) / (sunSize * sunSize)) + 0.06 * Math.exp(-(1 - sd) / 0.02);
      const i = (y * Wd + x) * 4;
      data[i] = c.r + sunC.r * s; data[i + 1] = c.g + sunC.g * s; data[i + 2] = c.b + sunC.b * s; data[i + 3] = 1;
    }
  }
  const half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], 60000));
  const tex = new THREE.DataTexture(half, Wd, Hd, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(ctx.renderer);
  const rt = pm.fromEquirectangular(tex);
  pm.dispose(); tex.dispose();
  ctx.state.__lqSky.set(key, rt.texture);
  return rt.texture;
}

// =============================================================================================
// 3. GLSL dùng chung
// =============================================================================================
const GLSL_HASH = /* glsl */`
uint lqH(uint x){ x ^= x >> 16; x *= 0x7feb352dU; x ^= x >> 15; x *= 0x846ca68bU; x ^= x >> 16; return x; }
vec2 lqHash22(ivec2 c){ uint h = lqH(uint(c.x) * 1597334677U ^ uint(c.y) * 3812015801U); return vec2(float(h & 0xffffU), float(h >> 16)) / 65535.; }
float lqHash21(ivec2 c){ return float(lqH(uint(c.x) * 2654435761U ^ uint(c.y) * 2246822519U ^ 0x9E3779B9U)) / 4294967295.; }
float lqVNoise(vec2 p){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(lqHash21(i), lqHash21(i + ivec2(1, 0)), f.x), mix(lqHash21(i + ivec2(0, 1)), lqHash21(i + ivec2(1, 1)), f.x), f.y); }
float lqVoro(vec2 p){ ivec2 c = ivec2(floor(p)); vec2 f = fract(p); float d1 = 8., d2 = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { ivec2 o = ivec2(i, j); vec2 r = vec2(o) + lqHash22(c + o) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1); }
// bọt dạng ren: ô Voronoi 2 tỉ lệ + nhiễu thấp, trôi theo t
float lqFoamPat(vec2 p, float t){
  float v = lqVoro(p * 7. + vec2(0.11 * t, -0.07 * t));
  float v2 = lqVoro(p * 19. + vec2(-0.21 * t, 0.12 * t) + 7.3);
  float n = lqVNoise(p * 2.3 + 0.04 * t);
  return clamp(1.15 - smoothstep(0.0, 0.32, v) * 0.75 - smoothstep(0.0, 0.25, v2) * 0.45 + (n - 0.5) * 0.7, 0., 1.);
}
// bọt có cấu trúc: mạng thành bọt (cạnh ô Voronoi 2 cỡ) — thành dày dần theo mật độ M (M lớn: ô kín dần thành mảng trắng),
// đứt quãng theo nhiễu thấp; xa máy thì thay bằng giá trị trung bình (không răng cưa)
float lqFoamNet(vec2 p, float t, float M, float dist){
  if (M < 0.01) return 0.;
  vec2 q = p + vec2(0.05 * t, -0.03 * t);
  float br = lqVNoise(q * 1.3 + 3.1);
  float cov = smoothstep(0.12, 0.55, M + (br - 0.5) * 0.7);
  float far = smoothstep(5., 16., dist);
  float net = 0.45;
  if (far < 1.) {
    float v1 = lqVoro(q * 5.), v2 = lqVoro(q * 13. + 7.3);
    float w = 0.05 + 0.42 * M * M;
    net = mix(max(1. - smoothstep(0., w, v1), 0.8 * (1. - smoothstep(0., w * 0.7, v2))), 0.45, far);
  }
  return clamp(net * cov, 0., 1.);
}
`;

const GLSL_TIME = 'uniform float uLqTime;\n';
const GLSL_SCREEN = /* glsl */`
uniform sampler2D tLqA; uniform sampler2D tLqADepth; uniform sampler2D tLqB;
uniform mat4 uLqVP; uniform mat4 uLqCamW; uniform vec4 uLqCam; uniform vec2 uLqGB;
vec2 lqUvA(vec2 uv){ return 0.5 + (uv - 0.5) * uLqGB; }
float lqLinZ(float d){ float n = uLqCam.x, f = uLqCam.y; return n * f / (f - d * (f - n)); }
vec3 lqProj(vec3 w){ vec4 c = uLqVP * vec4(w, 1.); return vec3(c.xy / c.w * .5 + .5, c.w); }
float lqSceneZ(vec2 uv){ return lqLinZ(textureLod(tLqADepth, lqUvA(uv), 0.).r); }
vec4 lqA(vec2 uv){ return textureLod(tLqA, lqUvA(uv), 0.); }
// tia đi trong ảnh A: tìm điểm tia P + dir·s chui ra sau bề mặt cảnh (theo depth), 16 bước bậc hai + 6 bước chia đôi + cát tuyến
vec4 lqMarch(vec3 P, vec3 dir, float maxLen){
  float a = 0.;
  for (int i = 1; i <= 16; i++) {
    float k = float(i) / 16.; float s = maxLen * k * k;
    vec3 q = lqProj(P + dir * s);
    vec2 qa = lqUvA(q.xy);
    if (qa.x < 0.002 || qa.x > 0.998 || qa.y < 0.002 || qa.y > 0.998) { vec3 qp = lqProj(P + dir * a); return vec4(qp.xy, a, 1.); }   // ra khỏi A: lấy điểm cuối còn trong ảnh
    float zs = lqSceneZ(q.xy), dz = q.z - zs;
    if (dz > 0.) {
      float b = s;
      for (int j = 0; j < 6; j++) { float m = 0.5 * (a + b); vec3 qm = lqProj(P + dir * m); if (lqSceneZ(qm.xy) < qm.z) b = m; else a = m; }
      vec3 qa2 = lqProj(P + dir * a), qb2 = lqProj(P + dir * b);
      float da = qa2.z - lqSceneZ(qa2.xy), db = qb2.z - lqSceneZ(qb2.xy);
      // sau khi chia đôi: mặt liền thì db ≈ 0; db lớn = tia chỉ lướt SAU bóng (viền) một vật mỏng → không phải trúng, đi tiếp
      if (db < maxLen * 0.05) {
        float m = mix(a, b, clamp(-da / max(db - da, 1e-5), 0., 1.));   // nội suy cát tuyến: hết bậc thang
        return vec4(lqProj(P + dir * m).xy, m, 1.);
      }
    }
    a = s;
  }
  return vec4(lqProj(P + dir * maxLen).xy, maxLen, 0.);
}
`;

// Trường độ cao (h, dh/dx, dh/dz) của mặt nước: splash (hố, mép, gò cột nước, 3 gói sóng tán sắc), giọt rơi lại, mặt khum, sóng sánh.
const GLSL_FIELD = /* glsl */`
#define LQ_G 9.80665
uniform vec4 uLqGw[${NGW}]; uniform vec4 uLqGp[${NGW}];
uniform vec4 uLqRw[${NRW}]; uniform vec2 uLqRp[${NRW}];
uniform vec4 uLqFade;
uniform vec4 uLqSa[${MAX_SP}]; uniform vec4 uLqSb[${MAX_SP}]; uniform vec4 uLqSc[${MAX_SP}];
uniform vec4 uLqDr[${MAX_DR}];
uniform int uLqNsp; uniform int uLqNdr; uniform int uLqNgw;
uniform vec4 uLqDisc; uniform vec4 uLqSlosh; uniform vec2 uLqCenter;
// gói sóng trọng lực tán sắc: đường bao chạy với vận tốc nhóm cg = c/2, đỉnh sóng chạy với c = sqrt(g/k)
vec3 lqRing(float r, vec2 dir, float tau, float A, float k, float r0, float w0){
  float om = sqrt(LQ_G * k), cg = 0.5 * om / k;
  float re = r0 + cg * tau, wd = w0 + 0.35 * cg * tau;
  float x = (r - re) / wd;
  float env = A * exp(-x * x) * inversesqrt(max(r / max(r0, 1e-3), 1.)) * exp(-0.35 * tau) * smoothstep(0., 0.6 * r0 + 1e-3, r);
  float ph = k * (r - r0) - om * tau;
  float c = cos(ph), s = sin(ph);
  return vec3(env * c, env * (-2. * x / wd * c - k * s) * dir);
}
vec3 lqSplashField(vec2 xz, float t, int i){
  vec4 a = uLqSa[i], b = uLqSb[i], c = uLqSc[i];
  float tau = t - a.z;
  if (tau <= 0.) return vec3(0.);
  vec2 d = xz - a.xy; float r = length(d); vec2 dir = r > 1e-5 ? d / r : vec2(0.);
  float R = a.w, Dm = b.x, Am = b.y, Tc = b.z, A0 = b.w, Tcl = c.x, Mh = c.y, Tj = c.z, Lh = c.w;
  vec3 res = vec3(0.);
  if (tau < Tcl) {
    float u = tau / Tc;
    float D = tau < Tc ? Dm * sin(1.5707963 * u) : Dm * cos(1.5707963 * (tau - Tc) / (Tcl - Tc));
    float Ar = tau < Tc ? Am * (0.45 + 0.55 * sqrt(u)) : Am * (1. - 0.6 * (tau - Tc) / (Tcl - Tc));
    float q = r / Ar;
    if (q < 1.) { float s = 1. - q * q; res.x -= D * s * s; res.yz += 4. * D * q * s / Ar * dir; }
    float lip = Lh * smoothstep(0., 0.2 * Tc, tau) * (1. - smoothstep(0.6 * Tc, Tcl, tau));
    float w = 0.3 * Ar + 0.25 * R; float x = (r - Ar) / w; float e = lip * exp(-x * x);
    res.x += e; res.yz += e * (-2. * x / w) * dir;
  }
  float tj = tau - Tcl;
  if (tj > 0. && tj < Tj) {
    float m = Mh * sin(3.14159265 * tj / Tj); float rm = 1.7 * R; float x = r / rm; float e = m * exp(-x * x);
    res.x += e; res.yz += e * (-2. * x / rm) * dir;
  }
  if (tau > 0.015) {
    res += lqRing(r, dir, tau, A0 * 0.55, 6.2831853 / (2.4 * R), Am * 0.95, 1.4 * R);
    res += lqRing(r, dir, tau, A0, 6.2831853 / (4.2 * R), Am * 0.95, 2.4 * R);
    res += lqRing(r, dir, tau, A0 * 0.6, 6.2831853 / (7.5 * R), Am * 0.95, 4.0 * R);
  }
  return res;
}
vec3 lqField(vec2 xz, float t){
  vec3 res = vec3(0.);
  for (int i = 0; i < ${MAX_SP}; i++) { if (i >= uLqNsp) break; res += lqSplashField(xz, t, i); }
  for (int i = 0; i < ${MAX_DR}; i++) {
    if (i >= uLqNdr) break;
    vec4 q = uLqDr[i]; float tau = t - q.z;
    if (tau <= 0. || tau > 2.5) continue;
    vec2 d = xz - q.xy; float r = length(d); if (r > 0.25 + 0.6 * tau) continue;
    vec2 dir = r > 1e-5 ? d / r : vec2(0.);
    float lam = max(0.03, 9. * q.w);
    res += lqRing(r, dir, tau, q.w * 0.35, 6.2831853 / lam, 1.2 * q.w, 0.6 * lam);
  }
  if (uLqDisc.x > 0.) {                                  // cốc: mặt khum ở thành + sóng sánh (mode nghiêng + mode đối xứng)
    vec2 d = xz - uLqCenter; float r = length(d); vec2 dir = r > 1e-5 ? d / r : vec2(0.);
    float Rd = uLqDisc.x, lc = uLqDisc.z;
    float e = uLqDisc.y * exp(-max(Rd - r, 0.) / lc);
    res.x += e; res.yz += e / lc * dir;
    float kk = 1.5707963 / Rd, sn = sin(kk * r), cs = cos(kk * r);
    float fr = r > 1e-4 ? sn / r : kk, dfr = r > 1e-4 ? (kk * cs * r - sn) / (r * r) : 0.;
    vec2 S = uLqSlosh.xy; float sd = dot(S, d);
    res.x += fr * sd; res.yz += fr * S + dfr * sd * dir;
    float z = uLqSlosh.z; res.x += z * cos(3.14159265 * r / Rd); res.yz += -z * 3.14159265 / Rd * sin(3.14159265 * r / Rd) * dir;
  }
  return res;
}
vec3 lqRipples(vec2 xz, float t){
  vec3 r = vec3(0.);
  for (int i = 0; i < ${NRW}; i++) { vec4 w = uLqRw[i]; float th = w.z * dot(w.xy, xz) - uLqRp[i].x * t + uLqRp[i].y; float s = sin(th), c = cos(th);
    r.x += w.w * s; r.yz += w.w * w.z * c * w.xy; }
  return r;
}
float lqHf = 0.;    // độ cao riêng của trường splash/giọt/khum (lqSurface ghi) — để tô thành hố
void lqSurface(vec2 xz, float dist, out vec3 D, out vec3 N, out float jac){
  float t = uLqTime;
  D = vec3(0.); vec3 gN = vec3(0.);
  float fs = 1. - smoothstep(uLqFade.z * 0.4, uLqFade.z, dist);
  for (int i = 0; i < ${NGW}; i++) {
    if (i >= uLqNgw) break;
    vec4 w = uLqGw[i]; vec4 p = uLqGp[i];
    float th = w.z * dot(w.xy, xz) - p.x * t + p.y; float s = sin(th), c = cos(th);
    D.xz += p.z * w.w * w.xy * c; D.y += w.w * s;
    float WA = w.z * w.w; gN.x += w.x * WA * c; gN.z += w.y * WA * c; gN.y += p.z * WA * s;
  }
  vec3 hf = lqField(xz, t);
  D.y += hf.x; lqHf = hf.x;
  float fr = 1. - smoothstep(uLqFade.x, uLqFade.y, dist);
  vec3 rp = lqRipples(xz, t) * fr;
  D.y += rp.x;
  N = normalize(vec3(-gN.x * fs - hf.y - rp.y, 1. - gN.y * fs, -gN.z * fs - hf.z - rp.z));
  jac = 1. - gN.y;
}
float lqSplashFoam(vec2 xz, float t){
  float f = 0.;
  for (int i = 0; i < ${MAX_SP}; i++) {
    if (i >= uLqNsp) break;
    vec4 a = uLqSa[i], b = uLqSb[i], c = uLqSc[i];
    float tau = t - a.z; if (tau <= 0.) continue;
    float r = length(xz - a.xy), R = a.w, Am = b.y;
    float rf = Am * (1.05 + 0.5 * sqrt(tau)) , wf = 0.45 * Am + 0.3 * tau * Am;
    float x = (r - rf) / wf;
    f += exp(-x * x) * smoothstep(0.05, 0.25, tau) * exp(-tau / 1.6) * 1.1;
    float xb = (r - Am * 0.95) / (0.4 * Am);                                   // vành bọt quanh chân vương miện
    f += 0.95 * exp(-xb * xb) * smoothstep(0.02, 0.1, tau) * exp(-tau / 1.3);
    f += exp(-(r * r) / (R * R * 4.)) * smoothstep(c.x, c.x + 0.15, tau) * exp(-(tau - c.x) / 1.2) * 0.9;
  }
  for (int i = 0; i < ${MAX_DR}; i++) {
    if (i >= uLqNdr) break;
    vec4 q = uLqDr[i]; float tau = t - q.z; if (tau <= 0. || tau > 1.6) continue;
    float r = length(xz - q.xy), rr = q.w * (2.5 + 3. * tau);
    f += 0.8 * exp(-pow((r - rr) / (q.w * 1.6), 2.)) * exp(-tau / 0.5);
  }
  return f;
}
`;

// Caustics: cường độ = 1/|det(I + a·Hess(h))| của gợn mặt nước tại điểm tia nắng vào mặt (Jacobian của ánh xạ mặt → đáy).
const GLSL_CAUSTIC = /* glsl */`
uniform vec4 uLqCRw[${NRW}]; uniform vec2 uLqCRp[${NRW}];
uniform vec4 uLqCau;     // x: mức mặt nước, y: cường độ, z: hệ số a theo độ sâu, w: độ sâu tắt dần
uniform vec3 uLqSunDir;  // hướng TỚI nắng (chuẩn hóa)
uniform float uLqCauTime;
varying vec3 vLqCW;
// a: hệ số độ sâu; ts: nhân thời gian (mỗi lớp trôi nhịp khác)
float lqCausticAt(vec2 xz, float a, float ts){
  float hxx = 0., hxz = 0., hzz = 0.;
  for (int i = 0; i < ${NRW}; i++) { vec4 w = uLqCRw[i]; float th = w.z * dot(w.xy, xz) - uLqCRp[i].x * uLqCauTime * ts + uLqCRp[i].y;
    float s = -w.w * w.z * w.z * sin(th); hxx += s * w.x * w.x; hxz += s * w.x * w.y; hzz += s * w.y * w.y; }
  float J = (1. + a * hxx) * (1. + a * hzz) - a * a * hxz * hxz;
  float c = 1. / max(abs(J), 0.15);
  return clamp(c * c * 0.8, 0., 4.);
}
// 3 lớp khác tỉ lệ, trôi khác hướng (phá lặp đều); tương phản thấp; mờ dần theo độ sâu và theo khoảng cách tới máy
vec3 lqCaustic(vec3 wp){
  float depth = uLqCau.x - wp.y;
  if (depth <= 0. || uLqCau.y <= 0.) return vec3(1.);
  float fade = exp(-depth / uLqCau.w) * (1. - 0.75 * smoothstep(4., 16., distance(wp, cameraPosition)));
  if (fade < 0.01) return vec3(1.);
  vec2 xz = wp.xz + uLqSunDir.xz / max(uLqSunDir.y, 0.2) * depth * 0.75;
  float A = depth * uLqCau.z, tc = uLqCauTime;
  vec3 c1 = vec3(lqCausticAt(xz, A * 0.975, 1.), lqCausticAt(xz, A, 1.), lqCausticAt(xz, A * 1.025, 1.));
  float c2 = lqCausticAt(xz * 1.63 + vec2(0.23, -0.11) * tc + vec2(3.7, 1.9), A * 0.5, 0.8);
  float c3 = lqCausticAt(xz * 0.57 + vec2(-0.09, 0.17) * tc + vec2(9.1, -4.3), A * 1.7, 1.3);
  vec3 c = 0.5 * c1 + 0.3 * c2 + 0.2 * c3;
  return mix(vec3(1.), 0.84 + 0.16 * c, uLqCau.y * fade);
}
`;

// =============================================================================================
// 4. Preset mặt nước
// =============================================================================================
export const WATER_PRESETS = Object.freeze({
  pool: { absorb: [0.30, 0.055, 0.04], scatter: '#2C9CC0', scatterK: 0.12, scatterGain: 0.05, waves: { amp: 0.012, wavelength: [0.8, 3.5], count: 5, steep: 0.25, dir: 30 },
    ripples: { amp: 0.0022, wavelength: [0.07, 0.45] }, foam: { crest: 0, shore: 0.35, shoreWidth: 0.05 }, caustics: 1.1, causticA: 0.55, bottom: 'tiles', roughness: 0.025, env: 1.0, maxLen: 6, haze: [40, 120] },
  sea_shallow: { absorb: [0.8, 0.13, 0.1], scatter: '#0E8C9C', scatterK: 0.2, scatterGain: 0.09, waves: { amp: 0.07, wavelength: [1.2, 14], count: 8, steep: 0.6, dir: 20 },
    ripples: { amp: 0.0024, wavelength: [0.09, 0.8] }, foam: { crest: 0.9, crestJ: 0.9, shore: 0.6, shoreWidth: 0.07 }, caustics: 0.75, causticA: 0.5, causticDepth: 2.2, bottom: 'sand', roughness: 0.03, env: 1.0, maxLen: 7, haze: [18, 70],
    glitter: 1, mist: 0.45, refractMax: 0.14 },
  glass: { absorb: [0.22, 0.045, 0.03], scatter: '#7FD0E0', scatterK: 0.02, scatterGain: 0.02, waves: { amp: 0, count: 0 },
    ripples: { amp: 0.00005, wavelength: [0.008, 0.04] }, foam: { crest: 0, shore: 0, shoreWidth: 0.004, splash: 0.06 }, deep: '#9ACBD8', deepGain: 0.5, caustics: 0.3, causticA: 0.25, bottom: null, roughness: 0.02, env: 1.15, maxLen: 0.14,
    meniscus: { height: 0.005, length: 0.0034 }, haze: [50, 200], glitter: 0, mist: 0, refractMax: 0.07, sky: { clouds: 0, sunIntensity: 3 } },
  murky: { absorb: [1.1, 0.75, 1.0], scatter: '#6E7A3A', scatterK: 1.4, scatterGain: 0.10, waves: { amp: 0.01, wavelength: [0.6, 3], count: 5, steep: 0.2, dir: 40 },
    ripples: { amp: 0.0018, wavelength: [0.08, 0.5] }, foam: { crest: 0, shore: 0.5, shoreWidth: 0.06, color: '#D8D2B8' }, caustics: 0.25, causticA: 0.5, bottom: 'sand', roughness: 0.06, env: 0.8, maxLen: 3, haze: [20, 80],
    sand: { color: '#5B5038' } },
});

function mergePreset(name, o) {
  const P = WATER_PRESETS[name] || WATER_PRESETS.pool;
  const out = JSON.parse(JSON.stringify(P));
  for (const k of Object.keys(o)) {
    if (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = { ...out[k], ...o[k] };
    else if (o[k] !== undefined) out[k] = o[k];
  }
  out.preset = name;
  return out;
}

// sóng có seed: Gerstner (dịch ngang + đứng) và gợn chỉ-pháp-tuyến, tán sắc nước sâu ω = sqrt(g k)
function waveSet(seed, { amp = 0.03, wavelength = [1, 6], count = 6, steep = 0.4, dir = 20, spread = 70 } = {}, n) {
  const R = rng(seed), out = [];
  const [l0, l1] = wavelength;
  for (let i = 0; i < n; i++) {
    if (i >= count || amp <= 0) { out.push([1, 0, 1, 0, 0, 0, 0]); continue; }
    const f = count > 1 ? i / (count - 1) : 0;
    const lam = l1 * Math.pow(l0 / l1, f) * R.range(0.85, 1.15);
    const k = (2 * Math.PI) / lam, a = (dir + R.gauss(0, spread / 2.2)) * Math.PI / 180;
    const A = amp * Math.pow(lam / l1, 0.9) * R.range(0.7, 1.2);
    const om = Math.sqrt(G * k), ph = R.range(0, Math.PI * 2);
    const Q = Math.min(1 / count, steep / Math.max(1e-6, k * A * count));
    out.push([Math.cos(a), Math.sin(a), k, A, om, ph, Q]);
  }
  return out;
}

// =============================================================================================
// 5. Mặt nước
// =============================================================================================
function rectGrid({ size = [20, 20], center = [0, 0], focus = null, segments = 360, power = 2.2 }) {
  const N = segments, pos = new Float32Array((N + 1) * (N + 1) * 3), idx = [];
  const fx = focus ? focus[0] : center[0], fz = focus ? focus[1] : center[1];
  const x0 = center[0] - size[0] / 2, x1 = center[0] + size[0] / 2, z0 = center[1] - size[1] / 2, z1 = center[1] + size[1] / 2;
  const warp = (u, f, a, b) => (u < 0 ? f + (f - a) * -Math.pow(-u, power) : f + (b - f) * Math.pow(u, power));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, k = (j * (N + 1) + i) * 3;
    pos[k] = warp(u, fx, x0, x1); pos[k + 1] = 0; pos[k + 2] = warp(v, fz, z0, z1);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}
function discGrid({ radius = 0.05, rings = 96, segments = 160, power = 0.75 }) {
  const pos = [0, 0, 0], idx = [];
  for (let r = 1; r <= rings; r++) {
    const rr = radius * Math.pow(r / rings, power);
    for (let s = 0; s < segments; s++) { const a = (s / segments) * Math.PI * 2; pos.push(rr * Math.cos(a), 0, rr * Math.sin(a)); }
  }
  for (let s = 0; s < segments; s++) idx.push(0, 1 + ((s + 1) % segments), 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segments; s++) {
    const a = 1 + (r - 1) * segments + s, b = 1 + (r - 1) * segments + ((s + 1) % segments), c = a + segments, d = b + segments;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}

function prefix(defs) { return Object.entries(defs).map(([k, v]) => `#define ${k} ${v}`).join('\n') + '\n'; }

/**
 * water(ctx, opts) — mặt nước giải tích theo t.
 * opts: preset ('pool' | 'sea_shallow' | 'glass' | 'murky'), seed, level (y mặt tĩnh), shape 'rect' { size, center, focus, segments } | 'disc' { radius, center },
 *       bottom ('sand' | 'tiles' | null) + depth (số | hàm (x, z) → độ sâu dương), sunDir (cho caustics; mặc định đọc đèn key của look),
 *       sky (tham số skyEnvironment), mọi khóa của preset để ghi đè (absorb, scatter, waves, ripples, foam, caustics, roughness, haze, maxLen).
 * Trả: { group, mesh, bottom, material, uniforms, preset, update(t), setLevel(y), heightAt(x, z, t), addSplash(s), addDrop(x, z, t0, r), caustics(material), physics(), depthAt }.
 */
export function water(ctx, opts = {}) {
  const P = mergePreset(opts.preset || 'pool', opts);
  const mgr = liquidPasses(ctx), seed = opts.seed ?? 11;
  const group = new THREE.Group(); group.name = (opts.name || 'nuoc') + '_nhom';
  const disc = (opts.shape || (P.preset === 'glass' ? 'disc' : 'rect')) === 'disc';
  const center = opts.center || [0, 0];
  const level0 = opts.level ?? 0;
  const gw = waveSet(seed, P.waves, NGW), rw = waveSet(seed * 7 + 3, { amp: P.ripples.amp, wavelength: P.ripples.wavelength, count: NRW, steep: 0.2, dir: (P.waves.dir ?? 20) + 25, spread: 140 }, NRW);
  const sky = skyEnvironment(ctx, opts.sky || P.sky || {});   // cốc: trời studio không mây (mây phản chiếu thành sọc trên mặt nước nhỏ)
  const bdU = ctx.look && ctx.look.backdropObj ? ctx.look.backdropObj.uniforms : null;

  const U = {
    ...mgr.U,
    uLqGw: { value: gw.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3])) }, uLqGp: { value: gw.map((w) => new THREE.Vector4(w[4], w[5], w[6], 0)) },
    uLqRw: { value: rw.map((w) => new THREE.Vector4(w[0], w[1], w[2], w[3])) }, uLqRp: { value: rw.map((w) => new THREE.Vector2(w[4], w[5])) },
    uLqNgw: { value: P.waves.amp > 0 ? Math.min(NGW, P.waves.count) : 0 },
    uLqFade: { value: new THREE.Vector4(...(P.rippleFade || (disc ? [3, 8] : [6, 26])), P.swellFade ?? 60, 0) },
    uLqSa: { value: Array.from({ length: MAX_SP }, () => new THREE.Vector4()) }, uLqSb: { value: Array.from({ length: MAX_SP }, () => new THREE.Vector4(0, 1, 1, 0)) },
    uLqSc: { value: Array.from({ length: MAX_SP }, () => new THREE.Vector4(1, 0, 1, 0)) }, uLqNsp: { value: 0 },
    uLqDr: { value: Array.from({ length: MAX_DR }, () => new THREE.Vector4()) }, uLqNdr: { value: 0 },
    uLqDisc: { value: new THREE.Vector4(disc ? (opts.radius || 0.05) : 0, P.meniscus ? P.meniscus.height : 0, P.meniscus ? P.meniscus.length : 0.003, 0) },
    uLqSlosh: { value: new THREE.Vector4() }, uLqCenter: { value: new THREE.Vector2(center[0], center[1]) },
    uLqAbsorb: { value: new THREE.Vector3(...P.absorb) }, uLqScatter: { value: lin(P.scatter, P.scatterGain) }, uLqScatterK: { value: P.scatterK },
    uLqFoam: { value: new THREE.Vector4(P.foam.crest || 0, P.foam.crestJ ?? 0.85, P.foam.shore || 0, P.foam.shoreWidth || 0.05) },
    uLqFoamColor: { value: lin(P.foam.color || '#F4FAFC', 0.92) }, uLqFoamScale: { value: P.foam.scale ?? (disc ? 40 : 1.6) },
    uLqMaxLen: { value: P.maxLen }, uLqHaze: { value: new THREE.Vector2(...P.haze) }, uLqRoughDist: { value: P.roughDist ?? 0.0012 },
    uLqDeep: { value: P.deep ? lin(P.deep, P.deepGain ?? 0.5) : lin(P.scatter, P.scatterGain * 1.2) }, uLqFoamK: { value: P.foam.splash ?? 1 },
    uLqGlitter: { value: new THREE.Vector4(P.glitter ?? 0, P.mist ?? 0, P.refractMax ?? 0.25, 0) }, uLqSunCol: { value: lin(P.sunColor || '#FFF4E0', P.sunGain ?? 2.4) },
  };
  if (bdU) Object.assign(U, bdU);

  const m = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: P.roughness, metalness: 0, ior: 1.333, specularIntensity: 1, envMap: sky, envMapIntensity: P.env });
  m.name = 'liquid.water.' + P.preset;
  const defs = { LQ_WATER: 1, LQ_BACKDROP: bdU ? 1 : 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    let vs = prefix(defs) + GLSL_TIME + GLSL_FIELD + 'varying vec3 vLqW; varying vec2 vLqXZ;\n' + sh.vertexShader;
    vs = vs.replace('#include <beginnormal_vertex>', /* glsl */`
      vec3 lqP0 = (modelMatrix * vec4(position, 1.0)).xyz;
      vec3 lqDisp; vec3 lqNw; float lqJac;
      lqSurface(lqP0.xz, distance(lqP0, cameraPosition), lqDisp, lqNw, lqJac);
      vec3 objectNormal = lqNw;`);
    vs = vs.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + lqDisp; vLqXZ = lqP0.xz;');
    vs = vs.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vLqW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = prefix(defs) + GLSL_TIME + GLSL_SCREEN + GLSL_FIELD + GLSL_HASH + (bdU ? GLSL_BACKDROP : '') + /* glsl */`
      varying vec3 vLqW; varying vec2 vLqXZ;
      uniform vec3 uLqAbsorb, uLqScatter, uLqFoamColor, uLqDeep; uniform float uLqScatterK, uLqMaxLen, uLqRoughDist, uLqFoamScale;
      uniform vec4 uLqFoam; uniform vec2 uLqHaze; uniform float uLqFoamK;
      uniform vec4 uLqGlitter; uniform vec3 uLqSunCol; uniform vec3 uLqSunDir;
    ` + sh.fragmentShader;
    fs = fs.replace('#include <alphahash_fragment>', /* glsl */`#include <alphahash_fragment>
      float lqDist = distance(vLqW, cameraPosition);
      vec3 lqD; vec3 lqNw; float lqJac;
      lqSurface(vLqXZ, lqDist, lqD, lqNw, lqJac);
      vec3 lqSp = lqProj(vLqW);
      float lqThick = lqSceneZ(lqSp.xy) - lqSp.z;
      float lqFoamM = uLqFoam.x * smoothstep(uLqFoam.y, uLqFoam.y - 0.2, lqJac) * smoothstep(0.0, 0.06, lqD.y)
                    + uLqFoam.z * (1. - smoothstep(0., uLqFoam.w, lqThick)) + uLqFoamK * lqSplashFoam(vLqXZ, uLqTime);
      lqFoamM *= 1. - smoothstep(uLqHaze.x, uLqHaze.y * 0.6, lqDist);
      float lqFoamA = lqFoamNet(vLqXZ * uLqFoamScale, uLqTime, clamp(lqFoamM, 0., 1.), lqDist);
      diffuseColor.rgb = uLqFoamColor * lqFoamA;`);
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(min(roughnessFactor + uLqRoughDist * lqDist, 0.35), 0.6, lqFoamA);');
    fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(lqNw, 0.)).xyz);');
    fs = fs.replace('#include <opaque_fragment>', /* glsl */`
      {
        vec3 V = normalize(cameraPosition - vLqW);
        float NdV = clamp(dot(lqNw, V), 0., 1.);
        float F = 0.02 + 0.98 * pow(1. - NdV, 5.);
        vec3 Rd0 = refract(-V, vec3(0., 1., 0.), 0.75);
        vec3 Rd = refract(-V, normalize(mix(lqNw, vec3(0., 1., 0.), 0.55)), 0.75);   // pháp tuyến khúc xạ dịu hơn phản xạ (gợn nhỏ ít bẻ ảnh đáy)
        vec3 lqDv = Rd - Rd0; float lqDl = length(lqDv);
        if (lqDl > uLqGlitter.z) Rd = Rd0 + lqDv * (uLqGlitter.z / lqDl);           // giới hạn độ lệch khúc xạ: vật chìm không bị méo thành vằn
        Rd = normalize(vec3(Rd.x, min(Rd.y, -0.12), Rd.z));   // mặt dốc quay lưng (thành hố): giữ tia đi xuống
        vec4 mh = lqMarch(vLqW, Rd, uLqMaxLen);
        float path = mh.z;
        // vật chìm mờ dần theo quãng đường trong nước (5 mẫu, bán kính ∝ quãng đường)
        float br = min(path * 0.01, 0.012); vec2 bo = vec2(br, br * uLqCam.z / uLqCam.w);
        vec4 bg = lqA(mh.xy) * 0.4 + (lqA(mh.xy + vec2(bo.x, 0.)) + lqA(mh.xy - vec2(bo.x, 0.)) + lqA(mh.xy + vec2(0., bo.y)) + lqA(mh.xy - vec2(0., bo.y))) * 0.15;
        if (mh.w < 0.5 || bg.a < 0.01) { path = uLqMaxLen; bg.rgb = bg.a > 0.01 ? bg.rgb / max(bg.a, 1e-3) : uLqDeep; }
        else bg.rgb /= max(bg.a, 1e-3);
        vec3 Tr = exp(-uLqAbsorb * path);
        vec3 body = bg.rgb * Tr + uLqScatter * (1. - exp(-uLqScatterK * path * 4.));
        float lqHole = smoothstep(0.03, 0.2, -lqHf);                                   // thành hố lõm: xanh tối trong
        body = mix(body, uLqDeep * 0.6, lqHole * 0.75);
        outgoingLight += body * (1. - F) * (1. - lqFoamA);
        outgoingLight += uLqFoamColor * lqFoamA * 0.32;                                // bọt tán xạ ánh trời (không xám khi nắng ngược)
        if (uLqGlitter.x > 0.) {                                                        // dải lấp lánh nắng: specular rất hẹp trên pháp tuyến vi mô (nhiễu tất định trôi theo t)
          vec2 gp = vLqXZ * 6.5; float gt = uLqTime, ge = 0.35;
          vec2 o1 = vec2(0.8 * gt, 0.25 * gt), o2 = vec2(-0.45 * gt, 1.05 * gt);
          float n0 = lqVNoise(gp + o1) + 0.6 * lqVNoise(gp * 2.6 + o2);
          float nx = lqVNoise(gp + vec2(ge, 0.) + o1) + 0.6 * lqVNoise((gp + vec2(ge, 0.)) * 2.6 + o2);
          float nz = lqVNoise(gp + vec2(0., ge) + o1) + 0.6 * lqVNoise((gp + vec2(0., ge)) * 2.6 + o2);
          float far = smoothstep(2., 30., lqDist);
          vec3 Nm = normalize(lqNw + vec3(-(nx - n0), 0., -(nz - n0)) * (0.55 + 0.6 * far));
          float pw = mix(2600., 1100., far);
          float g = pow(max(dot(reflect(-V, Nm), uLqSunDir), 0.), pw) * mix(3., 4.5, far) * smoothstep(1.5, 6., lqDist);   // tiền cảnh đã có highlight của đèn key
          outgoingLight += uLqSunCol * g * uLqGlitter.x * (1. - lqFoamA) * (1. - smoothstep(uLqHaze.x, uLqHaze.y, lqDist));
        }
        #if LQ_BACKDROP
          float hz = smoothstep(uLqHaze.x, uLqHaze.y, lqDist);
          vec3 kb = kitBackdrop(lqSp.xy);
          float mist = uLqGlitter.y * smoothstep(uLqHaze.x * 0.3, uLqHaze.x * 1.6, lqDist);   // sương nhẹ về phía chân trời, tan hẳn vào phông ở xa
          outgoingLight = mix(outgoingLight, kb * 1.1 + 0.015, mist);
          outgoingLight = mix(outgoingLight, kb, hz);
          diffuseColor.a = 1. - hz;
        #endif
      }
      gl_FragColor = vec4(outgoingLight, diffuseColor.a);`);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'lq-water-' + JSON.stringify(defs);

  const geo = disc ? discGrid({ radius: opts.radius || 0.05, rings: opts.rings || 90, segments: opts.segments || 180 })
    : rectGrid({ size: opts.size || [40, 40], center, focus: opts.focus || center, segments: opts.segments || 380, power: opts.power || 2.4 });
  const mesh = new THREE.Mesh(geo, m);
  mesh.name = opts.name || 'nuoc'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.userData.camIgnore = true; mesh.userData.lookIgnoreSubject = true;
  if (disc) mesh.position.set(center[0], level0, center[1]); else mesh.position.set(0, level0, 0);
  group.add(mesh);
  mgr.register(mesh, 'surface');

  // ---------- caustics (vá vật liệu dưới nước)
  const CU = {
    uLqCRw: U.uLqRw, uLqCRp: U.uLqRp,
    uLqCau: { value: new THREE.Vector4(level0, P.caustics, P.causticA, P.causticDepth ?? (disc ? 0.3 : 3.5)) },
    uLqSunDir: { value: new THREE.Vector3(...(opts.sunDir || [0.3, 1, 0.2])).normalize() }, uLqCauTime: mgr.U.uLqTime,
  };
  U.uLqSunDir = CU.uLqSunDir;      // dải lấp lánh của mặt nước dùng chung hướng nắng với caustics
  const patched = [];
  function caustics(mat) {
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, CU);
      sh.vertexShader = 'varying vec3 vLqCW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 lqw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lqw = instanceMatrix * lqw;
        #endif
          vLqCW = (modelMatrix * lqw).xyz; }`);
      sh.fragmentShader = GLSL_CAUSTIC + sh.fragmentShader.replace('#include <lights_fragment_begin>',
        'vec3 lqCau = lqCaustic(vLqCW);\n' + THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct(', 'directLight.color *= lqCau; RE_Direct('));
    };
    mat.customProgramCacheKey = () => prevKey() + '|lqcau';
    mat.needsUpdate = true;
    patched.push(mat);
    return mat;
  }

  // ---------- đáy
  const depthFn = typeof opts.depth === 'function' ? opts.depth : ((d) => () => d)(opts.depth ?? 1.2);
  let bottom = null;
  if (P.bottom && !disc) bottom = makeBottom(ctx, P, { center: opts.bottomCenter || center, size: opts.bottomSize || opts.size || [40, 40], focus: opts.focus || center, level: level0, depthFn, seed, caustics, pebbles: opts.pebbles ?? (P.bottom === 'sand'), sky });
  if (bottom) group.add(bottom);

  // ---------- splash / giọt
  const splashes = [], drops = [];
  function addSplash(s) {
    const i = splashes.length; if (i >= MAX_SP) { console.warn('[liquid] quá', MAX_SP, 'splash'); return; }
    splashes.push(s);
    const p = s.params;
    U.uLqSa.value[i].set(p.at[0], p.at[2], p.t0, p.R);
    U.uLqSb.value[i].set(p.Dm, p.Am, p.Tc, p.ringA);
    U.uLqSc.value[i].set(p.Tcl, p.moundH, p.Tj, p.lipH);
    U.uLqNsp.value = splashes.length;
    for (const d of s.reentries || []) addDrop(d[0], d[1], d[2], d[3]);
  }
  function addDrop(x, z, t0, r) {
    if (drops.length >= MAX_DR) return;
    U.uLqDr.value[drops.length].set(x, z, t0, r); drops.push([x, z, t0, r]); U.uLqNdr.value = drops.length;
  }

  // ---------- CPU: độ cao mặt (khớp shader, bỏ dịch ngang Gerstner) — để đặt vật, tính mức nước, QA
  function ringJS(r, tau, A, k, r0, w0) {
    const om = Math.sqrt(G * k), cg = 0.5 * om / k, re = r0 + cg * tau, wd = w0 + 0.35 * cg * tau, x = (r - re) / wd;
    const env = A * Math.exp(-x * x) / Math.sqrt(Math.max(r / Math.max(r0, 1e-3), 1)) * Math.exp(-0.35 * tau) * smoothstep(0, 0.6 * r0 + 1e-3, r);
    return env * Math.cos(k * (r - r0) - om * tau);
  }
  function heightAt(x, z, t) {
    let h = 0;
    const ng = U.uLqNgw.value;
    for (let i = 0; i < ng; i++) { const w = gw[i]; h += w[3] * Math.sin(w[2] * (w[0] * x + w[1] * z) - w[4] * t + w[5]); }
    for (const s of splashes) {
      const p = s.params, tau = t - p.t0; if (tau <= 0) continue;
      const r = Math.hypot(x - p.at[0], z - p.at[2]);
      if (tau < p.Tcl) {
        const u = tau / p.Tc, D = tau < p.Tc ? p.Dm * Math.sin(1.5707963 * u) : p.Dm * Math.cos(1.5707963 * (tau - p.Tc) / (p.Tcl - p.Tc));
        const Ar = tau < p.Tc ? p.Am * (0.45 + 0.55 * Math.sqrt(u)) : p.Am * (1 - 0.6 * (tau - p.Tc) / (p.Tcl - p.Tc));
        const q = r / Ar; if (q < 1) h -= D * (1 - q * q) ** 2;
      }
      if (tau > 0.015) for (const [lm, am, wf] of [[2.4, 0.55, 1.4], [4.2, 1, 2.4], [7.5, 0.6, 4.0]]) h += ringJS(r, tau, p.ringA * am, (2 * Math.PI) / (lm * p.R), p.Am * 0.95, wf * p.R);
    }
    if (disc) {
      const r = Math.hypot(x - center[0], z - center[1]), Rd = U.uLqDisc.value.x;
      h += U.uLqDisc.value.y * Math.exp(-Math.max(Rd - r, 0) / U.uLqDisc.value.z);
      const S = U.uLqSlosh.value, kk = 1.5707963 / Rd;
      h += (r > 1e-4 ? Math.sin(kk * r) / r : kk) * (S.x * (x - center[0]) + S.y * (z - center[1])) + S.z * Math.cos(Math.PI * r / Rd);
    }
    return mesh.position.y + h;
  }

  function update(t) {
    mgr.begin(t);
    U.uLqTime.value = t;
    CU.uLqCau.value.x = mesh.position.y;
    if (!opts.sunDir && ctx.look && ctx.look.lightState && ctx.look.lightState.keyDir) {
      CU.uLqSunDir.value.copy(ctx.look.lightState.keyDir).normalize();   // mỗi khung (keyDir là vector bị ghi đè tại chỗ)
    }
  }
  function setLevel(y) { mesh.position.y = y; CU.uLqCau.value.x = y; }
  function setSlosh(tx, tz, axi) { U.uLqSlosh.value.set(tx, tz, axi, 0); }

  return {
    group, mesh, bottom, material: m, uniforms: U, causticUniforms: CU, preset: P, passes: mgr, splashes, drops,
    update, setLevel, setSlosh, heightAt, addSplash, addDrop, caustics, depthAt: depthFn,
    level: () => mesh.position.y,
    physics: () => [{ name: mesh.name, role: 'liquid', support: 'fixed' }, ...(bottom ? [{ name: bottom.name, role: 'solid', support: 'fixed' }] : [])],
    dispose() { geo.dispose(); m.dispose(); bottom?.geometry.dispose(); },
  };
}

// ---------- đáy cát / gạch (caustics vá sẵn) + sỏi rải
function makeBottom(ctx, P, { center, size, focus, level, depthFn, seed, caustics, pebbles, sky }) {
  const N = 220;
  const g = rectGrid({ size, center, focus, segments: N, power: 2.0 });
  const pos = g.attributes.position;
  const sandRip = P.bottom === 'sand';
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    let y = level - depthFn(x, z);
    if (sandRip) {   // gợn cát: hai hệ sóng chéo + nhiễu thấp (đơn vị mét)
      y += 0.012 * Math.sin(z * 6.3 + 1.4 * Math.sin(x * 0.8)) * (0.6 + 0.4 * Math.sin(x * 0.5 + z * 0.3)) + 0.006 * Math.sin(z * 11.7 - x * 1.9);   // gợn cát song song bờ
    }
    pos.setY(i, y);
  }
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color((P.sand && P.sand.color) || (sandRip ? '#E6D3AC' : '#DCEFF5')), roughness: 0.92, metalness: 0 });
  const tiles = P.bottom === 'tiles';
  // gợn cát nhỏ (bước sóng 8–12 cm, đỉnh bất đối xứng, vặn theo nhiễu) làm bằng pháp tuyến trong shader; tắt dần theo khoảng cách
  const SAND_H = /* glsl */`
    float lqSandH(vec2 x){
      float w = lqVNoise(x * 0.7) + 0.2 * sin(x.x * 1.3);
      float ph = 6.2831853 * (x.y + 0.12 * x.x + w * 0.05) / 0.1;
      float h = sin(ph) + 0.3 * sin(2. * ph + 0.8);
      float ph2 = 6.2831853 * (0.8 * x.x - 0.6 * x.y + w * 0.1) / 0.16;
      return 0.0014 * h * (0.4 + 0.6 * lqVNoise(x * 0.8 + 2.)) + 0.0005 * sin(ph2);
    }
`;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vLqBW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vLqBW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = 'varying vec3 vLqBW;\n' + GLSL_HASH + (tiles ? '' : SAND_H) + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
      ${tiles ? `vec2 tq = vLqBW.xz / 0.25; vec2 tf = abs(fract(tq) - 0.5); float grout = smoothstep(0.47, 0.49, max(tf.x, tf.y));
        float tv = lqHash21(ivec2(floor(tq))); diffuseColor.rgb *= mix(vec3(0.94 + 0.08 * tv, 0.98 + 0.04 * tv, 1.0), vec3(0.62, 0.70, 0.74), grout);`
        : `float gr = lqVNoise(vLqBW.xz * 180.) * 0.5 + lqVNoise(vLqBW.xz * 61.) * 0.3 + lqVNoise(vLqBW.xz * 9.) * 0.2;
        float dark = lqVNoise(vLqBW.xz * 1.3);
        diffuseColor.rgb *= (0.82 + 0.32 * gr) * mix(0.9, 1.06, dark);
        float speck = step(0.93, lqHash21(ivec2(floor(vLqBW.xz * 260.))));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.27, 0.22), speck * 0.5);
        float shell = step(0.985, lqHash21(ivec2(floor(vLqBW.xz * 40.)) + 17));     // mảnh vỏ / hạt thô thưa
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.84), shell * 0.6);
        diffuseColor.rgb *= 0.97 + 0.06 * clamp(lqSandH(vLqBW.xz) / 0.0014, -1., 1.);    // đỉnh gợn sáng hơn, rãnh tối hơn`}
      }`);
    if (!tiles) fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float lqAmp = 1. - smoothstep(2.5, 11., distance(vLqBW, cameraPosition));
        if (lqAmp > 0.) {
          float e = 0.006, h0 = lqSandH(vLqBW.xz);
          vec3 gW = vec3(-(lqSandH(vLqBW.xz + vec2(e, 0.)) - h0) / e, 0., -(lqSandH(vLqBW.xz + vec2(0., e)) - h0) / e) * lqAmp;
          normal = normalize(normal + (viewMatrix * vec4(gW, 0.)).xyz);
        }
      }`);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'lq-bottom-' + P.bottom;
  caustics(mat);
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'day_nuoc'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.camIgnore = true;
  if (pebbles) {
    const R = rng(seed * 13 + 5), n = 90;
    const pg = new THREE.IcosahedronGeometry(1, 2);
    const pp = pg.attributes.position;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i); const k = 1 + 0.12 * Math.sin(x * 3.1 + y * 2.3) * Math.cos(z * 2.7); pp.setXYZ(i, x * k, y * k * 0.55, z * k); }
    pg.computeVertexNormals();
    const pm = new THREE.MeshStandardMaterial({ color: '#8C8172', roughness: 0.7, envMap: sky || null, envMapIntensity: 2.2 });   // ánh sáng trời tản dưới nước: mặt khuất nắng không đen
    caustics(pm);
    const inst = new THREE.InstancedMesh(pg, pm, n);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      // trung cảnh + một ít tiền cảnh (độ lệch khúc xạ đã giới hạn, vật chìm mờ theo quãng đường); chừa vòng quanh điểm chạm
      let x, z;
      do { x = focus[0] + R.range(-3.2, 3.2) * (0.6 + 0.4 * R.next()); z = focus[1] - 0.6 - Math.pow(R.next(), 0.8) * 7.5; } while (Math.hypot(x - focus[0], z - focus[1]) < 0.9);
      const sz = R.range(0.02, 0.06) * (R.chance(0.15) ? 1.7 : 1);
      p.set(x, level - depthFn(x, z) + sz * 0.2, z); q.setFromEuler(new THREE.Euler(R.range(-0.2, 0.2), R.range(0, 6.28), R.range(-0.2, 0.2))); s.set(sz, sz, sz * R.range(0.7, 1.2));
      inst.setMatrixAt(i, mtx.compose(p, q, s)); inst.setColorAt(i, c.set(R.pick(['#A89C88', '#8A8176', '#C2B293', '#7C746A', '#B0A79A'])));
    }
    inst.receiveShadow = true; inst.castShadow = false; inst.name = 'soi_day'; inst.userData.camIgnore = true;
    inst.instanceColor.needsUpdate = true;
    mesh.add(inst);
  }
  return mesh;
}

// =============================================================================================
// 6. Vật liệu chất lỏng cho giọt / cột nước / màng / khối nước trong cốc
// =============================================================================================
/**
 * liquidMaterial(ctx, { mode, source, tint, absorb, behind, foam, sky, env, roughness, sheetAlpha, cylinder })
 *  mode 'thick' : vật đặc (giọt, cột Worthington, mép dày vương miện, dòng rót): khúc xạ "thấu kính cầu" qua ảnh nền
 *                 (vào: refract n; ra: pháp tuyến của cầu bán kính cục bộ aLqR) → ảnh ngược, phóng to như giọt thật.
 *  mode 'sheet' : màng mỏng (vương miện): hòa trộn alpha = 1 − (1−F)·T(độ dày), phản chiếu đầy đủ.
 *  mode 'body'  : khối nước hình trụ trong cốc nhìn từ cạnh: tia khúc xạ đi trong trụ (dây cung giải tích), ra ở thành sau,
 *                 hấp thụ theo dây cung; vật trong nước (bi) thấy qua ray-march ảnh A.
 *  source 'A' | 'B' (mặc định: thick/sheet → 'B', body → 'A'). Thuộc tính tùy chọn: aLqR (bán kính cục bộ), aLqFoam (0..1 bọt khí).
 */
export function liquidMaterial(ctx, o = {}) {
  const mode = o.mode || 'thick';
  const mgr = liquidPasses(ctx);
  const src = o.source || (mode === 'body' ? 'A' : 'B');
  const sky = o.envMap || skyEnvironment(ctx, o.sky || {});
  const U = {
    ...mgr.U,
    uLqAbsorb: { value: new THREE.Vector3(...(o.absorb || [0.6, 0.12, 0.09])) },
    uLqTint: { value: lin(o.tint || '#E6FAFF', 1) },
    uLqBehind: { value: o.behind ?? 0.35 }, uLqRdef: { value: o.radius ?? 0.02 },
    uLqFoamColor: { value: lin(o.foamColor || '#F2F8FA', 0.9) },
    uLqSheetA: { value: o.sheetAlpha ?? 0.1 }, uLqThin: { value: o.thinScale ?? 1 },
    uLqCyl: { value: new THREE.Vector4(...(o.cylinder || [0, 0, 0.05, 0])) },   // x, z tâm, bán kính, (y không dùng)
    uLqMaxLen: { value: o.maxLen ?? 0.3 },
  };
  const m = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: o.roughness ?? 0.035, metalness: 0, ior: 1.333, specularIntensity: 1, envMap: sky, envMapIntensity: o.env ?? 1.1,
    side: mode === 'sheet' ? THREE.DoubleSide : THREE.FrontSide, transparent: mode === 'sheet', depthWrite: mode !== 'sheet' });
  m.name = 'liquid.' + mode;
  const defs = { LQ_MODE_THICK: mode === 'thick' ? 1 : 0, LQ_MODE_SHEET: mode === 'sheet' ? 1 : 0, LQ_MODE_BODY: mode === 'body' ? 1 : 0, LQ_SRC_B: src === 'B' ? 1 : 0 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    let vs = prefix(defs) + `attribute float aLqR; attribute float aLqFoam; varying vec3 vLqW; varying float vLqR; varying float vLqF; uniform float uLqRdef;\n` + sh.vertexShader;
    vs = vs.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 lqw = vec4(transformed, 1.0); float lqs = length(modelMatrix[0].xyz);
      #ifdef USE_INSTANCING
        lqw = instanceMatrix * lqw; lqs *= length(instanceMatrix[0].xyz);
      #endif
        vLqW = (modelMatrix * lqw).xyz; vLqR = (aLqR > 0. ? aLqR : uLqRdef) * lqs; vLqF = aLqFoam; }`);
    let fs = prefix(defs) + GLSL_TIME + GLSL_SCREEN + /* glsl */`
      varying vec3 vLqW; varying float vLqR; varying float vLqF;
      uniform vec3 uLqAbsorb, uLqTint, uLqFoamColor; uniform float uLqBehind, uLqSheetA, uLqThin, uLqMaxLen; uniform vec4 uLqCyl;
      vec3 lqBg(vec2 uv){
      #if LQ_SRC_B
        return textureLod(tLqB, uv, 0.).rgb;
      #else
        return lqA(uv).rgb;
      #endif
      }
    ` + sh.fragmentShader;
    fs = fs.replace('#include <alphahash_fragment>', `#include <alphahash_fragment>
      float lqFoamA = clamp(vLqF, 0., 1.);
      diffuseColor.rgb = uLqFoamColor * lqFoamA;`);
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.5, lqFoamA);');
    fs = fs.replace('#include <opaque_fragment>', /* glsl */`
      {
        vec3 Nw = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        vec3 V = normalize(cameraPosition - vLqW);
        float NdV = clamp(dot(Nw, V), 0., 1.);
        float F = 0.02 + 0.98 * pow(1. - NdV, 5.);
      #if LQ_MODE_THICK
        vec3 r1 = refract(-V, Nw, 0.75);
        float Rl = max(vLqR, 1e-4);
        float chord = 2. * Rl * max(dot(r1, -Nw), 0.05);
        vec3 E = vLqW + r1 * chord;
        vec3 Ce = vLqW - Nw * Rl;
        vec3 ne = normalize(E - Ce);
        vec3 r2 = refract(r1, -ne, 1.333);
        if (dot(r2, r2) < 1e-4) r2 = reflect(r1, -ne);
        vec3 Q = E + r2 * uLqBehind;
        vec2 uv = lqProj(Q).xy;
      #if LQ_SRC_B
        uv = clamp(uv, 0.002, 0.998);
      #endif
        vec3 bg = lqBg(uv);
        vec3 body = bg * exp(-uLqAbsorb * chord) * uLqTint;
        outgoingLight += body * (1. - F) * (1. - lqFoamA);
        gl_FragColor = vec4(outgoingLight, 1.);
      #elif LQ_MODE_SHEET
        float th = max(vLqR, 1e-4) * uLqThin / max(NdV, 0.08);
        float T = exp(-6. * th) * (1. - lqFoamA * 0.85);
        float a = clamp(1. - (1. - F) * T * (1. - uLqSheetA), 0.02, 1.);
        gl_FragColor = vec4(outgoingLight / a, a);
      #else
        // khối nước hình trụ (trục đứng): tia khúc xạ, dây cung trong trụ, ra ở thành sau
        vec3 r1 = refract(-V, Nw, 0.75);
        vec2 o2 = vLqW.xz - uLqCyl.xy; vec2 d2 = r1.xz;
        float A2 = dot(d2, d2), B2 = dot(o2, d2), C2 = dot(o2, o2) - uLqCyl.z * uLqCyl.z;
        float disc = max(B2 * B2 - A2 * C2, 0.);
        float sOut = A2 > 1e-6 ? (-B2 + sqrt(disc)) / A2 : 0.;
        sOut = clamp(sOut, 0., uLqMaxLen);
        vec4 mh = lqMarch(vLqW, r1, sOut);
        vec3 bg; float path;
        if (mh.w > 0.5) { bg = lqA(mh.xy).rgb; path = mh.z; }
        else {
          vec3 E = vLqW + r1 * sOut; vec3 ne = normalize(vec3(E.x - uLqCyl.x, 0., E.z - uLqCyl.y));
          vec3 r2 = refract(r1, -ne, 1.333); if (dot(r2, r2) < 1e-4) r2 = reflect(r1, -ne);
          vec4 m2 = lqMarch(E, r2, 1.5);
          bg = lqA(m2.xy).rgb; path = sOut;
        }
        vec3 body = bg * exp(-uLqAbsorb * path) * uLqTint;
        outgoingLight += body * (1. - F);
        gl_FragColor = vec4(outgoingLight, 1.);
      #endif
      }`);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => 'lq-mat-' + JSON.stringify(defs);
  m.userData.liquidMode = mode; m.userData.lqUniforms = U;
  return m;
}

/** Đánh dấu một mesh lỏng cho pre-pass: 'surface' (ẩn ở A) hoặc 'over' (ẩn ở A và B). */
export function registerLiquid(ctx, mesh, cls) { return liquidPasses(ctx).register(mesh, cls); }

/** Gắn thuộc tính aLqR (bán kính cục bộ) và aLqFoam cho một geometry (hằng số nếu không truyền mảng). */
export function setLiquidAttr(g, R = 0, foam = 0) {
  const n = g.attributes.position.count;
  const ra = R instanceof Float32Array ? R : new Float32Array(n).fill(R), fa = foam instanceof Float32Array ? foam : new Float32Array(n).fill(foam);
  g.setAttribute('aLqR', new THREE.BufferAttribute(ra, 1));
  g.setAttribute('aLqFoam', new THREE.BufferAttribute(fa, 1));
  return g;
}

// =============================================================================================
// 7. Thủy tinh + khối nước trong cốc (mức nước bảo toàn thể tích)
// =============================================================================================
/** Thủy tinh mỏng: hòa trộn, alpha theo Fresnel + tối mép (độ dày nhìn xiên), phản chiếu bầu trời/softbox. */
export function glassMaterial(ctx, o = {}) {
  const sky = o.envMap || skyEnvironment(ctx, o.sky || {});
  const m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.tint || '#F2FBF8'), roughness: o.roughness ?? 0.02, metalness: 0, ior: 1.5, specularIntensity: 1,
    envMap: sky, envMapIntensity: o.env ?? 1.4, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const U = { uGlBase: { value: o.base ?? 0.035 }, uGlEdge: { value: lin(o.edge || '#5F8C88', 0.35) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform float uGlBase; uniform vec3 uGlEdge;\n' + sh.fragmentShader.replace('#include <alphahash_fragment>', '#include <alphahash_fragment>\n vec3 lqTint = diffuseColor.rgb; diffuseColor.rgb = vec3(0.);')
      .replace('#include <opaque_fragment>', `
        { float NdV = abs(dot(normal, normalize(vViewPosition)));
          float F = 0.04 + 0.96 * pow(1. - NdV, 5.);
          float edge = pow(1. - NdV, 3.) * 0.75;
          float a = clamp(uGlBase + F + edge * 0.6, 0.0, 0.96);
          vec3 c = outgoingLight + uGlEdge * edge * (1. - F);
          gl_FragColor = vec4(c / max(a, 1e-3), a); }`);
  };
  m.customProgramCacheKey = () => 'lq-glass';
  m.name = 'liquid.glass';
  return m;
}

/** Lathe cốc: thành dày, miệng bo tròn, đáy dày. Gốc tọa độ = tâm đáy ngoài trên mặt bàn. */
export function cupGeometry({ radius = 0.04, height = 0.11, wall = 0.0025, base = 0.008, segments = 128 } = {}) {
  const ri = radius, ro = radius + wall, pts = [];
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(ro - 0.003, 0)); pts.push(new THREE.Vector2(ro - 0.0008, 0.0006)); pts.push(new THREE.Vector2(ro, 0.003));
  pts.push(new THREE.Vector2(ro, height - wall * 0.5));
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(new THREE.Vector2(ri + wall * 0.5 + Math.cos(a) * wall * 0.5, height - wall * 0.5 + Math.sin(a) * wall * 0.5)); }
  pts.push(new THREE.Vector2(ri, base + 0.003)); pts.push(new THREE.Vector2(ri - 0.002, base + 0.0004)); pts.push(new THREE.Vector2(ri - 0.004, base));
  pts.push(new THREE.Vector2(0, base));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

/**
 * container(ctx, opts) — cốc thủy tinh + khối nước.
 * opts: { at:[x,y,z] (tâm đáy ngoài), radius (trong), height, wall, base, level0 (mức nước so với đáy trong, m),
 *         inflow: (t) → thể tích đã rót vào (m³), bodies: [{ center: (t) → [x,y,z], radius }] (vật chìm, hình cầu),
 *         sloshes: [{ t0, amp, dir }] (kích động sánh), preset ('glass'), seed, marks: [mức...] (vạch chia), name }
 * Mức nước h(t) giải lặp: π r² (h − h0) = V_rót(t) + Σ V_chìm(cầu, h)  (thể tích chỏm cầu dưới mặt) → bảo toàn thể tích.
 */
export function container(ctx, opts = {}) {
  const at = opts.at || [0, 0, 0], ri = opts.radius ?? 0.04, H = opts.height ?? 0.11, wall = opts.wall ?? 0.0025, base = opts.base ?? 0.008;
  const group = new THREE.Group(); group.name = (opts.name || 'coc') + '_nhom';
  const cupG = cupGeometry({ radius: ri, height: H, wall, base });
  const glass = new THREE.Mesh(cupG, glassMaterial(ctx, opts.glass || {}));
  glass.name = opts.name || 'coc'; glass.position.set(at[0], at[1], at[2]); glass.renderOrder = 20; glass.castShadow = false; glass.receiveShadow = false;
  group.add(glass);
  registerLiquid(ctx, glass, 'surface');
  // bóng của cốc: lõi đổ bóng vô hình (thủy tinh vẫn có bóng mờ trên bàn)
  const shadowG = new THREE.CylinderGeometry(ri + wall, ri + wall, H * 0.98, 48, 1, true);
  const shadowM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shadowCaster = new THREE.Mesh(shadowG, shadowM); shadowCaster.position.set(at[0], at[1] + H * 0.49, at[2]); shadowCaster.castShadow = true; shadowCaster.userData.qaIgnore = true; shadowCaster.name = (opts.name || 'coc') + '_bong';
  if (opts.shadow) group.add(shadowCaster);

  const inner = ri - 0.0004, floorY = at[1] + base, area = Math.PI * inner * inner;
  const h0 = opts.level0 ?? 0.05;
  const W = water(ctx, { preset: opts.preset || 'glass', shape: 'disc', radius: inner, center: [at[0], at[2]], level: floorY + h0, seed: opts.seed ?? 5, name: opts.waterName || 'nuoc_coc', sky: opts.sky, ...(opts.water || {}) });
  group.add(W.group);
  // thành khối nước (trụ hở, đỉnh = mức nước + mặt khum) — khúc xạ "body"
  const bodyM = liquidMaterial(ctx, { mode: 'body', cylinder: [at[0], at[2], inner, 0], absorb: W.preset.absorb, tint: '#F4FFFF', maxLen: inner * 2.2, env: 1.0 });
  const segs = 128, rows = 2;
  const bg = new THREE.CylinderGeometry(inner, inner, 1, segs, rows, true);
  bg.translate(0, 0.5, 0);
  setLiquidAttr(bg, inner, 0);
  const body = new THREE.Mesh(bg, bodyM); body.name = (opts.waterName || 'nuoc_coc') + '_khoi'; body.position.set(at[0], floorY, at[2]); body.frustumCulled = false;
  group.add(body);
  registerLiquid(ctx, body, 'surface');

  const bodies = opts.bodies || [], inflow = opts.inflow || (() => 0), sloshes = opts.sloshes || [];
  const capVol = (r, d) => { const hh = clamp(d, 0, 2 * r); return Math.PI * hh * hh * (3 * r - hh) / 3; };   // chỏm cầu chìm sâu d
  function levelAt(t) {
    let h = h0 + inflow(t) / area;
    for (let it = 0; it < 12; it++) {
      let v = 0;
      for (const b of bodies) { const c = b.center(t); v += capVol(b.radius, floorY + h - (c[1] - b.radius)); }
      h = h0 + (inflow(t) + v) / area;
    }
    return floorY + h;
  }
  function update(t) {
    const L = levelAt(t);
    W.setLevel(L);
    W.update(t);
    body.scale.set(1, Math.max(1e-4, L - floorY), 1);
    // sánh: mode nghiêng (dao động tắt dần) + mode đối xứng (kích bởi vật rơi)
    let tx = 0, tz = 0, ax = 0;
    const k1 = 1.8412 / inner, om1 = Math.sqrt(G * k1 * Math.tanh(k1 * (L - floorY))), k0 = 3.8317 / inner, om0 = Math.sqrt(G * k0 * Math.tanh(k0 * (L - floorY)));
    for (const s of sloshes) {
      const tau = t - s.t0; if (tau <= 0) continue;
      const e = Math.exp(-tau * (s.damp ?? 2.2));
      const a = (s.amp ?? 0.002) * e * Math.sin(om1 * tau) * smoothstep(0, 0.05, tau);
      const d = s.dir ?? 0; tx += a * Math.cos(d) / inner; tz += a * Math.sin(d) / inner;
      ax += (s.axi ?? 0.0015) * e * Math.cos(om0 * tau) * smoothstep(0, 0.04, tau);
    }
    W.setSlosh(tx, tz, ax);
  }
  return {
    group, glass, body, water: W, levelAt, update, floorY, innerRadius: inner, area,
    physics: () => [{ name: glass.name, role: 'solid', support: 'fixed' }, { name: W.mesh.name, role: 'liquid', support: 'fixed' }, { name: body.name, role: 'liquid', support: 'fixed' }],
  };
}

