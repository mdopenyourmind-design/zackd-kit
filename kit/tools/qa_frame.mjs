#!/usr/bin/env node
// qa_frame.mjs — kiểm sáng trên các khung mẫu (mặc định 8 khung rải đều), vẽ trực tiếp trong Chrome:
//   • độ sáng trung bình (luma Rec.709 trên giá trị sRGB, mục tiêu tokens.POST.meanLuma = 0,48–0,56) — đo trên khung có chữ
//   • % điểm gần trắng (Y > 0,95): đo RIÊNG cảnh 3D (tắt lớp chữ) — ngưỡng tokens.POST.maxWhitePct (1 %) — và cả khung có chữ
//   node kit/tools/qa_frame.mjs <dự án> [--n 8 | --times 0.5,2,4] [--only id] [--strict] [--port 8850]
// Mặc định vượt ngưỡng chỉ CẢNH BÁO; --strict (hoặc project.json "qa": { "strict": true }) biến thành TRƯỢT.
// Luôn TRƯỢT nếu khung gần như phẳng / đen (cảnh không vẽ ra gì).
// Mờ tiền cảnh (post.stats().fgBlurPct của M2) > tokens.POST.maxForegroundBlurPct (25 %) → TRƯỢT mã 10; post không có stats() → bỏ qua kèm ghi chú.
import { FPS, UserError, num, numOpt, parseArgs, portOpt, resolveProject, runMain, say, warn, writeReport } from './lib/common.mjs';
import { openKit, spreadTimes } from './lib/session.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['n', 'times', 'only', 'port', 'scale'], bool: ['strict', 'verbose'], tool: 'qa_frame.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt), n = numOpt(opt, 'n', 8, { min: 1, max: 200, int: true });
  const strict = !!opt.strict || !!p.json?.qa?.strict;
  const kit = await openKit({ project: p, port, scale: 1, verbose: !!opt.verbose });
  const rows = [];
  let POST;
  try {
    POST = await kit.ev('({ meanLuma: KIT.tokens.POST.meanLuma, maxWhitePct: KIT.tokens.POST.maxWhitePct, maxFg: KIT.tokens.POST.maxForegroundBlurPct ?? 25 })');
    const info = kit.info;
    const times = opt.times ? String(opt.times).split(/[;,\s]+/).filter(Boolean).map((s) => Math.round(Math.min(info.duration, Math.max(0, Number(s.replace(',', '.')))) * FPS) / FPS) : spreadTimes(info, n);
    if (times.some((t) => !Number.isFinite(t))) throw new UserError(`--times "${opt.times}" không hợp lệ.`, 'Ví dụ: --times 0.5,2,4.25');
    say(`Kiểm sáng ${times.length} khung · mục tiêu sáng TB ${num(POST.meanLuma[0], 2)}–${num(POST.meanLuma[1], 2)} · gần trắng cảnh 3D < ${num(POST.maxWhitePct, 1)} % · tắt chữ bằng: ${kit.hudMethod}`);
    say('  t (s)    cảnh        sáng TB (có chữ)  sáng TB (3D)  gần trắng 3D  gần trắng có chữ  độ lệch chuẩn  mờ tiền cảnh');
    for (const t of times) {
      const full = await kit.ev(`__m3.stats(${t}, true)`);
      const d3 = await kit.ev(`__m3.stats(${t}, false)`);
      const at = await kit.ev(`KIT.at(${t}).layers.map((l) => l.id).join('+')`);
      const r = { t, scenes: at, fgBlurPct: d3.fgBlurPct, blurPct: d3.blurPct, post: d3.post, meanFull: full.mean, mean3D: d3.mean, white3D: d3.whitePct, whiteFull: full.whitePct, std: full.std, black3D: d3.blackPct, issues: [], fatal: [] };
      if (full.std < 0.01 || full.mean < 0.02) r.fatal.push(`khung gần như phẳng/đen (sáng TB ${num(full.mean, 3)}, lệch chuẩn ${num(full.std, 3)}) — cảnh có thể không vẽ ra gì`);
      if (full.mean < POST.meanLuma[0]) r.issues.push(`tối hơn mục tiêu (${num(full.mean, 3)} < ${num(POST.meanLuma[0], 2)})`);
      if (full.mean > POST.meanLuma[1]) r.issues.push(`sáng hơn mục tiêu (${num(full.mean, 3)} > ${num(POST.meanLuma[1], 2)})`);
      if (d3.whitePct > POST.maxWhitePct) r.issues.push(`cảnh 3D cháy trắng ${num(d3.whitePct, 2)} % > ${num(POST.maxWhitePct, 1)} %`);
      if (d3.fgBlurPct != null && d3.fgBlurPct > POST.maxFg) r.blurFail = `mờ tiền cảnh ${num(d3.fgBlurPct, 1)} % > ${POST.maxFg} %`;
      rows.push(r);
      say(`  ${num(t, 3).padEnd(8)} ${at.padEnd(11)} ${num(full.mean, 3).padEnd(17)} ${num(d3.mean, 3).padEnd(13)} ${(num(d3.whitePct, 2) + ' %').padEnd(13)} ${(num(full.whitePct, 2) + ' %').padEnd(17)} ${num(full.std, 3).padEnd(14)} ${d3.fgBlurPct == null ? '—' : num(d3.fgBlurPct, 1) + ' %'}`);
    }
  } finally { await kit.close(); }
  const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  const fatal = rows.filter((r) => r.fatal.length), issues = rows.filter((r) => r.issues.length);
  say(`Trung bình: sáng ${num(avg('meanFull'), 3)} (3D ${num(avg('mean3D'), 3)}) · gần trắng 3D ${num(avg('white3D'), 2)} % · có chữ ${num(avg('whiteFull'), 2)} %`);
  for (const r of issues) warn(`t=${num(r.t, 3)} s (${r.scenes}): ${r.issues.join('; ')}`);
  if (issues.length) say('  Gợi ý: chỉnh exposure trong config cảnh, đèn (M2) hoặc màu nền; cháy trắng → giảm cường độ key/bloom.');
  // cổng mờ tiền cảnh (KIT_PLAN 7.4): chỉ khi post có stats() (M2 core/look.js); không có → bỏ qua kèm ghi chú
  const hasBlur = rows.some((r) => r.fgBlurPct != null), blurFails = rows.filter((r) => r.blurFail);
  const blur = !hasBlur ? { status: 'skip', note: `bỏ qua: post đang dùng (${rows[0]?.post}) không có stats() — bật plugin "core/look.js" của M2 để đo` }
    : { status: blurFails.length ? 'fail' : 'ok', maxFgBlurPct: Math.max(...rows.map((r) => r.fgBlurPct ?? 0)), limit: POST.maxFg };
  say(blur.status === 'skip' ? `Mờ tiền cảnh: ${blur.note}.` : `Mờ tiền cảnh: tối đa ${num(blur.maxFgBlurPct, 1)} % (ngưỡng < ${POST.maxFg} %) — ${blur.status === 'ok' ? 'ĐẠT' : 'TRƯỢT'}.`);
  const blurTxt = blur.status === 'skip' ? 'mờ tiền cảnh: bỏ qua (không có post.stats)' : `mờ tiền cảnh tối đa ${num(blur.maxFgBlurPct, 1)} %`;
  const summary = `sáng TB ${num(avg('meanFull'), 3)}, gần trắng 3D ${num(avg('white3D'), 2)} %${issues.length ? `, ${issues.length} khung cảnh báo` : ''}, ${blurTxt}`;
  if (fatal.length) {
    for (const r of fatal) say(`TRƯỢT: t=${num(r.t, 3)} s: ${r.fatal.join('; ')}`);
    say('→ Cách sửa: mở trang xem trước tại thời điểm đó (…index.html?project=…&t=<giây>) xem cảnh có vật thể / camera nhìn đúng chỗ không.');
    writeReport(p, 'qa_frame', { ok: false, reason: fatal[0].fatal[0], rows, blur, summary });
    return 5;
  }
  if (blur.status === 'fail') {
    for (const r of blurFails) say(`TRƯỢT: t=${num(r.t, 3)} s (${r.scenes}): ${r.blurFail}`);
    say('→ Cách sửa: giảm DOF tiền cảnh (config.post.dof: fStop lớn hơn, hoặc focus vào vật gần máy), hoặc đẩy vật tiền cảnh ra khỏi khung.');
    writeReport(p, 'qa_frame', { ok: false, reason: blurFails[0].blurFail, rows, blur, summary });
    return 10;   // mã 10 riêng cho mờ tiền cảnh (8 là qa_motion)
  }
  if (strict && issues.length) {
    say(`TRƯỢT (chế độ nghiêm): ${issues.length} khung vượt ngưỡng sáng / cháy trắng.`);
    writeReport(p, 'qa_frame', { ok: false, reason: `${issues.length} khung vượt ngưỡng (strict)`, rows, blur, summary });
    return 5;
  }
  say(issues.length ? `ĐẠT có cảnh báo (${issues.length}/${rows.length} khung ngoài ngưỡng; thêm --strict để chặn).` : `ĐẠT: ${rows.length} khung trong ngưỡng.`);
  writeReport(p, 'qa_frame', { ok: true, warnings: issues.length, hudMethod: kit.hudMethod, rows, blur, summary });
  return 0;
});
