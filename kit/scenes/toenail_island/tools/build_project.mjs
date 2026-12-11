#!/usr/bin/env node
// build_project.mjs — sinh projects/toenail_island/project.json từ bảng shot + mốc từ (captions.words.json). Chạy từ ROOT:
//   node kit/scenes/toenail_island/tools/build_project.mjs [--upto N]
// Mốc cắt theo câu của giọng (voice/take2 + 2 câu đọc lại ghép vào voice/take2fix, offset 0,1 s). Chữ: preset mặc định science_pro_de.
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const upto = args.includes('--upto') ? +args[args.indexOf('--upto') + 1] : 99;
const W = JSON.parse(fs.readFileSync(path.join(ROOT, 'projects/toenail_island/captions.words.json'), 'utf8'));
const S = (f) => `../../kit/scenes/toenail_island/${f}`;
// giọng đã ghép (voice/fix/manifest.json, splice_voice.mjs): câu 9 và 11 đọc lại → mọi mốc sau chỗ ghép dời theo shifts (giờ phim gốc)
const MAN = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'projects/toenail_island/voice/fix/manifest.json'), 'utf8')); } catch { return null; } })();
const SH = (MAN && MAN.shifts) || [];
const sh = (t) => +(t + SH.filter((x) => t >= x.at).reduce((a, x) => a + x.d, 0)).toFixed(3);
const END = sh(40.25);
// nền biển dùng chung của kit (kit/env): MỘT tông cả phim = sea_midday (HDRI trưa mây rải); shot kết dùng y hệt shot mở để khung cuối nối khung đầu
const SEA = (o) => ({ preset: 'sea_midday', waves: 0.4, sunAz: -6, ...o });
const ENV_KLICK = SEA({ seaY: -150, blur: 0.45, waves: 0.75, exposure: 1.25 });
// --under: thử nền "underwater" của kit cho các shot dưới nước (so ảnh với nền tự dựng trong common.js underwaterEnv)
const UNDER = args.includes('--under') ? { preset: 'underwater', depth: 6, floor: 10, rays: 0.85, particles: 0.5, sunAz: -15 } : undefined;

// ---------- shot (bắt đầu theo giây phim; dur = tới shot sau) ----------
const SHOTS = [
  { id: 's01_klick', scene: S('klick.js'), start: 0, env: ENV_KLICK, params: { mode: 'hook', clickAt: 0.95 } },
  { id: 's02_fall', scene: S('fall.js'), start: 1.55, env: SEA({ seaY: 0, waves: 0.3, blur: 0.2 }) },
  { id: 's03_globus', scene: S('globe.js'), start: 2.95, transition: { type: 'dip', dur: 0.27 } },
  { id: 's04_insel', scene: S('island.js'), start: 7.30, env: SEA({ seaY: 0, waves: 0.45, blur: 0.12 }) },
  { id: 's05_becken', scene: S('pool.js'), start: 9.35, transition: { type: 'dip', dur: 0.27 } },
  { id: 's06_sinken', scene: S('sink.js'), start: 13.95, env: UNDER },
  { id: 's07_sturm', scene: S('storm.js'), start: 17.55, env: UNDER, transition: { type: 'dissolve', dur: 0.35 } },
  { id: 's08_grund', scene: S('seabed.js'), start: 20.40, env: UNDER, transition: { type: 'dissolve', dur: 0.35 } },
  { id: 's09_riff', scene: S('reef.js'), start: 24.10, env: UNDER },
  { id: 's10_berg', scene: S('breach.js'), start: 26.75, env: SEA({ seaY: 0, waves: 0.5, sunAz: -8, blur: 0.12 }), transition: { type: 'dip', dur: 0.27 } },
  { id: 's11_oben', scene: S('topdown.js'), start: 29.95, env: SEA({ seaY: 0, metersPerUnit: 10, sunAz: 160, blur: 0.7, haze: 0.04, waves: 0.25 }) },
  { id: 's12_schritt', scene: S('step.js'), start: 34.50, env: SEA({ seaY: -15, waves: 0.35, blur: 0.35, sunAz: 140 }), transition: { type: 'dip', dur: 0.27 } },
  // kết quay vòng: máy bắt đầu ở tư thế cuối của hook_snap (dist 29/1,18, azim +3, elev −1) và lùi về ĐÚNG tư thế khung 0 của s01
  { id: 's13_loop', scene: S('klick.js'), start: 37.15, env: ENV_KLICK, params: { mode: 'loop', clickAt: 1.18,
    camera: { shots: [{ preset: 'custom', from: { dist: 24.6, azim: 3, elev: 65, fov: 42, frameY: 960 }, to: { dist: 29, azim: 0, elev: 66, fov: 42, frameY: 960 } }], drift: 0 } } },
];
const shots = SHOTS.slice(0, upto);
for (const s of SHOTS) s.start = sh(s.start);
const timeline = shots.map((s, i) => {
  const next = i + 1 < shots.length ? shots[i + 1].start : (shots.length === SHOTS.length ? END : s.start + 3);
  const e = { id: s.id, scene: s.scene, start: s.start, dur: +(next - s.start).toFixed(3) };
  if (s.transition && i > 0) e.transition = s.transition;
  if (s.env) e.env = s.env;
  if (s.params) e.params = s.params;
  return e;
});
const tEnd = timeline[timeline.length - 1].start + timeline[timeline.length - 1].dur;

