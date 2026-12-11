#!/usr/bin/env node
// kit/thumbs/make_thumbs.mjs — dựng thumbnail dọc 9:16 (A/B/C…) cho một dự án bằng chính kit 3D (chạy từ ROOT).
//   node kit/thumbs/make_thumbs.mjs <dự án> --port 8970 [--only a,c] [--draft] [--scale 2] [--ss 2]
//        [--config <file json>] [--out <thư mục>] [--compare <thư mục bản cũ>] [--nosheets] [--keep]
// Đọc projects/<dự án>/thumbs.json (mẫu: kit/thumbs/templates/thumbs.example.json). Mỗi phương án:
//   nguồn 3D = cảnh tĩnh riêng ({ "scene": "thumb_a.js" } trong kit/scenes/<dự án>/thumbs/) HOẶC một khung của video
//   ({ "shot": "s10_berg", "t": 1.2, "camera": {...} }) → chụp 1 khung → compose.js (trong trang: grade + đồ hoạ + chữ + đo)
//   → PNG master 2160×3840 (có chữ / không chữ) → ffmpeg: 1080×1920 PNG + JPG ≤ 2 MB (sRGB 4:2:0).
// Sau cùng: kiem_tra_160px.png, kiem_tra_vung_an_toan.png, bao_cao.json, CHECKLIST_TU_DONG.md (+ so_sanh.png khi --compare).
// Thư mục tạm (profile Chrome, project.json phái sinh) nằm trong <out>/_tmp_work, tự xoá khi xong (--keep để giữ).
import fs from 'fs';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { parseArgs, portOpt, numOpt, checkName, rel, posix, runMain, say, warn, UserError, ROOT, KIT, PROJECTS } from '../tools/lib/common.mjs';
import { openKit } from '../tools/lib/session.mjs';
import { encodePNG } from '../tools/lib/png.mjs';

const SAFE_DEF = { x0: 90, x1: 990, y0: 285, y1: 1635 };
const ff = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const readJSON = (f, what) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw new UserError(`${what} không đọc được: ${rel(f)} — ${e.message}`, 'Sửa lỗi cú pháp JSON (dấu phẩy thừa, thiếu ngoặc…).'); } };

// ---------------- project.json phái sinh cho trang kit ----------------
function shotStarts(items) {
  let end = 0; const out = [];
  for (const it of items) { const s = it.start != null ? Number(it.start) : end; out.push(s); end = s + Number(it.dur || 0); }
  return out;
}
function pageProjectFor(name, v, src, cfg, workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  const file = path.join(workDir, `thumb_${v}.project.json`);
  const rebase = (s, fromDir) => (String(s).endsWith('.js') || String(s).includes('/')) ? posix(path.relative(workDir, path.resolve(fromDir, s))) : s;
  let pj, t;
  if (src.scene) {
    const sceneDir = path.resolve(ROOT, cfg.sceneDir || `kit/scenes/${name}/thumbs`);
    const it = { id: `thumb_${v}`, scene: rebase(src.scene, sceneDir), start: 0, dur: src.dur || 1 };
    if (src.env) it.env = src.env;
    if (src.params) it.params = src.params;
    pj = { name: `thumb_${v}`, note: `Thumbnail ${v} (cảnh tĩnh) — sinh bởi kit/thumbs/make_thumbs.mjs, không sửa tay.`, plugins: src.plugins || cfg.plugins || ['core/look.js'], timeline: [it] };
    t = src.t ?? 0.5;
  } else if (src.shot) {
    const vf = path.join(PROJECTS, name, 'project.json');
    if (!fs.existsSync(vf)) throw new UserError(`Phương án ${v} lấy khung video nhưng không thấy ${rel(vf)}.`, 'Dùng "scene" (cảnh thumbnail riêng) hoặc kiểm tên dự án.');
    const vj = readJSON(vf, 'project.json của video');
    const items = vj.timeline || vj.scenes || [];
    const idx = items.findIndex((x) => String(x.id) === String(src.shot));
    if (idx < 0) throw new UserError(`Phương án ${v}: không có shot "${src.shot}" trong ${rel(vf)}.`, `Các id đang có: ${items.map((x) => x.id).join(', ')}`);
    const it = { ...items[idx] };
    const start = shotStarts(items)[idx];
    t = src.t != null ? Number(src.t) : src.tGlobal != null ? Number(src.tGlobal) - start : Number(it.dur || 1) / 2;
    it.scene = rebase(it.scene, path.dirname(vf));
    delete it.start; delete it.transition;
    if (src.env) it.env = { ...(it.env || {}), ...src.env };
    if (src.params) it.params = deepMerge(it.params || {}, src.params);
    pj = { ...vj, name: `thumb_${v}`, note: `Thumbnail ${v}: khung shot ${src.shot} t=${t} của ${name} — sinh bởi kit/thumbs/make_thumbs.mjs.`, timeline: [it] };
    delete pj.scenes; delete pj.text; delete pj.qa;
    pj.plugins = (src.plugins || vj.plugins || ['core/look.js']).filter((p) => !/text\/text\.js$/.test(p));   // chữ video không cần (đã tắt HUD)
  } else throw new UserError(`Phương án ${v} thiếu nguồn 3D.`, 'Khai "source": { "scene": "thumb_a.js" } hoặc { "shot": "<id shot>", "t": 1.2 } (xem kit/thumbs/README.md).');
  fs.writeFileSync(file, JSON.stringify(pj, null, 1));
  return { file, t, json: pj };
}
function deepMerge(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? deepMerge(a[k], v) : v;
  return o;
}

