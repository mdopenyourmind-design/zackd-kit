#!/usr/bin/env node
// make_spacing.mjs — bằng chứng sửa lỗi khoảng trắng giữa từ (M4, 12/2026). Chạy từ ROOT:
//   node kit/scenes/_texttest3/make_spacing.mjs [--port 8960]
// → kit/scenes/_texttest3/spacing_before_after.png  (cắt dải chữ ở CỠ THẬT 1080 px)
//   Phần 1 — dự án mau: mỗi ca 2 dải: TRƯỚC (khung cùng số trong MP4 cũ, đã lưu ở spacing_before/fNNN.png) | SAU (vẽ lại bằng mã mới).
//   Phần 2 — _texttest2 (3 preset: science_pro_de / sliding_pill_clean / kinetic_impact_de): chỉ SAU, có từ ghép dài,
//            từ khóa (khối / viên / chữ màu), U+202F "37,5 °C".
//   Mỗi dải SAU in số đo: khoảng MỰC giữa các từ (cột trống của lớp chữ 2D, alpha > 24; preset pill đo phần tô trắng vì thanh nền phủ kín).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';
import { encodePNG } from '../../tools/lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { opt } = parseArgs(process.argv.slice(2), { value: ['port'], tool: 'make_spacing' });
const port = portOpt(opt);
const W = 1080, BAND = 190, HEAD = 34;

// mau: [số khung, nhãn]
const MAU = [[30, 'Was passiert,'], [176, 'Nordsee werfen? — "werfen?" đang phóng lò xo'], [312, 'Eine Rieseninsel? — từ dài đang phóng'], [333, 'Eine Rieseninsel?'],
  [393, 'Falsch gedacht.'], [560, 'Und schwimmen?'], [635, 'tiêu đề: Was passiert danach? (khối vàng)']];
// _texttest2: [giây toàn phim, nhãn]
const T2 = [[2.4, 'science · Entzündungsreaktion (từ đơn dài)'], [3.12, 'science · weiten sich Blutgefäße'], [5.45, 'science · 50 % (khối) mehr Blut'], [4.2, 'science · 37,5 °C, 120 µm'],
  [9.12, 'pill · weiten sich Blutgefäße'], [11.45, 'pill · 50 % (viên vàng) mehr Blut'],
  [15.12, 'kinetic · weiten sich Blutgefäße'], [17.45, 'kinetic · 50 % (chữ vàng bật) mehr Blut'], [0.9, 'science · hook 2 tầng']];

const strips = [];
const onPost = async (name, q, buf) => { strips.push({ name, W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }); };

