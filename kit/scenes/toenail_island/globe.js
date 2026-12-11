// toenail_island / globe — Trái Đất trừu tượng (lục địa thủ tục, không bản đồ thật) trên phông studio; từ khắp đất liền
// các mẩu móng trắng bay lên theo cung tròn và dồn về một điểm (Biển Bắc), số mẩu tăng theo t. Preset pull_scale (M5).
import * as THREE from 'three';
import { createNoise, makeCanvas, clamp } from '../../core/util.js';
import { H, ss, setInst, chipGeometry, chipMaterial, D2R } from './common.js';

export const id = 'toenail_globe';
export const duration = 4.35;

const R = 1;
const N = 2200;
// điểm đến (Biển Bắc, ở hệ trục quả cầu): vĩ độ 56°, kinh độ 3°
const LAT0 = 56 * D2R, LON0 = 3 * D2R;
const dirOf = (lat, lon) => new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));

export const config = {
  look: { preset: 'studio_soft', backdrop: { floor: false }, subject: { center: [0, 0, 0], radius: 1.4 }, exposure: 1.0 },
  post: { ao: { intensity: 0.4 }, grain: 0.008, bloom: { strength: 0.25 } },
  camera: { subject: { center: [0, 0, 0], size: [2.2, 2.2, 2.2] }, target: [0, 0.05, 0],
    shots: [{ preset: 'pull_scale', from: { fill: 0.86, azim: 8, elev: 14, frameY: 990 }, to: { fillW: 0.8, frameY: 990 } }] },   // quả cầu thấp hơn: thẻ đếm (y 390) không che chỏm băng
  physics: { metersPerUnit: 1, objects: [{ name: 'erde', role: 'solid', support: 'none' }] },
};

const TGT = dirOf(LAT0, LON0);
function landMask(nz, d) { const a = d.angleTo(TGT); return nz.fbm3(d.x * 1.6 + 3, d.y * 1.6, d.z * 1.6 - 2) + 0.12 * Math.cos(d.y * 3.2) + 0.32 * Math.exp(-Math.pow((a - 0.2) / 0.12, 2)) - 0.45 * Math.exp(-Math.pow(a / 0.1, 2)); }

export async function setup(ctx) {
  const s = ctx.state, nz = createNoise(1234);
  // texture xích đạo-tọa độ (equirect) từ cùng hàm nhiễu → lục địa trên quả cầu và điểm xuất phát khớp nhau
  const TW = 1024, TH = 512, { canvas, g } = makeCanvas(TW, TH);
  const img = g.createImageData(TW, TH);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const lat = (0.5 - (y + 0.5) / TH) * Math.PI, lon = ((x + 0.5) / TW - 0.5) * 2 * Math.PI;
    const d = dirOf(lat, lon), m = landMask(nz, d), k = (y * TW + x) * 4;
    const polar = Math.abs(lat) > 1.36 + 0.04 * nz.noise2(lon * 3, 1);
    let c;
    if (polar) c = [236, 244, 250];
    else if (m > 0.08) { const hgt = clamp((m - 0.08) * 3); c = [Math.round(96 + 90 * hgt), Math.round(170 - 40 * hgt), Math.round(88 - 20 * hgt)]; }
    else if (m > 0.03) c = [226, 208, 160];
    else { const dp = clamp((0.03 - m) * 4); c = [Math.round(48 - 20 * dp), Math.round(140 - 40 * dp), Math.round(206 - 30 * dp)]; }
    img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = ctx.canvasTexture(canvas, { srgb: true });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 }));
  earth.name = 'erde'; earth.castShadow = true; earth.receiveShadow = true;
  // three: SphereGeometry u=0 ở -x; xoay để lon 0 nằm ở +z như dirOf
  earth.rotation.y = -Math.PI / 2;
  const pivot = new THREE.Group(); pivot.name = 'erde_pivot'; pivot.add(earth); ctx.scene.add(pivot);
  // khí quyển mỏng
  const atm = new THREE.Mesh(new THREE.SphereGeometry(R * 1.035, 96, 48), new THREE.MeshBasicMaterial({ color: '#BFE6FF', transparent: true, opacity: 0.16, depthWrite: false }));
  atm.userData.qaIgnore = atm.userData.camIgnore = atm.userData.lookIgnore = true; pivot.add(atm);
  s.pivot = pivot;
  // điểm xuất phát trên đất liền (chọn có điều kiện, tất định)
  const starts = []; let j = 0;
  while (starts.length < N && j < N * 40) { j++;
    const u = H(77, j), v = H(78, j); const lat = Math.asin(2 * v - 1) * 0.9, lon = (u - 0.5) * 2 * Math.PI;
    const d = dirOf(lat, lon); if (landMask(nz, d) > 0.1 && Math.abs(lat) < 1.15) starts.push(d); }
  s.starts = starts;
  s.target = dirOf(LAT0, LON0);
  const im = new THREE.InstancedMesh(chipGeometry(0.05, 0.6), chipMaterial(ctx, { emissiveIntensity: 0.9, emissive: '#5A4C3A' }), starts.length);
  im.name = 'schnipsel'; im.frustumCulled = false; im.castShadow = false;
  im.userData.qaIgnore = im.userData.camIgnore = im.userData.lookIgnore = true;
  pivot.add(im); s.im = im;
  // đống tụ ở điểm đến
  const heap = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), chipMaterial(ctx, { emissiveIntensity: 0.4 }));
  heap.name = 'haufen'; heap.userData.qaIgnore = heap.userData.camIgnore = heap.userData.lookIgnore = true;
  heap.position.copy(s.target).multiplyScalar(R * 1.0); heap.lookAt(s.target.clone().multiplyScalar(2));
  pivot.add(heap); s.heap = heap;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function update(t, ctx) {
  const s = ctx.state, n = s.starts.length;
  // quay để Biển Bắc tiến dần ra trước máy
  s.pivot.rotation.set(LAT0 * (0.62 + 0.3 * ss(0, 4.35, t)), -LON0 - 0.55 * (1 - ss(0, 4.35, t)), 0);
  const visibleFrac = clamp(0.03 + 0.97 * ss(0.1, 3.3, t));
  for (let i = 0; i < n; i++) {
    const te = 0.05 + 3.0 * (i / n) + 0.25 * H(5, i), fl = 1.0 + 0.5 * H(6, i);
    const u = clamp((t - te) / fl);
    const p0 = s.starts[i];
    let sc = 0;
    if (i / n < visibleFrac && t >= te) {
      const e = u * u * (3 - 2 * u);
      const ang = p0.angleTo(s.target);
      _a.copy(p0);
      if (ang > 1e-4) { const axis = _b.crossVectors(p0, s.target).normalize(); _a.applyAxisAngle(axis, ang * e); }
      const lift = 1 + (0.08 + 0.45 * ang / Math.PI) * Math.sin(Math.PI * e) + 0.012;
      const settle = u >= 1 ? 0.02 * H(9, i) : 0;
      _a.multiplyScalar(R * (lift + settle));
      sc = u >= 1 ? 0.55 : 1;
      setInst(s.im, i, _a.x, _a.y, _a.z, 7 * t + i, 5 * t + 2 * i, 3 * t + i * 0.3, sc);
    } else setInst(s.im, i, 0, 0, 0, 0, 0, 0, 0);
  }
  s.im.instanceMatrix.needsUpdate = true;
  const hk = 0.025 + 0.11 * ss(1.2, 4.2, t);
  s.heap.scale.set(hk, hk, hk * 0.55);
}

export function anchors(t, ctx) { return { erde: [0, 0, 0] }; }
