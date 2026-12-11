#!/usr/bin/env node
// build_project.mjs — sinh projects/blood_vessels/project.json + audio.json (+ facts.json nếu chưa có) từ BEATS (common.js) và mốc TỪ của
// giọng v3 (projects/blood_vessels/voice/voice.json). Chạy từ ROOT:   node kit/scenes/blood_vessels/tools/build_project.mjs
// Sửa ở ĐÂY, không sửa tay project.json. Shot chưa có file cảnh → cảnh tạm _tam.js (tài sản tĩnh) để bản nháp chạy qua mọi cổng.
// Ranh shot = BEATS.s02…s11 (khoảng lặng giữa câu). Phụ đề: nội dung chốt của KE_HOACH_CHI_TIET mục 4, mốc theo từ (không thẻ nào sớm hơn
// từ đầu tiên của nó). Nhãn neo vào anchor của shot chỉ được thêm khi file shot thật đã có (cảnh tạm không có anchor đó).
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const P = (...a) => path.join(ROOT, ...a);
const V = JSON.parse(fs.readFileSync(P('projects/blood_vessels/voice/voice.json'), 'utf8'));
const src = fs.readFileSync(P('kit/scenes/blood_vessels/common.js'), 'utf8');
const B = new Function('return ' + src.match(/export const BEATS = Object\.freeze\((\{[\s\S]*?\n\})\);/)[1])();
const T = B.T;