// mốc từ (giờ phim) của câu i trong captions.words.json
const wordT = (i, w) => { const s = W.sentences.find((x) => x.i === i); const x = s && s.words.find((y) => y.w.replace(/[.,:;?!]+$/, '') === w); if (!x) throw new Error(`không thấy từ ${w} trong câu ${i}`); return x.t0; };
// ---------- phụ đề ----------
const NN = ' ';
const KEY = { // từ (sau khi ghép) → khóa màu
  'Fußnägel': 'accentKey', [`8,2${NN}Milliarden`]: 'accentKey', [`82${NN}Milliarden`]: 'accentKey', 'Rieseninsel?': 'accentKey',
  'Falsch': 'accentKey2', [`1.640${NN}Tonnen`]: 'accentKey', 'Fehlanzeige.': 'accentKey2', 'dichter': 'accentKey',
  'Keratin-Schneesturm': 'accentKey', 'erstickt': 'accentKey2', [`80${NN}Jahre`]: 'accentKey', [`eine${NN}Million${NN}Tonnen`]: 'accentKey',
  'Berg': 'accentKey', [`40${NN}Bundesliga-Felder`]: 'accentKey', 'Drittel': 'accentKey', 'Düne.': 'accentKey', 'knirscht.': 'accentKey', 'Klick': 'accentKey',
};
const JOIN = { '8,2': 1, '82': 1, '1.640': 1, '80': 1, 'eine': 2, '40': 1 };   // Zahl + folgende Wörter mit U+202F
const FACT_OF = { '8,2': 'F01', '82': 'F02', '1.640': 'F03', '80': 'F05', 'eine': 'F06', '40': 'F07', 'Drittel': 'F08' };   // số trong phụ đề → mã fact
const captions = [];
for (const sen of W.sentences) {
  if (sen.t0 >= tEnd) continue;
  const ws = [];
  for (let k = 0; k < sen.words.length; k++) {
    const w = sen.words[k], j = JOIN[w.w];
    if (j) { const grp = sen.words.slice(k, k + 1 + j); ws.push({ w: grp.map((x) => x.w).join(NN), t0: w.t0, t1: grp[grp.length - 1].t1 }); k += j; }
    else ws.push({ ...w });
  }
  for (const w of ws) if (KEY[w.w]) w.key = KEY[w.w];
  // chia câu thành cụm tại dấu câu (, : ? . !) hoặc khi cụm đã ≥ 5 từ — thẻ ngắn, đọc kịp
  const chunks = [[]];
  for (let k = 0; k < ws.length; k++) {
    const cur = chunks[chunks.length - 1]; cur.push(ws[k]);
    const rest = ws.length - k - 1;
    if (rest > 0 && (/[,:?.!]$/.test(ws[k].w) && cur.length >= 2 && rest >= 2 || cur.length >= 5 && rest >= 2)) chunks.push([]);
  }
  chunks.forEach((c, ci) => {
    const nextT0 = ci + 1 < chunks.length ? chunks[ci + 1][0].t0 : Infinity;
    const cap = { t0: c[0].t0, t1: Math.min(tEnd - 0.05, nextT0 - 0.02, c[c.length - 1].t1 + 0.3), words: c };
    const fx = [...new Set(c.map((w) => FACT_OF[w.w.split(NN)[0]]).filter(Boolean))];
    if (fx.length) cap.fact = fx.length === 1 ? fx[0] : fx;
    captions.push(cap);
  });
}
// cụm cuối của câu: kéo tới gần câu sau (tối đa +0,3 s) — đã gồm ở trên; chống chồng giữa hai câu
for (let i = 0; i + 1 < captions.length; i++) captions[i].t1 = Math.min(captions[i].t1, captions[i + 1].t0 - 0.02);

