#!/usr/bin/env node
// build.mjs — MỘT LỆNH dựng video. Từ 2026-12-08 (quyết định chủ dự án) MẶC ĐỊNH KHÔNG CHẠY CỔNG KIỂM NÀO: người dựng làm cảnh
//   chuẩn ngay từ đầu, bản 1080 hoàn chỉnh được đưa người dùng tự xem bằng mắt. Mặc định chỉ có các bước SẢN XUẤT:
//   phụ đề (make_srt, chỉ tạo file) → chụp + mã hoá theo shot (bộ đệm _cache) → ghép → (có audio.json) dựng tiếng (chuẩn hoá
//   −14 LUFS / TP ≤ −1,5 là XỬ LÝ, không phải cổng) → ghép tiếng
//   = out/<dự án>_1080x1920_60_audio.mp4 (BẢN XEM cho người dùng; _2160x3840_60_audio.mp4 khi --scale 2) + out/<dự án>.de.srt.
//   Vẫn DỪNG khi không ra được video: cảnh ném lỗi JS (in tên shot + giây), ffmpeg lỗi, thiếu file tiếng, audio.json sai.
// --qa: bật lại TOÀN BỘ cổng như trước 2026-12-08: lint → qa_facts → qa_rhythm (cảnh báo) → make_srt → qa_motion → qa_physics
//   → tất định → chụp (khung mẫu kiểm lại đoạn dùng lại + PSNR từng đoạn mới) → ghép → ffprobe → màu (PSNR) → sáng + mờ tiền cảnh
//   → vùng an toàn → dải khung → dựng tiếng → qa_audio → mux → verify_mp4 --loud. Cổng nào trượt thì DỪNG và in lý do.
// --review: lối tắt "bản xem cho người dùng" = đúng mặc định (1080×1920, đủ khung, có tiếng + SRT, không cổng), nhưng báo lỗi nếu
//   đi kèm cờ làm bản xem thiếu (--draft, --every, --only, --no-audio, --scale ≠ 1, --audio).
// Chạy từ thư mục gốc:
//   node kit/tools/build.mjs <dự án> [--review | --draft] [--qa] [--every 4] [--only <idCảnh>] [--scale 2] [--audio nhac.wav] [--nvenc]
//        [--crf 16] [--strict] [--keep-frames] [--skip-motion] [--skip-physics] [--no-audio] [--fresh] [--no-cache] [--no-probe] [--port 8850]
// BỘ NHỚ ĐỆM THEO SHOT (mặc định, shots.mjs): mỗi shot chụp + mã hoá thành một đoạn trong projects/<dự án>/_cache/<cấu hình>/,
//   ghép bằng concat stream-copy; sửa 1 shot thì chỉ shot đó được chụp lại (hash như cũ). --fresh: bỏ qua đệm (chụp lại hết).
//   --no-cache: chạy kiểu cũ (capture.mjs → encode.mjs một mạch). Tự về kiểu cũ khi --only hoặc --audio.
//   Không --qa: không vẽ lại 3 khung mẫu, không đo PSNR đoạn (chỉ hash quyết định dùng lại). --qa --no-probe: bỏ riêng khung mẫu.
// --no-audio: không chạy chuỗi âm thanh dù có audio.json. Mã thoát: 22 thiếu file, 23 audio.json sai, 24 mux; với --qa thêm
//   21 qa_audio, 25 verify_mp4, 11 qa_facts. make_srt (và qa_rhythm khi --qa) chỉ CẢNH BÁO (không làm hỏng build).
// --draft: chụp thưa (mặc định cứ 4 khung lấy 1), KHÔNG tiếng, ra …_draft.mp4 — chỉ để người dựng xem nhanh, KHÔNG gửi người dùng.
// --skip-motion / --skip-physics (chỉ có nghĩa khi --qa): bỏ cổng qa_motion / qa_physics. --strict (khi --qa) còn làm
//   qa_physics trượt khi có cảnh chưa khai config.physics (mặc định chỉ cảnh báo).
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { FPS, ROOT, TOOLS, UserError, dur, frameName, framesDir, num, numOpt, parseArgs, portOpt, readReport, rel, resolveProject, rmrf, runMain, say, scaleOpt, writeReport } from './lib/common.mjs';
import { psnrImageVsVideo } from './lib/ff.mjs';
import { makeSheet } from './sheet.mjs';

