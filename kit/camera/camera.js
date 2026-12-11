// camera.js — plugin M5 "Camera": install(kit) gắn hooks.setCamera của lõi. Cú máy là DỮ LIỆU trong config.camera của cảnh
// (hoặc params.camera của mục timeline — ưu tiên hơn, để một cảnh dùng nhiều lần với cú máy khác nhau).
//   project.json  "plugins": ["core/look.js", "camera/camera.js"]
//   export const config = { camera: { shots: [{ t0, t1, preset: 'push_macro', target: 'subject', from: {…}, to: {…} }] } }
//   rút gọn: config.camera = 'orbit_small'  hoặc  { preset: 'orbit_small', target: 'hero', fStop: 4 }
// Tài liệu: camera/README.md. Thuần theo t: mỗi khung tính lại từ dữ liệu shot + trạng thái cảnh tại chính tLocal đó.
import * as THREE from 'three';
import { buildShots, evalRig, placeCamera, frameDist, autoFrameY, boxCenter, boxRadius, pointBoxDist, rayExit, v3, D2R } from './rig.js';
import { PRESETS, DEFAULTS, FRAME, describePresets } from './presets.js';
import { defaultEnvironment } from '../core/engine.js';
import { CAMERA } from '../core/tokens.js';

export const VERSION = '0.5.0';
const BASE_H = 1920;
const pickModule = (m) => (m && m.default && typeof m.default === 'object' && typeof m.default.update === 'function' ? m.default : m);
const modByCtx = new WeakMap();   // module cảnh của từng ctx (để chạy update(tLocal) trước khi đo chủ thể)
const rigByCtx = new WeakMap();   // shot đã chuẩn hóa của từng ctx (chỉ phụ thuộc dữ liệu, không phụ thuộc khung đã vẽ)
let kitRef = null;

const SHOT_KEYS = ['preset', 'from', 'to', 'keys', 'ease', 'whipIn', 'whipOut', 'limits', 'smooth', 'cut', 'path', 'blend'];

// Gom dữ liệu camera: config.camera (cấp cảnh) ← params.camera (cấp mục timeline). Chuỗi = tên preset; hàm(ctx) → dữ liệu.
export function specOf(ctx) {
  const norm = (s) => { if (s == null || s === false) return null; if (typeof s === 'function') s = s(ctx); if (typeof s === 'string') s = { preset: s }; return { ...s }; };
  const base = norm(ctx.config.camera) || {}, over = norm(ctx.params?.camera);
  const spec = over ? { ...base, ...over } : base;
  if (over && !over.shots) delete spec.shots;
  if (!Array.isArray(spec.shots) || !spec.shots.length) {
    const one = {};
    for (const k of SHOT_KEYS) if (spec[k] !== undefined) one[k] = spec[k];
    spec.shots = [one];
  }
  return spec;
}

function rigFor(ctx) {
  let r = rigByCtx.get(ctx);
  if (r) return r;
  const spec = specOf(ctx);
  const range = { t0: ctx.entry.offset, t1: ctx.entry.offset + ctx.entry.dur };
  r = { spec, ...buildShots(spec, range, { seedName: ctx.id }) };
  for (const w of r.warnings) console.warn(`[M5 camera ${ctx.id}] ${w}`);
  rigByCtx.set(ctx, r);
  return r;
}

const toArr = (v) => (v == null ? null : v.isVector3 ? [v.x, v.y, v.z] : Array.isArray(v) && v.length >= 3 ? [+v[0], +v[1], +v[2]] : null);
const fromBox3 = (b) => (b.isEmpty() ? null : { min: b.min.toArray(), max: b.max.toArray() });

