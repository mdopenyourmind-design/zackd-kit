#!/usr/bin/env node
// assets.mjs — chụp ẢNH KIỂM TÀI SẢN A01–A15 (KE_HOACH_CHI_TIET mục 2) + tờ lưới 160 px. Chạy từ ROOT:
//   node kit/scenes/splinters/tools/assets.mjs [--only A03,A11] [--port 8940] [--out videos/02_splinters/04_qa/tai_san]
// Dự án tạm: projects/splinters/_assets/project.json (tool tự sinh). Mỗi ảnh = 1 mục timeline dài 1 s, chụp ở giữa (T = giây phim yêu cầu).
import fs from 'fs';
import path from 'path';
import { parseArgs, portOpt, ROOT } from '../../../tools/lib/common.mjs';
import { openKit } from '../../../tools/lib/session.mjs';
import { encodePNG } from '../../../tools/lib/png.mjs';

const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'out'], bool: [], tool: 'assets' });
const port = portOpt(opt);
const out = path.resolve(ROOT, opt.out || 'videos/02_splinters/04_qa/tai_san');
fs.mkdirSync(out, { recursive: true });
// BEATS (đọc trực tiếp common.js để không lệch)
const src = fs.readFileSync(path.join(ROOT, 'kit/scenes/splinters/common.js'), 'utf8');
const B = new Function(src.match(/export const BEATS = (\{[\s\S]*?\n\});/)[1].replace(/^/, 'return '))();

