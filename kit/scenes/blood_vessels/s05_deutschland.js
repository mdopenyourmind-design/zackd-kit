// s05_deutschland.js — S05 `turm` (BEATS.s05–s06, câu 4 „Berliner Fernsehturm … spulen alles ab") + S06 `autobahn` (BEATS.s06–s07, câu 5 „Nach 13.200 Kilometern
// … alle Autobahnen"): MỘT file, hai mục timeline. Cùng thế giới = createGermanyMap (common.js: tấm Đức, Alpen, mạng Autobahn, Fernsehturm, cuộn chỉ);
// mọi thứ là hàm thuần của giờ phim T nên hai instance khớp nhau ở ranh S05/S06. Instance nào là S05 / S06 do ctx.params.t0 (≥ BEATS.s06 → S06).
// Mốc BEATS: spulen (cuộn chỉ bắt đầu quay, sợi rời cuộn quấn chân tháp), nach (g bắt đầu 0 → 1), autobahnen (+0,25: g = 1, thẻ chốt F06, loé mạng),
// hinterDir (một đầu sợi từ Kiefersfelden xuống Alpen), s07 (ranh ra, whipOut down).
// Cú máy S05: orbit_small quanh tháp (fill 0,44 → 0,46, azim −18 → +6, elev 12 → 14) rồi pull_scale tới cả nước Đức (fillW 0,66, elev 64, frameY 930).
// Cú máy S06: orbit_small chậm (fillW 0,66 → 0,69, azim +6 → −6, elev 64 → 60, frameY 930) · hook_snap nhẹ +6 % trong 0,3 s tại autobahnen ·
// đích trượt về Kiefersfelden (elev → 48, frameY 1080) cho Alpen dựng lên y 1000–1170 · whipOut down.
// Thẻ „Autobahnen" (createKmCounter, right 918, top 292) = map.kmAt(g(T)) (khớp hình); g(T): 85 % đầu tốc độ đều theo chiều dài phủ, cuối ease-out.
// params.de (tuỳ chọn): { counter (true) }. Anchors: map.anchors() + thread_tip.
import * as THREE from 'three';
import { BEATS, LOOK, filmT, sm, loadFacts, factValue, guardScene, createGermanyMap, createThread, createKmCounter, mapXZ, BERLIN, AUTOBAHN_NODES } from './common.js';
import { frameDist } from '../../camera/rig.js';

export const id = 'bv_deutschland';
export const duration = 2.84;

const [BX, BZ] = mapXZ(BERLIN.lat, BERLIN.lon);
const GC_ = mapXZ(51.16, 10.45);                                   // tâm nước Đức (khớp map.anchors().germany_center)
const MAPSUBJ = { center: [GC_[0], 0.05, GC_[1]], size: [6.4, 0.1, 8.7] };
const TOWER_BOX = { center: [BX + 0.14, 0.51, BZ + 0.09], size: [0.52, 0.9, 0.42] };
const TOWER_BALL = [BX, 0.06 + 0.56, BZ];
const KIEF = mapXZ(...AUTOBAHN_NODES.Kiefersfelden), ALPS_FOOT = mapXZ(47.6, 11.8);
const PULL0 = BEATS.spulen - 0.2;                                 // bắt đầu cú kéo ra cả nước Đức (giờ phim)
const LOCK = BEATS.autobahnen + 0.25;                              // g = 1, thẻ chốt
const ELEV_IN = 14, AZIM_IN = 6, FILL_IN = 0.46;
// P6 lead (DUYET_NHAP_1 mục 4): tư thế bản đồ S05 cuối = S06 thu nhỏ và dời tâm khung lên → Alpen ra khỏi vùng chết dưới, phụ đề không đè Alpen / đầu sợi.
// Duyệt ghi 0,92 / −35 px; đo thực: Kiefersfelden ≤ y 1160 từ 19,8 s cần 0,86 / −108 px; cú cuối frameY 1080 → 1060 (mép trên tấm Đức vẫn ≥ 24 px dưới đáy thẻ km)
const K6 = 0.86, FW = 0.66 * K6, FY = 930 - 108;

