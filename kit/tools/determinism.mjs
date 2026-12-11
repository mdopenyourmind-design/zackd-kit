#!/usr/bin/env node
// determinism.mjs — kiểm tất định: HAI tiến trình Chrome riêng, thứ tự vẽ khác nhau, so SHA-256 ảnh ở N mốc.
//   node kit/tools/determinism.mjs <dự án> [--n 3 | --marks 0.5,2.5,4.1] [--only id] [--scale 1|2] [--tol 0] [--gap 1.5] [--port 8850] [--angle vulkan|d3d11]
// Lần A: mốc tăng dần. Lần B: mốc giảm dần, trước mỗi mốc vẽ thêm một khung khác (lịch sử khác).
// Trong MỖI tiến trình, mọi mốc được vẽ HAI lần cách nhau ≥ --gap giây (mặc định 1,5): bắt kiểu trôi do driver thay bản
// biên dịch shader sau vài giây (cùng đầu vào, lệch ulp → ±1 LSB; xem README "Tất định và backend đồ họa").
// So: A₁↔B₁ (giữa hai tiến trình), A₁↔A₂ và B₁↔B₂ (trong cùng tiến trình). Báo số kênh lệch và độ lệch tối đa.
// Lệch → thoát mã 4 (trừ khi độ lệch tối đa ≤ --tol).
import crypto from 'crypto';
import { FPS, UserError, num, numOpt, parseArgs, portOpt, resolveProject, runMain, say, scaleOpt, sleep, writeReport } from './lib/common.mjs';
import { startServer } from './lib/server.mjs';
import { openKit } from './lib/session.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['n', 'marks', 'only', 'scale', 'tol', 'port', 'gap'], bool: ['verbose'], tool: 'determinism.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt), scale = scaleOpt(opt);
  const nMarks = numOpt(opt, 'n', 3, { min: 1, max: 50, int: true });
  const tol = numOpt(opt, 'tol', 0, { min: 0, max: 255, int: true });
  const gapMs = Math.round(numOpt(opt, 'gap', 1.5, { min: 0, max: 30 }) * 1000);
  let sink = null;
  const srv = await startServer({ port, onPost: async (name, q, buf) => { sink(name, buf); } });
  const runs = [];
  let frames = [], gpu = '', angle = '';
  try {
    for (const label of ['A', 'B']) {
      const kit = await openKit({ project: p, port, scale, server: srv, verbose: !!opt.verbose });
      try {
        const info = kit.info;
        if (!frames.length) {
          if (opt.marks) frames = String(opt.marks).split(/[;,\s]+/).filter(Boolean).map((s) => Math.min(info.frames - 1, Math.max(0, Math.round(Number(s.replace(',', '.')) * FPS))));
          else for (let k = 1; k <= nMarks; k++) frames.push(Math.round((k / (nMarks + 1)) * (info.frames - 1)));
          if (frames.some((f) => !Number.isFinite(f))) throw new UserError(`--marks "${opt.marks}" không hợp lệ.`, 'Ví dụ: --marks 0.5,2.5,4.1 (giây)');
          frames = [...new Set(frames)];
          gpu = kit.gpu; angle = kit.angle || '';
          say(`Mốc kiểm: ${frames.map((f) => `${num(f / FPS, 3)} s (khung ${f})`).join(', ')} · GPU: ${kit.gpu}`);
        }
        const got = new Map();
        sink = (name, buf) => got.set(name, buf);
        const order = label === 'A' ? frames : [...frames].reverse();
        for (const f of order) {
          if (label === 'B') { const h = (f + Math.round(info.frames * 0.37) + 7) % info.frames; await kit.ev(`__m3.grab(${h}/${FPS}, "hist")`); }
          await kit.ev(`__m3.grab(${f}/${FPS}, "m${f}")`);
        }
        // lượt 2 trong CÙNG tiến trình, sau ≥ gap giây
        if (gapMs) await sleep(gapMs);
        for (const f of order) await kit.ev(`__m3.grab(${f}/${FPS}, "r${f}")`);
        runs.push(got);
        say(`  Lần ${label}: tiến trình Chrome mới, vẽ ${label === 'A' ? 'tăng dần' : 'giảm dần, có khung chen giữa'}, mỗi mốc 2 lần cách ${num(gapMs / 1000, 1)} s — xong.`);
      } finally { await kit.close(); }
    }
  } finally { await srv.close(); }

  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const cmp = (a, b) => {
    const ha = sha(a), hb = sha(b);
    let n = 0, mx = 0;
    if (ha !== hb) for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) { n++; if (d > mx) mx = d; } }
    return { ha, hb, same: ha === hb, n, mx };
  };
  let bad = 0, worst = 0; const rows = [];
  const kinds = { cross: 0, intraA: 0, intraB: 0 };
  for (const f of frames) {
    const a1 = runs[0].get(`m${f}`), b1 = runs[1].get(`m${f}`), a2 = runs[0].get(`r${f}`), b2 = runs[1].get(`r${f}`);
    const x = cmp(a1, b1), ia = cmp(a1, a2), ib = cmp(b1, b2);
    const mx = Math.max(x.mx, ia.mx, ib.mx);
    worst = Math.max(worst, mx);
    const same = x.same && ia.same && ib.same;
    if (!same && mx > tol) bad++;
    if (!x.same) kinds.cross++; if (!ia.same) kinds.intraA++; if (!ib.same) kinds.intraB++;
    rows.push({ t: f / FPS, frame: f, shaA: x.ha.slice(0, 16), shaB: x.hb.slice(0, 16), same,
      channels: x.n, maxDiff: x.mx, intraA: { same: ia.same, channels: ia.n, maxDiff: ia.mx }, intraB: { same: ib.same, channels: ib.n, maxDiff: ib.mx } });
    const part = (lbl, c) => (c.same ? '' : `  · ${lbl}: ${c.n} kênh lệch, tối đa ${c.mx}`);
    say(`  ${same ? 'TRÙNG' : 'LỆCH '}  t=${num(f / FPS, 3)} s  sha256 ${x.ha.slice(0, 16)} / ${x.hb.slice(0, 16)}${part('A↔B', x)}${part('A₁↔A₂ (cùng tiến trình)', ia)}${part('B₁↔B₂ (cùng tiến trình)', ib)}`);
  }
  const total = frames.length;
  if (bad) {
    const intra = kinds.intraA + kinds.intraB;
    say(`\nTRƯỢT tất định: ${bad}/${total} mốc lệch (giữa 2 tiến trình ${kinds.cross}, trong cùng tiến trình ${intra}; lệch tối đa ${worst}).`);
    if (intra && worst <= 2) say(`→ Lệch ±${worst} giữa hai lần vẽ CÙNG tiến trình, cùng mốc = trôi của driver GPU (backend hiện tại: ${angle || '?'}). Dùng backend Vulkan (mặc định; bỏ KIT_ANGLE / --angle d3d11). Nếu đã là Vulkan: báo leader kèm thông báo này.`);
    else say('→ Cách sửa: tìm trong cảnh chỗ dùng nguồn ngẫu nhiên / đồng hồ, biến cộng dồn giữa các khung (x += …), hoặc trạng thái giữ ở biến cấp module; mọi thứ phải là hàm của tLocal.');
    writeReport(p, 'determinism', { ok: false, reason: `${bad} mốc lệch (giữa tiến trình ${kinds.cross}, cùng tiến trình ${intra}), tối đa ${worst}`, rows, gpu, angle, gapMs });
    return 4;
  }
  say(`ĐẠT tất định: ${total}/${total} mốc ${worst ? `trong dung sai ±${tol}` : 'trùng SHA-256'} (2 tiến trình × 2 lần vẽ cách ${num(gapMs / 1000, 1)} s).`);
  writeReport(p, 'determinism', { ok: true, rows, gpu, angle, gapMs, summary: `${total}/${total} mốc trùng SHA-256${worst ? ` (lệch ≤ ${worst})` : ''}, 2 tiến trình × 2 lần vẽ, ${angle || '?'}` });
  return 0;
});
