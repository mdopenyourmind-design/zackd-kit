// deps.mjs — đồ thị phụ thuộc file JS của trang kit (cho dấu vân tay khung và bộ nhớ đệm theo shot).
// Không import common.mjs (common.mjs import file này) — tự tính đường dẫn gốc.
//
// jsGraph(entries) → mọi file .js/.mjs/.json nạp được từ các file vào: import tĩnh (import … from '…', import '…',
//   export … from '…') và import('…') với chuỗi cố định, đệ quy. Đặc tả trần ('three', 'three/addons/…') đổi qua importmap
//   của kit/index.html (đúng như trình duyệt). Còn theo: new URL('<chuỗi>', import.meta.url) (file; thư mục thì bỏ) và mọi chuỗi
//   cố định dạng './x.js' / '../x.mjs' trong mã (đường dẫn mã gán vào biến rồi mới nạp).
//   Gặp file trong kit/scenes/<d>/ → lấy MỌI file KHÔNG PHẢI MÃ của thư mục <d> (asset nạp theo đường dẫn ghép lúc chạy:
//   ảnh, HDRI, GLB, JSON, shader…; trừ *.md). File MÃ khác trong <d> (cảnh của shot khác, tools/, thumbs/) KHÔNG lấy — sửa
//   cảnh của shot A không làm shot B cùng thư mục mất đệm (2026-12-08; trước đó lấy cả thư mục → sửa 1 file cảnh splinters làm
//   cả 13 shot chụp lại). Ngoại lệ an toàn: một file đồ thị trong <d> có import(<biểu thức không phải chuỗi cố định>), Worker
//   hoặc importScripts → không biết nó nạp file nào → lấy CẢ thư mục <d> như cũ. Thừa thì chụp lại thừa.
// pageRoots(pluginList) → file vào của trang: module trong kit/index.html (+ core/engine.js) và các plugin (như engine.installPlugins).
// sceneGraphFiles(sceneRef, baseDir) → jsGraph của file cảnh (id → kit/scenes/<id>/scene.js; đường dẫn → tính từ baseDir).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KIT = path.dirname(TOOLS), ROOT = path.dirname(KIT), SCENES = path.join(KIT, 'scenes');
const INDEX = path.join(KIT, 'index.html');

export function sceneModuleFile(sceneRef, baseDir) {
  const s = String(sceneRef);
  if (s.endsWith('.js') || s.includes('/')) return path.resolve(baseDir, s);
  return path.join(SCENES, s, 'scene.js');
}

let imap = null;
export function importMap() {
  if (imap) return imap;
  imap = {};
  try {
    const html = fs.readFileSync(INDEX, 'utf8');
    const m = html.match(/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/i);
    if (m) imap = JSON.parse(m[1]).imports || {};
  } catch {}
  return imap;
}
function mapBare(sp) {
  const im = importMap();
  if (im[sp]) return path.resolve(KIT, im[sp]);
  let best = null;
  for (const k of Object.keys(im)) if (k.endsWith('/') && sp.startsWith(k) && (!best || k.length > best.length)) best = k;
  return best ? path.resolve(KIT, im[best] + sp.slice(best.length)) : null;
}

