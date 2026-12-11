// kit/audio/sfxr.mjs — M15 Zack D. NGUỒN GỐC: D:\kit\BUILD BASE\12_studio-kit\core\sfxr.js (port tất định của jsfxr, Unlicense / public domain,
// https://github.com/chr15m/jsfxr). Sửa lại cho Node: rng lấy từ ./synth.mjs (cùng mulberry32 với tokens.js), bỏ sfxrBuffer / registerSfxr
// (chỉ dùng cho AudioContext trong trình duyệt). Phần tổng hợp giữ nguyên từng dòng. Dùng trong sfx.mjs cho sự kiện "alert".
// Differences from jsfxr (everything else is a line-for-line port of SoundEffect.getRawBuffer):
//   * Math.random is replaced by a seeded mulberry32 (`rng` from ./tokens.js): preset rolls use rng(seed); the noise wave uses rng(params.noise_seed).
//     Same preset + same seed + same sample rate => bit-identical Float32Array, in the same page or after a page reload.
//   * The synth always runs at its native 44100 Hz (jsfxr's "summands" trick breaks at 48 kHz) and is then linearly resampled to `sampleRate`.
//   * A 3 ms linear fade-out is applied to the last samples (opts.fade; 0 = off) so sounds that end on sustain (tone) do not click.
//   * Output is float [-1,1] (jsfxr "normalized" buffer) clamped to +-1; level is `sound_vol` (default 0.25 => gain exp(.25)-1 = .284).
// No DOM, no AudioContext needed for sfxrParams / sfxrRender (usable in Node). Never calls Date / Math.random.
//
// API
//   sfxrParams(preset, seed = 1, over = {}) -> plain object of 23 params (+ sound_vol, noise_seed). `over` overrides any field after the roll.
//        presets: pickup (coin) | laser | explosion | powerup | hit | jump | blip (select) | click | tone | synth | random
//   sfxrRender(params, sampleRate = 48000, opts = {fade: .003}) -> Float32Array (mono)
//   sfxrMutate(params, seed) -> new params with small random nudges (like jsfxr "mutate")
//   sfxrWav(samples, sampleRate) -> Uint8Array of a 16-bit mono WAV (for auditioning / external mixing)
// (sfxrBuffer / registerSfxr của bản gốc đã bỏ: chỉ dùng trong trình duyệt.)

import { rng } from './synth.mjs';

export const SFXR_PRESETS = ['pickup', 'coin', 'laser', 'explosion', 'powerup', 'hit', 'jump', 'blip', 'select', 'click', 'tone', 'synth', 'random'];
const SQUARE = 0, SAWTOOTH = 1, SINE = 2, NOISE = 3;
const NATIVE = 44100, OVERSAMPLING = 8, MAX_NATIVE = NATIVE * 8;
const sqr = x => x * x, cube = x => x * x * x;
const FIELDS = ['p_env_attack', 'p_env_sustain', 'p_env_punch', 'p_env_decay', 'p_base_freq', 'p_freq_limit', 'p_freq_ramp', 'p_freq_dramp', 'p_vib_strength', 'p_vib_speed',
  'p_arp_mod', 'p_arp_speed', 'p_duty', 'p_duty_ramp', 'p_repeat_speed', 'p_pha_offset', 'p_pha_ramp', 'p_lpf_freq', 'p_lpf_ramp', 'p_lpf_resonance', 'p_hpf_freq', 'p_hpf_ramp'];

function defaults() {
  return {
    wave_type: SQUARE, p_env_attack: 0, p_env_sustain: 0.3, p_env_punch: 0, p_env_decay: 0.4, p_base_freq: 0.3, p_freq_limit: 0, p_freq_ramp: 0, p_freq_dramp: 0,
    p_vib_strength: 0, p_vib_speed: 0, p_arp_mod: 0, p_arp_speed: 0, p_duty: 0, p_duty_ramp: 0, p_repeat_speed: 0, p_pha_offset: 0, p_pha_ramp: 0,
    p_lpf_freq: 1, p_lpf_ramp: 0, p_lpf_resonance: 0, p_hpf_freq: 0, p_hpf_ramp: 0, sound_vol: 0.25, noise_seed: 1,
  };
}

