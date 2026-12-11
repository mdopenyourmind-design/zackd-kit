// drops.js — M8 "Chất lỏng": giọt bám bề mặt (lớn dần, trượt để lại vệt ướt, hợp nhau mượt) + dòng rót mảnh có gợn.
// Mọi thứ là hàm thuần của t: lịch hợp giọt được dò MỘT LẦN ở setup (bảng tra theo t), không mô phỏng bước thời gian.
//
//   import { drops, stream, heightSurface } from '../../fx/drops.js';
//   const surf = heightSurface((x, z) => …y…);                       // mặt đỡ dạng y = f(x, z) (u = x, v = z)
//   const D = drops(ctx, { surface: surf, soft, items: [{ kind: 'blood', at: [u, v], t0, grow: [ta, tb], volume: [0, V] }, …] });
//   scene.add(D.group); update(t): D.update(t)
//
// Kỹ thuật giọt (một trường độ cao trên lưới UV của mặt đỡ, mỗi loại chất lỏng một lưới):
//   • mỗi giọt = chỏm cầu có góc tiếp xúc θ: từ thể tích V → bán kính chân a = (6V / (π·τ·(3 + τ²)))^(1/3), τ = tan(θ/2),
//     cao h = a·τ; trường g(d) = √(R² − d²) − (R − h) kéo dài ÂM ra ngoài chân (đơn điệu) → hợp nhau bằng smooth-max
//     đa thức (metaball/SDF): khi hai chân gần chạm, cổ nối tự mọc rồi nở, không có khe / mép gãy;
//   • mặt khum ở chân: smax(g, 0, k_f) → chân lõm, tiếp tuyến với mặt đỡ; viền ướt: màng mỏng quanh chân;
//   • trượt: tâm c(t) = c0 + dir·v·(τ − T(1 − e^(−τ/T))) (khởi động mượt), chân kéo dài về phía sau, vệt ướt = màng mỏng dọc
//     đường đã đi, mỏng dần theo tuổi; hợp giọt: thể tích b chuyển dần sang a trong ~0,25 s, tâm b trôi về trọng tâm thể tích;
//   • vật liệu: dùng lại blood() / pus() của M7 (soft) — aSoft.x = độ mỏng (mép, vệt, viền: trong và bão hòa), hoặc nước
//     (liquidMaterial 'thick' của M8, khúc xạ qua ảnh nền). Đỉnh có độ dày < ngưỡng bị loại trong shader (không z-fight với da).
// Dòng rót: ống theo parabol của các "gói" chất lỏng (mỗi gói rơi tự do đúng g từ vòi), bán kính theo liên tục
//   r = r0·√(v0 / v), gợn varicose (Rayleigh–Plateau, bước sóng ≈ 9 r0) gắn theo gói và lớn dần theo tuổi, đầu/đuôi bo cầu.
import * as THREE from 'three';
import { clamp, smoothstep } from '../core/util.js';
import { G, liquidMaterial, registerLiquid, setLiquidAttr } from '../materials/liquid.js';
import { softMaterial, setSoftTime } from '../materials/tissue.js';

export const DROPS_VERSION = '0.1.1';

/**
 * pusCream(ctx) → mủ ngả kem (ít cam hơn pus() mặc định của M7): lõi kem đục, thân vàng nhạt, mép mỏng trong,
 * tán xạ / thấu quang ngả vàng kem thay vì cam. Dùng mặc định cho kind 'pus' khi có nhà máy soft.
 */
