// light_falsch.js — S08 (tên hiển thị `nicht_nur`, file giữ `falsch`) · câu 6–7 „Eiter ist also nur Abfall?" / „Nicht nur!"
// (KE_HOACH_CHI_TIET mục 4, S08). Thế giới = createSection (giờ phim): ổ mủ xỉn glow 0,12 trước BEATS.nichtNur, bừng sáng 0,45 trong 0,3 s,
// dằm giật 0,016 u (splinterOut). Riêng shot này: exposure 0,92 → 1,0 trong 0,3 s tại nichtNur; bloom 0,35 → 0,45 (chỉ mủ + vòng sóng);
// vách buồng căng +6 % trong 0,2 s rồi về +3 %; 1 vòng sóng vàng (forceRing key #FDE047) từ đáy buồng, bám mặt cắt, cắt theo ranh trung bì.
// Cú máy: params.camera (orbit_small azim +14° → −10° tới BEATS.nichtNur rồi hook_snap +13 % trong 0,4 s; đích abscess, frameY 900, f/9).
// Chữ do lead khai: phụ đề „*Eiter* = Abfall?" (→ BEATS.nichtNur), titles „Nicht *nur!*" y 520 (nichtNur → +0,90, fact F07/F08, ẩn phụ đề).
// Anchor trả ra: abscess, splinter_tip. SFX: im 0,2 s trước nichtNur; impact + pop tại nichtNur.
// params.falsch (tuỳ chọn): { ring (true), tense (0,06) }.
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, keyed, ss, PAL } from './common.js';
import { fxFromData } from '../../fx/index.js';
import { prepVessels, driveVessels, fixDupNames } from './light__shared.js';

export const id = 'splinters_falsch';
export const duration = 2.51;
// subject = hộp quanh ổ mủ (ổ mủ nhỏ so với khối da: hộp chặt để ổ mủ chiếm trung tâm, dằm còn trong y 288–1440); nhịp: orbit tới nichtNur rồi hook_snap
const camera = (ctx) => {
  const sec = ctx.state.sec, P = ctx.params || {};
  const t0 = P.t0 ?? BEATS.eiter, hit = BEATS.nichtNur - t0, end = ctx.entry?.dur ?? 2.51;
  const c = sec ? sec.anchors(BEATS.eiter).abscess : null;
  return { subject: c ? { center: [c.x, c.y + 0.07, sec.block.Z1], size: [0.62, 0.56, 0.3] } : undefined, near: 0.02, far: 80,
    shots: [{ t0: 0, t1: hit, preset: 'orbit_small', target: 'abscess', from: { fill: 0.46, azim: 14, elev: 11, frameY: 900 }, to: { azim: -10 }, fStop: 9 },
            { t0: hit, t1: end, preset: 'hook_snap', target: 'abscess', fStop: 9 }] };
};
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

export async function setup(ctx) {
  const s = ctx.state, P = (ctx.params && ctx.params.falsch) || {};
  const sec = fixDupNames(await setupSection(ctx));
  prepVessels(s);
  if (sec.abscess?.mesh && !sec.abscess.mesh.layers.isEnabled(10)) ctx.look?.markBloom?.(sec.abscess.mesh);            // thân mủ nhận bloom (tạo trong setup)
  const N = BEATS.nichtNur, tense = P.tense ?? 0.06;
  s.wallK = keyed([{ t: N - 0.02, v: 1 }, { t: N + 0.12, v: 1 + tense }, { t: N + 0.34, v: 1 + tense * 0.5 }]);
  s.pusC0 = sec.abscess.material.color.clone();
  s.dullK = keyed([{ t: N - 0.05, v: 0.62 }, { t: N + 0.3, v: 1.0 }]);       // xỉn → sáng
  s.expK = keyed([{ t: N, v: 0.92 }, { t: N + 0.3, v: 1.0 }]);
  s.bloomK = keyed([{ t: N, v: 0.35 }, { t: N + 0.3, v: 0.45 }]);
  const a = sec.anchors(N), block = sec.block;
  const yTop = block.y('dermis', a.abscess.x, block.Z1), yBot = block.yBot('dermis', a.abscess.x, block.Z1);
  const bottom = a.abscess.clone().addScaledVector(sec.axis, -0.2); bottom.z = block.Z1 + 0.05;
  s.ringC = bottom;
  if (P.ring !== false) {
    const R = 0.5, life = 0.9;
    s.fx = fxFromData(ctx, [{ type: 'forceRing', id: 'vang', at: 'ringC', t0: N, radius: R, speed: (2.2 * R) / life, rings: 1, color: PAL.key, core: '#FFF8D0',
      normal: [0, 0, 1], bounds: { center: [0, (yTop + yBot) / 2, block.Z1 + 0.05], u: [1, 0, 0], halfU: (block.X1 - block.X0) / 2 - 0.02, halfV: (yTop - yBot) / 2 - 0.015, edge: 0.05 },
      width: 0.03, intensity: 4, bloom: 1.0, distort: 0, alpha: 1, seed: 5 }], { anchors: () => ({ ringC: s.ringC.toArray() }) });
  }
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), sec = s.sec;
  sec.update(T);
  driveVessels(s, T);
  const ab = sec.abscess;
  if (ab.wall) { const k = s.wallK(T); ab.wall.scale.multiplyScalar(k); }
  ab.material.color.copy(s.pusC0).multiplyScalar(s.dullK(T));
  ctx.postOverride = { exposure: s.expK(T), bloom: { strength: s.bloomK(T) } };
  if (s.fx) s.fx.update(T);
  s.focusPoint.copy(sec.focusAt(T));
}

export function anchors(t, ctx) {
  const a = ctx.state.sec.anchors(filmT(ctx, t)), sel = (ctx.params && ctx.params.anchors) || ['abscess', 'splinter_tip'];
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}
export function dispose(ctx) { ctx.state.fx?.dispose?.(); ctx.state.soft?.dispose(); }
