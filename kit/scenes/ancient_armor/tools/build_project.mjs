#!/usr/bin/env node
// build_project.mjs — sinh projects/ancient_armor/project.json + audio.json (+ facts.json nếu chưa có) từ BEATS (common.js) và mốc TỪ của
// giọng thật (projects/ancient_armor/voice/voice.json). Chạy từ ROOT:   node kit/scenes/ancient_armor/tools/build_project.mjs
// Sửa ở ĐÂY, không sửa tay project.json. Shot chưa có file cảnh → cảnh tạm _tam_<sân khấu>.js (tài sản tĩnh) để bản nháp chạy qua mọi cổng.
// Ranh shot = BEATS.s02…s14 (khoảng lặng). S14 = 2 mục timeline (a: GIÁ s14_loop.js, b: MẶT CẮT s14b_loop.js, hoà 0,25 s) vì look cấp module.
// Phụ đề: nội dung chốt của KE_HOACH_CHI_TIET mục 4, mốc theo từ (mép tiếng thật ở các từ whisper trễ — cùng giá trị BEATS);
// không thẻ nào sớm hơn từ đầu tiên của nó. Nhãn neo vào anchor của shot chỉ thêm khi file shot thật đã có (cảnh tạm không có anchor đó).
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const P = (...a) => path.join(ROOT, ...a);
const V = JSON.parse(fs.readFileSync(P('projects/ancient_armor/voice/voice.json'), 'utf8'));
const src = fs.readFileSync(P('kit/scenes/ancient_armor/common.js'), 'utf8');
const B = new Function('return ' + src.match(/export const BEATS = Object\.freeze\((\{[\s\S]*?\n\})\);/)[1])();
const T = B.T;