export function pusCream(ctx, { color = '#EDD7A0', glow = 0.15 } = {}) {
  const base = new THREE.Color(color);
  const m = softMaterial({
    color: base.clone().multiplyScalar(0.62), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, ior: 1.42,
    sheen: 0.3, sheenColor: new THREE.Color('#FFF6DC'), sheenRoughness: 0.35,
    sss: { wrap: 0.45, scatter: [1, 0.86, 0.62], bleed: 2.4, curv: 0.2 },
    trans: { color: '#F2D294', scale: 1.2, power: 2.2, distort: 0.55, ambient: 0.07, forward: 1.0 },
    thin: { base: 0.1, edge: 0.8, edgePow: 1.6, attr: 1 },
    lobe2: { rough: 0.45, weight: 0.35 },
    depth: { deep: '#CFB27E', edge: '#EFDDB0', amount: 0.8 },
    inner: { amount: 0.5, depth: 0.05, scale: 14, contrast: 1.6, dark: '#BCA77C', light: '#FFF7E2' },
    pattern: { type: 'mottle', scale: 9, bump: 0.0018, cavity: 0.0, edge: 0.0, tint: [0.03, 0.03, 0.05] },
    coat: { follow: 0.25, ripple: 0.0009, rippleScale: 22, streak: 0.2, streakScale: 12, flow: 0.03, roughStreak: 0.2 },
    glow: glow > 0 ? { color: '#FFF2C0', intensity: glow, power: 1.6 } : null,
    attr: true,
  });
  m.name = 'pus_kem'; m.userData.softKind = 'liquid'; m.userData.envBoost = 0.8;
  if (ctx.look && ctx.look.useEnv) ctx.look.useEnv(m, 0.8);
  return m;
}

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

/**
 * heightSurface(f, { eps }) → mặt đỡ y = f(x, z): { at(u, v, out), normal(u, v, out), grad(u, v) → [fx, fz] }.
 * u = x, v = z (đơn vị cảnh). Hướng "xuống dốc" trên mặt = −∇f.
 */
export function heightSurface(f, { eps = 1e-3 } = {}) {
  const grad = (u, v) => [(f(u + eps, v) - f(u - eps, v)) / (2 * eps), (f(u, v + eps) - f(u, v - eps)) / (2 * eps)];
  return {
    f, grad,
    at: (u, v, out = new THREE.Vector3()) => out.set(u, f(u, v), v),
    normal: (u, v, out = new THREE.Vector3()) => { const g = grad(u, v); return out.set(-g[0], 1, -g[1]).normalize(); },
  };
}

// ---------------------------------------------------------------------------------------------
// Giọt: hình học thuần theo t
// ---------------------------------------------------------------------------------------------
const CONTACT = { blood: 72, pus: 84, water: 88, mucus: 60 };   // góc tiếp xúc (độ) trên da

function capOf(V, theta) {
  const tau = Math.tan((theta * Math.PI) / 360);
  if (!(V > 0)) return { a: 0, h: 0, R: 1 };
  const a = Math.cbrt((6 * V) / (Math.PI * tau * (3 + tau * tau)));
  const h = a * tau;
  return { a, h, R: (a * a + h * h) / (2 * h) };
}

/**
 * drops(ctx, opts)
 *  surface   heightSurface(...) hoặc { at(u,v,out), normal(u,v,out), grad(u,v) }
 *  items     [{ kind: 'blood'|'pus'|'water'|'mucus', at: [u, v], t0, grow: [ta, tb], volume: [V0, V1] (đv³), theta (độ),
 *               slide: { t, v, T, dir: [du, dv] (mặc định xuống dốc) } , name }]
 *  soft      nhà máy createSoft(ctx) của M7 (cho blood / pus / mucus); materials: { blood, pus, … } để ghi đè
 *  res       mật độ lưới (đỉnh / đơn vị, mặc định theo kích thước giọt), cut (ngưỡng độ dày loại đỉnh), trail (0..1 độ dày vệt)
 *  duration  độ dài cảnh (dò lịch hợp giọt), name
 * Trả: { group, meshes, update(t), stateAt(t), physics(), anchors(t) }
 */
