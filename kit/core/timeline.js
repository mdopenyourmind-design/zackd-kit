// timeline.js — timeline nhiều cảnh, HÀM THUẦN của t (không trạng thái, không đồng hồ).
// Dữ liệu vào: [{ id, scene, start?, dur, transition?, offset?, params? }]
//   transition mô tả cách cảnh này VÀO từ cảnh trước:
//     'cut' (mặc định) | 'dissolve' | 'dip'  hoặc  { type, dur, color?, ease? }
//   - cut:      đổi tức thì tại start.
//   - dissolve: hòa hình trong [start, start + dur]; nếu không ghi start thì cảnh này tự gối lên cuối cảnh trước dur giây.
//               Cảnh trước tiếp tục chạy (nếu đã hết thì giữ khung cuối).
//   - dip:      nháy về màu (mặc định TRANSITION.dipColor) trong [start − dur/2, start + dur/2]; không gối hình.
//   start bỏ trống = nối tiếp cảnh trước. offset = điểm vào bên trong cảnh (giây), mặc định 0.
import { TRANSITION } from './tokens.js';
import { FPS } from './format.js';
import { clamp, getEase } from './util.js';

export function normalizeTransition(tr) {
  if (tr == null || tr === '' || tr === 'cut') return { type: 'cut', dur: 0 };
  const o = typeof tr === 'string' ? { type: tr } : { ...tr };
  let type = String(o.type || 'cut').toLowerCase();
  if (type === 'dip-to-black' || type === 'diptoblack' || type === 'dip_to_black' || type === 'fade') type = 'dip';
  if (type === 'crossfade' || type === 'mix') type = 'dissolve';
  if (type === 'cut') return { type: 'cut', dur: 0 };
  if (type === 'dissolve') return { type, dur: Math.max(0, o.dur ?? TRANSITION.dissolveDur), ease: o.ease || 'linear' };
  if (type === 'dip') return { type, dur: Math.max(0, o.dur ?? TRANSITION.dipDur), ease: o.ease || 'linear', color: o.color || TRANSITION.dipColor };
  throw new Error(`timeline: kiểu chuyển cảnh không hỗ trợ "${o.type}" (dùng cut | dissolve | dip)`);
}

// createTimeline(items) → đối tượng timeline. items phải có dur (engine điền từ scene.duration nếu thiếu).
export function createTimeline(items, { fps = FPS } = {}) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('timeline: cần ít nhất một cảnh');
  const warnings = [];
  const entries = [];
  let prevEnd = 0;
  items.forEach((it, index) => {
    const dur = Number(it.dur);
    if (!(dur > 0)) throw new Error(`timeline: cảnh #${index} (${it.id || it.scene}) thiếu dur > 0`);
    let transition = normalizeTransition(it.transition);
    if (index === 0 && transition.type !== 'cut') { warnings.push(`cảnh đầu "${it.id}" không có cảnh trước: bỏ chuyển cảnh ${transition.type}`); transition = { type: 'cut', dur: 0 }; }
    let start = it.start;
    if (start == null) start = transition.type === 'dissolve' ? prevEnd - transition.dur : prevEnd;
    start = Number(start);
    if (!Number.isFinite(start) || start < 0) throw new Error(`timeline: start không hợp lệ ở cảnh "${it.id}"`);
    const prev = entries[index - 1];
    if (prev) {
      if (start < prev.start) throw new Error(`timeline: start phải tăng dần (cảnh "${it.id}")`);
      if (start > prev.end + 1e-9) warnings.push(`khoảng trống ${(start - prev.end).toFixed(3)} s trước "${it.id}": giữ khung cuối của "${prev.id}"`);
      if (transition.type === 'dissolve' && prev.end < start + transition.dur - 1e-9) warnings.push(`dissolve vào "${it.id}": "${prev.id}" hết trước khi hòa xong, sẽ giữ khung cuối`);
      if (transition.type === 'cut' && prev.end > start + 1e-9) warnings.push(`"${prev.id}" bị cắt sớm ${(prev.end - start).toFixed(3)} s bởi "${it.id}"`);
    }
    const e = Object.freeze({
      index, id: String(it.id ?? `${it.scene}#${index}`), scene: it.scene, start, dur, end: start + dur,
      offset: Number(it.offset) || 0, transition: Object.freeze(transition), params: it.params || {},
      env: it.env ?? null,          // nền dùng chung (kit/env, đọc ở core/look.js); null = studio như cũ
    });
    entries.push(e);
    prevEnd = e.end;
  });
  const duration = entries.reduce((m, e) => Math.max(m, e.end), 0);
  const frames = Math.round(duration * fps);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const find = (ref) => (typeof ref === 'number' ? entries[ref] : byId.get(ref));

  const localOf = (e, t) => clamp(t - e.start, 0, e.dur) + e.offset;

  // Trạng thái tại t: các lớp cần vẽ (1 hoặc 2) với trọng số, và lượng nháy màu.
  function at(tIn) {
    const t = clamp(Number(tIn) || 0, 0, duration);
    let i = 0;
    for (let k = 0; k < entries.length; k++) if (entries[k].start <= t) i = k;
    const cur = entries[i];
    const out = { t, index: i, layers: [{ index: i, entry: cur, tLocal: localOf(cur, t), weight: 1 }], dip: 0, dipColor: null, transition: 'none', progress: 0 };
    const tr = cur.transition;
    if (i > 0 && tr.type === 'dissolve' && tr.dur > 0 && t < cur.start + tr.dur) {
      const k = getEase(tr.ease)(clamp((t - cur.start) / tr.dur));
      const prev = entries[i - 1];
      out.layers = [{ index: i - 1, entry: prev, tLocal: localOf(prev, t), weight: 1 - k }, { index: i, entry: cur, tLocal: localOf(cur, t), weight: k }];
      out.transition = 'dissolve'; out.progress = k;
      return out;
    }
    if (i > 0 && tr.type === 'dip' && tr.dur > 0 && t < cur.start + tr.dur / 2) {   // nửa sau của nháy: hiện dần cảnh mới
      const k = clamp((t - cur.start) / (tr.dur / 2));
      out.dip = 1 - getEase(tr.ease)(k); out.dipColor = tr.color; out.transition = 'dip'; out.progress = 0.5 + 0.5 * k;
      return out;
    }
    const next = entries[i + 1];
    if (next && next.transition.type === 'dip' && next.transition.dur > 0 && t >= next.start - next.transition.dur / 2) { // nửa đầu: tối dần cảnh cũ
      const d = next.transition.dur / 2, k = clamp((t - (next.start - d)) / d);
      out.dip = getEase(next.transition.ease)(k); out.dipColor = next.transition.color; out.transition = 'dip'; out.progress = 0.5 * k;
    }
    return out;
  }

  return Object.freeze({
    entries, duration, frames, fps, warnings,
    at,
    get: find,
    // t tuyệt đối → t cục bộ của một cảnh (theo id hoặc chỉ số); ngoài khoảng của cảnh thì kẹp vào [offset, offset + dur].
    toLocal: (t, ref) => { const e = find(ref); if (!e) throw new Error(`timeline: không có cảnh "${ref}"`); return localOf(e, t); },
    // t cục bộ → t tuyệt đối.
    toGlobal: (tLocal, ref) => { const e = find(ref); if (!e) throw new Error(`timeline: không có cảnh "${ref}"`); return e.start + (tLocal - e.offset); },
    frameTime: (f) => f / fps,
    describe: () => entries.map((e) => ({ id: e.id, scene: e.scene, start: e.start, dur: e.dur, end: e.end, transition: { ...e.transition } })),
  });
}