// ---------------------------------------------------------------- presets (ports of Params.prototype.*, all draws from the seeded r)
const PRESETS = {
  pickupCoin(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = SAWTOOTH; p.p_base_freq = 0.4 + f(0.5); p.p_env_attack = 0; p.p_env_sustain = f(0.1); p.p_env_decay = 0.1 + f(0.4); p.p_env_punch = 0.3 + f(0.3);
    if (n(1)) { p.p_arp_speed = 0.5 + f(0.2); p.p_arp_mod = 0.2 + f(0.4); }
  },
  laserShoot(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = n(2); if (p.wave_type === SINE && n(1)) p.wave_type = n(1);
    if (n(2) === 0) { p.p_base_freq = 0.3 + f(0.6); p.p_freq_limit = f(0.1); p.p_freq_ramp = -0.35 - f(0.3); }
    else { p.p_base_freq = 0.5 + f(0.5); p.p_freq_limit = p.p_base_freq - 0.2 - f(0.6); if (p.p_freq_limit < 0.2) p.p_freq_limit = 0.2; p.p_freq_ramp = -0.15 - f(0.2); }
    if (p.wave_type === SAWTOOTH) p.p_duty = 1;
    if (n(1)) { p.p_duty = f(0.5); p.p_duty_ramp = f(0.2); } else { p.p_duty = 0.4 + f(0.5); p.p_duty_ramp = -f(0.7); }
    p.p_env_attack = 0; p.p_env_sustain = 0.1 + f(0.2); p.p_env_decay = f(0.4);
    if (n(1)) p.p_env_punch = f(0.3);
    if (n(2) === 0) { p.p_pha_offset = f(0.2); p.p_pha_ramp = -f(0.2); }
    p.p_hpf_freq = f(0.3);
  },
  explosion(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = NOISE;
    if (n(1)) { p.p_base_freq = sqr(0.1 + f(0.4)); p.p_freq_ramp = -0.1 + f(0.4); } else { p.p_base_freq = sqr(0.2 + f(0.7)); p.p_freq_ramp = -0.2 - f(0.2); }
    if (n(4) === 0) p.p_freq_ramp = 0;
    if (n(2) === 0) p.p_repeat_speed = 0.3 + f(0.5);
    p.p_env_attack = 0; p.p_env_sustain = 0.1 + f(0.3); p.p_env_decay = f(0.5);
    if (n(1)) { p.p_pha_offset = -0.3 + f(0.9); p.p_pha_ramp = -f(0.3); }
    p.p_env_punch = 0.2 + f(0.6);
    if (n(1)) { p.p_vib_strength = f(0.7); p.p_vib_speed = f(0.6); }
    if (n(2) === 0) { p.p_arp_speed = 0.6 + f(0.3); p.p_arp_mod = 0.8 - f(1.6); }
  },
  powerUp(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    if (n(1)) { p.wave_type = SAWTOOTH; p.p_duty = 1; } else p.p_duty = f(0.6);
    p.p_base_freq = 0.2 + f(0.3);
    if (n(1)) { p.p_freq_ramp = 0.1 + f(0.4); p.p_repeat_speed = 0.4 + f(0.4); }
    else { p.p_freq_ramp = 0.05 + f(0.2); if (n(1)) { p.p_vib_strength = f(0.7); p.p_vib_speed = f(0.6); } }
    p.p_env_attack = 0; p.p_env_sustain = f(0.4); p.p_env_decay = 0.1 + f(0.4);
  },
  hitHurt(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = n(2); if (p.wave_type === SINE) p.wave_type = NOISE;
    if (p.wave_type === SQUARE) p.p_duty = f(0.6);
    if (p.wave_type === SAWTOOTH) p.p_duty = 1;
    p.p_base_freq = 0.2 + f(0.6); p.p_freq_ramp = -0.3 - f(0.4); p.p_env_attack = 0; p.p_env_sustain = f(0.1); p.p_env_decay = 0.1 + f(0.2);
    if (n(1)) p.p_hpf_freq = f(0.3);
  },
  jump(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = SQUARE; p.p_duty = f(0.6); p.p_base_freq = 0.3 + f(0.3); p.p_freq_ramp = 0.1 + f(0.2); p.p_env_attack = 0; p.p_env_sustain = 0.1 + f(0.3); p.p_env_decay = 0.1 + f(0.2);
    if (n(1)) p.p_hpf_freq = f(0.3);
    if (n(1)) p.p_lpf_freq = 1 - f(0.6);
  },
  blipSelect(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    p.wave_type = n(1); if (p.wave_type === SQUARE) p.p_duty = f(0.6); else p.p_duty = 1;
    p.p_base_freq = 0.2 + f(0.4); p.p_env_attack = 0; p.p_env_sustain = 0.1 + f(0.1); p.p_env_decay = f(0.2); p.p_hpf_freq = 0.1;
  },
  synth(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1)), rr = (a, b) => r() * (b - a) + a;
    p.wave_type = n(1);
    p.p_base_freq = [0.2723171360931539, 0.19255692561524382, 0.13615778746815113][n(2)];
    p.p_env_attack = n(4) > 3 ? f(0.5) : 0; p.p_env_sustain = f(1); p.p_env_punch = f(1); p.p_env_decay = f(0.9) + 0.1;
    p.p_arp_mod = [0, 0, 0, 0, -0.3162, 0.7454, 0.7454][n(6)]; p.p_arp_speed = f(0.5) + 0.4;
    p.p_duty = f(1); p.p_duty_ramp = n(2) === 2 ? f(1) : 0;
    p.p_lpf_freq = [1, 0.9 * f(1) * f(1) + 0.1][n(1)]; p.p_lpf_ramp = rr(-1, 1); p.p_lpf_resonance = f(1);
    p.p_hpf_freq = n(3) === 3 ? f(1) : 0; p.p_hpf_ramp = n(3) === 3 ? f(1) : 0;
  },
  tone(p) { p.wave_type = SINE; p.p_base_freq = 0.35173364; p.p_env_attack = 0; p.p_env_sustain = 0.6641; p.p_env_decay = 0; p.p_env_punch = 0; },   // 440 Hz, 1 s
  click(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1));
    PRESETS[['explosion', 'hitHurt'][n(1)]](p, r);
    if (n(1)) p.p_freq_ramp = -0.5 + f(1.0);
    if (n(1)) { p.p_env_sustain = (f(0.4) + 0.2) * p.p_env_sustain; p.p_env_decay = (f(0.4) + 0.2) * p.p_env_decay; }
    if (n(3) === 0) p.p_env_attack = f(0.3);
    p.p_base_freq = 1 - f(0.25); p.p_hpf_freq = 1 - f(0.1);
  },
  random(p, r) {
    const f = a => r() * a, n = m => Math.floor(r() * (m + 1)), rr = (a, b) => r() * (b - a) + a;
    p.wave_type = n(3);
    if (n(1)) p.p_base_freq = cube(f(2) - 1) + 0.5; else p.p_base_freq = sqr(f(1));
    p.p_freq_limit = 0; p.p_freq_ramp = Math.pow(f(2) - 1, 5);
    if (p.p_base_freq > 0.7 && p.p_freq_ramp > 0.2) p.p_freq_ramp = -p.p_freq_ramp;
    if (p.p_base_freq < 0.2 && p.p_freq_ramp < -0.05) p.p_freq_ramp = -p.p_freq_ramp;
    p.p_freq_dramp = Math.pow(f(2) - 1, 3); p.p_duty = f(2) - 1; p.p_duty_ramp = Math.pow(f(2) - 1, 3);
    p.p_vib_strength = Math.pow(f(2) - 1, 3); p.p_vib_speed = rr(-1, 1);
    p.p_env_attack = cube(rr(-1, 1)); p.p_env_sustain = sqr(rr(-1, 1)); p.p_env_decay = rr(-1, 1); p.p_env_punch = Math.pow(f(0.8), 2);
    if (p.p_env_attack + p.p_env_sustain + p.p_env_decay < 0.2) { p.p_env_sustain += 0.2 + f(0.3); p.p_env_decay += 0.2 + f(0.3); }
    p.p_lpf_resonance = rr(-1, 1); p.p_lpf_freq = 1 - Math.pow(f(1), 3); p.p_lpf_ramp = Math.pow(f(2) - 1, 3);
    if (p.p_lpf_freq < 0.1 && p.p_lpf_ramp < -0.05) p.p_lpf_ramp = -p.p_lpf_ramp;
    p.p_hpf_freq = Math.pow(f(1), 5); p.p_hpf_ramp = Math.pow(f(2) - 1, 5); p.p_pha_offset = Math.pow(f(2) - 1, 3); p.p_pha_ramp = Math.pow(f(2) - 1, 3);
    p.p_repeat_speed = f(2) - 1; p.p_arp_speed = f(2) - 1; p.p_arp_mod = f(2) - 1;
  },
};
const ALIAS = { pickup: 'pickupCoin', coin: 'pickupCoin', pickupCoin: 'pickupCoin', laser: 'laserShoot', laserShoot: 'laserShoot', explosion: 'explosion', powerup: 'powerUp', powerUp: 'powerUp',
  hit: 'hitHurt', hitHurt: 'hitHurt', jump: 'jump', blip: 'blipSelect', select: 'blipSelect', blipSelect: 'blipSelect', click: 'click', tone: 'tone', synth: 'synth', random: 'random' };

