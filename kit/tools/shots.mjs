#!/usr/bin/env node
// shots.mjs — BỘ NHỚ ĐỆM THEO SHOT: mỗi shot của timeline được chụp + mã hoá thành MỘT đoạn MP4 riêng trong
//   projects/<dự án>/_cache/<cấu hình>/<idShot>_<hash>.mp4, rồi các đoạn được ghép bằng ffmpeg concat stream-copy (không mã hoá lại).
//   Sửa 1 shot → chỉ shot đó (và shot có chuyển cảnh hoà hình dùng nó) bị chụp lại.
//   node kit/tools/shots.mjs <dự án> --port 8965 [--scale 2] [--every N] [--crf 16] [--nvenc] [--fresh] [--keep-frames]
//        [--qa [--no-probe]] [--plan] [--no-join | --join]
// build.mjs gọi: … --no-join (chụp/mã hoá các đoạn thiếu) rồi … --join (ghép). Chạy tay không cờ = làm cả hai.
// --plan: chỉ in shot nào dùng lại / phải chụp (không mở Chrome). --fresh: bỏ qua đệm, chụp lại mọi shot (ghi đè đệm).
// Từ 2026-12-08 MẶC ĐỊNH KHÔNG KIỂM: đoạn dùng lại chỉ theo hash (không mở Chrome vẽ lại khung mẫu), đoạn mới chỉ kiểm sản xuất
//   (đủ khung, đúng khổ — ffprobe đếm gói), không đo PSNR. --qa: bật lại lưới khung mẫu + PSNR đoạn mới (build.mjs --qa truyền xuống);
//   --qa --no-probe: bỏ riêng khung mẫu. Cảnh ném lỗi khi vẽ → dừng, in tên shot + khung + giây.
//
// Cách chia đoạn và hash (chi tiết: kit/tools/README.md, mục "Bộ nhớ đệm theo shot"):
//   - khung i (toàn phim) thuộc đoạn của cảnh timeline.at(i/60).index — đúng hàm lõi dùng khi vẽ (import kit/core/timeline.js),
//     nên đoạn hoà hình (dissolve) nằm trọn trong đoạn của shot SAU; shot trước được tính vào hash của đoạn đó (deps).
//   - hash = phiên bản đệm + cấu hình mã hoá + Chrome/ANGLE + khoảng khung + phần chung của project.json (mọi khoá trừ timeline,
//     note, qa) + khung xương timeline (id, scene, start, dur, offset, transition, params.text của MỌI shot) + toàn văn mục
//     timeline của các shot có mặt trong đoạn + nội dung (sha1) của: file JS trang nạp theo ĐỒ THỊ IMPORT (index.html, lõi,
//     plugin của dự án, file cảnh của các shot trong đoạn — lib/deps.mjs, importmap cho 'three'; của thư mục kit/scenes/<d> chỉ
//     lấy thêm file KHÔNG PHẢI MÃ, trừ khi có import động không theo được → cả thư mục)
//     + MỌI file không phải JS trong kit/** trừ tools, docs, audio, scenes, thumbs, *.md (asset, font, dữ liệu) + tools/lib/chrome.mjs,
//     session.mjs + file dự án (trừ out/_work/_cache mọi cấp, dự án con, âm thanh, thumbs.json, facts.json) + file voice của khối text
//     + khối `text: {…}` / `preset:` trong file cảnh của MỌI shot (text.js đọc config.text của mọi shot).
//   - lưới an toàn (chỉ --qa): trước khi dùng lại một đoạn, mở trang và vẽ lại 3 khung mẫu (đầu, giữa, cuối), so SHA-256 điểm ảnh với lúc
//     tạo; khác (hoặc chuỗi GPU khác) → coi là cũ, chụp lại.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pathToFileURL } from 'url';
import { FPS, KIT, ROOT, TOOLS, UserError, dur, frameName, num, numOpt, outVideo, parseArgs, portOpt, posix, readReport, rel, resolveProject, rmrf, runMain, say, scaleOpt, warn, writeReport } from './lib/common.mjs';
import { jsGraph, pageRoots, sceneGraphFiles, sceneModuleFile } from './lib/deps.mjs';
import { openKit } from './lib/session.mjs';
import { encodePNG, pngComplete } from './lib/png.mjs';
import { run, probeVideo, psnrImageVsVideo } from './lib/ff.mjs';
import { angleBackend, findChrome } from './lib/chrome.mjs';

const CACHE_V = 'shotcache-1';
const KEEP = 2;                    // giữ tối đa 2 phiên bản mỗi shot trong một thư mục cấu hình
const MAX_PENDING = 4;
const AUDIO_EXT = /\.(wav|mp3|flac|ogg|m4a|aac|opus)$/i;
const TEMP_NAME = /(\.tmp|\.part|\.bak|\.log|~)$|\.tmp[-.]|\.part[-.]/i;
const ENTRY_RE = /^([A-Za-z0-9_-]+)_([0-9a-f]{16})\.(mp4|json|ref\.png)$/;

const sha = (s, alg = 'sha256') => crypto.createHash(alg).update(s).digest('hex');
function writeAtomic(f, data) { const t = `${f}.tmp-${process.pid}`; fs.writeFileSync(t, data); fs.renameSync(t, f); }
function readJSON(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
const safeName = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48) || 'shot';

