#!/usr/bin/env node
// make_sheet.mjs — ảnh bằng chứng + đo tốc độ của module nền kit/env (chạy từ ROOT, chỉ ghi vào kit/scenes/_envtest/):
//   node kit/scenes/_envtest/make_sheet.mjs [--port 8960] [--times 1.5,4.5,7.5] [--full]   → env_sheet.png (3 khung, mỗi khung 720×1280)
//   node kit/scenes/_envtest/make_sheet.mjs --speed [--port 8960] [--n 90]                  → so tốc độ vẽ + đọc điểm ảnh (1080×1920)
//        cùng shot a (bàn chân + bàn tay) với env = studio_blue / sea_day / underwater (project.json tạm trong _work/ của cảnh này).
// --full: ghi thêm từng khung 1080×1920 nguyên cỡ (env_full_<t>.png) để soi chi tiết.
//   node kit/scenes/_envtest/make_sheet.mjs --v2 [--port 8970] [--times 1.5,4.5,7.5]   → env_sheet_v2.png: hàng trên = TRƯỚC (như env 0.1:
//        trời thủ tục, không chạm nước, đầu cắt 'none'), hàng dưới = SAU (sea_midday / sea_sunset HDRI, chạm nước, đầu cắt mặc định) — cùng góc máy.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';
import { encodePNG } from '../../tools/lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.join(HERE, '_work');
const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'times', 'n'], bool: ['speed', 'full', 'v2'], tool: 'make_sheet' });
const port = portOpt(opt);
const writeAtomic = async (file, buf) => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file); };

if (opt.speed) {
  const base = resolveProject('_envtest');
  const shot = base.json.timeline[0], n = Number(opt.n) || 90;
  fs.mkdirSync(WORK, { recursive: true });
  const res = [];
  // shot a của dự án (bàn chân + bàn tay cắm xuống nước, mực nước seaY = 0): studio / sea_day (trời thủ tục, không chạm nước) /
  // sea_midday (HDRI + chạm nước + gợn) / sea_sunset (HDRI) / underwater
  const seaY = shot.env?.seaY ?? 0;
  for (const env of [null, { preset: 'sea_day', seaY, time: 15.5, contact: false }, { preset: 'sea_midday', seaY }, { preset: 'sea_sunset', seaY }, { preset: 'underwater' }]) {
    const it = { ...shot, scene: '_envtest' }; if (env) it.env = env; else delete it.env;
    const label = env ? env.preset + (env.contact === false ? '' : '') : 'studio_blue';
    const pj = { ...base.json, name: '_envtest_speed', timeline: [it] };
    const file = path.join(WORK, `speed_${label}.json`);
    fs.writeFileSync(file, JSON.stringify(pj, null, 1));
    const ses = await openKit({ project: { ...base, workDir: WORK, pageProject: file }, port });
    try {
      await ses.ev(`(async () => { for (let i = 0; i < 10; i++) { await KIT.renderAt(i / 60); KIT.readPixels(); } return 1; })()`, { timeout: 600000 });   // làm nóng
      // đo bằng đồng hồ của node (hrtime) quanh MỘT lần gọi chứa cả vòng vẽ → chi phí CDP không đáng kể; trang không đọc đồng hồ
      const h0 = process.hrtime.bigint();
      await ses.ev(`(async (n) => { let s = 0; for (let i = 0; i < n; i++) { await KIT.renderAt((i % 180) / 60); s += KIT.readPixels()[0]; } return s; })(${n})`, { timeout: 600000 });
      const r = Number(process.hrtime.bigint() - h0) / 1e6 / n;
      res.push({ env: label, msPerFrame: +r.toFixed(1), fps: +(1000 / r).toFixed(2) });
    } finally { await ses.close(); }
  }
  const s0 = res[0].fps;
  for (const r of res) console.log(`${r.env.padEnd(12)} ${r.msPerFrame} ms/khung · ${r.fps} khung/giây · ${(100 * (r.fps / s0 - 1)).toFixed(1)} % so với studio`);
  await writeAtomic(path.join(HERE, 'speed.json'), JSON.stringify({ note: 'renderAt + readPixels 1080×1920 SS2, shot a của _envtest (dip: chân + tay cắm nước), trong trang (không tính ghi PNG); sea_day = trời thủ tục không chạm nước, sea_midday = HDRI + chạm nước', n, res }, null, 1));
  process.exit(0);
}

