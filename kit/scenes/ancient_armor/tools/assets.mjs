#!/usr/bin/env node
// assets.mjs — chụp ẢNH DUYỆT TÀI SẢN video 04 (KE_HOACH_CHI_TIET mục 6.2) qua kit (1080×1920) + bản thu 160 px. Chạy từ ROOT:
//   node kit/scenes/ancient_armor/tools/assets.mjs [--only A01,A02a] [--port 8961] [--out videos/04_ancient_armor/04_qa/tai_san]
// Dự án tạm: projects/ancient_armor/_assets/project.json (tool tự sinh, xoá được). Mỗi ảnh = 1 mục timeline 1 s, chụp ở giữa.
// In + ghi _bao_cao.json: số liệu tài sản (ctx.state.stats), toạ độ khung các neo, hộp chữ, số điểm ảnh đen (NaN → đen) trong y 288–1440,
// thời gian vẽ khung (lần vẽ thứ 2), hộp bao chủ thể (điểm ảnh khác phông) để kiểm vùng y 288–1440.
import fs from 'fs';
import path from 'path';
import { parseArgs, portOpt, ROOT } from '../../../tools/lib/common.mjs';
import { openKit } from '../../../tools/lib/session.mjs';
import { encodePNG } from '../../../tools/lib/png.mjs';

const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'out'], bool: [], tool: 'assets' });
const port = portOpt(opt);
const out = path.resolve(ROOT, opt.out || 'videos/04_ancient_armor/04_qa/tai_san');
fs.mkdirSync(out, { recursive: true });

