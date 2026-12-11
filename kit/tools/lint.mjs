#!/usr/bin/env node
// lint.mjs — cấm Math.random / Date.now / performance.now trong cảnh của dự án, cảnh kit dự án dùng, plugin và kit/core.
//   node kit/tools/lint.mjs <dự án>        (build.mjs tự chạy bước này đầu tiên)
import { parseArgs, resolveProject, runMain, say, writeReport } from './lib/common.mjs';
import { lintFiles, lintTargets } from './lib/lint.mjs';

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['only'], tool: 'lint.mjs' });
  const p = resolveProject(pos[0], { only: opt.only });     // --only chỉ để gắn tên báo cáo; lint luôn quét cả dự án
  const files = lintTargets(p), hits = lintFiles(files);
  if (hits.length) {
    for (const h of hits) say(`TRƯỢT: ${h.file}:${h.line}  dùng ${h.what}  →  ${h.text}`);
    say('→ Cách sửa: khung phải là hàm của t. Ngẫu nhiên dùng ctx.rng(seed) / util.hash01 / util.createNoise(seed); thời gian dùng tLocal truyền vào update().');
    writeReport(p, 'lint', { ok: false, reason: `${hits[0].what} ở ${hits[0].file}:${hits[0].line}`, hits });
    return 7;
  }
  say(`ĐẠT lint: ${files.length} file không dùng nguồn ngẫu nhiên / đồng hồ.`);
  writeReport(p, 'lint', { ok: true, files: files.length, summary: `${files.length} file sạch` });
  return 0;
});
