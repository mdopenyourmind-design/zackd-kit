// toenail_island / pool — so sánh: "1.640 Tonnen – kaum ein Olympiabecken". Bể bơi 50 × 25 × 2 m (gạch, vạch làn) được
// mẩu móng đổ vào và đầy dần (mức là hàm giải tích của t, dừng dưới miệng bể). Preset camera rise_topdown (M5).
import * as THREE from 'three';
import { makeCanvas, clamp } from '../../core/util.js';
import { H, ss, setInst, chipGeometry, chipMaterial } from './common.js';

export const id = 'toenail_pool';
export const duration = 4.6;
const L = 50, B = 25, D = 2, FILL = 1.45;   // Füllhöhe am Ende (≈ 70 % — "kaum ein Becken"), minh hoạ
const levelAt = (t) => FILL * ss(0.35, 3.6, t);

export const config = {
  look: { preset: 'studio_soft', backdrop: { floor: false }, subject: { center: [0, 0, 0], radius: 34 }, exposure: 1.0 },
  post: { ao: { intensity: 0.7 }, grain: 0.008 },
  camera: { subject: { center: [0, -0.5, 0], size: [L + 2, 2, B + 2] }, target: [0, -0.6, 0],
    // azim 90: trục dài của bể chạy dọc khung 9:16 khi nhìn từ trên → bể to gấp đôi trên hình
    shots: [{ preset: 'rise_topdown', from: { fillW: 0.98, azim: 90, elev: 30 }, to: { elev: 80, fillW: 0.86 } }] },
  physics: { metersPerUnit: 1, objects: [{ name: 'becken', role: 'solid', support: 'fixed' }] },
};

function tileTexture(ctx, lanes) {
  const { canvas, g } = makeCanvas(1024, 512);
  g.fillStyle = '#7FD3EE'; g.fillRect(0, 0, 1024, 512);
  const n = 64, m = 32;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const k = 0.92 + 0.08 * H(3, i, j); g.fillStyle = `rgb(${Math.round(127 * k)},${Math.round(211 * k)},${Math.round(238 * k)})`;
    g.fillRect(i * 16 + 1, j * 16 + 1, 14, 14);
  }
  if (lanes) { g.fillStyle = '#1E4E8C'; for (let l = 1; l <= 8; l++) { const y = l * (512 / 9.6) + 512 * 0.06; g.fillRect(40, y - 5, 944, 10); g.fillRect(30, y - 20, 10, 40); g.fillRect(984, y - 20, 10, 40); } }
  return ctx.canvasTexture(canvas, { srgb: true });
}

function chipTexture(ctx) {
  const { canvas, g } = makeCanvas(1024, 1024);
  g.fillStyle = '#B9A88E'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 1500; i++) {
    const x = H(11, i) * 1024, y = H(12, i) * 1024, a = H(13, i) * Math.PI * 2, r = 20 + 16 * H(14, i), sh = 0.82 + 0.18 * H(15, i);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = 'rgba(70,52,36,0.35)'; g.beginPath(); g.ellipse(3, 4, r, r * 0.34, 0, Math.PI * 1.05, Math.PI * 1.95, false); g.ellipse(3, 4 - r * 0.12, r * 0.85, r * 0.16, 0, Math.PI * 1.95, Math.PI * 1.05, true); g.fill();
    g.fillStyle = `rgba(${Math.round(250 * sh)},${Math.round(240 * sh)},${Math.round(222 * sh)},0.95)`;
    g.beginPath(); g.ellipse(0, 0, r, r * 0.32, 0, Math.PI * 1.05, Math.PI * 1.95, false); g.ellipse(0, -r * 0.12, r * 0.85, r * 0.16, 0, Math.PI * 1.95, Math.PI * 1.05, true); g.fill();
    g.strokeStyle = 'rgba(150,120,95,0.35)'; g.lineWidth = 1.2; g.stroke(); g.restore();
  }
  const t = ctx.canvasTexture(canvas, { srgb: true, repeat: true }); t.repeat.set(4, 2);
  return t;
}

