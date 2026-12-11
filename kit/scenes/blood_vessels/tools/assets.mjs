#!/usr/bin/env node
// assets.mjs — chụp ẢNH DUYỆT TÀI SẢN video 03 (KE_HOACH_CHI_TIET mục 6.2) qua kit (1080×1920). Chạy từ ROOT:
//   node kit/scenes/blood_vessels/tools/assets.mjs [--only A01,A05] [--port 8951] [--out videos/03_blood_vessels/04_qa/tai_san]
// Dự án tạm: projects/blood_vessels/_assets/project.json (tool tự sinh). Mỗi ảnh = 1 mục timeline 1 s, chụp ở giữa.
// In kèm: số liệu tài sản (ctx.state.stats), toạ độ khung của các neo, số điểm ảnh đen tuyệt đối (NaN → đen) trong vùng y 288–1440.
import fs from 'fs';
import path from 'path';
import { parseArgs, portOpt, ROOT } from '../../../tools/lib/common.mjs';
import { openKit } from '../../../tools/lib/session.mjs';
import { encodePNG } from '../../../tools/lib/png.mjs';

const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'out'], bool: [], tool: 'assets' });
const port = portOpt(opt);
const out = path.resolve(ROOT, opt.out || 'videos/03_blood_vessels/04_qa/tai_san');
fs.mkdirSync(out, { recursive: true });
const src = fs.readFileSync(path.join(ROOT, 'kit/scenes/blood_vessels/common.js'), 'utf8');
const B = new Function('return ' + src.match(/export const BEATS = Object\.freeze\((\{[\s\S]*?\n\})\);/)[1])();

