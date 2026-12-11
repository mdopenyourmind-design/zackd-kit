// splash.js — M8: va chạm vật – nước, giải tích theo t (không mô phỏng bước thời gian). Xem materials/README_LIQUID.md.
// Chuỗi sự kiện (τ = t − t0, đơn vị mét / giây, g = 9,80665):
//   hố lõm (trong water) → vương miện: màng có độ dày (2 mặt) + mép cuộn dày (ống) + ngón (ống thuôn có bầu đầu)
//   → bầu đầu ngón tách thành giọt bay parabol đúng g (2 lần mỗi ngón) → giọt rơi lại tạo vòng sóng nhỏ (gửi cho water)
//   → hố khép → cột Worthington bật lên, giọt đỉnh tách ra bay tự do → vòng sóng tán sắc lan (trong water).
// Tỉ lệ theo số Froude: e = U / sqrt(g R) (U tốc độ va chạm, R bán kính vật). Mọi ngẫu nhiên từ seed.
import * as THREE from 'three';
import { rng, clamp, smoothstep } from '../core/util.js';
import { G, liquidMaterial, registerLiquid, setLiquidAttr } from '../materials/liquid.js';

export const SPLASH_VERSION = '0.1.0';

/**
 * splashParams(opts) → bảng tham số thuần (dùng chung CPU / shader của water).
 * opts: at [x, y, z] (điểm chạm, y = mức nước), t0 (giây của cảnh), radius (m), speed (m/s) | height (rơi từ độ cao, m),
 *       energy (nhân động năng, mặc định 1), seed, crownScale, jetScale, fingers (số ngón), bound (bán kính tối đa của giọt khi rơi lại — cốc)
 */
export function splashParams(o = {}) {
  const R = o.radius ?? 0.1;
  let U = o.speed ?? Math.sqrt(2 * G * (o.height ?? 2));
  U *= Math.sqrt(o.energy ?? 1);
  const e = U / Math.sqrt(G * R);
  const cs = o.crownScale ?? 1, js = o.jetScale ?? 1;
  const Dm = Math.min(4.2 * R, R * 0.5 * Math.pow(e, 0.8));
  const Am = R * (0.8 + 0.12 * e);
  const Tc = 1.15 * Math.sqrt(Dm / G);
  const Vz = 0.34 * U * cs;
  const Vj = 0.42 * U * js;
  return {
    at: o.at || [0, 0, 0], t0: o.t0 ?? 1, R, U, e, seed: o.seed ?? 1, bound: o.bound ?? Infinity,
    Dm, Am, Tc, Tcl: 2.2 * Tc, lipH: 0.35 * R * Math.min(1.4, cs + 0.2), ringA: Math.min(0.6 * R, 0.045 * R * e) * (o.ringScale ?? 1),
    Vz, life: (2 * Vz) / G, phi0: 8, phi1: 30, nf: o.fingers ?? clamp(Math.round(8 + 1.4 * e), 8, 26),
    Vj, Tj: ((2 * Vj) / G) * 0.9, Hj: (Vj * Vj) / (2 * G) * 0.92, moundH: 0.5 * R * js, jetR: 0.3 * R, crown: o.crown !== false && cs > 0, jet: o.jet !== false && js > 0,
    spray: o.spray ?? 110, sprayScale: o.sprayScale ?? 1,
  };
}

const NT = 192, NS = 24, NB = 12;             // vương miện: số đoạn quanh, dọc màng, tiết diện mép
const NU = 10, NR = 10, NTIP = 5;              // ngón: số vòng dọc, đoạn quanh, vòng bầu đầu
const JY = 28, JR = 32;                        // cột Worthington

/**
 * splash(ctx, opts) → { group, params, reentries, update(t), physics(), anchors(t), drops }
 * opts như splashParams + water (đối tượng water() để nhận hố / vòng sóng / bọt), material overrides { tint, absorb }.
 */
