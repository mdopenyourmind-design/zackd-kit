// spacing.js — khoảng trắng giữa từ dùng chung cho phụ đề (text.js) và tiêu đề (graphics.js). Thuần, tất định.
//
// Nguyên tắc (sửa lỗi "EineRieseninsel?" 12/2026): khoảng trắng người xem THẤY là khoảng giữa hai mép MỰC (gồm viền chữ,
// bóng cứng, mép khối từ khóa), không phải khoảng giữa hai hộp advance của glyph. Chữ viền 7u + bóng cứng +4u ăn mất
// 7 + 7 + 4 = 18 px của khoảng 0,3 em (23 px ở 78 px) → còn ≈ 5 px, từ đang phóng lò xo 1,07 ăn nốt → dính từ.
// Từ nay: khoảng mực giữa hai từ = G = bề rộng dấu cách thật của font đang dùng, kẹp trong [0,25; 0,30] em;
// khoảng giữa hai hộp advance = phần mực thừa bên phải từ trước (eR) + G + phần mực thừa bên trái từ sau (eL).
// Khi một từ phóng (lò xo / khối bật), từng khung xếp lại dòng với bề rộng đã phóng → G giữ nguyên (xem reflow()).

export const WORD_GAP_EM = [0.25, 0.30];

// G (px) từ bề rộng dấu cách đo được (px) và cỡ chữ fs (px)
export const wordGap = (spaceW, fs) => Math.min(WORD_GAP_EM[1] * fs, Math.max(WORD_GAP_EM[0] * fs, Number(spaceW) || 0));

// Bề rộng tĩnh của một dòng nhóm từ: Σ w + Σ (eR_i + G + eL_{i+1}).  gs: [{ w, eL, eR }]
export function lineAdvance(gs, G) {
  let s = 0;
  for (let i = 0; i < gs.length; i++) { s += gs[i].w; if (i + 1 < gs.length) s += gs[i].eR + G + gs[i + 1].eL; }
  return s;
}

// Xếp dòng theo tỉ lệ từng nhóm L_i (≥ 1 khi đang phóng): trả tâm x của từng nhóm (gốc = tâm dòng) và bề rộng.
// Tỉ lệ < 1 (khối bật từ 0,84) được kẹp về 1 để dòng không co giật vào trong; khoảng mực không bao giờ nhỏ hơn G.
export function reflow(gs, G, L) {
  const k = gs.map((_, i) => Math.max(1, L ? L[i] ?? 1 : 1));
  let total = 0;
  for (let i = 0; i < gs.length; i++) { total += gs[i].w * k[i]; if (i + 1 < gs.length) total += gs[i].eR * k[i] + G + gs[i + 1].eL * k[i + 1]; }
  const xs = []; let X = -total / 2;
  for (let i = 0; i < gs.length; i++) { xs.push(X + gs[i].w * k[i] / 2); X += gs[i].w * k[i]; if (i + 1 < gs.length) X += gs[i].eR * k[i] + G + gs[i + 1].eL * k[i + 1]; }
  return { xs, total };
}

// Phần dòng dài thêm lớn nhất khi phóng: hai nhóm liền nhau có thể cùng phóng (từ trước đang tắt dần + từ đang đọc).
// grow_i = (Lmax_i − 1)·(w_i + eL_i + eR_i)
export function reflowMargin(gs, Lmax) {
  const g = gs.map((gp, i) => Math.max(0, (Lmax[i] ?? 1) - 1) * (gp.w + gp.eL + gp.eR));
  let m = 0;
  for (let i = 0; i < g.length; i++) m = Math.max(m, g[i] + (i + 1 < g.length ? g[i + 1] : 0));
  return m;
}

export default { WORD_GAP_EM, wordGap, lineAdvance, reflow, reflowMargin };
