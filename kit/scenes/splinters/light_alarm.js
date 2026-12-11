// light_alarm.js — S05 `alarm` · câu 4 „In der Lederhaut schlägt der Fremdkörper Alarm." (KE_HOACH_CHI_TIET mục 4, S05)
// Thế giới = createSection (giờ phim). Thêm: 3 vòng sóng báo động (fx forceRing, màu info #9FE6FF) toả từ splinter_tip tại BEATS.alarm[0..2],
// mỗi vòng lan 0 → 0,6 u trong 0,9 s trên mặt phẳng mặt cắt, bị cắt theo ranh TRUNG BÌ (không tràn lên biểu bì / ra ngoài khối);
// đoạn mạch sáng lên +30 % trong ≈ 0,25 s khi vòng quét qua (vá shader mạch: khoảng cách tới mũi dằm so với bán kính vòng thật radiusAt).
// Mạch giãn / đập nhanh gấp đôi tiếp nối S04. Cú máy: params.camera (orbit_small azim −4° → +22°, fill 0,50 → 0,515, đích splinter_tip, frameY 864, f/9).
// params.alarm (tuỳ chọn): { radius (0,6), life (0,9), glow (0,30) }.
// Anchor trả ra: splinter_tip, dermis_label (nhãn „Lederhaut", fact F03 — chữ do lead khai).
import * as THREE from 'three';
import { BEATS, filmT, setupSection, SECTION_CONFIG, PAL } from './common.js';
import { fxFromData } from '../../fx/index.js';
import { prepVessels, driveVessels, fixDupNames } from './light__shared.js';

export const id = 'splinters_alarm';
export const duration = 2.41;
const camera = (ctx) => ({ subject: ctx.state.sec ? ctx.state.sec.subject : undefined, near: 0.02, far: 80,
  shots: [{ preset: 'orbit_small', target: 'splinter_tip', from: { fill: 0.5, azim: -4, elev: 11, frameY: 864 }, to: { azim: 22, fill: 0.515 }, fStop: 9 }] });
export const config = { ...SECTION_CONFIG({ fStop: 9 }), camera };

const FRONT_GLSL_HEAD = 'uniform vec3 uAlC; uniform vec3 uAlRad; uniform vec3 uAlAmp; varying vec3 vAlW;\n';
const FRONT_GLSL_BODY = `
{ float d = length(vAlW.xy - uAlC.xy); float g = 0.0;
  for (int i = 0; i < 3; i++) { float r = uAlRad[i]; float behind = r - d;
    if (r > 0.0) g = max(g, uAlAmp[i] * smoothstep(0.0, 0.03, behind) * exp(-max(behind, 0.0) / 0.12)); }
  gl_FragColor.rgb += vec3(0.62, 0.90, 1.0) * g * max(gl_FragColor.rgb.r, 0.25); }
`;
/** vá vật liệu mạch (giữ onBeforeCompile cũ) để sáng theo vòng sóng; U = { c, rad, amp } dùng chung */
function patchAlarm(m, U) {
  const ob = m.onBeforeCompile, ok = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (ob) ob.call(this, sh, r);
    sh.uniforms.uAlC = U.c; sh.uniforms.uAlRad = U.rad; sh.uniforms.uAlAmp = U.amp;
    sh.vertexShader = 'varying vec3 vAlW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAlW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = FRONT_GLSL_HEAD + sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + FRONT_GLSL_BODY);
  };
  m.customProgramCacheKey = () => (ok ? ok.call(m) : '') + '|alarm1';
  m.needsUpdate = true;
}

export async function setup(ctx) {
  const s = ctx.state, P = (ctx.params && ctx.params.alarm) || {};
  const sec = fixDupNames(await setupSection(ctx));
  prepVessels(s);
  const A = sec.anchors(BEATS.alarm[0]), block = sec.block, tip = A.splinter_tip;
  const R = P.radius ?? 0.6, life = P.life ?? 0.9, speed = (2.2 * R) / life;
  // vòng nằm trên mặt cắt (nâng nhẹ khỏi relief); cắt theo ranh trung bì
  const yTop = block.y('dermis', tip.x, block.Z1), yBot = block.yBot('dermis', tip.x, block.Z1);
  s.ringC = new THREE.Vector3(tip.x, tip.y, block.Z1 + 0.05);
  const bounds = { center: [0, (yTop + yBot) / 2, block.Z1 + 0.05], u: [1, 0, 0], halfU: (block.X1 - block.X0) / 2 - 0.02, halfV: (yTop - yBot) / 2 - 0.015, edge: 0.05 };
  s.fx = fxFromData(ctx, BEATS.alarm.map((t0, i) => ({ type: 'forceRing', id: 'vong' + i, at: 'ringC', t0, radius: R, speed, rings: 1, color: PAL.info, core: '#E8FAFF',
    normal: [0, 0, 1], bounds, width: 0.03, intensity: 5, bloom: 0.8, distort: 0, alpha: 1, seed: 11 + i })), { anchors: () => ({ ringC: s.ringC.toArray() }) });
  s.al = { c: { value: new THREE.Vector3(tip.x, tip.y, 0) }, rad: { value: new THREE.Vector3() }, amp: { value: new THREE.Vector3() } };
  s.glow = P.glow ?? 0.55; s.life = life;
  for (const m of s.vesselMats) patchAlarm(m, s.al);
}

export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);
  s.sec.update(T);
  driveVessels(s, T);
  s.fx.update(T);
  s.al.rad.value.set(...s.fx.items.map((f) => f.radiusAt(T)));
  s.al.amp.value.set(...BEATS.alarm.map((t0) => { const u = (T - t0) / (s.life * 0.55 + 0.1); return u <= 0 || u >= 1 ? 0 : s.glow * (1 - u); }));
  s.focusPoint.copy(s.sec.focusAt(T));
}

export function anchors(t, ctx) {
  const a = ctx.state.sec.anchors(filmT(ctx, t)), sel = (ctx.params && ctx.params.anchors) || ['splinter_tip', 'dermis_label'];
  // dermis_label của common nằm x −0,62 → ra ngoài khung ở cỡ S05 (qa_safe x −258): dùng điểm riêng trong trung bì, bên trái mũi dằm, còn trong khung
  a.dermis_label = new THREE.Vector3(a.splinter_tip.x - 0.30, a.splinter_tip.y + 0.24, ctx.state.sec.block.Z1);
  const out = {}; for (const k of sel) if (a[k]) out[k] = a[k];
  return out;
}
export function dispose(ctx) { ctx.state.fx?.dispose?.(); ctx.state.soft?.dispose(); }
