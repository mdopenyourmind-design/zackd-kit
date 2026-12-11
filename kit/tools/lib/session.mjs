// session.mjs — một "phiên kit": server tĩnh + MỘT tiến trình Chrome mới + trang kit đã KIT.ready + hàm trợ giúp trong trang.
import fs from 'fs';
import { UserError, pageURL, sleep, writeReport } from './common.mjs';
import { startServer } from './server.mjs';
import { angleMatches, launchChrome } from './chrome.mjs';

// Kiểm backend đồ họa thật sự đang chạy (chuỗi renderer WebGL). Không khớp → cảnh báo TO (không âm thầm rơi về
// D3D11) và ghi _work/reports/backend.json để build.mjs in vào bảng tóm tắt.
const warnedBackend = new Set();
function checkBackend(project, want, gpu) {
  const ok = angleMatches(gpu, want);
  const note = ok ? (want === 'vulkan' ? '' : `backend ${want} do KIT_ANGLE/--angle chọn — trên NVIDIA + D3D11 ảnh có thể lệch ±1 LSB chập chờn giữa các lần vẽ`) : `yêu cầu ${want} nhưng Chrome đang chạy: ${gpu}`;
  try { writeReport(project, 'backend', { ok, want, gpu, note, summary: `${want}${ok ? '' : ' → KHÔNG KHỚP'} · ${gpu}` }); } catch {}
  if (!ok && !warnedBackend.has(gpu)) {
    warnedBackend.add(gpu);
    const bar = '!'.repeat(78);
    console.log(`\n${bar}\n!! CẢNH BÁO BACKEND ĐỒ HỌA: đã yêu cầu ANGLE "${want}" nhưng Chrome đang vẽ bằng:\n!!   ${gpu}\n!! Ảnh vẫn ra nhưng KHÔNG đảm bảo tất định (D3D11 + NVIDIA lệch ±1 LSB chập chờn).\n!! Cách sửa: cập nhật driver GPU / Chrome; hoặc chủ động chọn backend bằng KIT_ANGLE=d3d11 hay --angle d3d11.\n${bar}\n`);
  } else if (ok && want !== 'vulkan' && !warnedBackend.has(gpu)) {
    warnedBackend.add(gpu);
    console.log(`CẢNH BÁO: ${note}.`);
  }
  return ok;
}

// Hàm chạy TRONG trang (chuỗi). Không sửa lõi: chỉ dùng API window.KIT; riêng "tắt lớp chữ" dùng KIT.hud nếu lõi có,
// nếu chưa có thì tạm thay engine.drawOverlay của bản engine này (không đụng file lõi).
const PAGE_HELPERS = String.raw`
(() => {
  const E = KIT.engine;
  const hasHud = Object.getOwnPropertyDescriptor(KIT, 'hud') || typeof KIT.setHud === 'function';
  const H = {
    hudMethod: typeof KIT.setHud === 'function' ? 'KIT.setHud (lõi ' + KIT.version + ')' : hasHud ? 'KIT.hud (lõi)' : 'tạm thay engine.drawOverlay (lõi chưa có cờ tắt chữ)',
    gpu() {
      const gl = E.renderer.getContext(); const x = gl.getExtension('WEBGL_debug_renderer_info');
      return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    },
    setHud(on) {
      if (typeof KIT.setHud === 'function') return KIT.setHud(on);
      if (hasHud) { KIT.hud = on; return; }
      if (on) { delete E.drawOverlay; return; }
      E.drawOverlay = function () { const g = this.g2d; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.format.W, this.format.H); this.overlayTex.needsUpdate = true; };
    },
    async grab(t, name) {
      await KIT.renderAt(t);
      const px = KIT.readPixels();
      const r = await fetch('/__m3/' + encodeURIComponent(name), { method: 'POST', body: px });
      if (!r.ok) throw new Error('Ghi khung lỗi: ' + await r.text());
      return 1;
    },
    async hash(t) {
      await KIT.renderAt(t);
      const px = KIT.readPixels();
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', px));
      return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
    },
    // thống kê độ sáng (luma Rec.709 trên giá trị sRGB đã mã hóa, 0..1)
    async stats(t, hud) {
      H.setHud(hud);
      try {
        await KIT.renderAt(t);
        const px = KIT.readPixels(); const n = px.length / 4;
        let s = 0, s2 = 0, white = 0, black = 0;
        for (let i = 0; i < px.length; i += 4) {
          const y = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          s += y; s2 += y * y; if (y > 0.95) white++; if (y < 0.02) black++;
        }
        const mean = s / n;
        // mờ tiền cảnh: post của M2 (core/look.js) có stats() cho khung vừa vẽ; post mặc định của lõi thì không
        const ps = E.post && typeof E.post.stats === 'function' ? E.post.stats() : null;
        return { mean, std: Math.sqrt(Math.max(0, s2 / n - mean * mean)), whitePct: 100 * white / n, blackPct: 100 * black / n,
          fgBlurPct: ps ? ps.fgBlurPct : null, blurPct: ps ? ps.blurPct : null, post: (E.post && E.post.name) || 'không tên' };
      } finally { H.setHud(true); }
    },
    // hộp chữ: hộp KHAI BÁO (KIT.textBoxesAt, khi KIT.textBoxProviders() > 0) + hộp ĐO từ alpha lớp 2D (bắt overlay không khai báo).
    async textBoxes(t) {
      const providers = typeof KIT.textBoxProviders === 'function' ? KIT.textBoxProviders() : (typeof KIT.textBoxesAt === 'function' ? -1 : 0);
      let declared = [];
      if (providers !== 0 && typeof KIT.textBoxesAt === 'function') {
        const b = await KIT.textBoxesAt(t);
        declared = (b || []).map((o) => ({ id: o.id ?? o.text ?? 'chu', text: o.text ?? '', x: o.x, y: o.y, w: o.w, h: o.h, source: o.source || 'khai báo' }));
      }
      const measured = await H.alphaBoxes(t);
      // hộp đo nằm phần lớn (≥ 60 %) trong một hộp khai báo → coi là đã khai báo
      const inside = (m) => declared.some((d) => { const ix = Math.max(0, Math.min(m.x + m.w, d.x + d.w) - Math.max(m.x, d.x)), iy = Math.max(0, Math.min(m.y + m.h, d.y + d.h) - Math.max(m.y, d.y)); return ix * iy >= 0.6 * m.w * m.h; });
      const undeclared = measured.filter((m) => !inside(m));
      return { providers, declared, measured, undeclared, boxes: [...declared, ...undeclared] };
    },
    async alphaBoxes(t) {
      H.setHud(true);
      const keep = KIT.guides; KIT.guides = false;
      await KIT.renderAt(t);
      KIT.guides = keep;
      const W = E.format.W, Hh = E.format.H, C = Math.max(4, Math.round(6 * E.format.u));
      const a = E.g2d.getImageData(0, 0, W, Hh).data;
      const cw = Math.ceil(W / C), ch = Math.ceil(Hh / C), cell = new Uint8Array(cw * ch);
      for (let y = 0; y < Hh; y++) { const row = y * W * 4, cy = ((y / C) | 0) * cw; for (let x = 0; x < W; x++) if (a[row + x * 4 + 3] > 24) cell[cy + ((x / C) | 0)] = 1; }
      // nở 2 ô để gộp chữ cái thành cụm chữ, rồi tìm thành phần liên thông
      const R = 2, dil = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (cell[y * cw + x])
        for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < cw && Y < ch) dil[Y * cw + X] = 1; }
      const seen = new Uint8Array(cw * ch), boxes = [], st = [];
      for (let i = 0; i < dil.length; i++) {
        if (!dil[i] || seen[i]) continue;
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cnt = 0; st.push(i); seen[i] = 1;
        while (st.length) {
          const k = st.pop(), x = k % cw, y = (k / cw) | 0;
          if (cell[k]) { cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const j = Y * cw + X; if (dil[j] && !seen[j]) { seen[j] = 1; st.push(j); } }
        }
        if (cnt >= 2) boxes.push({ id: 'lop2D#' + (boxes.length + 1), text: '', x: x0 * C, y: y0 * C, w: Math.min(W, (x1 + 1) * C) - x0 * C, h: Math.min(Hh, (y1 + 1) * C) - y0 * C, source: 'alpha lớp 2D' });
      }
      return boxes;
    },
  };
  window.__m3 = H;
  return { hudMethod: H.hudMethod, gpu: H.gpu() };
})()`;

