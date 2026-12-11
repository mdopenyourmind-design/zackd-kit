// env.js — M2: môi trường phản chiếu (IBL) từ HDRI studio qua PMREM.
//  - Env dựng trong HỆ "CAMERA-NGANG": hướng 0° = phía camera, +az = bên phải camera, y lên.
//    Softbox chính của HDRI được xoay trùng hướng key (key.dirCam) → phản chiếu và bóng cùng một phía.
//    Thêm các tấm sáng mềm (strips) đặt theo camera → kim loại / mô ướt luôn có vệt softbox nhìn thấy được.
//    lights.js xoay scene.environmentRotation theo tư thế camera (khóa giữa cảnh, hoặc theo từng khung khi không khóa).
//  - cường độ = tokens.LIGHT.envIntensity × hệ số preset (hoặc config.look.env.intensity)
//  - kẹp đỉnh: HDRI nhân gain rồi kẹp max TRƯỚC khi lọc PMREM (tránh đốm lấp lánh)
//  - thiếu file / lỗi nạp → RoomEnvironment (three addons), cảnh báo, ctx.look.envFallback = true
// Kết quả dùng chung giữa các cảnh (cache theo cấu hình); không có trạng thái theo khung.
import * as THREE from 'three';

// Hướng softbox sáng nhất của từng HDRI (độ, quy ước atan2(z, x) của equirect three; đo bằng quét độ sáng).
export const HDRI_KEY_AZ = { 'studio_small_08_2k.hdr': 52 };

const cache = new Map();
let pmrem = null;
const getPMREM = (renderer) => (pmrem = pmrem || new THREE.PMREMGenerator(renderer));
const D = Math.PI / 180;

async function roomEnvironment(renderer) {
  if (cache.has('room')) return cache.get('room');
  const pr = (async () => {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    return getPMREM(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  })();
  cache.set('room', pr);
  return pr;
}

// hướng trong hệ camera-ngang từ (az, el) độ
const envDir = (az, el) => new THREE.Vector3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), Math.cos(az * D) * Math.cos(el * D));

async function buildEnvironment(ctx, E, keyDirCam) {
  const file = String(E.file), base = file.split('/').pop();
  const hdriAz = E.hdriKeyAz ?? HDRI_KEY_AZ[base] ?? null;
  // key trong hệ camera-ngang: x = phải, z = về phía camera (bỏ qua độ chúc của máy)
  const k = new THREE.Vector3().fromArray(keyDirCam).normalize();
  const keyAz = Math.atan2(k.z, k.x) / D;                         // quy ước atan2(z, x)
  const rot = E.alignKey !== false && hdriAz != null ? (keyAz - hdriAz) : (E.hdriRotation || 0);
  const key = JSON.stringify(['env', ctx.assets.url(file), E.gain, E.max, rot, E.strips || [], E.size || 512]);
  if (cache.has(key)) return cache.get(key);
  const pr = (async () => {
    const hdr = await ctx.assets.hdri(file, { gain: E.gain, max: E.max });
    const s = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { tHdr: { value: hdr }, uRot: { value: rot * D } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tHdr; uniform float uRot; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); float c = cos(uRot), s = sin(uRot);
          d = vec3(c * d.x + s * d.z, d.y, -s * d.x + c * d.z);
          vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1., 1.)) * 0.31830989 + 0.5);
          gl_FragColor = vec4(texture2D(tHdr, uv).rgb, 1.); }`,
    }));
    dome.renderOrder = -1; s.add(dome);
    const rad = 20;
    for (const b of E.strips || []) {
      const w = 2 * rad * Math.tan((b.w * D) / 2), h = 2 * rad * Math.tan((b.h * D) / 2);
      const col = new THREE.Color(b.color || '#ffffff').multiplyScalar(b.intensity ?? 2);
      // mép mềm: độ sáng giảm dần ra biên tấm (không có viền cứng trong phản chiếu)
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
        side: THREE.DoubleSide, depthWrite: false, depthTest: false, uniforms: { uC: { value: new THREE.Vector3(col.r, col.g, col.b) }, uSoft: { value: b.soft ?? 0.25 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 uC; uniform float uSoft; varying vec2 vUv;
          void main(){ vec2 q = abs(vUv - 0.5) * 2.; float a = (1. - smoothstep(1. - uSoft, 1., q.x)) * (1. - smoothstep(1. - uSoft, 1., q.y)); gl_FragColor = vec4(uC * a, 1.); }`,
        blending: THREE.AdditiveBlending, transparent: true,
      }));
      m.position.copy(envDir(b.az, b.el).multiplyScalar(rad)); m.lookAt(0, 0, 0);
      s.add(m);
    }
    const tex = getPMREM(ctx.renderer).fromScene(s, 0, 0.1, 100, { size: E.size || 512 }).texture;
    s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return tex;
  })();
  cache.set(key, pr);
  pr.catch(() => cache.delete(key));
  return pr;
}

// Gán scene.environment theo look.env. Gọi trong env.setup (trước scene.setup). Cảnh vẫn ghi đè được trong setup của mình.
export async function setupEnvironment(ctx, look) {
  const E = look.env;
  if (!E) return null;
  let tex = null;
  try {
    tex = await buildEnvironment(ctx, E, look.key.dirCam);
  } catch (e) {
    console.warn(`[look] không nạp được HDRI ${E.file} → dùng RoomEnvironment. (${e?.message || e})`);
    tex = await roomEnvironment(ctx.renderer);
    look.envFallback = true;
  }
  ctx.scene.environment = tex;
  ctx.scene.environmentIntensity = E.intensity;
  look.envTexture = tex;
  if (typeof E.rotation === 'number') ctx.scene.environmentRotation.set(0, E.rotation * D, 0);   // khóa theo thế giới
  return tex;
}

// Xoay env theo một tư thế camera (hệ camera-ngang → thế giới). Thuần: chỉ phụ thuộc vị trí camera và tâm chủ thể.
export function orientEnvironment(ctx, look, camPos, center) {
  const E = look.env;
  if (!E || typeof E.rotation === 'number' || ctx.scene.environment !== look.envTexture) return;
  const cx = camPos.x - center.x, cz = camPos.z - center.z;
  const th = Math.hypot(cx, cz) > 1e-6 ? Math.atan2(cx, cz) : 0;
  ctx.scene.environmentRotation.set(0, th + (E.rotationOffset || 0) * D, 0);
  for (const m of look.envMaterials || []) m.envMapRotation.copy(ctx.scene.environmentRotation);
}

// Vật liệu cần phản chiếu mạnh hơn mức env chung (kim loại, mô ướt): three bỏ qua material.envMapIntensity khi dùng
// scene.environment, nên gán envMap riêng = cùng texture env, cường độ = environmentIntensity × factor, xoay đồng bộ.
export function useEnv(ctx, look, material, factor = 1) {
  if (!look.envTexture || !material) return material;
  material.envMap = look.envTexture;
  material.envMapIntensity = (look.env.intensity ?? ctx.scene.environmentIntensity) * factor;
  material.envMapRotation.copy(ctx.scene.environmentRotation);
  (look.envMaterials = look.envMaterials || []).push(material);
  material.needsUpdate = true;
  return material;
}