const D = (px) => 960 / (px * Math.tan(15 * Math.PI / 180));
const S = (k) => `../../../kit/scenes/ancient_armor/tools/av_${k}.js`;
const cam = (target, px, azim, elev, frameX, frameY, fStop = 11, extra = {}) => {
  const pose = { dist: D(px), azim, elev, frameX, frameY };
  return { drift: 0, shots: [{ preset: 'custom', target, from: pose, to: { ...pose }, fStop, focus: 'target', clearance: false, ...extra }] };
};
const VIEWS = [
  { id: 'A01', name: 'khung0_MACRO_CAM', kind: 'section', cam: cam([0, 0, 0], 40, -6, 4, 800, 840, 8) },
  { id: 'A02a', name: 'mat_cat_k050', kind: 'section', cam: cam([0, 0, 0], 30, -10, 6, 430, 840, 8) },
  { id: 'A02b', name: 'mat_cat_k100', kind: 'section', cam: cam([0, 0, 0], 30, -10, 6, 430, 840, 8) },
  { id: 'A02c', name: 'mat_cat_k150', kind: 'section', cam: cam([0, 0, 0], 30, -10, 6, 430, 840, 8) },
  { id: 'A02d', name: 'mat_cat_k200_manh_tR+1.2', kind: 'section', cam: cam([0, 0, 0], 30, -10, 6, 430, 840, 8) },
  { id: 'A03', name: 'giap_blank15_STAND_CAM_dan_x4', kind: 'stand', cam: cam([-2, -4, 0], 15.9, -32, 6, 620, 840, 11) },
  { id: 'A04', name: 'giap_spaet16_nong_co_bi_chi', kind: 'dark', cam: cam([-2, -4, 0], 15.9, -32, 6, 620, 840, 11) },
  { id: 'A05a', name: 'vet_lom_mo_bua_44pxcm', kind: 'stand', cam: cam('hit', 44, -28, 10, 540, 800, 11) },
  { id: 'A05b', name: 'vet_lom_bi_chi_vet_chi_44pxcm', kind: 'dark', cam: cam('hit', 44, -30, 9, 540, 800, 11) },
  { id: 'A06a', name: 'vet_luc_R13_xanh', kind: 'stand', cam: cam('hit', 20, -40, 6, 560, 820, 11) },
  { id: 'A06b', name: 'vet_luc_R0.6_do', kind: 'stand', cam: cam('hit', 44, -28, 10, 540, 800, 11) },
  { id: 'A06c', name: 'vet_luc_R0.45_do', kind: 'stand', cam: cam('hit', 36, -34, 6, 560, 830, 11) },
  { id: 'A07a', name: 'xich_bust_24pxcm', kind: 'mail', cam: cam('chest', 24, -30, 8, 540, 880, 5.6) },
  { id: 'A07b', name: 'xich_bust_48pxcm', kind: 'mail', cam: cam('chest', 48, -22, 4, 545, 810, 5.6) },
  { id: 'A07c', name: 'xich_swatch_64pxcm_lo_thung', kind: 'mail', cam: cam([0, 0, 0], 64, -48, 4, 600, 820, 5.6) },
  { id: 'A08a', name: 'kiem_toan_than', kind: 'stand', cam: cam('sword_mid', 11, -20, 6, 540, 860, 11) },
  { id: 'A08b', name: 'kiem_luoi_36pxcm', kind: 'stand', cam: cam('sword_mid', 36, -20, 6, 540, 860, 11) },
  { id: 'A08c', name: 'bua_mat_dap_20pxcm', kind: 'stand', cam: cam('head', 20, 50, 10, 540, 760, 11) },
  { id: 'A08d', name: 'bua_mo_nhon_20pxcm', kind: 'stand', cam: cam('head', 20, -50, 10, 540, 760, 11) },
  { id: 'A09a', name: 'dan_BAY_36pxmm_nong', kind: 'flight', cam: cam([0, 0, 0], 36, -12, 5, 520, 800, 8) },
  { id: 'A09b', name: 'dan_truoc_ben_vong_dia', kind: 'flight', cam: cam([0, 0, 0], 30, 58, 8, 540, 900, 8) },
  { id: 'A10a', name: 'the_1400_kmh', kind: 'flight', cam: cam([0, 0, 0], 36, -2, 5, 520, 800, 8) },
  { id: 'A10b', name: 'the_500J_64mm2', kind: 'flight', cam: cam([0, 0, 0], 30, 58, 8, 540, 900, 8) },
  { id: 'A10c', name: 'the_7komma8', kind: 'stand', cam: cam('hit', 36, -34, 6, 560, 830, 11) },
];
// ảnh gỡ lỗi (chỉ chạy khi --only nêu tên): X01 mặt cắt nhìn chéo
const DEBUG = [
  { id: 'X01', name: 'go_loi_mat_cat_cheo', kind: 'section', view: 'A01', cam: cam([0, 0, -10], 12, -35, 25, 540, 900, 8) },
  { id: 'X02', name: 'go_loi_xe_cheo', kind: 'section', view: 'A02d', cam: cam([4, 0, -6], 16, -30, 20, 540, 900, 8) },
  { id: 'X03', name: 'go_loi_xe_sau', kind: 'section', view: 'A02d', cam: cam([4, 0, -6], 16, 40, 15, 540, 900, 8) },
  { id: 'X04', name: 'go_loi_khoi_chop_nong', kind: 'dark', view: 'A04', cam: cam([-2, -4, 0], 15.9, -32, 6, 620, 840, 11) },
];
const only = opt.only ? new Set(String(opt.only).split(',')) : null;
const views = VIEWS.concat(DEBUG).filter((v) => (only ? only.has(v.id) : !v.id.startsWith('X')));
const timeline = views.map((v, i) => ({ id: v.id.toLowerCase(), scene: S(v.kind), start: i, dur: 1, params: { view: v.view || v.id, debug: v.id.startsWith('X'), T: 0, t0: 0, camera: JSON.parse(JSON.stringify(v.cam)) } }));
const text = { preset: 'science_pro_de', counters: [], labels: [], options: { lead: 0.0167 } };
const dir = path.join(ROOT, 'projects/ancient_armor/_assets');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, 'project.json');
fs.writeFileSync(file, JSON.stringify({ name: 'ancient_armor_assets', note: 'ảnh duyệt tài sản (kit/scenes/ancient_armor/tools/assets.mjs) — không phải phim', plugins: ['core/look.js', 'camera/camera.js', 'text/text.js'], timeline, text }, null, 1));
const project = { name: 'ancient_armor_assets', dir, file, json: null, outDir: path.join(dir, 'out'), workDir: path.join(dir, '_work'), only: null, pageProject: file, tag: 'ancient_armor_assets' };

