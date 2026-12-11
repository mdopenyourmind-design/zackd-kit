// kit/audio/music.mjs — M15 Zack D. Nhạc nền sinh bằng code theo seed cho Shorts khoa học (15–60 s, chạy được 6–120 s).
// NGUỒN GỐC: các "giọng" nhạc cụ (sawPad, triPad, gatedPad, sineSub, sqSub, ks, mallet, glass, bell, rhodes, kalimba, pulseArp),
// trống percHit, motif theo seed và bus M/S (dưới 120 Hz mono) chép và sửa từ D:\kit\KURZGESAGT STYLE\tools\audio\music.mjs.
// Viết mới cho kit này: 4 mood Shorts, cấu trúc theo ô nhịp sao cho hợp âm cuối rơi ĐÚNG lúc (D − đuôi) và đuôi tắt về 0 đúng D,
// không click ở đầu/cuối (fade-in 20 ms cosine, fade-out cosine của đuôi), tempo co giãn ≤ 8 % để số ô nhịp là số nguyên.
//
// ============================== CHỈNH Ở ĐÂY ==============================
// bpm khoảng tempo · roots gốc MIDI (seed chọn) · scale 7 nốt · progs vòng hợp âm (bậc 0-based) · pad/bass/arp/lead tên giọng (VOICES)
// bassPat half|quarters|eighths|rootFifth · arpRate nốt/phách · perc { tên: [bước 0..15 trong ô nhịp] } · lv mức dB từng lớp · rt reverb (s)
export const MOODS = {
  curious: {
    label: 'tò mò, sáng, khám phá (mặc định cho câu hỏi "chuyện gì xảy ra nếu…")',
    bpm: [92, 104], roots: [62, 64, 65, 67], scale: [0, 2, 4, 6, 7, 9, 11],
    progs: [[0, 4, 5, 3], [0, 5, 3, 4], [0, 2, 5, 4], [0, 3, 4, 4]],
    pad: 'triPad', padLpf: 2400, bass: 'sineSub', bassPat: 'half', arp: 'ks', arpRate: 2, lead: 'mallet',
    perc: { shaker: [2, 6, 10, 14], tick: [4, 12] }, lv: { pad: -12, bass: -9, arp: -13, lead: -11, perc: -21 }, rt: 0.9,
  },
  tense: {
    label: 'căng, hồi hộp (nguy hiểm, đếm ngược, va chạm sắp tới)',
    bpm: [72, 84], roots: [57, 58, 60, 62], scale: [0, 2, 3, 5, 7, 8, 10],
    progs: [[0, 5, 3, 4], [0, 0, 5, 6], [0, 3, 5, 4], [0, 6, 5, 4]],
    pad: 'sawPad', padLpf: 1000, padRise: 2.2, bass: 'sqSub', bassPat: 'eighths', arp: null, lead: 'glass',
    perc: { tick: [0, 2, 4, 6, 8, 10, 12, 14], kick: [0], tom: [10] }, lv: { pad: -13, bass: -10, arp: -14, lead: -15, perc: -20 }, rt: 1.1,
  },
  clean_tech: {
    label: 'sạch, công nghệ, đều (máy móc, phòng thí nghiệm, số liệu)',
    bpm: [108, 120], roots: [64, 65, 67, 69], scale: [0, 2, 4, 5, 7, 9, 11],
    progs: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 3, 4, 4], [0, 5, 3, 4]],
    pad: 'gatedPad', padLpf: 2800, bass: 'sqSub', bassPat: 'quarters', arp: 'pulseArp', arpRate: 4, lead: 'bell',
    perc: { hat: [2, 6, 10, 14], kick: [0, 8], snare: [4, 12] }, lv: { pad: -15, bass: -10, arp: -15, lead: -14, perc: -19 }, rt: 0.7,
  },
  warm: {
    label: 'ấm, gần gũi (cơ thể, sức khoẻ, kết thúc dễ chịu)',
    bpm: [76, 88], roots: [60, 62, 65, 67], scale: [0, 2, 4, 5, 7, 9, 11],
    progs: [[0, 5, 3, 4], [0, 3, 0, 4], [0, 4, 5, 3], [3, 4, 0, 0]],
    pad: 'rhodes', pad2: 'triPad', padLpf: 2000, bass: 'sineSub', bassPat: 'rootFifth', arp: 'kalimba', arpRate: 1, lead: null,
    perc: { brush: [4, 12], shaker: [2, 6, 10, 14] }, lv: { pad: -11, pad2: -17, bass: -9, arp: -13, lead: -12, perc: -22 }, rt: 1.0,
  },
};
export const MOOD_NAMES = Object.keys(MOODS);
// ========================================================================
import * as S from './synth.mjs';
const { SR, ns, osc, noise, env, mul, biquad, fm, additive, pluck, stereo, addMono, mtof, rng, derive } = S;

