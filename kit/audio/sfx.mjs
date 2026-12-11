// kit/audio/sfx.mjs — M15 Zack D. SFX theo sự kiện cho Shorts mô phỏng 3D khoa học / cơ thể người.
// NGUỒN GỐC: khung "một bảng SFX_TABLE + plan() thưa sự kiện + renderEvent()" và các công thức hit / riser / tick (counter) / pop (unit)
// chép và sửa từ D:\kit\KURZGESAGT STYLE\tools\audio\sfx.mjs. Bảng sự kiện, công thức impact (mẫu Kenney CC0), splash, drop, whoosh,
// heartbeat, squish, spark, scan, alert (dùng sfxr.mjs), nhóm trùng (group) và luật mật độ cửa sổ trượt đúng nghĩa là viết mới cho kit này.
//
// ============================== CHỈNH BẰNG TAI Ở ĐÂY (một bảng) ==============================
// level  = LU so với giọng đọc (mốc voLufs), đo trên CHÍNH sự kiện (momentary 400 ms lớn nhất). Không có giọng: vẫn so với mốc voLufs.
// cap    = số giây tối thiểu giữa hai sự kiện CÙNG loại (gần hơn -> bỏ cái yếu/ sau).
// prio   = ai thắng khi trùng (lớn thắng). group = nhóm trùng (hit | move | texture | ui | tone): hai sự kiện CÙNG nhóm cách nhau < clashMs -> bỏ cái prio thấp hơn;
//          khác nhóm thì được chồng (vd. impact + spark + drop cùng lúc là một cú va có lửa).
// anchor = 'onset' (t là lúc âm bắt đầu) | 'peak' (t là lúc âm ĐẠT ĐỈNH / tới nơi: whoosh lia máy, riser kết thúc, drop chạm đất).
// dur    = độ dài mặc định (s) cho loại có độ dài (sự kiện có thể ghi "dur").
export const SFX_TABLE = {
  impact:    { level: -4,  cap: 0.12, prio: 5.0, group: 'hit',     hpf: 30,   anchor: 'onset' },               // va chạm cứng, theo material
  hit:       { level: -5,  cap: 2.0,  prio: 4.8, group: 'hit',     hpf: 30,   anchor: 'onset' },               // nhấn mạnh (downbeat), không phải vật chạm
  squish:    { level: -10, cap: 0.3,  prio: 2.8, group: 'hit',     hpf: 50,   anchor: 'onset' },               // mô mềm bị ép / bóp
  splash:    { level: -8,  cap: 0.8,  prio: 3.0, group: 'texture', hpf: 80,   anchor: 'onset', dur: 0.9 },     // chất lỏng bắn
  drop:      { level: -14, cap: 0.6,  prio: 2.0, group: 'move',    hpf: 150,  anchor: 'peak',  dur: 0.4 },     // vật rơi (rít xuống, t = lúc chạm)
  whoosh:    { level: -11, cap: 1.0,  prio: 3.2, group: 'move',    hpf: 150,  anchor: 'peak',  dur: 0.5 },     // camera lia / whip / chuyển cảnh
  riser:     { level: -8,  cap: 4.0,  prio: 4.0, group: 'move',    hpf: 120,  anchor: 'peak',  dur: 2.0 },     // dồn lên, t = lúc kết thúc
  spark:     { level: -13, cap: 0.4,  prio: 2.2, group: 'texture', hpf: 1500, anchor: 'onset', dur: 0.6 },     // tia lửa lách tách
  pop:       { level: -16, cap: 0.2,  prio: 1.8, group: 'ui',      hpf: 250,  anchor: 'onset' },               // nhãn / chữ hiện
  tick:      { level: -18, cap: 1.0,  prio: 1.5, group: 'ui',      hpf: 300,  anchor: 'onset', dur: 1.5 },     // counter chạy (MỘT sự kiện = cả cuộn tick)
  alert:     { level: -12, cap: 1.0,  prio: 3.4, group: 'ui',      hpf: 300,  anchor: 'onset' },               // cảnh báo 2 nốt
  heartbeat: { level: -10, cap: 0.7,  prio: 2.6, group: 'tone',    hpf: 25,   anchor: 'onset' },               // lub-dub (count nhịp, bpm)
  scan:      { level: -15, cap: 1.5,  prio: 2.0, group: 'tone',    hpf: 120,  anchor: 'onset', dur: 1.6 },     // quét x-quang
};
export const GLOBAL = { maxPerSec: 4, clashMs: 120, roomRt: 0.4, roomWet: 0.12 };
// impact: vật liệu -> nhóm file Kenney (kit/audio/assets/sfx/kenney_impact) + "thân" trầm tổng hợp (Hz đầu, Hz cuối, tau s, mức)
export const MATERIALS = {
  metal: { files: ['impactMetal_heavy_', 'impactPlate_heavy_', 'impactMetal_medium_'], body: [170, 70, 0.05, 0.45], ring: true },
  wood:  { files: ['impactWood_heavy_', 'impactWood_medium_', 'impactPlank_medium_'], body: [130, 60, 0.045, 0.45] },
  glass: { files: ['impactGlass_heavy_', 'impactGlass_medium_'], body: null },
  soft:  { files: ['impactSoft_heavy_', 'impactSoft_medium_', 'impactPunch_heavy_'], body: [95, 45, 0.08, 0.6], lpf: 3500 },
};
// ===========================================================================================
import fs from 'fs';
import path from 'path';
import * as S from './synth.mjs';
import { decodeStereo } from './wav.mjs';
import { sfxrParams, sfxrRender } from './sfxr.mjs';
import { AUDIO } from './util.mjs';
const { SR, ns, osc, noise, env, mul, gain, biquad, fm, additive, stereo, addMono, fadeEdges, rng } = S;

