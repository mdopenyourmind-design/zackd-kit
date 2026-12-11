// s04_kapillaren — S04 `kapillaren` · BEATS.s04 – BEATS.s05 (9,35–13,63; 4,28 s) · câu 3 nửa sau · lead Opus. KE_HOACH 4/S04 + DUYET mục 4/S04.
// Mặt cắt cơ (createMuscleSection). Nhịp a: ô 1 mm² tâm (540, 800), ngoặc góc + ngoài ô tối 35 % xong trước 10,0 s rồi giữ; 350 chấm mao mạch
// bật theo sóng từ tâm (BEATS.hunderte − 0,30 → + 0,60). Nhịp b: máy đẩy × 2,2 vào (2,2; −1,5) (12,25–12,75), mao mạch thu 0,060 → 0,035,
// `capDim` 0 → 1, sợi tóc trượt từ trái vào (12,35–12,75), mao mạch chính duỗi ra (12,45–13,0). Vào: dissolve từ S03. Ra: dip xanh sang S05.
import { clamp } from '../../core/util.js';
import { BEATS, LOOK, filmT, ss, sm, guardScene, createMuscleSection } from './common.js';

export const id = 'bv_kapillaren';
export const duration = 4.28;
const SQ = { center: [0, 0, 0], size: [10, 10, 0.2] };
const camera = (ctx) => {
  const t0 = ctx.params?.t0 ?? BEATS.s04, L = (x) => x - t0, d = ctx.entry?.dur ?? duration;
  return {
    subject: { ...SQ }, analyticAnchors: true, near: 0.5, far: 400,
    shots: [
      // vào: cú đẩy nối đà S03 (DUYET_NHAP_1 mục 8) fillW 0,60 → 0,66 trong 9,35–9,75 (ease-out)
      { t0: 0, t1: L(9.75), preset: 'custom', target: [0, 0, 0], from: { fillW: 0.60, azim: 0, elev: 0, frameY: 800 }, to: { fillW: 0.66, azim: 0.4, elev: 0.3, frameY: 800 },
        ease: 'outSine', fStop: 9, focus: 'target' },
      // nhịp a: push_macro nhẹ — ô rộng 713 → 760 px
      { t1: L(12.15), preset: 'custom', target: [0, 0, 0], to: { fillW: 0.704, azim: 3, elev: 2, frameY: 800 },
        ease: 'inOutSine', fStop: 9, focus: 'target' },
      // nhịp b: đẩy × 2,2 vào vùng tóc + mao mạch chính (cửa sổ 12,15–12,85: shot 0,5 s cho cửa sổ hòa 0,15 s → giật 537 > 400 ở hai điểm nối)
      // (đích đổi bằng cửa sổ hòa C¹ ở điểm nối — đổi đích bằng to.target trong shot ngắn làm phần ngoại suy của cửa sổ hòa vọt lố)
      { t1: L(12.85), preset: 'custom', target: [2.2, -1.5, 0.35], to: { fillW: 1.55, azim: 10, elev: 6, frameY: 800 }, ease: 'inOutSine', fStop: 9, focus: 'target', limits: { log: 3.5, ang: 40 } },
      { t1: d, preset: 'custom', target: [2.2, -1.5, 0.35], to: { fillW: 1.6, azim: 10, elev: 6, frameY: 800 }, ease: 'inOutSine', fStop: 9, focus: 'target' },
    ],
  };
};
// không sàn: sàn phông ở y = 0 cắt ngang mặt cắt (nằm trong mặt phẳng xy) và che nửa dưới khung khi máy nghiêng xuống
export const config = { ...LOOK('muscle', { look: { backdrop: { floor: false } } }), camera };

export async function setup(ctx) {
  const s = ctx.state;
  s.mus = await createMuscleSection(ctx); ctx.scene.add(s.mus.group);
  // nhìn thẳng mặt cắt: nắp trước của hông sợi (z = 0) tranh depth với mặt sợi (z = +0,002) → đẩy hông lùi trong depth (vật liệu riêng của bản dựng này)
  const side = s.mus.group.getObjectByName('soi_co_hong'); if (side) { side.material.polygonOffset = true; side.material.polygonOffsetFactor = 4; side.material.polygonOffsetUnits = 4; }
  s.stats = {};
  guardScene(ctx);
}
function stateAt(T) {
  return {
    dim: ss(BEATS.s04 + 0.05, BEATS.s04 + 0.55, T),
    brackets: ss(BEATS.s04 + 0.10, BEATS.s04 + 0.35, T),
    bracketAlpha: 1 - ss(12.15, 12.55, T),   // DUYET_NHAP_1 mục 2: ngoặc góc mờ hẳn khi vào nhịp b
    pop: [BEATS.hunderte - 0.30, BEATS.hunderte + 0.60],
    capR: 0.075 - 0.030 * ss(12.25, 12.75, T),   // DUYET_NHAP_1 mục 1: 0,075 → 0,045
    capDim: ss(12.25, 12.75, T),
    hair: 1 - Math.pow(1 - clamp((T - 12.35) / 0.40), 3),   // ease-out
    main: sm(clamp((T - 12.45) / 0.55)),
  };
}
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t), st = stateAt(T);
  s.mus.update(T, st);
  s.stats = { T: +T.toFixed(3), capsIn: s.mus.capsIn, fibersIn: s.mus.fibersIn, capR: +st.capR.toFixed(3), hair: +st.hair.toFixed(2), main: +st.main.toFixed(2) };
}
export function anchors(t, ctx) {
  const T = filmT(ctx, t), a = ctx.state.mus.anchors();
  if (T < 12.15) return { square_center: a.square_center, square_tl: a.square_tl };
  return T >= 12.75 ? { hair: a.hair, capillary_main: a.capillary_main } : { capillary_main: a.capillary_main };
}
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
