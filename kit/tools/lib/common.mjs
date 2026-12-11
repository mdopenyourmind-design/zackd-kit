// common.mjs — đường dẫn, tham số dòng lệnh, thông báo tiếng Việt, dự án, dấu vân tay mã nguồn.
// Mọi công cụ M3 dùng chung. Chỉ dùng module có sẵn của node.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { sceneGraphFiles } from './deps.mjs';

export const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // kit/tools
export const KIT = path.dirname(TOOLS);                                                  // kit/
export const ROOT = path.dirname(KIT);                                                   // gốc dự án (phục vụ tĩnh)
export const PROJECTS = path.join(ROOT, 'projects');
export const FPS = 60, BASE_W = 1080, BASE_H = 1920;
export const DEFAULT_PORT = 8850;
export const FORBIDDEN_PORTS = [8765, 8795, 8796, 8797, 8798, 8799];

// ---------------- thông báo ----------------
export class UserError extends Error {
  constructor(msg, hint = '', code = 1) { super(msg); this.hint = hint; this.code = code; }
}
// đầu ra bị đóng (vd. lệnh | head) không được làm sập công cụ giữa chừng
for (const s of [process.stdout, process.stderr]) s.on?.('error', () => {});
export const say = (...a) => console.log(...a);
export const warn = (s) => console.log(`CẢNH BÁO: ${s}`);
export function printError(e) {
  if (e instanceof UserError) {
    console.error(`\nLỖI: ${e.message}`);
    if (e.hint) console.error(`→ Cách sửa: ${e.hint}`);
  } else {
    console.error(`\nLỖI không lường trước: ${e?.stack || e}`);
    console.error('→ Cách sửa: chạy lại lệnh; nếu vẫn lỗi, gửi toàn bộ thông báo trên cho người viết kit.');
  }
}
// Chạy hàm main, in lỗi tiếng Việt, đặt mã thoát.
export async function runMain(main) {
  try { const code = await main(); process.exitCode = typeof code === 'number' ? code : 0; }
  catch (e) { printError(e); process.exitCode = e instanceof UserError ? e.code || 1 : 1; }
}

