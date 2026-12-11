#!/usr/bin/env node
// kiem_tra_tai_lieu.mjs — KIỂM ĐƯỜNG DẪN TRONG TÀI LIỆU (M16). Chỉ đọc, không sửa file nào, không mở trình duyệt.
//
//   node kit/tools/kiem_tra_tai_lieu.mjs [--json] [--only <tiền tố đường dẫn, ví dụ kit/docs>]
//
// Quét mọi .md trong kit/ (trừ kit/vendor) và các .md ở gốc ROOT. Với mỗi dòng, lấy:
//   - nội dung trong `…` trông như đường dẫn (có / hoặc \, hoặc có đuôi file), lệnh `node <file>.mjs`;
//   - chữ thường (ngoài `…`) có đuôi .md / .mjs, hoặc có dấu / và đuôi .js / .json / .html;
//   - đích của link Markdown [chữ](đích).
// Rồi tìm file / thư mục đó theo: thư mục của file .md, ROOT, kit/, kit/tools/, thư mục một dự án ("../../kit/…"),
// thư mục một cảnh ("../../fx/…"), kit/assets/ ("hdri/…"); "three/addons/…" → kit/vendor/three/addons/…;
// tên trơn (không có /) thì tìm theo tên ở mọi nơi trong ROOT.
// Bỏ qua (không phải đường dẫn): tên mẫu có < > { } [ ] * … $ | ? ( ) = % ° · hoặc dấu nháy, URL, cờ "--x", mẫu regex "\s",
// phân số / đơn vị ("9/16", "m/s", "dur/2"), danh sách tên nối bằng "/" mà đoạn đầu không phải thư mục nào ("t0/t1", "setup/update"),
// tên ví dụ một chữ cái ("x/a.png"), đầu ra sinh lúc chạy (bảng SINH_RA, thư mục out/ _work/ frames/ tmp/).
//
// Ba nhóm kết quả:
//   KHÔNG TỒN TẠI — đoạn đầu là thư mục có thật trong ROOT nhưng file / thư mục được nhắc không có (nhiều khả năng link hỏng);
//   CẢNH BÁO tên không thấy — tên trơn, hoặc đoạn đầu không có ở đâu trong ROOT (thường là file của kit khác, hoặc tên chưa tạo);
//   CẢNH BÁO ngoài ROOT — đường dẫn tuyệt đối D:\…, C:\…, ~/… không thấy trên máy này.
// Mã thoát: 0 không có mục KHÔNG TỒN TẠI · 1 có (danh sách in ra để người chủ file tự sửa). Hai nhóm cảnh báo không làm đổi mã thoát.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.dirname(TOOLS), ROOT = path.dirname(KIT);
const SKIP_DIRS = new Set(['node_modules', '.git', 'frames', '_work', 'tmp', 'frames_new', 'fps_samples', 'vendor_src']);
const EXT = 'md|mjs|js|json|html|txt|png|jpg|jpeg|webp|hdr|exr|wav|mp3|ogg|mp4|mov|srt|csv|glb|gltf|bin|otf|ttf|woff2?|bat|ps1|py|tgz|zip|blend';
const EXT_RE = new RegExp(`\\.(${EXT})$`, 'i');
// tên file do công cụ sinh ra lúc chạy (báo cáo, đầu ra) — nhắc tới trong tài liệu nhưng không phải lúc nào cũng có
const SINH_RA = new Set(['voice.json', 'lines.txt', 'capture.json', 'backend.json', 'qa_physics.json', 'qa_motion.json', 'qa_facts.json',
  'qa_rhythm.json', 'mix.wav', 'mix.json', 'music.wav', 'sfx.wav', 'voice.wav', 'sfx_catalog.txt', 'determinism.json', 'qa_frame.json', 'qa_safe.json', 'lint.json', 'encode.json', 'verify.json', 'color.json', 'sheet.json']);
const SINH_RA_DIR = new Set(['out', '_work', 'frames', 'tmp']);
const PLACEHOLDER = /[<>{}[\]*…$|?"'()=%°·τ]|\.\.\.|:\/\/|^-|^\.[a-z]+$|^\\[a-z]$|^\//i;

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const onlyIdx = argv.indexOf('--only'), only = onlyIdx >= 0 ? String(argv[onlyIdx + 1] || '').replace(/\\/g, '/') : null;
const unknown = argv.filter((a, i) => a.startsWith('--') && !['--json', '--only'].includes(a) && i !== onlyIdx + 1);
if (unknown.length) { console.error(`Tham số không biết: ${unknown.join(' ')}. Dùng: [--json] [--only <tiền tố>]`); process.exit(1); }

const posix = (p) => p.split(path.sep).join('/');
const relR = (p) => posix(path.relative(ROOT, p));
const exists = (p) => { try { fs.statSync(p); return true; } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// chỉ mục tên file / thư mục trong ROOT (bỏ thư mục khung tạm, _work…)
const byName = new Map();
function index(dir) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    const full = path.join(dir, e.name), k = e.name.toLowerCase();
    if (!byName.has(k)) byName.set(k, []); byName.get(k).push(full);
    if (e.isDirectory() && !SKIP_DIRS.has(e.name)) index(full);
  }
}
index(ROOT);

