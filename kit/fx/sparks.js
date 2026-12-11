// sparks.js — M11: tia lửa va chạm kim loại, GIẢI TÍCH theo t (vị trí = hàm đóng của t và seed).
// Mỗi tia: phát lúc te = t0 + emit·h, vận tốc trong quạt/nón quanh `dir`, bay parabol đúng g (theo metersPerUnit của cảnh),
// nảy MỘT lần trên mặt sàn (floorY, hệ số hồi e, ma sát ngang) — thời điểm chạm và trạng thái sau chạm tính sẵn trên CPU.
// Vệt: đoạn đầu–đuôi = vị trí tại τ và τ − streak (vệt kéo dài đúng theo vận tốc, như màn trập), vẽ thành viên nang
// (capsule) hướng về máy trong vertex shader — đầu tròn mềm, không lộ cạnh vuông. Nguội dần: trắng → vàng → cam → đỏ sẫm.
// Phát sáng HDR + bản sao bloom (fx/particles.js bloomTwin). Không đạo hàm màn hình, không trạng thái giữa các khung.
import * as THREE from 'three';
import { seedOf, H, colorOf, gravityOf, makePoint, tagFx, additive, bloomTwin, coneDir, range2, pick, v3 } from './particles.js';

const VS = /* glsl */`
  attribute vec3 aP0; attribute vec3 aV; attribute vec4 aT;      // te, life, width, heat
  attribute vec3 aP1; attribute vec3 aV1; attribute float aTc;    // trạng thái sau chạm sàn (aTc < 0: không chạm)
  uniform float uTime, uStreak, uFloor, uFloorOn; uniform vec3 uG;
  varying vec2 vQ; varying float vLen, vHeat, vU, vW, vAlong;
  vec3 posAt(float tau){
    if (uFloorOn > 0.5 && aTc >= 0. && tau > aTc) { float s = tau - aTc; vec3 p = aP1 + aV1 * s + 0.5 * uG * s * s; p.y = max(p.y, uFloor); return p; }
    vec3 p = aP0 + aV * tau + 0.5 * uG * tau * tau; if (uFloorOn > 0.5) p.y = max(p.y, uFloor); return p;
  }
  void main(){
    float tau = uTime - aT.x, life = aT.y;
    if (tau <= 0. || tau >= life) { gl_Position = vec4(2., 2., 2., 1.); vQ = vec2(0.); vLen = 0.; vHeat = 0.; vU = 1.; vW = 1.; vAlong = 0.; return; }
    vec3 head = posAt(tau), tail = posAt(max(tau - uStreak, 0.));
    vec4 hv = modelViewMatrix * vec4(head, 1.), tv = modelViewMatrix * vec4(tail, 1.);
    vec3 d = hv.xyz - tv.xyz; float len = length(d);
    vec3 dir = len > 1e-6 ? d / len : vec3(0., 1., 0.);
    vec3 side = cross(dir, normalize(hv.xyz)); float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1., 0., 0.);
    float u = tau / life, w = aT.z * (1.0 - 0.45 * u);
    // position.x: 0 = đuôi, 1 = đầu; position.y: −1..1 ngang. Nới hai đầu thêm w để làm nắp tròn
    vec3 p = mix(tv.xyz - dir * w, hv.xyz + dir * w, position.x) + side * w * position.y;
    vQ = vec2(mix(-w, len + w, position.x), w * position.y); vLen = len; vW = w; vU = u; vHeat = aT.w; vAlong = position.x;
    gl_Position = projectionMatrix * vec4(p, 1.);
  }`;
const FS = /* glsl */`
  uniform float uIntensity, uGain, uAlpha; uniform vec3 uC0, uC1, uC2, uC3;
  varying vec2 vQ; varying float vLen, vHeat, vU, vW, vAlong;
  void main(){
    float a = clamp(vQ.x, 0., vLen);
    float d = length(vec2(vQ.x - a, vQ.y)) / max(vW, 1e-6);                // 0 ở trục, 1 ở mép viên nang
    float prof = exp(-d * d * 5.5) * (1. - smoothstep(0.82, 1., d));
    float core = exp(-d * d * 22.);
    float along = vLen > 1e-6 ? a / vLen : 1.;                                // 0 đuôi → 1 đầu
    float T = clamp((1. - vU) * vHeat, 0., 1.);                               // nhiệt độ còn lại
    vec3 c = T > 0.66 ? mix(uC1, uC0, (T - 0.66) / 0.34) : T > 0.33 ? mix(uC2, uC1, (T - 0.33) / 0.33) : mix(uC3, uC2, T / 0.33);
    float I = uIntensity * (0.12 + 0.88 * T * T) * (0.35 + 0.65 * along) * smoothstep(1., 0.82, vU);
    vec3 col = c * I * (prof + core * 0.9 * T);
    float al = clamp(prof * smoothstep(1., 0.8, vU) * (0.35 + 0.65 * along), 0., 1.) * uAlpha;
    gl_FragColor = vec4(col * uGain, al);
  }`;

/**
 * createSparks(ctx, opts) → { object3D, update(t), dispose, params }
 * opts: at (điểm va chạm: [x,y,z] | neo | tên vật), t0, count (90), seed, dir ([0,1,0] — pháp tuyến / hướng bắn chính), cone (độ, 65),
 *       flat (0..1 ép về mặt vuông góc dir — tia bắn sát mặt), speed [a,b] (đv/s; mặc định 1,8–5,5 m/s đổi theo metersPerUnit),
 *       life [a,b] (0,25–0,75 s), emit (0,045 s rải lúc phát), width [a,b] (đv; 0,0025–0,005 m), streak (0,028 s), g,
 *       floorY (mặt sàn, null = không nảy), restitution (0,35), friction (0,6), intensity (5), bloom (1,6; 0 = tắt), heat [a,b] (0,75–1),
 *       colors [trắng, vàng, cam, đỏ sẫm]
 */
