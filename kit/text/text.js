// text.js — plugin M4 "Chữ": phụ đề karaoke theo preset, tiêu đề hook, nhãn bám điểm 3D, thẻ số / so sánh / bước / cảnh báo,
// kiểm vùng an toàn + quy tắc tiếng Đức, hộp chữ cho QA, SRT.
// Nạp: project.json  "plugins": ["core/look.js", "text/text.js"]
// Dữ liệu (xem text/README.md):
//   project.json "text": { preset, style, captions, titles, labels, counters, compare, steps, alerts, voice, options }  — mốc t TOÀN PHIM
//     (hoặc "text": "text.json" / "text": { "src": "text.json", … })
//   cảnh: export const config = { text: { …như trên, anchors, subjects, avoid } }  — mốc tLocal của cảnh
//   timeline item: "params": { "text": { … } }  — như cảnh (trộn đè lên config.text của cảnh; vd. chỉ đổi preset)
// Mọi lựa chọn cỡ chữ / wdth / ngắt dòng / bề rộng khung tính MỘT lần ở build(); mỗi khung chỉ tính alpha / tỉ lệ / dời theo t.
import * as CAP from './captions.js';
import * as LAB from './labels.js';
import * as FONTS from './fonts.js';
import * as P from './presets.js';
import * as GFX from './graphics.js';
import * as SOL from './solver.js';
import * as S from './spacing.js';

export const VERSION = '0.3.0';
export const FAMILY = 'KitMontserrat';               // họ của preset classic (giữ tên cũ cho mã ngoài)
const clamp = P.clamp, easeOut = P.easeOutCubic;

export const DEFAULTS = Object.freeze({
  captionY: null,             // tương thích 0.1: ghi đè y của preset
  captionMinSizeU: null,      // tương thích 0.1: ghi đè minU
  captionFitSizeU: null,      // tương thích 0.1: ghi đè fitSizeU
  labelSizeU: 46,             // ≥ TYPE.labelMinSizeU (44)
  subjectRadiusU: 110,
  hideCaptionsDuringTitle: true,
  srt: 'phrases',
  lead: 1 / 60,               // bù sớm hình so với tiếng (giây): từ sáng lên sớm 1 khung
  maxCPS: 17,                 // trần tốc độ đọc tiếng Đức (ký tự / giây, Netflix DE)
  germanChecks: true,
});

// Tương thích 0.1: nạp font Montserrat (preset classic). Mặc định 0.2 nạp theo preset trong load().
export async function loadFonts(families = ['montserrat']) {
  await FONTS.loadFamilies(families);
}

