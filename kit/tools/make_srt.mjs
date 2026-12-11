#!/usr/bin/env node
// make_srt.mjs — PHỤ ĐỀ TIẾNG ĐỨC (.srt) từ mốc từ / câu của giọng (voice.json do kit/voice/make_voice.mjs sinh) + offset / in / out
// của các đoạn giọng trong projects/<tên>/audio.json. Chỉ đọc dữ liệu, không mở trình duyệt.
//
//   node kit/tools/make_srt.mjs <dự án> [--max-line 42] [--max-cps 17] [--min-dur 1] [--max-dur 6] [--strict] [--no-timeline]
//
// Mỗi đoạn giọng { file, offset, in?, out? } của audio.json: đọc voice.json CÙNG THƯ MỤC với file wav; lấy các từ nằm trọn trong
// [in, out] của file giọng; đổi sang giây phim: t_phim = offset + (t_giọng − in). Câu thiếu mốc từng từ → chia theo số ký tự.
// Chia khối: mỗi câu một khối nếu vừa ≤ 2 dòng × 42 ký tự và ≤ 6 s; không thì tách đệ quy ở chỗ tốt nhất (ưu tiên sau dấu câu,
// hai nửa cân nhau). Thời gian khối: từ đầu từ đầu tiên tới cuối từ cuối; rồi KÉO DÀI phần đuôi (không quá đầu khối sau, không quá
// 6 s, không quá cuối phim) cho đủ ≥ 1 s và ≤ 17 ký tự/giây (đếm cả dấu cách). Vẫn vi phạm → CẢNH BÁO (giọng đọc quá nhanh).
//
// Ghi (kiểu nguyên tử: ghi file tạm rồi đổi tên; nội dung không đổi thì không ghi lại):
//   projects/<tên>/out/<tên>.de.srt           — phụ đề (UTF-8 có BOM, CRLF không cần: YouTube nhận LF)
//   projects/<tên>/voice.timeline.json        — mốc từ theo GIÂY PHIM, dạng voice.json (trừ khi --no-timeline). project.json có thể
//                                               trỏ "text": { "voice": "voice.timeline.json" } để phụ đề đốt vào hình khớp tiếng.
//   projects/<tên>/_work/reports/make_srt.json — tóm tắt cho build.mjs
// Mã thoát: 0 xong (có thể kèm CẢNH BÁO) · 26 có CẢNH BÁO khi --strict · 22 thiếu audio.json / không đoạn giọng nào có voice.json
//           · 1 lỗi khác (sai tham số, JSON hỏng).
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { ROOT, FPS, UserError, numOpt, parseArgs, rel, resolveProject, runMain, say, warn, writeReport } from './lib/common.mjs';
import { wrapLines, srtTime, glyphLen, SENT_END, SOFT_END } from '../text/captions.js';