const RE_STATIC = /(?:^|[^\w$.])(?:import|export)\s*(?:[\w$*{}\s,]*?\s*from\s*)?['"]([^'"\n]+)['"]/g;
const RE_DYNAMIC = /import\s*\(\s*(?:['"]([^'"\n]+)['"]|`([^`$\n]+)`)\s*[,)]/g;
const RE_CODE_PATH = /(['"`])(\.{1,2}\/[^'"`$\n]*\.m?js)\1/g;                          // chuỗi './x.js' bất kỳ trong mã
const RE_META_URL = /new\s+URL\s*\(\s*(['"`])([^'"`$\n]+)\1\s*,\s*import\.meta\.url\s*\)/g;   // new URL('./a.hdr', import.meta.url)
const CODE_RE = /\.(m?js|cjs|jsx|tsx?|html?)$/i, DOC_RE = /\.md$/i;
function specifiers(src) {
  const out = new Set();
  for (const re of [RE_STATIC, RE_DYNAMIC, RE_CODE_PATH, RE_META_URL]) { re.lastIndex = 0; let m; while ((m = re.exec(src))) out.add(m[2] ?? m[1]); }
  return [...out];
}
// import(<không phải chuỗi cố định>) / Worker / importScripts: đích tính lúc chạy, không theo được bằng đọc mã
function runtimeLoads(src) {
  const re = /(?:^|[^\w$.])import\s*\(/g; let m;
  while ((m = re.exec(src))) {
    if (!/^\s*(?:(['"])[^'"\n]+\1|`[^`$\n]+`)\s*[,)]/.test(src.slice(re.lastIndex, re.lastIndex + 400))) return true;
  }
  return /\bnew\s+(?:Shared)?Worker\s*\(|\bimportScripts\s*\(/.test(src);
}

function walkDir(dir, out, keep = null) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walkDir(f, out, keep); else if (e.isFile() && (!keep || keep(f))) out.add(f);
  }
}
function sceneDirOf(f) {
  const r = path.relative(SCENES, f);
  if (!r || r.startsWith('..') || path.isAbsolute(r)) return null;
  const d = r.split(path.sep)[0];
  return d && d !== r ? path.join(SCENES, d) : null;
}

export function jsGraph(entries) {
  const files = new Set(), dirs = new Set(), wholeDirs = new Set(), seen = new Set(), stack = [...entries];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue; seen.add(f);
    let st = null; try { st = fs.statSync(f); } catch {}
    // thư mục (new URL('../', import.meta.url) = KIT_ROOT, './fonts/'): không đi — asset trong đó đã tính ở chỗ khác
    // (file không phải mã của kit/** và của thư mục cảnh); mã nạp từ thư mục theo tên ghép = import động → cả thư mục cảnh
    if (st?.isDirectory()) continue;
    const sd = sceneDirOf(f); if (sd) dirs.add(sd);
    files.add(f);                                                                            // thiếu file: vẫn ghi (vân tay đổi khi file xuất hiện)
    if (!st || !/\.(m?js|html?)$/i.test(f)) continue;
    let src; try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    if (sd && runtimeLoads(src)) wholeDirs.add(sd);
    for (const sp0 of specifiers(src)) {
      const sp = sp0.split(/[?#]/)[0];
      let t;
      if (sp.startsWith('./') || sp.startsWith('../')) t = path.resolve(path.dirname(f), sp);
      else if (sp.startsWith('/')) t = path.join(ROOT, sp);
      else if (/^[a-z][a-z0-9+.-]*:/i.test(sp)) continue;          // URL tuyệt đối: ngoài phạm vi
      else t = mapBare(sp);                                         // 'three', 'three/addons/…' → kit/vendor qua importmap
      if (!t) continue;
      stack.push(t);
    }
  }
  // thư mục cảnh: mọi file không phải mã (asset); cả thư mục khi có nạp động không theo được
  for (const d of dirs) walkDir(d, files, wholeDirs.has(d) ? null : (f) => !CODE_RE.test(f) && !DOC_RE.test(f));
  return [...files].sort();
}

export function pageRoots(plugins = []) {
  const roots = [INDEX, path.join(KIT, 'core', 'engine.js')];
  let html = ''; try { html = fs.readFileSync(INDEX, 'utf8'); } catch {}
  const m = html.match(/<script[^>]*id=["']kit-plugins["'][^>]*>([\s\S]*?)<\/script>/i);
  let list = []; try { list = JSON.parse(m?.[1] || '[]'); } catch {}
  for (const p of [...list, ...plugins]) if (p) roots.push(path.resolve(KIT, String(p).replace(/^kit:/, '')));
  return roots;
}

export function sceneGraphFiles(sceneRef, baseDir) { return jsGraph([sceneModuleFile(sceneRef, baseDir)]); }