export function splash(ctx, opts = {}) {
  const p = splashParams(opts), R = p.R, y0 = p.at[1], cx = p.at[0], cz = p.at[2];
  const rnd = rng(p.seed * 7919 + 17);
  const group = new THREE.Group(); group.name = (opts.name || 'splash') + '_nhom';

  // ---------- ngón: góc, tốc độ mọc, thời điểm tách
  const fingers = [];
  // biến thiên theo seed (±35 %): khoảng cách, tốc độ mọc (độ cao), độ nghiêng ra ngoài + nghiêng ngang, số lần tách giọt (0/1/2), cỡ giọt
  for (let j = 0; j < p.nf; j++) {
    const th = ((j + rnd.range(-0.35, 0.35)) / p.nf) * Math.PI * 2;
    const ts = p.life * rnd.range(0.08, 0.2);
    const tp1 = ts + p.life * rnd.range(0.15, 0.34), tp2 = tp1 + p.life * rnd.range(0.16, 0.32);
    const nDet = rnd.chance(0.3) ? 0 : rnd.chance(0.45) ? 1 : 2;
    fingers.push({ th, ts, tp1, tp2, nDet, vf: p.Vz * 0.32 * rnd.range(0.65, 1.35), k: rnd.range(0.65, 1.35), w: rnd.range(0.045, 0.1),
      tilt: 0.24 * rnd.range(0.55, 1.6), lean: rnd.range(-0.22, 0.22), dropK: rnd.range(0.6, 1.45) });
  }
  const lig = (th) => { let s = 0; for (const f of fingers) { let d = th - f.th; d = Math.atan2(Math.sin(d), Math.cos(d)); s += f.k * Math.exp(-(d * d) / (f.w * f.w)); } return Math.min(1.6, s); };
  const ligT = new Float32Array(NT + 1); for (let i = 0; i <= NT; i++) ligT[i] = lig((i / NT) * Math.PI * 2);

  // ---------- hình dạng vương miện theo τ
  const Hc = (tau) => Math.max(0, p.Vz * tau - 0.5 * G * tau * tau);
  const Ab = (tau) => p.Am * (0.55 + 0.45 * (1 - Math.exp(-tau / (0.4 * p.Tc))));
  const phi = (tau) => (p.phi0 + (p.phi1 - p.phi0) * smoothstep(0, p.life, tau)) * Math.PI / 180;
  const rimR = (tau, H) => Math.min(p.bound * 0.92, Ab(tau) + H * Math.tan(phi(tau)) + 0.25 * R * smoothstep(0, p.life, tau));
  const beadR = (tau, lg) => R * (0.035 + 0.09 * Math.sqrt(clamp(tau / p.life))) * (1 + 0.55 * lg);
  const SINK = 0.25 * R;
  // điểm giữa màng (s ∈ [0,1]) tại góc th
  function sheetPt(tau, th, lg, s, out) {
    const H = Hc(tau) * (1 + 0.09 * lg - 0.03), a = Ab(tau), rr = rimR(tau, H);
    const r = a + (rr - a) * Math.pow(s, 1.6), y = y0 - SINK + (H + SINK) * s;
    const dr = 1.6 * (rr - a) * Math.pow(Math.max(s, 1e-3), 0.6), dy = H + SINK;
    const L = Math.hypot(dr, dy) || 1;
    out.r = r; out.y = y; out.nr = dy / L; out.ny = -dr / L; out.tr = dr / L; out.ty = dy / L; out.H = H;
    return out;
  }
  const tmp = {};
  function rimPt(tau, th, lg) {
    sheetPt(tau, th, lg, 1, tmp);
    const c = Math.cos(th), s = Math.sin(th);
    return { p: [cx + tmp.r * c, tmp.y, cz + tmp.r * s], t: [tmp.tr * c, tmp.ty, tmp.tr * s], n: [tmp.nr * c, tmp.ny, tmp.nr * s] };
  }
  // ngón j tại τ: chiều dài, bầu, bán kính
  function fingerState(f, tau) {
    if (!p.crown || tau < f.ts || tau > p.life) return null;
    const L1 = f.vf * (f.tp1 - f.ts);
    let L, bulb, kb = 1;
    const L2 = 0.5 * L1 + 0.8 * f.vf * (f.tp2 - f.tp1 - 0.03);
    if (tau < f.tp1) { L = f.vf * (tau - f.ts); bulb = true; }
    else if (f.nDet === 0) {          // ngón không tách: mọc chậm lại, bầu đầu giữ nguyên rồi co về màng
      L = L1 * (1 + 0.18 * (1 - Math.exp(-(tau - f.tp1) / 0.05))) * Math.exp(-Math.max(0, tau - f.tp2) / 0.09); bulb = true; kb = 1.1;
    }
    else if (tau < f.tp1 + 0.03) { L = L1 * (1 - 0.5 * (tau - f.tp1) / 0.03); bulb = false; }
    else if (tau < f.tp2) { L = 0.5 * L1 + 0.8 * f.vf * (tau - f.tp1 - 0.03); bulb = true; kb = 0.78; }
    else if (f.nDet === 1) { L = L2 * Math.exp(-(tau - f.tp2) / 0.08); bulb = true; kb = 0.78; }   // tách một lần: bầu thứ hai co về
    else { L = L2 * Math.exp(-(tau - f.tp2) / 0.07); bulb = false; }
    L *= 1 - smoothstep(0.78 * p.life, p.life, tau);
    if (L < 1e-4) return null;
    return { L, bulb, kb };
  }
  function fingerFrame(f, tau, L) {
    const lg = lig(f.th), rp = rimPt(tau, f.th, lg);
    const c = Math.cos(f.th), s = Math.sin(f.th);
    // hướng: tiếp tuyến màng ở mép, nghiêng ra ngoài (theo ngón) + nghiêng ngang theo vòng
    const out = [c, 0, s], d = new THREE.Vector3(...rp.t).multiplyScalar(Math.cos(f.tilt)).addScaledVector(new THREE.Vector3(...out), Math.sin(f.tilt))
      .addScaledVector(new THREE.Vector3(-s, 0, c), Math.sin(f.lean)).normalize();
    const droop = 0.45 * smoothstep(f.ts, p.life, tau);
    const rb = beadR(tau, lg) * 0.9 * f.k;
    return { o: rp.p, d, droop, rb, L };
  }
  const fingerPos = (fr, u) => [fr.o[0] + fr.d.x * fr.L * u, fr.o[1] + fr.d.y * fr.L * u - fr.droop * fr.L * u * u, fr.o[2] + fr.d.z * fr.L * u];
  function fingerTipAt(f, tau, seg) {   // vị trí bầu đầu theo công thức của đoạn seg (1 hoặc 2) — liên tục, để lấy vận tốc lúc tách
    const L1 = f.vf * (f.tp1 - f.ts);
    const L = seg === 1 ? f.vf * (tau - f.ts) : 0.5 * L1 + 0.8 * f.vf * (tau - f.tp1 - 0.03);
    const fr = fingerFrame(f, tau, L);
    return fingerPos(fr, 1);
  }

  // ---------- giọt tách (bay parabol đúng g)
  const dropsDef = [];
  const flight = (y, vy) => { const dy = y - y0; const disc = vy * vy + 2 * G * dy; return disc < 0 ? 0 : (vy + Math.sqrt(disc)) / G; };
  if (p.crown) {
    fingers.forEach((f, j) => {
      for (const seg of [1, 2]) {
        if (seg > f.nDet) continue;
        const tp = seg === 1 ? f.tp1 : f.tp2, h = 1e-4;
        const a = fingerTipAt(f, tp - h, seg), b = fingerTipAt(f, tp + h, seg), pos = fingerTipAt(f, tp, seg);
        const st = fingerState(f, tp - 1e-5); if (!st) continue;
        const fr = fingerFrame(f, tp, st.L);
        const v = [(b[0] - a[0]) / (2 * h), (b[1] - a[1]) / (2 * h), (b[2] - a[2]) / (2 * h)];
        const boost = 0.35 * f.vf;
        v[0] += fr.d.x * boost; v[1] += fr.d.y * boost; v[2] += fr.d.z * boost;
        const rd = fr.rb * 1.25 * (seg === 1 ? 1 : 0.78) * 1.05 * f.dropK;
        const tf = flight(pos[1], v[1]);
        const land = [pos[0] + v[0] * tf, pos[2] + v[2] * tf];
        if (Math.hypot(land[0] - cx, land[1] - cz) > p.bound * 0.9) continue;
        dropsDef.push({ t: p.t0 + tp, p: pos, v, r: rd, tf, kind: 'ngon', j, seg });
      }
    });
  }
  // cột Worthington
  const hj = (tj) => (tj <= 0 || tj >= p.Tj ? 0 : p.Hj * Math.pow(Math.sin(Math.PI * tj / p.Tj), 0.7));
  const tjp = 0.4 * p.Tj, jetDropR = 0.55 * R * Math.min(1.2, p.jetR / (0.3 * R));
  if (p.jet) {
    const h = 1e-4, v = (hj(tjp + h) - hj(tjp - h)) / (2 * h) * 1.12;
    const pos = [cx + 0.06 * R * Math.sin(2.4 + p.seed), y0 + hj(tjp) - jetDropR * 0.4, cz];
    dropsDef.push({ t: p.t0 + p.Tcl + tjp, p: pos, v: [0.02 * R * Math.cos(p.seed), v, 0.02 * R * Math.sin(p.seed)], r: jetDropR, tf: flight(pos[1], v), kind: 'cot' });
  }
  dropsDef.sort((a, b) => a.t - b.t);
  // bụi nước (instanced): phóng ra sớm từ mép hố
  const sprayDef = [];
  for (let i = 0; i < p.spray; i++) {
    const te = rnd.range(0.004, 0.04), th = rnd.range(0, Math.PI * 2), el = rnd.range(0.4, 1.25), sp = p.U * rnd.range(0.25, 0.75) * p.sprayScale;
    const r0 = Ab(te) * rnd.range(0.85, 1.05), y = y0 + rnd.range(0, 0.3) * R;
    const v = [Math.cos(th) * Math.cos(el) * sp, Math.sin(el) * sp, Math.sin(th) * Math.cos(el) * sp];
    const pos = [cx + Math.cos(th) * r0, y, cz + Math.sin(th) * r0];
    const tf = flight(y, v[1]);
    const land = [pos[0] + v[0] * tf, pos[2] + v[2] * tf];
    if (Math.hypot(land[0] - cx, land[1] - cz) > p.bound * 0.9) continue;
    sprayDef.push({ t: p.t0 + te, p: pos, v, r: R * (0.012 + 0.075 * Math.pow(rnd.next(), 2.6)), tf });   // nhiều cỡ: đa số bụi nhỏ, vài giọt lớn
  }
  const reentries = [];
  for (const d of dropsDef) reentries.push([d.p[0] + d.v[0] * d.tf, d.p[2] + d.v[2] * d.tf, d.t + d.tf, d.r]);
  for (const d of sprayDef.filter((s) => s.r > R * 0.04).slice(0, 10)) reentries.push([d.p[0] + d.v[0] * d.tf, d.p[2] + d.v[2] * d.tf, d.t + d.tf, d.r]);

  // ---------- vật liệu
  const matO = opts.material || {};
  const sheetM = liquidMaterial(ctx, { mode: 'sheet', sheetAlpha: matO.sheetAlpha ?? 0.06, thinScale: 1, absorb: matO.absorb, env: matO.env ?? 1.25, roughness: 0.03 });
  const thickM = liquidMaterial(ctx, { mode: 'thick', tint: matO.tint || '#E8FBFF', absorb: matO.absorb || [0.9, 0.2, 0.14], behind: matO.behind ?? 0.5, env: matO.env ?? 1.25, roughness: 0.03 });

  // ---------- màng (2 mặt) + mép cuộn
  const nSheet = 2 * (NT + 1) * (NS + 1);
  const sheetG = new THREE.BufferGeometry();
  const sPos = new Float32Array(nSheet * 3), sNrm = new Float32Array(nSheet * 3), sR = new Float32Array(nSheet), sF = new Float32Array(nSheet);
  sheetG.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sheetG.setAttribute('normal', new THREE.BufferAttribute(sNrm, 3));
  sheetG.setAttribute('aLqR', new THREE.BufferAttribute(sR, 1)); sheetG.setAttribute('aLqFoam', new THREE.BufferAttribute(sF, 1));
  { const idx = []; for (let side = 0; side < 2; side++) { const o = side * (NT + 1) * (NS + 1); for (let i = 0; i < NT; i++) for (let k = 0; k < NS; k++) {
    const a = o + i * (NS + 1) + k, b = a + 1, c = a + NS + 1, d = c + 1; if (side === 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } } sheetG.setIndex(idx); }
  const sheet = new THREE.Mesh(sheetG, sheetM); sheet.name = (opts.name || 'splash') + '_mang'; sheet.frustumCulled = false; sheet.renderOrder = 30;
  const nBead = (NT + 1) * (NB + 1);
  const beadG = new THREE.BufferGeometry();
  const bPos = new Float32Array(nBead * 3), bNrm = new Float32Array(nBead * 3), bR = new Float32Array(nBead), bF = new Float32Array(nBead);
  beadG.setAttribute('position', new THREE.BufferAttribute(bPos, 3)); beadG.setAttribute('normal', new THREE.BufferAttribute(bNrm, 3));
  beadG.setAttribute('aLqR', new THREE.BufferAttribute(bR, 1)); beadG.setAttribute('aLqFoam', new THREE.BufferAttribute(bF, 1));
  { const idx = []; for (let i = 0; i < NT; i++) for (let k = 0; k < NB; k++) { const a = i * (NB + 1) + k, b = a + 1, c = a + NB + 1, d = c + 1; idx.push(a, b, c, b, d, c); } beadG.setIndex(idx); }
  const bead = new THREE.Mesh(beadG, thickM); bead.name = (opts.name || 'splash') + '_mep'; bead.frustumCulled = false; bead.renderOrder = 25;

  // ---------- ngón (một geometry cho mọi ngón)
  const perF = (NU + 1) * (NR + 1) + (NTIP + 1) * (NR + 1);
  const nF = perF * Math.max(1, fingers.length);
  const fG = new THREE.BufferGeometry();
  const fPos = new Float32Array(nF * 3), fNrm = new Float32Array(nF * 3), fR = new Float32Array(nF), fFo = new Float32Array(nF);
  fG.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fG.setAttribute('normal', new THREE.BufferAttribute(fNrm, 3));
  fG.setAttribute('aLqR', new THREE.BufferAttribute(fR, 1)); fG.setAttribute('aLqFoam', new THREE.BufferAttribute(fFo, 1));
  { const idx = []; for (let j = 0; j < fingers.length; j++) { const o = j * perF; const rows = NU + 1 + NTIP + 1;
    for (let u = 0; u < rows - 1; u++) for (let k = 0; k < NR; k++) { const a = o + u * (NR + 1) + k, b = a + 1, c = a + NR + 1, d = c + 1; idx.push(a, b, c, b, d, c); } } fG.setIndex(idx); }
  const fingerMesh = new THREE.Mesh(fG, thickM); fingerMesh.name = (opts.name || 'splash') + '_ngon'; fingerMesh.frustumCulled = false; fingerMesh.renderOrder = 25;

  // ---------- cột Worthington
  const nJ = (JY + 1) * (JR + 1);
  const jG = new THREE.BufferGeometry();
  const jPos = new Float32Array(nJ * 3), jNrm = new Float32Array(nJ * 3), jR = new Float32Array(nJ), jF = new Float32Array(nJ);
  jG.setAttribute('position', new THREE.BufferAttribute(jPos, 3)); jG.setAttribute('normal', new THREE.BufferAttribute(jNrm, 3));
  jG.setAttribute('aLqR', new THREE.BufferAttribute(jR, 1)); jG.setAttribute('aLqFoam', new THREE.BufferAttribute(jF, 1));
  { const idx = []; for (let y = 0; y < JY; y++) for (let k = 0; k < JR; k++) { const a = y * (JR + 1) + k, b = a + 1, c = a + JR + 1, d = c + 1; idx.push(a, c, b, b, c, d); } jG.setIndex(idx); }
  const jet = new THREE.Mesh(jG, thickM); jet.name = (opts.name || 'splash') + '_cot'; jet.frustumCulled = false; jet.renderOrder = 25;

  // ---------- giọt rời (Mesh riêng để qa_physics kiểm g) + bụi (instanced)
  const dropGeo = setLiquidAttr(new THREE.SphereGeometry(1, 28, 18), 1, 0);
  const drops = dropsDef.map((d, i) => {
    const m = new THREE.Mesh(dropGeo, thickM); m.name = `${opts.name || 'splash'}_giot_${i}`; m.visible = false; m.renderOrder = 26; m.frustumCulled = false;
    m.userData.def = d; return m;
  });
  const sprayGeo = setLiquidAttr(new THREE.IcosahedronGeometry(1, 2), 1, 0);
  const spray = new THREE.InstancedMesh(sprayGeo, thickM, Math.max(1, sprayDef.length)); spray.name = (opts.name || 'splash') + '_bui'; spray.frustumCulled = false; spray.renderOrder = 26;
  spray.userData.qaIgnore = true;

  group.add(sheet, bead, fingerMesh, jet, spray, ...drops);
  for (const o of [sheet, bead, fingerMesh, jet, spray, ...drops]) { registerLiquid(ctx, o, 'over'); o.castShadow = false; o.receiveShadow = false; o.userData.camIgnore = true; }

  // ---------- cập nhật theo t
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  function buildCrown(tau) {
    const alive = p.crown && tau > 0.004 && tau < p.life && Hc(tau) > 0.04 * R;
    sheet.visible = bead.visible = alive;
    if (!alive) return;
    const fadeTh = 1 - smoothstep(0.7 * p.life, p.life, tau);
    const st = {};
    for (let i = 0; i <= NT; i++) {
      const th = (i / NT) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), lg = ligT[i];
      // gợn dọc của màng (nếp chạy từ chân lên mép, lệch nhịp theo góc), biên độ tăng dần lên trên
      const cph = th * 29 + 1.3 * Math.sin(th * 5 + p.seed), dcph = 29 + 6.5 * Math.cos(th * 5 + p.seed);
      for (let k = 0; k <= NS; k++) {
        const sv = k / NS;
        sheetPt(tau, th, lg, sv, st);
        const h = R * (0.075 * (1 - sv) * (1 - sv) + 0.011) * (1 + 0.9 * lg * sv) * (0.55 + 0.45 * fadeTh);   // mỏng dần lên trên
        const cA = R * 0.016 * Math.pow(sv, 1.3) * (0.5 + 0.5 * fadeTh), corr = cA * Math.sin(cph), tg = (cA * Math.cos(cph) * dcph) / Math.max(st.r, 1e-4);
        for (let side = 0; side < 2; side++) {
          const sg = side === 0 ? 1 : -1, v = side * (NT + 1) * (NS + 1) + i * (NS + 1) + k;
          const rr = st.r + st.nr * (corr + sg * h * 0.5), yy = st.y + st.ny * (corr + sg * h * 0.5);
          sPos[v * 3] = cx + rr * c; sPos[v * 3 + 1] = yy; sPos[v * 3 + 2] = cz + rr * s;
          const nx = st.nr * c + tg * s, nz = st.nr * s - tg * c, nl = Math.hypot(nx, st.ny, nz) || 1;
          sNrm[v * 3] = (sg * nx) / nl; sNrm[v * 3 + 1] = (sg * st.ny) / nl; sNrm[v * 3 + 2] = (sg * nz) / nl;
          sR[v] = h; sF[v] = 0.06 * sv * sv + 0.12 * smoothstep(0.85, 1, sv) * lg;
        }
      }
      // mép cuộn: ống quanh điểm mép, tiết diện trong mặt phẳng (pháp tuyến màng, tiếp tuyến màng)
      sheetPt(tau, th, lg, 1, st);
      const rb = beadR(tau, lg) * (0.6 + 0.4 * fadeTh) * 1.15;   // mép dày bắt sáng
      const corr1 = R * 0.016 * (0.5 + 0.5 * fadeTh) * Math.sin(cph);
      const ccr = st.r - st.tr * rb * 0.35 + st.nr * corr1, ccy = st.y - st.ty * rb * 0.35 + st.ny * corr1;
      for (let k = 0; k <= NB; k++) {
        const a = (k / NB) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const nr = st.nr * ca + st.tr * sa, ny = st.ny * ca + st.ty * sa;
        const v = i * (NB + 1) + k;
        bPos[v * 3] = cx + (ccr + nr * rb) * c; bPos[v * 3 + 1] = ccy + ny * rb; bPos[v * 3 + 2] = cz + (ccr + nr * rb) * s;
        bNrm[v * 3] = nr * c; bNrm[v * 3 + 1] = ny; bNrm[v * 3 + 2] = nr * s;
        bR[v] = rb; bF[v] = 0.1 + 0.18 * Math.max(0, sa) * lg;
      }
    }
    for (const g of [sheetG, beadG]) { g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.aLqR.needsUpdate = true; g.attributes.aLqFoam.needsUpdate = true; }
  }
  function buildFingers(tau) {
    let any = false;
    const tA = new THREE.Vector3(), bA = new THREE.Vector3(), nA = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    fingers.forEach((f, j) => {
      const o = j * perF, st = fingerState(f, tau);
      const rows = NU + 1 + NTIP + 1;
      if (!st) { for (let v = o; v < o + rows * (NR + 1); v++) { fPos[v * 3] = cx; fPos[v * 3 + 1] = y0 - 1; fPos[v * 3 + 2] = cz; fR[v] = 0; } return; }
      any = true;
      const fr = fingerFrame(f, tau, st.L);
      const rb = fr.rb, rTip = st.bulb ? rb * 1.25 * st.kb * f.dropK : rb * 0.5;
      let row = 0;
      const ring = (P, T, rad, foam, nOff) => {
        tA.set(...T).normalize(); bA.crossVectors(tA, up); if (bA.lengthSq() < 1e-8) bA.set(1, 0, 0); bA.normalize(); nA.crossVectors(bA, tA).normalize();
        for (let k = 0; k <= NR; k++) {
          const a = (k / NR) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
          const nx = nA.x * ca + bA.x * sa, ny = nA.y * ca + bA.y * sa, nz = nA.z * ca + bA.z * sa;
          const v = o + row * (NR + 1) + k;
          fPos[v * 3] = P[0] + nx * rad; fPos[v * 3 + 1] = P[1] + ny * rad; fPos[v * 3 + 2] = P[2] + nz * rad;
          const cn = nOff || 0; fNrm[v * 3] = nx * (1 - Math.abs(cn)) + tA.x * cn; fNrm[v * 3 + 1] = ny * (1 - Math.abs(cn)) + tA.y * cn; fNrm[v * 3 + 2] = nz * (1 - Math.abs(cn)) + tA.z * cn;
          fR[v] = Math.max(rad, rb * 0.4); fFo[v] = foam;
        }
        row++;
      };
      for (let u = 0; u <= NU; u++) {
        const uu = u / NU, P = fingerPos(fr, uu), P2 = fingerPos(fr, Math.min(1, uu + 0.02)), P1 = fingerPos(fr, Math.max(0, uu - 0.02));
        const T = [P2[0] - P1[0], P2[1] - P1[1], P2[2] - P1[2]];
        const rad = rb * (1 - 0.5 * uu) + (st.bulb ? 0 : 0) ;
        const neck = st.bulb ? 1 - 0.35 * smoothstep(0.7, 0.92, uu) : 1;
        ring(P, T, rad * neck, 0.08 + 0.25 * uu, 0);
      }
      const Pt = fingerPos(fr, 1), Pp = fingerPos(fr, 0.98), T = [Pt[0] - Pp[0], Pt[1] - Pp[1], Pt[2] - Pp[2]];
      const Tn = new THREE.Vector3(...T).normalize();
      for (let k = 0; k <= NTIP; k++) {      // bầu đầu: nửa cầu (hoặc chóp nhỏ sau khi vừa tách)
        const a = (k / NTIP) * Math.PI / 2;
        const off = Math.sin(a) * rTip, rad = Math.max(1e-5, Math.cos(a) * rTip);
        ring([Pt[0] + Tn.x * (off + (st.bulb ? rTip * 0.5 : 0)), Pt[1] + Tn.y * (off + (st.bulb ? rTip * 0.5 : 0)), Pt[2] + Tn.z * (off + (st.bulb ? rTip * 0.5 : 0))], T, rad, 0.3, Math.sin(a));
      }
    });
    fingerMesh.visible = any;
    if (any) for (const k of ['position', 'normal', 'aLqR', 'aLqFoam']) fG.attributes[k].needsUpdate = true;
  }
  function buildJet(tau) {
    const tj = tau - p.Tcl, h = p.jet ? hj(tj) : 0;
    jet.visible = h > 0.05 * R;
    if (!jet.visible) return;
    const pinched = tj > tjp;
    const Rb = 1.3 * R, Rn = 1.3 * p.jetR * (0.75 + 0.25 * Math.sin(Math.PI * clamp(tj / p.Tj))), top = pinched ? Rn * 0.95 : jetDropR;
    const base = y0 - 0.3 * R, Ht = h + 0.3 * R;
    const neckV = 1 - (top * 2.2) / Ht;                 // thắt cổ ngay dưới bầu đầu
    const prof = (v) => {   // bán kính theo độ cao chuẩn hóa: chân loe, thân thuôn + thắt, đầu phình thành giọt
      const y = v * Ht;
      const flare = (Rb - Rn) * Math.exp(-y / (0.45 * R));
      const thin = Rn * (1 - 0.3 * smoothstep(0.25, 0.9, v)) * (1 - 0.42 * Math.exp(-Math.pow((v - neckV) / 0.07, 2)));
      const bulb = top * Math.sqrt(Math.max(0, 1 - Math.pow(((1 - v) * Ht - top) / top, 2)));   // cầu bán kính top, đỉnh ở đầu cột
      return Math.max(thin + flare, bulb) * (v >= 1 ? 0 : 1) + (v >= 1 ? 1e-5 : 0);
    };
    const sway = (v) => 0.06 * R * Math.sin(2.4 * v + p.seed) * v * v;   // cột hơi cong, không thẳng như ống
    for (let y = 0; y <= JY; y++) {
      const v = Math.pow(y / JY, 0.85), yy = base + v * Ht;
      const r = prof(v), r2 = prof(Math.min(1, v + 0.01)), r1 = prof(Math.max(0, v - 0.01));
      const dr = (r2 - r1) / (0.02 * Ht), ln = Math.hypot(1, dr), sx = sway(v);
      for (let k = 0; k <= JR; k++) {
        const a = (k / JR) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), vi = y * (JR + 1) + k;
        jPos[vi * 3] = cx + sx + r * c; jPos[vi * 3 + 1] = yy; jPos[vi * 3 + 2] = cz + r * s;
        jNrm[vi * 3] = c / ln; jNrm[vi * 3 + 1] = -dr / ln; jNrm[vi * 3 + 2] = s / ln;
        if (y === JY) { jNrm[vi * 3] = 0; jNrm[vi * 3 + 1] = 1; jNrm[vi * 3 + 2] = 0; }
        jR[vi] = Math.max(r, 0.5 * Rn); jF[vi] = 0.05 + 0.25 * Math.exp(-(yy - y0) / (0.3 * R)) * smoothstep(0, 0.15, tj);
      }
    }
    for (const k of ['position', 'normal', 'aLqR', 'aLqFoam']) jG.attributes[k].needsUpdate = true;
  }
  function dropAt(d, t) {
    const s = t - d.t;
    if (s < 0 || s > d.tf) return null;
    return [d.p[0] + d.v[0] * s, d.p[1] + d.v[1] * s - 0.5 * G * s * s, d.p[2] + d.v[2] * s];
  }
  function update(t) {
    const tau = t - p.t0;
    liquidFrameBegin(ctx, t);
    buildCrown(tau);
    buildFingers(tau);
    buildJet(tau);
    for (const m of drops) {
      const d = m.userData.def, P = dropAt(d, t);
      m.visible = !!P;
      if (!P) { m.position.set(d.p[0], d.p[1], d.p[2]); continue; }
      const s = t - d.t, wob = 1 + 0.16 * Math.exp(-s / 0.12) * Math.cos(2 * Math.PI * 9 * s);
      m.position.set(P[0], P[1], P[2]);
      m.scale.set(d.r / Math.sqrt(wob), d.r * wob, d.r / Math.sqrt(wob));
    }
    sprayDef.forEach((d, i) => {
      const P = dropAt(d, t);
      if (!P) { spray.setMatrixAt(i, zeroM); return; }
      pv.set(P[0], P[1], P[2]); sc.set(d.r, d.r, d.r); q.identity();
      spray.setMatrixAt(i, mtx.compose(pv, q, sc));
    });
    spray.instanceMatrix.needsUpdate = true;
    spray.visible = tau > 0 && tau < 2.5;
  }

  const api = {
    group, params: p, reentries, drops, dropsDef, sprayDef, fingers, sheet, bead, fingerMesh, jet, spray, update,
    dropAt,
    /** khai cho config.physics: giọt rời role 'liquid' + cửa sổ rơi tự do (giây của cảnh) để qa_physics kiểm g */
    physics: () => drops.map((m) => {
      const d = m.userData.def;
      return { name: m.name, role: 'liquid', support: 'none', freeFall: [[+d.t.toFixed(4), +(d.t + d.tf).toFixed(4)]] };
    }).filter((o) => o.freeFall[0][1] - o.freeFall[0][0] > 0.12),
    anchors: () => ({ splash: [cx, y0 + 0.3 * R, cz] }),
    box: (pad = 1) => ({ center: [cx, y0 + 0.5 * (p.Hj + 0.4 * R), cz], size: [2 * (p.Am + 0.6 * p.Vz * 0.3) * pad, (p.Hj + 0.6 * R) * pad, 2 * (p.Am + 0.6 * p.Vz * 0.3) * pad] }),
  };
  if (opts.water) opts.water.addSplash(api);
  return api;
}

function liquidFrameBegin(ctx, t) { const m = ctx.state.__lqPasses; if (m) m.begin(t); }