export const SFX_TYPES = Object.keys(SFX_TABLE);
export const KENNEY_DIR = path.join(AUDIO, 'assets', 'sfx', 'kenney_impact');
const mono = (x, pan = 0) => { const st = stereo(x.length); addMono(st, x, 0, 1, pan); return st; };
const sweepExp = (a, b, dur) => (t) => a * Math.pow(b / a, Math.min(1, t / dur));
const delayInto = (dst, src, off, g = 1) => { for (let i = 0; i < src.length && off + i < dst.length; i++) if (off + i >= 0) dst[off + i] += src[i] * g; return dst; };

/* ---------- mẫu Kenney (giải mã một lần, cache theo tên file) ---------- */
const cache = new Map();
export function kenneyFiles(material) {
  const M = MATERIALS[material]; if (!M) throw new Error('material lạ: ' + material);
  const all = fs.existsSync(KENNEY_DIR) ? fs.readdirSync(KENNEY_DIR).filter((f) => f.endsWith('.ogg')).sort() : [];
  return all.filter((f) => M.files.some((pre) => f.startsWith(pre)));
}
function kenney(file) {
  if (!cache.has(file)) cache.set(file, decodeStereo(path.join(KENNEY_DIR, file)));
  const s = cache.get(file); return { L: new Float32Array(s.L), R: new Float32Array(s.R) };
}