/** Roll a preset with a seed. Same (preset, seed) -> same object. `over` = fields to force afterwards (e.g. {sound_vol: .4}). */
export function sfxrParams(preset = 'pickup', seed = 1, over = {}) {
  const key = ALIAS[preset]; if (!key) throw new Error(`sfxr: preset "${preset}" unknown (use ${SFXR_PRESETS.join(' | ')})`);
  const r = rng(seed | 0), p = defaults(); PRESETS[key](p, r);
  p.noise_seed = (Math.imul(seed | 0, 0x9E3779B1) ^ 0x5bd1e995) | 0;
  return Object.assign(p, over);
}

/** Small random nudges (jsfxr "mutate", without its p_vib_delay typo). */
export function sfxrMutate(params, seed = 1) {
  const r = rng(seed | 0), q = Object.assign({}, params);
  for (const k of ['p_base_freq', 'p_freq_ramp', 'p_freq_dramp', 'p_duty', 'p_duty_ramp', 'p_vib_strength', 'p_vib_speed', 'p_env_attack', 'p_env_sustain', 'p_env_decay', 'p_env_punch',
    'p_lpf_resonance', 'p_lpf_freq', 'p_lpf_ramp', 'p_hpf_freq', 'p_hpf_ramp', 'p_pha_offset', 'p_pha_ramp', 'p_repeat_speed', 'p_arp_speed', 'p_arp_mod'])
    if (Math.floor(r() * 2)) q[k] += r() * 0.1 - 0.05;
  q.noise_seed = (q.noise_seed + 1) | 0;
  return q;
}