// Đọc khối "text" của project.json (và file phụ, voice.json).
async function loadProjectText() {
  if (typeof location === 'undefined') return {};
  const Q = new URLSearchParams(location.search);
  if (!Q.get('project')) return {};
  const pu = new URL(Q.get('project'), new URL('.', location.href));
  const getJSON1 = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} ${u}`); return r.json(); });
  const getJSON = (u) => getJSON1(u).catch((e) => { const s = String(u); return /\/_work\/only_[^/]+\//.test(s) ? getJSON1(s.replace(/\/_work\/only_[^/]+\//, '/')) : Promise.reject(e); });
  const proj = await getJSON1(pu);
  let text = proj.text || {}, base = pu;
  if (typeof text === 'string') { base = new URL(text, pu); text = await getJSON(base); }
  else if (text.src) { const sb = new URL(text.src, pu); text = { ...(await getJSON(sb)), ...text }; }
  const out = { ...text, voiceEntries: [], _proj: proj, _pu: pu.href };
  const voices = text.voice ? (Array.isArray(text.voice) ? text.voice : [text.voice]) : [];
  for (const v of voices) {
    const spec = typeof v === 'string' ? { file: v } : v;
    out.voiceEntries.push(...CAP.fromVoice(await getJSON(new URL(spec.file, base)), { offset: spec.offset || 0, unit: spec.unit }));
  }
  return out;
}

const specName = (s) => (typeof s === 'string' ? s : s && typeof s === 'object' ? s.name || s.preset || P.DEFAULT_PRESET : P.DEFAULT_PRESET);

// Preset được dùng ở đâu đó trong dự án (project, params timeline, config.text của cảnh) → để chỉ nạp font cần thiết.
async function presetsInUse(raw) {
  const names = new Set([specName(raw.preset)]);
  const items = raw._proj?.timeline || raw._proj?.scenes || [];
  for (const it of items) {
    if (it.params?.text?.preset) names.add(specName(it.params.text.preset));
    try {
      const s = String(it.scene);
      const url = s.endsWith('.js') || s.includes('/') ? new URL(s, raw._pu) : new URL(`../scenes/${s}/scene.js`, import.meta.url);
      const m = await import(url.href), mod = m.default && !m.id ? m.default : m;
      if (mod.config?.text?.preset) names.add(specName(mod.config.text.preset));
    } catch { /* cảnh không nạp được ở đây: lõi sẽ báo lỗi riêng */ }
  }
  return [...names].filter((n) => P.PRESETS[n]);
}

// màu → [r, g, b, a]
function rgba(c) {
  if (Array.isArray(c)) return c;
  const s = String(c).trim();
  if (s[0] === '#') { const h = s.length === 4 ? s.slice(1).split('').map((x) => x + x).join('') : s.slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1]; }
  const m = s.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(',').map(Number); return [v[0], v[1], v[2], v[3] ?? 1]; }
  return [255, 255, 255, 1];
}
const mixCol = (a, b, k) => { const A = rgba(a), B = rgba(b); return `rgba(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)},${(A[3] + (B[3] - A[3]) * k).toFixed(3)})`; };

export function createText({ format, tokens, util, engine }) {
  const { SAFE, TYPE, COLOR } = tokens, u = format.u;
  const st = { raw: {}, model: null, warnings: [], seen: new Set(), fontCheck: null, families: [] };
  const mg = util.makeCanvas(16, 16).g;
  const R = {
    top: SAFE.top * u, bottom: SAFE.bottom * u, x0: SAFE.textX0 * u, x1: SAFE.textX1 * u, xTop: format.W - SAFE.textX0 * u,
    rightColY: SAFE.rightColY * u, label0: SAFE.label[0] * u, label1: SAFE.label[1] * u, subjectBottom: SAFE.subject[1] * u,
    W: format.W, H: format.H,
  };
  const warn = (key, msg, t, level = 'warn') => {
    if (st.seen.has(key)) return;
    st.seen.add(key); st.warnings.push({ key, msg, t: t == null ? null : Math.round(t * 1000) / 1000, level });
    console.warn(`[text]${level === 'error' ? ' LỖI:' : ''} ` + msg);
  };
  const measure = (s, font, ls = 0) => { mg.font = font; mg.letterSpacing = `${ls}px`; return mg.measureText(s); };
  // đo với textBaseline 'middle' (phụ đề / tiêu đề vẽ theo middle → asc / desc phải cùng gốc)
  const measureMid = (s, font, ls = 0) => { mg.font = font; mg.letterSpacing = `${ls}px`; mg.textBaseline = 'middle'; const m = mg.measureText(s); mg.textBaseline = 'alphabetic'; return m; };
  // U+202F (số ↔ đơn vị) vẽ rộng ≥ 0,18 em: tách chuỗi tại U+202F, đặt khoảng = max(bề rộng thật, 0,18·cỡ)
  const NN = ' ';
  // Khoảng U+202F tính theo MỰC: + phần viền / bóng cứng hai bên (extra) để chữ có viền không dính "37,5°C".
  const nnGap = (font, ls, fs, extra = 0) => Math.max(measure(NN, font, ls).width, 0.18 * fs) + extra;
  // Dấu cách giữa từ: đo thật theo font + letterSpacing (cache theo chuỗi font)
  const spaceCache = new Map();
  const spaceW = (font, ls) => { const k = `${font}|${ls}`; if (!spaceCache.has(k)) spaceCache.set(k, measure(' ', font, ls).width); return spaceCache.get(k); };
  // Đoạn chữ của một nhóm (nhiều từ cùng khóa, mảnh tách tại U+202F) → [{ s, x }] + bề rộng; khoảng giữa từ = gin, giữa mảnh = nnGap
  function segsOf(words, font, ls, fs, gin, extra) {
    const segs = []; let x = 0;
    words.forEach((w, wi) => {
      if (wi > 0) x += gin;
      String(w).split(NN).forEach((p, pi) => { if (pi > 0) x += nnGap(font, ls, fs, extra); if (p) { segs.push({ s: p, x }); x += measure(p, font, ls).width; } });
    });
    return { segs, w: x };
  }
  const drawSegs = (g, op, gp, x, y) => { for (const sg of gp.segs) g[op](sg.s, x + sg.x, y); };
  const K = { u, W: format.W, COLOR, R, measure, measureMid, warn, parse: CAP.parseMarkup, upperDE: CAP.upperDE };

  // ---------- preset ----------
  const presetCache = new Map();
  function presetOf(spec, style) {
    const key = JSON.stringify([spec ?? null, style ?? null]);
    if (!presetCache.has(key)) presetCache.set(key, P.resolvePreset(spec, style, warn));
    return presetCache.get(key);
  }
  const compatStyle = (o) => { const s = {}; if (o.captionY != null) s.y = o.captionY; if (o.captionMinSizeU != null) s.minU = o.captionMinSizeU; if (o.captionFitSizeU != null) s.fitSizeU = o.captionFitSizeU; return s; };
  function instOfLayer(L) { return engine.instances[L.index] || engine.instances.find((i) => i.ctx === L.ctx); }
  function sceneText(inst) {
    const a = inst.ctx.config?.text, b = inst.ctx.params?.text;
    return a || b ? { ...(a || {}), ...(b || {}) } : null;
  }
  function presetForInst(inst, base) {
    const ct = sceneText(inst), raw = st.raw;
    if (!ct || (!ct.preset && !ct.style)) return base;
    return presetOf(ct.preset ?? raw.preset, P.deepMerge(P.deepMerge(compatStyle(st.model0.o), raw.style), ct.style));
  }
  function presetAt(t, base) {
    const stt = engine.timeline.at(t);
    const L = [...stt.layers].sort((a, b) => b.weight - a.weight)[0];
    return L ? presetForInst(engine.instances[L.index], base) : base;
  }

  // ---------- phép đo phụ đề ----------
  function capFont(Pp, fs, wd, grad = 'g0') {
    switch (Pp.family) {
      case 'archivo': return `${Pp.weight} ${fs}px KitArchivo_w${wd}`;
      case 'robotoflex': return `${Pp.weight} ${fs}px KitRobotoFlex_w${wd}_${grad}`;
      case 'rubik': return `${Pp.weight} ${fs}px KitRubik`;
      default: return `${Pp.weight} ${fs}px KitMontserrat`;
    }
  }
  function wdthSteps(Pp) {
    if (!Pp.wdth) return [null];
    const all = Pp.family === 'archivo' ? FONTS.ARCHIVO_WDTH : Pp.family === 'robotoflex' ? FONTS.ROBOTO_WDTH : null;
    if (!all) return [null];
    const s = all.filter((w) => w <= Pp.wdth[0] + 1e-9 && w >= Pp.wdth[1] - 1e-9);
    return s.length ? s : [all.reduce((b, w) => (Math.abs(w - Pp.wdth[0]) < Math.abs(b - Pp.wdth[0]) ? w : b), all[0])];
  }
  const kOf = (Pp, fs) => fs / (Pp.sizeU * u);
  // Khoảng giữa từ (spacing.js): G = dấu cách thật của font, kẹp 0,25–0,30 em, đo giữa hai mép MỰC.
  // Phần mực thừa ngoài hộp advance của một nhóm: eL / eR (viền, bóng cứng bên phải, mép khối + xoay, nửa đệm viên pill).
  function inkExt(Pp, fs, isBlock) {
    const k = kOf(Pp, fs), stroke = Pp.strokeU * u * k, shx = Pp.shadow?.type === 'hard' ? Pp.shadow.dxU * u * k : 0;
    if (Pp.active.type === 'pill') { const e = stroke + 0.25 * Pp.active.padXU * u * k; return { eL: e, eR: e }; }
    if (isBlock) { const KY = Pp.key, e = (KY.borderU || 0) * u * k * 0.5 + Math.abs(Math.sin(KY.rot || 0)) * fs * (KY.h || 1.2) / 2; return { eL: e, eR: e + shx }; }
    return { eL: stroke, eR: stroke + shx };
  }
  function groupsOf(words, fs, wd, Pp) {
    const out = [];
    // gộp từ cùng khóa thành một nhóm chỉ khi nhóm vẽ thành MỘT khối / viên (block, pill); kiểu màu (kinetic) tách từng từ
    const merge = Pp.key.type === 'block' || Pp.key.type === 'pill';
    for (const w of words) {
      const prev = out[out.length - 1];
      if (merge && w.key && prev && prev.key === w.key) { prev.words.push(w); continue; }
      out.push({ key: w.key, words: [w] });
    }
    const k = kOf(Pp, fs), font = capFont(Pp, fs, wd), ls = Pp.letterSpacingU * u * k;
    const stroke = Pp.strokeU * u * k, shx = Pp.shadow?.type === 'hard' ? Pp.shadow.dxU * u * k : 0;
    const pad = Pp.key.type === 'block' ? Pp.key.padU * u * k : 0;
    const G = S.wordGap(spaceW(font, ls), fs);
    for (const gp of out) {
      gp.text = gp.words.map((w) => w.w).join(' ');
      gp.t0 = gp.words[0].t0; gp.t1 = gp.words[gp.words.length - 1].t1;
      const isBlock = Pp.key.type === 'block' && !!gp.key;
      // trong khối: chữ chỉ tô (không viền) → khoảng = G + 1 viền (để lúc chưa đọc, chữ còn viền, vẫn không dính); chữ viền: G + 2 viền + bóng
      const extra = isBlock ? stroke : 2 * stroke + shx;
      const sg = segsOf(gp.words.map((w) => w.w), font, ls, fs, G + extra, extra);
      const m = measureMid(gp.text, font, ls);
      gp.segs = sg.segs; gp.tw = sg.w; gp.w = sg.w + (gp.key ? 2 * pad : 0);
      gp.asc = m.actualBoundingBoxAscent; gp.desc = m.actualBoundingBoxDescent;
      Object.assign(gp, inkExt(Pp, fs, isBlock)); gp.G = G;
    }
    return out;
  }
  const lineWidth = (gs) => (gs.length ? S.lineAdvance(gs, gs[0].G) : 0);
  // tỉ lệ lớn nhất của từng nhóm (từ phóng lò xo × khối bật vọt lố / chữ màu bật)
  function lmaxOf(gs, Pp) {
    const peak = Pp.active.type === 'spring' || Pp.active.type === 'scale' ? (Pp.active.peak || 0) * 1.08 : 0;
    return gs.map((gp) => (1 + peak) * (gp.key && Pp.key.pop ? Math.max(1, Pp.key.pop.from ?? 1, Pp.key.type === 'block' ? 1.045 : 1) : 1));
  }
  function marginOf(gs, Pp, impact) {   // chỗ cho dòng dài ra khi từ phóng (xếp lại từng khung) / rung
    return S.reflowMargin(gs, lmaxOf(gs, Pp)) + (impact && Pp.impact ? 2 * Pp.impact.ampU * u : 0);
  }
  function capMaxW(Pp) {
    const base = (SAFE.textX1 - SAFE.textX0) * u - (PAD.l + PAD.r) * u - 4 * u;
    if (Pp.active.type === 'pill') return base - 2 * Pp.bar.padXU * u;
    return base - 2 * Pp.strokeU * u;
  }
  function needOf(words, fs, wd, Pp, impact) { const gs = groupsOf(words, fs, wd, Pp), lw = lineWidth(gs), margin = marginOf(gs, Pp, impact); return { need: lw + margin, lw, margin, gs }; }
  // Thẻ vừa khi bề rộng chữ + ít nhất MIN_POP phần chỗ cho phóng / bật; phần chỗ còn thiếu thì giảm biên độ nhấn của thẻ đó
  // (peakK < 1) thay vì hạ cỡ — từ ghép dài đứng một mình chỉ phóng nhẹ hơn.
  const MIN_POP = 0.25;
  const peakKOf = (r, maxW) => (r.margin > 0 ? clamp((maxW - r.lw) / r.margin) : 1);

  // Chọn cỡ + wdth cho MỘT thẻ (một lần): wdth giảm dần ở cỡ chuẩn → hết wdth mới hạ cỡ.
  function fitCard(c, Pp) {
    const fsB = Pp.sizeU * u, steps = wdthSteps(Pp), maxW = capMaxW(Pp);
    for (const wd of steps) { const r = needOf(c.words, fsB, wd, Pp, c.impact); if (r.lw + MIN_POP * r.margin <= maxW) return { fs: fsB, wd, gs: r.gs, peakK: peakKOf(r, maxW) }; }
    const wd = steps[steps.length - 1];
    const relaxed = (r) => r.lw + MIN_POP * r.margin;
    let fs = fsB * maxW / relaxed(needOf(c.words, fsB, wd, Pp, c.impact));
    for (let i = 0; i < 3; i++) { const n = relaxed(needOf(c.words, fs, wd, Pp, c.impact)); if (n <= maxW) break; fs *= maxW / n; }
    if (fs < Pp.minU * u - 0.01) warn(`co_${c.id}`, `phụ đề "${c.text}": đã co wdth tới ${wd ?? '—'} mà vẫn phải hạ cỡ tới ${(fs / u).toFixed(0)}u (< ${Pp.minU}u) — thêm gạch mềm U+00AD vào từ ghép`, c.t0);
    const rf = needOf(c.words, fs, wd, Pp, c.impact);
    return { fs, wd, gs: rf.gs, peakK: peakKOf(rf, maxW), shrunk: true };
  }

  // ---------- dựng mô hình (một lần, sau khi font + cảnh đã nạp) ----------
  function build() {
    const raw = st.raw || {}, o = { ...DEFAULTS, ...(raw.options || {}) };
    st.model0 = { o };
    const projPreset = presetOf(raw.preset, P.deepMerge(compatStyle(o), raw.style));
    const lead = Number(o.lead) || 0;
    let entries = [...(raw.voiceEntries || []), ...CAP.normalizeCaptions(raw.captions || [])].map((e) => ({ ...e, P: presetAt(e.t0 - lead, projPreset) }));
    const tagged = (list, x) => (list || []).map((v, i) => ({ ...v, _i: i, ...x }));
    let titles = tagged(raw.titles).map((x) => ({ ...x, id: `tieu_de_${x._i + 1}` }));
    let labels = tagged(raw.labels).map((x) => ({ ...x, id: `nhan_${x._i + 1}`, bind: x.scene ?? null }));
    let counters = tagged(raw.counters).map((x) => ({ ...x, id: `the_so_${x._i + 1}` }));
    let compares = tagged(raw.compare).map((x) => ({ ...x, id: `so_sanh_${x._i + 1}` }));
    let steps = tagged(raw.steps).map((x) => ({ ...x, id: `buoc_${x._i + 1}` }));
    let alerts = tagged(raw.alerts).map((x) => ({ ...x, id: `canh_bao_${x._i + 1}` }));
    for (const inst of engine.instances) {
      const ct = sceneText(inst); if (!ct) continue;
      const dt = inst.entry.start - inst.entry.offset, sid = inst.entry.id, Pi = presetForInst(inst, projPreset);
      const sh = (x) => ({ ...x, t0: x.t0 + dt, t1: x.t1 + dt });
      entries.push(...CAP.normalizeCaptions(ct.captions || [], { offset: dt }).map((e) => ({ ...e, P: Pi })));
      titles.push(...(ct.titles || []).map((x, i) => ({ ...sh(x), id: `${sid}/tieu_de_${i + 1}` })));
      labels.push(...(ct.labels || []).map((x, i) => ({ ...sh(x), id: `${sid}/nhan_${i + 1}`, bind: sid })));
      counters.push(...(ct.counters || []).map((x, i) => ({ ...sh(x), id: `${sid}/the_so_${i + 1}` })));
      compares.push(...(ct.compare || []).map((x, i) => ({ ...sh(x), id: `${sid}/so_sanh_${i + 1}` })));
      steps.push(...(ct.steps || []).map((x, i) => ({ ...sh(x), id: `${sid}/buoc_${i + 1}`, items: (x.items || []).map((it) => (typeof it === 'object' && it.t != null ? { ...it, t: it.t + dt } : it)) })));
      alerts.push(...(ct.alerts || []).map((x, i) => ({ ...sh(x), id: `${sid}/canh_bao_${i + 1}` })));
    }
    entries.sort((a, b) => a.t0 - b.t0);
    for (let i = 0; i + 1 < entries.length; i++) if (entries[i].t1 > entries[i + 1].t0 + 1e-6) {
      warn(`chong_cau_${i}`, `phụ đề: câu "${entries[i].text}" (${entries[i].t1.toFixed(2)} s) chồng câu sau (${entries[i + 1].t0.toFixed(2)} s) — cắt bớt câu trước`);
      entries[i] = { ...entries[i], t1: entries[i + 1].t0, words: entries[i].words.map((w) => ({ ...w, t1: Math.min(w.t1, entries[i + 1].t0), t0: Math.min(w.t0, entries[i + 1].t0) })) };
    }
    // gom thẻ theo từng đoạn liền nhau cùng preset
    let cards = [];
    for (let i = 0; i < entries.length;) {
      let j = i; while (j < entries.length && entries[j].P === entries[i].P) j++;
      const Pp = entries[i].P, part = entries.slice(i, j);
      const steps_ = wdthSteps(Pp), maxW = capMaxW(Pp), fsB = Pp.sizeU * u;
      const gStep = Pp.groupMinWdth ? steps_.filter((w) => w >= Pp.groupMinWdth).pop() ?? steps_[0] : steps_[0];
      const fits = (ws) => needOf(ws, Pp.fitSizeU * u, gStep, Pp, false).need <= maxW;
      const keepLong = (w) => needOf([w], fsB, steps_[steps_.length - 1], Pp, false).need <= maxW;
      const cs = CAP.chunkCards(part, { maxWords: Pp.maxWords, maxChars: Pp.maxChars, minDur: Pp.minDur, fits, keepLong });
      cs.forEach((c) => { c.P = Pp; c.impact = !!part[c.entry].impact; c.srcEntry = part[c.entry]; });
      cards.push(...cs);
      i = j;
    }
    cards.sort((a, b) => a.t0 - b.t0);
    for (let i = 0; i + 1 < cards.length; i++) if (cards[i].t1 > cards[i + 1].t0) cards[i].t1 = cards[i + 1].t0;
    cards = cards.filter((c) => c.t1 > c.t0 + 1e-6);
    cards.forEach((c, i) => {
      c.id = `phu_de_${i + 1}`;
      const Pp = c.P, f = fitCard(c, Pp), k = kOf(Pp, f.fs);
      c.fs = f.fs; c.wd = f.wd; c.groups = f.gs; c.total = lineWidth(f.gs); c.peakK = f.peakK ?? 1;
      c.stroke = Pp.strokeU * u * k; c.ls = Pp.letterSpacingU * u * k; c.gap = c.groups[0]?.G ?? 0;
      c.font = capFont(Pp, f.fs, f.wd);
      if (Pp.family === 'robotoflex') c.fonts = { g0: capFont(Pp, f.fs, f.wd, 'g0'), g150: capFont(Pp, f.fs, f.wd, 'g150'), gm40: capFont(Pp, f.fs, f.wd, 'gm40') };
      const rf = S.reflow(c.groups, c.gap, null);   // vị trí tĩnh (tỉ lệ 1); từng khung xếp lại theo tỉ lệ phóng trong captionLayout
      c.groups.forEach((gp, i) => { gp.gx = rf.xs[i]; });
      if (c.impact) { const kw = c.groups.find((g) => g.key); c.impactT = kw ? kw.t0 : c.t0; }
      // tốc độ đọc
      const chars = CAP.glyphLen(c.text), cps = chars / Math.max(1e-3, c.t1 - c.t0);
      if (cps > o.maxCPS + 1e-9) warn(`cps_${c.id}`, `phụ đề "${c.text}": ${cps.toFixed(1)} ký tự/giây > ${o.maxCPS} (trần đọc tiếng Đức) trong ${(c.t1 - c.t0).toFixed(2)} s — kéo dài thẻ hoặc rút gọn lời`, c.t0);
    });
    // đồ họa (dựng một lần)
    const norm = (list) => list.map((x) => ({ ...x, t0: +x.t0, t1: +x.t1 })).filter((x) => x.t1 > x.t0).sort((a, b) => a.t0 - b.t0);
    const built = {
      titles: norm(titles).map((x) => GFX.buildTitle(x, K)),
      counters: norm(counters).map((x) => GFX.buildCounter(x, K)),
      compare: norm(compares).map((x) => GFX.buildCompare(x, K)),
      steps: norm(steps).map((x) => GFX.buildSteps(x, K)),
      alerts: norm(alerts).map((x) => GFX.buildAlert(x, K)),
    };
    const gfx = [...built.titles, ...built.counters, ...built.compare, ...built.steps, ...built.alerts];
    const graphicsStyle = projPreset.graphics === 'classic' ? 'classic' : 'kit2026';
    st.layoutOn = raw.layout !== false && !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('textLayout') === '0');
    st.model = { o, lead, projPreset, graphicsStyle, entries, cards, titles: built.titles, counters: built.counters, compare: built.compare, steps: built.steps, alerts: built.alerts, gfx, labels: [], layoutOn: st.layoutOn, plan: [] };
    // dải phụ đề (để rút dây nhãn): mép trên thấp nhất của mọi thẻ phụ đề
    st.model.capEnv = cards.map((c) => ({ c, env: sampleEnv((t) => { const x = captionLayout(t); return x && x.id === c.id ? x : null; }, c.t0 - lead - 0.05, c.t1 - lead + 0.05) })).filter((x) => x.env);
    st.model.capTop = st.model.capEnv.length ? Math.min(...st.model.capEnv.map((x) => x.env.rect.y0)) : (projPreset.y - 75) * u;
    st.model.labels = scheduleLabels(norm(labels).map((l) => ({ ...l, text: CAP.nfc(l.text) })));
    if (st.layoutOn) solveLayout(st.model);
    else {
      for (const L of st.model.labels) if (!L.skip) { const c = L.cands[0]; L.rect = c.rect; }
      warn('layout_off', 'text.layout = false: TẮT bộ xếp chỗ — chữ có thể chồng nhau (chỉ để thử qa_safe)', 0, 'error');
    }
    if (o.germanChecks !== false) germanAudit(st.model, labels);
  }

  // ---------- bộ xếp chỗ (một lần, tất định) ----------
  const FR = 1 / format.FPS;
  // lấy mẫu hộp mỗi khung trong [t0, t1) → { rect (hợp), pres: [[t đầu, t cuối + 1 khung)] }
  function sampleEnv(fn, t0, t1) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, a = null, b = null;
    for (let f = Math.ceil(t0 / FR - 1e-6); f * FR < t1 - 1e-9; f++) {
      const t = f * FR, it = fn(t); if (!it || !it.box) continue;
      const bx = it.box; x0 = Math.min(x0, bx.x); y0 = Math.min(y0, bx.y); x1 = Math.max(x1, bx.x + bx.w); y1 = Math.max(y1, bx.y + bx.h);
      if (a == null) a = t; b = t + FR;
    }
    return a == null ? null : { rect: SOL.rect(x0, y0, x1, y1), pres: [[a, b]] };
  }
  const PRIO = { title: 5, caption: 4.5, alert: 4, counter: 3, compare: 3, label: 2, steps: 1 };
  const KMIN = { title: 1, alert: 0.9, counter: 0.9, compare: 0.9, steps: 1 };
  const BUILDER = { title: GFX.buildTitle, counter: GFX.buildCounter, compare: GFX.buildCompare, steps: GFX.buildSteps, alert: GFX.buildAlert };
  const xform = (r, piv, dy, k) => SOL.rect(piv.x + (r.x0 - piv.x) * k, piv.y + (r.y0 - piv.y) * k + dy, piv.x + (r.x1 - piv.x) * k, piv.y + (r.y1 - piv.y) * k + dy);
  const maskAlpha = (t, masks) => { let m = 1; for (const [a, b] of masks || []) { if (t >= a && t < b) return 0; if (t >= a - 0.1 && t < a) m *= (a - t) / 0.1; else if (t >= b && t < b + 0.1) m *= (t - b) / 0.1; } return m; };
  function wrapGfx(x, { dy = 0, k = 1, masks = [] }, piv) {
    if (!dy && k === 1 && !masks.length) return x;
    return { ...x, layout(t) {
      const it = x.layout(t, maskAlpha(t, masks)); if (!it) return null;
      const b = it.box, r = xform(SOL.rect(b.x, b.y, b.x + b.w, b.y + b.h), piv, dy, k);
      return { ...it, box: { x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }, draw: (g) => { g.translate(0, dy); g.translate(piv.x, piv.y); g.scale(k, k); g.translate(-piv.x, -piv.y); it.draw(g); } };
    } };
  }
  function solveLayout(M) {
    const items = [];
    for (const { c, env } of M.capEnv) items.push({ id: c.id, kind: 'caption', prio: PRIO.caption, t0: env.pres[0][0], fixed: true, cands: [{ key: 'co_dinh', shapes: [env.rect], pres: env.pres }] });
    for (const x of M.gfx) {
      const env = sampleEnv((t) => x.layout(t), x.t0, x.t1);
      if (!env) continue;
      const piv = { x: x.box.x + x.box.w / 2, y: x.box.y + x.box.h / 2 }, r0 = env.rect;
      // dời dọc trong dải đồ họa 300–640 (bước 8 px, gần chỗ gốc trước); tính riêng cho từng hệ số co k
      const dysOf = (k) => {
        const out = [0]; if (x.kind === 'title') return out;
        const rk = xform(r0, piv, 0, k), lo = R.label0 - rk.y0, hi = R.label1 - rk.y1, all = [];
        for (let d = Math.ceil(lo / (8 * u)) * 8 * u; d <= hi + 1e-6; d += 8 * u) if (Math.abs(d) > 1e-6) all.push(d);
        all.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b); return out.concat(all);
      };
      const dys = dysOf(1);
      const mk = (dy, k) => ({ key: `dy${Math.round(dy / u)}${k !== 1 ? `_k${k}` : ''}`, dy, k, shrink: k !== 1, shapes: [xform(r0, piv, dy, k)], pres: env.pres,
        rebuild: x.kind === 'title' ? null : (s) => { const nx = BUILDER[x.kind]({ ...x, t0: s }, K), e2 = sampleEnv((t) => nx.layout(t), s, x.t1); return e2 ? { shapes: [xform(e2.rect, piv, dy, k)], pres: e2.pres, built: nx } : { shapes: [], pres: [[s, s]] }; } });
      const ks = [0.95, 0.9].filter((k) => k >= (KMIN[x.kind] ?? 1) - 1e-9);
      items.push({ id: x.id, kind: x.kind, prio: PRIO[x.kind], t0: x.t0, x, piv, fixed: x.kind === 'title', maskable: x.kind === 'steps', minDur: 0.6,
        cands: dys.map((d) => mk(d, 1)), shrinkCands: ks.flatMap((k) => dysOf(k).map((d) => mk(d, k))) });
    }
    for (const L of M.labels) if (!L.skip) items.push({ id: L.id, kind: 'label', prio: PRIO.label, t0: L.s, L, minDur: 0.6,
      cands: L.cands.map((c) => ({ ...c, pres: [[L.s, L.e]], rebuild: (s) => ({ shapes: c.shapes, pres: [[s, L.e]] }) })) });
    for (const E of items) E.forced = (A) => (E.kind !== 'caption' && A.kind === 'title') || (E.kind === 'steps' && A.kind === 'alert');
    items.sort((a, b) => b.prio - a.prio || a.t0 - b.t0 || (a.id < b.id ? -1 : 1));
    const res = SOL.solve(items, { margin: 20 * u, maxConcurrent: 3 });
    const gfxOut = [];
    for (const E of items) {
      const p = res.placed.get(E.id);
      if (E.kind === 'caption') continue;
      if (!p) {
        const d = res.dropped.find((x) => x.id === E.id);
        warn(`bo_${E.id}`, `${E.id} "${String(E.x?.text ?? E.L?.text ?? E.x?.label ?? '').slice(0, 30)}": BỎ — không còn chỗ / thời điểm hợp lệ (${d?.why})`, E.t0, 'error');
        if (E.L) E.L.skip = true;
        continue;
      }
      M.plan.push({ id: E.id, kind: E.kind, pres: p.pres, key: p.cand.key, deferredTo: p.deferredTo ?? null, masks: p.masks });
      if (E.L) { E.L.rect = p.cand.rect; if (p.deferredTo != null) { warn(`lui_${E.id}`, `nhãn "${E.L.text}": lùi từ ${E.L.s.toFixed(2)} tới ${p.deferredTo.toFixed(2)} s (tránh chồng / quá 3 phần tử chữ)`, E.L.s); E.L.s = p.deferredTo; } continue; }
      const base = p.cand.built || E.x;
      if (p.deferredTo != null) warn(`lui_${E.id}`, `${E.id}: lùi từ ${E.x.t0.toFixed(2)} tới ${p.deferredTo.toFixed(2)} s (tránh chồng / quá 3 phần tử chữ)`, E.x.t0);
      if (p.masks.length) warn(`an_${E.id}`, `${E.id}: tự ẩn ${p.masks.map(([a, b]) => `${a.toFixed(2)}–${b.toFixed(2)}`).join(', ')} s (nhường chỗ phần tử ưu tiên cao hơn)`, p.masks[0][0]);
      if (p.cand.dy || p.cand.k !== 1) warn(`doi_${E.id}`, `${E.id}: dời ${(p.cand.dy / u).toFixed(0)} px${p.cand.k !== 1 ? `, co ${Math.round(p.cand.k * 100)} %` : ''} để không chồng`, E.x.t0);
      gfxOut.push(wrapGfx(base, { dy: p.cand.dy, k: p.cand.k, masks: p.masks }, E.piv));
    }
    M.gfx = gfxOut.sort((a, b) => a.t0 - b.t0);
    M.solve = res;
  }
  const rectOf = (b) => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h });

  function germanAudit(M, labels) {
    const check = (id, text, t) => { for (const is of CAP.germanIssues(text || '')) warn(`de_${is.code}_${id}`, `${id} "${String(text).slice(0, 40)}": ${is.msg}`, t); };
    M.entries.forEach((e, i) => check(`cau_${i + 1}`, e.text, e.t0));
    for (const x of M.titles) { check(x.id, x.text, x.t0); if (x.kicker) check(x.id, x.kicker, x.t0); }
    for (const x of labels) check(x.id, x.text, x.t0);
    for (const x of M.counters) check(x.id, x.label, x.t0);
    for (const x of M.compare) for (const s of [x.left, x.right]) if (s) check(x.id, `${s.label ?? ''} ${s.note ?? ''}`, x.t0);
    for (const x of M.steps) (x.items || []).forEach((it) => check(x.id, typeof it === 'string' ? it : it.text, x.t0));
    for (const x of M.alerts) check(x.id, x.text, x.t0);
  }

  // ---------- nhãn: tối đa 2 cùng lúc, rồi chọn chỗ ----------
  function labelStyle(L) {
    const classic = st.model.graphicsStyle === 'classic';
    const G = P.GRAPHICS.label;
    if (classic) {
      const fs = Math.max(TYPE.labelMinSizeU, L.size ?? st.model.o.labelSizeU) * u, font = `800 ${fs}px KitMontserrat`;
      const tw = measure(L.text, font).width, capH = measure('H', font).actualBoundingBoxAscent;
      const pad = fs * 0.62;
      return { fs, font, tw, capH, pad, w: tw + pad + fs * 0.45, h: fs * 1.42, rad: fs * 0.3, ls: 0, fill: 'rgba(11,18,32,0.88)', border: 'rgba(255,255,255,0.28)', barU: 6, barX: pad * 0.42 };
    }
    const fs = Math.max(G.minU, L.size ?? st.model.o.labelSizeU ?? G.sizeU) * u, font = GFX.FONT_LABEL(fs), ls = G.letterSpacingU * u;
    const tw = measure(L.text, font, ls).width, capH = measure('H', font, ls).actualBoundingBoxAscent;
    const barX = 16 * u, pad = barX + G.barU * u + 14 * u;
    return { fs, font, tw, capH, pad, w: pad + tw + G.padXU * u, h: Math.max(G.hU * u, fs * 1.38), rad: G.radU * u, ls, fill: G.fill, border: G.border, barU: G.barU, barX };
  }
  function scheduleLabels(list) {
    const max = TYPE.maxLabels, acc = [];
    list = list.map((l, i) => ({ ...l, i })).sort((a, b) => a.t0 - b.t0 || a.i - b.i);
    for (const L of list) {
      let s = +L.t0, e = +L.t1;
      for (let guard = 0; guard < 20; guard++) {
        const at = (p) => acc.filter((a) => a.s <= p + 1e-9 && a.e > p + 1e-9);
        const now = at(s);
        if (now.length >= max) { s = Math.min(...now.map((a) => a.e)); continue; }
        const later = acc.map((a) => a.s).filter((p) => p > s && p < e).sort((a, b) => a - b).find((p) => at(p).length >= max);
        if (later != null) { e = later; warn(`rut_${L.id}`, `nhãn "${L.text}": quá ${max} nhãn cùng lúc — rút ngắn tới ${e.toFixed(2)} s`, s); }
        break;
      }
      if (e - s < 0.3) { warn(`bo_${L.id}`, `nhãn "${L.text}": bỏ — đã có ${max} nhãn suốt ${(+L.t0).toFixed(2)}–${(+L.t1).toFixed(2)} s`, +L.t0); continue; }
      if (s > +L.t0 + 1e-6) warn(`hoan_${L.id}`, `nhãn "${L.text}": quá ${max} nhãn cùng lúc — hoãn từ ${(+L.t0).toFixed(2)} tới ${s.toFixed(2)} s`, +L.t0);
      const item = { ...L, s, e, ...labelStyle(L) };
      prepLabel(item);
      acc.push(item);
    }
    return acc;
  }

  function resolveAnchor(inst, tLocal, anchor, id) {
    let v = anchor;
    if (typeof anchor === 'string') {
      v = inst.mod.anchors?.(tLocal, inst.ctx)?.[anchor] ?? sceneText(inst)?.anchors?.[anchor];
      if (v == null) { warn(`neo_${id}_${inst.entry.id}`, `nhãn ${id}: cảnh "${inst.entry.id}" không có điểm neo "${anchor}"`); return null; }
    }
    return inst.ctx.project(v);
  }

  function subjectRects(inst, tLocal) {
    const ct = sceneText(inst) || {}, out = [], ctx = inst.ctx, T = ctx.THREE;
    if (Array.isArray(ct.subjects) && ct.subjects.length) {
      for (const sb of ct.subjects) {
        if (sb.box || sb.object) {
          let b;
          if (sb.box) b = new T.Box3(new T.Vector3(...sb.box[0]), new T.Vector3(...sb.box[1]));
          else { const ob = typeof sb.object === 'string' ? (ctx.state[sb.object] || ctx.scene.getObjectByName(sb.object)) : sb.object; if (!ob) continue; b = new T.Box3().setFromObject(ob); }
          let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
          for (let i = 0; i < 8; i++) { const p = ctx.project([i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z]); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
          const m = (sb.pad ?? 12) * u;
          out.push({ x0: x0 - m, y0: y0 - m, x1: x1 + m, y1: y1 + m });
          continue;
        }
        const c = typeof sb.anchor === 'string' ? (inst.mod.anchors?.(tLocal, ctx)?.[sb.anchor] ?? ct.anchors?.[sb.anchor]) : sb.anchor;
        if (!c) continue;
        const cv = c.isVector3 ? c.clone() : new T.Vector3(...c), p0 = ctx.project(cv);
        const right = new T.Vector3().setFromMatrixColumn(ctx.camera.matrixWorld, 0).multiplyScalar(sb.r || 0.3);
        const p1 = ctx.project(cv.clone().add(right)), r = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        out.push({ x0: p0.x - r, y0: p0.y - r, x1: p0.x + r, y1: p0.y + r });
      }
    } else {
      const r = (ct.subjectRadius ?? st.model.o.subjectRadiusU) * u;
      for (const v of Object.values(inst.mod.anchors?.(tLocal, ctx) || {})) { const p = ctx.project(v); out.push({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r }); }
    }
    const av = typeof ct.avoid === 'function' ? ct.avoid(tLocal, ctx) : ct.avoid;
    for (const a of av || []) out.push({ x0: a[0] * u, y0: a[1] * u, x1: a[2] * u, y1: a[3] * u });
    return out;
  }

  function layerFor(L, stt) {
    const layers = [...stt.layers].sort((a, b) => b.weight - a.weight);
    if (L.bind != null) return layers.find((x) => x.entry.id === L.bind) || null;
    if (typeof L.anchor === 'string') return layers.find((x) => { const i = engine.instances[x.index]; return i.mod.anchors && i.mod.anchors(x.tLocal, i.ctx)?.[L.anchor] != null || sceneText(i)?.anchors?.[L.anchor]; }) || null;
    return layers[0];
  }

  // Nhãn: quỹ đạo neo (lấy mẫu 0,05 s), các chỗ ứng viên (hàng × phía) xếp theo dây ngắn nhất; bộ xếp chỗ chọn chỗ đầu tiên
  // không chạm phần tử khác (thẻ, dây, chấm neo). Dây không xuyên dải phụ đề: neo dưới capTop − 24 px → rút dây, ẩn chấm.
  const LROWS = [372, 470, 568, 335, 607];
  const DOT_R = 11.5, LEAD_HW = 3;
  function chipShape(r) { return SOL.rect(r.x0 - 7 * u, r.y0 - 3 * u, r.x1 + 7 * u, r.y1 + 13 * u); }   // thẻ + bóng mềm
  function clipLead(L, rect, a) {
    const lim = (st.model.capTop ?? R.H) - 24 * u;
    if (a.y <= lim) return { a, dot: true };
    const p = LAB.attachPoint(rect, a, L.rad);
    if (p.y >= lim) return { a: { x: p.x, y: p.y }, dot: false };
    const k = (a.y - lim) / (a.y - p.y);
    return { a: { x: a.x + (p.x - a.x) * k, y: lim }, dot: false };
  }
  function labelShapes(L, rect) {
    const out = [chipShape(rect)];
    for (const q of L.track) {
      const c = clipLead(L, rect, q), p = LAB.attachPoint(rect, c.a, L.rad);
      out.push(SOL.seg(c.a.x, c.a.y, p.x, p.y, LEAD_HW * u));
      if (c.dot) out.push(SOL.rect(c.a.x - (DOT_R + 1) * u, c.a.y - (DOT_R + 1) * u, c.a.x + (DOT_R + 1) * u, c.a.y + (DOT_R + 1) * u));
    }
    return out;
  }
  function prepLabel(L) {
    const tRef = L.s + 0.3 * (L.e - L.s);
    const stt = engine.timeline.at(tRef), layer = layerFor(L, stt);
    if (!layer) { warn(`lop_${L.id}`, `nhãn "${L.text}": không tìm thấy cảnh / điểm neo lúc ${tRef.toFixed(2)} s`, tRef); L.skip = true; return; }
    L.layerId = layer.entry.id;
    L.track = [];
    for (let t = L.s; t < L.e + 1e-9; t += 0.05) {
      const tt = Math.min(t, L.e - 1e-3), s2 = engine.timeline.at(tt), ly = s2.layers.find((x) => x.entry.id === L.layerId);
      if (!ly) continue;
      const ins = engine.instances[ly.index]; engine.updateInstance(ins, ly.tLocal);
      const a = resolveAnchor(ins, ly.tLocal, L.anchor, L.id);
      if (a && a.inFront) L.track.push({ t: tt, x: a.x, y: a.y });
    }
    const inst = engine.instances[layer.index];
    engine.updateInstance(inst, layer.tLocal);
    if (!L.track.length) { L.skip = true; warn(`neo_${L.id}`, `nhãn "${L.text}": điểm neo không nằm trước camera`, L.s); return; }
    if (Array.isArray(L.at)) {
      const r = enforceRect({ x0: L.at[0] * u - L.w / 2, y0: L.at[1] * u - L.h / 2, x1: L.at[0] * u + L.w / 2, y1: L.at[1] * u + L.h / 2 }, L.id, L.text, L.s);
      L.cands = [{ key: 'at', rect: r, shapes: labelShapes(L, r) }];
      return;
    }
    const avoid = subjectRects(inst, layer.tLocal);
    const mx = L.track.reduce((s, q) => s + q.x, 0) / L.track.length;
    // side 'left' / 'right' = ƯU TIÊN (chỗ khác +150; tắt bộ xếp chỗ: +1000 = theo đúng dữ liệu): bộ xếp chỗ vẫn được đổi phía khi phía yêu cầu làm chồng / bắt chéo dây
    const pref = L.side === 'left' || L.side === 'right' ? L.side : null, sides = ['left', 'right'];
    const cands = [];
    LROWS.forEach((yc, ri) => {
      const y0 = yc * u - L.h / 2;
      const xs = sides.map((sd) => ({ sd, x0: sd === 'left' ? R.x0 + 8 * u : R.xTop - 8 * u - L.w }));
      xs.push({ sd: 'tren', x0: Math.min(Math.max(mx - L.w / 2, R.x0 + 8 * u), R.xTop - 8 * u - L.w) });
      for (const { sd, x0 } of xs) {
        const r = { x0, y0, x1: x0 + L.w, y1: y0 + L.h };
        if (!LAB.allowed(r, R)) continue;
        if (L.track.some((q) => q.x > r.x0 - 14 * u && q.x < r.x1 + 14 * u && q.y > r.y0 - 14 * u && q.y < r.y1 + 30 * u)) continue;   // thẻ che neo / dây quá ngắn
        let len = 0, inSub = 0;
        for (const q of L.track) {
          const c = clipLead(L, r, q), p = LAB.attachPoint(r, c.a, L.rad), d = Math.hypot(p.x - c.a.x, p.y - c.a.y);
          len += d;
          for (const v of avoid) for (let i = 1; i < 10; i++) { const k = i / 10, x = c.a.x + (p.x - c.a.x) * k, y = c.a.y + (p.y - c.a.y) * k; if (x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1) inSub += d / 10; }
        }
        len /= L.track.length; inSub /= L.track.length;
        const want = pref || (mx < R.W / 2 ? 'left' : 'right');
        const cost = len / u + 0.6 * inSub / u + (sd !== want ? (pref ? (st.layoutOn ? 150 : 1000) : sd === 'tren' ? 8 : 25) : 0) + ri * 2;
        cands.push({ key: `${sd}_${yc}`, rect: r, cost });
      }
    });
    cands.sort((a, b) => a.cost - b.cost);
    if (!cands.length) { const r = LAB.clampRect({ x0: R.x0 + 8 * u, y0: LROWS[0] * u - L.h / 2, x1: R.x0 + 8 * u + L.w, y1: LROWS[0] * u + L.h / 2 }, R); cands.push({ key: 'mac_dinh', rect: r, cost: 1e9 }); }
    for (const c of cands) c.shapes = labelShapes(L, c.rect);
    L.cands = cands;
  }

  // ---------- kiểm vùng an toàn: dời / co rồi ghi cảnh báo ----------
  const PAD = Object.freeze({ l: 14, r: 14, t: 10, b: 20 });
  function enforce(box, id, text, t, pad = PAD) {
    const pl = pad.l * u, pr = pad.r * u, pt = pad.t * u, pb = pad.b * u;
    let { x, y, w, h } = box, k = 1;
    const name = `"${String(text).slice(0, 28)}"`;
    const maxH = R.bottom - R.top - pt - pb;
    const lower = y + h + pb > R.rightColY;
    const maxW = (lower ? R.x1 : R.W) - pl - pr;
    if (w > maxW || h > maxH) {
      k = Math.min(maxW / w, maxH / h);
      warn(`co_${id}`, `${id} ${name}: rộng / cao quá vùng an toàn — co ${(k * 100).toFixed(0)} %`, t);
      x += (w - w * k) / 2; y += (h - h * k) / 2; w *= k; h *= k;
    }
    let dx = 0, dy = 0;
    if (y - pt < R.top) { dy = R.top - (y - pt); warn(`tren_${id}`, `${id} ${name}: vào vùng 15 % trên (y ${(y / u).toFixed(0)} < ${SAFE.top}) — dời xuống ${(dy / u).toFixed(0)} px`, t); }
    else if (y + h + pb > R.bottom) { dy = R.bottom - (y + h + pb); warn(`duoi_${id}`, `${id} ${name}: vào vùng 25 % dưới (y ${((y + h) / u).toFixed(0)} > ${SAFE.bottom}) — dời lên ${(-dy / u).toFixed(0)} px`, t); }
    if (y + dy + h + pb > R.rightColY && x + w + pr > R.x1) { dx = R.x1 - (x + w + pr); warn(`phai_${id}`, `${id} ${name}: nửa dưới vượt x ${SAFE.textX1} (cột nút phải) — dời trái ${(-dx / u).toFixed(0)} px`, t); }
    if (x + dx - pl < 0) dx = pl - x;
    return { dx, dy, k, box: { x: x + dx, y: y + dy, w, h } };
  }
  function enforceRect(r, id, text, t) {
    const f = enforce({ x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 }, id, text, t);
    return { x0: f.box.x, y0: f.box.y, x1: f.box.x + f.box.w, y1: f.box.y + f.box.h };
  }

  // ---------- phụ đề tại t ----------
  function captionLayout(t) {
    const M = st.model;
    if (M.o.hideCaptionsDuringTitle && M.titles.some((x) => t >= x.t0 && t < x.t1 && x.hideCaptions !== false)) return null;
    const tv = t + M.lead;
    let c = null;
    for (const k of M.cards) if (tv >= k.t0 && tv < k.t1) c = k;
    if (!c) return null;
    const Pp = c.P, fs = c.fs, fsB = Pp.sizeU * u, kf = fs / fsB, dtc = tv - c.t0, ci = Pp.cardIn;
    let cs = 1, dy = 0, aIn = 1;
    if (ci.spring) { cs = P.springFromTo(dtc, ci.spring.from, 1, ci.spring.w0, ci.spring.zeta); aIn = easeOut(dtc / ci.dur); }
    else { const e = (P.EASE[ci.ease] || easeOut)(dtc / ci.dur); cs = ci.s0 + (1 - ci.s0) * e; dy = (ci.dyU || 0) * u * (1 - e); aIn = ci.alpha ? e : 1; }
    const kout = (c.cut && Pp.cutAdjacent) || !Pp.cardOut ? 1 : clamp((c.t1 - tv) / Pp.cardOut);
    const alpha = aIn * kout; if (alpha <= 0.002) return null;
    let dx = 0;
    if (c.impact && Pp.impact) { const d = tv - c.impactT; if (d > 0 && d < 0.4) dx = c.peakK * Pp.impact.ampU * u * Math.exp(-Pp.impact.decay * d) * Math.sin(Pp.impact.freq * d); }
    const cx = Pp.x * u + dx, cy = Pp.y * u + dy;
    const A = Pp.active, KY = Pp.key, pk = c.peakK, peak = (A.peak || 0) * pk;
    const popFrom = KY.pop ? 1 + (KY.pop.from - 1) * pk : 1;
    const parts = c.groups.map((gp) => {
      const read = tv >= gp.t0, active = read && tv < gp.t1;
      let s = 1, lift = 0, kb = 1, grad = read ? (active ? 'g150' : 'g0') : 'gm40';
      if (A.type === 'spring') {
        if (active) s = 1 + peak * P.spring(tv - gp.t0, A.w0, A.zeta);
        else if (read) s = 1 + peak * P.spring(gp.t1 - gp.t0, A.w0, A.zeta) * (1 - easeOut((tv - gp.t1) / A.outDur));
      } else if (A.type === 'scale') {
        s = read ? 1 + peak * (active ? easeOut((tv - gp.t0) / A.dur) : 1 - easeOut((tv - gp.t1) / A.dur)) : 1;
      } else if (A.type === 'grad') {
        lift = active ? -A.liftU * u * kf * easeOut((tv - gp.t0) / A.liftDur) : read ? -A.liftU * u * kf * (1 - easeOut((tv - gp.t1) / A.liftDur)) : 0;
      }
      const block = KY.type === 'block' && !!gp.key && read;
      if (block) kb = KY.pop.ease ? popFrom + (1 - popFrom) * easeOut((tv - gp.t0) / KY.pop.dur) : P.springFromTo(tv - gp.t0, popFrom, 1, KY.pop.w0, KY.pop.zeta);
      if (KY.type === 'color' && gp.key && read && KY.pop) s *= P.springFromTo(tv - gp.t0, popFrom, 1, KY.pop.w0, KY.pop.zeta);
      return { gp, read, active, s, lift, kb, block, grad, x: gp.gx };
    });
    // xếp lại dòng theo tỉ lệ khung này (từ phóng / khối bật) → khoảng MỰC giữa hai từ luôn = G, không bị từ phóng ăn mất
    if (A.type !== 'pill') { const rf = S.reflow(c.groups, c.gap, parts.map((p) => p.s * (p.block ? p.kb : 1))); parts.forEach((p, i) => { p.x = rf.xs[i]; }); }
    // hộp MỰC THẬT của khung (gồm viền, bóng cứng, xoay khối, bóng mềm) — qa_safe so với điểm ảnh, sai số ≤ 4 px
    let box;
    const SH = Pp.shadow, shx = SH.type === 'hard' ? SH.dxU * u * kf : 0, shy = SH.type === 'hard' ? SH.dyU * u * kf : 0;
    if (A.type === 'pill') {
      const bw = c.total + 2 * Pp.bar.padXU * u * kf, bh = fs * Pp.bar.h, sb = Pp.bar.shadow, ps = sb ? sb.blurU * u * 0.6 : 0;
      box = { x: cx - bw / 2 * cs - ps, y: cy - bh / 2 * cs - ps * 0.4, w: bw * cs + 2 * ps, h: bh * cs + ps * 1.4 + (sb ? sb.dyU * u : 0) };
    } else {
      const sr = Math.abs(Math.sin(KY.rot || 0)), bd = (KY.borderU || 0) * u * kf * 0.5 + 1 * u;
      let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
      for (const p of parts) {
        const { gp } = p, bh = fs * (KY.h || 1.2);
        const hw = (p.block ? (gp.w / 2 + sr * bh / 2 + bd) * p.kb : gp.tw / 2 + c.stroke) * p.s;
        const bv = (bh / 2 + sr * gp.w / 2 + bd) * p.kb;
        const up = (p.block ? Math.max(bv, gp.asc) : gp.asc + c.stroke) * p.s - p.lift, dn = (p.block ? Math.max(bv, gp.desc) : gp.desc + c.stroke) * p.s + p.lift;
        bx0 = Math.min(bx0, p.x - hw); bx1 = Math.max(bx1, p.x + hw + shx * p.s * (p.block ? p.kb : 1)); by0 = Math.min(by0, -up); by1 = Math.max(by1, dn + shy * p.s);
      }
      box = { x: cx + bx0 * cs, y: cy + by0 * cs, w: (bx1 - bx0) * cs, h: (by1 - by0) * cs };
      if (SH.type === 'soft' || KY.softShadow) { const ps = (SH.blurU || 16) * u * 0.6; box = { x: box.x - ps, y: box.y - ps * 0.4, w: box.w + 2 * ps, h: box.h + ps * 1.4 + (SH.dyU || 6) * u }; }
    }
    const draw = (g) => {
      g.globalAlpha = alpha; g.translate(cx, cy); g.scale(cs, cs);
      g.font = c.font; g.letterSpacing = `${c.ls}px`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.lineCap = 'round'; g.miterLimit = 2;
      if (A.type === 'pill') drawPillCard(g, c, parts, tv, alpha);
      else for (const p of parts) drawPart(g, p, c, alpha);
    };
    return { id: c.id, text: c.text, box, draw };
  }

  function drawPart(g, p, c, alpha) {
    const { gp } = p, Pp = c.P, fs = c.fs, kf = fs / (Pp.sizeU * u), SH = Pp.shadow, KY = Pp.key;
    g.save(); g.translate(p.x, p.lift); g.scale(p.s, p.s);
    if (Pp.family === 'robotoflex') g.font = c.fonts[p.grad];
    if (p.block) {
      const bw = gp.w, bh = fs * KY.h, r = KY.radU * u * kf;
      g.scale(p.kb, p.kb); g.rotate(KY.rot);
      if (SH.type === 'hard') { g.fillStyle = SH.color; g.beginPath(); g.roundRect(-bw / 2 + SH.dxU * u * kf, -bh / 2 + SH.dyU * u * kf, bw, bh, r); g.fill(); }
      else if (KY.softShadow) { g.shadowColor = 'rgba(11,18,32,0.45)'; g.shadowBlur = 18 * u; g.shadowOffsetY = 6 * u; }
      g.fillStyle = COLOR[gp.key] || COLOR.accentKey; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, r); g.fill();
      g.shadowColor = 'transparent'; g.lineWidth = KY.borderU * u * kf; g.strokeStyle = COLOR.textInk; g.stroke();
      g.fillStyle = COLOR.textInk; drawSegs(g, 'fillText', gp, -gp.tw / 2, fs * 0.04);
    } else {
      const x = -gp.tw / 2, lw = c.stroke * 2;
      const fill = KY.type === 'color' && gp.key && p.read ? (KY.colors[gp.key] || COLOR[gp.key]) : COLOR.text;
      if (SH.type === 'hard') {
        const ox = SH.dxU * u * kf, oy = SH.dyU * u * kf;
        g.strokeStyle = SH.color; g.fillStyle = SH.color; g.lineWidth = lw; drawSegs(g, 'strokeText', gp, x + ox, oy); drawSegs(g, 'fillText', gp, x + ox, oy);
      } else if (SH.type === 'soft') { g.shadowColor = SH.color; g.shadowBlur = SH.blurU * u; g.shadowOffsetY = SH.dyU * u; }
      g.strokeStyle = COLOR.textInk; g.lineWidth = lw; drawSegs(g, 'strokeText', gp, x, 0);
      g.shadowColor = 'transparent';
      g.fillStyle = fill; g.globalAlpha = alpha * (p.read ? 1 : Pp.pendingAlpha); drawSegs(g, 'fillText', gp, x, 0);
    }
    g.restore();
  }

  function drawPillCard(g, c, parts, tv, alpha) {
    const Pp = c.P, fs = c.fs, kf = fs / (Pp.sizeU * u), B = Pp.bar, A = Pp.active;
    const bw = c.total + 2 * B.padXU * u * kf, bh = fs * B.h;
    // thanh nền mờ
    g.save(); g.shadowColor = B.shadow.color; g.shadowBlur = B.shadow.blurU * u; g.shadowOffsetY = B.shadow.dyU * u;
    g.fillStyle = B.fill; g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, B.radU * u * kf); g.fill(); g.restore();
    // viên highlight: trượt (x, w) từ nhóm trước sang nhóm đang đọc trong A.dur (easeOutQuint)
    const gs = c.groups;
    let idx = -1; for (let i = 0; i < gs.length; i++) if (tv >= gs[i].t0) idx = i;
    if (idx < 0) idx = 0;
    const cur = gs[idx], prev = idx > 0 ? gs[idx - 1] : cur;
    const k = idx > 0 ? (P.EASE[A.ease] || P.easeOutQuint)((tv - cur.t0) / A.dur) : 1;
    const pad = A.padXU * u * kf, px = prev.gx + (cur.gx - prev.gx) * k, pw = prev.tw + (cur.tw - prev.tw) * k + 2 * pad, ph = fs * A.h;
    const pop = A.popFrom + (1 - A.popFrom) * easeOut((tv - c.t0) / A.popDur);
    const colOf = (gp) => (gp.key ? COLOR[gp.key] || COLOR.accentKey : A.normal);
    const col = mixCol(colOf(prev), colOf(cur), k), ink = rgba(col)[3] > 0.5;
    const pill = () => { g.beginPath(); g.roundRect(px - pw / 2 * pop, -ph / 2 * pop, pw * pop, ph * pop, A.radU * u * kf * pop); };
    g.fillStyle = col; pill(); g.fill();
    // chữ trắng viền mảnh
    for (const p of parts) {
      const x = p.gp.gx - p.gp.tw / 2;
      g.globalAlpha = alpha; g.strokeStyle = COLOR.textInk; g.lineWidth = c.stroke * 2; drawSegs(g, 'strokeText', p.gp, x, 0);
      g.globalAlpha = alpha * (p.read ? 1 : Pp.pendingAlpha); g.fillStyle = COLOR.text; drawSegs(g, 'fillText', p.gp, x, 0);
    }
    // chữ trong viên màu đặc: đảo sang mực (cắt theo viên)
    if (ink) {
      g.save(); pill(); g.clip(); g.globalAlpha = alpha;
      g.fillStyle = col; g.fill();
      g.fillStyle = COLOR.textInk;
      for (const p of parts) drawSegs(g, 'fillText', p.gp, p.gp.gx - p.gp.tw / 2, fs * 0.02);
      g.restore();
    }
  }

  function labelLayout(L, t, info) {
    if (L.skip || !L.rect || !(t >= L.s && t < L.e)) return null;
    const layer = info.layers.find((x) => x.id === L.layerId);
    if (!layer) return null;
    const inst = instOfLayer(layer);
    const a = resolveAnchor(inst, layer.tLocal, L.anchor, L.id);
    if (!a || !a.inFront) return null;
    const alpha = layer.weight * (1 - (info.dip || 0)) * clamp((L.e - t) / 0.12);
    if (alpha <= 0.002) return null;
    const rect = enforceRect(L.rect, L.id, L.text, t);
    let aDraw = { x: a.x, y: a.y }, showDot = true;
    if (st.layoutOn) { const c = clipLead(L, rect, a); aDraw = c.a; showDot = c.dot; }
    const m = 10 * u, inSafe = (x, y) => y >= R.top + m && y <= R.bottom - m && x >= m && x <= R.W - m && !(y > R.rightColY - m && x > R.x1 - m);
    if (!inSafe(aDraw.x, aDraw.y)) {
      const p = LAB.attachPoint(rect, aDraw, L.rad);
      let lo = 0, hi = 1;
      for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2; if (inSafe(p.x + (aDraw.x - p.x) * k, p.y + (aDraw.y - p.y) * k)) lo = k; else hi = k; }
      aDraw = { x: p.x + (aDraw.x - p.x) * lo, y: p.y + (aDraw.y - p.y) * lo }; showDot = false;
      warn(`neo_ngoai_${L.id}`, `nhãn "${L.text}": điểm neo ở vùng cấm (x ${(a.x / u).toFixed(0)}, y ${(a.y / u).toFixed(0)}) — cắt đường dẫn ở mép vùng an toàn, bỏ chấm neo`, t);
    }
    const it = {
      text: L.text, fs: L.fs, font: L.font, rect, a: aDraw, showDot, key: L.key || 'accentKey', pad: L.pad, rad: L.rad, alpha,
      fill: L.fill, border: L.border, barU: L.barU, barX: L.barX, letterSpacing: `${L.ls}px`,
      baseline: L.capH / 2, kDot: easeOut((t - L.s) / 0.1), kLine: easeOut((t - L.s - 0.03) / 0.13), kChip: easeOut((t - L.s - 0.08) / 0.1),
    };
    // hộp khai báo: thẻ (gồm bóng mềm), dây dẫn (đoạn thẳng dày 6 px, đúng phần đã vẽ), chấm neo
    const extra = [];
    const p = LAB.attachPoint(rect, aDraw, L.rad);
    if (it.kLine > 0) { const q = { x: aDraw.x + (p.x - aDraw.x) * it.kLine, y: aDraw.y + (p.y - aDraw.y) * it.kLine }; extra.push({ id: `${L.id}/day`, kind: 'leader', group: L.id, x1: aDraw.x, y1: aDraw.y, x2: q.x, y2: q.y, lw: 2 * LEAD_HW * u }); }
    if (it.kDot > 0 && showDot) { const r = (9 * it.kDot + 2.5) * u; extra.push({ id: `${L.id}/cham`, kind: 'dot', group: L.id, x: aDraw.x - r, y: aDraw.y - r, w: 2 * r, h: 2 * r }); }
    const cs = chipShape(rect);
    const box = it.kChip > 0 ? { x: cs.x0, y: cs.y0, w: cs.x1 - cs.x0, h: cs.y1 - cs.y0 } : null;
    return { id: L.id, text: L.text, box, extra, draw: (g) => LAB.drawLabel(g, it, COLOR, u), placed: true, group: L.id };
  }

  // Bố cục mọi chữ tại t → [{ id, text, box, draw }] (đã kiểm vùng an toàn).
  function layout(info) {
    if (!st.model) {
      build();
      for (const L of info.layers) { const i = instOfLayer(L); if (i) engine.updateInstance(i, L.tLocal); }
    }
    const t = info.t, M = st.model, items = [];
    for (const gx of M.gfx) { const x = gx.layout(t); if (x) items.push(x); }
    for (const L of M.labels) { const x = labelLayout(L, t, info); if (x) items.push(x); }
    const c = captionLayout(t); if (c) items.push(c);
    return items.map((it) => {
      const f = it.placed ? { dx: 0, dy: 0, k: 1, box: it.box } : enforce(it.box, it.id, it.text, t);
      return { ...it, fix: f, box: f.box };
    });
  }

  function infoOf(stt) {
    return {
      t: stt.t, frame: Math.round(stt.t * format.FPS), format, tokens, dip: stt.dip, transition: stt.transition, progress: stt.progress, timeline: engine.timeline,
      layers: stt.layers.map((L) => ({ id: L.entry.id, sceneId: engine.instances[L.index].mod.id, tLocal: L.tLocal, weight: L.weight, ctx: engine.instances[L.index].ctx, index: L.index })),
    };
  }

  return {
    warnings: st.warnings,
    async load() {
      st.raw = await loadProjectText();
      const names = await presetsInUse(st.raw);
      const fams = new Set(names.map((n) => P.PRESETS[n].family));
      fams.add('bricolage'); fams.add('spacegrotesk'); fams.add('archivo'); fams.add('archivo_ui');
      if (names.some((n) => P.PRESETS[n].graphics === 'classic')) fams.add('montserrat');
      st.families = [...fams];
      await FONTS.loadFamilies(st.families);
      st.fontCheck = FONTS.checkFonts(mg);
      for (const p of st.fontCheck.problems) warn(`font_${p.slice(0, 30)}`, `font: ${p}`);
      if (!document.fonts.check(`900 40px KitArchivo_w92`, 'ẞßÄÖÜµ„“')) throw new Error('M4: font Archivo chưa nạp được (kit/text/fonts)');
    },
    setData(d) { st.raw = { ...d, voiceEntries: d.voice && typeof d.voice === 'object' ? CAP.fromVoice(d.voice) : [] }; st.model = null; },
    draw(g, info) {
      for (const it of layout(info)) {
        g.save();
        const { dx, dy, k } = it.fix;
        if (dx || dy || k !== 1) {
          const b = it.box, cx = b.x + b.w / 2 - dx, cy = b.y + b.h / 2 - dy;
          g.translate(dx, dy); g.translate(cx, cy); g.scale(k, k); g.translate(-cx, -cy);
        }
        it.draw(g);
        g.restore();
      }
    },
    boxesAt(tOrInfo) {
      let info = tOrInfo;
      if (typeof tOrInfo !== 'object' || tOrInfo == null) {
        const stt = engine.timeline.at(Number(tOrInfo) || 0);
        for (const L of stt.layers) engine.updateInstance(engine.instances[L.index], L.tLocal);
        info = infoOf(stt);
      }
      const out = [];
      for (const it of layout(info)) {
        const kind = it.kind || (String(it.id).includes('phu_de') ? 'caption' : 'text');
        if (it.box) out.push({ id: it.id, text: it.text, kind: it.group ? 'label' : kind, group: it.group || it.id, x: it.box.x, y: it.box.y, w: it.box.w, h: it.box.h });
        for (const e of it.extra || []) {
          const b = e.kind === 'leader' ? { x: Math.min(e.x1, e.x2) - e.lw / 2, y: Math.min(e.y1, e.y2) - e.lw / 2, w: Math.abs(e.x2 - e.x1) + e.lw, h: Math.abs(e.y2 - e.y1) + e.lw } : {};
          out.push({ text: '', ...e, ...b });
        }
      }
      return out;
    },
    get model() { return st.model; },
    get fontCheck() { return st.fontCheck; },
    get families() { return st.families; },
    srt(opt = {}) {
      if (!st.model) build();
      return CAP.toSRT(st.model.entries, { mode: opt.mode || st.model.o.srt, ...opt });
    },
  };
}

export function install(kit) {
  const { hooks } = kit;
  const T = createText(kit);
  hooks.addReadyTask(T.load());
  hooks.addOverlay((g, info) => T.draw(g, info), { order: 100, boxes: (info) => T.boxesAt(info) });
  const attach = () => {
    const K = typeof window !== 'undefined' ? window.KIT : null;
    if (!K) return;
    if (typeof K.textBoxesAt !== 'function') K.textBoxesAt = async (t) => { await K.ready; return T.boxesAt(t); };
    K.textWarnings = T.warnings;
    K.text = {
      version: VERSION, api: T, presets: Object.keys(P.PRESETS),
      get cards() { return T.model?.cards; }, get labels() { return T.model?.labels; }, get titles() { return T.model?.titles; },
      get graphics() { const M = T.model; return M ? { counters: M.counters, compare: M.compare, steps: M.steps, alerts: M.alerts } : null; },
      get fontCheck() { return T.fontCheck; }, get families() { return T.families; },
      // kế hoạch của bộ xếp chỗ: [{ id, kind, pres, key, deferredTo, masks }] + bật / tắt (qa_safe dùng để lấy mẫu dày quanh vào / ra)
      get plan() { return T.model?.plan; }, get layoutOn() { return T.model?.layoutOn; },
      get elements() { const M = T.model; if (!M) return []; return [...M.gfx.map((x) => ({ id: x.id, kind: x.kind, t0: x.t0, t1: x.t1 })), ...M.labels.filter((L) => !L.skip).map((L) => ({ id: L.id, kind: 'label', t0: L.s, t1: L.e })), ...M.cards.map((c) => ({ id: c.id, kind: 'caption', t0: c.t0 - M.lead, t1: c.t1 - M.lead }))]; },
      srt: (o) => T.srt(o), warnings: T.warnings,
    };
  };
  attach();
  hooks.addReadyTask(Promise.resolve().then(attach));
  return T;
}

export default { install, createText, loadFonts, VERSION, FAMILY };