export function drops(ctx, opts = {}) {
  const S = opts.surface, dur = opts.duration ?? 4, name = opts.name || 'giot';
  const items = (opts.items || []).map((it, i) => {
    const kind = it.kind || 'water';
    const g = S.grad(it.at[0], it.at[1]);
    let dir = it.slide && it.slide.dir ? it.slide.dir.slice() : [-g[0], -g[1]];
    const dl = Math.hypot(dir[0], dir[1]) || 1; dir = [dir[0] / dl, dir[1] / dl];
    return {
      i, kind, name: it.name || `${name}_${kind}_${i}`, at: it.at.slice(), t0: it.t0 ?? 0, grow: it.grow || [it.t0 ?? 0, (it.t0 ?? 0) + 1],
      volume: it.volume || [0, 0.02], theta: it.theta ?? CONTACT[kind] ?? 80,
      slide: it.slide ? { t: it.slide.t, v: it.slide.v ?? 0.4, T: it.slide.T ?? 0.35, dir } : null, dir,
      mergeInto: -1, tm: Infinity, absorbed: [],
    };
  });
  const TM = opts.mergeTime ?? 0.28;

  // ---- vị trí / thể tích "riêng" (chưa xét hợp) — dùng cho dò lịch hợp
  const ownV = (d, t) => (t < d.t0 ? 0 : d.volume[0] + (d.volume[1] - d.volume[0]) * smoothstep(d.grow[0], d.grow[1], t));
  const slideD = (sl, t) => { if (!sl || t <= sl.t) return 0; const tau = t - sl.t; return sl.v * (tau - sl.T * (1 - Math.exp(-tau / sl.T))); };
  // trạng thái đầy đủ (đã xét hợp) tại t: [{ c:[u,v], V, cap, slideFrom, sliding, speed }]
  function stateAt(t) {
    const st = items.map((d) => ({ d, c: d.at.slice(), V: ownV(d, t), dir: d.dir, from: null, speed: 0 }));
    // trượt riêng
    for (const s of st) {
      const sl = s.d.slide; if (!sl) continue;
      const D = slideD(sl, t);
      if (D > 0) { s.c = [s.d.at[0] + sl.dir[0] * D, s.d.at[1] + sl.dir[1] * D]; s.from = s.d.at.slice(); s.speed = sl.v * (1 - Math.exp(-(t - sl.t) / sl.T)); s.vmax = sl.v; s.dir = sl.dir; }
    }
    // hợp: theo thứ tự thời điểm chạm (đã dò ở setup)
    for (const d of mergeOrder) {
      const b = st[d.i], a = st[d.mergeInto];
      if (t < d.tm) continue;
      const k = smoothstep(0, 1, (t - d.tm) / TM);
      const Vb = b.V, Va = a.V, w = Vb / Math.max(Va + Vb, 1e-12);
      const cm = [a.c[0] + (b.c[0] - a.c[0]) * w, a.c[1] + (b.c[1] - a.c[1]) * w];   // trọng tâm thể tích
      // sau khi hợp, giọt gộp đi theo trượt kế thừa (nếu b đang trượt khi chạm)
      const post = d.post;
      let shift = [0, 0];
      if (post) { const D = slideD(post, t); shift = [post.dir[0] * D, post.dir[1] * D]; if (D > 0) { a.speed = post.v * (1 - Math.exp(-(t - post.t) / post.T)); a.vmax = post.v; a.dir = post.dir; } }
      a.c = [a.c[0] + (cm[0] - a.c[0]) * k + shift[0], a.c[1] + (cm[1] - a.c[1]) * k + shift[1]];
      b.c = [b.c[0] + (a.c[0] - b.c[0]) * k, b.c[1] + (a.c[1] - b.c[1]) * k];
      a.V = Va + Vb * k; b.V = Vb * (1 - k);
      if (post && t > post.t) a.trail = { from: d.postFrom, to: a.c.slice(), a0: post.a0, hRef: post.hRef };
    }
    for (const s of st) {
      s.cap = capOf(s.V, s.d.theta);
      if (s.from && !s.trail) { const c0 = capOf(ownV(s.d, s.d.slide.t), s.d.theta); s.trail = { from: s.from, to: s.c.slice(), a0: c0.a || s.cap.a, hRef: c0.h || s.cap.h }; }
    }
    return st;
  }

  // ---- dò lịch hợp (setup, bảng tra): cặp cùng loại chạm chân lần đầu → b (nhỏ hơn hoặc đang trượt) nhập vào a
  const mergeOrder = [];
  {
    const dt = 1 / 240;
    for (let t = 0; t <= dur + 1e-9; t += dt) {
      const st = stateAt(t);
      for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
        const A = st[i], B = st[j];
        if (A.d.kind !== B.d.kind || A.d.mergeInto >= 0 || B.d.mergeInto >= 0 || A.V <= 0 || B.V <= 0) continue;
        const dist = Math.hypot(A.c[0] - B.c[0], A.c[1] - B.c[1]);
        if (dist < (A.cap.a + B.cap.a) * 0.97) {
          // b = giọt đang trượt (đâm vào) hoặc giọt nhỏ hơn
          let a = A, b = B;
          if ((A.speed > B.speed) || (A.speed === B.speed && A.V < B.V)) { a = B; b = A; }
          b.d.mergeInto = a.d.i; b.d.tm = t; a.d.absorbed.push(b.d.i);
          if (b.speed > 0) {           // động lượng: giọt gộp trượt tiếp chậm hơn
            const v = b.d.slide.v * 0.45 * (b.V / (a.V + b.V));   // động lượng chia cho khối gộp + ma sát chân
            b.d.post = null;
            a.d.mergePost = { t: t + TM * 0.6, v: Math.max(v, 0.18 * b.d.slide.v), T: 0.3, dir: b.dir, a0: capOf(a.V + b.V, a.d.theta).a, hRef: capOf(a.V + b.V, a.d.theta).h };
          } else if (a.d.slide && a.speed > 0) {
            a.d.mergePost = null;
          }
          b.d.post = a.d.mergePost || null;
          b.d.postFrom = [a.c[0] + (b.c[0] - a.c[0]) * (b.V / (a.V + b.V)), a.c[1] + (b.c[1] - a.c[1]) * (b.V / (a.V + b.V))];
          mergeOrder.push(b.d);
        }
      }
    }
  }

  // ---- độ cao trường tại (u, v) cho một loại
  const trailK = opts.trail ?? 1;
  function fieldAt(st, kind, u, v, hmax) {
    let H = -1e9, rim = 0, trail = 0, any = false;
    for (const s of st) {
      if (s.d.kind !== kind || s.V <= 1e-12 || s.cap.a <= 0) continue;
      const { a, h, R } = s.cap;
      let du = u - s.c[0], dv = v - s.c[1];
      if (s.speed > 0) {               // chân kéo dài về phía sau khi trượt, đầu hơi phình
        const al = du * s.dir[0] + dv * s.dir[1], pe = -du * s.dir[1] + dv * s.dir[0];
        const e = clamp(s.speed / Math.max(s.vmax || 1, 1e-6), 0, 1) * 0.45;
        const ka = al < 0 ? 1 / (1 + e) : 1 / (1 - 0.12 * e);
        du = al * ka; dv = pe * (1 + 0.1 * e);
      }
      const d = Math.hypot(du, dv);
      const g = d < R ? Math.sqrt(R * R - d * d) - (R - h) : -(R - h) - (d - R);
      H = any ? smax(H, g, 0.55 * Math.min(h, a)) : g; any = true;
      rim = Math.max(rim, h * 0.025 * (1 - smoothstep(a, a * 1.08, d)));
    }
    for (const s of st) {               // vệt ướt sau giọt trượt (còn lại cả khi giọt đã nhập vào giọt khác)
      const tr = s.trail;
      if (s.d.kind === kind && tr && trailK > 0) {
        const ex = tr.to[0] - tr.from[0], ez = tr.to[1] - tr.from[1], L2 = ex * ex + ez * ez;
        if (L2 > 1e-10) {
          const lam = clamp(((u - tr.from[0]) * ex + (v - tr.from[1]) * ez) / L2, 0, 1);
          const px = tr.from[0] + ex * lam - u, pz = tr.from[1] + ez * lam - v, ds = Math.hypot(px, pz);
          const w = 0.72 * tr.a0 * (0.75 + 0.25 * lam);
          if (ds < w) trail = Math.max(trail, trailK * tr.hRef * 0.075 * (0.45 + 0.55 * lam) * (1 - (ds / w) * (ds / w)));
        }
      }
    }
    if (!any) return { H: trail, thin: 0.6 };
    const kf = 0.2 * hmax;
    const Hm = H > -kf ? smax(H, 0, kf) : 0;      // mặt khum lõm ở chân, tiếp tuyến mặt đỡ
    const Ht = Math.max(Hm, rim, trail);
    // viền ướt quanh chân: màng rất mỏng, trong (không thành vành màu đậm kiểu trứng ốp); vệt: bán trong
    return { H: Ht, thin: Hm >= Math.max(rim, trail) ? clamp(1 - Hm / (0.4 * hmax), 0, 1) : rim >= trail ? 0.97 : 0.6 };
  }

  // ---- lưới theo loại: chỉ phủ vùng giọt đi qua (dò ở setup)
  const group = new THREE.Group(); group.name = name + '_nhom';
  const kinds = [...new Set(items.map((d) => d.kind))];
  const meshes = [], byKind = {}, ownSoft = [];
  const pad = 1.45;
  for (const kind of kinds) {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, amax = 0;
    for (let t = 0; t <= dur + 1e-9; t += 1 / 30) {
      for (const s of stateAt(t)) {
        if (s.d.kind !== kind || s.V <= 0) continue;
        const r = s.cap.a * pad * (1 + (s.speed > 0 ? 0.5 : 0));
        amax = Math.max(amax, s.cap.a);
        u0 = Math.min(u0, s.c[0] - r); u1 = Math.max(u1, s.c[0] + r); v0 = Math.min(v0, s.c[1] - r); v1 = Math.max(v1, s.c[1] + r);
      }
    }
    if (!(amax > 0)) continue;
    const step = opts.res ? 1 / opts.res : amax / 22;
    const nu = clamp(Math.ceil((u1 - u0) / step), 16, 420), nv = clamp(Math.ceil((v1 - v0) / step), 16, 420);
    const n = (nu + 1) * (nv + 1);
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), soft = new Float32Array(n * 2), hA = new Float32Array(n), uvA = new Float32Array(n * 2);
    const idx = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * (nu + 1) + i; uvA[k * 2] = i / nu; uvA[k * 2 + 1] = j / nv; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
    g.setAttribute('aSoft', new THREE.BufferAttribute(soft, 2));
    g.setAttribute('aDrH', new THREE.BufferAttribute(hA, 1));
    g.setIndex(idx);
    // vật liệu
    let mat = opts.materials && opts.materials[kind];
    if (!mat) {
      if (kind === 'water') mat = liquidMaterial(ctx, { mode: 'thick', source: 'B', absorb: [0.5, 0.1, 0.08], behind: 0.05 * amax / 0.3 });
      else if (kind === 'pus' && opts.soft) { mat = pusCream(ctx); ownSoft.push(mat); }
      else if (opts.soft && opts.soft[kind]) mat = kind === 'blood' ? opts.soft.blood({ fresh: 1 }) : opts.soft[kind]();
      else mat = new THREE.MeshPhysicalMaterial({ color: kind === 'blood' ? '#7A0A0E' : '#D8B070', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03 });
    }
    if (kind === 'water') setLiquidAttr(g, new Float32Array(n).fill(amax), 0);
    const cut = opts.cut ?? amax * 0.0035;
    cutFilter(mat, cut);
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `${name}_${kind}`; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.camIgnore = true;
    if (kind === 'water') registerLiquid(ctx, mesh, 'over');
    group.add(mesh); meshes.push(mesh);
    byKind[kind] = { mesh, g, pos, nor, soft, hA, nu, nv, u0, u1, v0, v1, kind };
  }

  const P = new THREE.Vector3(), N = new THREE.Vector3(), lift = opts.lift ?? 0;
  let cache = { t: NaN, st: null };
  function update(t) {
    const st = stateAt(t);
    cache = { t, st };
    if (ownSoft.length) setSoftTime(ownSoft, t);
    for (const kind of Object.keys(byKind)) {
      const K = byKind[kind], { nu, nv, pos, nor, soft, hA } = K;
      const hmax = st.reduce((m, s) => (s.d.kind === kind ? Math.max(m, s.cap.h) : m), 1e-9);
      for (let j = 0; j <= nv; j++) {
        const v = K.v0 + ((K.v1 - K.v0) * j) / nv;
        for (let i = 0; i <= nu; i++) {
          const u = K.u0 + ((K.u1 - K.u0) * i) / nu, k = j * (nu + 1) + i;
          const f = fieldAt(st, kind, u, v, hmax);
          S.at(u, v, P); S.normal(u, v, N);
          const hh = f.H + lift;
          pos[k * 3] = P.x + N.x * hh; pos[k * 3 + 1] = P.y + N.y * hh; pos[k * 3 + 2] = P.z + N.z * hh;
          hA[k] = f.H; soft[k * 2] = f.thin; soft[k * 2 + 1] = 0;
        }
      }
      // pháp tuyến từ lưới (sai phân trung tâm), cùng phía pháp tuyến mặt đỡ
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const k = j * (nu + 1) + i;
        const iL = Math.max(i - 1, 0), iR = Math.min(i + 1, nu), jD = Math.max(j - 1, 0), jU = Math.min(j + 1, nv);
        const a = (j * (nu + 1) + iR) * 3, b = (j * (nu + 1) + iL) * 3, c = (jU * (nu + 1) + i) * 3, d = (jD * (nu + 1) + i) * 3;
        const ux = pos[a] - pos[b], uy = pos[a + 1] - pos[b + 1], uz = pos[a + 2] - pos[b + 2];
        const vx = pos[c] - pos[d], vy = pos[c + 1] - pos[d + 1], vz = pos[c + 2] - pos[d + 2];
        let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
        const l = Math.hypot(nx, ny, nz) || 1;
        nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      }
      const g = K.g;
      g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.aSoft.needsUpdate = true; g.attributes.aDrH.needsUpdate = true;
      g.computeBoundingSphere(); g.computeBoundingBox();   // khối bao luôn theo khung hiện tại (look đo vùng chủ thể từ vật đổ bóng)
    }
  }

  function anchors(t) {
    const st = cache.t === t ? cache.st : stateAt(t), out = {};
    for (const s of st) {
      if (s.V <= 1e-12 || s.d.mergeInto >= 0 && t > s.d.tm + TM) continue;
      S.at(s.c[0], s.c[1], P); S.normal(s.c[0], s.c[1], N);
      out[s.d.name] = [P.x + N.x * s.cap.h, P.y + N.y * s.cap.h, P.z + N.z * s.cap.h];
    }
    return out;
  }
  return {
    group, meshes, items, update, stateAt, anchors, mergeOrder: mergeOrder.map((d) => ({ b: d.name, a: items[d.mergeInto].name, t: d.tm })),
    physics: () => meshes.map((m) => ({ name: m.name, role: 'liquid', support: 'fixed' })),
  };
}