// ---------- mốc từ ----------
const norm = (w) => w.toLowerCase().replace(/[.,:;?!–„“"]+/g, '');
function word(i, w, k = 0) {
  const s = V.sentences[i], hits = (s.words || []).filter((x) => norm(x.word).startsWith(norm(w)));
  if (!hits[k]) throw new Error(`không thấy từ "${w}" (lần ${k}) trong câu ${i}`);
  return { t0: hits[k].start, t1: hits[k].end };
}
const S = (i) => V.sentences[i];
// mép tiếng thật (silencedetect) cho từ đứng sau khoảng lặng — cùng giá trị với BEATS
const edge = { falsch: B.falsch, zehnmal: B.zehnmal, kontinente: B.kontinente, pumpt: B.pumpt, jetzt: B.jetzt };

// ---------- shot ----------
const SC = (f) => `../../kit/scenes/blood_vessels/${f}`;
const has = (f) => fs.existsSync(P('kit/scenes/blood_vessels', f));
const SHOTS = [
  { id: 's01_hook', file: 's01_hook.js', t0: 0, tam: 'hand' },
  { id: 's02_feld', file: 's02_feld.js', t0: B.s02, tam: 'pitch' },
  { id: 's03_milliarden', file: 's03_milliarden.js', t0: B.s03, tam: 'arm' },
  { id: 's04_kapillaren', file: 's04_kapillaren.js', t0: B.s04, tam: 'muscle', transition: { type: 'dissolve', dur: 0.25 } },
  { id: 's05_turm', file: 's05_deutschland.js', t0: B.s05, tam: 'map', transition: { type: 'dip', dur: 0.27, color: '#1F7FCC' } },
  { id: 's06_autobahn', file: 's05_deutschland.js', t0: B.s06, tam: 'map' },
  { id: 's07_alpen', file: 's07_erde.js', t0: B.s07, tam: 'globe' },
  { id: 's08_erde', file: 's07_erde.js', t0: B.s08, tam: 'globe' },
  { id: 's09_liter', file: 's09_liter.js', t0: B.s09, tam: 'cylinder', transition: { type: 'dip', dur: 0.27, color: '#1F7FCC' } },
  { id: 's10_kreislauf', file: 's10_kreislauf.js', t0: B.s10, tam: 'circuit' },
  { id: 's11_loop', file: 's11_loop.js', t0: B.s11, tam: 'hand', transition: { type: 'dissolve', dur: 0.3 } },
];
// cú máy tĩnh cho cảnh tạm (tư thế cuối shot theo kế hoạch) — shot thật tự khai cú máy
const box = (c, s) => ({ center: c, size: s });
// cảnh tạm: đẩy nhẹ (cỡ × 1,05, azim + 4°) + drift để qa_motion không báo "đứng chết"
const still = (target, subject, pose, fStop = 11) => { const to = { ...pose, azim: pose.azim + 4 }; for (const k of ['fill', 'fillW']) if (to[k]) to[k] = +(to[k] * 1.05).toFixed(4); if (to.dist) to.dist = +(to.dist * 0.95).toFixed(3);
  return { subject, drift: 0.3, shots: [{ preset: 'custom', target, from: pose, to, fStop, focus: 'target' }] }; };
const TAM_CAM = {
  hand: still([0, 9.5, 0], box([0, 9.5, 0], [10, 19, 3]), { fill: 0.47, azim: 12, elev: 6, frameY: 830 }, 5.6),
  pitch: still([0, 0, 0], box([0, 0, 0], [68, 0.1, 105]), { fill: 0.43, azim: 0, elev: 64, frameY: 873 }),
  arm: still('block_face', null, { fill: 0.66, azim: -2, elev: 6, frameY: 900 }, 9),
  muscle: still([0, 0, 0], box([0, 0, 0], [10, 10, 0.2]), { fillW: 0.704, azim: 2, elev: 1, frameY: 800 }, 9),
  map: still([0.035, 0, 0.045], box([0.035, 0.05, 0.045], [6.4, 0.1, 8.7]), { fillW: 0.66, azim: 6, elev: 64, frameY: 910 }),
  globe: still([0, 0, 0], box([0, 0, 0], [2.2, 2.2, 2.2]), { dist: 9.6, azim: 0, elev: 0, frameY: 780 }),
  cylinder: still([0, 26, 0], box([0, 26, 0], [16, 52, 16]), { fill: 0.45, azim: 14, elev: 8, frameY: 832, frameX: 400 }, 8),
  circuit: still([0, 0, 0], box([0, 0, 0], [30, 30, 4]), { fill: 0.375, azim: 6, elev: 4, frameY: 900 }, 9),
};
const timeline = SHOTS.map((s, i) => {
  const next = i + 1 < SHOTS.length ? SHOTS[i + 1].t0 : T, real = has(s.file);
  const e = { id: s.id, scene: SC(real ? s.file : '_tam.js'), start: +s.t0.toFixed(3), dur: +(next - s.t0).toFixed(3), params: { t0: +s.t0.toFixed(3) } };
  if (!real) { e.params.tam = s.tam; const c = JSON.parse(JSON.stringify(TAM_CAM[s.tam])); if (!c.subject) delete c.subject; e.params.camera = c; }
  if (s.transition) e.transition = s.transition;
  return e;
});
const real = (id) => has(SHOTS.find((s) => s.id === id).file);

// ---------- phụ đề (KE_HOACH mục 4; *vàng* ~hồng~) ----------
const cap = (t0, t1, words, extra = {}) => ({ t0: +t0.toFixed(3), t1: +t1.toFixed(3), words, ...extra });
const w = (txt, r, key) => ({ w: txt, t0: +r.t0.toFixed(3), t1: +r.t1.toFixed(3), ...(key ? { key } : {}) });
const at = (t0, t1 = t0 + 0.3) => ({ t0, t1 });
const captions = [];
{ const a = word(0, 'deine'), b = word(0, 'Blutgef'); captions.push(cap(S(0).start, B.heraus - 0.02, [w('deine', a), w('Blutgefäße', b, 'accentKey')])); }
{ const a = word(0, 'alle'), b = word(0, 'herausz'); captions.push(cap(B.heraus, S(0).end + 0.12, [w('alle', at(B.heraus, a.t1)), w('herausziehen?', b, 'accentKey')])); }
{ const a = word(1, 'Bundesliga'); captions.push(cap(a.t0, word(1, 'also').t0 - 0.02, [w('Bundesliga-Spielfeld', a, 'accentKey')])); }
{ const a = word(1, '105'), m = word(1, 'Meter'); captions.push(cap(word(1, 'also').t0, B.falsch - 0.05, [w('105 Meter?', { t0: a.t0, t1: m.t1 }, 'accentKey')], { fact: 'F01' })); }
{ const a = word(2, 'In'), d = word(2, 'dir'); captions.push(cap(a.t0, B.milliarden - 0.02, [w('In', a), w('dir:', d)])); }
{ const m = word(2, 'Milliarden'), ad = word(2, 'Adern'); captions.push(cap(m.t0, 10.3, [w('Milliarden', m, 'accentKey'), w('Adern', ad)], { fact: 'F02' })); }
{ const h = word(2, 'Hunderte'), q = word(2, 'Kapillaren'); captions.push(cap(h.t0, B.zehnmal - 0.02, [w('Hunderte', h, 'accentKey'), w('pro mm²', q)], { fact: 'F03' })); }
{ const e = word(2, 'zehnmal'), d = word(2, 'dünner'); captions.push(cap(B.zehnmal, S(2).end + 0.12, [w('etwa', at(B.zehnmal, B.zehnmal + 0.2)), w('zehnmal', { t0: B.zehnmal, t1: e.t1 }, 'accentKey'), w('dünner', d)], { fact: 'F05' })); }
{ const a = word(3, 'Berliner'), b = word(3, 'Fernsehturm'); captions.push(cap(a.t0, B.spulen - 0.02, [w('Berliner', a), w('Fernsehturm', b, 'accentKey')])); }
{ const a = word(3, 'alles'), b = word(3, 'spulen'); captions.push(cap(B.spulen, S(3).end + 0.12, [w('alles', a), w('abspulen', b, 'accentKey')])); }
{ const n = word(4, 'Nach'), z = word(4, '13'), k = word(4, 'Kilometern'); captions.push(cap(n.t0, B.autobahnen - 0.02, [w('Nach', n), w('13.200', z, 'accentKey'), w('Kilometern', k)], { fact: 'F06' })); }
{ const a = word(4, 'alle'), b = word(4, 'Autobahnen'); captions.push(cap(B.autobahnen, S(4).end + 0.12, [w('alle', at(B.autobahnen, a.t1 > B.autobahnen ? a.t1 : B.autobahnen + 0.1)), w('Autobahnen', b, 'accentKey')])); }
{ const u = word(5, 'über'), d = word(5, 'die'), a = word(5, 'Alpen'); captions.push(cap(u.t0, B.kontinente - 0.02, [w('über', u), w('die', d), w('Alpen', a, 'accentKey')])); }
{ const k = word(5, 'Kontinente'), u = word(5, 'und'), m = word(5, 'Meere'); captions.push(cap(B.kontinente, S(5).end + 0.2, [w('Kontinente', k), w('und', u), w('Meere', m, 'accentKey')])); }
{ const a = word(6, 'Am'), e = word(6, 'Ende'); captions.push(cap(a.t0, B.geschaetzt - 0.02, [w('Am', a), w('Ende:', e)])); }
{ const g = word(6, 'geschätzt'), n = word(6, '19'), k = word(6, 'Kilometer'); captions.push(cap(B.geschaetzt, B.fastHalb - 0.02, [w('geschätzt', g), w('19.000 km', { t0: n.t0, t1: k.t1 }, 'accentKey')], { fact: 'F08' })); }
{ const f = word(6, 'fast'), h = word(6, 'halb'), u = word(6, 'um'), d = word(6, 'die'), e = word(6, 'Erde'); captions.push(cap(B.fastHalb, S(6).end + 0.08, [w('fast', f), w('halb', h, 'accentKey'), w('um', u), w('die', d), w('Erde', e)])); }
{ const d = word(7, 'deine'), f = word(7, '5'), l = word(7, 'Liter'), b = word(7, 'Blut'); captions.push(cap(d.t0, b.t1, [w('deine', d), w('5 Liter', { t0: f.t0, t1: l.t1 }, 'accentKey'), w('Blut?', b)], { fact: 'F10' })); }
{ const a = word(7, 'alles'), l = word(7, 'läuft'), p = word(7, 'parallel'); captions.push(cap(a.t0, B.pumpt - 0.02, [w('alles', a), w('läuft', l), w('parallel', p, 'accentKey')])); }
{ const d = word(7, 'dein'), h = word(7, 'Herz'), p = word(7, 'pumpt'); captions.push(cap(B.pumpt, word(7, 'in').t0 - 0.02, [w('dein', d), w('Herz', h), w('pumpt', { t0: B.pumpt, t1: p.t1 }, 'accentKey')])); }
{ const i = word(7, 'in'), n = word(7, '60'), s = word(7, 'Sekunden'); captions.push(cap(i.t0, B.durch + 0.05, [w('in', i), w('60 Sekunden', { t0: n.t0, t1: s.t1 }, 'accentKey')], { fact: 'F10' })); }
{ const z = word(8, 'Sechzig'), s = word(8, 'Sekunden'); captions.push(cap(z.t0, B.jetzt - 0.02, [w('Sechzig', z, 'accentKey'), w('Sekunden.', s)], { fact: 'F10' })); }
{ const g = word(8, 'Genau'), j = word(8, 'jetzt'), i = word(8, 'in'), d = word(8, 'dir'); captions.push(cap(B.jetzt, S(8).end + 0.26, [w('Genau', at(B.jetzt, g.t1)), w('jetzt,', j, 'accentKey'), w('in', i), w('dir.', d)])); }
for (let i = 0; i + 1 < captions.length; i++) captions[i].t1 = Math.min(captions[i].t1, captions[i + 1].t0 - 0.02);

const sh = (id) => timeline.find((e) => e.id === id);
const text = {
  preset: 'science_pro_de',
  captions,
  titles: [{ text: '~Falsch.~', t0: B.falsch, t1: B.s03 - 0.1, y: 520, hideCaptions: true }],
  // thẻ đếm S02/S06/S08 (km) và S09 „Blut" / S10 „in Ruhe, ca." đều vẽ trong cảnh bằng createKmCounter (common.js): thẻ counters của kit
  // dùng Space Grotesk → chữ số „1" bị nứt (DUYET 2.4, Kit cần bổ sung) → không khai counters ở đây.
  counters: [],
  labels: [
    // S03: BỎ nhãn „etwa 10 Milliarden (Schätzung)" (DUYET mục 4: còn 0,85 s, không kịp đọc)
    { text: 'Skelettmuskel: ca. 300–450 pro mm²', anchor: 'square_tl', scene: 's04_kapillaren', t0: B.s04 + 0.3, t1: B.zehnmal - 0.1, at: [520, 350], fact: 'F03' },
    { text: 'Haar: ca. 70 µm', anchor: 'hair', scene: 's04_kapillaren', t0: B.zehnmal + 0.55, t1: B.s05 - 0.05, key: 'accentKey', fact: 'F05' },
    { text: 'Kapillare: 5–10 µm', anchor: 'capillary_main', scene: 's04_kapillaren', t0: B.zehnmal + 0.75, t1: B.s05 - 0.05, key: 'accentKey', fact: 'F05' },
    { text: 'Alpen', anchor: 'alps', scene: 's07_alpen', t0: B.s07 + 0.2, t1: 21.5, at: [380, 730] },   // DUYET_NHAP_1 mục 7: hộp trái-dưới dãy núi, dây ≤ 120 px (neo trôi lên nhanh sau 21,5 s)
    { text: '≈ 13.200 km', anchor: 'bead', scene: 's08_erde', t0: B.km19 - 0.6, t1: B.fastHalb - 0.1, side: 'left', fact: 'F06' },
    { text: 'Hälfte', anchor: 'half_mark', scene: 's08_erde', t0: B.fastHalb, t1: B.s09 - 0.1, at: [700, 1085], fact: 'F09' },
  ].filter((l) => real(l.scene)),
  options: { lead: 0.0167, hideCaptionsDuringTitle: true, maxCPS: 19, srt: 'phrases' },
};

const project = {
  name: 'blood_vessels',
  note: `Shorts dọc ${T.toFixed(2)} s "Wie lang sind deine Blutgefäße?" (video 03). Giọng v3 projects/blood_vessels/voice (Lars). Sinh bởi kit/scenes/blood_vessels/tools/build_project.mjs — sửa ở đó, không sửa tay.`,
  plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'],
  timeline,
  text,
  qa: { rhythm: { events: [0.35, B.blutgefaesse, B.heraus, B.meter105, B.falsch, B.milliarden, B.hunderte, B.zehnmal, B.spulen, B.nach, B.autobahnen + 0.25, B.hinterDir, B.kontinente, B.amEnde, B.km19, B.s09 + 0.3, B.parallel, B.durch, B.jetzt].map((x) => +x.toFixed(3)) } },
};

// ---------- audio.json (DAO_DIEN_HINH mục 5) ----------
const E = (t, type, o = {}) => ({ t: +Math.max(0.01, t).toFixed(3), type, ...o });
const audio = {
  $schema: '../../kit/audio/audio.schema.json',
  note: 'blood_vessels: giọng v3 voice/voice.wav; nhạc 1 mood (kit chưa đổi mood theo đoạn — ghi "Kit cần bổ sung"); SFX theo BEATS (build_project.mjs).',
  seed: 'blood-vessels-03',
  duration: T,
  music: { mood: 'clean_tech', gainDb: -2 },
  voice: { file: 'voice/voice.wav', offset: 0 },
  events: [
    E(0.35, 'heartbeat', { count: 1, bpm: 73, gain: -4, note: 'S01 sóng mạch đầu' }),
    E(B.blutgefaesse, 'heartbeat', { count: 1, bpm: 73, gain: -6, note: 'S01 sóng thứ hai' }),
    E(B.heraus, 'whoosh', { dur: 1.2, gain: -8, note: 'sợi chỉ chui ra' }),
    E(B.s02 - 0.08, 'whoosh', { dur: 0.35, gain: -5, note: 'whip lên S01→S02' }),
    E(B.meter105, 'tick', { gain: -3, note: 'chốt 105 m' }),
    E(B.falsch, 'impact', { material: 'soft', gain: -4, note: '„Falsch." trầm' }),
    E(B.s03 - 0.08, 'whoosh', { dur: 0.4, gain: -5, note: 'whip xuống S02→S03' }),
    ...[0, 0.12, 0.22, 0.3, 0.37, 0.43, 0.49, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85].map((d, i) => E(B.hunderte - 0.3 + d, 'drop', { gain: -10 + Math.min(4, i * 0.4), note: i ? undefined : 'S04 chấm mao mạch bật (thưa → dày)' })),
    E(B.spulen, 'tick', { dur: B.s06 - B.spulen + 0.3, gain: -9, note: 'cuộn chỉ quay (12 Hz)' }),
    E(B.autobahnen + 0.25, 'tick', { gain: -3, note: 'chốt 13.200' }),
    E(B.s07 - 0.08, 'whoosh', { dur: 0.4, gain: -5, note: 'whip xuống S06→S07' }),
    E(B.km19, 'tick', { gain: -3, note: 'chốt 19.000' }),
    E(28.31, 'tick', { gain: -4, note: 'chốt 5 Liter' }),
    E(B.s10 - 0.08, 'whoosh', { dur: 0.35, gain: -6, note: 'whip xuống S09→S10' }),
    E(B.durch, 'heartbeat', { count: 1, bpm: 72, gain: -3, note: 'nhịp mạnh khi sóng về tim' }),
    E(B.durch + 0.02, 'tick', { gain: -4, note: 'chốt 60 s' }),
    E(B.s11 + 0.6, 'heartbeat', { count: 2, bpm: 73, gain: -7, note: 'S11 khớp nhịp đập' }),
  ].map((e) => { if (e.note === undefined) delete e.note; return e; }).sort((a, b) => a.t - b.t),
};
fs.writeFileSync(P('projects/blood_vessels/project.json'), JSON.stringify(project, null, 1));
fs.writeFileSync(P('projects/blood_vessels/audio.json'), JSON.stringify(audio, null, 1));
if (!fs.existsSync(P('projects/blood_vessels/facts.json'))) fs.copyFileSync(P('videos/03_blood_vessels/01_kich_ban/facts.json'), P('projects/blood_vessels/facts.json'));
console.log(`project.json: ${timeline.length} shot, ${T.toFixed(2)} s, ${captions.length} phụ đề, ${text.labels.length} nhãn`);
for (const e of timeline) console.log(`  ${e.id.padEnd(15)} ${e.start.toFixed(2).padStart(6)} +${e.dur.toFixed(2)}  ${path.basename(e.scene)}${e.params.tam ? ' (tạm: ' + e.params.tam + ')' : ''}`);