// ---------------- băm nội dung file (nhớ theo size + mtime) ----------------
class FileHasher {
  constructor(file) { this.file = file; this.m = readJSON(file) || {}; this.dirty = false; this.bytes = 0; this.count = 0; }
  hash(abs) {
    const r = posix(path.relative(ROOT, abs));
    let st; try { st = fs.statSync(abs); } catch { return 'thiếu'; }
    const k = this.m[r], mt = Math.round(st.mtimeMs);
    if (k && k[0] === st.size && k[1] === mt) return k[2];
    const h = sha(fs.readFileSync(abs), 'sha1');
    this.m[r] = [st.size, mt, h]; this.dirty = true; this.bytes += st.size; this.count++;
    return h;
  }
  save() { if (this.dirty) { fs.mkdirSync(path.dirname(this.file), { recursive: true }); writeAtomic(this.file, JSON.stringify(this.m)); } }
}

function walkFiles(dir, skip, out) {
  let list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  list.sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const e of list) {
    const f = path.join(dir, e.name);
    if (skip(f, e)) continue;
    if (e.isDirectory()) walkFiles(f, skip, out); else if (e.isFile()) out.push(f);
  }
}
// kit/** ảnh hưởng điểm ảnh, phần chung mọi shot:
//   - file JS: chỉ những file trang thật sự nạp — đồ thị import từ index.html, core/engine.js và plugin (dự án + index.html).
//     Module kit không ai import (vd. thư mục đang làm dở của người khác) đổi thì KHÔNG làm đệm mất hiệu lực;
//   - file KHÁC JS (asset, font, HDRI, GLB, JSON dữ liệu, ảnh): lấy hết, trừ thư mục tools, docs, audio (công cụ tiếng chạy
//     trong node), scenes (tính theo đồ thị từng shot), *.md, file/thư mục ẩn, _tmp*, file tạm — vì đường dẫn asset hay ghép lúc chạy;
//   - 2 file công cụ quyết định cách Chrome vẽ (cờ Chrome, backend ANGLE).
function kitGlobalFiles(p) {
  const out = [];
  walkFiles(KIT, (f, e) => {
    const b = e.name;
    if (b.startsWith('.') || b === 'node_modules' || b.startsWith('_tmp')) return true;
    if (e.isDirectory()) return path.dirname(f) === KIT && ['tools', 'docs', 'audio', 'scenes', 'thumbs'].includes(b);   // thumbs: module ảnh bìa, trang phim không nạp
    return /\.(m?js|md)$/i.test(b) || TEMP_NAME.test(b);
  }, out);
  out.push(...jsGraph(pageRoots(p.json.plugins || [])));
  out.push(path.join(TOOLS, 'lib', 'chrome.mjs'), path.join(TOOLS, 'lib', 'session.mjs'));
  return [...new Set(out)];
}
// file dự án: lấy hết (cảnh có thể đọc dữ liệu dự án theo đường dẫn), trừ thứ chắc chắn không vào hình: out/_work/_cache ở MỌI
// cấp (thư mục làm việc của công cụ, vd. voice/_work, _assets/_work), thư mục con là dự án riêng (có project.json, vd. _assets),
// thumbs.json (ảnh bìa) và facts.json (sổ số liệu cho qa_facts) — trang phim không đọc hai file này.
function projectFiles(p) {
  const out = [];
  walkFiles(p.dir, (f, e) => {
    const b = e.name;
    if (b.startsWith('.')) return true;
    if (e.isDirectory()) return ['out', '_work', '_cache'].includes(b) || fs.existsSync(path.join(f, 'project.json'));
    return f === p.file || /^(audio|thumbs|facts)\.json$/i.test(b) || AUDIO_EXT.test(b) || /\.(md|srt)$/i.test(b) || TEMP_NAME.test(b);
  }, out);
  return out;
}
// kit/text/text.js đọc config.text của file cảnh MỌI shot (preset dùng trong phim) và chọn preset theo shot đang vẽ → khối
// `text: {…}` và `preset: …` viết trong file cảnh (không phải lõi kit — lõi đã băm chung) của bất kỳ shot nào được băm vào MỌI
// đoạn. Chỉ các khối đó, không phải cả file: sửa thân cảnh của shot A vẫn chỉ làm A chụp lại.
function sceneTextDecl(files) {
  const out = [];
  for (const f of [...files].sort()) {
    if (!/\.m?js$/i.test(f)) continue;
    const r = path.relative(KIT, f); if (!r.startsWith('..') && !r.startsWith('scenes' + path.sep)) continue;
    let src; try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const re = /\b(text|preset)\s*:\s*/g; let m;
    while ((m = re.exec(src))) {
      let i = re.lastIndex, s;
      if (src[i] === '{') { let d = 0, j = i; for (; j < src.length && j < i + 6000; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) break; } s = src.slice(i, j + 1); }
      else if (m[1] === 'preset') s = src.slice(i, i + 200).split('\n')[0];
      else continue;
      out.push(`${posix(path.relative(ROOT, f))}|${s.replace(/\s+/g, ' ')}`);
    }
  }
  return out;
}
function voiceFiles(p) {
  const v = p.json?.text?.voice; if (!v) return [];
  return [].concat(v).map((s) => (typeof s === 'string' ? s : s?.file)).filter(Boolean).map((f) => path.resolve(p.dir, f));
}
function chromeIdentity() {
  try {
    const exe = findChrome(), st = fs.statSync(exe);
    const vers = fs.readdirSync(path.dirname(exe)).filter((n) => /^\d+\.\d+\.\d+\.\d+$/.test(n)).sort().join(',');
    return `${posix(exe)}|${st.size}|${vers}`;
  } catch { return 'không thấy Chrome'; }
}

