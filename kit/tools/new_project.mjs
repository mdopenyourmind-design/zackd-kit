#!/usr/bin/env node
// new_project.mjs — tạo dự án video mới trong projects/<tên>/. Không ghi đè dự án đã có.
//   node kit/tools/new_project.mjs <tên>                  dự án trống: project.json (tạm dùng cảnh mẫu _template) + thư mục scenes/
//   node kit/tools/new_project.mjs <tên> --from <dự án>   CHÉP một dự án có sẵn làm điểm xuất phát (khuyên dùng: --from mau):
//        chép các file ở gốc dự án nguồn (project.json, audio.json, facts.json, lời bình .txt, ghi chú .md…) và thư mục scenes/ nếu có;
//        KHÔNG chép out/, _work/ (sản phẩm dựng) và voice.timeline.json (make_srt sinh lại). Đổi "name" trong project.json,
//        đổi đường dẫn "projects/<nguồn>/…" trong audio.json thành "projects/<tên>/…". Dựng được ngay bằng build.mjs.
import fs from 'fs';
import path from 'path';
import { PROJECTS, UserError, checkName, parseArgs, rel, runMain, say } from './lib/common.mjs';

const SKIP = new Set(['out', '_work', 'voice.timeline.json']);
function writeAtomic(file, text) { const tmp = `${file}.tmp-${process.pid}`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); }
function copyTree(src, dst, nameFrom, nameTo) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.') || e.name.includes('.tmp-')) continue;
    const a = path.join(src, e.name), b = path.join(dst, e.name);
    if (e.isDirectory()) copyTree(a, b, nameFrom, nameTo);
    else if (e.isFile()) {
      if (/\.json$/i.test(e.name)) {
        let t = fs.readFileSync(a, 'utf8').split(`projects/${nameFrom}/`).join(`projects/${nameTo}/`);
        if (e.name === 'project.json' && path.dirname(a) === src) { const j = JSON.parse(t); j.name = nameTo; t = JSON.stringify(j, null, 2) + '\n'; }
        writeAtomic(b, t);
      } else fs.copyFileSync(a, b);
    }
  }
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['from'], tool: 'new_project.mjs' });
  const name = pos[0];
  if (!name) throw new UserError('Thiếu tên dự án.', 'Ví dụ: node kit/tools/new_project.mjs video_01 --from mau');
  checkName(name, 'Tên dự án');
  const dir = path.join(PROJECTS, name), file = path.join(dir, 'project.json');
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new UserError(`Dự án "${name}" đã có (${rel(dir)}). Không ghi đè.`, `Chọn tên khác, hoặc thêm cảnh vào dự án này: node kit/tools/new_scene.mjs ${name} <id> --from _template`);

  if (opt.from) {
    checkName(opt.from, 'Dự án nguồn');
    const src = path.join(PROJECTS, opt.from);
    if (!fs.existsSync(path.join(src, 'project.json'))) throw new UserError(`Không thấy projects/${opt.from}/project.json để chép.`, 'Ví dụ: --from mau (dự án mẫu của kit).');
    copyTree(src, dir, opt.from, name);
    const got = fs.readdirSync(dir).filter((f) => !fs.statSync(path.join(dir, f)).isDirectory());
    say(`Đã tạo ${rel(dir)} từ projects/${opt.from}: ${got.join(', ')}`);
    say('Bước tiếp theo:');
    say(`  1. Sửa project.json (cảnh, thời lượng, chữ), audio.json (giọng, nhạc, SFX), facts.json (số liệu + nguồn) trong ${rel(dir)}`);
    say(`  2. Dựng nháp nhanh:  node kit/tools/build.mjs ${name} --draft --port 8850`);
    say(`  3. Dựng bản đủ (có tiếng + phụ đề):  node kit/tools/build.mjs ${name} --port 8850`);
    return 0;
  }

  fs.mkdirSync(path.join(dir, 'scenes'), { recursive: true });
  const json = {
    name,
    note: 'Dự án video dọc 1080×1920, 60 fps. "timeline": danh sách cảnh theo thứ tự; "scene" là id cảnh của kit (kit/scenes/<id>) hoặc đường dẫn .js tính từ file này. Chuyển cảnh: "cut" | "dissolve" | "dip". Dòng có "_placeholder" sẽ bị new_scene thay bằng cảnh thật. Muốn có sẵn giọng + nhạc + phụ đề + sổ số liệu: tạo bằng --from mau.',
    plugins: [],
    timeline: [{ id: 'canh_1', scene: '_template', _placeholder: true }],
  };
  writeAtomic(file, JSON.stringify(json, null, 2) + '\n');
  say(`Đã tạo ${rel(file)} (tạm dùng cảnh mẫu _template của kit).`);
  say('Bước tiếp theo:');
  say(`  1. Tạo cảnh đầu tiên:  node kit/tools/new_scene.mjs ${name} mo_dau --from _template`);
  say(`  2. Sửa dữ liệu cảnh:   projects/${name}/scenes/mo_dau/scene.data.js`);
  say(`  3. Xem trước:          node kit/tools/serve.mjs --port 8850  rồi mở http://127.0.0.1:8850/kit/index.html?project=../projects/${name}/project.json`);
  say(`  4. Dựng nháp nhanh:    node kit/tools/build.mjs ${name} --draft --port 8850`);
  say(`  5. Dựng bản nộp:       node kit/tools/build.mjs ${name} --port 8850`);
});
