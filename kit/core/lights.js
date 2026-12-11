// lights.js — M2: rig đèn key / hemi / rim (+ kicker) theo tokens.LIGHT, hướng tính trong HỆ CAMERA,
// shadow map ôm sát vùng chủ thể, bóng mềm PCF nhiều mẫu với bán kính tăng theo khoảng cách vật chắn → vật nhận.
// Preset: studio_soft (mặc định), macro_wet, metal_show, xray. Cảnh chọn bằng config.look ('metal_show' hoặc { preset, ... }).
// Thuần theo t: khi khóa đèn (mặc định) hướng đèn tính MỘT lần lúc dựng từ tư thế camera giữa cảnh; khi không khóa,
// hướng là hàm của camera.quaternion ở khung đó. Không cộng dồn gì giữa các khung.
import * as THREE from 'three';
import { orientEnvironment } from './env.js';

// ----------------------------------------------------------------------------------------------
// Preset: hệ số nhân lên tokens.LIGHT (không chép số của tokens để tokens vẫn là nguồn duy nhất).
//   key.angle = đường kính góc của nguồn sáng (độ): càng lớn bóng càng loe theo khoảng cách.
// ----------------------------------------------------------------------------------------------
// env.strips: tấm sáng mềm trong hệ camera-ngang (az 0 = phía camera, + = bên phải camera; el độ; w/h độ; intensity tuyến tính).
const STUDIO_STRIPS = [
  { az: -58, el: 14, w: 40, h: 56, intensity: 2.2 },     // tấm lớn phía key (trái camera)
  { az: 0, el: -4, w: 44, h: 30, intensity: 0.8 },       // tấm hắt sau lưng camera: mặt nhìn thẳng vào máy không đen
  { az: 62, el: 8, w: 16, h: 52, intensity: 1.3 },       // dải fill bên phải
  { az: 180, el: 30, w: 70, h: 24, intensity: 1.5 },     // tấm sau-trên: viền sáng trên mép và mặt trên
  { az: -118, el: 10, w: 22, h: 50, intensity: 1.4 },    // dải sau-trái: mặt quay sang trái không đen bệt
];
export const LOOK_PRESETS = Object.freeze({
  studio_soft: {
    key: { mul: 1, angle: 10 }, hemi: { mul: 1 }, rim: { mul: 1 },
    env: { mul: 1, strips: STUDIO_STRIPS }, post: {},
  },
  macro_wet: {           // key gần hơn (nguồn to hơn → bóng mềm hơn), kicker ấm phía trước cho highlight ướt, env mạnh hơn
    key: { mul: 1.08, angle: 16, dirCam: [-0.5, 0.58, 0.64] }, hemi: { mul: 1.1 }, rim: { mul: 1.15 },
    kicker: { color: '#FFE2C2', intensity: 1.3, dirCam: [0.42, 0.12, 0.9] },
    env: { mul: 1.35, strips: [...STUDIO_STRIPS, { az: -20, el: 22, w: 10, h: 10, intensity: 6 }] }, post: { dof: { fStop: 2.8 } },
  },
  metal_show: {          // softbox dài, sáng, mép rõ hơn: vệt phản chiếu kim loại đọc được ở mọi góc
    key: { mul: 0.92, angle: 7 }, hemi: { mul: 0.9 }, rim: { mul: 1.3 },
    env: { mul: 1.3, strips: [
      { az: -55, el: 12, w: 14, h: 70, intensity: 6, soft: 0.12 }, { az: 58, el: 10, w: 9, h: 64, intensity: 4, soft: 0.12 },
      { az: 180, el: 32, w: 80, h: 18, intensity: 2.5 }, { az: 0, el: 75, w: 40, h: 40, intensity: 0.8 }] },
    post: {},
  },
  xray: {                // key yếu, rim mạnh, trời lạnh
    key: { mul: 0.38, angle: 12 }, hemi: { mul: 1.35, sky: '#D2EAFF', ground: '#5E6F86' }, rim: { mul: 2.0 },
    env: { mul: 0.7, strips: [{ az: 160, el: 20, w: 40, h: 40, intensity: 3, color: '#BFE6FF' }] }, post: { grade: { saturation: 0.92 } },
  },
});

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof THREE.Vector3);
export function merge(...xs) {
  const out = {};
  for (const x of xs) {
    if (!isObj(x)) continue;
    for (const [k, v] of Object.entries(x)) out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  }
  return out;
}