const got = {};
const onPost = async (name, q, buf) => { got[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };
const PAGE = String.raw`(async (times) => {
  const clock = self['perfor' + 'mance'];
  const res = [];
  for (let i = 0; i < times.length; i++) {
    await KIT.renderAt(times[i]);
    const c0 = clock.now(); await KIT.renderAt(times[i]); const ms = clock.now() - c0;
    const d = KIT.readPixels(); const W = KIT.captureCanvas.width, H = KIT.captureCanvas.height;
    const r = await fetch('/__m3/f' + i + '?w=' + W + '&h=' + H, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    const inst = KIT.engine.instances.find((x) => x.entry.start === i) || KIT.engine.instances[i];
    let anchors = {}; try { const a = await KIT.anchorsAt(times[i]); for (const v of a || []) if (typeof v.x === 'number') anchors[v.name] = [Math.round(v.x), Math.round(v.y)]; } catch (e) { anchors = { err: String(e) }; }
    let boxes = []; try { boxes = (await KIT.textBoxesAt(times[i])).map((b) => ({ id: b.id, kind: b.kind, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h), text: b.text })); } catch {}
    res.push({ stats: inst?.ctx?.state?.stats || null, anchors, boxes, ms: Math.round(ms) });
  }
  return { res, warn: (KIT.textWarnings || []).slice(0, 12) };
})`;
const ses = await openKit({ project, port, onPost });
let res;
try { res = await ses.ev(`${PAGE}(${JSON.stringify(views.map((v, i) => i + 0.5))})`, { timeout: 2400000 }); }
finally { await ses.close(); }

// bản thu 160 px (trung bình vùng)
function thumb(px, W, H, tw) {
  const th = Math.round(H * tw / W), o = new Uint8Array(tw * th * 4), sx = W / tw, sy = H / th;
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.floor(y * sy); yy < Math.floor((y + 1) * sy); yy++) for (let xx = Math.floor(x * sx); xx < Math.floor((x + 1) * sx); xx++) { const k = (yy * W + xx) * 4; r += px[k]; g += px[k + 1]; b += px[k + 2]; n++; }
    const k = (y * tw + x) * 4; o[k] = r / n; o[k + 1] = g / n; o[k + 2] = b / n; o[k + 3] = 255;
  }
  return { px: o, W: tw, H: th };
}
// chủ thể ≈ điểm ảnh lệch xa màu phông (phông xanh: b > r + 40 và b > g); trả hộp bao theo hàng/cột có ≥ 6 điểm
function subjectBox(px, W, H) {
  const isBg = (k) => { const r = px[k], g = px[k + 1], b = px[k + 2]; return b > r + 38 && b >= g - 6 && b > 120; };
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  const rowC = new Int32Array(H), colC = new Int32Array(W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 4; if (!isBg(k)) { rowC[y]++; colC[x]++; } }
  for (let y = 0; y < H; y++) if (rowC[y] >= 6) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let x = 0; x < W; x++) if (colC[x] >= 6) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  return [x0, y0, x1, y1];
}
const report = [];
for (let i = 0; i < views.length; i++) {
  const f = got['f' + i]; if (!f) continue;
  const fn = `${views[i].id}_${views[i].name}.png`;
  fs.writeFileSync(path.join(out, fn), await encodePNG(f.px, f.W, f.H));
  const t = thumb(f.px, f.W, f.H, 160);
  fs.writeFileSync(path.join(out, fn.replace('.png', '_160.png')), await encodePNG(t.px, t.W, t.H));
  let black = 0; const y0 = Math.round(288 * f.H / 1920), y1 = Math.round(1440 * f.H / 1920);
  for (let y = y0; y < y1; y++) for (let x = 0; x < f.W; x++) { const k = (y * f.W + x) * 4; if (f.px[k] < 3 && f.px[k + 1] < 3 && f.px[k + 2] < 3) black++; }
  let lum = 0; for (let k = 0; k < f.px.length; k += 16) lum += (0.2126 * f.px[k] + 0.7152 * f.px[k + 1] + 0.0722 * f.px[k + 2]) / 255; lum /= f.px.length / 16;
  const r = res?.res?.[i] || {};
  report.push({ id: views[i].id, file: fn, ms: r.ms, blackPx: black, meanLuma: +lum.toFixed(3), subjectBox: subjectBox(f.px, f.W, f.H), stats: r.stats, anchors: r.anchors, boxes: r.boxes });
}
fs.writeFileSync(path.join(out, only ? '_bao_cao_part.json' : '_bao_cao.json'), JSON.stringify({ report, warn: res?.warn }, null, 1));
for (const r of report) console.log(r.id, r.file, '| ms', r.ms, '| đen', r.blackPx, '| sáng', r.meanLuma, '| hộp', JSON.stringify(r.subjectBox), '| neo', JSON.stringify(r.anchors), '| số', JSON.stringify(r.stats), '| chữ', JSON.stringify(r.boxes));
console.log('cảnh báo chữ:', JSON.stringify(res?.warn || []));