// ---------- mốc từ ----------
const norm = (w) => w.toLowerCase().replace(/[.,:;?!–„“"]+/g, '');
function word(i, w, k = 0) {
  const s = V.sentences[i], hits = (s.words || []).filter((x) => norm(x.word).startsWith(norm(w)));
  if (!hits[k]) throw new Error(`không thấy từ "${w}" (lần ${k}) trong câu ${i}`);
  return { t0: hits[k].start, t1: hits[k].end };
}
// mép tiếng thật (đường bao RMS / silencedetect) cho từ whisper trễ — cùng giá trị với BEATS
const E = (t0, t1) => ({ t0, t1 });
const S = (i) => V.sentences[i];

// ---------- shot ----------
const SC = (f) => `../../kit/scenes/ancient_armor/${f}`;
const has = (f) => fs.existsSync(P('kit/scenes/ancient_armor', f));
const DIP = { type: 'dip', dur: 0.25, color: '#1F7FCC' };
const SHOTS = [
  { id: 's01_schnitt', file: 's01_schnitt.js', t0: 0, tam: 'section' },
  { id: 's02_frage', file: 's02_frage.js', t0: B.s02, tam: 'stand' },
  { id: 's03_denkfehler', file: 's02_frage.js', t0: B.s03, tam: 'stand' },
  { id: 's04_kette', file: 's04_kette.js', t0: B.s04, tam: 'mail' },
  { id: 's05_platte', file: 's05_wucht.js', t0: B.s05, tam: 'stand' },
  { id: 's06_punkt', file: 's05_wucht.js', t0: B.s06, tam: 'stand' },
  { id: 's07_beschuss', file: 's07_beschuss.js', t0: B.s07, tam: 'dark', transition: DIP },
  { id: 's08_delle', file: 's07_beschuss.js', t0: B.s08, tam: 'dark' },
  { id: 's09_parabellum', file: 's09_flug.js', t0: B.s09, tam: 'flight' },
  { id: 's10_joule', file: 's09_flug.js', t0: B.s10, tam: 'flight' },
  { id: 's11_flaeche', file: 's11_flaeche.js', t0: B.s11, tam: 'stand' },
  { id: 's12_riss', file: 's12_riss.js', t0: B.s12, tam: 'section' },
  { id: 's13_kette2', file: 's13_kette2.js', t0: B.s13, tam: 'swatch' },
  { id: 's14a_loop', file: 's14_loop.js', t0: B.s14, tam: 'stand', transition: { type: 'dip', dur: 0.2, color: '#1F7FCC' } },
  { id: 's14b_loop', file: 's14b_loop.js', t0: +(B.alles - 0.22).toFixed(3), tam: 'section', transition: { type: 'dissolve', dur: 0.25 } },
];
// cú máy tĩnh cho cảnh tạm (tư thế chính của sân khấu) — đẩy nhẹ (px × 1,05, azim + 4) + drift để qa_motion không báo "đứng chết"
const D = (px) => 960 / (px * Math.tan(15 * Math.PI / 180));
const still = (target, px, azim, elev, frameX, frameY, fStop, subject = null) => {
  const from = { dist: +D(px).toFixed(3), azim, elev, frameX, frameY }, to = { ...from, dist: +D(px * 1.05).toFixed(3), azim: azim + 4 };
  const c = { drift: 0.3, shots: [{ preset: 'custom', target, from, to, fStop, focus: 'target' }] }; if (subject) c.subject = subject; return c;
};
const TAM_CAM = {
  section: still([0, 0, 0], 40, -6, 4, 800, 840, 8, { center: [0, 0, -6], size: [30, 20, 14] }),
  stand: still([-2, -4, 0], 15.9, -32, 6, 620, 840, 11, { center: [-2, -4, 0], size: [30, 42, 38] }),
  dark: still([-2, -4, 0], 15.9, -32, 6, 620, 840, 11, { center: [-2, -4, 0], size: [30, 42, 38] }),
  mail: still([-6, 1, 4], 24, -30, 8, 540, 880, 5.6, { center: [-2, -2, 0], size: [32, 50, 36] }),
  swatch: still([0, 0, 0], 60, -48, 4, 600, 820, 5.6, { center: [0, 0, 0], size: [2, 38, 30] }),
  flight: still([0, 0, 0], 36, -12, 5, 520, 800, 8, { center: [0, 0, 0], size: [15.5, 9, 9] }),
};
const timeline = SHOTS.map((s, i) => {
  const next = i + 1 < SHOTS.length ? SHOTS[i + 1] : null, real = has(s.file);
  let end = next ? next.t0 : T;
  if (next && next.transition?.type === 'dissolve') end = next.t0 + next.transition.dur;   // cảnh trước còn chạy suốt lúc hoà
  const e = { id: s.id, scene: SC(real ? s.file : `_tam_${s.tam === 'swatch' ? 'mail' : s.tam}.js`), start: +s.t0.toFixed(3), dur: +(end - s.t0).toFixed(3), params: { t0: +s.t0.toFixed(3) } };
  if (!real) { e.params.tam = s.tam; e.params.camera = JSON.parse(JSON.stringify(TAM_CAM[s.tam])); }
  if (s.transition) e.transition = s.transition;
  return e;
});
const real = (id) => has(SHOTS.find((s) => s.id === id).file);

// ---------- phụ đề (KE_HOACH mục 4; *vàng* ~hồng~) ----------
const cap = (t0, t1, words, extra = {}) => ({ t0: +t0.toFixed(3), t1: +t1.toFixed(3), split: false, words, ...extra });   // split: false — giữ một thẻ (kit co wdth), không tách mất mốc từ
const w = (txt, r, key) => ({ w: txt, t0: +r.t0.toFixed(3), t1: +r.t1.toFixed(3), ...(key ? { key } : {}) });
const captions = [];
// S01–S02 (câu 1)
captions.push(cap(S(0).start, B.s02 - 0.03, [w('Zwei', word(0, 'Zwei')), w('Millimeter', word(0, 'Millimeter'), 'accentKey'), w('Stahl', E(B.stahl, word(0, 'Stahl').t1))], { fact: 'F01' }));
{ const e1 = word(0, 'eine', 0), r = word(0, 'Ritter'), e2 = word(0, 'eine', 1); captions.push(cap(e1.t0, e2.t0 - 0.02, [w('eine', e1), w('Ritterrüstung', r, 'accentKey')])); }
{ const e2 = word(0, 'eine', 1), m = word(0, 'moderne'), k = word(0, 'Kugel'); captions.push(cap(e2.t0, B.s03 - 0.04, [w('eine', e2), w('moderne', m), w('Kugel?', E(B.kugel, k.t1), 'accentKey')])); }
// S03 (câu 2): „Viele denken: Ja." — tiêu đề ~Denkfehler~ ẩn phụ đề
{ const v = word(1, 'Viele'), d = word(1, 'denken'); captions.push(cap(v.t0, B.genau - 0.05, [w('Viele', v), w('denken:', d), w('Ja.', E(B.ja, 4.51), 'accentKey')])); }
// S04–S05 (câu 3)
captions.push(cap(B.ein, B.blockt - 0.02, [w('Ein', E(B.ein, B.kettenhemd1)), w('Kettenhemd', E(B.kettenhemd1, 7.34), 'accentKey')]));
captions.push(cap(B.blockt, B.s05 - 0.03, [w('blockt', E(B.blockt, 7.62)), w('Schwerthiebe', E(B.schwerthiebe, word(2, 'Schwerthiebe').t1), 'accentKey')]));
{ const v = word(2, 'verteilt'); captions.push(cap(B.platten, v.t0 - 0.02, [w('Plattenpanzer', E(B.platten, v.t0), 'accentKey')])); }
{ const v = word(2, 'verteilt'), wu = word(2, 'Wucht'); captions.push(cap(v.t0, B.s06 - 0.03, [w('verteilt', E(v.t0, B.stumpfe)), w('stumpfe Wucht', E(B.stumpfe, wu.t1), 'accentKey')])); }
// S06 (câu 4)
{ const wu = word(3, 'Wucht'), ei = E(12.04, B.punkt); captions.push(cap(B.doch, B.gibt - 0.02, [w('Wucht', E(B.doch, wu.t1)), w('auf', E(wu.t1, ei.t0)), w('einen Punkt', E(ei.t0, 12.62), 'accentKey')])); }
{ const st = word(3, 'Stahl'), n = word(3, 'nach'); captions.push(cap(B.gibt, B.s07 - 0.03, [w('der Stahl', E(B.gibt + 0.17, st.t1)), w('gibt nach', E(B.gibt, n.t1), 'accentKey')])); }
// S07–S08 (câu 5)
{ const im = word(4, 'Im'), pr = word(4, 'prüften'); captions.push(cap(im.t0, pr.t0 - 0.02, [w('Im', im), w('16. Jahrhundert', E(word(4, '16').t0, word(4, 'Jahrhundert').t1), 'accentKey')], { fact: 'F04' })); }
{ const pr = word(4, 'prüften'), pe = word(4, 'per'); captions.push(cap(pr.t0, B.s08 - 0.03, [w('Prüfung', pr), w('per', pe), w('Beschuss', E(B.beschuss, word(4, 'Beschuss').t1), 'accentKey')])); }
captions.push(cap(B.delle, B.bestanden - 0.02, [w('Delle,', E(B.delle, 17.30), 'accentKey'), w('kein', E(B.keinLoch, 17.75)), w('Loch', word(4, 'Loch'))]));
captions.push(cap(B.bestanden, B.s09 - 0.03, [w('bestanden', E(B.bestanden, word(4, 'bestanden').t1), 'accentKey')]));
// S09–S10 (câu 6, 7a)
{ const n = word(5, '9-Millimeter'); captions.push(cap(n.t0, B.bisZu - 0.02, [w('9-mm-Parabellum', E(n.t0, B.trifft), 'accentKey')], { fact: 'F09' })); }
{ const b = word(5, 'bis'), z = word(5, 'zu'), k = word(5, 'km/h'); captions.push(cap(b.t0, B.s10 - 0.03, [w('bis', b), w('zu', z), w('1.400 km/h', E(word(5, '1.400').t0, k.t1), 'accentKey')], { fact: 'F07' })); }
{ const r = word(6, 'Rund'), au = word(6, 'auf'); captions.push(cap(r.t0, au.t0 - 0.02, [w('rund', r), w('500 Joule', E(B.fuenfhundert, word(6, 'Joule', 0).t1), 'accentKey')], { fact: 'F08' })); }
{ const au = word(6, 'auf'), q = word(6, 'Quadratmillimetern'); captions.push(cap(au.t0, B.s11 - 0.03, [w('auf', au), w('64 mm²', E(B.vierundsechzig, q.t1), 'accentKey')], { fact: 'F09' })); }
// S11 (câu 7b)
{ const j = word(6, 'Joule', 1); captions.push(cap(B.knapp, B.pro - 0.02, [w('knapp', E(B.knapp, 26.80)), w('acht Joule', E(26.80, j.t1), 'accentKey')], { fact: 'F10' })); }
{ const q = word(6, 'Quadratmillimeter', 1); captions.push(cap(B.pro, B.s12 - 0.03, [w('pro', E(B.pro, q.t0)), w('Quadratmillimeter', q, 'accentKey')])); }
// S12 (câu 8)
{ const be = word(7, 'Bei'), mm = word(7, 'Millimetern'); captions.push(cap(be.t0, B.reisst - 0.02, [w('Bei', be), w('zwei Millimetern', E(word(7, 'zwei').t0, mm.t1), 'accentKey')], { fact: 'F01' })); }
{ const st = word(7, 'Stahl'); captions.push(cap(B.reisst, B.splitter - 0.02, [w('reißt', E(B.reisst, 30.09), 'accentKey'), w('der Stahl', E(30.09, st.t1))])); }
{ const he = word(7, 'heraus'); captions.push(cap(B.splitter, B.s13 - 0.03, [w('Splitter', E(B.splitter, 31.21), 'accentKey'), w('hinten', word(7, 'hinten')), w('heraus', he)])); }
// S13 (câu 9)
{ const d = word(8, 'Das'), k = word(8, 'Kettenhemd'); captions.push(cap(d.t0, B.keine - 0.02, [w('Das', d), w('Kettenhemd?', E(B.kettenhemd, k.t1), 'accentKey')])); }
{ const c = word(8, 'Chance'); captions.push(cap(B.keine, B.s14 - 0.03, [w('Keine', E(B.keine, 33.72)), w('Chance.', c, 'accentKey')])); }
// S14 (câu 10) — từ hết tiếng tới T không có chữ (khung cuối sạch cho vòng lặp)
{ const a = word(9, 'Alte'), s = word(9, 'Schmiedekunst'), m = word(9, 'moderne'); captions.push(cap(a.t0, m.t0 - 0.02, [w('alte', a), w('Schmiedekunst', s, 'accentKey')])); }
{ const m = word(9, 'moderne'), b = word(9, 'Ballistik'); captions.push(cap(m.t0, B.alles - 0.02, [w('moderne', m), w('Ballistik', b, 'accentKey')])); }
{ const en = word(9, 'entscheidet'), si = word(9, 'sich'); captions.push(cap(B.alles, B.sichEnd + 0.06, [w('alles', E(B.alles, en.t0)), w('entscheidet', en, 'accentKey'), w('sich …', si)])); }
for (let i = 0; i + 1 < captions.length; i++) captions[i].t1 = Math.min(captions[i].t1, captions[i + 1].t0 - 0.02);

const text = {
  preset: 'science_pro_de',
  captions,
  titles: [{ text: '~Denkfehler~', t0: B.denkfehler, t1: B.s04 - 0.1, y: 520, hideCaptions: true }],
  // thẻ số S09 (1.400), S10 (500 J / 64 mm²), S11 (7,8) và nhãn hai dòng „Simulation, 2-mm-Stahl / …" (S12) vẽ trong cảnh bằng
  // createStatCard / createNote (common.js): thẻ counters của kit dùng Space Grotesk → „1" nứt (bài học video 03); compare của kit
  // không tách được mốc hai thẻ (thẻ phải luôn trễ 180 ms) → không khai counters / compare ở đây.
  counters: [],
  labels: [
    { text: 'Brustpanzer ca. 1,5–3 mm (15./16. Jh.)', anchor: 'plate_front', scene: 's01_schnitt', t0: 0.58, t1: B.s02 - 0.05, side: 'left', fact: 'F01' },
    { text: '≈ 2 mm', anchor: 'gauge', scene: 's01_schnitt', t0: 0.56, t1: B.s02 - 0.05, side: 'right', fact: 'F01' },
    { text: 'Annahme: prallt ab', anchor: 'hit', scene: 's03_denkfehler', t0: B.viele, t1: B.denkfehler - 0.08, at: [507, 375], key: 'accentInfo' },
    { text: 'spätes 16. Jh.: bis ca. 6 mm', anchor: 'armor_top', scene: 's07_beschuss', t0: B.jahrhundert, t1: B.s08 - 0.12, at: [348, 345], fact: 'F01' },
    { text: 'Beschussprobe: Delle = bestanden', anchor: 'hit', scene: 's08_delle', t0: B.bestanden, t1: B.s09 - 0.1, at: [507, 370], key: 'accentKey', fact: 'F04' },
    { text: '≈ 2 mm', anchor: 'gauge', scene: 's12_riss', t0: B.bei + 0.01, t1: B.reisst - 0.15, at: [770, 465], fact: 'F01' },
    { text: 'Simulation', anchor: 'hole', scene: 's13_kette2', t0: B.kettenhemd, t1: B.s14 - 0.06, at: [507, 350], key: 'accentInfo', fact: 'F13' },
  ].filter((l) => real(l.scene)),
  options: { lead: 0.0167, hideCaptionsDuringTitle: true, maxCPS: 19, srt: 'phrases' },
};

const project = {
  name: 'ancient_armor',
  note: `Shorts dọc ${T.toFixed(2)} s "Stoppt eine Ritterrüstung eine moderne Kugel?" (video 04). Giọng projects/ancient_armor/voice (Lars). Sinh bởi kit/scenes/ancient_armor/tools/build_project.mjs — sửa ở đó, không sửa tay.`,
  plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'],
  timeline,
  text,
  qa: { rhythm: { events: [0.30, 0.35, B.s02, B.kugel, B.ja - 0.12, B.ja, B.genau, B.denkfehler, B.schwerthiebe, B.stumpfe, B.flaeche, B.punkt, B.gibt, 14.6,
    B.beschuss - 0.35, B.delle, B.keinLoch, B.bestanden, 19.5, B.parabellum, B.trifft, B.kmh, B.fuenfhundert, B.vierundsechzig, B.acht,
    B.reisst - 0.25, B.reisst, B.splitter, B.kettenhemd + 0.35, B.gegen, B.alles].map((x) => +x.toFixed(3)) } },
};

// ---------- audio.json (DAO_DIEN_HINH mục 5) ----------
const EV = (t, type, o = {}) => ({ t: +Math.max(0.01, t).toFixed(3), type, ...o });
const audio = {
  $schema: '../../kit/audio/audio.schema.json',
  note: 'ancient_armor: giọng voice/voice.wav; nhạc 1 mood tense (kit chưa đổi mood theo đoạn — Kit cần bổ sung); SFX theo BEATS (build_project.mjs). Không dùng tiếng súng thật; không có loại SFX xé kim loại / xích → impact metal + hit + spark.',
  seed: 'ancient-armor-04',
  duration: T,
  music: { mood: 'tense', gainDb: -3 },
  voice: { file: 'voice/voice.wav', in: 0, out: 37.97, offset: 0 },   // giọng 37,981 s (cuối 0,49 s lặng) > T 37,98 → cắt 37,97
  events: [
    EV(0.35, 'tick', { dur: 0.3, gain: -2, note: 'thước kẹp 2 mm' }),
    EV(B.s02 - 0.05, 'whoosh', { dur: 0.35, gain: -5, note: 'whip phải S01→S02' }),
    EV(B.kugel, 'pop', { gain: -6, note: 'vòng nhấn quanh đạn' }),
    EV(B.ja - 0.12, 'whoosh', { dur: 0.3, gain: -6, note: 'đạn lao vào (Annahme)' }),
    EV(B.ja, 'impact', { material: 'metal', gain: -3, note: 'nảy (giả định)' }),
    EV(B.ja + 0.01, 'spark', { dur: 0.4, gain: -6 }),
    EV(4.75, 'whoosh', { dur: 0.6, pan: -1, gain: -7, note: 'tua ngược' }),
    EV(B.s04 - 0.05, 'whoosh', { dur: 0.35, gain: -5, note: 'whip phải S03→S04' }),
    EV(B.schwerthiebe - 0.12, 'whoosh', { dur: 0.4, gain: -6, note: 'kiếm vào' }),
    EV(B.schwerthiebe, 'impact', { material: 'metal', gain: -4, note: 'kiếm chạm xích (vang)' }),
    EV(B.schwerthiebe + 0.02, 'spark', { dur: 0.5, gain: -7, note: 'xích leng keng + tia lửa' }),
    EV(B.s05 - 0.05, 'whoosh', { dur: 0.35, gain: -6, note: 'whip phải S04→S05' }),
    EV(B.stumpfe, 'impact', { material: 'metal', gain: -2, note: 'búa mặt phẳng (vang)' }),
    EV(B.punkt, 'impact', { material: 'metal', gain: -2, note: 'mỏ nhọn (đanh)' }),
    EV(B.punkt + 0.01, 'spark', { dur: 0.35, gain: -7 }),
    EV(B.s07, 'whoosh', { dur: 0.5, gain: -9, note: 'dip đổi bộ giáp' }),
    EV(B.beschuss - 0.35, 'hit', { gain: -6, note: 'phát bắn cổ (không tiếng súng thật)' }),
    EV(B.delle, 'impact', { material: 'soft', gain: -2, note: 'bi chì bẹp (trầm)' }),
    EV(B.keinLoch + 0.5, 'drop', { dur: 0.4, gain: -9, note: 'đĩa chì rơi' }),
    EV(B.bestanden, 'tick', { dur: 0.3, gain: -3, note: 'thẻ dấu bestanden' }),
    EV(B.s09 - 0.05, 'whoosh', { dur: 0.35, gain: -5, note: 'whip phải S08→S09' }),
    EV(19.5, 'whoosh', { dur: 0.8, gain: -4, note: 'đạn rời nòng (gió đạn)' }),
    EV(B.parabellum, 'pop', { gain: -7, note: 'vòng vàng quanh đạn' }),
    EV(B.trifft, 'tick', { dur: B.kmh - B.trifft, gain: -6, note: 'thẻ đếm 0 → 1.400' }),
    EV(B.kmh, 'pop', { gain: -3, note: 'chốt 1.400' }),
    EV(B.fuenfhundert, 'pop', { gain: -5, note: 'thẻ 500 J' }),
    EV(B.vierundsechzig, 'pop', { gain: -5, note: 'thẻ 64 mm²' }),
    EV(B.s11 - 0.05, 'whoosh', { dur: 0.35, gain: -6, note: 'whip phải S10→S11' }),
    EV(B.s11 + 0.1, 'tick', { dur: B.acht - B.s11 - 0.1, gain: -6, note: 'thẻ đếm 7,8' }),
    EV(B.acht, 'pop', { gain: -3, note: 'chốt 7,8' }),
    EV(B.s12 - 0.05, 'whoosh', { dur: 0.35, gain: -5, note: 'whip phải S11→S12' }),
    EV(B.reisst - 0.25, 'impact', { material: 'metal', gain: -3, note: 'đạn chạm thép (slow-motion, trầm)' }),
    EV(B.reisst, 'hit', { gain: -3, note: 'thép xé' }),
    EV(B.splitter - 0.05, 'spark', { dur: 0.6, gain: -6, note: 'mảnh thép (leng keng)' }),
    EV(B.s13 - 0.05, 'whoosh', { dur: 0.35, gain: -5, note: 'whip phải S12→S13' }),
    EV(B.kettenhemd + 0.35, 'impact', { material: 'metal', gain: -4, note: 'đạn xuyên xích' }),
    EV(B.kettenhemd + 0.37, 'spark', { dur: 0.5, gain: -6, note: 'mắt xích bung leng keng' }),
    EV(B.gegen, 'pop', { gain: -8, note: 'vòng nhấn quanh đạn S14' }),
  ].map((e) => { if (e.note === undefined) delete e.note; return e; }).sort((a, b) => a.t - b.t),
};
fs.writeFileSync(P('projects/ancient_armor/project.json'), JSON.stringify(project, null, 1));
fs.writeFileSync(P('projects/ancient_armor/audio.json'), JSON.stringify(audio, null, 1));
if (!fs.existsSync(P('projects/ancient_armor/facts.json'))) fs.copyFileSync(P('videos/04_ancient_armor/01_kich_ban/facts.json'), P('projects/ancient_armor/facts.json'));
console.log(`project.json: ${timeline.length} mục timeline (14 shot, S14 = a + b), ${T.toFixed(2)} s, ${captions.length} phụ đề, ${text.labels.length} nhãn`);
for (const e of timeline) console.log(`  ${e.id.padEnd(16)} ${e.start.toFixed(2).padStart(6)} +${e.dur.toFixed(2)}  ${path.basename(e.scene)}${e.params.tam ? ' (tạm: ' + e.params.tam + ')' : ''}`);