// Gom cấu hình look của một cảnh: tokens → preset → config.look. Kết quả đặt ở ctx.look (một lần mỗi bản dựng).
export function resolveLook(ctx) {
  if (ctx.look && ctx.look.__resolved) return ctx.look;
  const T = ctx.tokens, L = T.LIGHT, cfg = ctx.config || {};
  let user = cfg.look;
  if (typeof user === 'string') user = { preset: user };
  user = user || {};
  const name = LOOK_PRESETS[user.preset] ? user.preset : 'studio_soft';
  if (user.preset && !LOOK_PRESETS[user.preset]) console.warn(`[look] preset "${user.preset}" không có, dùng studio_soft`);
  const P = LOOK_PRESETS[name];
  const key = merge({ color: L.key.color, intensity: L.key.intensity * (P.key.mul ?? 1), dirCam: L.key.dirCam, castShadow: L.key.castShadow, shadowMap: L.key.shadowMap, angle: P.key.angle }, P.key.dirCam ? { dirCam: P.key.dirCam } : {}, user.key);
  const hemi = merge({ sky: P.hemi.sky || L.hemi.sky, ground: P.hemi.ground || L.hemi.ground, intensity: L.hemi.intensity * (P.hemi.mul ?? 1) }, user.hemi);
  const rim = user.rim === false ? false : merge({ color: L.rim.color, intensity: L.rim.intensity * (P.rim.mul ?? 1), dirCam: L.rim.dirCam, minY: 0.22 }, user.rim);
  const kicker = user.kicker === false ? false : (P.kicker || user.kicker ? merge(P.kicker || {}, user.kicker) : false);
  const env = user.env === false ? false : merge({
    file: 'hdri/studio_small_08_2k.hdr', intensity: L.envIntensity * (P.env.mul ?? 1), gain: 1.3, max: 6,
    rotation: 'camera', rotationOffset: 0, strips: P.env.strips || null,
  }, user.env);
  const backdrop = user.backdrop === false ? false : merge({ floor: true, floorY: 0 }, user.backdrop);
  // vùng chủ thể: config.look.subject → config.lights {target, radius} (hợp đồng lõi) → tự đo
  const lc = isObj(cfg.lights) ? cfg.lights : {};
  const subject = user.subject || (lc.target ? { center: lc.target, radius: lc.radius } : null);
  const look = ctx.look || {};
  Object.assign(look, {
    __resolved: true, preset: name, key, hemi, rim, kicker, env, backdrop, subjectCfg: subject,
    lock: user.lock ?? user.lockLights ?? true, exposure: user.exposure, presetPost: P.post || {},
    unitScale: user.unitScale ?? 1,
  });
  ctx.look = look;
  return look;
}

