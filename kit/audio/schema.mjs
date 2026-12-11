// kit/audio/schema.mjs — M15 Zack D (viết mới). Kiểm projects/<tên>/audio.json, trả lỗi có MÃ rõ ràng (A01…A16).
// Lỗi (errors) chặn dựng; cảnh báo (warnings) vẫn dựng. JSON Schema tương ứng (cho trình soạn thảo): kit/audio/audio.schema.json.
//
// {
//   "seed": "chuoi" | so_nguyen,                                   bắt buộc: cùng seed -> cùng nhạc, cùng biến thể SFX
//   "duration": 12,                                                 tuỳ chọn; mặc định = số khung MP4 trong out/ ÷ 60
//   "music": { "mood": "curious|tense|clean_tech|warm", "gainDb": 0 } | null,
//   "voice": { "file": "...", "offset": 1.2, "in": 0, "out": 6.5, "gainDb": 0 } | [ {…}, {…} ] | null,
//   "events": [ { "t": 1.0, "type": "impact", "material": "metal", "gain": 0, "dur": 0.5, "pan": 0, "count": 2, "bpm": 72, "note": "…" } ],
//   "quiet": [ [t0, t1] ]                                           tuỳ chọn: khoảng được phép im (cổng im lặng bỏ qua)
// }
import fs from 'fs';
import path from 'path';
import { SFX_TABLE, SFX_TYPES, MATERIALS } from './sfx.mjs';
import { MOOD_NAMES } from './music.mjs';
import { ROOT } from './util.mjs';

