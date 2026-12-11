// impact.js — M11: gói va chạm một lệnh = chớp sáng (đèn kicker ấm 2–4 khung + quầng sáng tròn 1–2 khung, có bloom)
// + vòng sóng lực + tia lửa + bụi (+ mảnh vụn tùy chọn) + rung camera có seed tắt dần (hàm offset, xem README mục rung).
// Mọi phần là hàm thuần của t. Khóa nào = false thì bỏ phần đó; object = ghi đè tham số của phần đó.
import * as THREE from 'three';
import { seedOf, colorOf, makePoint, tagFx, additive, bloomTwin, v3, createParticles } from './particles.js';
import { createForceRing } from './forcefield.js';
import { createSparks } from './sparks.js';
import { createNoise, smoothstep } from '../core/util.js';

const FLASH_FS = /* glsl */`
  uniform vec3 uColor; uniform float uI, uGain; varying vec2 vUv;
  void main(){ vec2 q = vUv * 2. - 1.; float r = length(q);
    float a = (exp(-r * r * 9.) + 0.35 * exp(-r * r * 2.6)) * (1. - smoothstep(0.7, 1., r));
    gl_FragColor = vec4(uColor * a * uI * uGain, a * 0.8 * clamp(uI, 0., 1.)); }`;

const NOISE = new Map();   // nhiễu theo seed (bảng hoán vị dựng một lần; không phải trạng thái theo khung)
/**
 * shakeOffset(t, opts) — rung camera thuần theo t. opts: t0, amp (độ, 0,6), pos (đv, 0), decay (giây, 0,22), freq (Hz, 17), seed.
 * → { yaw, pitch, roll (độ), x, y, z (đv, hệ camera), k (0..1 cường độ) }. Ngoài cửa sổ → 0.
 */
export function shakeOffset(t, o = {}) {
  const tau = t - (o.t0 ?? 0), z = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, k: 0 };
  const dec = o.decay ?? 0.22;
  if (tau <= 0 || tau > dec * 7) return z;
  const sd = seedOf(o.seed ?? 1, 51);
  if (!NOISE.has(sd)) NOISE.set(sd, createNoise(sd));
  const nz = NOISE.get(sd), f = o.freq ?? 17;
  const k = Math.exp(-tau / dec) * smoothstep(0, o.attack ?? 0.05, tau), A = (o.amp ?? 0.6) * k, P = (o.pos ?? 0) * k;
  const n = (c) => nz.noise1(tau * f + c * 31.7);
  return { yaw: A * n(1), pitch: A * n(2), roll: 0.5 * A * n(3), x: P * n(4), y: P * n(5), z: 0.4 * P * n(6), k };
}
// Cộng offset vào camera SAU M5 (camera đã đặt cho khung này). Chỉ dùng khi chấp nhận qa_motion báo giật trong cửa sổ rung.
export function applyShake(camera, s) {
  if (!s || !s.k) return;
  camera.translateX(s.x); camera.translateY(s.y); camera.translateZ(s.z);
  const D = Math.PI / 180;
  camera.rotateY(s.yaw * D); camera.rotateX(s.pitch * D); camera.rotateZ(s.roll * D);
  camera.updateMatrixWorld();
}

/**
 * createImpact(ctx, opts) → { object3D, update(t), dispose, shake(t), parts }
 * opts: at, normal ([0,1,0] pháp tuyến mặt bị va), t0, seed, scale (cỡ chung, đv; 0,1 = vòng R ≈ 0,25),
 *       ring {…createForceRing} | false, sparks {…createSparks} | false, dust {…preset dust} | false, debris {…} | false (mặc định tắt),
 *       flash { intensity (độ rọi đỉnh ≈ 5 ở khoảng reach), reach (3·scale), color, frames (2), tail (0,06 s), glow (true), size } | false,
 *       shake { amp, pos, decay, freq, apply (false: chỉ xuất hàm) } | false, floorY (cho tia lửa / mảnh vụn)
 */