/* ---------------- giọng nhạc cụ: (f Hz, d s, vel, r, o) -> mono (chép từ kurz music.mjs) ---------------- */
const VOICES = {
  sawPad(f, d, v, r, o) { const n = ns(d + 0.8), dt = 1 + (o.detune || 4) / 1200;
    const x = S.mix([osc('saw', f, d + 0.8), 0.33], [osc('saw', f * dt, d + 0.8, { phase: r() }), 0.33], [osc('saw', f / dt, d + 0.8, { phase: r() }), 0.33]);
    biquad(x, 'lp', o.lpf || 2000, 0.6); return mul(x, env.adsr(n, Math.min(0.6, d * 0.3), 0.3, 0.8, 0.8, Math.max(0, d - 0.9))); },
  triPad(f, d, v, r, o) { const n = ns(d + 0.8), x = S.mix([osc('tri', f, d + 0.8), 0.6], [osc('tri', f * 1.003, d + 0.8), 0.4]);
    biquad(x, 'lp', o.lpf || 2500, 0.6); return mul(x, env.adsr(n, Math.min(0.4, d * 0.25), 0.3, 0.85, 0.8, Math.max(0, d - 0.7))); },
  gatedPad(f, d, v, r, o) { const x = VOICES.sawPad(f, d, v, r, o), step = ns(60 / (o.bpm || 110) / 4);
    for (let i = 0; i < x.length; i++) { const ph = (i % step) / step; x[i] *= ph < 0.55 ? 1 : Math.max(0.15, 1 - (ph - 0.55) * 6); } return x; },
  sineSub(f, d) { const n = ns(d + 0.2); return mul(osc('sine', f, d + 0.2), env.adsr(n, 0.02, 0.2, 0.8, 0.15, Math.max(0, d - 0.2))); },
  sqSub(f, d) { const n = ns(d + 0.1), x = biquad(osc('square', f, d + 0.1), 'lp', 400, 0.7); return mul(x, env.adsr(n, 0.005, 0.1, 0.7, 0.08, Math.max(0, d - 0.1))); },
  ks(f, d, v, r) { return pluck(Math.min(2, d + 0.6), f, r, { decay: 0.996, bright: 0.5 }); },
  mallet(f, d) { const dd = Math.min(1.5, d + 0.5), n = ns(dd); return mul(fm(dd, f, 3.5, (t) => 2.5 * Math.exp(-t / 0.05)), env.exp(n, 0.002, 0.35)); },
  glass(f, d) { const dd = Math.min(3, d + 1.2), n = ns(dd); return mul(additive(dd, f, [[1, 1, 1.2], [2.01, 0.4, 0.6], [3.98, 0.2, 0.3], [6.1, 0.08, 0.15]]), env.exp(n, 0.01, 10)); },
  bell(f, d) { const dd = Math.min(2.5, d + 1), n = ns(dd); return mul(fm(dd, f, 3.5, (t) => 3 * Math.exp(-t / 0.3)), env.exp(n, 0.002, 0.7)); },
  rhodes(f, d) { const dd = Math.min(2.5, d + 0.6), n = ns(dd);
    return mul(S.mix([fm(dd, f, 1, (t) => 1.6 * Math.exp(-t / 0.4)), 1], [fm(dd, f, 14, (t) => 0.6 * Math.exp(-t / 0.02)), 0.15]), env.exp(n, 0.003, 0.9)); },
  kalimba(f, d) { const dd = Math.min(1.4, d + 0.5), n = ns(dd); return mul(S.mix([additive(dd, f, [[1, 1, 0.5], [5.4, 0.25, 0.04]]), 1], [fm(dd, f, 7, (t) => 0.8 * Math.exp(-t / 0.01)), 0.3]), env.exp(n, 0.001, 10)); },
  pulseArp(f, d, v, r, o) { const dd = Math.min(d, 0.25) + 0.05, n = ns(dd);
    const x = biquad(osc('pulse', f, dd, { pw: (t) => 0.3 + 0.15 * Math.sin(t * 9) }), 'lp', Math.min(o.lpf || 3000, 3500), 1.2); return mul(x, env.adsr(n, 0.003, 0.08, 0.5, 0.04, Math.max(0, dd - 0.13))); },
};
function percHit(kind, r) {
  const nz = (d, col = 'white') => noise(ns(d), r, col);
  switch (kind) {
    case 'kick': { const d = 0.35, n = ns(d); return mul(osc('sine', (t) => 50 + 90 * Math.exp(-t / 0.03), d), env.exp(n, 0.001, 0.12)); }
    case 'hat': { const d = 0.06; return mul(biquad(nz(d), 'hp', 7000, 0.7), env.exp(ns(d), 0.0005, 0.012)); }
    case 'shaker': { const d = 0.09; return mul(biquad(nz(d), 'bp', 6000, 1.2), env.ramp(ns(d), [[0, 0], [0.02, 1], [d, 0]])); }
    case 'snare': { const d = 0.2; return mul(biquad(nz(d, 'pink'), 'bp', 1800, 0.8), env.exp(ns(d), 0.001, 0.05)); }
    case 'tick': { const d = 0.03; return mul(biquad(nz(d), 'bp', 4000, 4), env.exp(ns(d), 0.0005, 0.005)); }
    case 'brush': { const d = 0.15; return mul(biquad(nz(d, 'pink'), 'bp', 3000, 0.9), env.ramp(ns(d), [[0, 0], [0.04, 1], [d, 0]])); }
    case 'tom': { const d = 0.3, n = ns(d); return mul(osc('sine', (t) => 90 + 60 * Math.exp(-t / 0.04), d), env.exp(n, 0.001, 0.1)); }
    default: return S.zeros(1);
  }
}
const PERC_GAIN = { kick: 3.0, tom: 2.2, snare: 0.8, hat: 0.7, shaker: 0.8, tick: 0.9, brush: 1.0 };
const deg = (root, sc, d, o = 0) => { const n = sc.length, q = Math.floor(d / n), rr = ((d % n) + n) % n; return root + sc[rr] + 12 * (q + o); };

