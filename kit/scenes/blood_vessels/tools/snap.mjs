#!/usr/bin/env node
// snap.mjs — chụp nhanh vài khung của dự án blood_vessels (chép từ splinters) để xem trong lúc dựng (chạy từ ROOT).
//   node kit/scenes/blood_vessels/tools/snap.mjs [--only <idCảnh>] --times 0.5,1.2 [--full] [--port 8951] [--out videos/03_blood_vessels/04_qa/_snap] [--tag x]
// --only: t là giây của cảnh đó (timeline chỉ còn cảnh đó). --full: ghi thêm từng khung nguyên cỡ 1080×1920.
// Ghi: <out>/<tag>_sheet.png (ô 360×640 kèm nhãn giây) và <out>/<tag>_t<giây>.png khi --full.
import fs from 'fs';
import path from 'path';
import { resolveProject, parseArgs, portOpt, ROOT } from '../../../tools/lib/common.mjs';
import { openKit } from '../../../tools/lib/session.mjs';
import { encodePNG } from '../../../tools/lib/png.mjs';

const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'times', 'out', 'tag', 'cols', 'project'], bool: ['full', 'nohud'], tool: 'snap' });
const port = portOpt(opt);
const only = opt.only || null;
const project = resolveProject(opt.project || 'blood_vessels', { only });
const times = String(opt.times || '0').split(',').map(Number);
const out = path.resolve(ROOT, opt.out || 'videos/03_blood_vessels/04_qa/_snap');
fs.mkdirSync(out, { recursive: true });
const tag = opt.tag || (only || 'all');
const full = !!opt.full;
const TW = 360, TH = 640, LAB = 30;
const cols = Math.min(times.length, +(opt.cols || 6));
const rows = Math.ceil(times.length / cols);
const got = {};
const onPost = async (name, q, buf) => { got[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };

const PAGE = String.raw`(async (times, TW, TH, LAB, cols, rows, full, nohud) => {
  if (nohud) KIT.setHud(false);
  const cv = document.createElement('canvas'); cv.width = TW * cols; cv.height = (TH + LAB) * rows; const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#0B1220'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const info = [];
  for (let i = 0; i < times.length; i++) {
    await KIT.renderAt(times[i]);
    const x = (i % cols) * TW, y = Math.floor(i / cols) * (TH + LAB);
    g.drawImage(KIT.captureCanvas, x, y + LAB, TW, TH);
    g.fillStyle = '#FFFFFF'; g.font = '700 20px sans-serif'; g.fillText(times[i].toFixed(2) + ' s', x + 8, y + 22);
    try { const a = await KIT.anchorsAt(times[i]); info.push({ t: times[i], anchors: a.map((v) => v.name + ':' + Math.round(v.x) + ',' + Math.round(v.y)).join(' '),
      stats: KIT.engine.instances.map((x) => x.ctx.state.stats).filter(Boolean).map((s) => typeof s === 'function' ? s(times[i]) : s) }); } catch (e) { info.push({ t: times[i], err: String(e) }); }
    if (full) {
      const d = KIT.readPixels(); const W = KIT.captureCanvas.width, H = KIT.captureCanvas.height;
      const r = await fetch('/__m3/f' + i + '?w=' + W + '&h=' + H, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    }
  }
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const r = await fetch('/__m3/sheet?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
  return { warn: (KIT.textWarnings || []).slice(0, 12), info };
})`;

const ses = await openKit({ project, port, onPost });
let res;
try { res = await ses.ev(`${PAGE}(${JSON.stringify(times)}, ${TW}, ${TH}, ${LAB}, ${cols}, ${rows}, ${full}, ${!!opt.nohud})`, { timeout: 900000 }); }
finally { await ses.close(); }
const s = got.sheet;
fs.writeFileSync(path.join(out, `${tag}_sheet.png`), await encodePNG(s.px, s.W, s.H));
if (full) for (let i = 0; i < times.length; i++) { const f = got['f' + i]; if (f) fs.writeFileSync(path.join(out, `${tag}_t${times[i].toFixed(2)}.png`), await encodePNG(f.px, f.W, f.H)); }
for (const r of (res && res.info) || []) console.log(JSON.stringify(r));
console.log('ghi', path.relative(ROOT, out), tag, 'text warnings:', (res && res.warn || []).filter((w) => !/^cps_/.test(w.key)).map((w) => w.msg || JSON.stringify(w)).join(' | '));
