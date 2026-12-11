#!/usr/bin/env node
// qa_safe.mjs — kiểm chữ trên khung 1080×1920 (px khung chuẩn, tokens.SAFE):
//   1. VÙNG AN TOÀN: điểm neo chủ thể (KIT.anchorsAt) và hộp chữ không vào y < 288 / y > 1440; chữ ở nửa dưới (y > 960)
//      không vượt x 918 (cột nút phải; dây dẫn xét theo đoạn thẳng thật); sát mép trái x < 96 → cảnh báo.
//   2. TEXT_OVERLAP (LỖI): hai phần tử chữ khác nhau (hộp khai báo KIT.textBoxesAt, kể cả dây dẫn kiểu "leader" = đoạn thẳng
//      dày 6 px, chấm neo) giao nhau hoặc cách nhau < 12 px. Lấy mẫu mỗi --step giây + dày quanh lúc vào / ra của từng phần tử
//      (KIT.text.elements): khung đầu, +2, +5, +10 khung, và 10 / 5 / 2 / 1 khung trước lúc ra.
//   3. HỘP KHAI SAI (LỖI): điểm ảnh chữ thật (alpha lớp 2D > 24) nằm ngoài mọi hộp khai báo quá 4 px mà ở sát (≤ 24 px) một hộp
//      khai báo → hộp đó không bao trọn chữ. Cụm điểm ảnh xa mọi hộp = overlay chưa khai báo → cảnh báo (vẫn kiểm vùng an toàn).
//   node kit/tools/qa_safe.mjs <dự án> [--step 0.25] [--only id] [--port 8850] [--text-layout off] [--no-dense]
//   --text-layout off: mở trang với textLayout=0 (TẮT bộ xếp chỗ của M4) để chứng minh cổng bắt được chồng chữ.
// Trượt → thoát mã 6.
import { FPS, num, numOpt, parseArgs, portOpt, resolveProject, runMain, say, warn, writeReport } from './lib/common.mjs';
import { openKit } from './lib/session.mjs';
import { gap, shapeOfBox, interRect, seg as mkSeg, rect as mkRect } from '../text/solver.js';

const MIN_GAP = 12, TOL = 4, NEAR = 24;