// số kiểu Việt: dấu phẩy thập phân
export const num = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');
export function dur(sec) {
  if (!Number.isFinite(sec)) return '—';
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} giờ ${String(m).padStart(2, '0')} phút`;
  if (m) return `${m} phút ${String(s).padStart(2, '0')} giây`;
  return `${s} giây`;
}
export const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
export const posix = (p) => p.split(path.sep).join('/');

// ---------------- tham số ----------------
// parseArgs(argv, { bool: [...], value: [...] }) → { pos, opt }. Tham số lạ → lỗi có hướng dẫn.
export function parseArgs(argv, { bool = [], value = [], tool = '' } = {}) {
  const pos = [], opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const eq = a.indexOf('=');
    const k = a.slice(2, eq > 0 ? eq : undefined);
    // --angle vulkan|d3d11: chung cho mọi công cụ → biến môi trường KIT_ANGLE (công cụ con do build.mjs mở thừa hưởng)
    if (k === 'angle' && !value.includes(k)) {
      const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (!v || !/^(vulkan|d3d11|d3d11on12|gl)$/i.test(v)) throw new UserError(`Tham số --angle cần vulkan hoặc d3d11 (nhận "${v ?? ''}").`, 'Ví dụ: --angle vulkan (mặc định) hoặc --angle d3d11');
      process.env.KIT_ANGLE = v.toLowerCase(); continue;
    }
    if (bool.includes(k)) { opt[k] = eq > 0 ? !/^(0|false|no)$/i.test(a.slice(eq + 1)) : true; continue; }
    if (value.includes(k)) {
      const v = eq > 0 ? a.slice(eq + 1) : argv[++i];
      if (v === undefined) throw new UserError(`Tham số --${k} cần một giá trị.`, `Ví dụ: --${k} 2`);
      opt[k] = v; continue;
    }
    throw new UserError(`Tham số không biết: ${a}`, `Các tham số của ${tool || 'công cụ này'}: ${[...value.map((x) => `--${x} <giá trị>`), ...bool.map((x) => `--${x}`)].join(', ')}. Xem kit/tools/README.md`);
  }
  return { pos, opt };
}
export function numOpt(opt, k, def, { min = -Infinity, max = Infinity, int = false } = {}) {
  if (opt[k] === undefined) return def;
  const v = Number(String(opt[k]).replace(',', '.'));
  if (!Number.isFinite(v) || v < min || v > max || (int && !Number.isInteger(v))) throw new UserError(`Giá trị --${k} "${opt[k]}" không hợp lệ.`, `Dùng ${int ? 'số nguyên' : 'số'} trong khoảng ${min}…${max}.`);
  return v;
}
export function portOpt(opt) {
  const p = numOpt(opt, 'port', DEFAULT_PORT, { min: 1024, max: 65535, int: true });
  if (FORBIDDEN_PORTS.includes(p)) throw new UserError(`Cổng ${p} bị cấm cho công cụ này (8765 và 8795–8799 dành cho việc khác).`, `Dùng cổng khác, ví dụ --port ${DEFAULT_PORT} hoặc --port 8851.`);
  return p;
}
export function scaleOpt(opt) {
  const s = numOpt(opt, 'scale', 1, { min: 1, max: 2, int: true });
  return s;
}

// ---------------- dự án ----------------
export const NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;
export function checkName(n, what = 'tên') {
  if (!n || !NAME_RE.test(n)) throw new UserError(`${what} "${n ?? ''}" không hợp lệ.`, 'Chỉ dùng chữ không dấu, số, gạch dưới, gạch ngang (ví dụ: video_01, canh_mo_dau).');
}

// resolveProject(name, { only }) → mô tả dự án + (nếu --only) project.json phái sinh chỉ chứa một cảnh.
export function resolveProject(name, { only = null, needJson = true } = {}) {
  if (!name) throw new UserError('Thiếu tên dự án.', 'Ví dụ: node kit/tools/build.mjs _selftest   (dự án nằm ở projects/<tên>/project.json)');
  checkName(name, 'Tên dự án');
  const dir = path.join(PROJECTS, name), file = path.join(dir, 'project.json');
  if (needJson && !fs.existsSync(file)) throw new UserError(`Không thấy ${rel(file)}.`, `Tạo dự án bằng: node kit/tools/new_project.mjs ${name}`);
  let json = null;
  if (needJson) {
    try { json = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { throw new UserError(`project.json của "${name}" không đọc được: ${e.message}`, 'Sửa lỗi cú pháp JSON (dấu phẩy thừa, thiếu ngoặc…) trong file đó.'); }
    const items = json.timeline || json.scenes;
    if (!Array.isArray(items) || !items.length) throw new UserError(`project.json của "${name}" chưa có cảnh nào.`, 'Thêm cảnh: node kit/tools/new_scene.mjs ' + name + ' <id> --from _template');
  }
  const p = { name, dir, file, json, outDir: path.join(dir, 'out'), workDir: path.join(dir, '_work'), only: null, pageProject: file, tag: name };
  if (only) {
    checkName(only, 'Id cảnh');
    const items = json.timeline || json.scenes;
    const idx = items.findIndex((it, i) => String(it.id ?? '') === only) ;
    const idx2 = idx >= 0 ? idx : items.findIndex((it) => String(it.scene) === only);
    if (idx2 < 0) throw new UserError(`Không có cảnh id "${only}" trong ${rel(file)}.`, `Các id đang có: ${items.map((it) => it.id ?? it.scene).join(', ')}`);
    const it = { ...items[idx2] };
    const odir = path.join(p.workDir, `only_${only}`);
    fs.mkdirSync(odir, { recursive: true });
    const s = String(it.scene);
    if (s.endsWith('.js') || s.includes('/')) it.scene = posix(path.relative(odir, path.resolve(dir, s)));
    delete it.start; delete it.transition;
    const derived = { ...json, name: `${name}:${only}`, timeline: [it] }; delete derived.scenes;
    const ofile = path.join(odir, 'project.json');
    fs.writeFileSync(ofile, JSON.stringify(derived, null, 2));
    Object.assign(p, { only, pageProject: ofile, tag: `${name}_${only}` });
  }
  return p;
}

// URL trang của kit cho một project.json (server phục vụ ROOT).
export function pageURL(port, projectFile, { scale = 1, extra = '' } = {}) {
  const r = posix(path.relative(KIT, projectFile));
  return `http://127.0.0.1:${port}/kit/index.html?project=${encodeURIComponent(r)}&render=1&scale=${scale}${extra ? '&' + extra : ''}`;
}

// thư mục khung PNG của một lần chụp
export function framesDir(p, { scale = 1, every = 1 } = {}) {
  let n = 'frames';
  if (p.only) n += `_only-${p.only}`;
  if (scale !== 1) n += `_s${scale}`;
  if (every > 1) n += `_e${every}`;
  return path.join(p.workDir, n);
}
export const frameName = (i) => `frame_${String(i).padStart(6, '0')}.png`;
export function outVideo(p, { W, H, draft = false }) {
  return path.join(p.outDir, `${p.tag}_${W}x${H}_${FPS}${draft ? '_draft' : ''}.mp4`);
}