// Bộ giải mỗi khung: hộp chủ thể, đích, điểm lấy nét — đọc trạng thái cảnh tại tLocal hiện tại (cache trong khung này thôi).
function makeResolver(ctx, t, mod, rig) {
  const scene = ctx.scene, cache = new Map();
  let anchorsNow = null;
  const range = rig.scene.range;
  const anchorsAt = (tt) => {
    if (typeof mod?.anchors !== 'function') return {};
    if (tt === t) return anchorsNow || (anchorsNow = mod.anchors(t, ctx) || {});
    return mod.anchors(tt, ctx) || {};
  };
  const objBox = (name) => { const o = scene.getObjectByName(name); return o ? fromBox3(new THREE.Box3().setFromObject(o)) : null; };
  const autoBox = () => {
    const b = new THREE.Box3(); let any = false;
    scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible && !o.userData.lookIgnore && !o.userData.camIgnore) { b.expandByObject(o); any = true; } });
    return any ? fromBox3(b) : null;
  };
  const box = (spec) => {
    if (spec == null) return null;
    const key = typeof spec === 'string' ? spec : JSON.stringify(spec);
    if (cache.has(key)) return cache.get(key);
    let out = null;
    if (spec === 'auto') out = autoBox();
    else if (typeof spec === 'string') out = objBox(spec);
    else if (Array.isArray(spec) && typeof spec[0] === 'string') {
      const b = new THREE.Box3(); let any = false;
      for (const n of spec) { const o = scene.getObjectByName(n); if (o) { b.expandByObject(o); any = true; } }
      out = any ? fromBox3(b) : null;
    } else if (spec.min && spec.max) out = { min: toArr(spec.min), max: toArr(spec.max) };
    else if (spec.center) {
      const c = toArr(spec.center), h = spec.size ? toArr(spec.size).map((v) => v / 2) : [spec.radius ?? 0.5, spec.radius ?? 0.5, spec.radius ?? 0.5];
      out = { min: v3.sub(c, h), max: v3.add(c, h) };
    }
    cache.set(key, out);
    return out;
  };
  // điểm theo tên: anchor (có thể làm mượt theo thời gian nếu anchors giải tích) → vật theo tên (tâm hộp) → null
  const named = (name, smooth) => {
    const a = anchorsAt(t);
    if (a && a[name] != null) {
      if (smooth > 0 && rig.scene.analyticAnchors) {
        // làm mượt Gauss σ = smooth, mẫu dày 1/120 s (dày hơn khung) → vận tốc gãy của vật (va chạm) thành gia tốc mượt
        const h = 1 / 120, K = Math.ceil(2 * smooth / h);
        let s = [0, 0, 0], ws = 0;
        for (let k = -K; k <= K; k++) {
          const dt = k * h, tt = Math.min(range.t1, Math.max(range.t0, t + dt)), w = Math.exp(-0.5 * (dt / smooth) * (dt / smooth));
          const p = toArr(k === 0 ? a[name] : anchorsAt(tt)[name]);
          if (p) { s = v3.madd(s, p, w); ws += w; }
        }
        return v3.mul(s, 1 / ws);
      }
      return toArr(a[name]);
    }
    const b = box(name);
    if (b) return boxCenter(b);
    const o = scene.getObjectByName(name);
    return o ? toArr(o.getWorldPosition(new THREE.Vector3())) : null;
  };
  const point = (spec, smooth = 0, subject = 'auto') => {
    if (spec == null || spec === 'subject') { const b = box(subject); return b ? boxCenter(b) : [0, 0, 0]; }
    if (Array.isArray(spec) && typeof spec[0] === 'number') return toArr(spec);
    if (spec.isVector3) return toArr(spec);
    if (typeof spec === 'string') { const p = named(spec, smooth); if (p) return p; const b = box(subject); return b ? boxCenter(b) : [0, 0, 0]; }
    if (typeof spec === 'object') { const p = point(spec.anchor ?? spec.object ?? spec.point ?? 'subject', smooth, subject); return spec.offset ? v3.add(p, toArr(spec.offset)) : p; }
    return [0, 0, 0];
  };
  // độ lệch đích mượt − đích thô (chỉ khác 0 khi làm mượt anchor giải tích)
  const targetDelta = (spec, smooth) => {
    if (!(smooth > 0) || !rig.scene.analyticAnchors || typeof spec !== 'string') return null;
    const a = anchorsAt(t); if (!a || a[spec] == null) return null;
    return v3.sub(named(spec, smooth), toArr(a[spec]));
  };
  return { box, target: point, point, targetDelta, aspect: ctx.camera.aspect, fallbackDist: rig.spec.dist ?? 3 };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

