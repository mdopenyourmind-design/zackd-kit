// ancient_armor / tools / asset_view.js — cảnh CHỤP ẢNH DUYỆT TÀI SẢN A01–A10 (KE_HOACH_CHI_TIET mục 6.2). Không phải shot của phim.
// Nằm trong tools/ nên không vào hash của shot. params.view = 'A01' … 'A10c'; params.T = giây phim mô phỏng; params.camera = góc máy.
import * as THREE from 'three';
import {
  BEATS, S12, LOOP_SPIN, BULLET, D2R, loadFacts, factValue, guardScene, camProject, camUnproject, STAND_CAM, distForPx,
  createSectionStage, createStandStage, createFlightStage, createCuirass, createBust, createFootprint, createMail, createSword, createHammer,
  createLeadBall, createOldBarrel, createStatCard, createNote,
} from '../common.js';

export const id = 'ancient_armor_asset_view';
export const duration = 1;
export const config = { camera: 'drift' };

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export async function setup(ctx) {
  const s = ctx.state, v = ctx.params.view, T = ctx.params.T ?? 0;
  s.v = v; s.T = T; s.stats = { view: v, T }; s.cards = [];
  const facts = await loadFacts(ctx);
  // ---------------- MẶT CẮT ----------------
  if (v === 'A01' || v.startsWith('A02')) {
    const st = await createSectionStage(ctx, { shards: v.startsWith('A02'), gauge: false });
    s.st = st;
    const P = { A01: { k: 0, tip: -3.5, m: 0, tau: -9 }, A02a: { k: 0.5, m: 0.3 }, A02b: { k: 1.0, m: 0.6 }, A02c: { k: 1.5, m: 0.8, tip: 4.1, tau: S12.tR + 0.225 }, A02d: { k: 2.0, m: 1, tip: 12.0, tau: S12.tR + 1.2 } }[v];
    const tip = P.tip ?? st.section.frontX(P.k) - 0.02;
    st.set({ k: P.k, mushroom: P.m, tipX: tip, spin: (v === 'A01' ? 0 : 0.6 * 2 * Math.PI * (P.tau ?? S12.tR)), tau: P.tau ?? -9 });
    s.stats.section = { ...st.section.stats(), tipX: +tip.toFixed(3), shards: st.shards ? st.shards.count(P.tau ?? -9) : 0, shardsBig: st.shards ? st.shards.countBig(P.tau ?? -9) : 0 };
    s.anch = () => ({ bullet_tip: st.bullet.anchors().bullet_tip, plate_front: st.section.anchors().plate_front });
    if (ctx.params.debug) s.stats.meshes = st.section.meshes.map((m) => { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; return m.name + ' ' + m.visible + ' ' + [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((x) => x.toFixed(1)).join(','); });
  }
  // ---------------- GIÁ ----------------
  if (v === 'A03' || v === 'A04') {
    const st = await createStandStage(ctx, { era: v === 'A03' ? 'blank15' : 'spaet16' }); s.st = st;
    const sb = st.standBullet(STAND_CAM);
    if (v === 'A03') {
      const { createBullet } = await import('../common.js');
      const b = await createBullet(ctx, { scale: 4, origin: 'tip', unit: 'cm', name: 'dan_x4' }); ctx.scene.add(b.group);
      b.group.position.copy(sb.tip); b.setDir(sb.dir); b.setSpin(0.4);
      s.bullet = b; s.stats.bulletLenCm = +b.length().toFixed(2);
      s.anch = () => ({ hit: st.anchors().hit, bullet_tip: b.anchors().bullet_tip, bullet_base: b.anchors().bullet_base });
    } else {
      const h = st.anchors().hit, d = camProject(STAND_CAM, h)[2];
      const muz = camUnproject(STAND_CAM, 190, 800, d), dir = h.clone().sub(muz).normalize();
      const bar = await createOldBarrel(ctx); ctx.scene.add(bar.group); bar.group.position.copy(muz); bar.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      const ball = await createLeadBall(ctx); ctx.scene.add(ball.group); ball.group.position.copy(muz).lerp(h, 0.45); ball.group.quaternion.copy(bar.group.quaternion);
      s.anch = () => ({ hit: st.anchors().hit, muzzle: muz.clone(), ball: ball.group.position.clone() });
      if (ctx.params.debug) {   // thử khói + chớp nòng + tia lửa (τ = 0,12 s sau phát)
        const { createMuzzleBlast, sparksAt } = await import('../common.js');
        s.blast = createMuzzleBlast(ctx, { at: muz.toArray(), dir: dir.toArray(), t0: 0, unit: 'cm' }); ctx.scene.add(s.blast.object3D);
        s.sp = sparksAt(ctx, { at: h.toArray(), dir: [-1, 0.2, 0.3], t0: 0, count: 30, speed: [60, 160], width: [0.08, 0.16] }); ctx.scene.add(s.sp.object3D);
        s.tau = 0.3;
      }
    }
  }
  if (v === 'A05a' || v === 'A05b') {
    const st = await createStandStage(ctx, { era: v === 'A05a' ? 'blank15' : 'spaet16' }); s.st = st;
    if (v === 'A05a') st.cuirass.setDent(0, { depth: 1.0, sigma: 1.5, pit: { depth: 0.4, sigma: 0.35 }, k: 1 });
    else { st.cuirass.setDent(1, { depth: 0.55, sigma: 2.4, k: 1 }); st.cuirass.setSmear(1); }
    s.stats.dentDepth = +st.cuirass.dentDepthAt(st.cuirass.hit).toFixed(3);
    s.anch = () => ({ hit: st.anchors().hit });
  }
  if (v.startsWith('A06') || v === 'A10c') {
    const st = await createStandStage(ctx, { era: 'blank15' }); s.st = st;
    const F = { A06a: { R: 13, mix: 0, alpha: 1 }, A06b: { R: 0.6, mix: 1, alpha: 1 }, A06c: { R: 0.45, mix: 1, alpha: 1 }, A10c: { R: 0.45, mix: 1, alpha: 1 } }[v];
    st.footprint.set(F); s.stats.footprint = F;
    s.anch = () => ({ hit: st.anchors().hit });
    if (v === 'A10c') s.cards.push(createStatCard(facts, { id: 'karte_78', header: 'Energie pro Fläche', prefix: '≈', unit: 'J/mm²', from: 0, to: 'F10', dec: 1, x: 540, y: 385, t0: 0, t1: 99, count: [0, 0.01] }));
  }
  // ---------------- XÍCH ----------------
  if (v === 'A07a' || v === 'A07b') {
    const st = await createStandStage(ctx, { era: null, mail: true, footprint: false }); s.st = st;
    s.stats.rings = st.mail.count;
    s.anch = () => ({ chest: v === 'A07a' ? new THREE.Vector3(-6, 1, 4) : st.bust.surface(24, 4, 1.1) });
  }
  if (v === 'A07c') {
    const mail = await createMail(ctx, { shape: 'swatch' }); ctx.scene.add(mail.group); s.mail = mail;
    mail.setHole({ center: [0, 0, 0], t0: 0 }); mail.setWave({ center: [0, 0, 0], t0: 0, amp: 0.5, speed: 60, decay: 0.25 });
    s.tau = 0.2; mail.update(s.tau); mail.setSwing(3.0);
    s.stats.rings = mail.count;
    s.anch = () => ({ hole: new THREE.Vector3(0, 0, 0) });
  }
  // ---------------- KIẾM, BÚA ----------------
  if (v === 'A08a' || v === 'A08b') {
    const sw = await createSword(ctx); ctx.scene.add(sw.group);
    sw.group.rotation.set(0, -0.35, -0.62); s.sw = sw;
    s.anch = () => ({ sword_mid: new THREE.Vector3(0, 30, 0).applyMatrix4(sw.group.matrixWorld) });
  }
  if (v === 'A08c' || v === 'A08d') {
    const hm = await createHammer(ctx); ctx.scene.add(hm.group); s.hm = hm;
    hm.group.rotation.set(0, 0, 0.35);
    s.anch = () => ({ head: new THREE.Vector3(0, 0, 0) });
  }
  // ---------------- BAY ----------------
  if (v === 'A09a' || v === 'A09b' || v === 'A10a' || v === 'A10b') {
    const st = await createFlightStage(ctx, { muzzle: v === 'A09a', ring: v === 'A09b' || v === 'A10b' }); s.st = st;
    if (st.muzzle) st.muzzle.group.position.x = -BULLET.len / 2 - 2.0;
    st.bullet.setSpin(1.1);
    if (st.lines) st.lines.update(BEATS.s09 + 1.0, { t0: BEATS.s09 });
    if (st.area) st.area.set({ ring: 1, disc: 1, discX: 14 });
    s.anch = () => st.anchors();
    if (v === 'A10a') s.cards.push(createStatCard(facts, { id: 'karte_1400', header: 'bis zu ca.', footer: '(je nach Munition)', unit: 'km/h', from: 0, to: 'F07', x: 540, y: 405, t0: 0, t1: 99, count: [0, 0.01] }));
    if (v === 'A10b') {
      s.cards.push(createStatCard(facts, { id: 'karte_500', group: 'karten_s10', header: 'Energie, ca.', footer: 'je nach Munition {F08:lo}–{F08:hi} J', unit: 'J', from: 0, to: 'F08', x: 292, y: 450, minW: 400, scale: 0.9, t0: 0, t1: 99, count: [0, 0.01] }));
      s.cards.push(createStatCard(facts, { id: 'karte_64', group: 'karten_s10', header: 'Querschnitt', unit: 'mm²', from: 0, to: 'F09', x: 722, y: 450, minW: 400, scale: 0.9, t0: 0, t1: 99, count: [0, 0.01] }));
    }
  }
  const cs = ctx.params.camera?.shots?.[0];
  const clock = self['perfor' + 'mance'];
  if (cs && (s.st?.mail || s.mail)) {
    const mail = s.st?.mail || s.mail, cam = { target: Array.isArray(cs.target) ? cs.target : (s.anch()[cs.target]).toArray(), ...cs.from };
    const camP = camUnproject(cam, 540, 960, 0.001), sizes = [];
    mail.group.updateMatrixWorld(true);
    for (const rg of mail.rings) {
      const p = rg.p.clone().applyMatrix4(mail.mesh.matrixWorld), n = rg.n.clone().transformDirection(mail.mesh.matrixWorld);
      if (n.dot(camP.clone().sub(p)) <= 0) continue;
      const [x, y, d] = camProject(cam, p); if (x < 0 || x > 1080 || y < 288 || y > 1440 || d <= 0) continue;
      sizes.push(1.0 * 960 / (Math.tan(15 * D2R) * d));
    }
    sizes.sort((a, b) => a - b);
    s.stats.ringPx = { n: sizes.length, min: +(sizes[0] ?? 0).toFixed(1), p05: +(sizes[Math.floor(sizes.length * 0.05)] ?? 0).toFixed(1), median: +(sizes[sizes.length >> 1] ?? 0).toFixed(1) };
    const c0 = clock.now(); for (let i = 0; i < 10; i++) mail.update(0.01 * i); s.stats.cpuMailUpdateMs = +((clock.now() - c0) / 10).toFixed(2);
  }
  if (s.st?.section && v === 'A02d') {
    const c0 = clock.now(); for (let i = 0; i < 10; i++) s.st.set({ k: 1.05 + 0.09 * i, tipX: 2.5 + 0.4 * i, mushroom: 0.6 + 0.04 * i, tau: S12.tR + 0.05 * i }); s.stats.cpuTearMs = +((clock.now() - c0) / 10).toFixed(2);
    s.st.set({ k: 2, mushroom: 1, tipX: 12, tau: S12.tR + 1.2 });
  }
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state;
  if (s.mail) s.mail.update(s.tau);
  if (s.blast) s.blast.update(s.tau);
  if (s.sp) s.sp.update(s.tau);
}
export function anchors(t, ctx) { return ctx.state.anch ? ctx.state.anch() : {}; }
export function overlay(g, t, ctx) { for (const c of ctx.state.cards) c.draw(g, 1, ctx); }
export function textBoxes(t, ctx) { return ctx.state.cards.flatMap((c) => c.boxes(1, ctx)); }