// file cần quét
const mdFiles = [];
(function walk(d) {
  let list; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
  for (const e of list) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) && !(d === KIT && e.name === 'vendor')) walk(f); }
    else if (e.name.toLowerCase().endsWith('.md')) mdFiles.push(f);
  }
})(KIT);
for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) if (e.isFile() && e.name.toLowerCase().endsWith('.md')) mdFiles.push(path.join(ROOT, e.name));
const scan = mdFiles.filter((f) => !only || relR(f).startsWith(only)).sort();

const pathLike = (t) => /[\\/]/.test(t) || EXT_RE.test(t);
function candidates(line) {
  const out = [];
  for (const m of line.matchAll(/`([^`\n]+)`/g)) {
    const s = m[1].trim();
    if (/^node\s/.test(s)) { for (const tok of s.split(/\s+/).slice(1)) if (!tok.startsWith('-') && (EXT_RE.test(tok) || /[\\/]/.test(tok))) out.push(tok); continue; }
    if (/^[A-Za-z]:[\\/]/.test(s)) { const mm = s.match(new RegExp(`^(.*?\\.(?:${EXT}))(?=$|[\\s,;)])`, 'i')); out.push(mm ? mm[1] : s); continue; }   // tuyệt đối, có thể có dấu cách
    if (/^ROOT[\\/]/.test(s)) { out.push(s); continue; }
    for (const part of s.split(/\s+·\s+|,\s+|\s+/)) if (part && pathLike(part)) out.push(part);
  }
  let plain = line.replace(/`[^`\n]*`/g, ' ');
  // đường dẫn tuyệt đối viết trơn (ngoài `…`), có thể chứa dấu cách: "D:\kit\KURZGESAGT STYLE\docs\QA.md" — lấy tới đuôi file đầu tiên
  const ABS = new RegExp(`[A-Za-z]:\\\\[^\`\\n;·\\[\\]()]*?\\.(?:${EXT})(?![A-Za-z0-9])`, 'g');
  for (const m of plain.matchAll(ABS)) out.push(m[0]);
  plain = plain.replace(ABS, ' ');
  // thư mục tuyệt đối viết trơn có dấu cách, không đuôi file ("D:\kit\BUILD BASE\10_html-film-kit\agents\"): bỏ khỏi dòng để mảnh của nó không bị bắt nhầm
  plain = plain.replace(/[A-Za-z]:\\[^`\n;·[\]()]*\\/g, ' ');
  for (const m of plain.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) if (!/^(https?:|#|mailto:)/.test(m[1])) out.push(m[1].replace(/#.*$/, ''));
  const PLAIN = new RegExp(`(?<![\\p{L}\\p{N}_.\\/\\\\-])(?:[A-Za-z0-9_.\\-]+[\\\\/])+[A-Za-z0-9_\\-][A-Za-z0-9_.\\-]*\\.(?:md|mjs|js|json|html)\\b|(?<![\\p{L}\\p{N}_.\\/\\\\-])[A-Za-z0-9_\\-][A-Za-z0-9_.\\-]*\\.(?:md|mjs)\\b`, 'gu');
  for (const m of plain.replace(/https?:\/\/\S+/g, ' ').matchAll(PLAIN)) out.push(m[0]);
  return out;
}

const projBase = path.join(ROOT, 'projects', '_');   // "../../kit/…" viết từ thư mục một dự án
const sceneBase = path.join(KIT, 'scenes', '_');     // "../../fx/…" viết từ thư mục một cảnh
const BASES = (file) => [path.dirname(file), ROOT, KIT, TOOLS, projBase, sceneBase, path.join(KIT, 'assets')];

function resolveRef(raw, file) {
  let t = raw.trim().replace(/[),;:.]+$/, '').replace(/^["'(]+/, '');
  if (!t || PLACEHOLDER.test(t)) return { skip: true };
  if (/^ROOT[\\/]/.test(t)) t = path.join(ROOT, t.slice(5));
  const home = /^~[\\/]/.test(t);
  if (home) t = path.join(os.homedir(), t.slice(2));
  const dirRef = /[\\/]$/.test(t);
  t = t.replace(/[\\/]+$/, '');
  if (!t) return { skip: true };
  if (/^[A-Za-z]:[\\/]/.test(t)) {
    const inside = posix(path.resolve(t)).toLowerCase().startsWith(posix(ROOT).toLowerCase());
    return exists(t) ? { ok: true } : { ok: false, t: raw.trim(), outside: !inside };
  }
  const tt = t.replace(/\\/g, '/');
  if (SINH_RA.has(path.basename(tt).toLowerCase()) || /^_[a-z]+\.mp4$/i.test(tt)) return { skip: true };   // _audio.mp4: hậu tố file xuất
  if (/^three\/addons\//.test(tt)) return exists(path.join(KIT, 'vendor', 'three', 'addons', tt.slice('three/addons/'.length))) ? { ok: true } : { ok: false, t: raw.trim() };
  const segs = tt.split('/').filter(Boolean);
  if (segs.some((x) => SINH_RA_DIR.has(x))) return { skip: true };                                       // đầu ra sinh lúc chạy
  if (segs.some((x) => /^[a-z]$/i.test(x) || /^[a-z]\.[a-z0-9]+$/i.test(x))) return { skip: true };      // tên ví dụ "x/a.png"
  if (segs.slice(1).some((x) => /^\d+$/.test(x)) || /^\d+$/.test(segs[0]) && segs.length > 1) return { skip: true };   // "9/16", "ref_t05/15/25.png"
  if (segs.length === 1) {
    if (!EXT_RE.test(tt) && !dirRef) return { skip: true };   // một chữ trơn không đuôi (tên lệnh, tên khóa…) — không phải đường dẫn
    return byName.has(tt.toLowerCase()) ? { ok: true } : { ok: false, t: raw.trim(), loose: true };
  }
  for (const b of BASES(file)) if (exists(path.resolve(b, tt))) return { ok: true };
  const head = segs[0];
  const headKnown = head === '..' || head === '.' || BASES(file).some((b) => isDir(path.resolve(b, head))) || (byName.get(head.toLowerCase()) || []).some(isDir);
  if (!headKnown && !EXT_RE.test(tt) && !dirRef) return { skip: true };    // "dAzim/dElev", "t0/t1": không phải đường dẫn
  return { ok: false, t: raw.trim(), loose: !headKnown };
}

const missing = [], loose = [], outside = [];
let refs = 0;
for (const f of scan) {
  const lines = fs.readFileSync(f, 'utf8').replace(/\r/g, '').split('\n');
  const seen = new Set();
  lines.forEach((line, i) => {
    for (const c of candidates(line)) {
      const key = c.trim(); if (seen.has(key)) continue; seen.add(key);
      const r = resolveRef(c, f);
      if (r.skip) continue;
      refs++;
      if (r.ok) continue;
      (r.outside ? outside : r.loose ? loose : missing).push({ file: relR(f), line: i + 1, ref: r.t });
    }
  });
}

if (asJson) {
  console.log(JSON.stringify({ ok: missing.length === 0, files: scan.length, refs, missing, loose, outside }, null, 2));
} else {
  console.log(`KIỂM ĐƯỜNG DẪN TRONG TÀI LIỆU — ${scan.length} file .md, ${refs} đường dẫn được nhắc${only ? ` (chỉ ${only})` : ''}`);
  const group = (arr) => { const m = new Map(); for (const x of arr) { if (!m.has(x.file)) m.set(x.file, []); m.get(x.file).push(x); } return m; };
  const show = (title, arr) => {
    if (!arr.length) return;
    console.log(`\n${title} (${arr.length}):`);
    for (const [file, xs] of group(arr)) { console.log(`  ${file}`); for (const x of xs) console.log(`    dòng ${x.line}: ${x.ref}`); }
  };
  show('KHÔNG TỒN TẠI — thư mục đầu có thật trong ROOT nhưng thứ được nhắc không có', missing);
  show('CẢNH BÁO — tên không thấy ở đâu trong ROOT (file của kit khác, hoặc chưa tạo)', loose);
  show('CẢNH BÁO — đường dẫn tuyệt đối ra ngoài ROOT không thấy trên máy này', outside);
  console.log(`\n${missing.length ? 'CÓ THIẾU' : 'ĐỦ'} — ${missing.length} không tồn tại · ${loose.length} tên không thấy · ${outside.length} ngoài ROOT. Công cụ chỉ liệt kê; chủ của từng file tự sửa.`);
}
process.exit(missing.length ? 1 : 0);

// Nguồn ý tưởng: D:\kit\KURZGESAGT STYLE\10_KICH_BAN\tools\kiem_tra_kit.mjs §4 — "tài liệu nhắc file không có" là lỗi hay gặp khi nhiều agent cùng viết;
// viết lại từ đầu cho cấu trúc kit Zack D.