export const CODES = {
  A01: 'không đọc được audio.json (thiếu file hoặc JSON sai cú pháp)',
  A02: 'seed thiếu hoặc sai kiểu (chuỗi không rỗng hoặc số nguyên)',
  A03: 'music sai (mood không có trong bảng, gainDb ngoài −24…+6)',
  A04: 'voice sai (file không tồn tại, offset < 0, in/out sai)',
  A05: 'events không phải mảng',
  A06: 'event.t sai (không phải số, < 0, hoặc ≥ độ dài phim)',
  A07: 'event.type không có trong bảng SFX',
  A08: 'event.material sai (impact cần metal | wood | glass | soft)',
  A09: 'event.gain ngoài −24…+6 dB',
  A10: 'duration sai hoặc lệch MP4 quá 1 khung',
  A11: 'giọng đọc tràn quá cuối phim (sẽ bị cắt đuôi)',
  A12: 'khoá lạ (bị bỏ qua) — cảnh báo',
  A13: 'event.dur / pan / count / bpm sai',
  A14: 'events không theo thứ tự thời gian — cảnh báo (vẫn dựng, tự sắp)',
  A15: 'quiet sai (cần mảng [t0, t1] với 0 ≤ t0 < t1 ≤ độ dài)',
  A16: 'material ghi cho loại không phải impact — cảnh báo (bị bỏ qua)',
};
const TOP = ['seed', 'duration', 'music', 'voice', 'events', 'quiet', 'note', '$schema'];
const EV_KEYS = ['t', 'type', 'material', 'gain', 'dur', 'pan', 'count', 'bpm', 'note'];
const VO_KEYS = ['file', 'offset', 'in', 'out', 'gainDb', 'note'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** đường dẫn file giọng: tuyệt đối, hoặc tương đối so với thư mục dự án, hoặc so với gốc ROOT */
export function resolveVoice(file, projectDir) {
  if (path.isAbsolute(file)) return file;
  const a = path.resolve(projectDir, file); if (fs.existsSync(a)) return a;
  return path.resolve(ROOT, file);
}

/**
 * validate(raw, { projectDir, duration (s, từ MP4 hoặc null), voiceDur: (abs)=>giây })
 *   -> { ok, errors: [{code,msg,where}], warnings: [...], cfg (chuẩn hoá) }
 */
export function validate(raw, { projectDir, duration = null, videoDuration = null, voiceDur = null } = {}) {
  const errors = [], warnings = [];
  const E = (code, where, msg) => errors.push({ code, where, msg: msg || CODES[code] });
  const Wn = (code, where, msg) => warnings.push({ code, where, msg: msg || CODES[code] });
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { E('A01', 'audio.json', 'gốc phải là object { … }'); return { ok: false, errors, warnings, cfg: null }; }
  for (const k of Object.keys(raw)) if (!TOP.includes(k)) Wn('A12', k, `khoá lạ "${k}" bị bỏ qua`);
  // seed
  const seed = raw.seed;
  if (!((typeof seed === 'string' && seed.trim()) || Number.isInteger(seed))) E('A02', 'seed');
  // duration
  let D = videoDuration;
  if (raw.duration !== undefined) {
    if (!isNum(raw.duration) || raw.duration <= 0 || raw.duration > 600) E('A10', 'duration', 'duration phải là số giây > 0 (≤ 600)');
    else {
      if (videoDuration != null && Math.abs(raw.duration - videoDuration) > 1 / 60 + 1e-6) E('A10', 'duration', `duration ${raw.duration} s lệch MP4 ${videoDuration.toFixed(3)} s quá 1 khung`);
      D = raw.duration;
    }
  }
  if (D == null && duration != null) D = duration;
  if (D == null) E('A10', 'duration', 'không biết độ dài phim: ghi "duration" hoặc build MP4 vào out/ trước');
  // music
  let music = null;
  if (raw.music !== null && raw.music !== undefined) {
    const m = raw.music;
    if (typeof m !== 'object' || Array.isArray(m)) E('A03', 'music', 'music phải là object { mood, gainDb } hoặc null');
    else {
      if (!MOOD_NAMES.includes(m.mood)) E('A03', 'music.mood', `mood "${m.mood}" không có; chọn: ${MOOD_NAMES.join(' | ')}`);
      if (m.gainDb !== undefined && (!isNum(m.gainDb) || m.gainDb < -24 || m.gainDb > 6)) E('A03', 'music.gainDb', 'gainDb phải trong −24…+6');
      for (const k of Object.keys(m)) if (!['mood', 'gainDb', 'note'].includes(k)) Wn('A12', `music.${k}`);
      music = { mood: m.mood, gainDb: m.gainDb ?? 0 };
    }
  }
  // voice
  let voice = [];
  if (raw.voice !== null && raw.voice !== undefined) {
    const list = Array.isArray(raw.voice) ? raw.voice : [raw.voice];
    list.forEach((v, i) => {
      const w = Array.isArray(raw.voice) ? `voice[${i}]` : 'voice';
      if (!v || typeof v !== 'object') { E('A04', w, 'mỗi đoạn giọng là object { file, offset }'); return; }
      for (const k of Object.keys(v)) if (!VO_KEYS.includes(k)) Wn('A12', `${w}.${k}`);
      if (typeof v.file !== 'string' || !v.file) { E('A04', `${w}.file`, 'thiếu "file"'); return; }
      const abs = resolveVoice(v.file, projectDir || ROOT);
      if (!fs.existsSync(abs)) { E('A04', `${w}.file`, `không thấy file giọng ${v.file}`); return; }
      const off = v.offset ?? 0;
      if (!isNum(off) || off < 0) E('A04', `${w}.offset`, 'offset phải là số giây ≥ 0 (giây phim lúc giọng bắt đầu)');
      const total = voiceDur ? voiceDur(abs) : null;
      const a = v.in ?? 0, b = v.out ?? total;
      if (!isNum(a) || a < 0) E('A04', `${w}.in`, 'in phải ≥ 0 (giây trong file giọng)');
      if (b != null && (!isNum(b) || b <= a)) E('A04', `${w}.out`, 'out phải > in');
      if (b != null && total != null && b > total + 1e-3) E('A04', `${w}.out`, `out ${b} s vượt độ dài file ${total.toFixed(3)} s`);
      if (v.gainDb !== undefined && (!isNum(v.gainDb) || v.gainDb < -12 || v.gainDb > 6)) E('A04', `${w}.gainDb`, 'gainDb phải trong −12…+6');
      const len = b != null ? b - a : null;
      if (D != null && len != null && isNum(off) && off + len > D + 1e-6) E('A11', w, `giọng kết thúc ở ${(off + len).toFixed(3)} s > độ dài phim ${D.toFixed(3)} s`);
      voice.push({ file: v.file, abs, offset: off, in: a, out: b, gainDb: v.gainDb ?? 0 });
    });
    voice.sort((x, y) => x.offset - y.offset);
    for (let i = 1; i < voice.length; i++) { const p = voice[i - 1]; if (p.out != null && p.offset + (p.out - p.in) > voice[i].offset + 1e-6) E('A04', `voice[${i}]`, 'hai đoạn giọng chồng lên nhau'); }
  }
  // events
  const events = [];
  if (raw.events === undefined) Wn('A05', 'events', 'không có events: chỉ nhạc + giọng');
  else if (!Array.isArray(raw.events)) E('A05', 'events');
  else {
    let prev = -Infinity, unsorted = false;
    raw.events.forEach((e, i) => {
      const w = `events[${i}]`;
      if (!e || typeof e !== 'object') { E('A06', w, 'mỗi event là object { t, type }'); return; }
      for (const k of Object.keys(e)) if (!EV_KEYS.includes(k)) Wn('A12', `${w}.${k}`);
      let bad = false;
      if (!isNum(e.t) || e.t < 0 || (D != null && e.t >= D)) { E('A06', `${w}.t`, `t = ${JSON.stringify(e.t)}: cần số giây trong [0, ${D != null ? D.toFixed(3) : '?'})`); bad = true; }
      if (!SFX_TYPES.includes(e.type)) { E('A07', `${w}.type`, `type "${e.type}" không có; chọn: ${SFX_TYPES.join(' | ')}`); bad = true; }
      if (e.type === 'impact' && e.material !== undefined && !MATERIALS[e.material]) { E('A08', `${w}.material`, `material "${e.material}": cần ${Object.keys(MATERIALS).join(' | ')}`); bad = true; }
      if (e.type !== 'impact' && e.material !== undefined) Wn('A16', `${w}.material`);
      if (e.gain !== undefined && (!isNum(e.gain) || e.gain < -24 || e.gain > 6)) { E('A09', `${w}.gain`); bad = true; }
      if (e.dur !== undefined && (!isNum(e.dur) || e.dur <= 0 || e.dur > 6)) { E('A13', `${w}.dur`, 'dur phải trong (0, 6] giây'); bad = true; }
      if (e.dur !== undefined && SFX_TABLE[e.type] && SFX_TABLE[e.type].dur === undefined && e.type !== 'heartbeat') Wn('A13', `${w}.dur`, `loại "${e.type}" không dùng dur (bỏ qua)`);
      if (e.pan !== undefined && (!isNum(e.pan) || e.pan < -1 || e.pan > 1)) { E('A13', `${w}.pan`, 'pan phải trong −1…+1'); bad = true; }
      if (e.count !== undefined && (!Number.isInteger(e.count) || e.count < 1 || e.count > 8)) { E('A13', `${w}.count`, 'count là số nguyên 1…8 (heartbeat)'); bad = true; }
      if (e.bpm !== undefined && (!isNum(e.bpm) || e.bpm < 40 || e.bpm > 160)) { E('A13', `${w}.bpm`, 'bpm trong 40…160 (heartbeat)'); bad = true; }
      if (isNum(e.t) && e.t < prev) unsorted = true;
      if (isNum(e.t)) prev = Math.max(prev, e.t);
      if (!bad) events.push({ t: e.t, type: e.type, material: e.type === 'impact' ? e.material ?? 'metal' : undefined, gain: e.gain, dur: e.dur, pan: e.pan, count: e.count, bpm: e.bpm, note: e.note });
    });
    if (unsorted) Wn('A14', 'events');
  }
  // quiet
  const quiet = [];
  if (raw.quiet !== undefined) {
    if (!Array.isArray(raw.quiet)) E('A15', 'quiet');
    else raw.quiet.forEach((q, i) => {
      if (!Array.isArray(q) || q.length !== 2 || !isNum(q[0]) || !isNum(q[1]) || q[0] < 0 || q[1] <= q[0] || (D != null && q[1] > D + 1e-6)) E('A15', `quiet[${i}]`);
      else quiet.push([q[0], q[1]]);
    });
  }
  const cfg = { seed: typeof seed === 'string' ? seed : String(seed), duration: D, music, voice, events: events.sort((a, b) => a.t - b.t), quiet };
  return { ok: errors.length === 0, errors, warnings, cfg };
}

/** in danh sách lỗi / cảnh báo tiếng Việt */
export function formatIssues({ errors, warnings }) {
  const L = [];
  for (const e of errors) L.push(`  LỖI ${e.code}  ${e.where}: ${e.msg}`);
  for (const w of warnings) L.push(`  CẢNH BÁO ${w.code}  ${w.where}: ${w.msg}`);
  return L.join('\n');
}