export function createSparks(ctx, opts = {}) {
  const o = opts, seed = seedOf(o.seed ?? 1, 23), N = Math.max(1, o.count ?? 90);
  const g = gravityOf(ctx, o), mpu = 9.80665 / Math.max(1e-6, -g.y || 9.80665);   // đơn vị cảnh / mét
  const point = makePoint(ctx, o.anchors), t0 = o.t0 ?? 0;
  const at = point(o.at ?? [0, 0, 0], t0);
  const dir = v3(o.dir, [0, 1, 0]).normalize(), flatAxis = o.flatAxis ? v3(o.flatAxis).normalize() : dir;
  const speed = range2(o.speed, [1.8 * mpu, 5.5 * mpu]), life = range2(o.life, [0.25, 0.75]), width = range2(o.width, [0.0025 * mpu, 0.005 * mpu]);
  const heat = range2(o.heat, [0.5, 1]), e = o.restitution ?? 0.35, fr = o.friction ?? 0.6, floorY = o.floorY ?? null;

  const base = new THREE.PlaneGeometry(1, 2, 1, 1); base.translate(0.5, 0, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.instanceCount = N;
  const aP0 = new Float32Array(N * 3), aV = new Float32Array(N * 3), aT = new Float32Array(N * 4), aP1 = new Float32Array(N * 3), aV1 = new Float32Array(N * 3), aTc = new Float32Array(N);
  const vtmp = new THREE.Vector3();
  let maxLife = 0;
  for (let i = 0; i < N; i++) {
    const h = (k) => H(seed, i, k);
    // tia chậm hơn ở mép quạt, tia nhanh gần trục: cảm giác "bung" tự nhiên thay vì đều tăm tắp
    const v = coneDir(dir, o.cone ?? 65, h(1) ** 1.3, h(2), vtmp, o.flat ?? 0, flatAxis);
    const sp = pick(h(3) ** 1.6, speed) * (1 - 0.3 * (1 - v.dot(dir)));
    v.multiplyScalar(sp);
    const te = t0 + (o.emit ?? 0.07) * h(4) ** 2.2, L = pick(h(5), life);
    maxLife = Math.max(maxLife, te - t0 + L);
    const p0 = at.clone().addScaledVector(v, 0.0025 / Math.max(sp, 1e-6) * mpu);   // khởi đầu sát điểm chạm
    aP0.set([p0.x, p0.y, p0.z], i * 3); aV.set([v.x, v.y, v.z], i * 3);
    aT.set([te, L, pick(h(6), width), pick(h(7), heat)], i * 4);
    let tc = -1;
    if (floorY != null) {
      const a = 0.5 * g.y, b = v.y, c = p0.y - floorY;
      const D = b * b - 4 * a * c;
      if (Math.abs(a) > 1e-9 && D >= 0) { const r1 = (-b - Math.sqrt(D)) / (2 * a), r2 = (-b + Math.sqrt(D)) / (2 * a); tc = Math.max(r1, r2); if (tc <= 1e-4) tc = -1; }
    }
    aTc[i] = tc;
    if (tc > 0) {
      const p1 = p0.clone().addScaledVector(v, tc).addScaledVector(g, 0.5 * tc * tc); p1.y = floorY;
      const v1 = v.clone().addScaledVector(g, tc); v1.y = -e * v1.y * (0.7 + 0.6 * h(8)); v1.x *= fr; v1.z *= fr;
      aP1.set([p1.x, p1.y, p1.z], i * 3); aV1.set([v1.x, v1.y, v1.z], i * 3);
    }
  }
  geo.setAttribute('aP0', new THREE.InstancedBufferAttribute(aP0, 3)); geo.setAttribute('aV', new THREE.InstancedBufferAttribute(aV, 3));
  geo.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 4)); geo.setAttribute('aP1', new THREE.InstancedBufferAttribute(aP1, 3));
  geo.setAttribute('aV1', new THREE.InstancedBufferAttribute(aV1, 3)); geo.setAttribute('aTc', new THREE.InstancedBufferAttribute(aTc, 1));
  const cols = (o.colors || ['#FFF6E6', '#FFD45C', '#FF7A1A', '#9A1A08']).map((c) => colorOf(c));
  const mat = additive(new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uStreak: { value: o.streak ?? 0.022 }, uG: { value: g.clone() }, uFloor: { value: floorY ?? 0 }, uFloorOn: { value: floorY != null ? 1 : 0 },
      uIntensity: { value: o.intensity ?? 5 }, uGain: { value: 1 }, uAlpha: { value: o.alpha ?? 0.9 },
      uC0: { value: cols[0] }, uC1: { value: cols[1] }, uC2: { value: cols[2] }, uC3: { value: cols[3] },
    },
  }));
  const mesh = new THREE.Mesh(geo, mat); mesh.name = o.name || 'fx_sparks';
  const group = new THREE.Group(); group.name = mesh.name + '_nhom'; group.add(mesh);
  if ((o.bloom ?? 1.6) > 0) bloomTwin(ctx, mesh, o.bloom ?? 1.6);
  tagFx(group);
  const end = t0 + maxLife + 0.02;
  return {
    type: 'sparks', object3D: group, mesh, params: { t0, end, at, count: N },
    update(t) { mesh.visible = t > t0 && t < end; mat.uniforms.uTime.value = t; },
    dispose() { geo.dispose(); base.dispose(); mat.dispose(); mesh.children.forEach((c) => c.material?.dispose()); },
  };
}

export default createSparks;