// Đặt camera của ctx tại tLocal. Trả bản ghi tư thế (cũng gắn vào ctx.camRig cho QA).
export function applyCamera(ctx, tLocal) {
  const rig = rigFor(ctx);
  if (!rig.shots.length || rig.spec.enabled === false) return null;
  const mod = modByCtx.get(ctx) || kitRef?.engine?.instances?.find((i) => i.ctx === ctx)?.mod;
  // chạy update của cảnh trước để hộp chủ thể / anchor đúng tại tLocal (update thuần → lõi gọi lại lần nữa vô hại)
  if (mod && rig.spec.preUpdate !== false) { mod.update(tLocal, ctx); ctx.scene.updateMatrixWorld(true); }
  const R = makeResolver(ctx, tLocal, mod, rig);
  const pose = evalRig(rig, tLocal, R);
  const sh = pose.shotRef, cam = ctx.camera;
  // hộp cần tránh: chủ thể + avoid, trừ vật được khai báo xuyên qua (through)
  const boxes = [], throughBoxes = [];
  const clr = (b) => (sh.minDist != null ? +sh.minDist : Math.max(0.12 * boxRadius(b), 1e-3));
  if (sh.clearance !== false) {
    const subjName = typeof sh.subject === 'string' ? sh.subject : null;
    const sb = R.box(sh.subject);
    if (sb && !(subjName && sh.through.includes(subjName))) boxes.push({ box: sb, c: clr(sb), label: subjName || 'chủ thể' });
    for (const a of sh.avoid) { if (sh.through.includes(a)) continue; const b = R.box(a); if (b) boxes.push({ box: b, c: clr(b), label: a }); }
  }
  for (const n of sh.through) { const b = R.box(n); if (b) throughBoxes.push({ box: b, label: n }); }
  const pl = placeCamera(pose, cam.aspect, boxes);
  // hướng: hệ trục từ azim/elev/roll, rồi whip + drift xoay tại chỗ trong hệ máy (rung tay / lia máy)
  _m.makeBasis(_a.fromArray(pl.B.r), _b.fromArray(pl.B.u), _c.fromArray(pl.B.dir));
  cam.quaternion.setFromRotationMatrix(_m);
  _e.set((pose.whip.pitch + pose.drift.pitch) * D2R, (pose.whip.yaw + pose.drift.yaw) * D2R, pose.drift.roll * D2R, 'YXZ');
  cam.quaternion.multiply(_q.setFromEuler(_e));
  cam.position.fromArray(pl.P);
  cam.fov = pose.fov;
  // near/far: near nhỏ dần khi máy sát / trong vật (dive_through), far đủ chứa phông
  let dn = Infinity;
  for (const o of [...boxes, ...throughBoxes]) {
    const b = o.box, P = pl.P, inside = P.every((v, k) => v >= b.min[k] && v <= b.max[k]);
    const dd = inside ? Math.min(...[0, 1, 2].map((k) => Math.min(P[k] - b.min[k], b.max[k] - P[k]))) : pointBoxDist(P, b);
    dn = Math.min(dn, dd);
  }
  const nearCap = rig.spec.near ?? CAMERA.near;
  cam.near = Number.isFinite(dn) ? Math.min(nearCap, Math.max(1e-3, 0.3 * dn)) : Math.min(nearCap, Math.max(1e-3, 0.05 * pl.d));
  cam.far = rig.spec.far ?? Math.max(CAMERA.far, pl.d * 50);
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  // tiêu điểm cho DOF của M2 (camera.userData.focus = độ sâu theo trục nhìn) + khẩu độ
  const ud = cam.userData, fwd = _a.set(0, 0, -1).applyQuaternion(cam.quaternion);
  let focusDepth = null, focusPoint = null;
  if (sh.focus !== false && sh.focus !== null) {
    if (typeof sh.focus === 'number') focusDepth = sh.focus;
    else {
      // 'target': lấy nét đúng vật dẫn (không làm mượt) để vật dẫn luôn nét; đích dạng hỗn hợp/nội suy thì dùng đích hiện tại
      const tgt = sh.targetTo == null && pose.join == null && typeof sh.target === 'string' && sh.target !== 'subject' ? R.point(sh.target, 0, sh.subject) : pose.T;
      if (sh.focus === 'surface') {
        // mặt chủ thể nhìn thấy trên đường ngắm qua đích (đích nằm trong hộp chủ thể) — macro không nhòe mặt trước
        const sb = R.box(sh.subject), toCam = v3.sub(pl.P, tgt), L = v3.len(toCam);
        const hit = sb && L > 0 ? rayExit(tgt, v3.mul(toCam, 1 / L), sb) : null;
        focusPoint = hit && hit.inside && hit.tOut < L ? v3.madd(tgt, toCam, hit.tOut / L) : tgt;
      } else focusPoint = sh.focus === 'target' || sh.focus === undefined ? tgt : R.point(sh.focus, 0, sh.subject);
      focusDepth = Math.max(cam.near * 1.01, v3.dot(v3.sub(focusPoint, pl.P), fwd.toArray()));
    }
  }
  if (focusDepth != null) ud.focus = focusDepth; else delete ud.focus;
  ud.focusPoint = focusPoint;
  // khẩu độ: post của M2 đọc thẳng camera.userData.fStop (có = bật DOF cho cảnh đó); không còn dùng kênh ctx.postOverride
  if (pose.fStop != null) ud.fStop = pose.fStop; else delete ud.fStop;
  if (ctx.postOverride?.__m5) delete ctx.postOverride;   // dọn kênh cũ (bản trước của M5) nếu còn sót
  // whip: tham số blur hướng giải tích (px@1080 mỗi khung, màn trập 180°) cho pass blur hướng (đề xuất cho M2)
  const fpx = (BASE_H / 2) / Math.tan(pose.fov * D2R / 2);
  const W = pose.whip;
  ud.whip = W.active ? { px: 0.5 * (W.rate * D2R / 60) * fpx, dir: W.vec, degPerSec: W.rate, dirName: W.dir } : null;
  const rec = {
    t: tLocal, shot: pose.shot, preset: pose.preset, T: pose.T, P: pl.P, d: pl.d, dWanted: pose.d, dmin: pl.dmin,
    azim: pose.azim, elev: pose.elev, roll: pose.roll, fov: pose.fov, frameY: pose.frameY, frameX: pose.frameX,
    focus: focusDepth, fStop: pose.fStop, subjectPoint: pose.T, box: pose.box,
    boxes: boxes.map((o) => ({ min: o.box.min, max: o.box.max, c: o.c, label: o.label })),
    through: throughBoxes.map((o) => ({ min: o.box.min, max: o.box.max, label: o.label })), allowInside: sh.allowInside,
    cutTimes: rig.cutTimes, whip: ud.whip, join: pose.join, warnings: rig.warnings, range: rig.scene.range,
  };
  ctx.camRig = rec;
  return rec;
}