// lỗi khi trang nạp / dựng cảnh (setup): session.mjs đã in ngăn xếp "[trang error]" (có URL file cảnh); thêm bảng file cảnh → shot
const items0 = (p) => p.json.timeline || p.json.scenes || [];
function explainLoadError(e, p) {
  if (!(e instanceof UserError) || !/Kit báo lỗi khi nạp/.test(e.message)) return e;
  const msg = String(e.message), by = new Map();
  for (const [i, it] of items0(p).entries()) {
    const f = posix(path.relative(ROOT, sceneModuleFile(String(it.scene), p.dir)));
    if (!by.has(f)) by.set(f, []);
    by.get(f).push(String(it.id ?? `#${i}`));
  }
  const hit = [...by.keys()].filter((f) => msg.includes(f) || msg.includes(path.basename(f, '.js')));
  const table = [...by.entries()].map(([f, ids]) => `${hit.includes(f) ? '>> ' : '   '}${f} → shot ${ids.join(', ')}`).join('\n   ');
  return new UserError(`${msg}${hit.length ? `\n   Nghi shot: ${hit.map((f) => by.get(f).join(', ')).join(', ')}` : ''}`,
    `${e.hint || ''}\n   Shot nào hỏng = file cảnh xuất hiện trong ngăn xếp "[trang error]" phía trên. File cảnh → shot:\n   ${table}`);
}

// ---------------- kế hoạch: chia đoạn + hash ----------------
async function loadTimeline() {
  const f = path.join(KIT, 'core', 'timeline.js');
  try { return await import(`${pathToFileURL(f).href}?m=${Math.round(fs.statSync(f).mtimeMs)}`); }   // ?m=: nạp lại nếu file đổi giữa hai lần băm
  catch (e) { throw new UserError(`Không nạp được ${rel(f)} trong node: ${e.message}`, 'Lõi có thể đang được sửa dở: đợi 1–2 phút rồi chạy lại.'); }
}
function guessModule(it, p) {
  let src = ''; try { src = fs.readFileSync(sceneModuleFile(it.scene, p.dir), 'utf8'); } catch {}
  const d = src.match(/export\s+const\s+duration\s*=\s*([0-9.]+)/), id = src.match(/export\s+const\s+id\s*=\s*['"]([^'"]+)['"]/);
  return { duration: d ? Number(d[1]) : null, id: id ? id[1] : null };
}

// thư mục cấu hình: khổ, fps, nháp (--every), bộ mã hoá + crf — bản nháp và bản đủ, 1080 và 4K không bao giờ lẫn nhau
export function cfgOf(p, { scale, every, enc }) {
  const codec = enc.nvenc ? `nvenc-cq${Math.round(enc.crf)}` : `x264-crf${enc.crf}-slow`;
  const cfg = `${1080 * scale}x${1920 * scale}_${FPS}${every > 1 ? `_nhap-e${every}` : ''}_${codec}`;
  return { cfg, cacheDir: path.join(p.dir, '_cache', cfg), workDir: path.join(p.workDir, 'shots', cfg) };
}

export async function makePlan(p, { scale, every, enc, pageScenes = null }) {
  const items = p.json.timeline || p.json.scenes;
  const { createTimeline } = await loadTimeline();
  const used = new Set();
  const uniq = (s) => { let k = s, n = 2; while (used.has(k)) k = `${s}#${n++}`; used.add(k); return k; };
  const tlItems = items.map((it, i) => {
    const g = it.id == null || it.dur == null ? guessModule(it, p) : {};
    const d = it.dur ?? pageScenes?.[i]?.dur ?? g.duration;
    if (!(Number(d) > 0)) return null;
    return { ...it, id: uniq(String(it.id ?? pageScenes?.[i]?.id ?? g.id ?? it.scene)), dur: d };
  });
  if (tlItems.some((x) => !x)) return { needPage: true };
  const tl = createTimeline(tlItems, { fps: FPS });
  const total = tl.frames, W = 1080 * scale, H = 1920 * scale;
  // chia đoạn theo đúng timeline.at của lõi
  const chunks = [];
  for (let i = 0; i < total; i++) {
    const st = tl.at(i / FPS);
    let c = chunks[chunks.length - 1];
    if (!c || c.index !== st.index) { c = { index: st.index, f0: i, f1: i + 1, deps: new Set() }; chunks.push(c); }
    c.f1 = i + 1;
    for (const L of st.layers) c.deps.add(L.index);
  }
  const { cfg, cacheDir, workDir } = cfgOf(p, { scale, every, enc });
  const hasher = new FileHasher(path.join(p.dir, '_cache', 'filehash.json'));
  const T0 = Date.now();
  const { timeline: _t, scenes: _s, note: _n, qa: _q, ...glob } = p.json;
  const skel = items.map((it, i) => ({ id: tlItems[i].id, scene: String(it.scene), start: it.start ?? null, dur: tlItems[i].dur, offset: it.offset ?? 0, transition: it.transition ?? null, text: it.params?.text ?? null }));
  // đồ thị import của file cảnh từng shot (lib/deps.mjs: file mã nạp được + asset không phải mã của thư mục cảnh)
  const graphOf = new Map();
  for (const it of items) { const s = String(it.scene); if (!graphOf.has(s)) graphOf.set(s, sceneGraphFiles(s, p.dir)); }
  const common = [
    `v|${CACHE_V}`,
    `cfg|${cfg}`,
    `render|${chromeIdentity()}|angle=${angleBackend()}`,
    `global|${sha(JSON.stringify(glob))}`,
    `timeline|${sha(JSON.stringify(skel))}|${total}`,
    `textdecl|${sha(sceneTextDecl(new Set([...graphOf.values()].flat())).join('\n'))}`,
  ];
  const sharedFiles = [...kitGlobalFiles(p), ...projectFiles(p), ...voiceFiles(p)];
  const out = chunks.map((c, ci) => {
    const deps = [...c.deps].sort((a, b) => a - b);
    const files = new Set(sharedFiles);
    for (const d of deps) for (const f of graphOf.get(String(items[d].scene))) files.add(f);
    const lines = [...common, `range|${c.f0}|${c.f1}|${every}`];
    for (const d of deps) lines.push(`entry|${d}|${tlItems[d].id}|${sha(JSON.stringify(items[d]))}`);
    for (const f of [...files].sort()) lines.push(`file|${posix(path.relative(ROOT, f))}|${hasher.hash(f)}`);
    const hash = sha(lines.join('\n')).slice(0, 16);
    const id = tlItems[c.index].id, safeId = safeName(id), base = path.join(cacheDir, `${safeId}_${hash}`);
    const samples = []; for (let i = c.f0; i < c.f1; i += every) samples.push(i);
    const jm = Math.floor((samples.length - 1) / 2);
    const probes = [...new Set([0, jm, samples.length - 1])];
    return { ci, index: c.index, id, safeId, f0: c.f0, f1: c.f1, n: c.f1 - c.f0, deps, depIds: deps.map((d) => tlItems[d].id), hash, lines, samples, jm, probes,
      mp4: base + '.mp4', meta: base + '.json', ref: base + '.ref.png', frameDir: path.join(workDir, `${safeId}_${hash}`) };
  });
  hasher.save();
  return { cfg, cacheDir, workDir, total, W, H, every, scale, enc, pageScenes, chunks: out, tl, hashSeconds: (Date.now() - T0) / 1000, hashedBytes: hasher.bytes, hashedFiles: hasher.count };
}

