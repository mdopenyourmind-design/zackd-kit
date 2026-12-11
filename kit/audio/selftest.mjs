#!/usr/bin/env node
// kit/audio/selftest.mjs — M15 Zack D (viết mới). Tự kiểm module âm thanh + xuất bộ file CHO NGƯỜI NGHE DUYỆT.
//
//   node kit/audio/selftest.mjs [--out <thư mục>]      (mặc định projects/_audiotest/_work/audio/catalog)
//
// 1. Nhạc: 4 mood × {15, 30, 60} s -> đúng số mẫu, mẫu đầu/cuối = 0, nhảy lớn nhất ở 20 ms đầu/cuối (click), tempo trong khoảng ±8 %,
//    hai lần dựng trùng từng mẫu (tất định). Ghi music_<mood>_30s.wav (4 file, đã chuẩn −20 LUFS) để nghe.
// 2. SFX: mọi loại (impact × 4 vật liệu) dựng riêng, chuẩn −20 LUFS momentary max, nối cách 0,6 s -> sfx_catalog.wav + sfx_catalog.txt
//    (mốc thời gian từng âm). Kiểm: không NaN, đỉnh < 1, tất định.
// 3. Luật thưa: 6 sự kiện khác loại trong 0,75 s -> giữ ≤ 4; impact + spark + drop cùng lúc -> giữ cả 3 (khác nhóm).
// Mã thoát: 0 đạt · 21 có mục trượt.
import fs from 'fs';
import path from 'path';
import * as S from './synth.mjs';
import { renderMusic, timing, MOODS, MOOD_NAMES } from './music.mjs';
import { SFX_TYPES, MATERIALS, plan, renderEvent, maxPerWindow, SFX_TABLE } from './sfx.mjs';
import { blocks, curve, lufs } from './meter.mjs';
import { wavBuffer } from './wav.mjs';
import { PROJECTS, parseArgs, runMain, say, relRoot, sha256, table, num, EXIT } from './util.mjs';

