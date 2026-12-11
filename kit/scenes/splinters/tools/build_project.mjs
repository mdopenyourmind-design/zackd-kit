#!/usr/bin/env node
// build_project.mjs — sinh projects/splinters/project.json (+ facts.json nếu chưa có) từ bảng shot + mốc từ của giọng. Chạy từ ROOT:
//   node kit/scenes/splinters/tools/build_project.mjs [--sample] [--beats]
// Giọng: projects/splinters/voice/voice.json (giọng thật) nếu có, không thì giọng MẪU kit/voice/samples/splinters/voice.json (--sample: ép mẫu).
// Mốc của phân cảnh (DAO_DIEN_HINH, theo giọng mẫu) được dời sang giọng thật bằng ánh xạ tuyến tính TỪNG ĐOẠN theo mốc đầu/cuối câu.
// --beats: in bảng BEATS đã ánh xạ để dán vào common.js.
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const P = (...a) => path.join(ROOT, ...a);
const SAMPLE = 'kit/voice/samples/splinters/voice.json';
const REAL = 'projects/splinters/voice/voice.json';
const sample = JSON.parse(fs.readFileSync(P(SAMPLE), 'utf8'));
const useReal = !args.includes('--sample') && fs.existsSync(P(REAL));
const V = useReal ? JSON.parse(fs.readFileSync(P(REAL), 'utf8')) : sample;
const voiceTag = useReal ? 'giọng thật projects/splinters/voice' : 'giọng MẪU kit/voice/samples/splinters (tạm)';

// ---------- ánh xạ giờ giọng mẫu → giờ giọng đang dùng ----------
const knots = [[0, 0]];
sample.sentences.forEach((s, i) => { const r = V.sentences[i]; if (r) { knots.push([s.start, r.start]); knots.push([s.end, r.end]); } });
knots.push([sample.duration_s, V.duration_s ?? V.sentences[V.sentences.length - 1].end + 0.35]);
const M = (t) => {
  for (let i = 1; i < knots.length; i++) if (t <= knots[i][0]) { const [a0, b0] = knots[i - 1], [a1, b1] = knots[i]; return +(b0 + (b1 - b0) * (t - a0) / Math.max(1e-6, a1 - a0)).toFixed(3); }
  return +(knots[knots.length - 1][1] + t - knots[knots.length - 1][0]).toFixed(3);
};
// độ dài phim: ≥ file giọng (wav dài hơn duration_s vài ms) — làm tròn lên số khung 60 fps
const END = +(Math.ceil(Math.max(M(35.2), V.sentences[V.sentences.length - 1].end + 0.5, (V.duration_s ?? 0) + 0.05) * 60) / 60).toFixed(4);