// lý do đổi: so dòng hash với phiên bản gần nhất của cùng shot trong đệm
function whyChanged(plan, c) {
  let best = null;
  for (const f of fs.readdirSync(plan.cacheDir).filter((n) => n.endsWith('.json') && ENTRY_RE.test(n))) {
    const m = readJSON(path.join(plan.cacheDir, f));
    if (m?.tool !== 'shotcache' || m.shotId !== c.id || m.hash === c.hash || !Array.isArray(m.lines)) continue;
    if (!best || (m.lastUsed || '') > (best.lastUsed || '')) best = m;
  }
  if (!best) return 'chưa có trong đệm';
  const key = (l) => (/^(file|entry)\|/.test(l) ? l.slice(0, l.lastIndexOf('|')) : l.split('|')[0]);
  const a = new Map(best.lines.map((l) => [key(l), l])), b = new Map(c.lines.map((l) => [key(l), l]));
  const mod = [], add = [], del = [];
  for (const [k, l] of b) if (!a.has(k)) add.push(`+${k}`); else if (a.get(k) !== l) mod.push(`~${k}`);
  for (const k of a.keys()) if (!b.has(k)) del.push(`-${k}`);
  const NAMES = { textdecl: 'khối text/preset trong file cảnh (chung mọi shot)', range: 'khoảng khung', timeline: 'timeline (thời điểm / chuyển cảnh / params.text)', global: 'phần chung project.json', render: 'Chrome / ANGLE', cfg: 'cấu hình', v: 'phiên bản đệm' };
  const pretty = [...mod, ...add, ...del].map((x) => x.replace(/^([+~-])file\|/, '$1').replace(/^([+~-])entry\|\d+\|/, '$1tham số shot ').replace(/^([+~-])(\w+)$/, (m, s, k) => s + (NAMES[k] || k)));
  return pretty.length ? `đổi: ${pretty.slice(0, 4).join(', ')}${pretty.length > 4 ? ` … (+${pretty.length - 4})` : ''}` : 'đổi (không rõ)';
}

function cacheHit(c) {
  if (!fs.existsSync(c.mp4) || !fs.existsSync(c.ref)) return null;
  const m = readJSON(c.meta);
  return m && m.tool === 'shotcache' && m.hash === c.hash && m.frames === c.n && m.f0 === c.f0 ? m : null;
}

// dọn đệm: mỗi shot giữ KEEP phiên bản dùng gần nhất; chỉ xoá file đúng mẫu <id>_<hash16>.(mp4|json|ref.png) có meta của công cụ này
function cleanup(cacheDir) {
  let removed = 0, bytes = 0;
  const metas = [];
  for (const f of fs.readdirSync(cacheDir)) {
    const m = f.match(ENTRY_RE); if (!m || m[3] !== 'json') continue;
    const j = readJSON(path.join(cacheDir, f));
    if (j?.tool !== 'shotcache' || j.hash !== m[2] || safeName(j.shotId) !== m[1]) continue;
    metas.push({ base: path.join(cacheDir, `${m[1]}_${m[2]}`), shot: j.shotId, used: j.lastUsed || j.created || '' });
  }
  const by = new Map();
  for (const m of metas) { if (!by.has(m.shot)) by.set(m.shot, []); by.get(m.shot).push(m); }
  for (const list of by.values()) {
    list.sort((a, b) => (a.used < b.used ? 1 : -1));
    for (const m of list.slice(KEEP)) for (const ext of ['.mp4', '.ref.png', '.json']) {
      const f = m.base + ext;
      try { bytes += fs.statSync(f).size; fs.rmSync(f); removed++; } catch {}
    }
  }
  return { removed, bytes };
}

