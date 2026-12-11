// kit/audio/mix.mjs — M15 Zack D. Trộn giọng + nhạc + SFX, giọng làm mốc, hạ nhạc dưới giọng, master −14 LUFS / TP ≤ −1,5 dBTP.
// NGUỒN GỐC: activity() / duckCurve() / applyDuck() / hiệu chỉnh SFX theo momentary / vòng master (gain -> limiter look-ahead ->
// đo true peak bằng ffmpeg -> hạ trần) chép và sửa từ D:\kit\KURZGESAGT STYLE\tools\audio\mix.mjs. Chuẩn mức theo
// D:\kit\BUILD BASE\08_research\R8c_audio_font_vo_assets.md §6 (thoại làm mốc: nhạc ≈ 14 dB dưới giọng khi nói, SFX đỉnh ≤ đỉnh giọng − 3 dB)
// và R5_claude_code_audio_post.md §3 (−14 LUFS, TP −1,5, 48 kHz). Không dùng loudnorm của ffmpeg trong đường tạo âm: mọi bước là
// Node thuần để mix.wav trùng từng byte giữa hai lần chạy; ffmpeg chỉ GIẢI MÃ giọng/mẫu và ĐO true peak.
//
// ============================== MỤC TIÊU (chỉnh ở đây) ==============================
export const TARGET = {
  masterLufs: -14, masterTol: 1,           // tích hợp, cổng qa ±1
  tpGate: -1.5, tpTarget: -2.0,            // cổng ≤ −1,5 dBTP; limiter nhắm −2,0 để AAC (tăng 0,1–0,4 dB) vẫn ≤ −1,5
  voLufs: -16,                             // mốc: mỗi đoạn giọng chuẩn về −16 LUFS (khớp kit/voice: voice.wav −16 LUFS)
  voHpf: 80,
  bedUnderVo: 16, bedGate: [12, 20],       // nhạc dưới giọng (median momentary khi đang nói), cổng 12–20 dB
  bedAlone: -3,                            // nhạc khi không có giọng: voLufs − 3 (momentary trung vị)
  bedInPause: 4,                           // khoảng nghỉ ngắn trong câu (< gapAlone): nhạc lên thêm 4 dB so với lúc nói
  pauseMin: 0.4, gapAlone: 1.5,
  duck: { attack: 0.08, hold: 0.25, release: 0.6 },
  carve: { f: 2000, Q: 0.7, db: -4 },      // khoét nhạc quanh 2 kHz khi có giọng
  sfxPeakBelowVo: 3,                       // đỉnh mỗi SFX ≤ đỉnh giọng − 3 dB (không giọng: coi đỉnh giọng = −1,8 dBFS)
  headFade: 0.005, tailFade: 0.02, limiterRelMs: 80,
};
// =====================================================================================
import * as S from './synth.mjs';
import { blocks, curve, integrated, median } from './meter.mjs';
import { decodeMono } from './wav.mjs';
import { SFX_TABLE, GLOBAL, plan, renderEvent } from './sfx.mjs';
import { renderMusic } from './music.mjs';
import { r2, r3 } from './util.mjs';
const { SR, ns, dbToLin, linToDb } = S;
const mCurve = (st) => curve(blocks(st), 4);

/* ---------------- giọng ---------------- */
const voCache = new Map();
export function voiceDuration(abs) { if (!voCache.has(abs)) voCache.set(abs, decodeMono(abs)); return voCache.get(abs).length / SR; }
export function buildVoice(clips, N) {
  const st = S.stereo(N), placed = [];
  for (const c of clips) {
    if (!voCache.has(c.abs)) voCache.set(c.abs, decodeMono(c.abs));
    const src = voCache.get(c.abs), a = Math.round(c.in * SR), b = c.out != null ? Math.min(src.length, Math.round(c.out * SR)) : src.length;
    const x = src.slice(a, b);
    S.biquad(x, 'hp', TARGET.voHpf, 0.707);
    S.fadeEdges(x, 0.005, 0.005);                        // chỗ cắt in/out không click
    const L = integrated(blocks(x)), g = Number.isFinite(L) ? dbToLin(TARGET.voLufs + c.gainDb - L) : 1;
    S.gain(x, g);
    S.addMono(st, x, Math.round(c.offset * SR), 1, 0);
    placed.push({ file: c.file, in: r3(c.in), out: r3(b / SR), start: r3(c.offset), end: r3(c.offset + x.length / SR), lufsIn: r2(L), gainDb: r2(linToDb(g)) });
  }
  return { st, placed };
}