// ----------------------------------------------------------------------------------------------
// Bóng mềm: thay getShadow (PCF) của three r186.
//  shadow.radius >= 0 : PCF Vogel KIT_PCF_TAPS mẫu, bán kính cố định (texel) — dùng cho đèn khác (M11 kicker...).
//  shadow.radius <  0 : "contact hardening": -radius = K (texel bán kính penumbra / đơn vị độ sâu bóng).
//                       Tìm vật chắn bằng phép so sánh phần cứng ở nhiều mức độ sâu → bán kính = khoảng cách × K.
//  Có receiver-plane depth bias (đạo hàm màn hình) để PCF bán kính lớn không tự đổ bóng lên mặt nghiêng.
//  Xoay đĩa mẫu bằng interleaved gradient noise theo điểm ảnh → tất định, không temporal.
// ----------------------------------------------------------------------------------------------
const PCF_TAPS = 40, SEARCH_TAPS = 12, LEVELS = 7, SEARCH_R = 40, MAX_R = 40;
export function installSoftShadows() {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes('KIT_SOFT_SHADOW')) return true;
  const start = chunk.indexOf('float getShadow( sampler2DShadow shadowMap');
  const end = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', start);
  if (start < 0 || end < 0) { console.warn('[look] không tìm thấy getShadow PCF của three — giữ bóng mặc định'); return false; }
  const fn = /* glsl */`float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			// KIT_SOFT_SHADOW
			vec3 sc = shadowCoord.xyz / shadowCoord.w;
			sc.z += shadowBias;
			vec3 ddx = dFdx( sc ), ddy = dFdy( sc );
			float det = ddx.x * ddy.y - ddx.y * ddy.x;
			vec2 dz = abs( det ) > 1e-14 ? vec2( ddy.y * ddx.z - ddx.y * ddy.z, ddx.x * ddy.z - ddy.x * ddx.z ) / det : vec2( 0.0 );
			float dzMax = 0.05 * shadowMapSize.x / float( ${MAX_R} );   // hiệu chỉnh tối đa 0,05 đơn vị độ sâu ở bán kính lớn nhất
			dz = clamp( dz, vec2( - dzMax ), vec2( dzMax ) );
			float shadow = 1.0;
			bool inFrustum = sc.x >= 0.0 && sc.x <= 1.0 && sc.y >= 0.0 && sc.y <= 1.0;
			if ( inFrustum && sc.z <= 1.0 ) {
				vec2 texel = vec2( 1.0 ) / shadowMapSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				float rTex = shadowRadius;
				if ( shadowRadius < 0.0 ) {
					float K = - shadowRadius;
					float sumP = 0.0, nB = 0.0;
					for ( int i = 0; i < ${SEARCH_TAPS}; i ++ ) {
						vec2 o = vogelDiskSample( i, ${SEARCH_TAPS}, phi + 1.7 ) * float( ${SEARCH_R} ) * texel;
						float zr = sc.z + dot( dz, o );
						float prev = 0.0, acc = 0.0, b0 = 0.0;
						for ( int k = 0; k < ${LEVELS}; k ++ ) {
							float pk = 0.75 * exp2( float( k ) );
							float b = 1.0 - textureLod( shadowMap, vec3( sc.xy + o, zr - pk / K ), 0.0 );
							if ( k == 0 ) b0 = b;
							acc += b * ( pk - prev ); prev = pk;
						}
						sumP += acc; nB += b0;
					}
					if ( nB < 1e-3 ) return 1.0;
					rTex = clamp( sumP / nB, 1.0, float( ${MAX_R} ) );
				}
				float radius = rTex * texel.x;
				float acc = 0.0;
				for ( int i = 0; i < ${PCF_TAPS}; i ++ ) {
					vec2 o = vogelDiskSample( i, ${PCF_TAPS}, phi ) * radius;
					acc += textureLod( shadowMap, vec3( sc.xy + o, sc.z + dot( dz, o ) ), 0.0 );
				}
				shadow = acc / float( ${PCF_TAPS} );
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	`;
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, start) + fn + chunk.slice(end);
  return true;
}

