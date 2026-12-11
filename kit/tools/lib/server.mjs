// server.mjs — server tĩnh gốc ROOT (để project ngoài kit/ vẫn nạp được) + điểm nhận POST /__m3/<tên> cho công cụ chụp.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { ROOT, UserError } from './common.mjs';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif',
  '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2', '.basis': 'application/octet-stream', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// startServer({ port, root, onPost(name, query, buffer) → Promise, log }) → { url, close() }
export function startServer({ port, root = ROOT, onPost = null, log = false } = {}) {
  const rootAbs = path.resolve(root);
  const server = http.createServer((req, res) => {
    let url;
    try { url = new URL(req.url, 'http://127.0.0.1'); } catch { res.writeHead(400); return res.end('bad url'); }
    if (req.method === 'POST' && url.pathname.startsWith('/__m3/')) {
      if (!onPost) { res.writeHead(404); return res.end('no handler'); }
      const parts = [];
      req.on('data', (d) => parts.push(d));
      req.on('end', async () => {
        try { await onPost(decodeURIComponent(url.pathname.slice(6)), url.searchParams, Buffer.concat(parts)); res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); }
        catch (e) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); res.end(String(e?.message || e)); }
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (url.pathname === '/') { res.writeHead(302, { location: '/kit/index.html' }); return res.end(); }
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end('bad path'); }
    let file = path.normalize(path.join(rootAbs, p));
    if (file !== rootAbs && !file.startsWith(rootAbs + path.sep)) { res.writeHead(403); return res.end('forbidden'); }
    let st = null;
    try { st = fs.statSync(file); } catch {}
    if (st && st.isDirectory()) { file = path.join(file, 'index.html'); try { st = fs.statSync(file); } catch { st = null; } }
    if (!st || !st.isFile()) { if (log) console.log(`404 ${p}`); res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(`Không có file: ${p}`); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
    if (log) console.log(`200 ${p}`);
  });
  server.keepAliveTimeout = 60000;
  return new Promise((resolve, reject) => {
    server.once('error', (e) => {
      if (e.code === 'EADDRINUSE') reject(new UserError(`Cổng ${port} đang bị chiếm (có thể một lần chạy khác còn mở).`, `Đợi lần chạy kia xong, hoặc thêm --port ${port + 1} (tránh 8765 và 8795–8799).`));
      else if (e.code === 'EACCES') reject(new UserError(`Không được mở cổng ${port}.`, 'Chọn cổng khác bằng --port 8851.'));
      else reject(e);
    });
    server.listen(port, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${port}`, server,
        close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); setTimeout(r, 2000); }),
      });
    });
  });
}