const boxMM = (b) => ({ min: b.center.map((c, i) => c - b.size[i] / 2), max: b.center.map((c, i) => c + b.size[i] / 2) });
const D_TOWER_END = () => frameDist(boxMM(TOWER_BOX), FILL_IN, { target: TOWER_BALL, azim: AZIM_IN, elev: ELEV_IN, fov: 30 });   // khoảng cách cuối orbit → đầu pull (liền mạch)
const isS06 = (ctx) => (ctx.params?.t0 ?? BEATS.s05) >= BEATS.s06 - 1e-3;

const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s05;
  if (!isS06(ctx)) {
    const end = ctx.entry?.dur ?? (BEATS.s06 - BEATS.s05), tp = PULL0 - t0;
    return { near: 0.4, far: 400, analyticAnchors: true,
      shots: [
        { t0: 0, t1: tp, preset: 'orbit_small', subject: TOWER_BOX, target: TOWER_BALL, from: { fill: 0.44, azim: -18, elev: 12, frameY: 650 }, to: { fill: FILL_IN, azim: AZIM_IN, elev: ELEV_IN }, fStop: 11 },
        { t0: tp, t1: end, preset: 'pull_scale', subject: MAPSUBJ, target: TOWER_BALL, from: { dist: D_TOWER_END(), frameY: 650 },
          to: { fillW: FW, elev: 64, azim: AZIM_IN, frameY: FY, target: [GC_[0], 0.05, GC_[1]] }, limits: false, fStop: 11 },
      ] };
  }
  const end = ctx.entry?.dur ?? (BEATS.s07 - BEATS.s06), ta = BEATS.autobahnen - t0, tb = ta + 0.3;
  return { near: 0.4, far: 400, subject: MAPSUBJ, analyticAnchors: true,
    shots: [
      { t0: 0, t1: ta, preset: 'orbit_small', target: [GC_[0], 0.05, GC_[1]], from: { fillW: FW, azim: AZIM_IN, elev: 64, frameY: FY }, to: { fillW: 0.69 * K6, azim: -6, elev: 60, frameY: FY }, fStop: 11 },
      { t0: ta, t1: tb, preset: 'custom', ease: 'outCubic', to: { fillW: 0.69 * K6 * 1.06, frameY: FY }, fStop: 11 },
      { t0: tb, t1: end, preset: 'custom', to: { target: [ALPS_FOOT[0], 0.1, ALPS_FOOT[1]], elev: 48, frameY: 1060 }, fStop: 11, whipOut: { dir: 'down', dur: 0.1, deg: 8 } },
    ] };
};
export const config = { ...LOOK('map'), camera };