// ----------------------------------------------------------------------------------------------
// Tiện ích: chạy lại camera + update của cảnh tại tLocal (thuần) để đọc tư thế máy / khối bao vật lúc dựng.
// ----------------------------------------------------------------------------------------------
const pickModule = (m) => (m && m.default && typeof m.default === 'object' && typeof m.default.update === 'function' ? m.default : m);
async function poseAt(ctx, times) {
  const mod = pickModule(await import(ctx.moduleURL));
  const out = [];
  for (const t of times) {
    if (ctx.hooks.camera && ctx.config.camera != null) ctx.hooks.camera.update(ctx, t);
    mod.update(t, ctx);
    ctx.camera.updateMatrixWorld();
    ctx.scene.updateMatrixWorld(true);
    out.push({ t, q: ctx.camera.quaternion.clone(), p: ctx.camera.position.clone(), box: casterBox(ctx) });
  }
  return out;
}
function casterBox(ctx) {
  const box = new THREE.Box3(); let any = false;
  ctx.scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible && !o.userData.lookIgnore) { box.expandByObject(o); any = true; } });
  return any ? box : null;
}

// Vùng chủ thể: { center: Vector3, radius }. Tự đo = hợp các khối bao vật đổ bóng ở 5 thời điểm của cảnh.
async function measureSubject(ctx, look) {
  const e = ctx.entry, times = [0, 0.25, 0.5, 0.75, 1].map((k) => e.offset + k * e.dur);
  const lockT = typeof look.lock === 'number' ? look.lock : e.offset + e.dur / 2;
  const poses = await poseAt(ctx, [...times, lockT]);
  let subject;
  if (look.subjectCfg && look.subjectCfg.center) {
    subject = { center: new THREE.Vector3(...look.subjectCfg.center), radius: look.subjectCfg.radius || 1 };
  } else {
    const box = new THREE.Box3(); let any = false;
    for (const p of poses) if (p.box) { box.union(p.box); any = true; }
    const s = any ? box.getBoundingSphere(new THREE.Sphere()) : new THREE.Sphere(new THREE.Vector3(), 1);
    subject = { center: s.center.clone(), radius: Math.max(1e-3, s.radius) };
  }
  return { subject, lockPose: poses[poses.length - 1] };
}

// ----------------------------------------------------------------------------------------------
// Đặt đèn theo một quaternion camera và ôm shadow camera sát vùng chủ thể (+ bóng chiếu xuống sàn).
// ----------------------------------------------------------------------------------------------
const _tmpCam = new THREE.OrthographicCamera();   // camera: lookAt hướng −z về đích (Object3D thường hướng +z)
function camDir(dirCam, q) { return new THREE.Vector3().fromArray(dirCam).normalize().applyQuaternion(q); }

function fitShadow(st, look) {
  const { key, subject } = st, c = subject.center, R = subject.radius, d = st.keyDir;
  const dist = R * 6;
  key.position.copy(c).addScaledVector(d, dist); key.target.position.copy(c);
  key.updateMatrixWorld(); key.target.updateMatrixWorld();
  if (!key.castShadow) return;
  // điểm cần phủ: 8 góc khối bao cầu chủ thể + bóng chiếu của chúng lên mặt sàn theo hướng đèn
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push(new THREE.Vector3(c.x + sx * R, c.y + sy * R, c.z + sz * R));
  const bd = look.backdrop;
  if (bd && bd.floor !== false && d.y > 0.05) {
    const fy = bd.floorY ?? 0, n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], h = Math.max(0, p.y - fy), len = Math.min(h / d.y, R * 6);
      pts.push(p.clone().addScaledVector(d, -len));
    }
  }
  _tmpCam.position.copy(key.position); _tmpCam.up.set(0, 1, 0);
  if (Math.abs(d.y) > 0.999) _tmpCam.up.set(0, 0, 1);
  _tmpCam.lookAt(c); _tmpCam.updateMatrixWorld();
  const inv = _tmpCam.matrixWorld.clone().invert();
  const b = new THREE.Box3();
  for (const p of pts) b.expandByPoint(p.clone().applyMatrix4(inv));
  const m = R * 0.12;                       // lề cho vùng loe của bóng
  const sc = key.shadow.camera;
  sc.up.copy(_tmpCam.up);
  sc.left = b.min.x - m; sc.right = b.max.x + m; sc.bottom = b.min.y - m; sc.top = b.max.y + m;
  sc.near = Math.max(1e-3, -b.max.z - m); sc.far = -b.min.z + m;
  sc.updateProjectionMatrix();
  // bóng mềm: K = texel bán kính / đơn vị độ sâu = 0.5·(far−near)·tan(góc nguồn) / (right−left) · mapSize
  const span = Math.max(sc.right - sc.left, sc.top - sc.bottom), depth = sc.far - sc.near;
  const ang = (look.key.angle ?? 4.5) * Math.PI / 180, size = key.shadow.mapSize.x;
  const K = 0.5 * depth * Math.tan(ang) / span * size;
  key.shadow.radius = look.key.softShadow === false ? 2 : -Math.max(1e-3, K);
  const texelWorld = span / size;
  key.shadow.bias = look.key.bias ?? -0.00015;
  key.shadow.normalBias = look.key.normalBias ?? texelWorld * 1.6;
  st.shadowInfo = { span, depth, K, texelWorld };
}