// ---------------- hàm chạy TRONG trang ----------------
const PAGE = String.raw`(async (cfg, t, cam) => {
  if (typeof KIT.setHud === 'function') KIT.setHud(false);
  // tư thế máy (để chọn số cho "camera": vị trí, hướng nhìn, fov — đơn vị của cảnh)
  const pose = (c) => { const d = c.position.clone(); c.getWorldDirection(d); const r = (v) => Math.round(v * 1000) / 1000; return { pos: c.position.toArray().map(r), dir: d.toArray().map(r), fov: r(c.fov) }; };
  if (cam) {
    // ghi đè camera SAU update của cảnh (đầu danh sách after-hook để env / hậu kỳ thấy camera mới), rồi tính lại đèn theo camera mới
    const fn = (ctx, tl) => {
      const THREE = ctx.THREE, c = ctx.camera, fwd = new THREE.Vector3();
      window.__thumbCamBefore = pose(c);
      if (cam.pos) c.position.set(...cam.pos);
      if (cam.target) c.lookAt(new THREE.Vector3(...cam.target));
      if (cam.orbit) {
        c.getWorldDirection(fwd);
        const piv = cam.target ? new THREE.Vector3(...cam.target) : c.position.clone().addScaledVector(fwd, cam.orbit.dist || 10);
        const off = c.position.clone().sub(piv), sph = new THREE.Spherical().setFromVector3(off);
        sph.theta += (cam.orbit.yaw || 0) * Math.PI / 180; sph.phi = Math.min(Math.PI - 1e-3, Math.max(1e-3, sph.phi - (cam.orbit.pitch || 0) * Math.PI / 180));
        c.position.copy(piv).add(new THREE.Vector3().setFromSpherical(sph)); c.lookAt(piv);
      }
      if (cam.dolly) { c.getWorldDirection(fwd); c.position.addScaledVector(fwd, cam.dolly); }
      if (cam.shift) { const q = c.quaternion; c.position.add(new THREE.Vector3(...cam.shift).applyQuaternion(q)); }
      if (cam.roll) c.rotateZ(cam.roll * Math.PI / 180);
      if (cam.fov) c.fov = cam.fov;
      if (cam.zoom) c.fov = c.fov / cam.zoom;
      c.updateMatrixWorld(true); c.updateProjectionMatrix();
      if (ctx.lightRig && ctx.lightRig.provider.update) ctx.lightRig.provider.update(ctx, tl, ctx.lightRig.state);
    };
    KIT.hooks.after.unshift(fn);
  }
  await KIT.renderAt(t);
  const src = KIT.captureCanvas;
  const m = await import('/kit/thumbs/compose.js?v=' + Date.now());
  const r = await m.compose(src, cfg);
  const send = async (name, cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const q = await fetch('/__m3/' + name + '?w=' + cv.width + '&h=' + cv.height, { method: 'POST', body: d });
    if (!q.ok) throw new Error(await q.text());
  };
  await send('plain', r.plain);
  await send('text', r.text);
  const inst = KIT.engine.instances[0];
  r.info.camera = inst ? pose(inst.ctx.camera) : null;
  if (window.__thumbCamBefore) r.info.cameraScene = window.__thumbCamBefore;
  return r.info;
})`;