export async function setup(ctx) {
  const s = ctx.state;
  const grp = new THREE.Group(); grp.name = 'becken'; ctx.scene.add(grp);
  // Deck (Rand) mit Aussparung
  const deckMat = new THREE.MeshStandardMaterial({ color: '#D6ECF6', roughness: 0.85 });
  const shape = new THREE.Shape(); shape.moveTo(-400, -400); shape.lineTo(400, -400); shape.lineTo(400, 400); shape.lineTo(-400, 400); shape.lineTo(-400, -400);
  const hole = new THREE.Path(); hole.moveTo(-L / 2, -B / 2); hole.lineTo(-L / 2, B / 2); hole.lineTo(L / 2, B / 2); hole.lineTo(L / 2, -B / 2); hole.lineTo(-L / 2, -B / 2); shape.holes.push(hole);
  const deck = new THREE.Mesh(new THREE.ShapeGeometry(shape), deckMat); deck.rotation.x = -Math.PI / 2; deck.receiveShadow = true; grp.add(deck);
  // Beckenrand-Kante (dunkler Streifen)
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#2C5D8F', roughness: 0.6 });
  for (const [w, d, x, z] of [[L + 1.2, 0.6, 0, -B / 2 - 0.3], [L + 1.2, 0.6, 0, B / 2 + 0.3], [0.6, B, -L / 2 - 0.3, 0], [0.6, B, L / 2 + 0.3, 0]]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), edgeMat); e.position.set(x, 0.06, z); e.castShadow = true; e.receiveShadow = true; grp.add(e); }
  // Boden + Wände mit Fliesen
  const floorT = tileTexture(ctx, true), wallT = tileTexture(ctx, false);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(L, B), new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.4 }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -D; fl.receiveShadow = true; grp.add(fl);
  const wallM = new THREE.MeshStandardMaterial({ map: wallT, roughness: 0.4 });
  for (const [w, x, z, ry] of [[L, 0, -B / 2, 0], [L, 0, B / 2, Math.PI], [B, -L / 2, 0, Math.PI / 2], [B, L / 2, 0, -Math.PI / 2]]) {
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(w, D), wallM); wm.position.set(x, -D / 2, z); wm.rotation.y = ry; wm.receiveShadow = true; grp.add(wm); }
  // Füllung aus Schnipseln: Fläche + Instanzen an der Oberfläche
  const fillM = new THREE.MeshStandardMaterial({ map: chipTexture(ctx), roughness: 0.6, color: '#FFFFFF' });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(L, B, 100, 50), fillM); fill.rotation.x = -Math.PI / 2; fill.receiveShadow = true; fill.name = 'fuellung';
  const fpa = fill.geometry.attributes.position;
  for (let i = 0; i < fpa.count; i++) fpa.setZ(i, 0.12 * Math.sin(fpa.getX(i) * 0.9 + 2 * H(4, i)) * Math.cos(fpa.getY(i) * 0.7));
  fill.geometry.computeVertexNormals();
  grp.add(fill); s.fill = fill;
  const NI = 2400;
  const im = new THREE.InstancedMesh(chipGeometry(0.55, 0.6), chipMaterial(ctx), NI); im.name = 'schnipsel_oben'; im.castShadow = true; im.receiveShadow = true;
  im.userData.qaIgnore = true; im.frustumCulled = false; grp.add(im); s.im = im; s.NI = NI;
  // fallende Schnipsel (Regen von oben)
  const NF = 500;
  const fall = new THREE.InstancedMesh(chipGeometry(0.7, 0.6), chipMaterial(ctx), NF); fall.name = 'schnipsel_fall'; fall.castShadow = true;
  fall.userData.qaIgnore = fall.userData.camIgnore = fall.userData.lookIgnore = true; fall.frustumCulled = false; grp.add(fall); s.fall = fall; s.NF = NF;
}

export function update(t, ctx) {
  const s = ctx.state, lv = levelAt(t);
  s.fill.position.y = -D + lv + 0.02; s.fill.visible = lv > 0.03;
  for (let i = 0; i < s.NI; i++) {
    const x = (H(21, i) - 0.5) * (L - 1), z = (H(22, i) - 0.5) * (B - 1);
    const on = lv > 0.05 + 0.3 * H(23, i);
    setInst(s.im, i, x, -D + lv + 0.16 + 0.12 * Math.sin(x * 0.9) * Math.cos(z * 0.7), z, H(24, i) * 3, H(25, i) * 6, H(26, i) * 3, on ? 1 : 0);
  }
  s.im.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < s.NF; i++) {
    const x = (H(31, i) - 0.5) * (L - 3), z = (H(32, i) - 0.5) * (B - 3);
    const te = 0.1 + 3.4 * H(33, i), fall = 1.1;
    const u = (t - te) / fall;
    const ground = -D + levelAt(te + fall) + 0.2;
    const y = 14 - (14 - ground) * u * u;
    const vis = u >= 0 && u <= 1;
    setInst(s.fall, i, x, y, z, 6 * t + i, 4 * t, 3 * t + i, vis ? 1 : 0);
  }
  s.fall.instanceMatrix.needsUpdate = true;
}

export function anchors(t, ctx) { return { becken: [0, -1, 0] }; }