// Tiện ích cho cảnh / module khác: khoảng cách để hộp chiếm `fill` chiều cao khung (fill 0,36 mặc định) + frameY tự tính.
// box: THREE.Box3 hoặc { min:[…], max:[…] }. opts: { azim, elev, fov, aspect, by: 'height'|'width', target }
export function frameSubject(box, fill = DEFAULTS.fill, opts = {}) {
  const b = box?.isBox3 ? { min: box.min.toArray(), max: box.max.toArray() } : { min: toArr(box.min), max: toArr(box.max) };
  const o = { azim: DEFAULTS.azim, elev: DEFAULTS.elev, fov: DEFAULTS.fov, aspect: 9 / 16, ...opts };
  const target = o.target ? toArr(o.target) : boxCenter(b);
  const dist = frameDist(b, fill, { ...o, target });
  return { dist, target, frameY: autoFrameY(b, { ...o, target, d: dist }), radius: boxRadius(b) };
}

async function rememberModule(ctx) {
  if (modByCtx.has(ctx) || !ctx.moduleURL) return;
  try { modByCtx.set(ctx, pickModule(await import(ctx.moduleURL))); } catch (e) { console.warn('[M5 camera] không nạp lại được module cảnh', e); }
}

export const api = { VERSION, PRESETS, DEFAULTS, FRAME, describePresets, frameSubject, applyCamera, specOf };

export function install(kit) {
  kitRef = kit;
  const h = kit.hooks;
  // môi trường chạy TRƯỚC scene.setup và trước đèn M2 (đèn M2 đo tư thế máy lúc dựng): bọc để nhớ module cảnh của ctx.
  const wrapEnv = (p) => {
    const base = p || defaultEnvironment;
    if (base.__m5wrapped) return base;
    const w = Object.create(base);
    w.__m5wrapped = true;
    w.setup = async function (ctx) { await rememberModule(ctx); return base.setup?.call(base, ctx); };
    return w;
  };
  const origSet = h.setEnvironment;
  h.setEnvironment = (p) => origSet(wrapEnv(p));
  origSet(wrapEnv(h.environment));
  h.setCamera({ name: 'm5-camera', update: (ctx, tLocal) => { applyCamera(ctx, tLocal); } });
  if (typeof window !== 'undefined') { window.__camera = api; if (window.KIT) window.KIT.camera = api; }
}

export default { install };
