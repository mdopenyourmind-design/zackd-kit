#!/usr/bin/env node
// check_layout.mjs — kiểm hồi quy bộ xếp chỗ M4 sau khi đổi khoảng cách giữa từ (chạy từ ROOT, KHÔNG ghi vào projects/):
//   node kit/scenes/_texttest3/check_layout.mjs [--port 8960] [--projects _texttest3,_texttest2,mau]
// Mỗi dự án: lấy mẫu mỗi 1/30 s, KIT.textBoxesAt(t) → mọi cặp HỘP CHỮ NHẬT khác phần tử (khác group) giao nhau hoặc cách < 12 px
// = lỗi (như TEXT_OVERLAP của qa_safe, bỏ đoạn dây 'leader' vì là đoạn thẳng xiên); hộp vào y < 288 / y > 1440 = lỗi;
// KIT.textWarnings mức error (bo_ …) = lỗi. In tóm tắt; mã thoát 1 khi có lỗi.
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveProject, parseArgs, portOpt } from '../../tools/lib/common.mjs';
import { openKit } from '../../tools/lib/session.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { opt } = parseArgs(process.argv.slice(2), { value: ['port', 'projects'], tool: 'check_layout' });
const port = portOpt(opt);
const names = String(opt.projects || '_texttest3,_texttest2,mau').split(',');
const PAGE = String.raw`(async () => {
  const dur = KIT.info().duration, errs = [], seen = new Set(); let n = 0, nb = 0;
  for (let t = 0; t < dur; t += 1 / 30) {
    const bs = ((await KIT.textBoxesAt(t)) || []).filter((b) => b.kind !== 'leader' && b.kind !== 'dot' && b.w > 0 && b.h > 0);
    n++; nb += bs.length;
    for (const b of bs) if (b.y < 288 || b.y + b.h > 1440) { const k = 'vung|' + b.id; if (!seen.has(k)) { seen.add(k); errs.push({ t: +t.toFixed(3), kind: 'vùng an toàn', a: b.id, box: [b.x, b.y, b.w, b.h].map(Math.round) }); } }
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (a.group && a.group === b.group) continue;
      const gx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), gy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
      if (Math.max(gx, gy) < 12) { const k = a.id + '|' + b.id; if (!seen.has(k)) { seen.add(k); errs.push({ t: +t.toFixed(3), kind: 'chồng', a: a.id, b: b.id, gap: +Math.max(gx, gy).toFixed(1) }); } }
    }
  }
  const warnErr = (KIT.textWarnings || []).filter((w) => w.level === 'error').map((w) => w.msg);
  return { samples: n, boxes: nb, errs, warnErr, warnings: (KIT.textWarnings || []).length };
})()`;
let bad = 0;
for (const name of names) {
  const project = { ...resolveProject(name), workDir: path.join(HERE, '_work') };
  const ses = await openKit({ project, port });
  try {
    const r = await ses.ev(PAGE, { timeout: 600000 });
    const nErr = r.errs.length + r.warnErr.length; bad += nErr;
    console.log(`${name}: ${r.samples} mốc, ${r.boxes} hộp, ${r.errs.length} lỗi hộp, ${r.warnErr.length} cảnh báo mức error, ${r.warnings} cảnh báo chữ tổng`);
    for (const e of r.errs.slice(0, 12)) console.log('   ', JSON.stringify(e));
    for (const w of r.warnErr.slice(0, 6)) console.log('    error:', w);
  } finally { await ses.close(); }
}
process.exit(bad ? 1 : 0);