function place(st, look, q) {
  st.keyDir = camDir(look.key.dirCam, q);
  fitShadow(st, look);
  const c = st.subject.center, R = st.subject.radius;
  if (st.rim) {
    const d = camDir(look.rim.dirCam, q);
    if (d.y < look.rim.minY) { d.y = look.rim.minY; d.normalize(); }   // máy nhìn từ trên: rim không chui xuống dưới sàn
    st.rim.position.copy(c).addScaledVector(d, R * 6); st.rim.target.position.copy(c);
    st.rim.updateMatrixWorld(); st.rim.target.updateMatrixWorld();
  }
  if (st.kicker) {
    const d = camDir(look.kicker.dirCam, q);
    st.kicker.position.copy(c).addScaledVector(d, R * 6); st.kicker.target.position.copy(c);
    st.kicker.updateMatrixWorld(); st.kicker.target.updateMatrixWorld();
  }
}

// ----------------------------------------------------------------------------------------------
// Provider cho hooks.setLights
// ----------------------------------------------------------------------------------------------
export const lookLights = {
  name: 'm2-lights',
  async setup(ctx) {
    const look = resolveLook(ctx), scene = ctx.scene;
    const st = {};
    st.hemi = new THREE.HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity);
    st.hemi.position.set(0, 1, 0);
    st.key = new THREE.DirectionalLight(look.key.color, look.key.intensity);
    st.key.castShadow = look.key.castShadow !== false && ctx.config.lights?.shadow !== false;
    st.key.shadow.mapSize.set(look.key.shadowMap, look.key.shadowMap);
    scene.add(st.hemi, st.key, st.key.target);
    if (look.rim) { st.rim = new THREE.DirectionalLight(look.rim.color, look.rim.intensity); scene.add(st.rim, st.rim.target); }
    if (look.kicker) { st.kicker = new THREE.DirectionalLight(look.kicker.color, look.kicker.intensity); scene.add(st.kicker, st.kicker.target); }
    const { subject, lockPose } = await measureSubject(ctx, look);
    st.subject = subject; look.subject = subject;
    // core defaultLights tương thích: target/radius
    st.target = subject.center; st.radius = subject.radius;
    st.locked = look.lock !== false;
    if (st.locked) { place(st, look, lockPose.q); st.lockT = lockPose.t; orientEnvironment(ctx, look, lockPose.p, subject.center); }
    look.lightState = st;
    if (look.onSubject) for (const fn of look.onSubject) fn(ctx, subject);   // backdrop đo lại vùng sàn
    return st;
  },
  update(ctx, tLocal, st) {
    if (!st.locked) { place(st, ctx.look, ctx.camera.quaternion); orientEnvironment(ctx, ctx.look, ctx.camera.position, st.subject.center); }
  },
};
