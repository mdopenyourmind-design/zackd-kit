#!/usr/bin/env node
// snap.mjs — chụp nhanh vài khung của một dự án thành một dải ảnh (soi hình khi phát triển kit/env, kit/characters).
//   node kit/scenes/_envtest/snap.mjs <dự án> --times 1.5,4.5 --out <file.png> [--port 8970] [--tw 540] [--json <project.json khác>]
//        [--labels a,b] [--scale 2] [--patch '<JSON>']   (patch: { "<id shot>": { …ghi đè mục timeline… } } hoặc { "*": {…} })
// Ghi file tạm vào kit/scenes/_envtest/_work/. Không sửa dự án.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';
import { encodePNG } from '../../tools/lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.join(HERE, '_work');
const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['port', 'times', 'out', 'tw', 'json', 'labels', 'patch', 'scale'], bool: [], tool: 'snap' });
const port = portOpt(opt);
const base = resolveProject(pos[0]);
const json = opt.json ? JSON.parse(fs.readFileSync(opt.json, 'utf8')) : base.json;
const patch = opt.patch ? JSON.parse(opt.patch) : {};
fs.mkdirSync(WORK, { recursive: true });
const tl = (json.timeline || json.scenes).map((it) => {
  const o = { ...it, ...(patch['*'] || {}), ...(patch[it.id] || {}) };
  const s = String(o.scene);
  if (s.endsWith('.js') || s.includes('/')) o.scene = path.relative(WORK, path.resolve(base.dir, s)).split(path.sep).join('/');
  return o;
});
const file = path.join(WORK, `snap_${pos[0]}.json`);
fs.writeFileSync(file, JSON.stringify({ ...json, timeline: tl, scenes: undefined }, null, 1));
const times = String(opt.times || '1').split(',').map(Number);
const labels = opt.labels ? String(opt.labels).split(',') : null;
const TW = Number(opt.tw) || 540, TH = Math.round(TW * 16 / 9);
let strip = null;
const ses = await openKit({ project: { ...base, workDir: WORK, pageProject: file }, port, scale: Number(opt.scale) || 1, onPost: async (n, q, buf) => { strip = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; } });
try {
  await ses.ev(`(async (times, TW, TH, labels) => {
    const cv = document.createElement('canvas'); cv.width = TW * times.length; cv.height = TH; const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (let i = 0; i < times.length; i++) {
      const info = await KIT.renderAt(times[i]);
      g.drawImage(KIT.captureCanvas, i * TW, 0, TW, TH);
      g.fillStyle = 'rgba(11,18,32,0.75)'; g.fillRect(i * TW, 0, TW, 34);
      g.fillStyle = '#FFFFFF'; g.font = '700 19px KitArchivoL_w88'; g.textBaseline = 'middle';
      g.fillText((labels && labels[i] ? labels[i] + ' · ' : '') + info.layers[0].id + ' · t = ' + times[i].toFixed(2) + ' s', i * TW + 10, 17);
    }
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const r = await fetch('/__m3/sheet?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    return 1;
  })(${JSON.stringify(times)}, ${TW}, ${TH}, ${JSON.stringify(labels)})`, { timeout: 900000 });
  const logs = ses.page.log.filter((l) => /\[env\]|\[model\]|error|warn/i.test(l)).slice(-12);
  if (logs.length) console.log(logs.join('\n'));
} finally { await ses.close(); }
const out = path.resolve(opt.out || path.join(WORK, `snap_${pos[0]}.png`));
const tmp = out + '.tmp'; fs.writeFileSync(tmp, await encodePNG(strip.px, strip.W, strip.H)); fs.renameSync(tmp, out);
console.log('Đã ghi', out, `${strip.W}×${strip.H}`);
