#!/usr/bin/env node
// new_scene.mjs — chép một cảnh mẫu của kit thành cảnh mới của dự án và thêm vào cuối timeline. Không ghi đè.
//   node kit/tools/new_scene.mjs <dự án> <id> [--from _template] [--no-add]
// Đường import tương đối trỏ ra ngoài thư mục cảnh (vd. '../../core/util.js') được đổi thành tuyệt đối '/kit/core/util.js'.
import fs from 'fs';
import path from 'path';
import { KIT, PROJECTS, UserError, checkName, parseArgs, posix, rel, runMain, say } from './lib/common.mjs';

function copyDir(src, dst, fix) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d, fix);
    else if (e.isFile()) {
      if (/\.(m?js)$/.test(e.name)) fs.writeFileSync(d, fix(fs.readFileSync(s, 'utf8'), s));
      else fs.copyFileSync(s, d);
    }
  }
}

runMain(async () => {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['from'], bool: ['no-add'], tool: 'new_scene.mjs' });
  const [proj, id] = pos;
  if (!proj || !id) throw new UserError('Thiếu tham số.', 'Cú pháp: node kit/tools/new_scene.mjs <dự án> <id cảnh> --from _template');
  checkName(proj, 'Tên dự án'); checkName(id, 'Id cảnh');
  const from = opt.from || '_template';
  checkName(from, 'Cảnh mẫu (--from)');
  const pdir = path.join(PROJECTS, proj), pfile = path.join(pdir, 'project.json');
  if (!fs.existsSync(pfile)) throw new UserError(`Chưa có dự án "${proj}".`, `Tạo trước: node kit/tools/new_project.mjs ${proj}`);
  const src = path.join(KIT, 'scenes', from);
  if (!fs.existsSync(path.join(src, 'scene.js'))) {
    const have = fs.readdirSync(path.join(KIT, 'scenes')).filter((n) => fs.existsSync(path.join(KIT, 'scenes', n, 'scene.js')));
    throw new UserError(`Không có cảnh mẫu kit/scenes/${from}/scene.js.`, `Các cảnh mẫu đang có: ${have.join(', ')}`);
  }
  const dst = path.join(pdir, 'scenes', id);
  if (fs.existsSync(dst)) throw new UserError(`Cảnh "${id}" đã có ở ${rel(dst)}. Không ghi đè.`, 'Chọn id khác, hoặc tự xóa thư mục đó nếu thật sự muốn làm lại.');
  let json;
  try { json = JSON.parse(fs.readFileSync(pfile, 'utf8')); } catch (e) { throw new UserError(`project.json của "${proj}" lỗi cú pháp: ${e.message}`, 'Sửa file JSON rồi chạy lại.'); }

  const fixImports = (code, file) => {
    const dir = path.dirname(file);
    code = code.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.\.?\/[^'"]+)\2/g, (m, pre, q, spec) => {
      const abs = path.resolve(dir, spec);
      if (abs.startsWith(src + path.sep)) return m;                         // trong thư mục cảnh: giữ nguyên
      if (abs.startsWith(KIT + path.sep)) return `${pre}${q}/kit/${posix(path.relative(KIT, abs))}${q}`;
      return m;
    });
    // id cảnh: '<from>' → '<id>'
    code = code.replace(new RegExp(`(\\bid\\s*[:=]\\s*)(['"])${from.replace(/[-_]/g, (c) => '\\' + c)}\\2`, 'g'), `$1$2${id}$2`);
    return code;
  };
  copyDir(src, dst, fixImports);
  say(`Đã chép kit/scenes/${from} → ${rel(dst)}`);

  if (!opt['no-add']) {
    const key = json.timeline ? 'timeline' : json.scenes ? 'scenes' : 'timeline';
    let items = (json[key] || []).filter((it) => !it._placeholder);
    const sceneRef = `scenes/${id}/scene.js`;
    if (!items.some((it) => it.scene === sceneRef)) items.push({ id, scene: sceneRef });
    json[key] = items;
    fs.writeFileSync(pfile, JSON.stringify(json, null, 2) + '\n');
    say(`Đã thêm cảnh "${id}" vào cuối timeline của ${rel(pfile)} (${items.length} cảnh).`);
  }
  say(`Sửa nội dung cảnh ở ${rel(path.join(dst, fs.existsSync(path.join(dst, 'scene.data.js')) ? 'scene.data.js' : 'scene.js'))}; chuyển cảnh ("transition": "dissolve" | "dip") ghi trong project.json.`);
  say(`Xem trước riêng cảnh: node kit/tools/build.mjs ${proj} --only ${id} --draft`);
});