const S = (k) => `../../../kit/scenes/blood_vessels/tools/av_${k}.js`;
const cam = (target, subject, pose, fStop = 11, extra = {}) => ({ subject, drift: 0, shots: [{ preset: 'custom', target, from: pose, to: pose, fStop, focus: 'target', ...extra }] });
const HAND = { center: [0, 9.5, 0], size: [10, 19, 3] };
const VIEWS = [
  { id: 'A01', name: 'tay_mach_HAND_CAM', kind: 'hand', T: 0, cam: { subject: HAND, drift: 0, shots: [{ preset: 'custom', target: [0, 9.5, 0], from: { fill: 0.47, azim: 12, elev: 6, frameY: 830 }, to: { fill: 0.47, azim: 12, elev: 6, frameY: 830 }, fStop: 5.6, focus: 'surface' }] } },
  { id: 'A02', name: 'o_1mm2_350_cham', kind: 'muscle', T: B.hunderte + 0.9, cam: cam([0, 0, 0], { center: [0, 0, 0], size: [10, 10, 0.2] }, { fillW: 0.704, azim: 2, elev: 1, frameY: 800 }, 9) },
  { id: 'A03', name: 'toc_mao_mach_10_1', kind: 'muscle', T: 13.4, cam: cam([2.2, -1.5, 0.35], { center: [0, 0, 0], size: [10, 10, 0.2] }, { fillW: 1.55, azim: 10, elev: 6, frameY: 800 }, 9) },
  { id: 'A04', name: 'ban_do_duc_autobahn_xam_thap', kind: 'map', T: 16.6, cam: cam([0.035, 0, 0.045], { center: [0.035, 0.05, 0.045], size: [6.4, 0.1, 8.7] }, { fillW: 0.66, azim: 6, elev: 64, frameY: 910 }, 11) },
  { id: 'A04b', name: 'thap_cuon_chi_dau_S05', kind: 'map', T: 14.0, cam: cam('tower_ball', { center: [2.25, 0.5, -1.41], size: [0.5, 0.95, 0.45] }, { fill: 0.44, azim: -18, elev: 12, frameY: 650 }, 11) },
  { id: 'A05', name: 'dia_cau_cuoi_S08_cung_170_7', kind: 'globe', T: 26.6, cam: cam([0, 0, 0], { center: [0, 0, 0], size: [2.2, 2.2, 2.2] }, { dist: 9.9, azim: 0, elev: 0, frameY: 780 }, 11) },
  { id: 'A06', name: 'tim_so_do_tuan_hoan', kind: 'circuit', T: 32.25, cam: cam([0, 0, 0], { center: [0, 0, 0], size: [30, 30, 4] }, { fill: 0.375, azim: 6, elev: 4, frameY: 900 }, 9) },
  { id: 'A07', name: 'ong_dong_5_lit', kind: 'cylinder', T: 28.8, cam: cam([0, 26, 0], { center: [0, 26, 0], size: [16, 52, 16] }, { fill: 0.45, azim: 14, elev: 8, frameY: 832, frameX: 400 }, 8) },
  { id: 'A08', name: 'san_bong_105m', kind: 'pitch', T: 6.0, cam: cam([0, 0, 0], { center: [0, 0, 0], size: [68, 0.1, 105] }, { fill: 0.40, azim: 0, elev: 64, frameY: 920 }, 11) },
  { id: 'A09', name: 'khoi_da_co_S03', kind: 'tissue', T: 9.15, cam: cam('block_face', null, { fill: 0.66, azim: -2, elev: 6, frameY: 900 }, 9) },
  { id: 'A09b', name: 'khoi_da_co_khong_mao_mach', kind: 'tissue', T: 9.15, cam: cam('block_face', null, { fill: 0.66, azim: -2, elev: 6, frameY: 900 }, 9) },
];
const only = opt.only ? new Set(String(opt.only).split(',')) : null;
const views = VIEWS.filter((v) => !only || only.has(v.id));
const timeline = views.map((v, i) => {
  const c = JSON.parse(JSON.stringify(v.cam)); if (!c.subject) delete c.subject;
  return { id: v.id.toLowerCase(), scene: S(v.kind), start: i, dur: 1, params: { view: v.id, T: v.T, t0: v.T - 0.5, camera: c } };
});
const idx = (id) => views.findIndex((v) => v.id === id);
const text = { preset: 'science_pro_de', counters: [], labels: [], options: { lead: 0.0167 } };
if (idx('A05') >= 0) text.labels.push({ text: 'Hälfte', anchor: 'half_mark', scene: 'a05', t0: idx('A05') + 0.02, t1: idx('A05') + 0.98, at: [700, 1085] });
const dir = path.join(ROOT, 'projects/blood_vessels/_assets');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'project.json');
fs.writeFileSync(file, JSON.stringify({ name: 'blood_vessels_assets', note: 'ảnh duyệt tài sản (kit/scenes/blood_vessels/tools/assets.mjs) — không phải phim', plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'], timeline, text }, null, 1));
const project = { name: 'blood_vessels_assets', dir, file, json: null, outDir: path.join(dir, 'out'), workDir: path.join(dir, '_work'), only: null, pageProject: file, tag: 'blood_vessels_assets' };

const got = {};
const onPost = async (name, q, buf) => { got[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };
const PAGE = String.raw`(async (times) => {
  const res = [];
  for (let i = 0; i < times.length; i++) {
    await KIT.renderAt(times[i]);
    const d = KIT.readPixels(); const W = KIT.captureCanvas.width, H = KIT.captureCanvas.height;
    const r = await fetch('/__m3/f' + i + '?w=' + W + '&h=' + H, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    const inst = KIT.engine.instances.find((x) => x.entry.start === i) || KIT.engine.instances[i];
    let anchors = {}; try { const a = await KIT.anchorsAt(times[i]); for (const v of a || []) if (typeof v.x === 'number') anchors[v.name] = [Math.round(v.x), Math.round(v.y)]; } catch (e) { anchors = { err: String(e) }; }
    let boxes = []; try { boxes = (await KIT.textBoxesAt(times[i])).map((b) => ({ id: b.id, kind: b.kind, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), text: b.text })); } catch {}
    res.push({ stats: inst?.ctx?.state?.stats || null, anchors, boxes });
  }
  return { res, warn: (KIT.textWarnings || []).slice(0, 12) };
})`;
const ses = await openKit({ project, port, onPost });
let res;
try { res = await ses.ev(`${PAGE}(${JSON.stringify(views.map((v, i) => i + 0.5))})`, { timeout: 1800000 }); }
finally { await ses.close(); }
const report = [];
for (let i = 0; i < views.length; i++) {
  const f = got['f' + i]; if (!f) continue;
  const fn = `${views[i].id}_${views[i].name}.png`;
  fs.writeFileSync(path.join(out, fn), await encodePNG(f.px, f.W, f.H));
  let black = 0; const y0 = Math.round(288 * f.H / 1920), y1 = Math.round(1440 * f.H / 1920);
  for (let y = y0; y < y1; y++) for (let x = 0; x < f.W; x++) { const k = (y * f.W + x) * 4; if (f.px[k] < 3 && f.px[k + 1] < 3 && f.px[k + 2] < 3) black++; }
  const r = res?.res?.[i] || {};
  report.push({ id: views[i].id, file: fn, T: views[i].T, blackPx: black, stats: r.stats, anchors: r.anchors, boxes: r.boxes });
}
fs.writeFileSync(path.join(out, only ? '_bao_cao_part.json' : '_bao_cao.json'), JSON.stringify({ report, warn: res?.warn }, null, 1));
for (const r of report) console.log(r.id, r.file, '| đen:', r.blackPx, '| neo:', JSON.stringify(r.anchors), '| số:', JSON.stringify(r.stats), '| chữ:', JSON.stringify(r.boxes));
console.log('cảnh báo chữ:', JSON.stringify(res?.warn || []));
