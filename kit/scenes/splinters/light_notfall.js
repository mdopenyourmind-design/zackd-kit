// light_notfall.js — S04 `notfall` · câu 3 „Dann startet dein Körper das Notfallprogramm." (KE_HOACH_CHI_TIET mục 4, S04)
// Thế giới = createSection (common.js, giờ phim). BEATS.notfall: viêm 0 → 2,5 (đã nằm trong inflK của sec.update); riêng shot này thêm
// mạch gần mũi dằm giãn 1,0 → 1,25 và nhịp đập 1× → 2× trong 0,6 s (phaseWarp, hàm thuần của T).
// Cú máy: params.camera (push_macro fill 0,34 → 0,50, azim −9° → −4°, elev 11°, đích splinter_tip, frameY 880, f/9).
// Chữ do lead khai: phụ đề „~Notfallprogramm~"; alerts „Notfall" y 390, BEATS.notfall → +1,3 s. Anchor trả ra: splinter_tip.
import { filmT, setupSection, SECTION_CONFIG } from './common.js';
import { prepVessels, driveVessels, fixDupNames } from './light__shared.js';

export const id = 'splinters_notfall';
export const duration = 2.15;
const camera = (ctx) => ({ subject: ctx.state.sec ? ctx.state.sec.subject : undefined, near: 0.02, far: 80,
  shots: [{ preset: 'push_macro', target: 'splinter_tip', from: { fill: 0.34, azim: -9, elev: 11, frameY: 880 }, to: { fill: 0.5, azim: -4, elev: 11 }, fStop: 9 }] });
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

export async function setup(ctx) {
  fixDupNames(await setupSection(ctx));
  prepVessels(ctx.state);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T);
  driveVessels(s, T);
  s.focusPoint.copy(s.sec.focusAt(T));
}

export function anchors(t, ctx) { const a = ctx.state.sec.anchors(filmT(ctx, t)); return { splinter_tip: a.splinter_tip }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