// loại đỉnh mỏng hơn ngưỡng (không z-fight với mặt đỡ). Bọc onBeforeCompile sẵn có (vật liệu M7 / M8).
function cutFilter(mat, cut) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  const U = { uDrCut: { value: cut } };
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float aDrH; varying float vDrH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vDrH = aDrH;');
    sh.fragmentShader = 'varying float vDrH; uniform float uDrCut;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vDrH < uDrCut) discard;');
  };
  mat.customProgramCacheKey = () => prevKey() + '|drcut';
  mat.needsUpdate = true;
  return mat;
}

// ---------------------------------------------------------------------------------------------
// Dòng rót
// ---------------------------------------------------------------------------------------------
/**
 * stream(ctx, { from, vel, radius, t0, t1, end, gravity, ripple, material, absorb, name, rings, sides })
 *  from [x,y,z] miệng vòi, vel [vx,vy,vz] vận tốc ra (đv/s), radius bán kính ở vòi, [t0, t1] thời gian mở vòi,
 *  end: số hoặc (t) → độ cao mặt hứng (dòng dừng ở đó), gravity: g theo đv/s² (mặc định 9,80665 / metersPerUnit),
 *  ripple: biên độ gợn varicose (0..0,3), material: vật liệu sẵn (mặc định nước liquidMaterial 'thick').
 * Trả: { mesh, update(t), impactAt(t) → [x,y,z] | null, flow (đv³/s), volumeAt(t) (đã rót tới mặt hứng), physics() }
 */