/* ---------------- công thức: (p) -> { st, peak (s, mốc anchor 'peak') } ; p = { r, dur, pan, material, vary, count, bpm } ---------------- */
const R = {
  impact(p) {
    const mat = MATERIALS[p.material] ? p.material : 'metal', M = MATERIALS[mat], files = kenneyFiles(mat);
    if (!files.length) throw new Error(`Thiếu mẫu Kenney cho "${mat}" trong ${KENNEY_DIR}`);
    const src = files[Math.floor(p.r() * files.length)], smp = kenney(src);
    if (M.lpf) { biquad(smp.L, 'lp', M.lpf, 0.707); biquad(smp.R, 'lp', M.lpf, 0.707); }
    const d = Math.max(smp.L.length / SR, 0.45) + 0.05, n = ns(d), st = stereo(n);
    S.addStereo(st, smp, 0, 1);
    if (M.body) {   // thân trầm: cho cú va có "khối" (mẫu Kenney mỏng ở dải trầm)
      const [f0, f1, tau, g] = M.body;
      addMono(st, mul(osc('sine', sweepExp(f0, f1, tau * 2), d), env.exp(n, 0.0008, tau)), 0, g, 0);
    }
    if (M.ring) {   // thép: vành ngân inharmonic ngắn
      const f = 1150 + 500 * p.vary;
      addMono(st, mul(additive(d, f, [[1, 1, 0.22], [2.76, 0.5, 0.12], [5.4, 0.25, 0.06], [8.93, 0.1, 0.03]]), env.exp(n, 0.0005, 10)), 0, 0.07, (p.vary - 0.5) * 0.4);
    }
    return { st, peak: 0, src };
  },
  hit(p) {        // nhấn: thân sine + nứt noise + đuôi ngắn (từ kurz hit)
    const d = 0.7, n = ns(d);
    const body = mul(osc('sine', sweepExp(120, 42, 0.25), d), env.exp(n, 0.001, 0.18));
    const crack = mul(biquad(noise(n, p.r), 'bp', 1800, 0.7), env.exp(n, 0.0005, 0.02));
    const tail = mul(biquad(noise(n, p.r, 'pink'), 'lp', sweepExp(4000, 300, 0.6), 0.7), env.exp(n, 0.002, 0.15));
    const st = mono(S.mix([body, 1], [crack, 0.35], [tail, 0.25]));
    return { st: S.addStereo(st, S.reverb(st, { rt60: 0.8 }), 0, 0.3), peak: 0 };
  },
  squish(p) {     // mô mềm bị ép: noise nâu qua băng thông trượt xuống + bọt + thân trầm
    const d = 0.42, n = ns(d), x = S.zeros(n);
    delayInto(x, mul(biquad(noise(n, p.r, 'brown'), 'bp', sweepExp(1100 + 300 * p.vary, 260, 0.22), 2.2), env.exp(n, 0.004, 0.08)), 0, 3.0);
    for (const [t0, g] of [[0.035, 0.35], [0.085, 0.25], [0.15, 0.18]]) {
      const bn = ns(0.05); delayInto(x, mul(osc('sine', sweepExp(280 + 120 * p.r(), 620, 0.04), 0.05), env.exp(bn, 0.001, 0.014)), ns(t0), g);
    }
    delayInto(x, mul(osc('sine', sweepExp(115, 60, 0.1), d), env.exp(n, 0.002, 0.05)), 0, 0.5);
    return { st: mono(x, (p.vary - 0.5) * 0.3), peak: 0 };
  },
  splash(p) {     // chất lỏng: tiếng vỡ nước (noise trượt xuống) + giọt (chirp đi lên) rải 2 bên
    const d = Math.max(0.4, Math.min(2.5, p.dur)), n = ns(d), st = stereo(n);
    const burst = mul(biquad(noise(n, p.r, 'pink'), 'bp', sweepExp(2600, 650, d * 0.6), 1.1), env.exp(n, 0.003, 0.16));
    addMono(st, burst, 0, 1.2, 0);
    addMono(st, mul(osc('sine', sweepExp(95, 55, 0.12), d), env.exp(n, 0.002, 0.06)), 0, 0.4, 0);
    const N = Math.round(6 + 6 * d);
    for (let k = 0; k < N; k++) {
      const t0 = 0.04 + (d - 0.15) * Math.pow(p.r(), 1.6), f = 650 + 1100 * p.r(), bn = ns(0.05);
      addMono(st, mul(osc('sine', sweepExp(f, f * 1.7, 0.03), 0.05), env.exp(bn, 0.001, 0.012)), ns(t0), 0.22 * (1 - t0 / d), (p.r() - 0.5) * 1.2);
    }
    return { st, peak: 0 };
  },
  drop(p) {       // vật rơi: rít đi xuống, to dần, đỉnh = lúc chạm (cuối)
    const d = Math.max(0.15, Math.min(1.5, p.dur)), tail = 0.03, n = ns(d + tail);
    const fq = sweepExp(2400, 520, d);
    const wh = osc('sine', fq, d + tail), air = biquad(noise(n, p.r, 'pink'), 'bp', (t) => fq(t) * 1.3, 3.5);
    const e = env.ramp(n, [[0, 0], [d * 0.7, 0.45], [d, 1], [d + tail, 0]]); for (let i = 0; i < n; i++) e[i] *= e[i];
    return { st: mono(mul(S.mix([wh, 0.35], [air, 1.0]), e), (p.vary - 0.5) * 0.3), peak: d };
  },
  whoosh(p) {     // lia máy: noise hồng qua băng thông quét lên rồi xuống, lia trái -> phải (pan âm = phải -> trái)
    const d = Math.max(0.2, Math.min(2, p.dur)), n = ns(d), pk = d * 0.62;
    const nz = biquad(noise(n, p.r, 'pink'), 'bp', (t) => (t < pk ? 380 * Math.pow(3300 / 380, t / pk) : 3300 - 2000 * Math.min(1, (t - pk) / (d - pk))), 1.3);
    const e = env.ramp(n, [[0, 0], [pk, 1], [d, 0]]); for (let i = 0; i < n; i++) e[i] = e[i] * e[i];
    mul(nz, e);
    const dir = p.pan < 0 ? -1 : 1, st = stereo(n);
    addMono(st, nz, 0, 1, (t) => dir * (-0.6 + 1.2 * Math.min(1, t / d)));
    return { st, peak: pk };
  },
  riser(p) {      // chồng saw + noise, băng thông và cao độ đi lên, dừng gọn ở cuối (từ kurz riser; khoá cố định A2)
    const d = Math.max(0.8, Math.min(4, p.dur)), n = ns(d), f0 = 110;
    const pitch = (t) => f0 * Math.pow(2, t / d);
    const saw = S.mix([osc('saw', pitch, d), 0.5], [osc('saw', (t) => pitch(t) * 1.006, d), 0.5], [osc('saw', (t) => pitch(t) * 1.5, d), 0.25]);
    const nz = noise(n, p.r, 'pink'), cut = (t) => 200 * Math.pow(12, t / d);
    const x = S.mix([biquad(saw, 'bp', cut, 1.1), 0.7], [biquad(nz, 'bp', cut, 0.9), 0.6]);
    mul(x, env.ramp(n, [[0, 0], [d * 0.92, 1], [d - 0.006, 1], [d, 0]]));
    const curve = env.ramp(n, [[0, 0.16], [d, 1]]); for (let i = 0; i < n; i++) curve[i] = curve[i] * curve[i]; mul(x, curve);
    const st = stereo(n); addMono(st, x, 0, 0.8, -0.3); addMono(st, x, ns(0.011), 0.8, 0.3);
    return { st, peak: d };
  },
  spark(p) {      // tia lửa: lách tách dày lúc đầu, thưa dần + xèo cao
    const d = Math.max(0.2, Math.min(2, p.dur)), n = ns(d), st = stereo(n), K = Math.round(28 + 30 * d);
    for (let k = 0; k < K; k++) {
      const t0 = d * 0.9 * Math.pow(p.r(), 1.9), len = ns(0.001 + 0.003 * p.r()), c = mul(noise(len, p.r), env.exp(len, 0, 0.0008 + 0.001 * p.r()));
      addMono(st, c, ns(t0), 0.9 * Math.exp(-t0 / (0.35 * d)) * (0.4 + 0.6 * p.r()), (p.r() - 0.5) * 1.1);
    }
    addMono(st, mul(biquad(noise(n, p.r), 'hp', 5500, 0.7), env.exp(n, 0.002, 0.12 * d)), 0, 0.18, 0);
    return { st, peak: 0 };
  },
  pop(p) {        // nhãn hiện: FM blip đi lên 2 cung + click (từ kurz unit)
    const d = 0.16, n = ns(d), base = 480 + 420 * p.vary;
    const b = fm(d, (t) => base * Math.pow(2, Math.min(1, t / 0.06) * 2 / 12), 1, (t) => 3 * Math.max(0, 1 - t / 0.08));
    const click = mul(biquad(noise(n, p.r), 'bp', 2600, 2.5), env.exp(n, 0.0004, 0.003));
    return { st: mono(S.mix([mul(b, env.exp(n, 0.003, 0.04)), 1], [click, 0.5]), p.pan || (p.vary - 0.5) * 0.5), peak: 0 };
  },
  tick(p) {       // counter: cuộn tick 0 -> dur, nhanh rồi chậm dần, cao lên 1 cung / 5 tick (≤ 1 quãng tám), ≤ 10 tick/s
    const dur = Math.max(0.3, Math.min(6, p.dur)), n = ns(dur + 0.05), x = S.zeros(n);
    const N = Math.max(2, Math.floor(dur * 9)), f0 = 1760;
    for (let k = 0; k < N; k++) {
      const u = k / N, t = dur * (1 - Math.pow(1 - u, 1.6)), f = f0 * Math.pow(2, Math.min(12, Math.floor(k / 5)) / 12), tn = ns(0.03);
      delayInto(x, mul(osc('sine', f, 0.03), env.exp(tn, 0.001, 0.008)), ns(t), 0.8 + 0.2 * Math.sin(k));
    }
    return { st: mono(biquad(x, 'lp', 6000, 0.7), p.pan || 0), peak: 0 };
  },
  alert(p) {      // cảnh báo: 2 nốt vuông (sfxr) cao -> thấp, lọc mềm
    const mk = (bf) => sfxrRender(sfxrParams('blip', 4, { wave_type: 0, p_base_freq: bf, p_duty: 0.5, p_env_attack: 0, p_env_sustain: 0.16, p_env_decay: 0.12, p_env_punch: 0, p_hpf_freq: 0.1, p_lpf_freq: 1 }), SR);
    const a = mk(0.43), b = mk(0.37), d = 0.18 + b.length / SR + 0.02, x = S.zeros(ns(d));
    delayInto(x, a, 0, 1); delayInto(x, b, ns(0.18), 1);
    biquad(x, 'lp', 3800, 0.707);
    return { st: mono(x, p.pan || 0), peak: 0 };
  },
  heartbeat(p) {  // lub-dub: hai nhịp trầm (lub to, dub nhỏ hơn 0,26 s sau), count nhịp ở bpm
    const count = Math.max(1, Math.min(8, Math.round(p.count || 1))), per = 60 / Math.max(40, Math.min(160, p.bpm || 72));
    const d = (count - 1) * per + 0.6, n = ns(d), x = S.zeros(n);
    const thump = (g) => { const tn = ns(0.25), s = mul(osc('sine', sweepExp(64, 40, 0.09), 0.25), env.exp(tn, 0.004, 0.06));
      const h = mul(osc('sine', sweepExp(128, 80, 0.06), 0.25), env.exp(tn, 0.002, 0.03)); const c = mul(biquad(noise(tn, p.r, 'brown'), 'lp', 300, 0.7), env.exp(tn, 0.001, 0.02));
      return S.mix([s, g], [h, 0.25 * g], [c, 0.6 * g]); };
    for (let k = 0; k < count; k++) { delayInto(x, thump(1), ns(k * per), 1); delayInto(x, thump(0.65), ns(k * per + 0.26), 1); }
    return { st: mono(x, 0), peak: 0 };
  },
  scan(p) {       // x-quang: ù nền + băng noise hẹp quét lên + tone FM nhẹ, rung 8 Hz
    const d = Math.max(0.5, Math.min(6, p.dur)), n = ns(d), st = stereo(n);
    const hum = S.mix([osc('sine', 110, d), 0.6], [osc('sine', 220.7, d), 0.25]);
    const sw = biquad(noise(n, p.r, 'pink'), 'bp', (t) => 600 * Math.pow(5, Math.min(1, t / d)), 6);
    const tone = fm(d, (t) => 880 * Math.pow(1.5, Math.min(1, t / d)), 2, 0.5);
    const e = env.ramp(n, [[0, 0], [Math.min(0.15, d * 0.2), 1], [d - Math.min(0.25, d * 0.3), 1], [d, 0]]);
    for (let i = 0; i < n; i++) e[i] *= 1 - 0.18 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 8 * i / SR));
    const x = mul(S.mix([hum, 0.5], [sw, 2.2], [tone, 0.12]), e);
    addMono(st, x, 0, 1, (t) => -0.35 + 0.7 * Math.min(1, t / d));
    return { st, peak: 0 };
  },
};
export const RECIPES = R;

