// lint.mjs — cấm nguồn ngẫu nhiên / đồng hồ trong cảnh của dự án, cảnh kit mà dự án dùng, plugin của dự án và kit/core.
import fs from 'fs';
import path from 'path';
import { KIT, posix, rel } from './common.mjs';

export const BANNED = /\b(Math\s*\.\s*random|Date\s*\.\s*now|performance\s*\.\s*now)\b/g;

// Bỏ chú thích // và /* */ (giữ nguyên số dòng), không đụng vào chuỗi.
export function stripComments(src) {
  let out = '', i = 0, q = null;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (q) {
      out += c;
      if (c === '\\' && i + 1 < n) { out += d; i += 2; continue; }
      if (c === q) q = null;
      i++; continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; out += c; i++; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2), j = e < 0 ? n : e + 2; out += src.slice(i, j).replace(/[^\n]/g, ' '); i = j; continue; }
    out += c; i++;
  }
  return out;
}

function jsFiles(dir, skip = () => false, out = []) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const f = path.join(dir, e.name);
    if (skip(f)) continue;
    if (e.isDirectory()) jsFiles(f, skip, out);
    else if (/\.(m?js)$/i.test(e.name)) out.push(f);
  }
  return out;
}

// Danh sách file cần lint cho một dự án (đã resolveProject).
export function lintTargets(p) {
  const set = new Set();
  for (const f of jsFiles(p.dir, (f) => f === p.outDir || f === p.workDir)) set.add(f);
  for (const f of jsFiles(path.join(KIT, 'core'))) set.add(f);
  const items = p.json.timeline || p.json.scenes || [];
  for (const it of items) {
    const s = String(it.scene);
    if (s.endsWith('.js') || s.includes('/')) {
      const abs = path.resolve(p.dir, s);
      for (const f of jsFiles(path.dirname(abs))) set.add(f);
    } else for (const f of jsFiles(path.join(KIT, 'scenes', s))) set.add(f);
  }
  for (const pl of p.json.plugins || []) { const abs = path.resolve(KIT, String(pl).replace(/^kit:/, '')); if (fs.existsSync(abs)) set.add(abs); }
  return [...set].sort();
}

export function lintFiles(files) {
  const hits = [];
  for (const f of files) {
    const lines = stripComments(fs.readFileSync(f, 'utf8')).split('\n');
    lines.forEach((ln, i) => { for (const m of ln.matchAll(BANNED)) hits.push({ file: rel(f), line: i + 1, what: m[1].replace(/\s+/g, ''), text: ln.trim().slice(0, 120) }); });
  }
  return hits;
}
export { posix };