const text = {
  preset: 'science_pro_de',
  captions,
  titles: [
    { kicker: 'Was passiert, wenn alle ihre', text: '*Fußnägel* in die Nordsee werfen?', t0: 0.12, t1: 2.9 },
    { text: 'Was passiert, *wenn* …?', t0: sh(39.62), t1: sh(40.2) },
  ],
  counters: [
    { label: 'Menschen', from: 0, to: 8.2, dec: 1, unit: 'Mrd.', t0: 3.0, t1: 4.75, dur: 1.0, y: 390, fact: 'F01' },
    { label: 'Nagelschnipsel', from: 8.2, to: 82, dec: 0, unit: 'Mrd.', t0: 5.05, t1: 7.2, dur: 1.0, y: 390, key: 'accentKey', fact: 'F02' },
    { label: 'Jahre', from: 0, to: 80, dec: 0, t0: 24.15, t1: wordT(9, 'eine') - 0.05, dur: 1.1, y: 385, fact: 'F05' },
    // số có giả định (F06, F07: Annahme) → nhãn thẻ ghi rõ
    { label: 'Riff (Annahme)', from: 0, to: 1.1, dec: 1, unit: 'Mio. t', t0: wordT(9, 'eine'), t1: sh(26.7), dur: 1.0, y: 385, fact: 'F06' },
    { label: 'Felder (Annahme)', from: 0, to: 40, dec: 0, t0: wordT(11, '40'), t1: wordT(11, 'gut') - 0.05, dur: 1.2, fact: 'F07' },
  ],
  compare: [
    { t0: 10.7, t1: 13.85, // Tausenderpunkt wie im Untertitel (1.640): Kit gruppiert erst ab 10 000 → Wert in Tausend mit decSep '.' und 3 Stellen, ohne Hochzählen
      decSep: '.', count: false, left: { label: 'Ein Schnitt', value: 1.64, dec: 3, unit: 't', note: 'Annahme: 20 mg/Nagel', fact: 'F03' }, right: { label: 'Olympiabecken', value: 2.5, dec: 3, unit: 't', note: 'Wasser', fact: 'F04' }, fact: ['F03', 'F04'] },
  ],
  labels: [
    { text: 'Keratin', anchor: 'keratin', scene: 's06_sinken', t0: 15.8, t1: 17.45, key: 'accentKey' },
    { text: 'Salzwasser', anchor: 'wasser', scene: 's06_sinken', t0: 16.9, t1: 17.45, key: 'accentInfo' },
    { text: 'Düne: 0,7 km²', anchor: 'insel', scene: 's11_oben', t0: wordT(11, 'gut'), t1: sh(34.4), key: 'accentInfo', fact: 'F08' },
  ],
  options: { lead: 0.0167, hideCaptionsDuringTitle: true, maxCPS: 17, srt: 'phrases' },
};
const keep = (a) => a.filter((x) => x.t0 < tEnd);
for (const k of ['titles', 'counters', 'compare', 'labels']) text[k] = keep(text[k]).filter((x) => !x.scene || timeline.some((e) => e.id === x.scene));

const project = {
  name: 'toenail_island',
  note: 'Shorts dọc 40 s: "Was passiert, wenn alle ihre Fußnägel in die Nordsee werfen?" Giọng Lars (voice/take2fix = take2 + câu 9, 11 đọc lại), cắt theo câu. Sinh bởi kit/scenes/toenail_island/tools/build_project.mjs — sửa ở đó, không sửa tay file này.',
  plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'],
  timeline,
  text,
};
fs.writeFileSync(path.join(ROOT, 'projects/toenail_island/project.json'), JSON.stringify(project, null, 1));
console.log('project.json:', timeline.length, 'shot, độ dài', tEnd.toFixed(2), 's,', captions.length, 'câu phụ đề');