/* ---------------- hoạt động lời nói (offline, từ stem giọng), khung 10 ms ---------------- */
export function activity(vo, placed) {
  const F = SR / 100, nf = Math.ceil(vo.L.length / F), rms = new Float32Array(nf);
  for (let f = 0; f < nf; f++) { let s = 0, c = 0; for (let i = f * F; i < Math.min(vo.L.length, (f + 1) * F); i++) { const v = (vo.L[i] + vo.R[i]) * 0.5; s += v * v; c++; } rms[f] = c ? Math.sqrt(s / c) : 0; }
  let pk = 0; for (const v of rms) if (v > pk) pk = v;
  const thr = Math.max(dbToLin(-50), pk * dbToLin(-35));
  const speak = new Uint8Array(nf);       // nói: khung trên ngưỡng, lấp khoảng nghỉ < pauseMin
  let last = -1; for (let f = 0; f < nf; f++) if (rms[f] > thr) { if (last >= 0 && f - last <= TARGET.pauseMin * 100) for (let k = last; k <= f; k++) speak[k] = 1; speak[f] = 1; last = f; }
  const region = new Uint8Array(nf);      // vùng giọng: các đoạn gộp khi cách nhau < gapAlone
  const segs = placed.map((p) => [Math.floor(p.start * 100), Math.ceil(p.end * 100)]).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < segs.length; i++) { let [a, b] = segs[i]; if (i + 1 < segs.length && segs[i + 1][0] - b < TARGET.gapAlone * 100) b = segs[i + 1][0]; for (let f = Math.max(0, a); f < Math.min(nf, b); f++) region[f] = 1; }
  return { speak, region, nf };
}
function duckCurve(act, depthDb) {
  const { speak, region, nf } = act, T = new Float32Array(nf), pauseDb = Math.max(0, depthDb - TARGET.bedInPause);
  for (let f = 0; f < nf; f++) T[f] = speak[f] ? -depthDb : region[f] ? -pauseDb : 0;
  const la = Math.round(TARGET.duck.attack * 100), hold = Math.round(TARGET.duck.hold * 100);
  const Hh = new Float32Array(nf);
  for (let f = 0; f < nf; f++) { let m = 0; for (let k = f; k <= Math.min(nf - 1, f + la); k++) m = Math.min(m, T[k]); for (let k = Math.max(0, f - hold); k <= f; k++) m = Math.min(m, T[k]); Hh[f] = m; }
  const out = new Float32Array(nf), ka = 1 - Math.exp(-1 / (TARGET.duck.attack / 3 * 100)), kr = 1 - Math.exp(-1 / (TARGET.duck.release / 3 * 100));
  let s = Hh[0]; for (let f = 0; f < nf; f++) { s += (Hh[f] - s) * (Hh[f] < s ? ka : kr); out[f] = s; }
  return out;
}
function applyDuck(music, duckDb, depthDb) {
  const n = music.L.length, out = { L: new Float32Array(music.L), R: new Float32Array(music.R) };
  const bL = S.biquad(new Float32Array(music.L), 'bp', TARGET.carve.f, TARGET.carve.Q), bR = S.biquad(new Float32Array(music.R), 'bp', TARGET.carve.f, TARGET.carve.Q);
  for (let i = 0; i < n; i++) {
    const fpos = i / (SR / 100), f0 = Math.min(duckDb.length - 1, Math.floor(fpos)), f1 = Math.min(duckDb.length - 1, f0 + 1), u = fpos - f0;
    const d = duckDb[f0] * (1 - u) + duckDb[f1] * u, g = dbToLin(d);
    const v = Math.min(1, -d / Math.max(1, depthDb)), A = dbToLin(TARGET.carve.db * v) - 1;
    out.L[i] = (out.L[i] + A * bL[i]) * g; out.R[i] = (out.R[i] + A * bR[i]) * g;
  }
  return out;
}
/** chênh giọng − nhạc: trung vị (M_giọng − M_nhạc) trên các khối 100 ms đang nói (dùng chung cho mix và qa_audio) */
export function marginOf(vo, music, act) {
  const mv = mCurve(vo), mm = mCurve(music), d = [];
  for (let b = 3; b < mv.length; b++) { const f = Math.min(act.nf - 1, b * 10); if (act.speak[f] && mv[b] > -45) d.push(mv[b] - mm[b]); }
  return { margin: median(d), blocks: d.length };
}

