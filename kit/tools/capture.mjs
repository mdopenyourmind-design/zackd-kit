#!/usr/bin/env node
// capture.mjs — chụp khung PNG của một dự án: Chrome headless (GPU thật) → KIT.renderAt(i/60) → KIT.readPixels → PNG.
//   node kit/tools/capture.mjs <dự án> [--from 0] [--to 7] [--scale 1|2] [--every N] [--only <idCảnh>] [--fresh] [--port 8850]
// Khung ghi vào projects/<dự án>/_work/frames…/frame_%06d.png. Chạy lại cùng lệnh = chụp tiếp (bỏ qua khung đã có).
// Mã cảnh / dữ liệu đổi so với lần chụp trước → khung cũ bị xóa và chụp lại.
import fs from 'fs';
import path from 'path';
import { FPS, UserError, dur, fingerprint, fingerprintDiff, fingerprintLines, frameName, framesDir, num, numOpt, parseArgs, portOpt, rel, resolveProject, runMain, say, scaleOpt, writeReport } from './lib/common.mjs';
import { openKit } from './lib/session.mjs';
import { encodePNG, pngComplete } from './lib/png.mjs';

const MAX_PENDING = 4;     // số khung đang nén PNG cùng lúc (giới hạn bộ nhớ)

export async function capture(argv) {
  const { pos, opt } = parseArgs(argv, { value: ['from', 'to', 'scale', 'every', 'only', 'port', 'level'], bool: ['fresh', 'verbose'], tool: 'capture.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt), scale = scaleOpt(opt);
  const every = numOpt(opt, 'every', 1, { min: 1, max: 120, int: true });
  const level = numOpt(opt, 'level', 3, { min: 0, max: 9, int: true });
  const dir = framesDir(p, { scale, every });
  fs.mkdirSync(dir, { recursive: true });
  const fpLines = fingerprintLines(p, { scale, every });
  const fp = fingerprint(p, { scale, every });
  const manFile = path.join(dir, 'capture.json');
  let man = null; try { man = JSON.parse(fs.readFileSync(manFile, 'utf8')); } catch {}
  const old = fs.readdirSync(dir).filter((f) => /^frame_\d{6}\.png(\.part)?$/.test(f));
  if (old.length && (opt.fresh || !man || man.fingerprint !== fp)) {
    if (opt.fresh) say(`--fresh: xóa ${old.length} khung cũ.`);
    else {
      const diff = fingerprintDiff(man?.files, fpLines);
      say(`Mã cảnh / dữ liệu / lõi đã đổi từ lần chụp trước → xóa ${old.length} khung cũ và chụp lại.${diff.length ? ` File đổi: ${diff.slice(0, 6).join(', ')}${diff.length > 6 ? ` … (+${diff.length - 6})` : ''}` : ''}`);
    }
    for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
  } else for (const f of old) if (f.endsWith('.part')) fs.rmSync(path.join(dir, f), { force: true });

  let W = 0, H = 0, stop = false, done = 0;
  const jobs = new Set(), errors = [];
  let wake = null;
  const onPost = async (name, q, buf) => {
    if (!/^frame_\d{6}\.png$/.test(name)) throw new Error('tên khung không hợp lệ');
    const final = path.join(dir, name), tmp = final + '.part';
    const job = encodePNG(buf, W, H, { level })
      .then((png) => fs.promises.writeFile(tmp, png))
      .then(() => fs.promises.rename(tmp, final))
      .catch((e) => errors.push(e))
      .finally(() => { jobs.delete(job); done++; if (wake) { const w = wake; wake = null; w(); } });
    jobs.add(job);
    while (jobs.size >= MAX_PENDING) await new Promise((r) => { wake = r; });
  };
  const onSig = () => { if (!stop) { stop = true; say('\nĐang dừng sau khung hiện tại… (chờ ghi nốt các khung đang nén)'); } };
  process.on('SIGINT', onSig);

  const kit = await openKit({ project: p, port, scale, onPost, verbose: !!opt.verbose });
  const t0 = Date.now();
  let captured = 0, skipped = 0, targets = [];
  try {
    const info = kit.info; W = info.W; H = info.H;
    const from = numOpt(opt, 'from', 0, { min: 0, max: info.duration });
    const to = numOpt(opt, 'to', info.duration, { min: 0, max: info.duration });
    if (to <= from) throw new UserError(`--to (${to}) phải lớn hơn --from (${from}).`, `Độ dài dự án là ${num(info.duration, 2)} s.`);
    const f0 = Math.round(from * FPS), f1 = Math.min(info.frames, Math.round(to * FPS));
    fs.writeFileSync(manFile, JSON.stringify({ fingerprint: fp, project: p.name, only: p.only, scale, every, W, H, fps: FPS, frames: info.frames, duration: info.duration, scenes: info.scenes.map((s) => s.id ?? s), gpu: kit.gpu, files: fpLines }, null, 2));
    // khung i (toàn cục). Nháp (--every N): chỉ chụp i chia hết cho N, file đặt số k = i / N.
    for (let k = Math.ceil(f0 / every); k * every < f1; k++) targets.push({ i: k * every, k });
    const todo = targets.filter((x) => !pngComplete(path.join(dir, frameName(x.k))));
    skipped = targets.length - todo.length;
    say(`Dự án ${p.name}${p.only ? ` (chỉ cảnh ${p.only})` : ''} · ${num(info.duration, 2)} s · ${info.frames} khung · ${W}×${H} · GPU: ${kit.gpu}`);
    say(`Chụp ${targets.length} khung (${num(f0 / FPS, 2)}–${num(f1 / FPS, 2)} s${every > 1 ? `, cứ ${every} khung lấy 1` : ''})${skipped ? `, bỏ qua ${skipped} khung đã có` : ''} → ${rel(dir)}`);
    let last = Date.now();
    for (let n = 0; n < todo.length && !stop; n++) {
      const x = todo[n];
      try { await kit.ev(`__m3.grab(${x.i}/${FPS}, ${JSON.stringify(frameName(x.k))})`, { timeout: 300000 }); }
      catch (e) {
        const t = x.i / FPS, sc = [...info.scenes].reverse().find((s) => typeof s === 'object' && t >= s.start - 1e-9);
        throw new UserError(`Shot ${sc?.id ?? '?'} lỗi khi vẽ khung ${x.i} (giây ${num(t, 3)}): ${String(e.message).split(/\r?\n/).slice(0, 4).join(' | ')}`, `Sửa file cảnh của shot ${sc?.id ?? '?'}, rồi chạy lại cùng lệnh (khung đã chụp được giữ).`);
      }
      captured++;
      if (errors.length) throw new UserError(`Ghi khung PNG lỗi: ${errors[0].message}`, 'Kiểm tra ổ đĩa còn chỗ và thư mục _work không bị khóa.');
      const now = Date.now();
      if (now - last > 4000 || n === todo.length - 1) {
        last = now; const el = (now - t0) / 1000, sp = captured / el;
        say(`  Khung ${skipped + captured}/${targets.length} · ${num(100 * (skipped + captured) / targets.length, 1)} % · ${num(sp, 2)} khung/giây · còn khoảng ${dur((todo.length - n - 1) / sp)}`);
      }
    }
    await Promise.all([...jobs]);
    if (errors.length) throw new UserError(`Ghi khung PNG lỗi: ${errors[0].message}`, 'Kiểm tra ổ đĩa còn chỗ.');
  } finally {
    await Promise.all([...jobs]);
    await kit.close();
    process.off('SIGINT', onSig);
  }
  const sec = (Date.now() - t0) / 1000, speed = captured / Math.max(sec, 1e-6);
  if (stop) {
    say(`Đã dừng: chụp được ${captured} khung trong lần này. Chạy lại đúng lệnh cũ để chụp tiếp (khung đã có được bỏ qua).`);
    writeReport(p, 'capture', { ok: false, reason: 'người dùng dừng', captured, skipped, dir: rel(dir) });
    return 130;
  }
  say(`Xong chụp: ${captured} khung mới, ${skipped} khung có sẵn, ${dur(sec)} · tốc độ ${num(speed, 2)} khung/giây.`);
  writeReport(p, 'capture', { ok: true, frames: targets.length, captured, skipped, seconds: sec, speed, dir: rel(dir), W, H, scale, every, gpu: kit.gpu, summary: `${targets.length} khung, ${num(speed, 2)} khung/giây` });
  return 0;
}

runMain(() => capture(process.argv.slice(2)));