const SEC = '../../../kit/scenes/splinters/assets/section_assets.js', FIN = '../../../kit/scenes/splinters/assets/finger_assets.js';
const Z1 = 0.3, TOP = 2.29;   // = SECTION_TOP
const box = (c, s) => ({ center: c, size: s });
const TOP3 = box([0, TOP - 0.385, Z1], [1.2, 0.77, 0.2]);
const SPL = box([0.037, TOP - 0.335, Z1], [0.42, 0.75, 0.1]);
const SECB = box([0.1, TOP - 0.38, Z1], [1.1, 0.95, 0.3]);
const FINB = { center: [0, 11.6, 0.2], size: [2.0, 3.0, 1.6] };
const cam = (target, subject, from, fStop = 9) => ({ subject, drift: 0, shots: [{ preset: 'custom', target, from, to: from, fStop, focus: 'target' }] });
const VIEWS = [
  { id: 'A01', name: 'khoi_da_chinh_dien', T: 2.6, cam: cam([0, TOP - 0.385, Z1], TOP3, { fill: 0.36, azim: 0, elev: 8 }) },
  { id: 'A02', name: 'khoi_da_elev30', T: 2.6, cam: cam([0, TOP - 0.3, Z1], TOP3, { fill: 0.36, azim: 0, elev: 30 }) },
  { id: 'A03', name: 'dam_go_cat', T: 2.6, cam: cam('splinter_mid', SPL, { fill: 0.6, azim: 0, elev: 8 }) },
  { id: 'A04', name: 'dam_trong_mu', T: B.hydraulik + 2.7, cam: cam('splinter_mid', SPL, { fill: 0.6, azim: 0, elev: 8 }) },
  { id: 'A05', name: 'ngon_khung0', T: 0, finger: true, cam: cam('dam_dau', FINB, { fill: 0.8, azim: 18, elev: 12, frameY: 800 }, 16) },
  { id: 'A06', name: 'ngon_khung_cuoi', T: B.end - 0.02, finger: true, cam: cam('dam_dau', FINB, { fill: 0.8, azim: 18, elev: 12, frameY: 800 }, 16) },
  { id: 'A07', name: 'bach_cau_trong_mach', T: B.rasen + 1.2, cam: cam('lead', SECB, { dist: 1.47, azim: 22, elev: 18 }, 5.6) },
  { id: 'A08', name: 'bach_cau_qua_thanh_mach', T: B.extravasate + 0.2, cam: cam('wall', SECB, { dist: 1.25, azim: 10, elev: 12 }, 5.6) },
  { id: 'A09', name: 'vi_khuan', T: B.kamikaze + 0.3, cam: cam('splinter_tip', box([0.17, TOP - 0.61, Z1], [0.32, 0.32, 0.1]), { fill: 0.72, azim: 14, elev: 11, frameY: 820 }, 11) },
  { id: 'A10', name: 'mu_xin', T: B.eiter + 0.5, cam: cam('abscess', SECB, { fill: 0.5, azim: 0, elev: 8, frameY: 900 }) },
  { id: 'A11', name: 'buong_mu_chu_ky', T: B.hydraulik + 2.7, cam: cam('abscess', SECB, { fill: 0.6, azim: -4, elev: 8, frameY: 900 }), counter: true },
  { id: 'A12', name: 'dau_dam_lo', T: B.durch + 0.3, cam: cam('skin_entry', SECB, { dist: 2.1, azim: 0, elev: 30, frameY: 860 }, 8) },
  { id: 'A13', name: 'bang_chuyen_a', T: B.band + 1.2, cam: cam('splinter_top', box([-0.06, TOP - 0.2, Z1], [0.6, 0.85, 0.1]), { fill: 0.8, azim: 0, elev: 12, frameY: 760 }, 11) },
  { id: 'A13b', name: 'bang_chuyen_b', T: B.band + 1.7, cam: cam('splinter_top', box([-0.06, TOP - 0.2, Z1], [0.6, 0.85, 0.1]), { fill: 0.8, azim: 0, elev: 12, frameY: 760 }, 11) },
  { id: 'A14', name: 'nhip_kep', T: B.snap - 0.1, cam: cam('skin_entry', SECB, { fill: 0.3, azim: -8, elev: 14, frameY: 700 }) },
  { id: 'A15', name: 'manh_go_s13', T: B.touch, finger: true, cam: cam('dam_dau', FINB, { fill: 0.8, azim: 18, elev: 12, frameY: 800 }, 16) },
];
const only = opt.only ? new Set(String(opt.only).split(',')) : null;
const views = VIEWS.filter((v) => !only || only.has(v.id));
const timeline = views.map((v, i) => ({ id: v.id.toLowerCase(), scene: v.finger ? FIN : SEC, start: i, dur: 1, params: { view: v.id.replace('b', ''), t0: +(v.T - 0.5).toFixed(3), camera: v.cam } }));
const counters = views.map((v, i) => v.counter ? { label: 'Abszess, gemessen (Kiefer)', from: 65, to: 65, dec: 0, unit: 'mbar', t0: i + 0.02, t1: i + 0.98, x: 709, y: 430, dur: 0.01, fact: 'F09' } : null).filter(Boolean);
const dir = path.join(ROOT, 'projects/splinters/_assets');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'project.json');
fs.writeFileSync(file, JSON.stringify({ name: 'splinters_assets', note: 'ảnh kiểm tài sản (tools/assets.mjs) — không phải phim', plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'], timeline, text: { preset: 'science_pro_de', counters } }, null, 1));
const project = { name: 'splinters_assets', dir, file, json: null, outDir: path.join(dir, 'out'), workDir: path.join(dir, '_work'), only: null, pageProject: file, tag: 'splinters_assets' };

const got = {};
const onPost = async (name, q, buf) => { got[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };
const TW = 160, TH = 284, LAB = 22, cols = 8, rows = Math.ceil(views.length / cols);
const PAGE = String.raw`(async (times, labels, TW, TH, LAB, cols, rows) => {
  const cv = document.createElement('canvas'); cv.width = TW * cols; cv.height = (TH + LAB) * rows; const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#0B1220'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (let i = 0; i < times.length; i++) {
    await KIT.renderAt(times[i]);
    const d = KIT.readPixels(); const W = KIT.captureCanvas.width, H = KIT.captureCanvas.height;
    let r = await fetch('/__m3/f' + i + '?w=' + W + '&h=' + H, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    const x = (i % cols) * TW, y = Math.floor(i / cols) * (TH + LAB);
    g.drawImage(KIT.captureCanvas, x, y + LAB, TW, TH);
    g.fillStyle = '#FFFFFF'; g.font = '700 15px sans-serif'; g.fillText(labels[i], x + 5, y + 16);
  }
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const r = await fetch('/__m3/sheet?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
  return { warn: (KIT.textWarnings || []).slice(0, 12) };
})`;
const ses = await openKit({ project, port, onPost });
let res;
try { res = await ses.ev(`${PAGE}(${JSON.stringify(views.map((v, i) => i + 0.5))}, ${JSON.stringify(views.map((v) => v.id + ' T' + v.T.toFixed(2)))}, ${TW}, ${TH}, ${LAB}, ${cols}, ${rows})`, { timeout: 1800000 }); }
finally { await ses.close(); }
for (let i = 0; i < views.length; i++) { const f = got['f' + i]; if (f) fs.writeFileSync(path.join(out, `${views[i].id}_${views[i].name}.png`), await encodePNG(f.px, f.W, f.H)); }
const s = got.sheet; fs.writeFileSync(path.join(out, only ? `A00_luoi160_part.png` : 'A00_luoi160.png'), await encodePNG(s.px, s.W, s.H));
console.log('ghi', path.relative(ROOT, out), views.map((v) => v.id).join(' '), '| cảnh báo chữ:', (res?.warn || []).map((w) => w.msg || w.key).join(' | '));