// ---------------------------------------------------------------- synthesis (port of SoundEffect.init + getRawBuffer, native 44.1 kHz)
function synthNative(ps) {
  const nr = rng(ps.noise_seed | 0), noise = new Float64Array(32); for (let i = 0; i < 32; i++) noise[i] = nr() * 2 - 1;
  const waveShape = ps.wave_type | 0;
  let fltw = Math.pow(ps.p_lpf_freq, 3) * 0.1; const enableLPF = ps.p_lpf_freq !== 1, fltw_d = 1 + ps.p_lpf_ramp * 0.0001;
  let fltdmp = 5 / (1 + Math.pow(ps.p_lpf_resonance, 2) * 20) * (0.01 + fltw); if (fltdmp > 0.8) fltdmp = 0.8;
  let flthp = Math.pow(ps.p_hpf_freq, 2) * 0.1; const flthp_d = 1 + ps.p_hpf_ramp * 0.0003;
  const vibSpeed = Math.pow(ps.p_vib_speed, 2) * 0.01, vibAmp = ps.p_vib_strength * 0.5;
  const envLen = [Math.floor(ps.p_env_attack * ps.p_env_attack * 100000), Math.floor(ps.p_env_sustain * ps.p_env_sustain * 100000), Math.floor(ps.p_env_decay * ps.p_env_decay * 100000)];
  const punch = ps.p_env_punch;
  let flangerOffset = Math.pow(ps.p_pha_offset, 2) * 1020; if (ps.p_pha_offset < 0) flangerOffset = -flangerOffset;
  let flangerSlide = Math.pow(ps.p_pha_ramp, 2) * 1; if (ps.p_pha_ramp < 0) flangerSlide = -flangerSlide;
  let repeatTime = Math.floor(Math.pow(1 - ps.p_repeat_speed, 2) * 20000 + 32); if (ps.p_repeat_speed === 0) repeatTime = 0;
  const gain = Math.exp(ps.sound_vol) - 1;

  // initForRepeat state
  let elapsedSinceRepeat, period, periodMax, enableCutoff, periodMult, periodMultSlide, duty, dutySlide, arpMult, arpTime;
  const initForRepeat = () => {
    elapsedSinceRepeat = 0;
    period = 100 / (ps.p_base_freq * ps.p_base_freq + 0.001); periodMax = 100 / (ps.p_freq_limit * ps.p_freq_limit + 0.001); enableCutoff = ps.p_freq_limit > 0;
    periodMult = 1 - Math.pow(ps.p_freq_ramp, 3) * 0.01; periodMultSlide = -Math.pow(ps.p_freq_dramp, 3) * 0.000001;
    duty = 0.5 - ps.p_duty * 0.5; dutySlide = -ps.p_duty_ramp * 0.00005;
    arpMult = ps.p_arp_mod >= 0 ? 1 - Math.pow(ps.p_arp_mod, 2) * .9 : 1 + Math.pow(ps.p_arp_mod, 2) * 10;
    arpTime = Math.floor(Math.pow(1 - ps.p_arp_speed, 2) * 20000 + 32); if (ps.p_arp_speed === 1) arpTime = 0;
  };
  initForRepeat();

  let fltp = 0, fltdp = 0, fltphp = 0, stage = 0, envElapsed = 0, vibPhase = 0, phase = 0, ipp = 0;
  const flanger = new Float64Array(1024), out = new Float64Array(MAX_NATIVE); let n = 0;
  for (let t = 0; n < MAX_NATIVE; ++t) {
    if (repeatTime !== 0 && ++elapsedSinceRepeat >= repeatTime) initForRepeat();
    if (arpTime !== 0 && t >= arpTime) { arpTime = 0; period *= arpMult; }
    periodMult += periodMultSlide; period *= periodMult;
    if (period > periodMax) { period = periodMax; if (enableCutoff) break; }
    let rf = period;
    if (vibAmp > 0) { vibPhase += vibSpeed; rf = period * (1 + Math.sin(vibPhase) * vibAmp); }
    let iperiod = Math.floor(rf); if (iperiod < OVERSAMPLING) iperiod = OVERSAMPLING;
    duty += dutySlide; if (duty < 0) duty = 0; if (duty > 0.5) duty = 0.5;
    if (++envElapsed > envLen[stage]) { envElapsed = 0; if (++stage > 2) break; }
    const envf = envLen[stage] > 0 ? envElapsed / envLen[stage] : 1; let env;   // jsfxr yields NaN here when a stage has length 0 (e.g. tone: decay 0)
    if (stage === 0) env = envf; else if (stage === 1) env = 1 + (1 - envf) * 2 * punch; else env = 1 - envf;
    flangerOffset += flangerSlide; let iphase = Math.abs(Math.floor(flangerOffset)); if (iphase > 1023) iphase = 1023;
    if (flthp_d !== 0) { flthp *= flthp_d; if (flthp < 0.00001) flthp = 0.00001; if (flthp > 0.1) flthp = 0.1; }
    let sample = 0;
    for (let si = 0; si < OVERSAMPLING; ++si) {
      let sub = 0; phase++;
      if (phase >= iperiod) { phase %= iperiod; if (waveShape === NOISE) for (let i = 0; i < 32; ++i) noise[i] = nr() * 2 - 1; }
      const fp = phase / iperiod;
      if (waveShape === SQUARE) sub = fp < duty ? 0.5 : -0.5;
      else if (waveShape === SAWTOOTH) sub = fp < duty ? -1 + 2 * fp / duty : 1 - 2 * (fp - duty) / (1 - duty);
      else if (waveShape === SINE) sub = Math.sin(fp * 2 * Math.PI);
      else sub = noise[Math.floor(phase * 32 / iperiod)];
      const pp = fltp; fltw *= fltw_d; if (fltw < 0) fltw = 0; if (fltw > 0.1) fltw = 0.1;
      if (enableLPF) { fltdp += (sub - fltp) * fltw; fltdp -= fltdp * fltdmp; } else { fltp = sub; fltdp = 0; }
      fltp += fltdp;
      fltphp += fltp - pp; fltphp -= fltphp * flthp; sub = fltphp;
      flanger[ipp & 1023] = sub; sub += flanger[(ipp - iphase + 1024) & 1023]; ipp = (ipp + 1) & 1023;
      sample += sub * env;
    }
    out[n++] = sample / OVERSAMPLING * gain;
  }
  return out.subarray(0, n);
}