function encodeArgs(dir, c, plan, outFile) {
  const { every, enc } = plan, draft = every > 1;
  const vf = [];
  if (draft) vf.push(`fps=${FPS}`, 'tpad=stop_mode=clone:stop_duration=1');
  vf.push('scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int', 'format=yuv420p');
  const a = ['-hide_banner', '-nostats', '-y', '-framerate', draft ? `${FPS}/${every}` : String(FPS), '-start_number', '0', '-i', path.join(dir, 'frame_%06d.png'),
    '-map', '0:v:0', '-vf', vf.join(','), '-frames:v', String(c.n)];
  if (enc.nvenc) a.push('-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-cq', String(Math.round(enc.crf)), '-b:v', '0', '-profile:v', 'high', '-bf', '2',
    '-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0');
  else a.push('-c:v', 'libx264', '-preset', 'slow', '-crf', String(enc.crf), '-profile:v', 'high', '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709');
  a.push('-r', String(FPS), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-an', '-movflags', '+faststart', '-f', 'mp4', outFile);
  return a;
}

// ---------------- chụp + mã hoá các đoạn thiếu ----------------
async function renderPhase(p, plan, { port, fresh, keep, probe, verbose }) {
  fs.mkdirSync(plan.cacheDir, { recursive: true }); fs.mkdirSync(plan.workDir, { recursive: true });
  const C = plan.chunks;
  for (const c of C) { c.hitMeta = fresh ? null : cacheHit(c); c.status = c.hitMeta ? 'reuse' : 'new'; c.why = c.hitMeta ? '' : fresh ? '--fresh' : whyChanged(plan, c); }
  const needKit = C.some((c) => c.status === 'new') || (probe && C.length > 0);
  let kit = null, W = plan.W, H = plan.H, stop = false, renderedFrames = 0, capSec = 0;
  const jobs = new Set(), errors = [];
  let wake = null;
  const onPost = async (name, q, buf) => {
    const m = name.match(/^(\d+)\/(frame_(\d{6})\.png)$/); if (!m) throw new Error('tên khung không hợp lệ');
    const c = C[+m[1]]; if (!c) throw new Error('đoạn không tồn tại');
    const j = +m[3];
    if (c.probes.includes(j)) c.probeHash[j] = sha(buf);
    const final = path.join(c.frameDir, m[2]), tmp = final + '.part';
    const job = encodePNG(buf, W, H, { level: 3 }).then((png) => fs.promises.writeFile(tmp, png)).then(() => fs.promises.rename(tmp, final))
      .catch((e) => errors.push(e)).finally(() => { jobs.delete(job); if (wake) { const w = wake; wake = null; w(); } });
    jobs.add(job);
    while (jobs.size >= MAX_PENDING) await new Promise((r) => { wake = r; });
  };
  const onSig = () => { if (!stop) { stop = true; say('\nĐang dừng sau khung hiện tại…'); } };
  process.on('SIGINT', onSig);
  let encChain = Promise.resolve(), encErr = null;
  try {
    if (needKit) {
      try { kit = await openKit({ project: p, port, scale: plan.scale, onPost, verbose }); }
      catch (e) { throw explainLoadError(e, p); }
      const info = kit.info;
      // đối chiếu kế hoạch node với timeline của trang (cùng lõi) — lệch thì không dám dùng đệm
      const bad = info.frames !== plan.total || info.scenes.length !== plan.tl.entries.length ||
        info.scenes.some((s, i) => Math.abs(s.start - plan.tl.entries[i].start) > 1e-9 || Math.abs(s.dur - plan.tl.entries[i].dur) > 1e-9);
      if (bad) throw new UserError(`Kế hoạch chia shot (node) lệch timeline của trang: ${plan.total} ↔ ${info.frames} khung.`, 'Lõi có thể vừa đổi giữa chừng: chạy lại; nếu vẫn lệch, dùng --no-cache và báo người viết kit.');
      // file đổi giữa lúc băm và lúc trang nạp xong (module + asset đã nạp hết ở KIT.ready) → hash không còn mô tả đúng thứ trang
      // đang vẽ: băm lại; khác thì thử lại từ đầu (shots() lặp tối đa 3 lần)
      const again = await makePlan(p, { scale: plan.scale, every: plan.every, enc: plan.enc, pageScenes: plan.pageScenes || info.scenes });   // shot thiếu "dur": dùng độ dài trang đọc
      const moved = C.filter((c, i) => again.chunks?.[i]?.hash !== c.hash);
      if (again.needPage || again.chunks.length !== C.length || moved.length) {
        const e = new UserError(`Mã nguồn / dữ liệu đổi trong lúc trang đang nạp (${moved.map((c) => c.id).join(', ') || 'số shot đổi'}).`, 'Đợi người đang sửa lưu xong rồi chạy lại.');
        e.retry = true; throw e;
      }
      W = info.W; H = info.H;
      // lưới an toàn: vẽ lại khung mẫu của đoạn dùng lại
      if (probe) for (const c of C.filter((x) => x.status === 'reuse')) {
        const m = c.hitMeta;
        if (m.gpu && m.gpu !== kit.gpu) { c.status = 'new'; c.why = `GPU khác lúc tạo (${m.gpu})`; continue; }
        for (const [j, h] of Object.entries(m.probes || {})) {
          const got = await kit.ev(`__m3.hash(${c.samples[+j]}/${FPS})`, { timeout: 300000 });
          if (got !== h) { c.status = 'new'; c.why = `khung mẫu ${c.samples[+j]} vẽ lại khác bản đệm (phụ thuộc chưa khai trong hash, hoặc GPU/driver đổi)`; break; }
        }
        if (c.status === 'reuse') c.probed = true;
      }
    }
    const todoChunks = C.filter((c) => c.status === 'new');
    const totalTodo = todoChunks.reduce((s, c) => s + c.samples.length, 0);
    say(`Kế hoạch ${plan.cfg}: ${C.length} đoạn · dùng lại ${C.length - todoChunks.length} · chụp mới ${todoChunks.length} (${totalTodo} khung)${probe ? ' · đã thử khung mẫu (--qa)' : ' · dùng lại theo hash, không thử khung mẫu'}`);
    for (const c of C) say(`  ${c.status === 'reuse' ? 'DÙNG LẠI' : 'CHỤP MỚI'}  ${c.id.padEnd(16)} khung ${c.f0}–${c.f1 - 1} (${c.n})${c.deps.length > 1 ? ` · gồm chuyển cảnh với ${c.depIds.filter((x) => x !== c.id).join(', ')}` : ''}${c.why ? ` · ${c.why}` : c.probed ? ' · khung mẫu khớp' : ''}`);
    const t0 = Date.now(); let done = 0, last = Date.now();
    for (const c of todoChunks) {
      if (stop) break;
      if (fresh) await rmrf(c.frameDir);
      fs.mkdirSync(c.frameDir, { recursive: true });
      for (const f of fs.readdirSync(c.frameDir)) if (f.endsWith('.part')) fs.rmSync(path.join(c.frameDir, f), { force: true });
      c.probeHash = {};
      const tc = Date.now();
      const todo = c.samples.map((i, j) => ({ i, j })).filter((x) => !pngComplete(path.join(c.frameDir, frameName(x.j))));
      for (const x of todo) {
        if (stop) break;
        try { await kit.ev(`__m3.grab(${x.i}/${FPS}, ${JSON.stringify(`${c.ci}/${frameName(x.j)}`)})`, { timeout: 300000 }); }
        catch (e) { throw new UserError(`Shot ${c.id} lỗi khi vẽ khung ${x.i} (giây ${num(x.i / FPS, 3)} của phim): ${String(e.message).split('\n').slice(0, 4).join(' | ')}`, `Sửa file cảnh của shot ${c.id} (${items0(p)[c.index]?.scene ?? '?'}); xem trước đúng giây đó: node kit/tools/serve.mjs rồi mở kit/index.html?project=../projects/${p.name}/project.json&t=${num(x.i / FPS, 3).replace(',', '.')}. Shot đã vào đệm được giữ.`); }
        renderedFrames++; done++;
        if (errors.length) throw new UserError(`Ghi khung PNG lỗi: ${errors[0].message}`, 'Kiểm tra ổ đĩa còn chỗ.');
        if (Date.now() - last > 4000) { last = Date.now(); const sp = done / ((Date.now() - t0) / 1000); say(`  Khung ${done}/${totalTodo} · ${num(sp, 2)} khung/giây · còn khoảng ${dur((totalTodo - done) / sp)}`); }
      }
      await Promise.all([...jobs]);
      if (errors.length) throw new UserError(`Ghi khung PNG lỗi: ${errors[0].message}`, 'Kiểm tra ổ đĩa còn chỗ.');
      if (stop) break;
      for (const j of c.probes) if (!c.probeHash[j]) c.probeHash[j] = await kit.ev(`__m3.hash(${c.samples[j]}/${FPS})`, { timeout: 300000 });
      c.captureSeconds = (Date.now() - tc) / 1000; capSec += c.captureSeconds;
      c.gpu = kit.gpu;
      encChain = encChain.then(() => (encErr ? null : encodeChunk(plan, c, keep).catch((e) => { encErr = e; })));
    }
    await Promise.all([...jobs]);
  } finally {
    await Promise.all([...jobs]);
    if (kit) await kit.close();
    process.off('SIGINT', onSig);
  }
  await encChain;
  if (encErr) throw encErr;
  return { stop, renderedFrames, capSec };
}

async function encodeChunk(plan, c, keep) {
  const t0 = Date.now(), tmp = c.mp4.replace(/\.mp4$/, `.part-${process.pid}.mp4`);
  const r = await run('ffmpeg', encodeArgs(c.frameDir, c, plan, tmp));
  if (r.code !== 0) { try { fs.rmSync(tmp, { force: true }); } catch {} throw new UserError(`ffmpeg mã hoá đoạn ${c.id} lỗi: ${r.err.trim().split('\n').slice(-3).join(' | ')}`, plan.enc.nvenc ? 'Bỏ --nvenc để dùng libx264.' : 'Xoá thư mục khung của đoạn (_work/shots/…) rồi chạy lại.'); }
  // kiểm sản xuất (luôn): đủ khung, đúng khổ. --qa thêm: khung giữa khớp PNG (PSNR 1/4 khung ≥ 38 dB: đúng màu, không lệch khung)
  const { v } = await probeVideo(tmp);
  const n = Number(v?.nb_read_packets ?? v?.nb_frames);
  const refPng = path.join(c.frameDir, frameName(c.jm)), refIdx = c.jm * plan.every;
  const db = plan.qa ? await psnrImageVsVideo(refPng, tmp, refIdx, { area: [270 * plan.scale, 480 * plan.scale] }) : null;
  if (n !== c.n || v.width !== plan.W || v.height !== plan.H || (plan.qa && !(db >= 38))) {
    try { fs.rmSync(tmp, { force: true }); } catch {}
    throw new UserError(`Đoạn ${c.id} mã hoá hỏng: ${n}/${c.n} khung, ${v?.width}×${v?.height}${plan.qa ? `, PSNR khung giữa ${num(db, 2)} dB` : ''}.`, 'Xoá thư mục khung của đoạn rồi chạy lại; nếu lặp lại, dùng --no-cache.');
  }
  const refTmp = `${c.ref}.tmp-${process.pid}`;
  fs.copyFileSync(refPng, refTmp); fs.renameSync(refTmp, c.ref);
  fs.renameSync(tmp, c.mp4);
  c.encodeSeconds = (Date.now() - t0) / 1000;
  const now = new Date().toISOString();
  writeAtomic(c.meta, JSON.stringify({ tool: 'shotcache', v: CACHE_V, shotId: c.id, hash: c.hash, cfg: plan.cfg, gated: !!plan.gated, index: c.index, f0: c.f0, f1: c.f1, frames: c.n, every: plan.every,
    W: plan.W, H: plan.H, deps: c.depIds, probes: c.probeHash, ref: { local: refIdx, global: c.f0 + refIdx }, psnrRef: db, gpu: c.gpu,
    captureSeconds: c.captureSeconds, encodeSeconds: c.encodeSeconds, created: now, lastUsed: now, lines: c.lines }, null, 1));
  c.status = 'done';
  say(`  Đã lưu đệm ${rel(c.mp4)} · ${c.n} khung${plan.qa ? ` · PSNR khung giữa ${num(db, 2)} dB` : ''} · mã hoá ${dur(c.encodeSeconds)}`);
  if (!keep) await rmrf(c.frameDir);
}

// ---------------- ghép ----------------
async function joinPhase(p, plan) {
  const C = plan.chunks;
  const miss = C.filter((c) => !fs.existsSync(c.mp4));
  if (miss.length) throw new UserError(`Thiếu ${miss.length} đoạn trong đệm (đầu tiên: ${rel(miss[0].mp4)}).`, `Chạy lại: node kit/tools/shots.mjs ${p.name} --port <cổng>`);
  const out = outVideo(p, { W: plan.W, H: plan.H, draft: plan.every > 1 });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const list = path.join(plan.workDir, 'concat.txt');
  fs.mkdirSync(plan.workDir, { recursive: true });
  writeAtomic(list, C.map((c) => `file '${posix(c.mp4).replace(/'/g, "'\\''")}'`).join('\n') + '\n');
  const tmp = out.replace(/\.mp4$/i, '') + '.part.mp4', t0 = Date.now();
  const r = await run('ffmpeg', ['-hide_banner', '-nostats', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-map', '0:v:0', '-c', 'copy', '-an', '-movflags', '+faststart', '-f', 'mp4', tmp]);
  if (r.code !== 0) { try { fs.rmSync(tmp, { force: true }); } catch {} throw new UserError(`ffmpeg ghép (concat) lỗi: ${r.err.trim().split('\n').slice(-3).join(' | ')}`, 'Chạy lại với --fresh; nếu vẫn lỗi dùng --no-cache.'); }
  const { v } = await probeVideo(tmp);
  const n = Number(v?.nb_read_packets ?? v?.nb_frames);
  if (n !== plan.total) { try { fs.rmSync(tmp, { force: true }); } catch {} throw new UserError(`Phim ghép có ${n} khung, cần ${plan.total}.`, 'Chạy lại với --fresh.'); }
  fs.renameSync(tmp, out);
  const sec = (Date.now() - t0) / 1000, size = fs.statSync(out).size;
  const now = new Date().toISOString();
  for (const c of C) { const m = readJSON(c.meta); if (m?.tool === 'shotcache') { m.lastUsed = now; writeAtomic(c.meta, JSON.stringify(m, null, 1)); } }
  const cl = cleanup(plan.cacheDir);
  say(`Ghép ${C.length} đoạn (stream-copy) → ${rel(out)} · ${n} khung · ${num(size / 1048576, 1)} MB · ${dur(sec)}${cl.removed ? ` · dọn đệm cũ: ${cl.removed} file, ${num(cl.bytes / 1048576, 1)} MB` : ''}`);
  writeReport(p, 'encode', { ok: true, file: path.relative(ROOT, out), frames: n, W: plan.W, H: plan.H, draft: plan.every > 1, every: plan.every, seconds: sec, bytes: size, cached: true,
    chunks: C.map((c) => ({ id: c.id, f0: c.f0, f1: c.f1, mp4: rel(c.mp4), ref: rel(c.ref), refGlobal: c.f0 + c.jm * plan.every })),
    summary: `${path.basename(out)}, ${num(size / 1048576, 1)} MB, ghép ${C.length} đoạn` });
  return 0;
}

export async function shots(argv) {
  const { pos, opt } = parseArgs(argv, { value: ['scale', 'every', 'port', 'crf'], bool: ['fresh', 'keep-frames', 'no-probe', 'plan', 'join', 'no-join', 'nvenc', 'verbose', 'gated', 'qa'], tool: 'shots.mjs' });
  const p = resolveProject(pos[0]);
  const scale = scaleOpt(opt), every = numOpt(opt, 'every', 1, { min: 1, max: 60, int: true });
  const enc = { crf: numOpt(opt, 'crf', 16, { min: 0, max: 51 }), nvenc: !!opt.nvenc };
  // --join: ghép ĐÚNG các đoạn mà lần --no-join vừa rồi đã chụp / chọn (plan.json), không băm lại — file nguồn có thể đã đổi
  // giữa hai bước (người khác đang sửa kit); đoạn đã chụp vẫn khớp đúng mã lúc chụp.
  if (opt.join) {
    const { workDir } = cfgOf(p, { scale, every, enc });
    const saved = readJSON(path.join(workDir, 'plan.json'));
    if (!saved?.chunks?.length) throw new UserError(`Chưa có kế hoạch ghép ở ${rel(path.join(workDir, 'plan.json'))}.`, `Chạy trước: node kit/tools/shots.mjs ${p.name} --no-join --port <cổng>`);
    saved.chunks = saved.chunks.map((c) => ({ ...c, mp4: path.join(ROOT, c.mp4), meta: path.join(ROOT, c.meta), ref: path.join(ROOT, c.ref) }));
    saved.cacheDir = path.join(ROOT, saved.cacheDir); saved.workDir = workDir;
    return joinPhase(p, saved);
  }
  let plan = await makePlan(p, { scale, every, enc });
  if (plan.needPage) {
    if (opt.plan || opt.join) throw new UserError('Có shot thiếu "dur" mà không đọc được duration từ file cảnh.', 'Ghi "dur" cho mọi shot trong project.json.');
    const port = portOpt(opt);
    say('Có shot thiếu "dur": mở trang để đọc độ dài cảnh…');
    const k = await openKit({ project: p, port, scale });
    const sc = k.info.scenes; await k.close();
    plan = await makePlan(p, { scale, every, enc, pageScenes: sc });
  }
  if (plan.hashedFiles) say(`Băm nội dung ${plan.hashedFiles} file mới/đổi (${num(plan.hashedBytes / 1048576, 1)} MB) trong ${num(plan.hashSeconds, 1)} s.`);
  if (opt.plan) {
    const rows = [];
    for (const c of plan.chunks) {
      const h = !opt.fresh && cacheHit(c);
      rows.push({ id: c.id, f0: c.f0, f1: c.f1, hash: c.hash, hit: !!h, gated: !!h?.gated });
      say(`  ${h ? 'CÓ SẴN' : 'PHẢI CHỤP'}  ${c.id.padEnd(16)} khung ${c.f0}–${c.f1 - 1} (${c.n}) · ${c.safeId}_${c.hash}${h ? (h.gated ? '' : ' · (đoạn tạo khi chưa qua cổng qa_motion/qa_physics)') : ` · ${fs.existsSync(plan.cacheDir) ? whyChanged(plan, c) : 'chưa có đệm'}`}`);
    }
    writeReport(p, 'shots_plan', { ok: true, cfg: plan.cfg, chunks: rows, allHitGated: rows.length > 0 && rows.every((r) => r.hit && r.gated), summary: `${rows.filter((r) => r.hit).length}/${rows.length} shot có sẵn trong đệm` });
    return 0;
  }
  plan.gated = !!opt.gated; plan.qa = !!opt.qa;
  const doRender = !opt.join, doJoin = !opt['no-join'];
  if (doRender) {
    const port = portOpt(opt), T0 = Date.now();
    let r;
    for (let attempt = 1; ; attempt++) {
      try { r = await renderPhase(p, plan, { port, fresh: !!opt.fresh, keep: !!opt['keep-frames'], probe: !!opt.qa && !opt['no-probe'], verbose: !!opt.verbose }); break; }
      catch (e) {
        if (!e.retry || attempt >= 3) throw e;
        say(`${e.message} → đợi 20 giây rồi băm lại (lần ${attempt + 1}/3).`);
        await new Promise((res) => setTimeout(res, 20000));
        plan = await makePlan(p, { scale, every, enc, pageScenes: plan.pageScenes }); plan.gated = !!opt.gated; plan.qa = !!opt.qa;
      }
    }
    const C = plan.chunks, reused = C.filter((c) => c.status === 'reuse');
    const saved = reused.reduce((s, c) => s + (c.hitMeta?.captureSeconds || 0) + (c.hitMeta?.encodeSeconds || 0), 0);
    const sec = (Date.now() - T0) / 1000, speed = r.renderedFrames / Math.max(r.capSec, 1e-6);
    if (r.stop) { writeReport(p, 'capture', { ok: false, reason: 'người dùng dừng', captured: r.renderedFrames }); return 130; }
    const summary = `${C.length} shot: dùng lại ${reused.length}, chụp mới ${C.length - reused.length} (${r.renderedFrames} khung${r.renderedFrames ? `, ${num(speed, 2)} khung/giây` : ''}) · tiết kiệm ≈ ${dur(saved)}`;
    say(`Xong phần chụp theo shot: ${summary} · ${dur(sec)}.`);
    writeReport(p, 'capture', { ok: true, cached: true, frames: plan.total, captured: r.renderedFrames, seconds: sec, speed: r.renderedFrames ? speed : null, W: plan.W, H: plan.H, scale, every,
      reused: reused.map((c) => c.id), rendered: C.filter((c) => c.status !== 'reuse').map((c) => c.id), savedSeconds: saved, cfg: plan.cfg, summary });
    writeAtomic(path.join(plan.workDir, 'plan.json'), JSON.stringify({ cfg: plan.cfg, cacheDir: rel(plan.cacheDir), total: plan.total, W: plan.W, H: plan.H, every: plan.every, scale: plan.scale,
      chunks: C.map((c) => ({ id: c.id, f0: c.f0, f1: c.f1, n: c.n, jm: c.jm, hash: c.hash, mp4: rel(c.mp4), meta: rel(c.meta), ref: rel(c.ref) })) }, null, 1));
  }
  if (doJoin) return joinPhase(p, plan);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(TOOLS, 'shots.mjs')) runMain(() => shots(process.argv.slice(2)));