// ---------------- luật chữ đo từ cấu hình ----------------
function textRules(items, facts) {
  const lines = items.flatMap((it) => Array.isArray(it.lines) ? it.lines : String(it.text).split('\n'));
  const tokens = lines.join(' ').split(/\s+/).filter(Boolean);
  let words = 0, numbers = 0; const caps = [];
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    if (/\d/.test(tk)) { numbers++; if (tokens[i + 1] && /^[\p{L}]{1,4}\.?$/u.test(tokens[i + 1]) && (/\.$/.test(tokens[i + 1]) || tokens[i + 1].length <= 3)) i++; continue; }   // "82 Mrd." / "40 km" = 1 số
    if (/[\p{L}]/u.test(tk)) words++;
    const letters = tk.replace(/[^\p{L}]/gu, '');
    if (letters.length >= 4 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) caps.push(tk);
  }
  const fonts = [...new Set(items.map((it) => it.font || 'archivo'))];
  const numItems = items.filter((it) => /\d/.test(Array.isArray(it.lines) ? it.lines.join(' ') : String(it.text)));
  const factRes = numItems.map((it) => {
    const f = facts?.find((x) => x.id === it.fact);
    return { text: String(it.text), fact: it.fact || null, status: f ? f.status : (it.fact ? 'không có trong facts.json' : 'thiếu "fact"'), pass: !!f && f.status === 'verified' };
  });
  return { lines: lines.length, words, numbers, fonts, caps, facts: factRes };
}

// ---------------- ảnh kiểm ----------------
function sheets(OUT, vs, files, safe, focusOf = () => []) {
  const n = vs.length, inp = files.flatMap((f) => ['-i', f]);
  const sp = (i) => (n > 1 ? `[${i}:v]split[a${i}][b${i}]` : `[0:v]split[a0][b0]`);
  const parts = vs.map((_, i) => sp(i));
  vs.forEach((_, i) => parts.push(`[a${i}]scale=160:-2:flags=area,pad=184:300:12:8:color=0xF2F2F2[s${i}]`, `[b${i}]scale=320:-2:flags=area,pad=344:585:12:8:color=0xF2F2F2[l${i}]`));
  const hs = (p, k, o) => (n > 1 ? `${vs.map((_, i) => `[${p}${i}]`).join('')}hstack=${n}${o}` : `[${p}0]copy${o}`);
  const W2 = 344 * n;
  parts.push(hs('s', n, `,pad=${W2}:300:${(W2 - 184 * n) / 2}:0:color=0xF2F2F2[r1]`), hs('l', n, '[r2]'), '[r1][r2]vstack=2');
  ff([...inp, '-filter_complex', parts.join(';'), '-frames:v', '1', path.join(OUT, 'kiem_tra_160px.png')]);
  // vùng an toàn: ảnh thu 50 %, đỏ = vùng chết, vàng = khung an toàn, xanh = lề chữ, tím đứt = vùng tiêu điểm đã khai ("focus")
  const h = (v) => Math.round(v / 2);
  const fb = (i) => focusOf(vs[i]).map((f) => `drawbox=x=${h(f.x)}:y=${h(f.y)}:w=${h(f.w)}:h=${h(f.h)}:color=magenta@0.9:t=2,`).join('');
  const z = (i) => `[${i}:v]scale=540:960:flags=area,${fb(i)}drawbox=x=0:y=0:w=540:h=${h(safe.y0)}:color=red@0.35:t=fill,drawbox=x=0:y=${h(safe.y1)}:w=540:h=${960 - h(safe.y1)}:color=red@0.35:t=fill,drawbox=x=0:y=${h(safe.y0)}:w=540:h=${h(safe.y1 - safe.y0)}:color=yellow@0.95:t=4,drawbox=x=${h(safe.x0)}:y=${h(safe.y0)}:w=2:h=${h(safe.y1 - safe.y0)}:color=cyan@0.8:t=fill,drawbox=x=${h(safe.x1) - 2}:y=${h(safe.y0)}:w=2:h=${h(safe.y1 - safe.y0)}:color=cyan@0.8:t=fill,pad=560:980:10:10:color=0x202020[z${i}]`;
  const fc = vs.map((_, i) => z(i)).join(';') + ';' + (n > 1 ? `${vs.map((_, i) => `[z${i}]`).join('')}hstack=${n}` : '[z0]copy');
  ff([...inp, '-filter_complex', fc, '-frames:v', '1', path.join(OUT, 'kiem_tra_vung_an_toan.png')]);
}

