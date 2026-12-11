// splinters / section — cảnh mặt cắt CHUNG (khung tạm cho shot chưa dựng + nền để thử tài sản). Thế giới theo giờ phim (common.js).
//   params.t0 = giây phim đầu shot (tool sinh); params.camera = cú máy M5; params.anchors = danh sách anchor trả ra (mặc định splinter_tip)
import { filmT, setupSection, SECTION_CONFIG } from './common.js';

export const id = 'splinters_section';
export const duration = 3;
export const config = SECTION_CONFIG({ fStop: 9 });

export async function setup(ctx) { await setupSection(ctx); }

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T);
  s.focusPoint.copy(s.sec.focusAt(T));
}

export function anchors(t, ctx) {
  const a = ctx.state.sec.anchors(filmT(ctx, t)), sel = ctx.params.anchors || ['splinter_tip'];
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}

export function dispose(ctx) { ctx.state.soft?.dispose(); }