export const EXIT_SRT_STRICT = 26, EXIT_MISSING = 22;

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
// ghi nguyên tử; trả true nếu đã ghi (nội dung khác bản cũ)
function writeAtomic(file, text) {
  try { if (fs.readFileSync(file, 'utf8') === text) return false; } catch {}
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
  return true;
}
// độ dài phim: audio.json.duration → số khung MP4 chính trong out/ → tổng dur của timeline (khi mọi mục đều khai dur)
function filmDuration(p, audio) {
  if (Number(audio.duration) > 0) return Number(audio.duration);
  const mp4 = path.join(p.outDir, `${p.name}_1080x1920_60.mp4`);
  if (fs.existsSync(mp4)) {
    const r = spawnSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', mp4], { encoding: 'utf8', windowsHide: true });
    const n = parseInt(String(r.stdout).trim(), 10);
    if (n > 0) return n / FPS;
  }
  const items = p.json?.timeline || [];
  if (items.length && items.every((it) => Number(it.dur) > 0)) {
    // chuyển cảnh dissolve chồng hai cảnh: trừ thời lượng chồng (cut / dip không chồng)
    let d = 0; items.forEach((it, i) => { d += Number(it.dur); if (i && it.transition?.type === 'dissolve') d -= Number(it.transition.dur || 0); });
    return d;
  }
  return null;
}
function resolveVoiceFile(p, f) {
  for (const c of [path.isAbsolute(f) ? f : null, path.resolve(p.dir, f), path.resolve(ROOT, f)]) if (c && fs.existsSync(c)) return c;
  return null;
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['max-line', 'max-cps', 'min-dur', 'max-dur'], bool: ['strict', 'no-timeline'], tool: 'make_srt.mjs' });
  const p = resolveProject(pos[0], { needJson: false });
  try { p.json = readJson(p.file); } catch { p.json = null; }
  const maxLine = numOpt(opt, 'max-line', 42, { min: 20, max: 80, int: true });
  const maxCps = numOpt(opt, 'max-cps', 17, { min: 5, max: 40 });
  const minDur = numOpt(opt, 'min-dur', 1, { min: 0.3, max: 3 });
  const maxDur = numOpt(opt, 'max-dur', 6, { min: 2, max: 10 });
  const af = path.join(p.dir, 'audio.json');
  if (!fs.existsSync(af)) throw new UserError(`Không thấy ${rel(af)}.`, 'make_srt lấy giọng từ audio.json (khóa "voice"). Xem kit/audio/README.md mục 2.', EXIT_MISSING);
  let audio;
  try { audio = readJson(af); } catch (e) { throw new UserError(`audio.json không đọc được: ${e.message}`, 'Sửa lỗi cú pháp JSON.'); }
  const segs = audio.voice == null ? [] : Array.isArray(audio.voice) ? audio.voice : [audio.voice];
  const film = filmDuration(p, audio);

  // 1. từ theo giây phim, nhóm theo câu
  const sentences = [], skipped = [];
  segs.forEach((sg, k) => {
    const wav = sg?.file ? resolveVoiceFile(p, sg.file) : null;
    const vj = wav ? path.join(path.dirname(wav), 'voice.json') : null;
    if (!vj || !fs.existsSync(vj)) { skipped.push(`đoạn ${k + 1} (${sg?.file ?? '?'}): không có voice.json cạnh file giọng`); return; }
    const V = readJson(vj), tin = Number(sg.in ?? 0), tout = sg.out != null ? Number(sg.out) : Infinity, off = Number(sg.offset ?? 0), eps = 0.05;
    const map = (t) => off + (t - tin);
    for (const s of V.sentences || []) {
      let words = (s.words || []).map((w) => ({ w: String(w.word ?? w.w ?? '').trim(), t0: Number(w.start ?? w.t0), t1: Number(w.end ?? w.t1) })).filter((w) => w.w && Number.isFinite(w.t0) && Number.isFinite(w.t1));
      if (!words.length && Number.isFinite(+s.start) && Number.isFinite(+s.end)) {   // câu thiếu mốc từ: chia theo số ký tự
        const ws = String(s.text || '').split(/\s+/).filter(Boolean), tot = ws.reduce((n, w) => n + glyphLen(w), 0) || 1;
        let t = +s.start; words = ws.map((w) => { const d = ((+s.end - +s.start) * glyphLen(w)) / tot, o = { w, t0: t, t1: t + d }; t += d; return o; });
      }
      const inside = words.filter((w) => w.t0 >= tin - eps && w.t1 <= tout + eps);
      if (!inside.length) continue;
      if (inside.length < words.length) skipped.push(`câu "${s.text}" chỉ lấy ${inside.length}/${words.length} từ (cắt in/out của đoạn ${k + 1})`);
      sentences.push({ seg: k, text: inside.map((w) => w.w).join(' '), words: inside.map((w) => ({ w: w.w, t0: map(Math.max(tin, w.t0)), t1: map(Math.min(tout, w.t1)) })) });
    }
  });
  if (!sentences.length) throw new UserError(`Không lấy được từ nào từ giọng của ${rel(af)}.`, skipped.length ? skipped.join('; ') : 'audio.json chưa có khóa "voice" (hoặc voice: null).', EXIT_MISSING);
  sentences.sort((a, b) => a.words[0].t0 - b.words[0].t0);

  // 2. chia khối
  const chars = (ws) => glyphLen(ws.map((w) => w.w).join(' '));
  const fits = (ws) => { const L = wrapLines(ws.map((w) => w.w), maxLine); return L.length <= 2 && L.every((l) => glyphLen(l) <= maxLine) && ws[ws.length - 1].t1 - ws[0].t0 <= maxDur; };
  const split = (ws) => {
    if (ws.length <= 1 || fits(ws)) return [ws];
    let best = null;
    const tot = chars(ws);
    for (let i = 1; i < ws.length; i++) {
      const a = ws.slice(0, i), b = ws.slice(i), last = ws[i - 1].w;
      const score = Math.abs(chars(a) - chars(b)) / tot - (SENT_END.test(last) ? 0.5 : SOFT_END.test(last) ? 0.3 : 0);
      if (!best || score < best.s) best = { s: score, i };
    }
    return [...split(ws.slice(0, best.i)), ...split(ws.slice(best.i))];
  };
  const cues = [];
  for (const s of sentences) for (const ws of split(s.words)) cues.push({ t0: ws[0].t0, t1: ws[ws.length - 1].t1, speechEnd: ws[ws.length - 1].t1, lines: wrapLines(ws.map((w) => w.w), maxLine), words: ws });
  cues.sort((a, b) => a.t0 - b.t0);
  // 3. kéo đuôi cho đủ thời lượng tối thiểu và tốc độ đọc
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i], n = glyphLen(c.lines.join(' '));
    const want = Math.max(c.t1, c.t0 + minDur, c.t0 + n / maxCps);
    let lim = c.t0 + maxDur;
    if (i + 1 < cues.length) lim = Math.min(lim, cues[i + 1].t0);
    if (film != null) lim = Math.min(lim, film);
    c.t1 = Math.max(Math.min(want, lim), Math.min(c.t1, lim));
  }
  // 4. kiểm
  const warns = [];
  cues.forEach((c, i) => {
    const n = glyphLen(c.lines.join(' ')), d = c.t1 - c.t0, cps = n / d, id = `khối ${i + 1} "${c.lines.join(' / ')}"`;
    c.cps = cps; c.dur = d;
    if (c.lines.length > 2 || c.lines.some((l) => glyphLen(l) > maxLine)) warns.push(`${id}: quá ${maxLine} ký tự/dòng hoặc > 2 dòng (một từ quá dài?)`);
    if (d < minDur - 1e-6) warns.push(`${id}: chỉ ${d.toFixed(2)} s (< ${minDur} s; khối sau bắt đầu quá sát)`);
    if (d > maxDur + 1e-6) warns.push(`${id}: ${d.toFixed(2)} s (> ${maxDur} s)`);
    if (cps > maxCps + 1e-6) warns.push(`${id}: ${cps.toFixed(1)} ký tự/giây (> ${maxCps}; giọng đọc nhanh hơn chuẩn đọc phụ đề, không còn chỗ kéo đuôi)`);
    if (film != null && c.t0 >= film) warns.push(`${id}: bắt đầu sau cuối phim (${film.toFixed(2)} s)`);
  });
  for (const s of skipped) warns.push(s);

  // 5. ghi
  const srt = cues.map((c, i) => `${i + 1}\n${srtTime(c.t0)} --> ${srtTime(c.t1)}\n${c.lines.join('\n')}\n`).join('\n');
  const srtFile = path.join(p.outDir, `${p.name}.de.srt`);
  writeAtomic(srtFile, '﻿' + srt);
  let tlFile = null, tlWritten = false;
  if (!opt['no-timeline']) {
    tlFile = path.join(p.dir, 'voice.timeline.json');
    const tl = { note: 'SINH TỰ ĐỘNG bởi kit/tools/make_srt.mjs từ audio.json + voice.json của giọng (mốc theo GIÂY PHIM). Đừng sửa tay: sửa audio.json rồi chạy lại make_srt (build.mjs tự chạy).',
      sentences: sentences.map((s) => ({ text: s.text, start: +s.words[0].t0.toFixed(3), end: +s.words[s.words.length - 1].t1.toFixed(3), words: s.words.map((w) => ({ word: w.w, start: +w.t0.toFixed(3), end: +w.t1.toFixed(3) })) })) };
    tlWritten = writeAtomic(tlFile, JSON.stringify(tl, null, 1) + '\n');
  }
  const maxC = Math.max(...cues.map((c) => c.cps)), minD = Math.min(...cues.map((c) => c.dur)), maxD = Math.max(...cues.map((c) => c.dur));
  say(`make_srt ${p.name}: ${cues.length} khối từ ${sentences.length} câu (${segs.length} đoạn giọng)${film != null ? ` · phim ${film.toFixed(2)} s` : ''}`);
  for (const c of cues) say(`  ${srtTime(c.t0)} → ${srtTime(c.t1)}  ${c.dur.toFixed(2)} s  ${c.cps.toFixed(1)} kt/s  ${c.lines.join(' | ')}`);
  say(`  dài ${minD.toFixed(2)}–${maxD.toFixed(2)} s · tốc độ lớn nhất ${maxC.toFixed(1)} ký tự/giây (chuẩn ≤ ${maxCps}) · ≤ 2 dòng × ${maxLine}`);
  for (const w of warns) warn(w);
  say(`→ ${rel(srtFile)}${tlFile ? ` · ${rel(tlFile)}${tlWritten ? '' : ' (không đổi)'}` : ''}`);
  const ok = !(opt.strict && warns.length);
  writeReport(p, 'make_srt', { ok, file: rel(srtFile), cues: cues.length, maxCps: +maxC.toFixed(2), warns,
    ...(ok ? { summary: `${cues.length} khối, ${minD.toFixed(1)}–${maxD.toFixed(1)} s, ≤ ${maxC.toFixed(1)} kt/s${warns.length ? `, ${warns.length} cảnh báo` : ''} → ${rel(srtFile)}` } : { reason: `${warns.length} cảnh báo phụ đề (--strict)` }) });
  return ok ? 0 : EXIT_SRT_STRICT;
});