// so ảnh với bản cũ: SSIM / PSNR (ffmpeg) + ảnh so_sanh.png (cũ | mới | chênh ×6)
function compareWith(OUT, oldDir, vs) {
  const res = {}, rows = [];
  for (const v of vs) {
    const r = {};
    for (const [k, name] of [['coChu', `thumb_${v}_1080x1920.png`], ['khongChu', `thumb_${v}_noText_2160x3840.png`]]) {
      const a = path.join(oldDir, name), b = path.join(OUT, name);
      if (!fs.existsSync(a) || !fs.existsSync(b)) continue;
      const p = spawnSync('ffmpeg', ['-hide_banner', '-i', a, '-i', b, '-lavfi', '[0:v]format=rgb24,split[a1][a2];[1:v]format=rgb24,split[b1][b2];[a1][b1]ssim;[a2][b2]psnr', '-f', 'null', '-'], { encoding: 'utf8' });
      const s = /SSIM.*All:([\d.]+)/.exec(p.stderr), q = /PSNR.*average:([\d.inf]+)/.exec(p.stderr);
      r[k] = { ssim: s ? +(+s[1]).toFixed(4) : null, psnr: q ? (q[1] === 'inf' ? 'inf' : +(+q[1]).toFixed(2)) : null };
    }
    const a = path.join(oldDir, `thumb_${v}_1080x1920.png`), b = path.join(OUT, `thumb_${v}_1080x1920.png`);
    if (fs.existsSync(a) && fs.existsSync(b)) rows.push([a, b]);
    res[v] = r;
  }
  if (rows.length) {
    const inp = rows.flatMap(([a, b]) => ['-i', a, '-i', b]);
    const parts = rows.map((_, i) => {
      const o = 2 * i, nn = 2 * i + 1;
      return `[${o}:v]format=rgb24,split[o${i}][od${i}];[${nn}:v]format=rgb24,split[n${i}][nd${i}];[od${i}][nd${i}]blend=all_mode=difference,lutrgb=r='min(val*6,255)':g='min(val*6,255)':b='min(val*6,255)',scale=360:640:flags=area[d${i}];[o${i}]scale=360:640:flags=area[oo${i}];[n${i}]scale=360:640:flags=area[nn${i}];[oo${i}][nn${i}][d${i}]hstack=3[row${i}]`;
    });
    const fc = parts.join(';') + ';' + (rows.length > 1 ? `${rows.map((_, i) => `[row${i}]`).join('')}vstack=${rows.length}` : '[row0]copy');
    ff([...inp, '-filter_complex', fc, '-frames:v', '1', path.join(OUT, 'so_sanh.png')]);
  }
  return res;
}