function motifOf(r) {
  const len = 4 + Math.floor(r() * 3), notes = [];
  const rhythms = [[1, 1, 2], [0.5, 0.5, 1, 2], [1.5, 0.5, 1, 1], [1, 0.5, 0.5, 2], [0.5, 1, 0.5, 2]];
  const rh = rhythms[Math.floor(r() * rhythms.length)];
  let d = Math.floor(r() * 3) * 2;
  for (let i = 0; i < len; i++) { notes.push({ deg: d, beats: rh[i % rh.length] }); d += [-2, -1, 1, 2, 3, -3][Math.floor(r() * 6)]; d = Math.max(-1, Math.min(8, d)); }
  return notes;
}

/** Kế hoạch thời gian (tách riêng để kiểm): D giây -> { bpm, bars, barLen, body, tail } — hợp âm cuối ở body = bars × barLen = D − tail */
export function timing(D, mood, seed) {
  const M = MOODS[mood], r = rng(derive(seed, 'music', mood, 'tempo'));
  const bpm0 = M.bpm[0] + (M.bpm[1] - M.bpm[0]) * r();
  const tail = Math.max(1.0, Math.min(2.2, 1.0 + D * 0.03));
  const body = D - tail, bar0 = 240 / bpm0;
  let bars = Math.max(1, Math.round(body / bar0));
  const fit = (b) => 240 / (body / b);
  while (bars > 1 && fit(bars) > M.bpm[1] * 1.08) bars--;
  while (fit(bars) < M.bpm[0] * 0.92 && fit(bars + 1) <= M.bpm[1] * 1.08) bars++;
  const barLen = body / bars;
  return { bpm: 240 / barLen, bars, barLen, body, tail };
}

