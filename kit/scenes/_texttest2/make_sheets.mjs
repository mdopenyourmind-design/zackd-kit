#!/usr/bin/env node
// make_sheets.mjs — ảnh kiểm của M4 0.2 (chạy từ ROOT):
//   node kit/scenes/_texttest2/make_sheets.mjs [--port 8901] [--crops thư_mục]
// → kit/scenes/_texttest2/presets_sheet.png : lưới 3 cột (preset) × 3 hàng (hook · giữa câu có từ khóa · thẻ số liệu)
// → kit/scenes/_texttest2/fonts_specimen.png : mỗi font một dòng "Entzündungsreaktion · Blutgefäße · 37,5 °C · ẞ „ “" cỡ 78
// In ra: kết quả đo trục biến thiên (KIT.text.fontCheck), cảnh báo chữ (KIT.textWarnings), thẻ phụ đề (cỡ, wdth).
// --crops <dir>: thêm ảnh cắt vùng phụ đề 1:1 của từng preset ở vài mốc (để soi viền / khối từ khóa).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';
import { encodePNG } from '../../tools/lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { opt } = parseArgs(process.argv.slice(2), { value: ["port", "crops"], tool: "make_sheets" });
const port = portOpt(opt);
const cropDir = opt.crops ? path.resolve(opt.crops) : null;
const project = resolveProject('_texttest2');
const outs = {};
const onPost = async (name, q, buf) => {
  const W = +q.get('w'), H = +q.get('h');
  const file = name.startsWith('crop_') && cropDir ? path.join(cropDir, name) : path.join(HERE, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, await encodePNG(new Uint8Array(buf), W, H));
  outs[name] = file;
};

