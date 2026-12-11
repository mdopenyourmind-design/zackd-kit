// thumb_c — Phương án C „Von selbst raus?": cảnh TĨNH. Khối da + dằm + buồng mủ của common.js ở giây phim T (sau khi đầu dằm chọc thủng vòm),
// máy nâng 24° nhìn xuống: nửa trên là mặt da có đầu dằm nhô + hạt mủ, nửa dưới là mặt cắt với buồng mủ vàng. Không nhíp, không bạch cầu, không mũi tên.
import { setupSection, SECTION_CONFIG } from '../common.js';

export const id = 'thumb_c';
export const duration = 1;
const T = 29.75;   // giây phim: đầu dằm đã nhô khỏi da, hạt mủ trào
const camera = (ctx) => ({ subject: ctx.state.sec?.subject, near: 0.02, far: 80, analyticAnchors: true,
  shots: [{ preset: 'custom', target: 'skin_entry', from: { fill: 0.6, elev: 24, azim: 0, frameY: 960 }, fStop: 14, focus: 'target' }] });
export const config = { ...SECTION_CONFIG({ fStop: 14 }), camera };

export async function setup(ctx) { await setupSection(ctx); ctx.state.sec.update(T); }
export function update(t, ctx) { const s = ctx.state; s.sec.update(T); s.focusPoint.copy(s.sec.anchors(T).skin_entry); }
export function anchors(t, ctx) { const a = ctx.state.sec.anchors(T); return { skin_entry: a.skin_entry }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