/**
 * renderMusic({ duration (s), mood, seed }) -> { st (stereo, đúng round(D·SR) mẫu), info }
 * Cấu trúc: intro (pad + bass) · thân (đủ lớp) · ngắt giữa (nếu ≥ 12 ô nhịp: bỏ trống + bass) · ô cuối · hợp âm gốc ngân + tắt dần đúng D.
 */
export function renderMusic({ duration, mood = 'curious', seed = 'zack' }) {
  const M = MOODS[mood]; if (!M) throw new Error('mood lạ: ' + mood);
  const D = duration, N = Math.round(D * SR), pad = ns(3), st = stereo(N + pad), send = stereo(N + pad);
  const tm = timing(D, mood, seed), { bars, barLen, body } = tm, beat = barLen / 4, step = beat / 4;
  const r = rng(derive(seed, 'music', mood));
  const root = M.roots[Math.floor(r() * M.roots.length)], sc = M.scale;
  const prog = M.progs[Math.floor(r() * M.progs.length)], motif = motifOf(rng(derive(seed, 'music', mood, 'motif')));
  const lv = (k) => S.dbToLin(M.lv[k] ?? -12);
  const intro = bars >= 6 ? 2 : bars >= 3 ? 1 : 0;
  const brk0 = bars >= 12 ? Math.floor(bars * 0.55) : -1, brk1 = brk0 >= 0 ? brk0 + 2 : -1;
  const sections = [];
  for (let b = 0; b < bars; b++) {
    const t = b * barLen, chord = prog[b % prog.length], isBreak = b >= brk0 && b < brk1, last = b === bars - 1;
    const phase = (b % 4) / 4, vo = { lpf: M.padLpf * (M.padRise ? 1 + (M.padRise - 1) * phase : 1), detune: mood === 'tense' ? 7 : 4, bpm: 60 / beat };
    const part = b < intro ? 'intro' : isBreak ? 'break' : last ? 'last' : 'body';
    if (!sections.length || sections[sections.length - 1].part !== part) sections.push({ part, t0: +t.toFixed(3), bar: b });
    // pad: hợp âm 3 nốt (+ quãng tám ở thân của clean_tech / curious)
    const tones = [0, 2, 4].map((k) => deg(root, sc, chord + k, 0));
    tones.forEach((m, k) => addMono(send, VOICES[M.pad](mtof(m), barLen, 1, r, vo), ns(t), lv('pad') / tones.length * 1.6, -0.45 + k * 0.45));
    if (M.pad2) tones.forEach((m, k) => addMono(send, VOICES[M.pad2](mtof(m - 12), barLen, 1, r, vo), ns(t), lv('pad2') / tones.length * 1.6, 0.4 - k * 0.4));
    // bass
    if (!isBreak) {
      const f = mtof(deg(root, sc, chord, -2)), f5 = mtof(deg(root, sc, chord + 4, -2)), V = VOICES[M.bass];
      const pat = M.bassPat === 'eighths' ? [0, 2, 4, 6, 8, 10, 12, 14].map((s) => [s, 1.7, f]) : M.bassPat === 'quarters' ? [0, 4, 8, 12].map((s) => [s, 3.6, f])
        : M.bassPat === 'rootFifth' ? [[0, 7.5, f], [8, 7.5, f5]] : [[0, 7.5, f], [8, 7.5, f]];
      for (const [s, len, ff] of pat) addMono(st, V(ff, len * step, 1, r, vo), ns(t + s * step), lv('bass') * (b < intro ? 0.7 : 1), 0);
    }
    // arp: hợp âm rải lên-xuống (không ở intro, không ở ô ngắt)
    if (M.arp && b >= intro && !isBreak) {
      const k = M.arpRate, cnt = 4 * k, seq = [0, 2, 4, 7, 9, 7, 4, 2];
      for (let q = 0; q < cnt; q++) {
        const m = deg(root, sc, chord + seq[q % seq.length], 1), pan = Math.sin(q * 0.9) * 0.45;
        addMono(send, VOICES[M.arp](mtof(m), beat / k * 0.9, 1, r, vo), ns(t + q * beat / k), lv('arp') * (q % k === 0 ? 1 : 0.75), pan);
      }
    }
    // lead: motif mỗi 4 ô nhịp, bắt đầu ô 1 (sau intro), câu trả lời bậc khác ở ô +2
    if (M.lead && b >= Math.max(1, intro) && !isBreak && (b - Math.max(1, intro)) % 4 === 0) {
      let tt = t; const shift = ((b / 4) | 0) % 2 ? 2 : 0;
      for (const nte of motif) { if (tt + nte.beats * beat > body - 0.05) break;
        addMono(send, VOICES[M.lead](mtof(deg(root, sc, nte.deg + shift, 1)), nte.beats * beat * 0.9, 1, r, vo), ns(tt), lv('lead'), (nte.deg % 3 - 1) * 0.3); tt += nte.beats * beat; }
    }
    // trống
    if (b >= intro && !isBreak) for (const [kind, steps] of Object.entries(M.perc)) for (const s of steps) {
      if (last && kind === 'kick' && s > 0) continue;
      addMono(st, percHit(kind, r), ns(t + s * step), lv('perc') * (PERC_GAIN[kind] || 1), kind === 'kick' || kind === 'tom' ? 0 : (s % 4 === 2 ? 0.3 : -0.3));
    }
  }
  // hợp âm cuối: gốc (bậc 0) ngân qua đuôi, đúng lúc body
  sections.push({ part: 'end', t0: +body.toFixed(3), bar: bars });
  const endTones = [0, 2, 4, 7].map((k) => deg(root, sc, k, 0)), endLen = D - body + 0.5;
  endTones.forEach((m, k) => addMono(send, VOICES[M.pad](mtof(m), endLen, 1, r, { lpf: M.padLpf, detune: 4, bpm: 60 / beat }), ns(body), lv('pad') / 4 * 1.6, -0.45 + k * 0.3));
  addMono(st, VOICES.sineSub(mtof(deg(root, sc, 0, -2)), endLen), ns(body), lv('bass'), 0);
  if (M.lead) addMono(send, VOICES[M.lead](mtof(deg(root, sc, 0, 1)), 1.2, 1, r, {}), ns(body), lv('lead') * 0.8, 0);
  else if (M.arp) addMono(send, VOICES[M.arp](mtof(deg(root, sc, 0, 1)), 1.0, 1, r, {}), ns(body), lv('arp'), 0);
  // reverb chung
  const wet = S.reverb(send, { rt60: M.rt, damp: 4500, pre: 0.02, size: 1.1 });
  S.addStereo(st, send, 0, 1); S.addStereo(st, wet, 0, 0.5);
  // bus: HPF 30 Hz, dưới 120 Hz mono (M/S, side HPF 120)
  const n2 = st.L.length;
  for (let i = 0; i < n2; i++) { const m = (st.L[i] + st.R[i]) * 0.5, s = (st.L[i] - st.R[i]) * 0.5; st.L[i] = m; st.R[i] = s; }
  biquad(st.L, 'hp', 30, 0.707); biquad(st.R, 'hp', 120, 0.707);
  for (let i = 0; i < n2; i++) { const m = st.L[i], s = st.R[i]; st.L[i] = m + s; st.R[i] = m - s; }
  // cắt đúng N mẫu, fade-in 20 ms cosine, đuôi tắt cosine từ body + 0,25 s về 0 tại D (mẫu cuối = 0)
  const out = { L: st.L.slice(0, N), R: st.R.slice(0, N) };
  const A = ns(0.02), f0 = Math.min(N - 1, ns(body + Math.min(0.25, tm.tail * 0.2)));
  for (let i = 0; i < N; i++) {
    let g = 1;
    if (i < A) g = 0.5 - 0.5 * Math.cos(Math.PI * i / A);
    if (i >= f0) g *= 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, (i - f0) / Math.max(1, N - 1 - f0)));
    out.L[i] *= g; out.R[i] *= g;
  }
  return { st: out, info: { mood, seed: String(seed), root, scale: sc, progression: prog, motif, bpm: +tm.bpm.toFixed(2), bars, barLen: +barLen.toFixed(4), finalChordAt: +body.toFixed(3), tail: +tm.tail.toFixed(3), sections } };
}
