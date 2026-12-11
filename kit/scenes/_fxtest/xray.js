// _fxtest/xray — cảnh thử M11 (c): khối vỏ nhựa màu da 42 × 30 × 32 cm có lõi (cầu vàng) và một mạch cong bên trong.
// Mặt quét X-quang đi từ trên xuống (0,5 → 2,3 s): vỏ thành kính xanh fresnel, lõi sáng lên; hồng cầu trôi theo đường tâm
// của mạch; lúc 2,5 s một vòng sóng chạy trên MẶT CẦU của lõi (forceRing chế độ sphere). Đơn vị mét. Hiệu ứng = dữ liệu.
import { fxFromData } from '../../fx/index.js';
import { hardLib, bevelBox } from '../../materials/hard.js';

export const id = '_fxtest_xray';
export const duration = 4;

const SW = 0.42, SH = 0.3, SD = 0.32, CORE = [0.04, 0.15, 0.0], CR = 0.062;
export const VESSEL = [[-0.185, 0.07, -0.09], [-0.11, 0.225, 0.07], [-0.02, 0.09, 0.105], [0.09, 0.235, 0.03], [0.185, 0.11, -0.095]];

export const config = {
  look: { preset: 'studio_soft', subject: { center: [0, 0.15, 0], radius: 0.36 } },
  post: { dof: false, bloom: { strength: 0.42 } },
  camera: {
    seed: 31,
    shots: [{ t0: 0, t1: 4, preset: 'orbit_small', target: [0, 0.15, 0], subject: { center: [0, 0.15, 0], size: [SW, SH, SD] },
      from: { azim: -24, elev: 19, fillW: 0.8 }, to: { azim: 12 } }],
  },
  physics: {
    metersPerUnit: 1,
    objects: [
      { name: 'shell', role: 'solid', support: 'ground' },
      { name: 'core', role: 'solid', support: 'none' },
      { name: 'vessel', role: 'solid', support: 'none' },
    ],
    relations: [
      { a: 'core', b: 'shell', type: 'contained_within' },
      { a: 'vessel', b: 'shell', type: 'contained_within' },
      { a: 'vessel', b: 'core', type: 'allow_overlap' },
    ],
  },
  text: {
    labels: [
      { text: 'Kern', anchor: 'kern', t0: 2.35, t1: 3.9, side: 'right' },
      { text: 'Blutzellen', anchor: 'mitte', t0: 2.6, t1: 3.9, side: 'left' },
    ],
  },
};

export function fxPoints() { return { core: CORE, core_top: [CORE[0], CORE[1] + CR, CORE[2]] }; }

export async function setup(ctx) {
  const { THREE, scene, tokens } = ctx, s = ctx.state, H = hardLib(ctx);
  const skin = await H.plastic({ color: '#EDB79C', gloss: 0.4, scratches: 0.1 });
  s.shell = new THREE.Mesh(bevelBox(SW, SH, SD, 0.04, { seg: 6 }), skin);
  s.shell.name = 'shell'; s.shell.position.set(0, SH / 2, 0); s.shell.rotation.y = 0.0;
  s.core = new THREE.Mesh(new THREE.SphereGeometry(CR, 96, 64), new THREE.MeshPhysicalMaterial({ color: tokens.COLOR.pus, roughness: 0.3, clearcoat: 0.8, emissive: '#000000', emissiveIntensity: 1 }));
  s.core.name = 'core'; s.core.position.fromArray(CORE);
  const curve = new THREE.CatmullRomCurve3(VESSEL.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  s.vessel = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.013, 24, false),
    new THREE.MeshPhysicalMaterial({ color: tokens.COLOR.artery, roughness: 0.18, clearcoat: 1, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  s.vessel.name = 'vessel';
  s.shell.castShadow = s.shell.receiveShadow = true; s.core.castShadow = true; s.vessel.castShadow = false;
  scene.add(s.shell, s.core, s.vessel);
  s.mats = [skin, s.core.material, s.vessel.material];
  s.mitte = curve.getPointAt(0.12).toArray();
  s.fx = fxFromData(ctx, ctx.params.fx || [], { anchors: fxPoints });
}

export function update(t, ctx) { ctx.state.fx.update(t); }

export function anchors(t, ctx) { return { shell: [0, SH / 2, 0], kern: CORE, mitte: ctx.state.mitte || VESSEL[2] }; }

export function dispose(ctx) { ctx.state.fx?.dispose(); for (const k of ['shell', 'core', 'vessel']) ctx.state[k]?.geometry.dispose(); for (const m of ctx.state.mats || []) m.dispose(); }