// ---------- mốc từ ----------
const norm = (w) => w.toLowerCase().replace(/[.,:;?!–„“"]+/g, '');
function word(i, w, k = 0) {   // từ thứ k khớp tiền tố w trong câu i (giờ phim); không thấy → ước theo vị trí ký tự
  const s = V.sentences[i]; const ws = s.words || [];
  const hits = ws.filter((x) => norm(x.word).startsWith(norm(w)));
  if (hits[k]) return { t0: hits[k].start, t1: hits[k].end };
  const pos = s.text.toLowerCase().indexOf(w.toLowerCase());
  const f = pos < 0 ? 0 : pos / s.text.length;
  console.warn(`! không thấy từ "${w}" trong câu ${i} → ước`);
  return { t0: s.start + f * (s.end - s.start), t1: s.start + Math.min(1, f + w.length / s.text.length) * (s.end - s.start) };
}
const S = (i) => V.sentences[i];

// ---------- bảng shot (mốc theo giọng mẫu → M()) ----------
const SC = (f) => `../../kit/scenes/splinters/${f}`;
const has = (f) => fs.existsSync(P('kit/scenes/splinters', f));
const pick = (...fs_) => SC(fs_.find(has) || 'section.js');
const CAM_SUB = { center: [0.1, 2.29 - 0.38, 0.3], size: [1.1, 0.95, 0.3] };   // y mặt da = SECTION_TOP 2,29
const SHOTS = [
  { id: 's01_hook', scene: pick('s01_hook.js', 'finger.js'), t: 0 },
  { id: 's02_tief', scene: pick('s02_tief.js'), t: 1.40 },
  { id: 's03_pinzette', scene: pick('light_pinzette.js'), t: 3.08, sent: 1 },
  { id: 's04_notfall', scene: pick('light_notfall.js'), t: 4.79, sent: 2 },
  { id: 's05_alarm', scene: pick('light_alarm.js'), t: 6.94, sent: 3 },
  { id: 's06_rasen', scene: pick('s06_rasen.js'), t: 9.35, sent: 4 },
  { id: 's07_kamikaze', scene: pick('s07_kamikaze.js'), t: 12.20 },
  { id: 's08_falsch', scene: pick('light_falsch.js'), t: 15.39, sent: 5 },
  { id: 's09_hydraulik', scene: pick('s09_hydraulik.js'), t: 18.30, sent: 7 },
  { id: 's10_kolben', scene: pick('s10_kolben.js'), t: 22.09, sent: 8 },
  { id: 's11_durch', scene: pick('s11_durch.js'), t: 27.26, sent: 10 },
  { id: 's12_ziehen', scene: pick('light_ziehen.js'), t: 30.08, sent: 11 },
  { id: 's13_loop', scene: pick('light_loop.js', 'finger.js'), t: 32.40, sent: 13 },
];
// cú máy: mỗi cảnh tự khai config.camera (cảnh nhẹ: LIGHT_SHOTS.md; cảnh nặng: đầu file s0x_*.js). Không ghi đè ở đây.
const CAMS = {};
for (const s of SHOTS) s.start = s.t === 0 ? 0 : s.sent != null ? +(Math.max(0, V.sentences[s.sent].start - (sample.sentences[s.sent].start - s.t))).toFixed(3) : M(s.t);
const timeline = SHOTS.map((s, i) => {
  const next = i + 1 < SHOTS.length ? SHOTS[i + 1].start : END;
  const e = { id: s.id, scene: s.scene, start: s.start, dur: +(next - s.start).toFixed(3), params: { t0: s.start } };
  if (s.id === 's03_pinzette') e.transition = undefined;
  if (s.id === 's04_notfall') e.transition = { type: 'dip', dur: 0.27, color: '#1F7FCC' };
  return e;
});

// ---------- phụ đề từ khoá (DAO_DIEN_HINH: tâm y ≈ 1267; *vàng* ~hồng~) ----------
const NN = ' ';
const cap = (t0, t1, words, extra = {}) => ({ t0: +t0.toFixed(3), t1: +t1.toFixed(3), words, ...extra });
const w = (txt, r, key) => ({ w: txt, t0: +r.t0.toFixed(3), t1: +r.t1.toFixed(3), ...(key ? { key } : {}) });
const captions = [];
{ const a = word(0, 'Ein'), b = word(0, 'Holzsplitter'); captions.push(cap(a.t0, b.t1 + 0.12, [w('Ein', a), w('Holzsplitter', b, 'accentKey')])); }
{ const a = word(0, '2,4'), b = word(0, 'Millimeter'), c = word(0, 'tief'), e = S(0).end, t0 = Math.max(a.t0, SHOTS[1].start); captions.push(cap(t0, e + 0.15, [w(`2,4${NN}mm`, { t0, t1: Math.max(b.t1, t0 + 0.2) }, 'accentKey'), w('tief', { t0: Math.max(c.t0, t0 + 0.2), t1: Math.max(c.t1, t0 + 0.4) })], { fact: 'F01' })); }   // DUYET_NHAP 6: không sớm hơn S02
{ const a = word(1, 'Keine'), b = word(1, 'Pinzette'); captions.push(cap(a.t0, S(1).end + 0.15, [w('Keine', a), w('Pinzette?', b, 'accentKey')])); }
{ const a = word(2, 'Notfall'); captions.push(cap(a.t0, S(2).end, [w('Notfallprogramm', a, 'accentKey2')])); }
{ const i0 = word(3, 'In'), d = word(3, 'der'), a = word(3, 'Lederhaut'); captions.push(cap(i0.t0, S(3).end + 0.15, [w('in', i0), w('der', d), w('Lederhaut', a, 'accentKey')])); }
{ const a = word(4, 'Millionen'), b = word(4, 'Abwehr'), e = word(4, 'Wunde'); captions.push(cap(a.t0, e.t1 + 0.1, [w('Millionen', a, 'accentKey'), w('Abwehrzellen', b)], { fact: 'F05' })); }
{ const a = word(4, 'Kamika'), e = word(4, 'Bakterien'); captions.push(cap(a.t0, e.t0 - 0.02, [w('Kamikazezellen', a, 'accentKey2')])); }
{ const bk = word(4, 'Bakterien'), be = word(4, 'bekämpfen'), o = word(4, 'opfern'), sb = word(4, 'selbst'); captions.push(cap(bk.t0, o.t0 - 0.02, [w('bekämpfen', { t0: bk.t0, t1: be.t1 }), w('Bakterien', { t0: bk.t0 + 0.05, t1: be.t1 }, 'accentKey')]));
  captions.push(cap(o.t0, S(4).end + 0.2, [w('opfern', o), w('sich', sb)])); }
{ const a = word(5, 'Eiter'), b = word(5, 'Abfall'); captions.push(cap(a.t0, S(5).end + 0.05, [w('Eiter', a, 'accentKey'), w('=', { t0: a.t1, t1: b.t0 }), w('Abfall?', b)])); }
{ const a = word(7, 'Hydraulik'), r = word(7, 'rund'), z = word(7, '65'), m = word(7, 'Millibar'); captions.push(cap(a.t0, r.t0 - 0.02, [w('Hydraulikkammer', a, 'accentKey')]));
  captions.push(cap(r.t0, S(7).end + 0.15, [w('rund', r), w(`65${NN}mbar`, { t0: z.t0, t1: m.t1 }, 'accentKey')], { fact: 'F09' })); }
{ const a = word(8, 'wie'), b = word(8, 'Kolben'); captions.push(cap(a.t0, S(8).end + 0.1, [w('wie', a), w('ein', { t0: a.t1, t1: b.t0 }), w('Kolben', b, 'accentKey')])); }
{ const h = word(9, 'hilft'), m = word(9, 'manchmal'), e = word(9, 'mit'); captions.push(cap(h.t0, S(9).end + 0.1, [w('hilft', h), w('manchmal', m, 'accentKey'), w('mit', { t0: e.t0, t1: e.t1 })], { fact: 'F12' })); }
{ const a = word(10, 'Spitze'), b = word(10, 'bricht'), c = word(10, 'durch'); captions.push(cap(a.t0, S(10).end + 0.2, [w('Spitze', a), w('bricht', b, 'accentKey'), w('durch', c, 'accentKey')])); }
{ const a = word(11, 'Einmal'), b = word(11, 'ziehen'); captions.push(cap(a.t0, S(11).end - 0.02, [w('Einmal', a, 'accentKey'), w('ziehen.', b)])); }
{ const a = word(12, 'alles'), b = word(12, 'raus'); captions.push(cap(S(12).start, S(12).end + 0.25, [w('Alles', a), w('raus.', b, 'accentKey')])); }
{ const a = word(13, 'beim'), b = word(13, 'nächsten'), c = word(13, 'Splitter'), g = word(13, 'geht'), v = word(13, 'von'), vo = word(13, 'vorne'), lo = word(13, 'los'); captions.push(cap(a.t0, g.t0 - 0.02, [w('beim', a), w('nächsten', b, 'accentKey'), w('Splitter', c)]));
  captions.push(cap(g.t0, Math.min(END - 0.05, S(13).end + 0.3), [w('von', { t0: g.t0, t1: v.t1 }), w('vorne', vo, 'accentKey'), w('los', lo)])); }
for (let i = 0; i + 1 < captions.length; i++) captions[i].t1 = Math.min(captions[i].t1, captions[i + 1].t0 - 0.02);

const sh = (id) => timeline.find((e) => e.id === id);
const B = { druck0: M(19.6), druck1: M(21.6), band: M(24.98) };
const text = {
  preset: 'science_pro_de',
  captions,
  titles: [
    // S08 „Nicht nur!" (F07/F08, thay „Falsch gedacht!") — phụ đề ẩn khi tiêu đề hiện
    { text: 'Nicht *nur!*', t0: S(6).start, t1: Math.min(S(6).start + 0.9, sh('s09_hydraulik').start - 0.05), y: 520, hideCaptions: true, fact: ['F07', 'F08'] },
  ],
  counters: [
    // S09: 65 mbar = trung bình đo ở áp xe hàm mặt (F09); không đổi đỏ; hộp x 500–918 (DUYET mục 4)
    { label: 'Abszess, gemessen (Kiefer)', from: 0, to: 65, dec: 0, unit: 'mbar', t0: B.druck0, t1: sh('s10_kolben').start - 0.05, x: 709, y: 430, dur: B.druck1 - B.druck0, fact: 'F09' },
  ],
  labels: [
    { text: `z.${NN}B. 2,4${NN}mm`, anchor: 'splinter_tip', scene: 's02_tief', t0: M(2.25), t1: sh('s03_pinzette').start - 0.05, key: 'accentKey', fact: 'F01', at: [800, 760] },
    { text: 'Lederhaut', anchor: 'dermis_label', scene: 's05_alarm', t0: M(7.1), t1: sh('s06_rasen').start - 0.1, key: 'accentInfo', side: 'left', fact: 'F03' },
    { text: 'Abwehrzellen', anchor: 'lead', scene: 's06_rasen', t0: M(9.7), t1: M(11.2), key: 'accentInfo', at: [300, 430], fact: 'F04' },
    { text: 'Bakterien', anchor: 'bacteria', scene: 's07_kamikaze', t0: M(12.5), t1: M(13.9), fact: 'F06' },
    { text: 'Eiter', anchor: 'abscess', scene: 's09_hydraulik', t0: sh('s09_hydraulik').start + 0.2, t1: B.druck0 - 0.45, key: 'accentKey', side: 'left' },
    { text: 'Oberhaut', anchor: 'epidermis_label', scene: 's10_kolben', t0: B.band + 0.12, t1: sh('s11_durch').start - 0.1, key: 'accentInfo', fact: 'F12' },
    { text: 'über Wochen', anchor: 'splinter_mid', scene: 's10_kolben', t0: B.band + 0.42, t1: sh('s11_durch').start - 0.1, at: [300, 430], fact: 'F13' },   // DUYET_NHAP 4: rời mép trái
  ],
  alerts: [ { text: 'Notfall', t0: M(5.6), t1: M(6.9), y: 390 } ],
  options: { lead: 0.0167, hideCaptionsDuringTitle: true, maxCPS: 17, srt: 'phrases' },
};
// bỏ nhãn trỏ vào shot đang dùng cảnh tạm (anchor chưa có)
text.labels = text.labels.filter((l) => sh(l.scene));

const project = {
  name: 'splinters',
  note: `Shorts dọc ${END.toFixed(1)} s "Der Splitter" (video 02). ${voiceTag}. Sinh bởi kit/scenes/splinters/tools/build_project.mjs — sửa ở đó, không sửa tay.`,
  plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'],
  timeline,
  text,
  qa: { rhythm: { events: [0.4, M(4.05), M(5.6), M(7.3), M(7.8), M(8.3), M(13.4), M(16.95), M(22.9), M(23.6), M(24.3), M(28.9), M(30.5), M(34.2)] } },
};
// ---------- audio.json: giọng + nhạc + SFX khớp hình (mốc = BEATS ánh xạ theo giọng) ----------
const E = (t, type, o = {}) => ({ t: +Math.max(0.01, t).toFixed(3), type, ...o });
const BT = { dive: M(1.40), snap: M(4.05), notfall: M(5.60), alarm: [M(7.30), M(7.80), M(8.30)], rasen: M(9.35), ext: M(11.30), burst0: M(13.40), nicht: M(16.95),
  hyd: M(18.30), druck: [M(19.6), M(21.6)], kolben: [M(22.9), M(23.6), M(24.3)], band: M(24.98), durch0: M(27.26), durch: M(28.90), grip: M(30.30), pull: [M(30.5), M(31.0)], loop: M(32.40), touch: M(34.20) };
const audio = {
  $schema: '../../kit/audio/audio.schema.json',
  note: `splinters: ${voiceTag}; nhạc mood curious; SFX theo BEATS (build_project.mjs). Kit không có "tick gỗ" → impact wood nhỏ; "pop ướt" → squish.`,
  seed: 'splinters-02',
  duration: END,
  music: { mood: 'curious', gainDb: -1 },
  voice: { file: useReal ? 'voice/voice.wav' : '../../kit/voice/samples/splinters/voice.wav', offset: 0 },
  quiet: [[+(BT.nicht - 0.25).toFixed(3), +BT.nicht.toFixed(3)]],
  events: [
    E(0.05, 'impact', { material: 'wood', gain: -10, note: 'S01 tick gỗ khô' }),
    E(BT.dive - 0.12, 'whoosh', { dur: 0.6, gain: -4, note: 'S01→S02 lặn vào da' }),
    E(M(2.30), 'pop', { gain: -2, note: 'thước chốt 2,4 mm' }),
    E(BT.snap - 0.15, 'impact', { material: 'metal', gain: -9, note: 'nhíp khép' }),
    E(BT.snap, 'impact', { material: 'wood', gain: -6, note: 'đầu dằm gãy' }),
    E(BT.snap + 0.05, 'pop', { gain: -4, note: 'da nảy' }),
    E(BT.notfall, 'hit', { gain: -2, note: 'Notfall — đổi màu' }),
    E(M(6.10), 'heartbeat', { count: 2, bpm: 96, note: 'mạch đập nhanh' }),
    ...BT.alarm.map((t, i) => E(t, 'pop', { gain: 2 - i, note: `vòng báo động ${i + 1}` })),
    E(BT.rasen + 0.1, 'whoosh', { dur: 1.0, gain: -3, note: 'dòng bạch cầu' }),
    E(BT.rasen + 0.6, 'drop', { gain: -6 }), E(BT.rasen + 1.25, 'drop', { gain: -5 }),
    E(BT.ext, 'squish', { gain: -4, note: 'ép qua thành mạch' }),
    ...[0, 0.35, 0.7, 1.05, 1.45].map((d, i) => E(BT.burst0 + d, 'squish', { gain: -3 - i, note: 'bạch cầu vỡ' })),
    E(BT.nicht, 'impact', { material: 'soft', gain: -2, note: 'Nicht nur! — mủ bừng sáng' }),
    E(BT.nicht + 0.02, 'pop', { gain: 0 }),
    E(BT.druck[1] - 0.1, 'riser', { dur: 3.0, gain: -6, note: 'áp suất dâng' }),
    E(BT.druck[0], 'tick', { dur: BT.druck[1] - BT.druck[0], gain: -2, note: 'bộ đếm mbar' }),
    E(BT.druck[1], 'pop', { gain: -1, note: 'chốt 65 mbar' }),
    ...BT.kolben.map((t, i) => E(t, 'impact', { material: 'soft', gain: -5, note: `pít-tông nấc ${i + 1}` })),
    E(BT.band + 0.1, 'tick', { dur: 2.0, gain: -6, note: 'băng chuyền (chậm)' }),
    E(BT.durch0 + 0.05, 'whoosh', { dur: 0.6, gain: -5, note: 'trồi lên mặt da' }),
    E(BT.durch, 'squish', { gain: -2, note: 'đầu dằm chọc thủng' }),
    E(BT.grip, 'impact', { material: 'metal', gain: -8, note: 'nhíp kẹp' }),
    E(BT.pull[0] + 0.1, 'squish', { gain: -3, note: 'rút ướt' }),
    E(BT.pull[1], 'pop', { gain: -3, note: 'ra hẳn' }),
    E(BT.loop, 'whoosh', { dur: 0.6, gain: -6, note: 'S12→S13' }),
    E(BT.touch, 'impact', { material: 'wood', gain: -10, note: 'tick gỗ (cùng mẫu S01)' }),
  ].sort((a, b) => a.t - b.t),
};
fs.mkdirSync(P('projects/splinters'), { recursive: true });
fs.writeFileSync(P('projects/splinters/audio.json'), JSON.stringify(audio, null, 1));
fs.writeFileSync(P('projects/splinters/project.json'), JSON.stringify(project, null, 1));
if (!fs.existsSync(P('projects/splinters/facts.json'))) fs.copyFileSync(P('videos/02_splinters/01_kich_ban/facts.json'), P('projects/splinters/facts.json'));
console.log(`project.json: ${timeline.length} shot, ${END.toFixed(2)} s, ${captions.length} phụ đề — ${voiceTag}`);
for (const e of timeline) console.log(`  ${e.id.padEnd(15)} ${e.start.toFixed(2).padStart(6)} +${e.dur.toFixed(2)}  ${path.basename(e.scene)}`);
if (args.includes('--beats')) {
  const b = { dive: 1.40, snap: 4.05, notfall: 5.60, alarm: [7.30, 7.80, 8.30], rasen: 9.35, extravasate: 11.30, kamikaze: 12.20, burst0: 13.40, abscess0: 13.60,
    eiter: 15.39, nichtNur: 16.95, hydraulik: 18.30, druck: [19.6, 21.6], arrows: 20.0, kolben: [22.9, 23.6, 24.3], band: 24.98, durch0: 27.26, durch: 28.90,
    grip: 30.30, pull: [30.5, 31.0], loop: 32.40, touch: 34.20 };
  const out = { end: END }; for (const [k, v] of Object.entries(b)) out[k] = Array.isArray(v) ? v.map(M) : M(v);
  console.log('BEATS =', JSON.stringify(out));
}
