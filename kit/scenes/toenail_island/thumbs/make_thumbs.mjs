#!/usr/bin/env node
// make_thumbs.mjs — dựng 3 thumbnail dọc 9:16 của toenail_island bằng chính kit 3D (chạy từ ROOT).
//   node kit/scenes/toenail_island/thumbs/make_thumbs.mjs --port 8940 [--only a,b,c] [--scale 2] [--ss 2] [--draft]
// Mỗi phương án X: project thumb_X.project.json (một shot tĩnh, cảnh thumb_X.js) → chụp 1 khung (t = 0,5 s) →
// compose.js (trong cùng trang Chrome, Canvas 2D + FontFace của kit) thêm grade + chữ → PNG master 2160×3840.
// Sau đó ffmpeg: bản 1080×1920 (lanczos) PNG + JPG (≤ 2 MB), ảnh kiểm 160 px và vùng an toàn.
// --draft: scale 1 (1080×1920), ghi vào _tmp_thumbs/draft (không đụng out/thumbs).
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { parseArgs, portOpt, ROOT } from '../../../tools/lib/common.mjs';
import { openKit } from '../../../tools/lib/session.mjs';
import { encodePNG } from '../../../tools/lib/png.mjs';

const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'scale', 'ss', 'out', 'pj'], bool: ['draft', 'nosheets'], tool: 'make_thumbs' });
const port = portOpt(opt);
if (port < 8940 || port > 8949) { console.error('Cổng phải trong 8940–8949'); process.exit(1); }
const draft = !!opt.draft;
const scale = draft ? 1 : +(opt.scale || 2);
const ss = +(opt.ss || 2);
const HERE = path.join(ROOT, 'kit', 'scenes', 'toenail_island', 'thumbs');
const TMP = path.join(ROOT, '_tmp_thumbs');
const OUT = path.resolve(ROOT, opt.out || (draft ? '_tmp_thumbs/draft' : 'projects/toenail_island/out/thumbs'));
fs.mkdirSync(OUT, { recursive: true });
const only = String(opt.only || 'a,b,c').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const W = 1080 * scale, H = 1920 * scale;

const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });

const PAGE = String.raw`(async (variant) => {
  if (typeof KIT.setHud === 'function') KIT.setHud(false);
  await KIT.renderAt(0.5);
  const src = KIT.captureCanvas;
  const m = await import('/kit/scenes/toenail_island/thumbs/compose.js?v=' + Date.now());
  const r = await m.compose(src, variant);
  const send = async (name, cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const q = await fetch('/__m3/' + name + '?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d });
    if (!q.ok) throw new Error(await q.text());
  };
  await send('plain', r.plain);
  await send('text', r.text);
  return r.info;
})`;