export function createImpact(ctx, opts = {}) {
  const o = opts, point = makePoint(ctx, o.anchors), t0 = o.t0 ?? 1, sc = o.scale ?? 0.1, seed = o.seed ?? 1;
  const at = point(o.at ?? [0, 0, 0], t0), N = v3(o.normal, [0, 1, 0]).normalize();
  const group = new THREE.Group(); group.name = o.name || 'fx_impact';
  const parts = {};
  const sub = (k, def) => (o[k] === false ? null : { ...def, ...(typeof o[k] === 'object' ? o[k] : {}) });
  const ringO = sub('ring', { at: at.toArray(), normal: N.toArray(), t0, radius: 2.5 * sc, seed });
  if (ringO) parts.ring = createForceRing(ctx, ringO);
  const sparkO = sub('sparks', { at: at.toArray(), dir: N.toArray(), t0, seed: seed + 1, floorY: o.floorY ?? null });
  if (sparkO) parts.sparks = createSparks(ctx, sparkO);
  const dustO = sub('dust', { preset: 'dust', at: at.toArray(), dir: N.toArray(), t0: t0 + 0.01, seed: seed + 2, floorY: o.floorY, size: [0.12 * sc, 0.3 * sc], speed: [2.5 * sc, 9 * sc] });
  if (dustO) parts.dust = createParticles(ctx, dustO);
  const debO = o.debris ? sub('debris', { preset: 'debris', at: at.toArray(), dir: N.toArray(), t0, seed: seed + 3, floorY: o.floorY, size: [0.03 * sc, 0.09 * sc], speed: [6 * sc, 20 * sc] }) : null;
  if (debO) parts.debris = createParticles(ctx, debO);
  for (const p of Object.values(parts)) group.add(p.object3D);

  // chớp sáng: đèn điểm luôn có mặt (số đèn không đổi → không biên dịch lại shader), cường độ là hàm của t
  let light = null, glow = null;
  const fl = o.flash === false ? null : { intensity: 5, reach: 3 * sc, color: '#FFD9A8', frames: 2, tail: 0.06, glow: true, size: 1.6 * sc, ...(o.flash || {}) };
  if (fl) {
    light = new THREE.PointLight(colorOf(fl.color), 0, fl.reach * 6, 2); light.name = group.name + '_den';
    light.position.copy(at).addScaledVector(N, 0.6 * sc); group.add(light);
    if (fl.glow) {
      const gm = additive(new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: FLASH_FS, side: THREE.DoubleSide, uniforms: { uColor: { value: colorOf(fl.glowColor ?? '#FFE7C2') }, uI: { value: 0 }, uGain: { value: 1 } } }));
      glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm); glow.name = group.name + '_quang';
      glow.position.copy(at).addScaledVector(N, 0.15 * sc); group.add(glow);
      bloomTwin(ctx, glow, fl.bloom ?? 1.5);
    }
  }
  const shk = o.shake === false ? null : { t0, amp: 0.5, decay: 0.2, freq: 17, seed: seed + 4, ...(o.shake || {}) };
  tagFx(group);
  const flashK = (t) => {
    const tau = t - t0, F = (fl?.frames ?? 2) / 60;
    if (tau < 0) return 0;
    return tau < F ? 1 : Math.exp(-(tau - F) / (fl?.tail ?? 0.06));
  };
  const camPos = new THREE.Vector3();
  const update = (t) => {
    for (const p of Object.values(parts)) p.update(t);
    if (light) { const k = flashK(t); light.intensity = k > 0.002 ? fl.intensity * fl.reach * fl.reach * k : 0; }
    if (glow) {
      const tau = t - t0, F = (fl.frames ?? 2) / 60, k = tau < 0 ? 0 : tau < F ? 1 : Math.exp(-(tau - F) / 0.022);
      glow.visible = k > 0.01;
      if (glow.visible) {
        glow.material.uniforms.uI.value = (fl.glowIntensity ?? 3) * k;
        ctx.camera.getWorldPosition(camPos); glow.lookAt(camPos);
        const s = fl.size * (0.7 + 0.6 * smoothstep(0, F * 2, tau)); glow.scale.set(s, s, s);
      }
    }
    if (shk && shk.apply) applyShake(ctx.camera, shakeOffset(t, shk));
  };
  return {
    type: 'impact', object3D: group, update, parts, shake: (t) => (shk ? shakeOffset(t, shk) : shakeOffset(-1)), flashAt: flashK,
    dispose() { for (const p of Object.values(parts)) p.dispose(); glow?.geometry.dispose(); glow?.material.dispose(); },
  };
}

export default createImpact;