const PAGE = String.raw`(async (cases, tag, W, BAND0, HEAD) => {
  const E = KIT.engine, out = []; let BAND = BAND0;
  const loadImg = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('không nạp được ' + src)); im.src = src; });
  for (let ci = 0; ci < cases.length; ci++) {
    const [t, label, before] = cases[ci];
    await KIT.renderAt(t);
    const boxes = (await KIT.textBoxesAt(t)) || [];
    const b = boxes.find((x) => /^phu_de_|tieu_de_|\/tieu_de_/.test(x.id)) || boxes[0];
    if (!b) throw new Error('không có hộp chữ ở ' + t);
    BAND = Math.max(BAND0, Math.ceil(b.h) + 40);
    const cy = Math.round(b.y + b.h / 2), y0 = Math.max(0, Math.min(E.format.H - BAND, Math.round(cy - BAND / 2)));
    // đo khoảng mực: cột trống trong dải hộp
    const bx = Math.max(0, Math.floor(b.x)), bw = Math.min(W - bx, Math.ceil(b.w)), by = Math.max(0, Math.floor(b.y)), bh = Math.ceil(b.h);
    const a = E.g2d.getImageData(bx, by, bw, bh).data;
    const card = (KIT.text.cards || []).find((c) => c.id === b.id);
    const title = (KIT.text.titles || []).find((x) => x.id === b.id);
    const fs = card ? card.fs : title ? Math.max(...title.rows.map((r) => r.fs)) : 78;
    const pill = !!(card && card.P && card.P.active && card.P.active.type === 'pill');
    const ink = new Uint8Array(bw);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = (y * bw + x) * 4;
      if (pill ? (a[k + 3] > 128 && a[k] > 200 && a[k + 1] > 200 && a[k + 2] > 200) : a[k + 3] > 24) ink[x] = 1;
    }
    let first = ink.indexOf(1), last = ink.lastIndexOf(1); const gaps = [];
    for (let x = first; x <= last; ) { if (ink[x]) { x++; continue; } let e = x; while (e <= last && !ink[e]) e++; if (e - x >= 0.12 * fs) gaps.push(e - x); x = e; }
    const em = gaps.map((g) => (g / fs).toFixed(2));
    const rows = before ? 2 : 1, H = HEAD + rows * BAND + (before ? HEAD : 0);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#0B1220'; g.fillRect(0, 0, W, H);
    const head = (y, txt, col) => { g.fillStyle = col; g.fillRect(0, y + 8, 10, HEAD - 16); g.fillStyle = '#FFFFFF'; g.font = '700 19px KitArchivoL_w88'; g.textBaseline = 'middle'; g.fillText(txt, 20, y + HEAD / 2); };
    let y = 0;
    if (before) {
      const im = await loadImg(before);
      head(y, 'TRƯỚC · ' + tag + ' · ' + label + ' · t = ' + t.toFixed(3) + ' s (MP4 cũ)', '#FF4D4D'); y += HEAD;
      g.drawImage(im, 0, y0, W, BAND, 0, y, W, BAND); y += BAND;
    }
    head(y, 'SAU · ' + tag + ' · ' + label + ' · khoảng mực: ' + (gaps.length ? gaps.join(' / ') + ' px = ' + em.join(' / ') + ' em' : '—') + ' (cỡ ' + fs.toFixed(0) + ' px' + (pill ? ', đo phần tô trắng' : '') + ')', '#4ADE80'); y += HEAD;
    g.drawImage(KIT.captureCanvas, 0, y0, W, BAND, 0, y, W, BAND);
    const d = g.getImageData(0, 0, W, H).data;
    const r = await fetch('/__m3/' + tag + '_' + ci + '?w=' + W + '&h=' + H, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    out.push({ t, label, id: b.id, fs: +fs.toFixed(1), gaps, em: em.map(Number) });
  }
  return out;
})`;

const report = {};
for (const [name, cases] of [['mau', MAU.map(([n, l]) => [n / 60, l, '/kit/scenes/_texttest3/spacing_before/f' + n + '.png'])], ['_texttest2', T2.map(([t, l]) => [t, l, null])]]) {
  // profile Chrome tạm đặt trong thư mục của cảnh thử này (không ghi vào projects/<dự án>/_work của dự án khác)
  const project = { ...resolveProject(name), workDir: path.join(HERE, '_work') };
  const ses = await openKit({ project, port, onPost });
  try { report[name] = await ses.ev(`${PAGE}(${JSON.stringify(cases)}, ${JSON.stringify(name)}, ${W}, ${BAND}, ${HEAD})`, { timeout: 600000 }); }
  finally { await ses.close(); }
}
// ghép dọc theo thứ tự nhận
const H = strips.reduce((s, x) => s + x.H + 6, 0), out = new Uint8Array(W * H * 4).fill(255);
let y = 0;
for (const s of strips) { out.set(s.px, y * W * 4); y += s.H; for (let k = y * W * 4; k < (y + 6) * W * 4; k += 4) { out[k] = 40; out[k + 1] = 48; out[k + 2] = 64; out[k + 3] = 255; } y += 6; }
const file = path.join(HERE, 'spacing_before_after.png'), tmp = file + '.tmp';
fs.writeFileSync(tmp, await encodePNG(out, W, H)); fs.renameSync(tmp, file);
const rj = path.join(HERE, 'spacing_report.json'), rt = rj + '.tmp';
fs.writeFileSync(rt, JSON.stringify(report, null, 1)); fs.renameSync(rt, rj);
for (const [k, v] of Object.entries(report)) for (const c of v) console.log(`${k} t=${c.t.toFixed(3)} ${c.id} cỡ ${c.fs}px khoảng mực: ${c.gaps.join(' / ')} px = ${c.em.join(' / ')} em  — ${c.label}`);
console.log('Đã ghi', file, `(${W}×${H})`);