const PAGE = String.raw`(async (wantCrops) => {
  const E = KIT.engine, W = E.format.W, H = E.format.H, u = E.format.u;
  const post = async (name, cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const r = await fetch('/__m3/' + name + '?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text()); };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // ---- lưới preset ----
  const cols = [['science', 'science_pro_de'], ['pill', 'sliding_pill_clean'], ['kinetic', 'kinetic_impact_de']];
  const rows = [[1.05, 'Hook'], [2.55, 'Từ khóa + 2 nhãn'], [4.15, 'Thẻ số liệu']];
  const cw = 360, ch = 640, head = 64, side = 0, sh = mk(cw * 3, head + ch * 3), g = sh.getContext('2d');
  g.fillStyle = '#0B1220'; g.fillRect(0, 0, sh.width, sh.height);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const starts = Object.fromEntries(E.instances.map((i) => [i.entry.id, i.entry.start]));
  for (let ci = 0; ci < 3; ci++) for (let ri = 0; ri < 3; ri++) {
    const t = starts[cols[ci][0]] + rows[ri][0];
    await KIT.renderAt(t);
    g.drawImage(KIT.captureCanvas, side + ci * cw, head + ri * ch, cw, ch);
    g.font = '600 18px KitSpaceGrotesk'; g.fillStyle = 'rgba(11,18,32,0.75)'; g.fillRect(side + ci * cw + 6, head + ri * ch + 6, 150, 26);
    g.fillStyle = '#9FE6FF'; g.fillText(rows[ri][1] + ' · ' + t.toFixed(2) + ' s', side + ci * cw + 12, head + ri * ch + 25);
  }
  g.font = '700 26px KitSpaceGrotesk'; g.fillStyle = '#FDE047'; g.textAlign = 'center';
  cols.forEach((c, i) => g.fillText(c[1], side + i * cw + cw / 2, 42));
  g.strokeStyle = '#0B1220'; g.lineWidth = 2; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, sh.height); g.stroke(); }
  await post('presets_sheet.png', sh);
  // ---- 3 khung nguyên cỡ 1080×1920 của preset mặc định (science_pro_de) ----
  for (const [tt, nm] of [[1.05, 'full_science_hook.png'], [2.55, 'full_science_keyword.png'], [4.15, 'full_science_counter.png']]) {
    await KIT.renderAt(starts.science + tt);
    const fc = mk(W, H); fc.getContext('2d').drawImage(KIT.captureCanvas, 0, 0, W, H); await post(nm, fc);
  }
  // ---- ảnh cắt 1:1 vùng phụ đề / dải trên ----
  if (wantCrops) {
    const times = [2.30, 2.55, 3.40, 4.30, 5.20];
    const cv = mk(900 * 3, 340 * times.length), cg = cv.getContext('2d');
    const cv2 = mk(1000 * 3, 420 * 3), cg2 = cv2.getContext('2d');
    for (let ci = 0; ci < 3; ci++) {
      for (let k = 0; k < times.length; k++) { await KIT.renderAt(starts[cols[ci][0]] + times[k]); cg.drawImage(KIT.captureCanvas, 60, 1100, 900, 340, ci * 900, k * 340, 900, 340); }
      for (let k = 0; k < 3; k++) { await KIT.renderAt(starts[cols[ci][0]] + [0.9, 2.75, 5.3][k]); cg2.drawImage(KIT.captureCanvas, 40, 290, 1000, 420, ci * 1000, k * 420, 1000, 420); }
    }
    await post('crop_captions.png', cv); await post('crop_band.png', cv2);
  }
  // ---- mẫu chữ ----
  const F = await import(new URL('/kit/text/fonts.js', location.href).href);
  await F.loadFamilies(['archivo', 'robotoflex', 'bricolage', 'rubik', 'spacegrotesk', 'montserrat', 'bigshoulders', 'outfit', 'inter', 'plex']);
  const S = 'Entzündungsreaktion · Blutgefäße · 37,5 °C · ẞ „ “';
  const list = [
    ['Archivo 900 · wdth 92 (phụ đề science_pro_de)', '900 78px KitArchivo_w92'],
    ['Archivo 900 · wdth 75 (co tối đa)', '900 78px KitArchivo_w75'],
    ['Roboto Flex 800 · wdth 95 · GRAD 0 (kinetic_impact_de)', '800 78px KitRobotoFlex_w95_g0'],
    ['Roboto Flex 800 · wdth 95 · GRAD +150 (từ đang đọc)', '800 78px KitRobotoFlex_w95_g150'],
    ['Rubik 850 (sliding_pill_clean)', '850 78px KitRubik'],
    ['Bricolage Grotesque 800 · opsz 96 · wdth 95 (tiêu đề)', '800 78px KitBricolage_w95'],
    ['Space Grotesk 600 (nhãn) / 700 tnum (số)', '600 78px KitSpaceGrotesk'],
    ['Big Shoulders Display 900 (dự phòng tiêu đề)', '900 78px KitBigShoulders'],
    ['Outfit 900 (dự phòng tiêu đề)', '900 78px KitOutfit'],
    ['Inter 800 (dự phòng nhãn)', '800 78px KitInter'],
    ['IBM Plex Sans 700 · wdth 90 (dự phòng nhãn dài)', '700 78px KitPlex_w90'],
    ['Montserrat 900 (preset classic, cũ)', '900 78px KitMontserrat'],
  ];
  const rowH = 150, sp = mk(1900, 40 + rowH * list.length), s = sp.getContext('2d');
  s.fillStyle = '#F4F7FB'; s.fillRect(0, 0, sp.width, sp.height);
  const widths = [];
  list.forEach(([name, font], i) => {
    const y = 40 + i * rowH;
    s.fillStyle = i % 2 ? '#F4F7FB' : '#E7EEF6'; s.fillRect(0, y - 30, sp.width, rowH);
    s.font = font; const w = s.measureText('Entzündungsreaktion').width; widths.push({ name, font, w: Math.round(w * 10) / 10 });
    s.font = '600 26px KitSpaceGrotesk'; s.fillStyle = '#3B4A60'; s.textBaseline = 'alphabetic';
    s.fillText(name + '   — "Entzündungsreaktion" = ' + w.toFixed(1) + ' px', 40, y);
    s.font = font; s.fillStyle = '#0B1220'; s.fillText(S, 40, y + 92);
  });
  await post('fonts_specimen.png', sp);
  return { widths, fontCheck: KIT.text.fontCheck, families: KIT.text.families, warnings: KIT.textWarnings.map((w) => (w.t != null ? w.t.toFixed(2) + ' s · ' : '') + w.msg),
    cards: KIT.text.cards.map((c) => ({ t: +c.t0.toFixed(2), text: c.text, preset: c.P.name, fs: +(c.fs / u).toFixed(1), wdth: c.wd })) };
})`;

const ses = await openKit({ project, port, onPost });
try {
  const r = await ses.ev(`${PAGE}(${cropDir ? 'true' : 'false'})`, { timeout: 600000 });
  console.log(JSON.stringify({ gpu: ses.gpu, ...r }, null, 1));
  console.log('Đã ghi:', Object.values(outs).join('\n  '));
} finally { await ses.close(); }
