// toenail_island / island — "Eine Rieseninsel?": trên mặt Biển Bắc hiện một hòn đảo trắng mờ tưởng tượng (bóng ma, bán trong),
// đúng lúc "Falsch gedacht" đảo ửng đỏ rồi chìm và tan. Mặt nước: water() preset sea_shallow của kit. Preset camera drift.
import * as THREE from 'three';
import { water } from '../../materials/liquid.js';
import { clamp } from '../../core/util.js';
import { moundGeometry, ss, envKind, seaStub } from './common.js';

export const id = 'toenail_island_q';
export const duration = 2.05;
const FALSCH = 1.22;   // giây cảnh: "Falsch"

export const config = {
  look: { preset: 'studio_soft', exposure: 0.74, backdrop: { floor: false }, subject: { center: [0, 2, 0], radius: 14 }, key: { dirCam: [-0.25, 0.4, -0.88], intensity: 3.0 }, rim: { intensity: 1.0 } },
  post: { ao: { intensity: 0.4 }, grain: 0.008 },
  camera: { subject: { center: [0, 2.5, 0], size: [24, 6, 20] }, target: [0, 2.2, 0], shots: [{ preset: 'drift', from: { dist: 78, elev: 10, azim: -12 }, to: { dist: 70 } }] },
  physics: (ctx) => ctx.state.physics || { metersPerUnit: 1, objects: [] },
};

export async function setup(ctx) {
  const s = ctx.state;
  const W = envKind(ctx) === 'sea' ? seaStub() : water(ctx, { preset: 'sea_shallow', size: [600, 400], center: [0, -150], focus: [0, 0], bottomSize: [300, 200], bottomCenter: [0, -60], level: 0, depth: 6, seed: 21, name: 'nordsee_q', glitter: 0.4, mist: 0.6 });
  ctx.scene.add(W.group); s.water = W;
  const g = moundGeometry({ radius: 11, height: 7, seed: 5, peak: 0.25 });
  const m = new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.35, transparent: true, opacity: 0.45, depthWrite: false, emissive: new THREE.Color('#9FE6FF'), emissiveIntensity: 0.35, side: THREE.DoubleSide });
  // trên biển kit/env: vật trong suốt không được vá "chạm nước" → tự cắt phần dưới mực nước (không lộ vạt đáy mờ trên mặt biển)
  if (envKind(ctx) === 'sea') {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'varying float vWy;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWy = (modelMatrix * vec4(transformed, 1.0)).y;');
      sh.fragmentShader = 'varying float vWy;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vWy < 0.06) discard;');
    };
    m.customProgramCacheKey = () => 'traum_insel_cut';
  }
  const isle = new THREE.Mesh(g, m); isle.name = 'traum_insel'; isle.renderOrder = 5;
  ctx.scene.add(isle); s.isle = isle; s.mat = m;
  // umriss (wireframe dünn) für den Eindruck "Gedankenbild"
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(moundGeometry({ radius: 11, height: 7, seed: 5, peak: 0.25, seg: 28 })), new THREE.LineBasicMaterial({ color: '#E8F8FF', transparent: true, opacity: 0.35 }));
  wire.userData.qaIgnore = wire.userData.camIgnore = wire.userData.lookIgnore = true;
  isle.add(wire); s.wire = wire;
  s.physics = { metersPerUnit: 1, objects: [...W.physics(), { name: 'traum_insel', role: 'ghost' }] };
}

const RED = new THREE.Color('#FF4D4D'), CY = new THREE.Color('#9FE6FF');
export function update(t, ctx) {
  const s = ctx.state;
  s.water.update(t + 7.3);
  const rise = ss(0, 0.45, t), sink = ss(FALSCH, FALSCH + 0.75, t), red = clamp(ss(FALSCH - 0.05, FALSCH + 0.1, t) * (1 - ss(FALSCH + 0.35, FALSCH + 0.8, t)));
  s.isle.position.y = -7 + 7 * rise - 6 * sink;
  s.isle.scale.set(1, 0.6 + 0.4 * rise, 1);
  s.mat.opacity = 0.42 * rise * (1 - sink);
  s.mat.emissive.copy(CY).lerp(RED, red); s.mat.emissiveIntensity = 0.35 + 1.2 * red;
  s.mat.color.set('#FFFFFF').lerp(RED, red * 0.7);
  s.wire.material.opacity = 0.35 * rise * (1 - sink);
  s.isle.visible = s.mat.opacity > 0.003;
}

export function anchors(t, ctx) { return { insel: [0, 2.5, 0] }; }
export function dispose(ctx) { ctx.state.water?.dispose?.(); ctx.state.__lqPasses?.dispose(); }