const PAGE = String.raw`
(() => {
  const E = KIT.engine;
  const ptSeg = (px, py, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; const k = L > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0; return Math.hypot(px - (x1 + k * dx), py - (y1 + k * dy)); };
  window.__m4qa = {
    // render khung t (lớp chữ bật, tắt guides), đọc hộp khai báo + điểm ảnh chữ KHÔNG nằm trong hộp nào (nới tol px)
    async frame(t, tol, near) {
      __m3.setHud(true);
      const keep = KIT.guides; KIT.guides = false;
      await KIT.renderAt(t);
      KIT.guides = keep;
      const decl = (await KIT.textBoxesAt(t)) || [];
      const W = E.format.W, H = E.format.H, a = E.g2d.getImageData(0, 0, W, H).data, cov = new Uint8Array(W * H);
      for (const b of decl) {
        if (b.kind === 'leader' && b.x1 != null) {
          const hw = (b.lw || 6) / 2 + tol;
          const x0 = Math.max(0, Math.floor(Math.min(b.x1, b.x2) - hw)), x1 = Math.min(W - 1, Math.ceil(Math.max(b.x1, b.x2) + hw));
          const y0 = Math.max(0, Math.floor(Math.min(b.y1, b.y2) - hw)), y1 = Math.min(H - 1, Math.ceil(Math.max(b.y1, b.y2) + hw));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (ptSeg(x + 0.5, y + 0.5, b.x1, b.y1, b.x2, b.y2) <= hw) cov[y * W + x] = 1;
        } else {
          const x0 = Math.max(0, Math.floor(b.x - tol)), x1 = Math.min(W - 1, Math.ceil(b.x + b.w + tol)), y0 = Math.max(0, Math.floor(b.y - tol)), y1 = Math.min(H - 1, Math.ceil(b.y + b.h + tol));
          for (let y = y0; y <= y1; y++) cov.fill(1, y * W + x0, y * W + x1 + 1);
        }
      }
      const C = 4, cw = Math.ceil(W / C), ch = Math.ceil(H / C), cell = new Uint16Array(cw * ch);
      let any = 0;
      for (let y = 0; y < H; y++) { const row = y * W; for (let x = 0; x < W; x++) if (a[(row + x) * 4 + 3] > 24 && !cov[row + x]) { cell[((y / C) | 0) * cw + ((x / C) | 0)]++; any++; } }
      const out = [];
      if (any) {
        const seen = new Uint8Array(cw * ch), st = [];
        for (let i = 0; i < cell.length; i++) {
          if (!cell[i] || seen[i]) continue;
          let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0; st.push(i); seen[i] = 1;
          while (st.length) {
            const k = st.pop(), x = k % cw, y = (k / cw) | 0; n += cell[k];
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const j = Y * cw + X; if (cell[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
          }
          if (n >= 3) out.push({ x: x0 * C, y: y0 * C, w: (x1 + 1) * C - x0 * C, h: (y1 + 1) * C - y0 * C, n });
        }
      }
      return { decl, unc: out, W };
    },
  };
  return 1;
})()`;

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['step', 'only', 'port', 'scale', 'text-layout'], bool: ['verbose', 'no-dense'], tool: 'qa_safe.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt), step = numOpt(opt, 'step', 0.25, { min: 1 / FPS, max: 10 });
  const off = String(opt['text-layout'] || '').toLowerCase() === 'off';
  const kit = await openKit({ project: p, port, scale: 1, verbose: !!opt.verbose, extraQuery: off ? 'textLayout=0' : '' });
  const fails = new Map(), warns = new Map(), overlaps = new Map(), badBox = new Map();
  let S, samples = 0, nAnch = 0, nBox = 0, nUndecl = 0, providers = 0, nElem = 0;
  const add = (map, key, t, msg, extra) => { const o = map.get(key) || { first: t, last: t, n: 0, msg, ...extra }; o.last = t; o.n++; if (!map.has(key)) map.set(key, o); };
  try {
    S = await kit.ev('KIT.tokens.SAFE');
    await kit.ev(PAGE);
    providers = await kit.ev('typeof KIT.textBoxProviders === "function" ? KIT.textBoxProviders() : -1');
    const info = kit.info, u = info.W / 1080, last = (info.frames - 1) / FPS;
    const fset = new Set();
    for (let f = 0; f < info.frames; f += Math.max(1, Math.round(step * FPS))) fset.add(f);
    fset.add(info.frames - 1);
    const elems = (await kit.ev('KIT.text && KIT.text.elements ? KIT.text.elements : []')) || [];
    nElem = elems.length;
    if (!opt['no-dense']) for (const e of elems) {
      const f0 = Math.ceil(e.t0 * FPS - 1e-6), f1 = Math.ceil(e.t1 * FPS - 1e-6);
      for (const d of [0, 2, 5, 10]) fset.add(f0 + d);
      for (const d of [10, 5, 2, 1]) fset.add(f1 - d);
    }
    const frames = [...fset].filter((f) => f >= 0 && f < info.frames).sort((a, b) => a - b);
    const rc = mkRect(S.textX1 * u, S.rightColY * u, 1e6, 1e6);
    for (const f of frames) {
      const t = f / FPS; samples++;
      const anchors = await kit.ev(`KIT.anchorsAt(${t})`);
      for (const a of anchors) {
        if (a.weight < 0.5 || !a.inFront) continue;
        nAnch++;
        const x = a.x / u, y = a.y / u, key = `neo ${a.scene}/${a.name}`;
        if (y < S.top) add(fails, key + ' trên', t, `${key} lên vùng 15 % trên (y ${Math.round(y)} < ${S.top})`);
        if (y > S.bottom) add(fails, key + ' dưới', t, `${key} xuống vùng 25 % dưới (y ${Math.round(y)} > ${S.bottom})`);
        if (x < 0 || x > 1080) add(fails, key + ' ngang', t, `${key} ra ngoài khung theo chiều ngang (x ${Math.round(x)})`);
      }
      const fr = await kit.ev(`__m4qa.frame(${t}, ${TOL * u}, ${NEAR * u})`, { timeout: 120000 });
      const decl = fr.decl.map((b) => ({ ...b, shape: shapeOfBox(b), group: b.group || b.id }));
      // 1. vùng an toàn (hộp khai báo + cụm điểm ảnh chưa khai báo)
      const near = (r) => { let best = null; for (const d of decl) { const g = gap(mkRect(r.x, r.y, r.x + r.w, r.y + r.h), d.shape); if (!best || g < best.g) best = { g, d }; } return best; };
      const undecl = [];
      for (const c of fr.unc) {
        const nb = near(c);
        const pos = `[x ${Math.round(c.x / u)}–${Math.round((c.x + c.w) / u)}, y ${Math.round(c.y / u)}–${Math.round((c.y + c.h) / u)}]`;
        if (nb && nb.g <= NEAR * u) add(badBox, `${nb.d.id}`, t, `hộp khai sai: ${nb.d.id}${nb.d.text ? ` "${String(nb.d.text).slice(0, 24)}"` : ''} không bao trọn chữ — ${c.n} điểm ảnh ngoài hộp > ${TOL} px ${pos}`, { rect: pos });
        else { undecl.push({ id: 'lop2D', text: '', x: c.x, y: c.y, w: c.w, h: c.h, shape: mkRect(c.x, c.y, c.x + c.w, c.y + c.h), source: 'alpha lớp 2D' }); nUndecl++; }
      }
      for (const b of [...decl, ...undecl]) {
        nBox++;
        const x0 = b.x / u, y0 = b.y / u, x1 = (b.x + b.w) / u, y1 = (b.y + b.h) / u;
        const name = (b.text ? `chữ "${String(b.text).slice(0, 24)}"` : `chữ ${b.id}`) + (b.source ? ` (${b.source})` : '');
        const posS = `[x ${Math.round(x0)}–${Math.round(x1)}, y ${Math.round(y0)}–${Math.round(y1)}]`;
        const k = `${b.id}@${Math.round(y0 / 40)}`;
        const isSeg = b.shape.type === 'seg';
        if (y0 < S.top) add(fails, 'top' + k, t, `${name} vào vùng 15 % trên ${posS}`);
        if (y1 > S.bottom) add(fails, 'bot' + k, t, `${name} vào vùng 25 % dưới ${posS}`);
        if (isSeg ? gap(b.shape, rc) <= 0 : (y1 > S.rightColY && x1 > S.textX1)) add(fails, 'right' + k, t, `${name} ở nửa dưới vượt x ${S.textX1} (cột nút phải) ${posS}`);
        if (x0 < S.textX0 && !isSeg && b.kind !== 'dot') add(warns, 'left' + k, t, `${name} sát mép trái (x ${Math.round(x0)} < ${S.textX0}) ${posS}`);
      }
      // 2. TEXT_OVERLAP: mọi cặp khác nhóm (kể cả cụm chưa khai báo)
      const all = [...decl, ...undecl.map((b, i) => ({ ...b, id: `lop2D#${i + 1}`, group: `lop2D#${i + 1}` }))];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const A = all[i], B = all[j];
        if (A.group === B.group) continue;
        const g = gap(A.shape, B.shape);
        if (g >= MIN_GAP * u) continue;
        const ir = interRect(A.shape, B.shape);
        const [ga, gb] = [A.group, B.group].sort();
        const rs = `[x ${Math.round(ir.x0 / u)}–${Math.round(ir.x1 / u)}, y ${Math.round(ir.y0 / u)}–${Math.round(ir.y1 / u)}]`;
        add(overlaps, `${ga}|${gb}`, t, `TEXT_OVERLAP: ${A.id}${A.text ? ` "${String(A.text).slice(0, 20)}"` : ''} ↔ ${B.id}${B.text ? ` "${String(B.text).slice(0, 20)}"` : ''} ${g <= 0 ? 'giao nhau' : `cách ${num(g / u, 1)} px < ${MIN_GAP}`} ${rs}`, { a: ga, b: gb, rect: rs });
      }
      void last;
    }
  } finally { await kit.close(); }
  const nOver = [...overlaps.values()].length, nBad = [...badBox.values()].length;
  say(`Kiểm ${samples} khung (mỗi ${num(step, 2)} s${opt['no-dense'] ? '' : ` + dày quanh vào / ra của ${nElem} phần tử chữ`})${off ? ' · BỘ XẾP CHỖ ĐÃ TẮT (textLayout=0)' : ''}: ${nAnch} lượt điểm neo, ${nBox} lượt hộp chữ.`);
  say(`  Nguồn hộp: ${providers > 0 ? `${providers} nguồn khai báo (KIT.textBoxesAt)` : 'chưa nguồn nào khai báo'}; ${nUndecl} lượt cụm điểm ảnh chưa khai báo.`);
  if (!nAnch) warn('Không cảnh nào khai báo điểm neo chủ thể (export function anchors) — không kiểm được chủ thể.');
  if (nUndecl) warn(`${nUndecl} lượt cụm điểm ảnh chữ ở xa mọi hộp khai báo (overlay của cảnh / module khác chưa khai báo) — vẫn được kiểm vùng an toàn và chồng chữ.`);
  for (const o of warns.values()) warn(`${o.msg} — ${o.n} khung, ${num(o.first, 2)}–${num(o.last, 2)} s`);
  for (const o of overlaps.values()) say(`LỖI ${o.msg} — ${o.n} khung, ${num(o.first, 3)}–${num(o.last, 3)} s (khung ${Math.round(o.first * FPS)}–${Math.round(o.last * FPS)})`);
  for (const o of badBox.values()) say(`LỖI ${o.msg} — ${o.n} khung, ${num(o.first, 3)}–${num(o.last, 3)} s`);
  for (const o of fails.values()) say(`TRƯỢT: ${o.msg} — ${o.n} khung, ${num(o.first, 2)}–${num(o.last, 2)} s`);
  const report = { samples, anchors: nAnch, boxes: nBox, undeclared: nUndecl, providers, textLayout: off ? 'off' : 'on',
    overlaps: [...overlaps.values()], badBoxes: [...badBox.values()], fails: [...fails.values()], warns: [...warns.values()] };
  if (fails.size || nOver || nBad) {
    if (fails.size) say('→ Vùng an toàn: dời chữ vào dải 300–1340 và x ≤ 918 ở nửa dưới (tokens.safeRect); chủ thể: điểm neo trong y 480–1180.');
    if (nOver) say('→ Chồng chữ: bật bộ xếp chỗ của M4 (text.layout ≠ false) hoặc dời / lệch thời gian phần tử; overlay riêng của cảnh phải khai báo hộp.');
    if (nBad) say('→ Hộp khai sai: hộp trong KIT.textBoxesAt phải bao trọn điểm ảnh chữ (viền, bóng, phóng) với sai số ≤ 4 px.');
    const first = [...overlaps.values()][0]?.msg || [...badBox.values()][0]?.msg || [...fails.values()][0].msg;
    writeReport(p, 'qa_safe', { ok: false, reason: first, ...report });
    return 6;
  }
  say(`ĐẠT vùng an toàn + không chồng chữ + hộp khai đúng${warns.size ? ` (${warns.size} cảnh báo)` : ''}.`);
  writeReport(p, 'qa_safe', { ok: true, ...report, summary: `${samples} khung, ${nAnch} neo, ${nBox} hộp chữ, 0 chồng, 0 hộp khai sai, 0 lỗi vùng an toàn` });
  return 0;
});
void mkSeg;
