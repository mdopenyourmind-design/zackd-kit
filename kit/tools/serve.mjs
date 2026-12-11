#!/usr/bin/env node
// serve.mjs — server tĩnh gốc ROOT để xem trước kit và dự án trong projects/.
//   node kit/tools/serve.mjs [--port 8850] [--log]
//   Mở: http://127.0.0.1:8850/kit/index.html?project=../projects/<tên>/project.json
import fs from 'fs';
import { PROJECTS, ROOT, parseArgs, portOpt, runMain, say } from './lib/common.mjs';
import { startServer } from './lib/server.mjs';

runMain(async () => {
  const { opt } = parseArgs(process.argv.slice(2), { value: ['port'], bool: ['log'], tool: 'serve.mjs' });
  const port = portOpt(opt);
  const srv = await startServer({ port, log: !!opt.log });
  say(`Server tĩnh đang chạy, gốc: ${ROOT}`);
  say(`  Cảnh thử của kit:  ${srv.url}/kit/index.html?scene=_selftest`);
  let list = [];
  try { list = fs.readdirSync(PROJECTS).filter((n) => fs.existsSync(`${PROJECTS}/${n}/project.json`)); } catch {}
  for (const n of list) say(`  Dự án ${n}:  ${srv.url}/kit/index.html?project=../projects/${n}/project.json`);
  say('Thêm &t=2.5 để đứng hình, &guides=1 để xem vùng an toàn. Nhấn Ctrl+C để tắt.');
  await new Promise((r) => { process.once('SIGINT', r); process.once('SIGTERM', r); });
  await srv.close();
  say('Đã tắt server.');
});