export function stream(ctx, o = {}) {
  const from = new THREE.Vector3(...(o.from || [0, 0.2, 0])), vel = new THREE.Vector3(...(o.vel || [0.3, 0, 0]));
  const g = o.gravity ?? G / (o.metersPerUnit ?? 1), gv = new THREE.Vector3(0, -g, 0);
  const r0 = o.radius ?? 0.002, t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, amp = o.ripple ?? 0.12, name = o.name || 'dong_rot';
  const NS = o.rings ?? 120, NR = o.sides ?? 18;
  const v0 = vel.length(), endF = typeof o.end === 'function' ? o.end : () => (o.end ?? 0);
  const B = new THREE.Vector3().crossVectors(vel, gv); if (B.lengthSq() < 1e-12) B.set(1, 0, 0); B.normalize();
  const freq = v0 / (9.02 * r0), phi = (o.seed ?? 1) * 1.7;
  const flow = Math.PI * r0 * r0 * v0;
  const hitAge = (yEnd) => { const vy = vel.y, d = from.y - yEnd; if (d <= 0) return 0; return (vy + Math.sqrt(vy * vy + 2 * g * d)) / g; };

  const n = NS * (NR + 1) + 2 * (NR + 1);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rad = new Float32Array(n);
  const idx = [];
  for (let i = 0; i < NS - 1; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + 1, c = a + NR + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setIndex(idx);
  setLiquidAttr(geo, rad, 0);
  const mat = o.material || liquidMaterial(ctx, { mode: 'thick', source: 'B', absorb: o.absorb || [0.5, 0.1, 0.08], behind: o.behind ?? 0.04, radius: r0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.camIgnore = true;
  if (!o.material) registerLiquid(ctx, mesh, 'over');

  const C = new THREE.Vector3(), T = new THREE.Vector3(), Nn = new THREE.Vector3(), V = new THREE.Vector3();
  function ages(t) {
    const aHit = hitAge(endF(t));
    return [Math.max(0, t - t1), Math.min(t - t0, aHit)];
  }
  function update(t) {
    const [aMin, aMax] = ages(t);
    if (!(aMax > aMin + 1e-5) || t < t0) { mesh.visible = false; return; }
    mesh.visible = true;
    const span = aMax - aMin;
    for (let i = 0; i < NS; i++) {
      const s = i / (NS - 1), a = aMin + span * s;
      C.copy(from).addScaledVector(vel, a).addScaledVector(gv, 0.5 * a * a);
      V.copy(vel).addScaledVector(gv, a); const sp = V.length(); T.copy(V).normalize();
      Nn.crossVectors(B, T).normalize();
      // bán kính: liên tục × gợn varicose (gắn theo gói, lớn dần theo tuổi) × bo đầu / đuôi
      const tr = t - a;                                   // thời điểm gói rời vòi
      const grow = Math.min(1, a / 0.12);
      let r = r0 * Math.sqrt(v0 / Math.max(sp, 1e-6)) * (1 + amp * grow * grow * Math.sin(6.2831853 * freq * tr + phi) + 0.35 * amp * grow * Math.sin(6.2831853 * freq * 2.13 * tr + 2.1 * phi));
      const Lf = (aMax - a) * sp, Lb = (a - aMin) * sp;
      if (t < t1 + 1e-6 && a > aMax - 1e-9) r *= 0.999;
      const capF = Math.min(Lf / Math.max(r, 1e-6), 1), capB = aMin > 0 ? Math.min(Lb / Math.max(r, 1e-6), 1) : 1;
      r *= Math.sqrt(Math.max(0, 1 - (1 - capF) * (1 - capF))) * Math.sqrt(Math.max(0, 1 - (1 - capB) * (1 - capB)));
      if (aMin === 0 && i === 0) r = r0;                   // miệng vòi
      for (let j = 0; j <= NR; j++) {
        const th = (j / NR) * Math.PI * 2, cx = Math.cos(th), sx = Math.sin(th);
        const k = i * (NR + 1) + j;
        const nx = Nn.x * cx + B.x * sx, ny = Nn.y * cx + B.y * sx, nz = Nn.z * cx + B.z * sx;
        pos[k * 3] = C.x + nx * r; pos[k * 3 + 1] = C.y + ny * r; pos[k * 3 + 2] = C.z + nz * r;
        nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
        rad[k] = Math.max(r, r0 * 0.2);
      }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.attributes.aLqR.needsUpdate = true;
    geo.computeBoundingSphere();
  }
  /** điểm chạm mặt hứng tại t (null nếu dòng chưa tới / đã hết) */
  function impactAt(t) {
    const [aMin, aMax] = ages(t), aHit = hitAge(endF(t));
    if (t < t0 || aMax < aHit - 1e-6 || aMin >= aHit) return null;
    return from.clone().addScaledVector(vel, aHit).addScaledVector(gv, 0.5 * aHit * aHit).toArray();
  }
  /** thể tích đã chạm mặt hứng tới t (đv³) — dùng cho inflow của container (bảo toàn thể tích) */
  function volumeAt(t) {
    const aHit = hitAge(endF(t));
    const a = clamp(t - aHit, t0, t1) - t0;   // các gói rời vòi trước t − aHit đã tới mặt hứng
    return Math.max(0, a) * flow;
  }
  return { mesh, update, impactAt, volumeAt, flow, physics: () => [{ name, role: 'liquid', support: 'none' }] };
}