const clamp1 = x => x > 1 ? 1 : x < -1 ? -1 : x;
/** Render params -> mono Float32Array at `sampleRate`. Deterministic (pure function of params + sampleRate + opts). */
export function sfxrRender(params, sampleRate = 48000, opts = {}) {
  const ps = Object.assign(defaults(), params), nat = synthNative(ps), fade = opts.fade ?? 0.003;
  let n = nat.length, out;
  if (sampleRate === NATIVE) { out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = clamp1(nat[i]); }
  else {
    n = Math.max(1, Math.floor(nat.length * sampleRate / NATIVE)); out = new Float32Array(n); const k = NATIVE / sampleRate;
    for (let i = 0; i < n; i++) { const x = i * k, i0 = Math.floor(x), u = x - i0, a = nat[i0] || 0, b = i0 + 1 < nat.length ? nat[i0 + 1] : 0; out[i] = clamp1(a + (b - a) * u); }
  }
  const nf = Math.min(n, Math.round(fade * sampleRate)); for (let i = 0; i < nf; i++) out[n - 1 - i] *= i / nf;
  return out;
}

/** 16-bit mono WAV bytes (for download / ffmpeg). */
export function sfxrWav(samples, sampleRate = 48000) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(clamp1(samples[i]) * 32767), true);
  return new Uint8Array(buf);
}