// ---------------- báo cáo ----------------
const OK = (b) => (b ? 'Đạt' : '**Chưa**');
function checklistMD(name, cfg, results, rules, cmp, oldDir) {
  const vs = Object.keys(results);
  const L = [`# Checklist tự động — ${name} (${new Date().toISOString().slice(0, 10)})`, '',
    'Sinh bởi `kit/thumbs/make_thumbs.mjs`. Mục có số đo do máy chấm; mục "tự xem" phải mở ảnh ra kiểm (leader / agent ghi vào CHECKLIST.md).', '',
    `| # | Mục | ${vs.map((v) => `${v.toUpperCase()}${cfg.variants[v].name ? ' „' + cfg.variants[v].name + '"' : ''}`).join(' | ')} |`, `|---|---|${vs.map(() => '---').join('|')}|`];
  const row = (k, label, f) => L.push(`| ${k} | ${label} | ${vs.map((v) => f(results[v], rules[v], v)).join(' | ')} |`);
  row(1, 'Rộng 160 px: chữ (mực) còn cao ≥ 12 px', (r) => { if (!r.boxes.length) return 'không chữ'; const m = Math.min(...r.boxes.map((b) => b.inkH)) * 160 / 1080; return `${OK(m >= 12)} — chữ nhỏ nhất ≈ ${m.toFixed(1)} px`; });
  row('1b', 'Rộng 160 px: 1 giây biết là gì', () => 'tự xem `kiem_tra_160px.png`');
  row(2, 'Đúng 1 tiêu điểm sáng nhất (p90 độ chói)', (r) => r.checks.focus ? `${OK(r.checks.focus.pass)} — tiêu điểm ${r.checks.focus.focusP90}, ô sáng nhất còn lại ${r.checks.focus.otherMaxP90} (x ${r.checks.focus.otherCell?.x}, y ${r.checks.focus.otherCell?.y})` : 'chưa khai "focus"');
  row(3, '≤ 2 chi tiết phụ, nhỏ hơn tiêu điểm ≥ 3 lần', () => 'tự xem');
  row(4, 'Chữ ≤ 3 từ + 1 số, ≤ 2 dòng, ≤ 2 font, cỡ ≥ 80 px', (r, t) => { if (!r.boxes.length) return 'không chữ'; const mn = Math.min(...r.boxes.map((b) => b.size)); const ok = t.words <= 3 && t.numbers <= 1 && t.lines <= 2 && t.fonts.length <= 2 && mn >= 80; return `${OK(ok)} — ${t.words} từ + ${t.numbers} số, ${t.lines} dòng, font ${t.fonts.join(' + ')}, cỡ nhỏ nhất ${mn} px`; });
  row(5, 'Mỗi màu nhấn một chỗ', (r) => `${OK(r.checks.accents.every((a) => a.pass))} — ${r.checks.accents.map((a) => `${a.name}: ${a.regions} vùng`).join('; ')}`);
  row(6, 'Chữ trong vùng an toàn (kể cả xoay + bóng)', (r) => { const e = r.checks.safe.extent; return `${OK(r.checks.safe.pass)} — x ${e?.x0}–${e?.x1}, y ${e?.y0}–${e?.y1}${r.checks.safe.outside.length ? ' · lọt: ' + r.checks.safe.outside.join(', ') : ''}`; });
  row('6b', 'Chữ không đè tiêu điểm', (r) => r.checks.textOnFocus ? `${OK(r.checks.textOnFocus.pass)} — chồng ${r.checks.textOnFocus.pctOfText} % diện tích chữ` : 'chưa khai "focus"');
  row(7, '≥ 25 % nền phẳng (ước lượng)', (r) => `${OK(r.checks.flat.pass)} — ≈ ${r.checks.flat.pct} %`);
  row(8, 'Viền mực chỉ cho chữ và vật nhỏ', () => 'tự xem');
  row(9, 'Ảnh hứa đúng cái video giao', () => 'tự xem');
  row(10, 'Số trên ảnh có fact `verified`', (r, t) => t.facts.length ? `${OK(t.facts.every((f) => f.pass))} — ${t.facts.map((f) => `„${f.text}" → ${f.fact || '—'} (${f.status})`).join('; ')}` : 'Đạt (không số)');
  row(11, 'Không chép kênh khác', () => 'tự xem');
  row(12, 'Không viết hoa toàn bộ; chính tả', (r, t) => `${OK(!t.caps.length)}${t.caps.length ? ' — ' + t.caps.join(', ') : ''}; chính tả tự xem`);
  row('—', 'JPG ≤ 2 MB', (r) => r.jpgBytes ? `${OK(r.jpgBytes <= 2 * 1024 * 1024)} — ${(r.jpgBytes / 1048576).toFixed(2)} MB (q${r.jpgQ})` : '—');
  L.push('', '## Tương phản chữ (WCAG 2.x, đo trong trang)', '', '| Phương án | Chữ | Chữ ↔ viền / khối | Viền / khối ↔ nền | Chữ ↔ nền trực tiếp |', '|---|---|---|---|---|');
  for (const v of vs) for (const b of results[v].boxes) {
    if (b.kind === 'plain') L.push(`| ${v.toUpperCase()} | „${b.id}" (${b.size} px) | ${b.contrastTextVsOutline} : 1 | ${b.contrastOutlineVsBg} : 1 | ${b.contrastTextVsBg} : 1 |`);
    else L.push(`| ${v.toUpperCase()} | „${b.id}" khối (${b.size} px) | ${b.contrastTextVsFill} : 1 | khối ${b.contrastFillVsBg} : 1 · viền ${b.contrastBorderVsBg} : 1 | — |`);
  }
  const fontBad = vs.flatMap((v) => results[v].fonts.filter((f) => f.wdthOk === false || f.tnumOk === false).map((f) => `${v}: ${f.family}`));
  L.push('', `Font: ${fontBad.length ? '**trục không có tác dụng** ở ' + fontBad.join(', ') : 'trục wdth / tnum có tác dụng (đo measureText).'}`);
  if (cmp) {
    L.push('', `## So với bản cũ (\`${rel(oldDir)}\`)`, '', '| Phương án | SSIM có chữ (1080) | PSNR có chữ | SSIM không chữ (2160) | PSNR không chữ |', '|---|---|---|---|---|');
    for (const v of vs) { const c = cmp[v] || {}; L.push(`| ${v.toUpperCase()} | ${c.coChu?.ssim ?? '—'} | ${c.coChu?.psnr ?? '—'} dB | ${c.khongChu?.ssim ?? '—'} | ${c.khongChu?.psnr ?? '—'} dB |`); }
    L.push('', 'Ảnh: `so_sanh.png` (mỗi hàng: cũ | mới | chênh lệch nhân 6).');
  }
  return L.join('\n') + '\n';
}

// ---------------- chính ----------------
async function main() {
  const { pos, opt } = parseArgs(process.argv.slice(2), { value: ['port', 'only', 'scale', 'ss', 'out', 'config', 'compare'], bool: ['draft', 'nosheets', 'keep'], tool: 'kit/thumbs/make_thumbs.mjs' });
  const name = pos[0];
  if (!name) throw new UserError('Thiếu tên dự án.', 'Ví dụ: node kit/thumbs/make_thumbs.mjs toenail_island --port 8970');
  checkName(name, 'Tên dự án');
  if (opt.port === undefined) throw new UserError('Thiếu --port.', 'Luôn ghi cổng, ví dụ --port 8970 (hai lệnh chạy cùng lúc phải khác cổng).');
  const port = portOpt(opt);
  const cfgFile = opt.config ? path.resolve(ROOT, opt.config) : path.join(PROJECTS, name, 'thumbs.json');
  if (!fs.existsSync(cfgFile)) throw new UserError(`Không thấy ${rel(cfgFile)}.`, 'Chép mẫu kit/thumbs/templates/thumbs.example.json sang projects/<dự án>/thumbs.json rồi sửa (xem kit/thumbs/README.md).');
  const cfg = readJSON(cfgFile, 'thumbs.json');
  if (!cfg.variants || !Object.keys(cfg.variants).length) throw new UserError('thumbs.json chưa có "variants".', 'Khai ít nhất một phương án, ví dụ "variants": { "a": { … } }.');
  const draft = !!opt.draft;
  const scale = draft ? 1 : numOpt(opt, 'scale', cfg.scale ?? 2, { min: 1, max: 2, int: true });
  const ss = numOpt(opt, 'ss', cfg.ss ?? 2, { min: 1, max: 4, int: true });
  const OUT = path.resolve(ROOT, opt.out || (draft ? `projects/${name}/out/thumbs_draft` : path.join('projects', name, cfg.out || 'out/thumbs')));
  fs.mkdirSync(OUT, { recursive: true });
  const TMP = path.join(OUT, '_tmp_work');
  const all = Object.keys(cfg.variants);
  const only = opt.only ? String(opt.only).split(',').map((s) => s.trim()).filter(Boolean) : all;
  for (const v of only) if (!cfg.variants[v]) throw new UserError(`Không có phương án "${v}" trong ${rel(cfgFile)}.`, `Đang có: ${all.join(', ')}`);
  const W = 1080 * scale, H = 1920 * scale;
  const safe = { ...SAFE_DEF, ...(cfg.safe || {}) };
  let facts = null; try { facts = JSON.parse(fs.readFileSync(path.join(PROJECTS, name, 'facts.json'), 'utf8')).facts; } catch {}

  const repFile = path.join(OUT, 'bao_cao.json');
  let prev = {}; try { prev = JSON.parse(fs.readFileSync(repFile, 'utf8')).variants || {}; } catch {}
  const results = { ...prev }, rules = {};
  try {
    for (const v of only) {
      const vc = cfg.variants[v];
      const merged = { palette: cfg.palette, safe, accents: cfg.accents, accentMinAreaPct: cfg.accentMinAreaPct, flatMin: cfg.flatMin, ...vc };
      const workDir = path.join(TMP, `work_${v}`);
      const pp = pageProjectFor(name, v, vc.source || {}, cfg, workDir);
      const got = {};
      const onPost = async (n, q, buf) => { got[n] = { W: +q.get('w'), H: +q.get('h'), px: new Uint8Array(buf) }; };
      const project = { name: `thumb_${v}`, dir: workDir, file: pp.file, json: pp.json, outDir: OUT, workDir, only: null, pageProject: pp.file, tag: `thumb_${v}` };
      const t0 = Date.now();
      say(`thumb_${v}: dựng ${vc.source?.scene ? 'cảnh ' + vc.source.scene : 'shot ' + vc.source?.shot} (t = ${pp.t} s) ở ${W}×${H}…`);
      const ses = await openKit({ project, port, scale, onPost, extraQuery: `ss=${ss}` });
      let info;
      try { info = await ses.ev(`${PAGE}(${JSON.stringify(merged)}, ${JSON.stringify(pp.t)}, ${JSON.stringify(vc.source?.camera || null)})`, { timeout: 900000 }); }
      finally { await ses.close(); }
      if (!got.plain || !got.text) throw new UserError(`thumb_${v}: trang không gửi ảnh về.`, 'Chạy lại; nếu vẫn lỗi, mở trang kit trong Chrome để xem lỗi.');
      const tag = `thumb_${v}`;
      const fText = path.join(OUT, `${tag}_${W}x${H}.png`), fPlain = path.join(OUT, `${tag}_noText_${W}x${H}.png`);
      fs.writeFileSync(fPlain, await encodePNG(got.plain.px, got.plain.W, got.plain.H));
      fs.writeFileSync(fText, await encodePNG(got.text.px, got.text.W, got.text.H));
      const f1080 = path.join(OUT, `${tag}_1080x1920.png`), fJpg = path.join(OUT, `${tag}_1080x1920.jpg`);
      if (scale !== 1) ff(['-i', fText, '-vf', 'scale=1080:1920:flags=lanczos', f1080]);
      // JPG sRGB 4:2:0 → giảm chất lượng tới khi ≤ 2 MB
      for (const q of [2, 3, 4, 5, 6, 8]) {
        ff(['-i', fText, '-vf', 'scale=1080:1920:flags=lanczos,format=yuvj420p', '-q:v', String(q), fJpg]);
        info.jpgQ = q; if (fs.statSync(fJpg).size <= 2 * 1024 * 1024) break;
      }
      info.jpgBytes = fs.statSync(fJpg).size;
      info.seconds = Math.round((Date.now() - t0) / 100) / 10;
      info.source = vc.source; info.t = pp.t; info.scale = scale; info.ss = ss;
      results[v] = info;
      const e = info.checks.safe.extent;
      say(`thumb_${v}: ${info.seconds} s · ${e ? `chữ x ${e.x0}–${e.x1}, y ${e.y0}–${e.y1}` : 'không chữ'} · máy ${JSON.stringify(info.camera)}`);
    }
  } finally {
    if (!opt.keep) { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { warn(`không xoá được ${rel(TMP)} (Windows còn khoá file) — xoá tay sau.`); } }
  }
  for (const v of Object.keys(results)) if (cfg.variants[v]) rules[v] = textRules(cfg.variants[v].text || [], facts);
  const vs = all.filter((v) => results[v]);
  const masters = vs.map((v) => path.join(OUT, `thumb_${v}_${W}x${H}.png`));
  if (!opt.nosheets && masters.every((f) => fs.existsSync(f))) { sheets(OUT, vs, masters, safe, (v) => { const f = cfg.variants[v].focus; return Array.isArray(f) ? f : f ? [f] : []; }); say(`ảnh kiểm: ${rel(path.join(OUT, 'kiem_tra_160px.png'))}, kiem_tra_vung_an_toan.png`); }
  let cmp = null; const oldDir = opt.compare ? path.resolve(ROOT, opt.compare) : null;
  if (oldDir) { cmp = compareWith(OUT, oldDir, vs); say('so với bản cũ: ' + vs.map((v) => `${v} SSIM ${cmp[v]?.coChu?.ssim ?? '—'} / PSNR ${cmp[v]?.coChu?.psnr ?? '—'} dB`).join(' · ')); }
  const vres = Object.fromEntries(vs.map((v) => [v, results[v]]));
  fs.writeFileSync(repFile, JSON.stringify({ project: name, config: rel(cfgFile), time: new Date().toISOString(), size: `${W}x${H}`, variants: vres, rules, compare: cmp }, null, 1));
  fs.writeFileSync(path.join(OUT, 'CHECKLIST_TU_DONG.md'), checklistMD(name, cfg, vres, rules, cmp, oldDir));
  // tóm tắt dòng lệnh
  for (const v of vs) {
    const r = vres[v], c = r.checks, t = rules[v];
    const bad = [];
    if (c.focus && !c.focus.pass) bad.push('tiêu điểm không sáng nhất');
    if (c.textOnFocus && !c.textOnFocus.pass) bad.push('chữ đè tiêu điểm');
    if (!c.safe.pass) bad.push('chữ ra ngoài vùng an toàn');
    if (!c.accents.every((a) => a.pass)) bad.push('màu nhấn > 1 chỗ');
    if (!c.flat.pass) bad.push('ít nền phẳng');
    if (t.words > 3 || t.numbers > 1 || t.lines > 2 || t.fonts.length > 2) bad.push('quá nhiều chữ / dòng / font');
    if (t.facts.some((f) => !f.pass)) bad.push('số chưa có fact verified');
    say(`${v.toUpperCase()}: ${bad.length ? 'CẦN XEM — ' + bad.join(', ') : 'các mục đo được đều Đạt'}`);
  }
  say(`Xong → ${rel(OUT)} (CHECKLIST_TU_DONG.md, bao_cao.json). Mở kiem_tra_160px.png và ảnh 1080×1920 ra xem trước khi duyệt.`);
  return 0;
}

runMain(main);