// ---------------- báo cáo JSON cho build ----------------
export function writeReport(p, tool, data) {
  const d = path.join(p.workDir, 'reports'); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, `${tool}${p.only ? '_' + p.only : ''}.json`), JSON.stringify({ tool, time: new Date().toISOString(), ...data }, null, 2));
}
export function readReport(p, tool) {
  try { return JSON.parse(fs.readFileSync(path.join(p.workDir, 'reports', `${tool}${p.only ? '_' + p.only : ''}.json`), 'utf8')); } catch { return null; }
}

// ---------------- dấu vân tay mã nguồn (khung cũ còn đúng không?) ----------------
function walk(dir, skip, out) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  list.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of list) {
    const f = path.join(dir, e.name);
    if (skip(f, e)) continue;
    if (e.isDirectory()) walk(f, skip, out);
    else if (e.isFile()) { const st = fs.statSync(f); out.push(`${posix(path.relative(ROOT, f))}|${st.size}|${Math.round(st.mtimeMs)}`); }
  }
}
export function fingerprintLines(p, extra = {}) {
  const lines = [];
  // bỏ: vendor (cố định), tools (không ảnh hưởng hình), thumbs (module ảnh bìa — trang phim không nạp; 2026-12-08),
  // thư mục tạm _tmp* của các module, file/thư mục ẩn;
  // kit/scenes chỉ tính các cảnh kit mà dự án dùng (cảnh khác đổi không làm khung cũ mất hiệu lực)
  const kitSkip = (f, e) => { const b = e.name; if (b.startsWith('.') || b === 'node_modules') return true; return path.dirname(f) === KIT && (b === 'vendor' || b === 'tools' || b === 'scenes' || b === 'thumbs' || b.startsWith('_tmp')); };
  walk(KIT, kitSkip, lines);
  const items = p.json?.timeline || p.json?.scenes || [];
  for (const id of [...new Set(items.map((it) => String(it.scene)).filter((s) => !s.endsWith('.js') && !s.includes('/')))].sort())
    walk(path.join(KIT, 'scenes', id), (f, e) => e.name.startsWith('.'), lines);
  const cacheDir = path.join(p.dir, '_cache');
  walk(p.dir, (f, e) => f === p.outDir || f === p.workDir || f === cacheDir || e.name.startsWith('.'), lines);
  // cảnh khai bằng đường dẫn .js (vd. "../../kit/scenes/_liquidtest/sea.js") và module chúng import: trước đây KHÔNG vào vân tay
  // (sửa sea.js mà khung cũ vẫn được dùng). Nay theo đồ thị import (lib/deps.mjs), cả thư mục kit/scenes/<d> của file gặp.
  const have = new Set(lines.map((l) => l.split('|')[0]));
  for (const s of [...new Set(items.map((it) => String(it.scene)))].sort()) {
    for (const f of sceneGraphFiles(s, p.dir)) {
      const r = posix(path.relative(ROOT, f));
      if (have.has(r)) continue; have.add(r);
      let st = null; try { st = fs.statSync(f); } catch {}
      lines.push(st ? `${r}|${st.size}|${Math.round(st.mtimeMs)}` : `${r}|thiếu`);
    }
  }
  if (p.only) lines.push('only|' + crypto.createHash('sha256').update(fs.readFileSync(p.pageProject, 'utf8')).digest('hex').slice(0, 16));
  lines.push('opts|' + JSON.stringify(extra));
  return lines;
}
export function fingerprint(p, extra = {}) {
  return crypto.createHash('sha256').update(fingerprintLines(p, extra).join('\n')).digest('hex').slice(0, 24);
}
// so hai danh sách dòng vân tay → tên file đã đổi / thêm / bớt
export function fingerprintDiff(oldLines = [], newLines = []) {
  const key = (l) => l.split('|')[0];
  const a = new Map(oldLines.map((l) => [key(l), l])), b = new Map(newLines.map((l) => [key(l), l]));
  const out = [];
  for (const [k, l] of b) if (!a.has(k)) out.push(`+ ${k}`); else if (a.get(k) !== l) out.push(`~ ${k}`);
  for (const k of a.keys()) if (!b.has(k)) out.push(`- ${k}`);
  return out;
}

// xóa thư mục có thử lại (Windows hay khóa file vài trăm ms sau khi tiến trình thoát)
export async function rmrf(d, tries = 10) {
  for (let i = 0; i < tries; i++) {
    try { fs.rmSync(d, { recursive: true, force: true }); return true; }
    catch { await new Promise((r) => setTimeout(r, 300 + i * 200)); }
  }
  return !fs.existsSync(d);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