// openKit({ project (từ resolveProject), port, scale, workDir, onPost, verbose }) → phiên đã sẵn sàng.
export async function openKit({ project, port, scale = 1, onPost = null, verbose = false, server = null, extraQuery = '' }) {
  fs.mkdirSync(project.workDir, { recursive: true });
  const ownServer = !server;
  const srv = server || await startServer({ port, onPost });
  let chrome = null;
  try {
    chrome = await launchChrome({ workDir: project.workDir, verbose });
    const page = await chrome.newPage();
    const url = pageURL(port, project.pageProject, { scale, extra: extraQuery });
    await page.navigate(url);
    let ok = false;
    for (let i = 0; i < 240; i++) { try { if (await page.evaluate('typeof window.KIT === "object" && !!window.KIT.ready', { timeout: 5000 })) { ok = true; break; } } catch {} await sleep(250); }
    if (!ok) {
      const lg = page.log.slice(-5).join('\n   ');
      throw new UserError('Trang kit không khởi động (không thấy window.KIT sau 60 giây).', `Mở thử ${url.replace('&render=1', '')} trong Chrome để xem lỗi.${lg ? '\n   Nhật ký trang:\n   ' + lg : ''}`);
    }
    const r = await page.evaluate('KIT.ready.then((i) => ({ ok: true, info: i }), (e) => ({ ok: false, error: String(e && e.message || e) }))', { timeout: 900000 });
    if (!r.ok) throw new UserError(`Kit báo lỗi khi nạp dự án: ${r.error}`, 'Sửa cảnh / project.json theo thông báo trên (đường dẫn cảnh tính từ project.json; id cảnh của kit nằm ở kit/scenes/<id>).');
    const h = await page.evaluate(PAGE_HELPERS);
    if (/swiftshader|basic render|llvmpipe|software/i.test(h.gpu)) throw new UserError(`Chrome đang vẽ bằng phần mềm (${h.gpu}), không dùng GPU thật.`, 'Cập nhật driver GPU, đóng các ứng dụng chiếm GPU, rồi chạy lại.');
    const backendOk = checkBackend(project, chrome.angle, h.gpu);
    return {
      info: r.info, gpu: h.gpu, hudMethod: h.hudMethod, page, url, server: srv, angle: chrome.angle, backendOk,
      ev: (expr, o) => page.evaluate(expr, o),
      async close() { try { await chrome.close(); } catch {} if (ownServer) await srv.close(); },
    };
  } catch (e) {
    if (chrome) await chrome.close().catch(() => {});
    if (ownServer) await srv.close();
    throw e;
  }
}

// danh sách mốc thời gian rải đều, căn theo khung: (k + 0,5) / n của độ dài
export function spreadTimes(info, n) {
  const out = [];
  for (let k = 0; k < n; k++) { const f = Math.min(info.frames - 1, Math.round(((k + 0.5) / n) * info.frames)); out.push(f / info.FPS); }
  return [...new Set(out)];
}
