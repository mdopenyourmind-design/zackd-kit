// shade.js — M9: lớp "tô chiều sâu" cho vật liệu mô của khối da (bọc onBeforeCompile, KHÔNG sửa kit/materials).
// Trên mặt cắt (và nắp cutaway): tối dần xuống dưới và về hai mép, viền sáng ướt mảnh ở mỗi ranh lớp + bóng tiếp xúc ngay dưới ranh,
// loang màu nhẹ (nhiễu tất định), vùng quanh tâm viêm đỏ thẫm hơn, xa thì hồng nhạt hơn. Mặt trên da: tối dần về phía sau.
// Ranh lớp lấy từ chính hàm ranh của skinBlock (tĩnh), nướng một lần vào DataTexture (x, z) → y.
import * as THREE from 'three';

const NX = 256, NZ = 24;

/** Nướng các ranh (mặt trên + đáy từng lớp trừ lớp dưới cùng) thành texture float. */
export function boundaryTexture(block) {
  const fns = [block.top];
  for (const n of block.names.slice(0, -1)) fns.push((x, z) => block.yBot(n, x, z));
  const NB = fns.length, data = new Float32Array(NX * NZ * NB * 4);
  const z0 = block.Z0, z1 = block.Z1;
  for (let b = 0; b < NB; b++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = block.X0 + (block.X1 - block.X0) * (i / (NX - 1)), z = z0 + (z1 - z0) * (j / (NZ - 1));
    data[((b * NZ + j) * NX + i) * 4] = fns[b](x, z);
  }
  const tex = new THREE.DataTexture(data, NX, NZ * NB, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return { tex, NB };
}

/**
 * shadeUniforms(block, opts) → uniform dùng chung cho mọi vật liệu được bọc.
 * opts: { focus:[x,y,z]|null, focusR (0.45), redden (0.55), lighten (0.35), rim (0.22), rimW (0.0035), shadow (0.35), shadowW (0.035),
 *         edge (0.32), depth (0.42), back (0.38), mottle (0.12), mottleScale (9) }
 */
export function shadeUniforms(block, o = {}) {
  const { tex, NB } = boundaryTexture(block);
  return {
    NB,
    tAnatB: { value: tex },
    uAnatBox: { value: new THREE.Vector4(block.X0, block.X1, block.Z0, block.Z1) },
    uAnatY: { value: new THREE.Vector4(block.H, o.rimW ?? 0.0035, o.shadowW ?? 0.035, o.mottleScale ?? 9) },
    uAnatK: { value: new THREE.Vector4(o.rim ?? 0.22, o.shadow ?? 0.35, o.edge ?? 0.32, o.depth ?? 0.42) },
    uAnatFocus: { value: new THREE.Vector3(...(o.focus || [0, -99, 0])) },
    uAnatF: { value: new THREE.Vector4(o.focusR ?? 0.45, o.focus ? (o.redden ?? 0.55) : 0, o.focus ? (o.lighten ?? 0.35) : 0, o.mottle ?? 0.12) },
    uAnatB: { value: o.back ?? 0.38 },
  };
}

const FRAG_HEAD = (NB) => /* glsl */`
uniform sampler2D tAnatB; uniform vec4 uAnatBox; uniform vec4 uAnatY; uniform vec4 uAnatK; uniform vec3 uAnatFocus; uniform vec4 uAnatF; uniform float uAnatB;
varying vec3 vAnatW;
#define ANAT_NB ${NB}
float anatBy(int i, float xx, float zz) {
  float u = (0.5 + clamp(xx, 0.0, 1.0) * ${NX - 1}.0) / ${NX}.0;
  float v = (float(i) * ${NZ}.0 + 0.5 + clamp(zz, 0.0, 1.0) * ${NZ - 1}.0) / (${NZ}.0 * float(ANAT_NB));
  return texture2D(tAnatB, vec2(u, v)).r;
}
float anatHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float anatNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(anatHash(i), anatHash(i + vec3(1, 0, 0)), f.x), mix(anatHash(i + vec3(0, 1, 0)), anatHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(anatHash(i + vec3(0, 0, 1)), anatHash(i + vec3(1, 0, 1)), f.x), mix(anatHash(i + vec3(0, 1, 1)), anatHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

const FRAG_BODY = /* glsl */`
{
  vec3 nW = normalize(cross(dFdx(vAnatW), dFdy(vAnatW)));
  float xx = (vAnatW.x - uAnatBox.x) / (uAnatBox.y - uAnatBox.x), zz = (vAnatW.z - uAnatBox.z) / (uAnatBox.w - uAnatBox.z);
  float face = smoothstep(0.5, 0.85, abs(nW.z)), topS = smoothstep(0.5, 0.85, abs(nW.y));
  float yTop = anatBy(0, xx, zz);
  float dep = clamp((yTop - vAnatW.y) / uAnatY.x, 0.0, 1.0);
  float k = 1.0 - uAnatK.w * dep * (0.6 + 0.4 * dep) * face;                      // tối dần xuống dưới
  k *= mix(1.0 - uAnatK.z, 1.0, smoothstep(0.0, 0.24, min(xx, 1.0 - xx)));       // tối về hai mép
  k *= 1.0 - uAnatB * (1.0 - smoothstep(0.0, 1.0, zz)) * topS;                     // mặt trên: tối dần về phía sau
  float rim = 0.0, sh = 0.0;
  for (int i = 0; i < ANAT_NB; i++) {
    float d = vAnatW.y - anatBy(i, xx, zz);
    rim += exp(-(d * d) / (uAnatY.y * uAnatY.y));
    if (i > 0 && d < 0.0) sh = max(sh, exp(d / uAnatY.z));                         // bóng tiếp xúc ngay DƯỚI ranh
  }
  k *= 1.0 - uAnatK.y * sh * face;
  k *= 1.0 + uAnatF.w * (anatNoise(vAnatW * uAnatY.w) + 0.5 * anatNoise(vAnatW * uAnatY.w * 2.7) - 0.75) * face;   // loang màu
  vec3 col = gl_FragColor.rgb * k;
  float fd = length(vAnatW.xy - uAnatFocus.xy) / uAnatF.x;
  col = mix(col, col * vec3(0.74, 0.5, 0.5), uAnatF.y * exp(-fd * fd) * face);                              // quanh tâm viêm: đỏ thẫm
  col = mix(col, col * vec3(1.06, 1.0, 1.0) + vec3(0.03, 0.016, 0.018), uAnatF.z * smoothstep(0.9, 2.2, fd) * face);   // xa: hồng nhạt
  col += vec3(1.0, 0.86, 0.8) * uAnatK.x * clamp(rim, 0.0, 1.0) * face;                                     // viền sáng ướt ở ranh
  gl_FragColor.rgb = col;
}
`;

/** Bọc một vật liệu (giữ onBeforeCompile cũ). U = shadeUniforms(...). */
export function shadeMaterial(m, U) {
  if (!m || m.userData.anatShade) return m;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    for (const k of ['tAnatB', 'uAnatBox', 'uAnatY', 'uAnatK', 'uAnatFocus', 'uAnatF', 'uAnatB']) sh.uniforms[k] = U[k];
    sh.vertexShader = 'varying vec3 vAnatW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAnatW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = FRAG_HEAD(U.NB) + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + FRAG_BODY);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|anat' + U.NB;
  m.userData.anatShade = true;
  m.needsUpdate = true;
  return m;
}

/** Vật cắm vào da (dằm, gai): phần nằm DƯỚI mặt da tối và ướt hơn (dùng chung texture ranh). */
export function wetBelow(m, U, { dark = 0.5, depth = 0.04 } = {}) {
  if (!m || m.userData.anatWet) return m;
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    for (const k of ['tAnatB', 'uAnatBox', 'uAnatY', 'uAnatK', 'uAnatFocus', 'uAnatF', 'uAnatB']) sh.uniforms[k] = U[k];
    sh.vertexShader = 'varying vec3 vAnatW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAnatW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = FRAG_HEAD(U.NB) + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
{ float xx = (vAnatW.x - uAnatBox.x) / (uAnatBox.y - uAnatBox.x), zz = (vAnatW.z - uAnatBox.z) / (uAnatBox.w - uAnatBox.z);
  float b = smoothstep(0.0, ${depth.toFixed(4)}, anatBy(0, xx, zz) - vAnatW.y);
  gl_FragColor.rgb *= mix(1.0, ${dark.toFixed(3)}, b) * mix(vec3(1.0), vec3(1.0, 0.82, 0.78), b); }`);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|anatwet' + U.NB;
  m.userData.anatWet = true; m.needsUpdate = true;
  return m;
}