runMain(async () => {
  const { opt } = parseArgs(process.argv.slice(2), { value: ['out'] });
  const out = opt.out ? path.resolve(process.cwd(), opt.out) : path.join(PROJECTS, '_audiotest', '_work', 'audio', 'catalog');
  fs.mkdirSync(out, { recursive: true });
  const rows = []; let bad = 0;
  const gate = (name, ok, val) => { rows.push([name, val, ok ? 'ĐẠT' : 'TRƯỢT']); if (!ok) bad++; };
  const norm = (st, to = -20, byMomentary = false) => { const L = byMomentary ? Math.max(...curve(blocks(st), 4)) : lufs(st), g = S.dbToLin(to - L); S.gain(st.L, g); S.gain(st.R, g); return st; };
  const jump = (x, a, b) => { let m = 0; for (let i = Math.max(1, a); i < Math.min(x.length, b); i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; };

  // 1. nhạc
  for (const mood of MOOD_NAMES) for (const D of [15, 30, 60]) {
    const a = renderMusic({ duration: D, mood, seed: 'selftest' }), st = a.st, N = Math.round(D * S.SR);
    const tm = timing(D, mood, 'selftest'), M = MOODS[mood];
    const edge = Math.max(jump(st.L, 0, S.ns(0.02)), jump(st.L, N - S.ns(0.02), N));
    const ok = st.L.length === N && st.L[0] === 0 && Math.abs(st.L[N - 1]) < 1e-6 && Math.abs(st.R[N - 1]) < 1e-6 && tm.bpm >= M.bpm[0] * 0.92 - 1e-9 && tm.bpm <= M.bpm[1] * 1.08 + 1e-9;
    let det = true;
    if (D === 15) { const b = renderMusic({ duration: D, mood, seed: 'selftest' }).st; for (let i = 0; i < N && det; i++) if (b.L[i] !== st.L[i] || b.R[i] !== st.R[i]) det = false; }
    gate(`nhạc ${mood} ${D} s`, ok && det, `${st.L.length === N ? 'đúng' : 'SAI'} ${N} mẫu · ${num(tm.bpm, 1)} bpm · ${tm.bars} ô · cuối ${num(a.info.finalChordAt, 2)} s · nhảy mép ${edge.toExponential(1)}${D === 15 ? (det ? ' · tất định' : ' · KHÔNG tất định') : ''}`);
    if (D === 30) fs.writeFileSync(path.join(out, `music_${mood}_30s.wav`), wavBuffer(norm(st)));
  }

  // 2. SFX catalog
  const items = [];
  for (const type of SFX_TYPES) {
    if (type === 'impact') for (const material of Object.keys(MATERIALS)) items.push({ type, material, label: `impact/${material}` });
    else items.push({ type, label: type, ...(type === 'heartbeat' ? { count: 2, bpm: 72 } : {}) });
  }
  const parts = [], marks = [];
  let tcur = 0.5, okAll = true;
  for (const [k, it] of items.entries()) {
    const x = { ...it, i: k, t: 0, gainDb: 0, dur: SFX_TABLE[it.type].dur ?? null, pan: 0, seed: S.derive('catalog', it.label), vary: 0.5 };
    const ev = renderEvent(x), ev2 = renderEvent(x);
    const st = ev.st, A = sha256(wavBuffer(st)), B = sha256(wavBuffer(ev2.st));
    let nan = false; for (const c of [st.L, st.R]) for (const v of c) if (!Number.isFinite(v)) nan = true;
    const padSt = S.stereo(Math.max(st.L.length, S.ns(0.5))); S.addStereo(padSt, st, 0, 1); norm(padSt, -20, true);
    const pk = S.peakOf(padSt), ok = !nan && pk < 1 && A === B;
    if (!ok) okAll = false;
    parts.push({ st: padSt, at: tcur }); marks.push(`${tcur.toFixed(2)} s\t${it.label}${ev.src ? '\t' + ev.src : ''}\tđỉnh ${num(20 * Math.log10(pk), 1)} dBFS sau chuẩn −20 LUFS-M`);
    tcur += padSt.L.length / S.SR + 0.6;
  }
  const cat = S.stereo(S.ns(tcur + 0.3)); for (const p of parts) S.addStereo(cat, p.st, S.ns(p.at), 1);
  fs.writeFileSync(path.join(out, 'sfx_catalog.wav'), wavBuffer(cat));
  fs.writeFileSync(path.join(out, 'sfx_catalog.txt'), 'Mốc trong sfx_catalog.wav (mỗi âm chuẩn −20 LUFS momentary max, cách 0,6 s)\n' + marks.join('\n') + '\n');
  gate('SFX: mọi loại dựng được, không NaN, đỉnh < 0 dBFS, tất định', okAll, `${items.length} âm (13 loại, impact × 4 vật liệu)`);

  // 3. luật thưa
  const pops = ['impact', 'whoosh', 'spark', 'pop', 'heartbeat', 'alert'].map((type, i) => ({ t: 2 + i * 0.15, type }));
  const p1 = plan(pops, 's'), w1 = maxPerWindow(p1.kept.map((x) => x.t));
  gate('thưa: 6 loại khác nhóm trong 0,75 s -> ≤ 4', w1.max <= 4, `giữ ${p1.kept.length}, bỏ ${p1.dropped.length} (${[...new Set(p1.dropped.map((d) => d.dropped))].join('; ')})`);
  const p2 = plan([{ t: 1, type: 'impact', material: 'metal' }, { t: 1, type: 'spark' }, { t: 1, type: 'drop' }], 's');
  gate('chồng khác nhóm: impact + spark + drop cùng lúc', p2.kept.length === 3, `giữ ${p2.kept.map((x) => x.type).join(' + ')}`);
  const p3 = plan([{ t: 1, type: 'impact', material: 'metal' }, { t: 1.05, type: 'squish' }], 's');
  gate('trùng nhóm "hit" < 120 ms -> bỏ cái yếu', p3.kept.length === 1 && p3.kept[0].type === 'impact', `giữ ${p3.kept.map((x) => x.type).join(', ')}`);

  say('selftest kit/audio\n' + table(['Mục', 'Đo được', 'Kết quả'], rows));
  say(`→ ${relRoot(out)}/ (music_<mood>_30s.wav × 4, sfx_catalog.wav + .txt) — CẦN NGƯỜI NGHE DUYỆT`);
  return bad ? EXIT.QA_FAIL : 0;
});