/* ---------------- lập lịch + thưa ---------------- */
/** đếm lớn nhất số sự kiện trong mọi cửa sổ 1 s [s, s+1) — cửa sổ trượt đúng nghĩa (bắt đầu tại từng sự kiện) */
export function maxPerWindow(times, win = 1) {
  const t = [...times].sort((a, b) => a - b); let best = 0, at = null;
  for (let i = 0, j = 0; i < t.length; i++) { while (j < t.length && t[j] < t[i] + win - 1e-9) j++; if (j - i > best) { best = j - i; at = t[i]; } }
  return { max: best, at };
}
/**
 * events (đã validate) -> { kept, dropped } ; mỗi mục { i, t, type, gainDb, dur, material, pan, count, bpm, why? }.
 * Thứ tự xét: prio cao trước, rồi t sớm. Luật: cap cùng loại · trùng nhóm < clashMs với cái mạnh hơn · ≤ maxPerSec trong MỌI cửa sổ 1 s.
 */
export function plan(events, seed) {
  const c = events.map((e, i) => {
    const T = SFX_TABLE[e.type];
    return { i, t: e.t, type: e.type, gainDb: e.gain ?? 0, dur: e.dur ?? T.dur ?? null, material: e.material ?? (e.type === 'impact' ? 'metal' : null),
      pan: e.pan ?? 0, count: e.count ?? null, bpm: e.bpm ?? null };
  });
  const order = [...c].sort((a, b) => SFX_TABLE[b.type].prio - SFX_TABLE[a.type].prio || a.t - b.t || a.i - b.i);
  const kept = [], dropped = [];
  for (const x of order) {
    const T = SFX_TABLE[x.type];
    let why = null;
    if (kept.some((k) => k.type === x.type && Math.abs(k.t - x.t) < T.cap)) why = `cùng loại gần hơn ${T.cap} s`;
    else if (kept.some((k) => SFX_TABLE[k.type].group === T.group && Math.abs(k.t - x.t) < GLOBAL.clashMs / 1000 && SFX_TABLE[k.type].prio >= T.prio)) why = `trùng nhóm "${T.group}" trong ${GLOBAL.clashMs} ms với sự kiện mạnh hơn`;
    else if (maxPerWindow([...kept.map((k) => k.t), x.t]).max > GLOBAL.maxPerSec) why = `quá ${GLOBAL.maxPerSec} SFX/giây`;
    if (why) dropped.push({ ...x, dropped: why }); else kept.push(x);
  }
  kept.sort((a, b) => a.t - b.t || a.i - b.i);
  kept.forEach((x) => { x.seed = S.derive(seed, 'sfx', x.type, x.i, x.t); x.vary = rng(S.derive(x.seed, 'vary'))(); });
  dropped.sort((a, b) => a.t - b.t);
  return { kept, dropped };
}

/** dựng một sự kiện đã lập lịch (chưa chỉnh mức) -> { st, peak } */
export function renderEvent(x) {
  const T = SFX_TABLE[x.type];
  const out = R[x.type]({ ...x, dur: x.dur ?? T.dur, r: rng(x.seed) });
  const st = out.st;
  if (T.hpf > 30) { biquad(st.L, 'hp', T.hpf, 0.707); biquad(st.R, 'hp', T.hpf, 0.707); }
  fadeEdges(st.L, 0.0005, 0.01); fadeEdges(st.R, 0.0005, 0.01);
  return { st, peak: out.peak || 0, src: out.src };
}
export { SR };