const child = (script, args) => new Promise((resolve) => {
  const c = spawn(process.execPath, [path.join(TOOLS, script), ...args], { stdio: 'inherit', cwd: ROOT, windowsHide: true });
  c.on('close', (code, sig) => resolve(code ?? (sig ? 130 : 1)));
  c.on('error', () => resolve(1));
});

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['only', 'scale', 'every', 'port', 'audio', 'crf'], bool: ['draft', 'review', 'qa', 'nvenc', 'strict', 'keep-frames', 'skip-motion', 'skip-physics', 'no-audio', 'fresh', 'no-cache', 'no-probe'], tool: 'build.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });
  const port = portOpt(opt), scale = scaleOpt(opt);
  const qa = !!opt.qa;
  if (opt.review) {
    const bad = [opt.draft && '--draft', opt.every !== undefined && '--every', opt.only && '--only', opt['no-audio'] && '--no-audio', scale !== 1 && `--scale ${scale}`, opt.audio && '--audio'].filter(Boolean);
    if (bad.length) throw new UserError(`--review là bản xem 1080 đủ khung có tiếng; không đi cùng ${bad.join(', ')}.`, `Bỏ ${bad.join(', ')} (4K: --scale 2 không kèm --review; nháp: --draft không kèm --review).`);
  }
  const draft = !!opt.draft || opt.every !== undefined;
  const every = draft ? numOpt(opt, 'every', 4, { min: 2, max: 60, int: true }) : 1;
  if (opt.audio && !fs.existsSync(path.resolve(process.cwd(), opt.audio))) throw new UserError(`Không thấy file âm thanh ${opt.audio}.`, 'Ghi đúng đường dẫn (tính từ thư mục đang đứng).');
  // dọn báo cáo cũ để bảng tóm tắt không lẫn lần trước
  for (const t of ['lint', 'qa_facts', 'qa_rhythm', 'make_srt', 'qa_motion', 'qa_physics', 'determinism', 'capture', 'encode', 'verify', 'color', 'qa_frame', 'qa_safe', 'sheet', 'audio_render', 'qa_audio', 'mux', 'verify_mp4', 'backend']) { try { fs.rmSync(path.join(p.workDir, 'reports', `${t}${p.only ? '_' + p.only : ''}.json`)); } catch {} }

  const common = [p.name, '--port', String(port), ...(p.only ? ['--only', p.only] : [])];
  const sc = scale > 1 ? ['--scale', String(scale)] : [];
  const ev = every > 1 ? ['--every', String(every)] : [];
  let video = null, manifest = null;
  // bộ nhớ đệm theo shot: mặc định; kiểu cũ khi --no-cache, --only (MP4 một cảnh, timeline phái sinh) hoặc --audio (encode.mjs ghép tiếng lúc mã hoá)
  const cacheOn = !opt['no-cache'] && !p.only && !opt.audio;
  const cacheWhyOff = opt['no-cache'] ? '--no-cache' : p.only ? '--only' : opt.audio ? '--audio' : '';
  const encOpts = [...(opt.nvenc ? ['--nvenc'] : []), ...(opt.crf ? ['--crf', String(opt.crf)] : [])];
  // ---- chuỗi âm thanh / phụ đề / số liệu: chỉ bật khi dự án có file tương ứng
  const audioFile = path.join(p.dir, 'audio.json'), factsFile = path.join(p.dir, 'facts.json');
  const hasAudio = fs.existsSync(audioFile), hasFacts = fs.existsSync(factsFile);
  let hasVoiceData = false;
  if (hasAudio) {
    try {
      const a = JSON.parse(fs.readFileSync(audioFile, 'utf8').replace(/^\uFEFF/, ''));
      for (const v of a.voice == null ? [] : [].concat(a.voice)) {
        const f = v?.file && [path.isAbsolute(v.file) ? v.file : null, path.resolve(p.dir, v.file), path.resolve(ROOT, v.file)].find((c) => c && fs.existsSync(c));
        if (f && fs.existsSync(path.join(path.dirname(f), 'voice.json'))) hasVoiceData = true;
      }
    } catch { /* audio.json hỏng: audio_render sẽ báo mã 23 */ }
  }
  const audioSkip = !hasAudio ? 'dự án không có audio.json' : opt['no-audio'] ? 'bỏ qua do --no-audio' : draft ? 'bỏ qua ở --draft (chỉ ghép tiếng bản đủ)' : p.only ? 'bỏ qua khi --only (MP4 ngắn hơn phim)' : opt.audio ? 'bỏ qua do đã ghép --audio' : false;
  const audioOut = () => video.replace(/\.mp4$/i, '_audio.mp4');
  const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  const auDir = path.join(p.workDir, 'audio');
  // đệm: mọi shot đã có đoạn trong _cache (tạo trong một build đã qua qa_motion / qa_physics / tất định) → 3 cổng đó không có
  // gì mới để kiểm: bỏ qua. Nếu lưới an toàn của shots.mjs (khung mẫu) buộc chụp lại, 3 cổng được CHẠY BÙ ngay sau bước chụp.
  // sau bước ghép: biết đường dẫn MP4 + số khung (cho mux, và cho các cổng khi --qa)
  const afterEncode = (code) => {
    if (code !== 0) return code;
    const enc = readReport(p, 'encode'); video = path.join(ROOT, enc.file);
    manifest = cacheOn ? { frames: enc.frames, chunks: enc.chunks } : JSON.parse(fs.readFileSync(path.join(framesDir(p, { scale, every }), 'capture.json'), 'utf8'));
    return 0;
  };
  let cleanAll = false;
  if (qa && cacheOn && !opt.fresh) {
    try { fs.rmSync(path.join(p.workDir, 'reports', 'shots_plan.json')); } catch {}
    say('Kiểm đệm theo shot (shots.mjs --plan):');
    const c = await child('shots.mjs', [p.name, ...sc, ...ev, '--plan', ...encOpts]);
    cleanAll = c === 0 && !!readReport(p, 'shots_plan')?.allHitGated;
  }
  const cacheSkip = cleanAll ? 'mọi shot dùng lại đệm đã qua cổng này (0 shot đổi) — chạy bù nếu phải chụp lại' : false;
  const gatedArg = qa && cacheOn && !cleanAll && !opt['skip-motion'] && !opt['skip-physics'] ? ['--gated'] : [];
  const userSkip = { qa_motion: opt['skip-motion'] && 'bỏ qua do --skip-motion', qa_physics: opt['skip-physics'] && 'bỏ qua do --skip-physics', determinism: draft && 'bỏ qua ở --draft' };
  const stages = [
    { key: 'lint', gate: true, name: 'Lint (cấm ngẫu nhiên / đồng hồ)', run: () => child('lint.mjs', [p.name, ...(p.only ? ['--only', p.only] : [])]) },
    { key: 'qa_facts', gate: true, name: 'Số liệu có nguồn (qa_facts)', skip: !hasFacts && 'dự án không có facts.json', run: () => child('qa_facts.mjs', [p.name, '--report', ...(opt.strict ? ['--strict'] : [])]) },
    { key: 'qa_rhythm', gate: true, name: 'Nhịp cắt (qa_rhythm, chỉ cảnh báo)', soft: true, skip: p.only && 'bỏ qua khi --only', run: () => child('qa_rhythm.mjs', [p.name, '--report']) },
    { key: 'make_srt', name: 'Phụ đề .de.srt (make_srt)', soft: true, skip: !hasVoiceData && (hasAudio ? 'audio.json không có giọng kèm voice.json' : 'dự án không có audio.json'), run: () => child('make_srt.mjs', [p.name]) },
    { key: 'qa_motion', gate: true, name: 'Chuyển động camera (qa_motion)', deferrable: true, skip: userSkip.qa_motion || cacheSkip, run: () => child('qa_motion.mjs', common) },
    { key: 'qa_physics', gate: true, name: 'Vật lý: xuyên vật / lơ lửng / rơi (qa_physics)', deferrable: true, skip: userSkip.qa_physics || cacheSkip, run: () => child('qa_physics.mjs', [...common, ...(opt.strict ? ['--strict'] : [])]) },
    { key: 'determinism', gate: true, name: 'Tất định (2 tiến trình × 2 lần vẽ, 3 mốc)', deferrable: true, skip: userSkip.determinism || cacheSkip, run: () => child('determinism.mjs', [...common, ...sc, '--n', '3']) },
    cacheOn
      ? { key: 'capture', name: 'Chụp + mã hoá theo shot (đệm _cache)', run: () => child('shots.mjs', [p.name, '--port', String(port), ...sc, ...ev, '--no-join', ...encOpts, ...gatedArg, ...(opt.fresh ? ['--fresh'] : []), ...(qa ? ['--qa'] : []), ...(qa && opt['no-probe'] ? ['--no-probe'] : []), ...(opt['keep-frames'] ? ['--keep-frames'] : [])]) }
      : { key: 'capture', name: `Chụp khung PNG (không đệm: ${cacheWhyOff})`, run: () => child('capture.mjs', [...common, ...sc, ...ev, ...(opt.fresh ? ['--fresh'] : [])]) },
    cacheOn
      ? { key: 'encode', name: 'Ghép các đoạn (concat stream-copy)', run: () => child('shots.mjs', [p.name, ...sc, ...ev, '--join', ...encOpts]).then(afterEncode) }
      : { key: 'encode', name: 'Ghép MP4 (H.264, BT.709)', run: () => child('encode.mjs', [p.name, ...(p.only ? ['--only', p.only] : []), ...sc, ...ev, ...(opt.audio ? ['--audio', path.resolve(process.cwd(), opt.audio)] : []), ...encOpts]).then(afterEncode) },
    { key: 'verify', gate: true, name: 'ffprobe (khổ, fps, số khung, màu)', run: async () => {
      return child('verify.mjs', [video, '--frames', String(manifest.frames), ...sc, '--project', p.name, ...(p.only ? ['--only', p.only] : []), ...(opt.audio ? ['--audio'] : [])]);
    } },
    { key: 'color', gate: true, name: 'Màu: PSNR khung PNG ↔ khung MP4', run: async () => {
      if (cacheOn) {
        // đệm: mỗi đoạn có ảnh mẫu (khung giữa, PNG gốc) → so với khung ĐÚNG CHỈ SỐ TOÀN PHIM của phim đã ghép: bắt cả lệch màu
        // lẫn lệch/mất/lặp khung ở chỗ nối (lệch 1 khung ≈ 20 dB).
        const f2 = (x) => (x === Infinity ? 'vô cực' : num(x, 2) + ' dB');
        let min = Infinity, minFull = Infinity, worst = '';
        for (const c of manifest.chunks) {
          const db = await psnrImageVsVideo(path.join(ROOT, c.ref), video, c.refGlobal, { area: [270 * scale, 480 * scale] });
          const full = await psnrImageVsVideo(path.join(ROOT, c.ref), video, c.refGlobal);
          say(`PSNR (RGB, 1/4 khung) ảnh mẫu shot ${c.id} ↔ khung ${c.refGlobal} của phim ghép: ${f2(db)} (toàn khung ${f2(full)})`);
          if (db < min) { min = db; worst = `${c.id} @ khung ${c.refGlobal}`; }
          minFull = Math.min(minFull, full);
        }
        const ok = min >= 38;
        say(ok ? `ĐẠT: thấp nhất ${f2(min)} ≥ 38 dB (${manifest.chunks.length} shot, không lệch màu / lệch khung ở chỗ nối).` : `TRƯỢT: ${worst} chỉ ${f2(min)} < 38 dB.`);
        writeReport(p, 'color', ok ? { ok, psnr: min, psnrFull: minFull, summary: `thấp nhất ${f2(min)} trên ${manifest.chunks.length} shot (1/4 khung; toàn khung ≥ ${f2(minFull)})` } : { ok, psnr: min, psnrFull: minFull, reason: `PSNR 1/4 khung ${f2(min)} < 38 ở ${worst} — nghi lệch màu hoặc lệch khung ở chỗ nối` });
        if (!ok) say('→ Cách sửa: chạy lại với --fresh; nếu vẫn trượt, dùng --no-cache và báo người viết kit.');
        return ok ? 0 : 3;
      }
      const dir = framesDir(p, { scale, every });
      const kMid = Math.floor(Math.floor((manifest.frames - 1) / every) / 2), png = path.join(dir, frameName(kMid));
      const outIdx = kMid * every;     // nháp: ảnh k được giữ từ khung k·every
      // So ở 1/4 khung (co trung bình vùng). Ảnh nhiều chi tiết nhỏ (mặt nước) mất chi tiết khi nén crf 16 nên PSNR toàn khung chỉ
      // ≈ 35 dB dù màu đúng, mà sai ma trận (BT.601) cũng ≈ 30–34 dB → hai nhóm chồng nhau. Ở 1/4 khung: đúng 42–49 dB,
      // sai ma trận 30–35 dB, lệch 1 khung ≈ 20 dB (đo trên projects/mau). PSNR toàn khung vẫn in để tham khảo.
      const db = await psnrImageVsVideo(png, video, outIdx, { area: [270 * scale, 480 * scale] });
      const full = await psnrImageVsVideo(png, video, outIdx);
      const ok = db >= 38, f2 = (x) => (x === Infinity ? 'vô cực' : num(x, 2) + ' dB');
      say(`PSNR (RGB, 1/4 khung) ${frameName(kMid)} ↔ khung ${outIdx} của MP4: ${f2(db)} (toàn khung ${f2(full)}) ${ok ? '— ĐẠT (≥ 38 dB, không lệch màu)' : '— TRƯỢT (< 38 dB)'}`);
      writeReport(p, 'color', ok ? { ok, psnr: db, psnrFull: full, summary: `${f2(db)} ở khung ${outIdx} (1/4 khung; toàn khung ${f2(full)})` } : { ok, psnr: db, psnrFull: full, reason: `PSNR 1/4 khung ${f2(db)} < 38 — nghi lệch màu (ma trận YUV) hoặc lệch khung` });
      if (!ok) say('→ Cách sửa: chỉ ghép bằng encode.mjs (BT.709 tường minh); nếu vẫn trượt, xóa thư mục khung và chụp lại.');
      return ok ? 0 : 3;
    } },
    { key: 'qa_frame', gate: true, name: 'Sáng / cháy trắng / mờ tiền cảnh', run: () => child('qa_frame.mjs', [...common, ...(opt.strict ? ['--strict'] : [])]) },
    { key: 'qa_safe', gate: true, name: 'Vùng an toàn Shorts', run: () => child('qa_safe.mjs', common) },
    { key: 'sheet', gate: true, name: 'Dải khung (contact sheet)', run: async () => {
      const r = await makeSheet(video, { n: 12, cols: 6, w: 270 });
      say(`Đã ghi ${rel(r.out)} (12 khung, 6×2, mỗi khung 270×480).`);
      writeReport(p, 'sheet', { ok: true, file: rel(r.out), summary: rel(r.out) });
      return 0;
    } },
    // ---- âm thanh (kit/audio, M15): mã thoát giữ nguyên 21–25
    { key: 'audio_render', name: 'Dựng tiếng (nhạc + SFX + giọng)', skip: audioSkip, run: async () => {
      const c = await child('audio_render.mjs', ['--project', p.name, '--quiet']);
      const m = readJ(path.join(auDir, 'mix.json'));
      if (!c && m) writeReport(p, 'audio_render', { ok: true, summary: `mix.wav ${num(m.measured?.ffmpeg?.I)} LUFS · TP ${num(m.measured?.ffmpeg?.TP)} dBTP · ${m.sfx?.kept?.length ?? '?'} SFX` });
      return c;
    } },
    { key: 'qa_audio', gate: true, name: 'Kiểm tiếng (qa_audio)', skip: audioSkip, run: async () => {
      const c = await child('qa_audio.mjs', ['--project', p.name]);
      const q = readJ(path.join(auDir, 'qa_audio.json'));
      if (q) writeReport(p, 'qa_audio', c ? { ok: false, reason: `qa_audio TRƯỢT: ${q.gates.filter((g) => g.status === 'TRƯỢT').map((g) => g.name).join(', ')}` } : { ok: true, summary: `${num(q.measured.I)} LUFS · TP ${num(q.measured.TP)} dBTP · ${q.gates.filter((g) => g.status === 'CẢNH BÁO').length} cảnh báo` });
      return c;
    } },
    { key: 'mux', name: 'Ghép tiếng vào MP4 (mux)', skip: audioSkip, run: async () => {
      const c = await child('mux.mjs', ['--project', p.name, '--force', '--video', video]);
      if (!c) writeReport(p, 'mux', { ok: true, summary: rel(audioOut()) });
      return c;
    } },
    { key: 'verify_mp4', gate: true, name: 'Kiểm MP4 có tiếng (verify_mp4 --loud)', skip: audioSkip, run: async () => {
      const c = await child('verify_mp4.mjs', [audioOut(), '--loud', '--frames', String(manifest.frames), ...(scale > 1 ? ['--w', String(1080 * scale), '--h', String(1920 * scale)] : [])]);
      if (!c) writeReport(p, 'verify_mp4', { ok: true, summary: 'H.264 + AAC 48 kHz stereo, −14 ± 1 LUFS, TP ≤ −1,5 dBTP' });
      return c;
    } },
  ].filter((s) => qa || !s.gate);

  say(`DỰNG ${p.name}${p.only ? ` · chỉ cảnh ${p.only}` : ''}${draft ? ` · NHÁP (1/${every} khung, không tiếng — KHÔNG gửi người dùng)` : ''}${scale > 1 ? ` · scale ${scale}` : ''} · ${cacheOn ? `đệm theo shot${opt.fresh ? ' (--fresh: chụp lại hết)' : ''}` : `không đệm (${cacheWhyOff})`} · cổng ${port}`);
  say(qa ? 'Cổng kiểm: BẬT (--qa) — mọi cổng như trước 2026-12-08, trượt là dừng.' : 'Cổng kiểm: TẮT (mặc định từ 2026-12-08) — chỉ các bước sản xuất; người dùng tự xem bản 1080 bằng mắt. Bật lại: --qa.');
  const T0 = Date.now(), table = [];
  const stageKind = (name) => (stages.find((x) => x.name === name)?.gate ? 'cổng' : 'bước');
  let failed = null;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    say(`\n── [${i + 1}/${stages.length}] ${s.name} ${'─'.repeat(Math.max(2, 50 - s.name.length))}`);
    if (s.skip) { say(`Bỏ qua: ${s.skip}.`); table.push([s.name, 'BỎ QUA', s.skip, '']); continue; }
    const t0 = Date.now();
    let code;
    try { code = await s.run(); } catch (e) { code = e instanceof UserError ? (e.code || 1) : 1; console.error(`LỖI: ${e.message}${e.hint ? `\n→ Cách sửa: ${e.hint}` : ''}`); }
    const rep = readReport(p, s.key);
    const el = (Date.now() - t0) / 1000;
    if (code !== 0 && s.soft) {   // cổng chỉ cảnh báo: in, ghi vào bảng, đi tiếp
      table.push([s.name, 'C.BÁO', rep?.reason || rep?.summary || `mã thoát ${code} — xem thông báo phía trên (không chặn build)`, dur(el)]);
      continue;
    }
    if (code !== 0) {
      const why = code === 130 ? 'người dùng dừng (Ctrl+C) — chạy lại để làm tiếp' : rep?.reason || `mã thoát ${code}, xem thông báo phía trên`;
      table.push([s.name, 'TRƯỢT', why, dur(el)]);
      failed = { stage: s.name, why, code };
      break;
    }
    const extra = (s.key === 'qa_safe' || s.key === 'make_srt') && rep?.warns?.length ? ` (${rep.warns.length} cảnh báo)` : s.key === 'qa_rhythm' && rep?.warnings?.length ? ` (${rep.warnings.length} cảnh báo)` : '';
    table.push([s.name, 'ĐẠT', (rep?.summary || '') + extra, dur(el)]);
    if (s.key === 'capture' && cleanAll && readReport(p, 'capture')?.rendered?.length) {
      const redo = stages.slice(0, i).filter((x) => x.deferrable && !userSkip[x.key]).map((x) => ({ ...x, skip: false, name: `${x.name} — chạy bù` }));
      if (redo.length) { say(`Khung mẫu buộc chụp lại ${readReport(p, 'capture').rendered.join(', ')} → chạy bù ${redo.length} cổng đã bỏ qua.`); stages.splice(i + 1, 0, ...redo); }
    }
    if (s.key === 'qa_frame' && rep?.blur) table.push(['  └ Mờ tiền cảnh', rep.blur.status === 'skip' ? 'BỎ QUA' : 'ĐẠT', rep.blur.status === 'skip' ? rep.blur.note : `tối đa ${num(rep.blur.maxFgBlurPct, 1)} % < ${rep.blur.limit} %`, '']);
  }

  // dọn khung PNG khi mọi cổng đạt (ổ exFAT: tránh hàng nghìn file nhỏ nằm lại)
  let cleaned = '';
  if (!failed && !opt['keep-frames'] && !cacheOn) {   // đệm: shots.mjs tự xoá khung của đoạn ngay khi đoạn đã vào _cache
    const dir = framesDir(p, { scale, every });
    const n = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).length;
    if (await rmrf(dir)) cleaned = `Đã xóa ${n} khung PNG tạm (${rel(dir)}); thêm --keep-frames để giữ.`;
  }

  say('\n══ TÓM TẮT ══════════════════════════════════════════════════');
  const w0 = Math.max(...table.map((r) => r[0].length));
  for (const r of table) say(`  ${r[0].padEnd(w0)}  ${r[1].padEnd(7)} ${r[3].padEnd(14)} ${r[2]}`);
  // backend đồ họa thật sự đã dùng (session.mjs ghi): không khớp yêu cầu → cảnh báo to, không âm thầm
  const be = readReport(p, 'backend');
  if (be) say(be.ok && be.want === 'vulkan' ? `  Backend đồ họa: ${be.summary}` : `  !! CẢNH BÁO BACKEND ĐỒ HỌA: ${be.note} — tất định không được đảm bảo.`);
  say(`  Tổng thời gian: ${dur((Date.now() - T0) / 1000)}`);
  if (cleaned) say(`  ${cleaned}`);
  if (failed) {
    say(`\nDỪNG ở ${stageKind(failed.stage)} "${failed.stage}": ${failed.why}`);
    say('Sửa theo hướng dẫn ở trên rồi chạy lại cùng lệnh (khung đã chụp và còn đúng được giữ lại).');
    return failed.code || 1;
  }
  const cap = readReport(p, 'capture');
  if (cap?.cached) say(`  Đệm theo shot: ${cap.summary}${cap.reused?.length ? ` · dùng lại: ${cap.reused.join(', ')}` : ''}${cap.rendered?.length ? ` · chụp mới: ${cap.rendered.join(', ')}` : ''}.`);
  else if (cap?.speed) say(`  Tốc độ chụp: ${num(cap.speed, 2)} khung/giây (${cap.captured} khung mới).`);
  say(`\nXONG. Video: ${video}`);
  if (!audioSkip && fs.existsSync(audioOut())) say(`Video có tiếng: ${audioOut()}`);
  else if (hasAudio && audioSkip) say(`(Chưa ghép tiếng: ${audioSkip}.)`);
  const srtRep = readReport(p, 'make_srt');
  if (srtRep?.file) say(`Phụ đề: ${path.join(ROOT, srtRep.file)}`);
  if (qa) say(`Dải khung: ${readReport(p, 'sheet')?.file || ''}`);
  const finalMp4 = !audioSkip && fs.existsSync(audioOut()) ? audioOut() : video;
  if (draft) say(`\nNHÁP (1/${every} khung, không tiếng): chỉ để người dựng xem nhanh — KHÔNG gửi người dùng. Bản xem: node kit/tools/build.mjs ${p.name} --review`);
  else if (scale === 1 && !p.only) say(`\nBẢN XEM CHO NGƯỜI DÙNG (1080×1920, đủ khung, ${finalMp4 === video ? 'KHÔNG có tiếng' : 'có tiếng'}${qa ? '' : ', không cổng'}): ${finalMp4}${srtRep?.file ? `\n  + phụ đề ${path.join(ROOT, srtRep.file)}` : ''}`);
  return 0;
});