if (opt.v2) {
  const base = resolveProject('_envtest');
  const times = String(opt.times || '1.5,4.5,7.5').split(',').map(Number);
  const TW = 540, TH = 960;
  // TRƯỚC: thay preset HDRI bằng sea_day thủ tục (giờ như bản cũ), tắt chạm nước, đầu cắt 'none'
  const before = (it) => {
    const o = JSON.parse(JSON.stringify(it));
    o.params = { ...(o.params || {}), ending: 'none' };
    if (o.env && /^sea_/.test(o.env.preset)) { o.env = { ...o.env, preset: 'sea_day', contact: false, time: o.env.preset === 'sea_sunset' ? 17.6 : 15.5, clouds: 0.4 }; }
    return o;
  };
  const rows = [];
  fs.mkdirSync(WORK, { recursive: true });
  for (const [tag, fn] of [['TRƯỚC', before], ['SAU', (x) => x]]) {
    const file = path.join(WORK, `v2_${tag === 'SAU' ? 'after' : 'before'}.json`);
    fs.writeFileSync(file, JSON.stringify({ ...base.json, timeline: base.json.timeline.map(fn) }, null, 1));
    let row = null;
    const ses = await openKit({ project: { ...base, workDir: WORK, pageProject: file }, port, onPost: async (n, q, buf) => { row = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; } });
    try {
      await ses.ev(`(async (times, TW, TH, tag) => {
        const cv = document.createElement('canvas'); cv.width = TW * times.length; cv.height = TH; const g = cv.getContext('2d');
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        for (let i = 0; i < times.length; i++) {
          const info = await KIT.renderAt(times[i]);
          g.drawImage(KIT.captureCanvas, i * TW, 0, TW, TH);
          g.fillStyle = 'rgba(11,18,32,0.78)'; g.fillRect(i * TW, 0, TW, 34);
          g.fillStyle = tag === 'SAU' ? '#FFE14D' : '#FFFFFF'; g.font = '700 19px KitArchivoL_w88'; g.textBaseline = 'middle';
          g.fillText(tag + ' · ' + info.layers[0].id + ' · t = ' + times[i].toFixed(2) + ' s', i * TW + 10, 17);
        }
        const d = g.getImageData(0, 0, cv.width, cv.height).data;
        const r = await fetch('/__m3/row?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
        return 1;
      })(${JSON.stringify(times)}, ${TW}, ${TH}, ${JSON.stringify(tag)})`, { timeout: 900000 });
    } finally { await ses.close(); }
    rows.push(row);
  }
  const W = rows[0].W, H = rows.reduce((a, r) => a + r.H, 0), px = new Uint8Array(W * H * 4);
  let off = 0; for (const r of rows) { px.set(r.px, off); off += r.px.length; }
  await writeAtomic(path.join(HERE, 'env_sheet_v2.png'), await encodePNG(px, W, H));
  console.log('Đã ghi', path.join(HERE, 'env_sheet_v2.png'), `(${W}×${H})`);
  process.exit(0);
}

const times = String(opt.times || '1.5,4.5,7.5').split(',').map(Number);
const TW = 720, TH = 1280;
let strip = null; const fulls = [];
const onPost = async (name, q, buf) => { if (name === 'sheet') strip = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; else fulls.push({ name, px: new Uint8Array(buf) }); };
const project = { ...resolveProject('_envtest'), workDir: WORK };
const ses = await openKit({ project, port, onPost });
try {
  await ses.ev(`(async (times, TW, TH, full) => {
    const cv = document.createElement('canvas'); cv.width = TW * times.length; cv.height = TH; const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    for (let i = 0; i < times.length; i++) {
      const info = await KIT.renderAt(times[i]);
      g.drawImage(KIT.captureCanvas, i * TW, 0, TW, TH);
      g.fillStyle = 'rgba(11,18,32,0.75)'; g.fillRect(i * TW, 0, TW, 40);
      g.fillStyle = '#FFFFFF'; g.font = '700 22px KitArchivoL_w88'; g.textBaseline = 'middle';
      g.fillText(info.layers[0].id + ' · t = ' + times[i].toFixed(2) + ' s', i * TW + 14, 20);
      if (full) { const px = KIT.readPixels(); const r = await fetch('/__m3/full_' + times[i].toFixed(2), { method: 'POST', body: px }); if (!r.ok) throw new Error(await r.text()); }
    }
    const d = g.getImageData(0, 0, cv.width, cv.height).data;
    const r = await fetch('/__m3/sheet?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
    return 1;
  })(${JSON.stringify(times)}, ${TW}, ${TH}, ${!!opt.full})`, { timeout: 600000 });
  const info = await ses.ev('KIT.info()');
  for (const f of fulls) await writeAtomic(path.join(HERE, `env_${f.name}.png`), await encodePNG(f.px, info.W, info.H));
} finally { await ses.close(); }
await writeAtomic(path.join(HERE, 'env_sheet.png'), await encodePNG(strip.px, strip.W, strip.H));
console.log('Đã ghi', path.join(HERE, 'env_sheet.png'), `(${strip.W}×${strip.H})`, fulls.length ? `+ ${fulls.length} khung nguyên cỡ` : '');