const results = {};
for (const v of only) {
  const pj = opt.pj ? path.resolve(ROOT, opt.pj) : path.join(HERE, `thumb_${v}.project.json`);   // --pj: project thử (soi)
  if (!fs.existsSync(pj)) { console.error('thiếu', pj); process.exit(1); }
  const workDir = path.join(TMP, `work_${v}`);
  const got = {};
  const onPost = async (name, q, buf) => { got[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };
  const project = { name: `thumb_${v}`, dir: HERE, file: pj, json: JSON.parse(fs.readFileSync(pj, 'utf8')), outDir: OUT, workDir, only: null, pageProject: pj, tag: `thumb_${v}` };
  const t0 = Date.now();
  const ses = await openKit({ project, port, scale, onPost, extraQuery: `ss=${ss}` });
  let info;
  try { info = await ses.ev(`${PAGE}(${JSON.stringify(v)})`, { timeout: 900000 }); }
  finally { await ses.close(); }
  const tag = `thumb_${v}`;
  const fMasterText = path.join(OUT, `${tag}_${W}x${H}.png`);
  const fMasterPlain = path.join(OUT, `${tag}_noText_${W}x${H}.png`);
  fs.writeFileSync(fMasterPlain, await encodePNG(got.plain.px, got.plain.W, got.plain.H));
  fs.writeFileSync(fMasterText, await encodePNG(got.text.px, got.text.W, got.text.H));
  if (scale === 2) {
    const f1080 = path.join(OUT, `${tag}_1080x1920.png`), fJpg = path.join(OUT, `${tag}_1080x1920.jpg`);
    ff(['-i', fMasterText, '-vf', 'scale=1080:1920:flags=lanczos', f1080]);
    // JPG sRGB 4:2:0 → giảm q cho tới khi ≤ 2 MB
    for (const q of [2, 3, 4, 5, 6, 8]) {
      ff(['-i', fMasterText, '-vf', 'scale=1080:1920:flags=lanczos,format=yuvj420p', '-q:v', String(q), fJpg]);
      if (fs.statSync(fJpg).size <= 2 * 1024 * 1024) { info.jpgQ = q; break; }
    }
    info.jpgBytes = fs.statSync(fJpg).size;
  }
  info.seconds = Math.round((Date.now() - t0) / 100) / 10;
  results[v] = info;
  console.log(`thumb_${v}: ${info.seconds} s`, JSON.stringify(info));
  try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
}

// ảnh kiểm: 160 px + 320 px; vùng an toàn
const all = ['a', 'b', 'c'];
const have = all.every((v) => fs.existsSync(path.join(OUT, `thumb_${v}_${W}x${H}.png`)));
if (have && !opt.nosheets) {
  const src = all.map((v) => path.join(OUT, `thumb_${v}_${W}x${H}.png`));
  const inp = src.flatMap((f) => ['-i', f]);
  // hàng 1: ba ảnh rộng 160 (cao 284) cách 24 px; hàng 2: ba ảnh rộng 320 (cao 569)
  const fc160 = [
    '[0:v]split[a0][a1]', '[1:v]split[b0][b1]', '[2:v]split[c0][c1]',
    '[a0]scale=160:-2:flags=area,pad=184:300:12:8:color=0xF2F2F2[sa]', '[b0]scale=160:-2:flags=area,pad=184:300:12:8:color=0xF2F2F2[sb]', '[c0]scale=160:-2:flags=area,pad=184:300:12:8:color=0xF2F2F2[sc]',
    '[sa][sb][sc]hstack=3,pad=1032:300:240:0:color=0xF2F2F2[r1]',
    '[a1]scale=320:-2:flags=area,pad=344:585:12:8:color=0xF2F2F2[la]', '[b1]scale=320:-2:flags=area,pad=344:585:12:8:color=0xF2F2F2[lb]', '[c1]scale=320:-2:flags=area,pad=344:585:12:8:color=0xF2F2F2[lc]',
    '[la][lb][lc]hstack=3[r2]', '[r1][r2]vstack=2',
  ].join(';');
  ff([...inp, '-filter_complex', fc160, '-frames:v', '1', path.join(OUT, 'kiem_tra_160px.png')]);
  // vùng an toàn: mỗi ảnh 1080×1920 thu 50 %, tô mờ đỏ hai vùng chết (0–285, 1635–1920), khung vàng 1080×1350 giữa, vạch lề chữ x = 90 / 990
  const z = (i) => `[${i}:v]scale=540:960:flags=area,drawbox=x=0:y=0:w=540:h=142:color=red@0.35:t=fill,drawbox=x=0:y=818:w=540:h=142:color=red@0.35:t=fill,drawbox=x=0:y=142:w=540:h=676:color=yellow@0.95:t=4,drawbox=x=45:y=142:w=2:h=676:color=cyan@0.8:t=fill,drawbox=x=493:y=142:w=2:h=676:color=cyan@0.8:t=fill,pad=560:980:10:10:color=0x202020[z${i}]`;
  ff([...inp, '-filter_complex', `${z(0)};${z(1)};${z(2)};[z0][z1][z2]hstack=3`, '-frames:v', '1', path.join(OUT, 'kiem_tra_vung_an_toan.png')]);
  console.log('ghi ảnh kiểm vào', path.relative(ROOT, OUT));
}
fs.writeFileSync(path.join(draft ? OUT : TMP, `info_${only.join('')}.json`), JSON.stringify(results, null, 2));
