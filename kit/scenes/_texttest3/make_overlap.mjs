#!/usr/bin/env node
// make_overlap.mjs — ảnh trước / sau của bộ xếp chỗ M4 0.3 (chạy từ ROOT):
//   node kit/scenes/_texttest3/make_overlap.mjs [--port 8901]
// → kit/scenes/_texttest3/overlap_before_after.png : hàng trên = TẮT bộ xếp chỗ (textLayout=0), hàng dưới = BẬT; 7 cột = 7 ca,
//   mỗi ô là khung 1080×1920 thu nhỏ ở đúng lúc xung đột rõ nhất. Hai phiên Chrome chạy LẦN LƯỢT (một Chrome một lúc).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';
import { encodePNG } from '../../tools/lib/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { opt } = parseArgs(process.argv.slice(2), { value: ['port'], tool: 'make_overlap' });
const port = portOpt(opt);
const project = resolveProject('_texttest3');
// [mục timeline, giây trong mục, tên ca]
const CASES = [['ca1_nhan_sat', 1.5, '1 · hai nhãn neo sát'], ['ca2_neo_phude', 1.5, '2 · neo trong dải phụ đề'], ['ca3_canh_bao', 1.5, '3 · cảnh báo + bước + thẻ số'],
  ['ca4_hook_phude', 1.0, '4 · hook trùng thẻ số'], ['ca5_so_sanh', 1.5, '5 · 2 thẻ so sánh + nhãn'], ['ca6_neo_quet', 1.0, '6 · neo quét qua thẻ'], ['ca7_day_cheo', 1.8, '7 · dây hai nhãn bắt chéo']];
const TW = 360, TH = 640, HEAD = 44, LAB = 40;
const strips = {};
const onPost = async (name, q, buf) => { strips[name] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };

const PAGE = String.raw`(async (cases, name, TW, TH, LAB) => {
  const E = KIT.engine, starts = Object.fromEntries(E.instances.map((i) => [i.entry.id, i.entry.start]));
  const cv = document.createElement('canvas'); cv.width = TW * cases.length; cv.height = TH + LAB; const g = cv.getContext('2d');
  g.fillStyle = '#0B1220'; g.fillRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (let i = 0; i < cases.length; i++) {
    const t = starts[cases[i][0]] + cases[i][1];
    await KIT.renderAt(t);
    g.drawImage(KIT.captureCanvas, i * TW, LAB, TW, TH);
    g.fillStyle = '#FFFFFF'; g.font = '700 19px KitArchivoL_w88'; g.textAlign = 'left'; g.fillStyle = name === 'off' ? '#FF8A8A' : '#86EFAC'; g.fillText((name === 'off' ? 'TẮT · ' : 'BẬT · ') + cases[i][2] + '  (' + t.toFixed(2) + ' s)', i * TW + 10, 27);
  }
  g.strokeStyle = '#0B1220'; g.lineWidth = 3; for (let i = 1; i < cases.length; i++) { g.beginPath(); g.moveTo(i * TW, 0); g.lineTo(i * TW, cv.height); g.stroke(); }
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const r = await fetch('/__m3/' + name + '?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d }); if (!r.ok) throw new Error(await r.text());
  return 1;
})`;

for (const [name, q] of [['off', 'textLayout=0'], ['on', '']]) {
  const ses = await openKit({ project, port, onPost, extraQuery: q });
  try { await ses.ev(`${PAGE}(${JSON.stringify(CASES)}, ${JSON.stringify(name)}, ${TW}, ${TH}, ${LAB})`, { timeout: 600000 }); }
  finally { await ses.close(); }
}
// ghép: tiêu đề hàng + hai dải
const W = TW * CASES.length, H = 2 * (HEAD + TH + LAB), out = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) { out[i * 4] = 11; out[i * 4 + 1] = 18; out[i * 4 + 2] = 32; out[i * 4 + 3] = 255; }
const head = (y0, rgb) => { for (let y = y0 + 8; y < y0 + HEAD - 8; y++) for (let x = 0; x < 12; x++) { const k = (y * W + x) * 4; out[k] = rgb[0]; out[k + 1] = rgb[1]; out[k + 2] = rgb[2]; } };
['off', 'on'].forEach((n, r) => {
  const s = strips[n], y0 = r * (HEAD + TH + LAB);
  head(y0, r ? [74, 222, 128] : [255, 77, 77]);
  for (let y = 0; y < s.H; y++) out.set(s.px.subarray(y * s.W * 4, (y + 1) * s.W * 4), ((y0 + HEAD + y) * W) * 4);
});
const file = path.join(HERE, 'overlap_before_after.png');
fs.writeFileSync(file, await encodePNG(out, W, H));
console.log('Đã ghi', file, `(${W}×${H}; trên: TẮT bộ xếp chỗ — vạch đỏ; dưới: BẬT — vạch xanh)`);
