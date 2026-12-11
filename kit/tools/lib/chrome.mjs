// chrome.mjs — mở Chrome headless (GPU thật) và nói chuyện qua CDP bằng WebSocket có sẵn của node.
// Profile và TEMP của Chrome đặt trong <dự án>/_work/chrome-<pid>-<n>/ và bị xóa khi đóng.
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { UserError, rmrf, sleep } from './common.mjs';

export function findChrome() {
  const L = process.env.LOCALAPPDATA || '', PF = process.env.ProgramFiles || 'C:/Program Files', PF86 = process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)';
  const list = [process.env.CHROME_PATH,
    path.join(PF, 'Google/Chrome/Application/chrome.exe'), path.join(PF86, 'Google/Chrome/Application/chrome.exe'), path.join(L, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].filter(Boolean);
  const exe = list.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  if (!exe) throw new UserError('Không tìm thấy Chrome.', 'Cài Google Chrome, hoặc đặt biến môi trường CHROME_PATH trỏ tới chrome.exe.');
  return exe;
}

// Backend đồ họa ANGLE của Chrome. Mặc định Vulkan: trên máy NVIDIA + D3D11, driver thay bản biên dịch shader ở nền
// vài giây sau lần dùng đầu → cùng đầu vào ra số thực lệch vài ulp → ảnh lệch ±1 LSB chập chờn (README "Tất định và
// backend đồ họa"). Ghi đè: biến môi trường KIT_ANGLE=d3d11|vulkan, hoặc cờ --angle của mọi công cụ (common.parseArgs).
export const ANGLE_BACKENDS = ['vulkan', 'd3d11', 'd3d11on12', 'gl'];
export function angleBackend() {
  const v = String(process.env.KIT_ANGLE || 'vulkan').trim().toLowerCase();
  if (!ANGLE_BACKENDS.includes(v)) throw new UserError(`KIT_ANGLE / --angle "${v}" không hợp lệ.`, `Dùng một trong: ${ANGLE_BACKENDS.join(', ')} (mặc định vulkan).`);
  return v;
}
// chuỗi renderer WebGL có khớp backend đã yêu cầu không (Vulkan: "ANGLE (NVIDIA, Vulkan 1.x …)")
export function angleMatches(gpu, want = angleBackend()) {
  const g = String(gpu || '');
  if (want === 'vulkan') return /vulkan/i.test(g);
  if (want === 'd3d11' || want === 'd3d11on12') return /direct3d11|d3d11/i.test(g);
  if (want === 'gl') return /opengl/i.test(g);
  return true;
}

let launchCount = 0;
// launchChrome({ workDir, verbose }) → { newPage(), close() }. Mỗi lần gọi = MỘT TIẾN TRÌNH Chrome mới.
export async function launchChrome({ workDir, verbose = false } = {}) {
  const exe = findChrome();
  const angle = angleBackend();
  // dọn profile sót lại của lần chạy trước bị tắt ngang (tiến trình node đã chết)
  try {
    for (const n of fs.readdirSync(workDir)) {
      const m = n.match(/^chrome-(\d+)-\d+$/); if (!m || +m[1] === process.pid) continue;
      let alive = true; try { process.kill(+m[1], 0); } catch { alive = false; }
      if (!alive) fs.rmSync(path.join(workDir, n), { recursive: true, force: true });
    }
  } catch {}
  const box = path.join(workDir, `chrome-${process.pid}-${++launchCount}`);
  const profile = path.join(box, 'profile'), tmp = path.join(box, 'tmp');
  fs.mkdirSync(profile, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  const args = ['--headless', '--enable-gpu', '--ignore-gpu-blocklist', `--use-angle=${angle}`, '--force_high_performance_gpu',
    '--force-color-profile=srgb', '--force-device-scale-factor=1',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--disable-features=CalculateNativeWinOcclusion,Translate,MediaRouter', '--disable-component-update', '--disable-sync', '--metrics-recording-only',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars',
    `--user-data-dir=${profile}`, `--disk-cache-dir=${path.join(tmp, 'cache')}`, '--remote-debugging-port=0', '--window-size=1280,1280', 'about:blank'];
  const env = { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp };
  const proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, env });
  // an toàn: node thoát đột ngột → vẫn tắt Chrome do công cụ mở (chỉ tiến trình này) và xóa profile
  const onExit = () => { try { if (proc.exitCode === null) proc.kill(); } catch {} try { fs.rmSync(box, { recursive: true, force: true }); } catch {} };
  process.once('exit', onExit);
  let stderr = '';
  const wsUrl = await new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new UserError('Chrome không mở cổng DevTools sau 30 giây.', 'Đóng bớt Chrome đang treo (chỉ những cửa sổ do công cụ mở), rồi chạy lại.')), 30000);
    proc.stderr.on('data', (d) => { stderr += d; const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(to); resolve(m[1]); } });
    proc.once('exit', (c) => { clearTimeout(to); reject(new UserError(`Chrome thoát ngay (mã ${c}).`, 'Kiểm tra Chrome chạy được bình thường trên máy; xem thêm: ' + stderr.slice(-400))); });
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new UserError('Không kết nối được DevTools của Chrome.', 'Chạy lại lệnh.')); });
  let id = 0; const waiting = new Map(); const listeners = new Set();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.rej(new Error(m.error.message)) : w.res(m.result); return; }
    for (const fn of listeners) fn(m);
  };
  ws.onclose = () => { for (const w of waiting.values()) w.rej(new Error('Mất kết nối với Chrome')); waiting.clear(); };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const msg = { id: ++id, method, params }; if (sessionId) msg.sessionId = sessionId;
    waiting.set(msg.id, { res, rej }); ws.send(JSON.stringify(msg));
  });

  async function newPage() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const pageLog = [];
    listeners.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.consoleAPICalled') {
        const s = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        pageLog.push(`[${m.params.type}] ${s}`);
        if (verbose || m.params.type === 'error') console.log(`  [trang ${m.params.type}] ${s}`);
      } else if (m.method === 'Runtime.exceptionThrown') {
        const s = m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text;
        pageLog.push(`[exception] ${s}`); console.log(`  [trang lỗi] ${s}`);
      }
    });
    await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId);
    const evaluate = async (expression, { timeout = 600000 } = {}) => {
      let timer;
      const r = await Promise.race([
        send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId),
        new Promise((_, rej) => { timer = setTimeout(() => rej(new UserError(`Trang không trả lời sau ${Math.round(timeout / 1000)} giây.`, 'Cảnh có thể bị treo (vòng lặp vô hạn, asset quá nặng). Mở thử trang xem trước để kiểm.')), timeout); }),
      ]).finally(() => clearTimeout(timer));
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const navigate = (url) => send('Page.navigate', { url }, sessionId);
    return { sessionId, targetId, evaluate, navigate, log: pageLog, close: () => send('Target.closeTarget', { targetId }).catch(() => {}) };
  }

  async function close() {
    try { await Promise.race([send('Browser.close'), sleep(3000)]); } catch {}
    await new Promise((r) => { if (proc.exitCode !== null) r(); else { proc.once('exit', r); setTimeout(r, 6000); } });
    if (proc.exitCode === null) { try { proc.kill(); } catch {} await sleep(500); }
    try { ws.close(); } catch {}
    await sleep(300);
    await rmrf(box);
    process.off('exit', onExit);
  }
  return { newPage, close, proc, box, angle };
}