/* ---------------- SFX ---------------- */
export function buildSfx(events, seed, N, voPeakDb) {
  const D = N / SR, st = S.stereo(N), { kept, dropped } = plan(events, seed), list = [];
  const capPk = dbToLin((voPeakDb ?? -1.8) - TARGET.sfxPeakBelowVo);
  for (const x of kept) {
    const ev = renderEvent(x), T = SFX_TABLE[x.type];
    const onset = x.t - ev.peak, len = ev.st.L.length / SR;
    // đuôi vượt cuối phim: bỏ nếu > 1 % năng lượng nằm sau D (không cắt đuôi âm)
    const cut = Math.max(0, Math.round((D - onset) * SR));
    if (cut < ev.st.L.length) {
      let eA = 0, eB = 0; for (let i = 0; i < ev.st.L.length; i++) { const e = ev.st.L[i] ** 2 + ev.st.R[i] ** 2; if (i < cut) eA += e; else eB += e; }
      if (eB > 0.01 * (eA + eB)) { dropped.push({ ...x, dropped: `đuôi dài ${r2(onset + len - D)} s vượt cuối phim` }); continue; }
    }
    const padSt = S.stereo(Math.max(ev.st.L.length, ns(0.5))); S.addStereo(padSt, ev.st, 0, 1);
    const Mmax = Math.max(...mCurve(padSt));
    let g = dbToLin(TARGET.voLufs + T.level + x.gainDb - Mmax); const pk = S.peakOf(ev.st) * g; let capped = false;
    if (pk > capPk) { g *= capPk / pk; capped = true; }
    S.addStereo(st, ev.st, Math.round(onset * SR), g);
    list.push({ t: r3(x.t), onset: r3(onset), type: x.type, material: x.material || undefined, src: ev.src || undefined, gainDb: x.gainDb, levelLu: T.level,
      luActual: r2(Mmax + linToDb(g) - TARGET.voLufs), peakDb: r2(linToDb(S.peakOf(ev.st) * g)), peakCapped: capped, len: r3(len) });
  }
  const w = S.reverb(st, { rt60: GLOBAL.roomRt, pre: 0.008, size: 0.6 }); S.addStereo(st, w, 0, GLOBAL.roomWet);
  dropped.sort((a, b) => a.t - b.t);
  return { st, list, dropped: dropped.map((d) => ({ t: r3(d.t), type: d.type, why: d.dropped })) };
}

/* ---------------- cả phim ---------------- */
/**
 * buildMix(cfg (từ schema.validate), { useVoice, measureTp(st)->dBTP, log }) -> { mix, stems: { music, sfx, voice }, info }
 * Stem ghi ở mức BUS (trước gain master và limiter): music + sfx + voice ≈ mix / gain master.
 */