export async function setup(ctx) {
  const s = ctx.state, P = ctx.params.de || {}, facts = await loadFacts(ctx);
  s.s06 = isS06(ctx);
  s.map = createGermanyMap(ctx); ctx.scene.add(s.map.group);
  const map = s.map, an = map.anchors(), spl = an.spool;
  // sợi rời cuộn: từ mặt khối chỉ (phía +z = hướng máy, để thấy đầu sợi thò ra) xuống nền, xoắn vào quấn chân tháp 1,1 vòng, nằm chờ ở nút Berlin
  const rt = 0.012, yG = 0.06 + rt, pts = [[spl.x, 0.23, spl.z + 0.15], [spl.x - 0.035, 0.13, spl.z + 0.205], [spl.x - 0.10, yG, spl.z + 0.23]];
  { const a0 = Math.atan2(pts[2][2] - BZ, pts[2][0] - BX), r0 = Math.hypot(pts[2][0] - BX, pts[2][2] - BZ);
    for (let k = 1; k <= 22; k++) { const u = k / 22, a = a0 + u * Math.PI * 2.2, r = r0 + (0.072 - r0) * Math.pow(u, 0.7); pts.push([BX + r * Math.cos(a), yG, BZ + r * Math.sin(a)]); } }
  s.loose = createThread(ctx, { points: pts, radius: rt, name: 'soi_cuon' }); ctx.scene.add(s.loose.group);
  s.p0 = 0.10 / s.loose.length;
  // đầu sợi thứ hai: Kiefersfelden → chân dãy Alpen (hinterDir)
  const kw = map.toWorldLL(AUTOBAHN_NODES.Kiefersfelden[0], AUTOBAHN_NODES.Kiefersfelden[1], 0.11);
  s.south = createThread(ctx, { points: [[kw.x, 0.11, kw.z], [kw.x - 0.02, 0.11, kw.z + 0.12], [ALPS_FOOT[0] - 0.02, 0.11, kw.z + 0.24], [ALPS_FOOT[0], 0.11, kw.z + 0.35]], radius: 0.05, name: 'soi_nam' }); ctx.scene.add(s.south.group);
  s.F06 = factValue(facts, 'F06');
  // g(T): tỉ lệ phủ F(u) tuyến tính 80 % đầu rồi hãm về 0 ở LOCK, đổi sang g bằng chia đôi trên map.coveredFrac
  const U1 = 0.8, C = 1 / (U1 + (1 - U1) / 2);
  s.fracOf = (T) => { const u = Math.max(0, Math.min(1, (T - BEATS.nach) / (LOCK - BEATS.nach))); return u < U1 ? C * u : C * (U1 + (u - U1) * (1 - (u - U1) / (2 * (1 - U1)))); };
  s.gOf = (T) => { const f = s.fracOf(T); if (f <= 0) return 0; if (f >= 1) return 1; let a = 0, b = 1; for (let i = 0; i < 28; i++) { const m = (a + b) / 2; if (map.coveredFrac(m) < f) a = m; else b = m; } return (a + b) / 2; };
  s.looseP = (T) => { const x = Math.max(0, Math.min(1, (T - BEATS.spulen) / 0.55)); return s.p0 + (1 - s.p0) * (1 - (1 - x) * (1 - x)); };   // rời cuộn nhanh rồi chậm lại ở chân tháp
  s.southP = (T) => sm((T - BEATS.hinterDir) / (BEATS.s07 - 0.12 - BEATS.hinterDir));
  const W_END = LOCK + 0.1, rampA = (T) => Math.max(0, Math.min(1, (T - BEATS.spulen) / 0.3)) * (1 - Math.max(0, Math.min(1, (T - W_END) / 0.3)));
  s.angleOf = (T) => { if (T <= BEATS.spulen) return 0; const n = Math.max(1, Math.ceil((T - BEATS.spulen) * 240)), h = (T - BEATS.spulen) / n; let a = 0; for (let i = 0; i < n; i++) a += 6 * rampA(BEATS.spulen + (i + 0.5) * h) * h; return a * Math.PI * 2; };
  s.counterOn = P.counter !== false;
  s.counter = createKmCounter(facts, { id: 'zaehler_autobahn', header: 'Autobahnen, ca.',   // P6 lead (DUYET_NHAP_1 mục 9): đồng kiểu thẻ S08/S10, bỏ tiền tố „≈"
    unit: 'km', from: 0, to: 'F06', widest: s.F06, right: 918, top: 296,   // top 296 (CONTRACT 292): lò xo chốt ×1,06 → mép trên 290 ≥ 288
    
    t0: BEATS.nach + 0.1, t1: BEATS.s07 - 0.12, lockAt: LOCK, valueAt: (T) => map.kmAt(s.gOf(T), facts) });
  guardScene(ctx);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), map = s.map, g = s.gOf(T), fr = s.fracOf(T), k = T - LOCK;
  map.setCover(g);
  map.setFlash(k >= 0 && k <= 0.3 ? Math.sin(Math.PI * k / 0.3) : 0);
  const pl = s.looseP(T);
  map.setSpool(1 - 0.3 * (pl - s.p0) / (1 - s.p0) - 0.7 * fr, s.angleOf(T));
  s.loose.setProgress(pl);
  s.south.setProgress(s.southP(T));
  s.g = g; s.tipNow = T >= BEATS.hinterDir ? s.south.tipPos : (T >= BEATS.nach ? new THREE.Vector3(BX, 0.11, BZ) : s.loose.tipPos);
}
// P6 lead (DUYET_NHAP_1 mục 5): S05 (cận tháp) chỉ neo tháp + cuộn; S06 chỉ neo bản đồ — neo nằm ngoài khung theo thiết kế không còn làm trượt cổng vùng an toàn
export function anchors(t, ctx) {
  const s = ctx.state, a = s.map.anchors();
  return filmT(ctx, t) < BEATS.s06 ? { tower_ball: a.tower_ball, tower_top: a.tower_top, spool: a.spool } : { germany_center: a.germany_center, kiefersfelden: a.kiefersfelden, alps: a.alps };
}
export function overlay(g, t, ctx) { if (ctx.state.counterOn) ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counterOn ? ctx.state.counter.boxes(filmT(ctx, t), ctx) : []; }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