export function buildMix(cfg, { useVoice = true, measureTp = null, log = null } = {}) {
  const D = cfg.duration, N = Math.round(D * SR), seed = cfg.seed;
  // 1. giọng (mốc)
  const clips = useVoice ? cfg.voice : [];
  const vo = buildVoice(clips, N), hasVo = vo.placed.length > 0;
  const voPeakDb = hasVo ? linToDb(S.peakOf(vo.st)) : null;
  const act = activity(vo.st, vo.placed);
  log && log(`  giọng: ${hasVo ? vo.placed.map((p) => `${p.start}–${p.end} s`).join(', ') : 'không có'}`);
  // 2. nhạc -> mức "một mình" -> hạ dưới giọng (lặp tới chênh ≈ bedUnderVo)
  let music = S.stereo(N), musicInfo = null, depth = 0, margin = null, aloneGainDb = null;
  if (cfg.music) {
    const mu = renderMusic({ duration: D, mood: cfg.music.mood, seed });
    musicInfo = mu.info;
    const aud = [...mCurve(mu.st)].filter((v) => v > -60);
    const g0 = dbToLin(TARGET.voLufs + TARGET.bedAlone + cfg.music.gainDb - (median(aud) ?? -30));
    S.gain(mu.st.L, g0); S.gain(mu.st.R, g0); aloneGainDb = r2(linToDb(g0));
    if (hasVo) {
      depth = TARGET.bedUnderVo + TARGET.bedAlone;
      for (let it = 0; it < 4; it++) {
        music = applyDuck(mu.st, duckCurve(act, depth), depth);
        margin = marginOf(vo.st, music, act).margin;
        if (margin == null || Math.abs(margin - TARGET.bedUnderVo) < 0.4) break;
        depth = Math.max(4, Math.min(30, depth + (TARGET.bedUnderVo - margin)));
      }
    } else music = mu.st;
    log && log(`  nhạc: ${mu.info.mood} ${mu.info.bpm} bpm, ${mu.info.bars} ô nhịp, hợp âm cuối ${mu.info.finalChordAt} s${hasVo ? `, hạ ${r2(depth)} dB khi nói (chênh ${r2(margin)} dB)` : ''}`);
  }
  // 3. SFX
  const sfx = buildSfx(cfg.events, seed, N, voPeakDb);
  log && log(`  SFX: giữ ${sfx.list.length}, bỏ ${sfx.dropped.length}`);
  // 4. tổng + master
  const sum = S.stereo(N);
  S.addStereo(sum, vo.st, 0, 1); S.addStereo(sum, music, 0, 1); S.addStereo(sum, sfx.st, 0, 1);
  const pre = S.peakOf(sum);
  let ceil = TARGET.tpTarget, out = null, gr = 0, tp = null, Iown = null, gainDb = 0;
  for (let pass = 0; pass < 5; pass++) {
    gainDb = TARGET.masterLufs - integrated(blocks(sum));
    const g = S.stereo(N); S.addStereo(g, sum, 0, dbToLin(gainDb));
    let lim = S.limiter(g, { ceilDb: ceil, laMs: 5, relMs: TARGET.limiterRelMs }); out = lim.st; gr = lim.maxGrDb;
    const I1 = integrated(blocks(out));
    if (Math.abs(I1 - TARGET.masterLufs) > 0.15) {
      const g2 = S.stereo(N); S.addStereo(g2, out, 0, dbToLin(TARGET.masterLufs - I1));
      lim = S.limiter(g2, { ceilDb: ceil, laMs: 5, relMs: TARGET.limiterRelMs }); out = lim.st; gr = Math.max(gr, lim.maxGrDb);
    }
    const A = ns(TARGET.headFade), B = ns(TARGET.tailFade);
    for (let i = 0; i < A; i++) { out.L[i] *= i / A; out.R[i] *= i / A; }
    for (let i = 0; i < B; i++) { const k = N - 1 - i, v = i / B; out.L[k] *= v; out.R[k] *= v; }
    Iown = integrated(blocks(out));
    tp = measureTp ? measureTp(out) : null;
    if (tp == null || tp <= TARGET.tpTarget + 0.05) break;
    ceil -= tp - TARGET.tpTarget + 0.1;
  }
  return {
    mix: out, stems: { music, sfx: sfx.st, voice: vo.st },
    info: {
      seed, duration: D, samples: N, frames: Math.round(D * 60), voiceUsed: hasVo,
      voice: { clips: vo.placed, peakDb: r2(voPeakDb), stemLufs: hasVo ? r2(integrated(blocks(vo.st))) : null },
      music: musicInfo ? { ...musicInfo, aloneGainDb, duckDepthDb: r2(depth), marginDb: r2(margin) } : null,
      sfx: { kept: sfx.list, dropped: sfx.dropped },
      master: { prePeakDb: r2(linToDb(pre)), gainDb: r2(gainDb), limiterCeilDb: r2(ceil), limiterGrDb: r2(gr), lufsNode: r2(Iown), tpFfmpeg: tp },
    },
  };
}
