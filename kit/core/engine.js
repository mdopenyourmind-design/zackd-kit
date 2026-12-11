// engine.js — lõi dựng hình của kit: renderer, registry cảnh, timeline, điểm cắm (hooks), nạp asset có cache, ghép lớp chữ.
// Hợp đồng: khung = hàm thuần của t. Trong đường vẽ không có nguồn ngẫu nhiên hay đồng hồ, không cộng dồn trạng thái giữa các khung.
// Tài liệu đầy đủ: core/README.md.
import * as THREE from 'three';
import { FORMAT } from './format.js';
import * as TOKENS from './tokens.js';
import * as util from './util.js';
import { createTimeline } from './timeline.js';

export const VERSION = '0.1.1';
export const KIT_ROOT = new URL('../', import.meta.url);      // thư mục kit/
export const ASSETS_ROOT = new URL('assets/', KIT_ROOT);      // kit/assets/

// ======================================================================
// Pass toàn màn hình dùng chung (M2 dùng lại được)
// ======================================================================
const FS_GEO = new THREE.PlaneGeometry(2, 2);
const FS_CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const FS_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// makePass(fragmentShader, uniforms, { defines }) → { material, uniforms, render(renderer, target) }.
// Shader biên dịch dạng GLSL ES 3.0 (WebGL2) nên dùng được texelFetch; gl_FragColor vẫn hợp lệ.
export function makePass(fragmentShader, uniforms = {}, { defines = {}, transparent = false, blending } = {}) {
  const material = new THREE.ShaderMaterial({ uniforms, defines, vertexShader: FS_VERT, fragmentShader, depthTest: false, depthWrite: false, transparent });
  if (blending !== undefined) material.blending = blending;
  const mesh = new THREE.Mesh(FS_GEO, material); mesh.frustumCulled = false;
  const scene = new THREE.Scene(); scene.add(mesh);
  return {
    material, uniforms: material.uniforms, mesh, scene,
    render(renderer, target = null) { renderer.setRenderTarget(target); renderer.render(scene, FS_CAM); },
    dispose() { material.dispose(); },
  };
}

// GLSL dùng chung: tone map Khronos PBR Neutral + OETF sRGB.
export const GLSL_COMMON = /* glsl */`
vec3 kitNeutral(vec3 color){
  const float sc = 0.76; const float desat = 0.15;
  float x = min(color.r, min(color.g, color.b));
  float off = x < 0.08 ? x - 6.25 * x * x : 0.04; color -= off;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < sc) return color;
  const float d = 1. - sc; float np = 1. - d * d / (peak + d - sc);
  color *= np / peak; float g = 1. - 1. / (desat * (peak - np) + 1.);
  return mix(color, vec3(np), g);
}
vec3 kitOETF(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - 0.055, step(0.0031308, c)); }
`;

// ======================================================================
// Hooks: điểm cắm cho M2 (đèn, env, post), M4 (lớp chữ), M5 (camera)
// ======================================================================
function createHooks() {
  const h = {
    lights: null,        // { name, setup(ctx) → state, update?(ctx, tLocal, state), afterSetup?(ctx, state) }
    environment: null,   // { name, async setup(ctx), afterSetup?(ctx) }
    post: null,          // factory({ renderer, THREE, format, tokens, makePass, GLSL_COMMON }) → { render(frame), dispose?() }
    camera: null,        // { name, update(ctx, tLocal) } — chỉ gọi khi cảnh khai config.camera
    overlays: [],        // [{ fn(g, info), order, boxes?(info) }]
    readyTasks: [],      // Promise mà KIT.ready phải chờ (font, bảng tra...)
    before: [], after: [],
  };
  h.setLights = (p) => { h.lights = p; };
  h.setEnvironment = (p) => { h.environment = p; };
  h.setPost = (factory) => { h.post = factory; };
  h.setCamera = (p) => { h.camera = p; };
  // boxes(info) → [{ id, text, x, y, w, h }] (px đầu ra, góc trên trái): tùy chọn, cho KIT.textBoxesAt / QA vùng an toàn
  h.addOverlay = (fn, { order = 0, boxes = null } = {}) => { h.overlays.push({ fn, order, boxes }); h.overlays.sort((a, b) => a.order - b.order); };
  h.addReadyTask = (p) => { h.readyTasks.push(typeof p === 'function' ? Promise.resolve().then(p) : Promise.resolve(p)); };
  h.onBeforeUpdate = (fn) => { h.before.push(fn); };
  h.onAfterUpdate = (fn) => { h.after.push(fn); };
  return h;
}
export const hooks = createHooks();

// ---------- mặc định tối giản khi chưa có M2 ----------
// Đèn: hemi + key directional theo tokens.LIGHT; hướng key tính trong hệ camera mỗi khung (hàm thuần của tư thế camera).
export const defaultLights = {
  name: 'core-default',
  setup(ctx) {
    const { THREE: T, scene, tokens } = ctx, L = tokens.LIGHT, cfg = ctx.config.lights || {};
    const hemi = new T.HemisphereLight(L.hemi.sky, L.hemi.ground, L.hemi.intensity);
    hemi.position.set(0, 1, 0);
    const key = new T.DirectionalLight(L.key.color, L.key.intensity);
    key.castShadow = cfg.shadow !== false && L.key.castShadow;
    key.shadow.mapSize.set(L.key.shadowMap, L.key.shadowMap);
    scene.add(hemi, key, key.target);
    // vùng bóng: theo config.lights { target, radius } hoặc khối bao các vật đổ bóng lúc dựng
    let target = cfg.target ? new T.Vector3(...cfg.target) : null, radius = cfg.radius || 0;
    if (!target || !radius) {
      scene.updateMatrixWorld(true);
      const box = new T.Box3(); let any = false;
      scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible) { box.expandByObject(o); any = true; } });
      if (!any) scene.traverse((o) => { if (o.isMesh && o.visible) { box.expandByObject(o); any = true; } });
      const s = any ? box.getBoundingSphere(new T.Sphere()) : new T.Sphere(new T.Vector3(), 5);
      target = target || s.center.clone(); radius = radius || Math.max(0.01, s.radius * 1.25);
    }
    const sc = key.shadow.camera;
    sc.left = -radius; sc.right = radius; sc.top = radius; sc.bottom = -radius; sc.near = radius * 0.25; sc.far = radius * 6; sc.updateProjectionMatrix();
    key.shadow.bias = -0.0005; key.shadow.normalBias = radius * 0.004; key.shadow.radius = 4;
    return { hemi, key, target, radius, dir: new T.Vector3().fromArray(L.key.dirCam).normalize() };
  },
  update(ctx, tLocal, st) {
    const d = st.dir.clone().applyQuaternion(ctx.camera.quaternion);
    st.key.target.position.copy(st.target);
    st.key.position.copy(st.target).addScaledVector(d, st.radius * 3);
    st.key.target.updateMatrixWorld(); st.key.updateMatrixWorld();
  },
};
// Môi trường: chỉ đặt màu nền phẳng nếu cảnh chưa đặt (M2 thay bằng phông + HDRI).
export const defaultEnvironment = {
  name: 'core-default',
  setup(ctx) { if (!ctx.scene.background) ctx.scene.background = new ctx.THREE.Color(ctx.tokens.COLOR.bgMid); },
};
// Post: chỉ gom supersampling (lọc hộp SS×SS) + tone map neutral + OETF sRGB. Không AO / DOF / bloom / grade.
export function defaultPost({ renderer, format }) {
  const pass = makePass(GLSL_COMMON + /* glsl */`
    uniform sampler2D tScene; uniform float uExposure;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy) * SS;
      vec4 acc = vec4(0.);
      for (int y = 0; y < SS; y++) for (int x = 0; x < SS; x++) acc += texelFetch(tScene, p + ivec2(x, y), 0);
      acc /= float(SS * SS);
      vec3 c = kitNeutral(acc.rgb * uExposure);
      gl_FragColor = vec4(kitOETF(clamp(c, 0., 1.)), 1.);
    }`, { tScene: { value: null }, uExposure: { value: 1 } }, { defines: { SS: format.SS } });
  return {
    name: 'core-default',
    render(f) {
      pass.uniforms.tScene.value = f.sceneRT.texture;
      pass.uniforms.uExposure.value = f.ctx.config.exposure ?? 1;
      pass.render(renderer, f.output);
    },
    dispose() { pass.dispose(); },
  };
}

// ======================================================================
// Nạp asset có cache: đường dẫn tương đối tính từ kit/assets/
//   'tex/steel.jpg'          → kit/assets/tex/steel.jpg
//   'kit:scenes/x/a.png'     → kit/scenes/x/a.png
//   new URL('./a.png', import.meta.url) hoặc 'http://…' → giữ nguyên (file đặt cạnh cảnh)
// ======================================================================
export function createAssets(renderer) {
  const cache = new Map(), pending = new Set();
  const url = (p) => {
    if (p instanceof URL) return p.href;
    const s = String(p);
    if (s.startsWith('kit:')) return new URL(s.slice(4).replace(/^\/+/, ''), KIT_ROOT).href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    return new URL(s.replace(/^\/+/, ''), ASSETS_ROOT).href;
  };
  const track = (key, make) => {
    if (cache.has(key)) return cache.get(key);
    const pr = make();
    cache.set(key, pr); pending.add(pr);
    pr.then(() => pending.delete(pr), () => pending.delete(pr));
    return pr;
  };
  const fail = (u) => (e) => { throw new Error(`Không nạp được asset ${u}: ${e?.message || e}`); };
  let rgbe = null, gltfMod = null, pmrem = null;
  const api = {
    url,
    // Texture ảnh. srgb: ảnh màu (true) hay dữ liệu (normal/roughness: false).
    texture(path, { srgb = true, repeat = false, flipY = true, anisotropy = 8 } = {}) {
      const u = url(path), key = `tex|${u}|${srgb}|${repeat}|${flipY}|${anisotropy}`;
      return track(key, () => new THREE.TextureLoader().loadAsync(u).then((t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.flipY = flipY; t.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy());
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.needsUpdate = true; return t;
      }, fail(u)));
    },
    // HDRI .hdr (RGBE) dạng equirect. gain/max: nhân và kẹp cường độ trước khi dùng.
    hdri(path, { gain = 1, max = Infinity } = {}) {
      const u = url(path), key = `hdr|${u}|${gain}|${max}`;
      return track(key, async () => {
        if (!rgbe) rgbe = (await import('three/addons/loaders/RGBELoader.js')).RGBELoader;
        const tex = await new rgbe().setDataType(THREE.FloatType).loadAsync(u).catch(fail(u));
        if (gain !== 1 || max !== Infinity) { const d = tex.image.data; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.min(d[i + c] * gain, max); }
        tex.mapping = THREE.EquirectangularReflectionMapping; tex.needsUpdate = true;
        return tex;
      });
    },
    // HDRI đã lọc PMREM, gán thẳng vào scene.environment.
    envMap(path, opts = {}) {
      const u = url(path), key = `env|${u}|${opts.gain ?? 1}|${opts.max ?? Infinity}`;
      return track(key, async () => {
        const hdr = await api.hdri(path, opts);
        pmrem = pmrem || new THREE.PMREMGenerator(renderer);
        return pmrem.fromEquirectangular(hdr).texture;
      });
    },
    // GLB/GLTF. Cần kit/vendor/three/addons/loaders/GLTFLoader.js (chưa chép ở M1, xem README).
    // Trả về gltf gốc dùng chung: mỗi cảnh nên dùng gltf.scene.clone(true).
    gltf(path) {
      const u = url(path);
      return track(`gltf|${u}`, async () => {
        if (!gltfMod) {
          try { gltfMod = await import('three/addons/loaders/GLTFLoader.js'); }
          catch (e) { throw new Error('Thiếu kit/vendor/three/addons/loaders/GLTFLoader.js (bản r186). Chép file đó vào vendor rồi thử lại.'); }
        }
        return new gltfMod.GLTFLoader().loadAsync(u).catch(fail(u));
      });
    },
    json(path) { const u = url(path); return track(`json|${u}`, () => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch(fail(u))); },
    text(path) { const u = url(path); return track(`text|${u}`, () => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).catch(fail(u))); },
    // Chờ đến khi không còn asset nào đang nạp (kể cả asset được yêu cầu thêm trong lúc chờ).
    async idle() { while (pending.size) await Promise.all([...pending].map((p) => p.catch(() => {}))); },
    get size() { return cache.size; },
  };
  return api;
}

// ======================================================================
// Vẽ vùng an toàn (?guides=1) lên lớp 2D — vẽ vào ảnh cuối để kiểm, không bao giờ bật khi xuất thật.
// ======================================================================
export function drawGuides(g, format) {
  const S = TOKENS.safeRect(format), W = format.W, H = format.H, u = format.u;
  g.save();
  g.fillStyle = 'rgba(255,40,40,0.28)';
  g.fillRect(0, 0, W, S.top);                                   // 15 % trên
  g.fillRect(0, S.bottom, W, H - S.bottom);                     // 25 % dưới
  g.fillStyle = 'rgba(255,140,0,0.30)';
  g.fillRect(S.textX1, S.rightColY, W - S.textX1, S.bottom - S.rightColY); // cột phải nửa dưới
  const band = (y0, y1, col) => { g.strokeStyle = col; g.lineWidth = 2 * u; g.setLineDash([14 * u, 10 * u]); g.strokeRect(S.textX0, y0, S.textX1 - S.textX0, y1 - y0); };
  band(S.label[0], S.label[1], 'rgba(255,255,255,0.85)');
  band(S.subject[0], S.subject[1], 'rgba(120,255,140,0.9)');
  band(S.caption[0], S.caption[1], 'rgba(255,230,80,0.95)');
  g.setLineDash([]);
  g.fillStyle = 'rgba(120,255,140,0.18)'; g.fillRect(0, S.focusY[0], W, S.focusY[1] - S.focusY[0]);
  g.strokeStyle = 'rgba(255,230,80,0.95)'; g.lineWidth = 2 * u;
  g.beginPath(); g.moveTo(S.textX0, S.captionCenterY); g.lineTo(S.textX1, S.captionCenterY); g.stroke();
  g.beginPath(); g.moveTo(S.textX0, 0); g.lineTo(S.textX0, H); g.moveTo(S.textX1, 0); g.lineTo(S.textX1, H); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
  g.font = `700 ${Math.round(24 * u)}px sans-serif`; g.textBaseline = 'top'; g.fillStyle = '#fff';
  const lab = (s, x, y) => { g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(s, x, y); g.fillText(s, x, y); };
  lab('15% trên — chỉ nền', 16 * u, S.top - 34 * u);
  lab('nhãn / tiêu đề 300–640', S.textX0 + 8 * u, S.label[0] + 6 * u);
  lab('chủ thể 480–1180 · nhìn chính 760–900', S.textX0 + 8 * u, S.focusY[0] + 6 * u);
  lab('phụ đề 1190–1340', S.textX0 + 8 * u, S.caption[0] + 6 * u);
  lab('25% dưới — chỉ nền', 16 * u, S.bottom + 10 * u);
  lab('x>918', S.textX1 + 8 * u, S.rightColY + 8 * u);
  g.restore();
}

// ======================================================================
// Engine
// ======================================================================
const pickModule = (m) => (m && m.default && typeof m.default === 'object' && typeof m.default.update === 'function' ? m.default : m);

function sceneModuleURL(ref, base) {
  const s = String(ref);
  if (s.endsWith('.js') || s.includes('/')) return new URL(s, base).href;
  return new URL(`scenes/${s}/scene.js`, KIT_ROOT).href;
}

function checkScene(mod, where) {
  const miss = [];
  if (typeof mod.setup !== 'function') miss.push('setup(ctx)');
  if (typeof mod.update !== 'function') miss.push('update(tLocal, ctx)');
  if (!(Number(mod.duration) > 0)) miss.push('duration > 0');
  if (!mod.id) miss.push('id');
  if (miss.length) throw new Error(`Cảnh ${where} thiếu: ${miss.join(', ')}`);
}

export class Engine {
  constructor({ format = FORMAT, canvas } = {}) {
    this.format = format;
    this.tokens = TOKENS;
    this.hooks = hooks;
    const { W, H, RW, RH } = format;
    this.canvas = canvas || document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(1); r.setSize(W, H, false);
    r.outputColorSpace = THREE.LinearSRGBColorSpace;   // vào RT là tuyến tính; post tự mã hóa sRGB
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = r;
    const max = r.capabilities.maxTextureSize;
    if (RW > max || RH > max) throw new Error(`Target ${RW}×${RH} vượt giới hạn GPU ${max}. Giảm ?ss= (ví dụ ss=1 khi scale=2).`);
    // Không MSAA trên target half-float (lệch ±1 LSB giữa hai lần vẽ): supersampling SS× rồi lọc hộp ở post.
    this.sceneRT = new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(RW, RH, THREE.FloatType) });
    const lo = { type: THREE.HalfFloatType, depthBuffer: false, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
    this.layerRT = [new THREE.WebGLRenderTarget(W, H, lo), new THREE.WebGLRenderTarget(W, H, lo)];
    // lớp 2D (chữ M4, overlay cảnh, guides) — canvas phần mềm để tất định
    const { canvas: oc, g } = util.makeCanvas(W, H);
    this.overlayCanvas = oc; this.g2d = g;
    this.overlayTex = new THREE.CanvasTexture(oc);
    Object.assign(this.overlayTex, { colorSpace: THREE.NoColorSpace, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, premultiplyAlpha: true });
    this.compositor = makePass(/* glsl */`
      uniform sampler2D tA, tB, tText; uniform float uMix, uDip; uniform vec3 uDipColor;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec3 c = mix(texelFetch(tA, p, 0).rgb, texelFetch(tB, p, 0).rgb, uMix);
        c = mix(c, uDipColor, uDip);
        vec4 h = texelFetch(tText, p, 0);           // chữ: premultiplied, đã mã hóa sRGB
        gl_FragColor = vec4(c * (1. - h.a) + h.rgb, 1.);
      }`, { tA: { value: this.layerRT[0].texture }, tB: { value: this.layerRT[1].texture }, tText: { value: this.overlayTex }, uMix: { value: 0 }, uDip: { value: 0 }, uDipColor: { value: new THREE.Vector3() } });
    this.assets = createAssets(r);
    this.instances = [];
    this.timeline = null;
    this.post = null;
    this.guides = format.guides;
    this.hud = true;                   // false = không vẽ lớp chữ / overlay (QA đo riêng cảnh 3D); guides vẫn theo cờ riêng
    this.isReady = false;
  }

  // API đưa cho plugin (install(kit)).
  pluginAPI() {
    return { THREE, hooks, format: this.format, tokens: TOKENS, util, makePass, GLSL_COMMON, assets: this.assets, renderer: this.renderer, createTimeline, version: VERSION, engine: this };
  }

  async installPlugins(list, base = KIT_ROOT) {
    const seen = new Set();
    for (const p of list) {
      if (!p) continue;
      const href = new URL(String(p).replace(/^kit:/, ''), base).href;
      if (seen.has(href)) continue; seen.add(href);
      const m = await import(href).catch((e) => { throw new Error(`Không nạp được plugin ${p}: ${e.message}`); });
      const install = m.install || (typeof m.default === 'function' ? m.default : m.default?.install);
      if (typeof install !== 'function') throw new Error(`Plugin ${p} không export install(kit)`);
      await install(this.pluginAPI());
    }
  }

  // items: [{ id, scene (id hoặc đường dẫn .js), start?, dur?, transition?, offset?, params? }]
  async load(items, base = KIT_ROOT) {
    const mods = [];
    for (const it of items) {
      const href = sceneModuleURL(it.scene, base);
      const m = await import(href).catch((e) => { throw new Error(`Không nạp được cảnh "${it.scene}" (${href}): ${e.message}`); });
      const mod = pickModule(m); checkScene(mod, `"${it.scene}"`);
      mods.push({ mod, href });
    }
    const used = new Set();
    const uniq = (s) => { let k = s, n = 2; while (used.has(k)) k = `${s}#${n++}`; used.add(k); return k; };   // id trùng → thêm #2, #3…
    this.timeline = createTimeline(items.map((it, i) => ({ ...it, id: uniq(String(it.id ?? mods[i].mod.id)), dur: it.dur ?? mods[i].mod.duration })), { fps: this.format.FPS });
    for (const w of this.timeline.warnings) console.warn('[timeline]', w);
    this.post = (hooks.post || defaultPost)({ renderer: this.renderer, THREE, format: this.format, tokens: TOKENS, makePass, GLSL_COMMON });
    // dựng TUẦN TỰ theo thứ tự timeline để thứ tự đối tượng trong cảnh luôn như nhau giữa các lần nạp
    for (let i = 0; i < mods.length; i++) this.instances.push(await this.createInstance(mods[i].mod, this.timeline.entries[i], mods[i].href));
  }

  async createInstance(mod, entry, href) {
    const { W, H } = this.format;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(TOKENS.CAMERA.fovY, W / H, TOKENS.CAMERA.near, TOKENS.CAMERA.far);
    camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0);
    const engine = this;
    const ctx = {
      THREE, renderer: this.renderer, scene, camera, format: this.format, tokens: TOKENS, util, assets: this.assets, hooks,
      rng: (seed) => util.rng(seed),
      id: entry.id, sceneId: mod.id, entry, params: entry.params || {}, config: mod.config || {},
      moduleURL: href,
      state: {},                       // tham chiếu đối tượng dựng ở setup; KHÔNG dùng để cộng dồn qua các khung
      lightRig: null,
      // CanvasTexture từ canvas 2D (tạo bằng util.makeCanvas để tất định)
      canvasTexture(canvas, { srgb = true, repeat = false, nearest = false } = {}) {
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        if (nearest) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; }
        t.anisotropy = Math.min(8, engine.renderer.capabilities.getMaxAnisotropy());
        return t;
      },
      // điểm 3D (thế giới) → px trên ảnh đầu ra { x, y, z (NDC), inFront }
      project(v) {
        const p = (v.isVector3 ? v.clone() : new THREE.Vector3(...v)).project(camera);
        return { x: (p.x * 0.5 + 0.5) * W, y: (0.5 - p.y * 0.5) * H, z: p.z, inFront: p.z > -1 && p.z < 1 };
      },
      // tư thế cảnh tại tLocal KHÔNG vẽ: { camera, anchors, subject } (xem Engine.evalPose). Gọi được trong setup/update của hook.
      evalPose(tLocal) { return engine.evalPose(inst, tLocal); },
    };
    const inst = { mod, ctx, entry, curT: undefined };
    const env = hooks.environment || defaultEnvironment;
    await env.setup?.(ctx);
    await mod.setup(ctx);
    await env.afterSetup?.(ctx);                                   // tùy chọn: chạy sau scene.setup
    const lights = mod.config?.lights === false ? null : (hooks.lights || defaultLights);
    if (lights) {
      ctx.lightRig = { provider: lights, state: await lights.setup(ctx) };
      await lights.afterSetup?.(ctx, ctx.lightRig.state);          // tùy chọn: sau scene.setup và lights.setup
    }
    return inst;
  }

  // Chỉ phần "tư thế": camera M5 + scene.update + ma trận thế giới. Không đèn, không hooks before/after, không vẽ.
  poseUpdate(inst, tLocal) {
    const { ctx, mod } = inst;
    if (hooks.camera && ctx.config.camera != null) hooks.camera.update(ctx, tLocal);
    mod.update(tLocal, ctx);
    ctx.camera.updateMatrixWorld(); ctx.camera.updateProjectionMatrix();
    ctx.scene.updateMatrixWorld(true);
  }

  // Tìm vật theo tên / tham chiếu: Object3D, Box3, chuỗi (scene.getObjectByName hoặc ctx.state[tên]), mảng, {min,max}, hàm(tLocal, ctx).
  resolveTargets(inst, spec, tLocal) {
    const { ctx } = inst, out = { objects: [], boxes: [] };
    const walk = (s) => {
      if (s == null || s === false) return;
      if (typeof s === 'function') return walk(s(tLocal, ctx));
      if (Array.isArray(s) && s.length === 2 && Array.isArray(s[0]) && typeof s[0][0] === 'number') return out.boxes.push(new THREE.Box3(new THREE.Vector3(...s[0]), new THREE.Vector3(...s[1])));
      if (Array.isArray(s)) return s.forEach(walk);
      if (s.isBox3) return out.boxes.push(s.clone());
      if (s.isObject3D) return out.objects.push(s);
      if (typeof s === 'string') { const o = ctx.scene.getObjectByName(s) || (ctx.state[s]?.isObject3D ? ctx.state[s] : null); if (o) out.objects.push(o); return; }
      if (s.min && s.max) return out.boxes.push(new THREE.Box3(new THREE.Vector3().fromArray(s.min.toArray ? s.min.toArray() : s.min), new THREE.Vector3().fromArray(s.max.toArray ? s.max.toArray() : s.max)));
    };
    walk(spec);
    return out;
  }

  boxInfo(inst, box) {
    if (!box || box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (let i = 0; i < 8; i++) {
      const p = inst.ctx.project([i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z]);
      if (!p.inFront) behind = true;
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    return { min: box.min.toArray(), max: box.max.toArray(), center: c.toArray(), size: s.toArray(), screen: { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, clipped: behind } };
  }

  // Tư thế cảnh tại tLocal (thuần, không vẽ). Nếu đang giữa một khung (gọi từ hook trong updateInstance) thì đưa cảnh về lại tLocal của khung đó.
  evalPose(inst, tLocal) {
    const { ctx, mod } = inst, prev = inst.curT;
    if (inst.posing) throw new Error('evalPose gọi lồng nhau (từ camera hook hoặc update của cảnh) — chỉ gọi từ setup/afterSetup/lights.update/post');
    inst.posing = true;
    try { this.poseUpdate(inst, tLocal); } finally { inst.posing = false; }
    const cam = ctx.camera;
    const camera = { position: cam.position.toArray(), quaternion: cam.quaternion.toArray(), fov: cam.fov, aspect: cam.aspect, near: cam.near, far: cam.far, matrixWorld: cam.matrixWorld.toArray() };
    const anchors = {};
    if (typeof mod.anchors === 'function') {
      for (const [name, v] of Object.entries(mod.anchors(tLocal, ctx) || {})) {
        const w = v.isVector3 ? v.toArray() : Array.from(v);
        anchors[name] = { world: w, ...ctx.project(w) };
      }
    }
    let subject = null;
    const spec = typeof mod.subject === 'function' ? mod.subject : ctx.config.subject;
    if (spec != null) {
      const r = this.resolveTargets(inst, spec, tLocal), box = new THREE.Box3();
      for (const o of r.objects) box.expandByObject(o);
      for (const b of r.boxes) box.union(b);
      subject = this.boxInfo(inst, box);
    }
    if (prev !== undefined && prev !== tLocal) { inst.posing = true; try { this.poseUpdate(inst, prev); } finally { inst.posing = false; } }
    return { id: inst.entry.id, tLocal, camera, anchors, subject };
  }

  // Danh sách vật cảnh khai báo cho kiểm vật lý (config.physics) tại tLocal: ma trận + hộp bao thế giới.
  // config.physics: mảng (dạng 0.1.1) | hàm (ctx, tLocal) → mảng | (0.1.2) đối tượng
  //   { metersPerUnit, gravity, objects: [...] | hàm, relations: [...], cuts, thresholds } (hoặc hàm trả đối tượng đó).
  // opts.refs = true: thêm object3d (tham chiếu Object3D, chỉ dùng trong trang — công cụ QA M14). Mặc định như cũ.
  physicsOf(inst, tLocal, opts = {}) {
    const { ctx } = inst;
    let decl = ctx.config.physics, list = decl, meta = { metersPerUnit: null, gravity: null }, relations = [];
    if (typeof decl === 'function') decl = list = decl(ctx, tLocal);
    if (decl && typeof decl === 'object' && !Array.isArray(decl)) {
      list = typeof decl.objects === 'function' ? decl.objects(ctx, tLocal) : decl.objects;
      meta = { metersPerUnit: decl.metersPerUnit ?? null, gravity: decl.gravity ?? null };
      relations = Array.isArray(decl.relations) ? decl.relations : [];
    }
    if (!Array.isArray(list) || !list.length) return [];
    this.poseUpdate(inst, tLocal);
    const inv = new THREE.Matrix4(), m = new THREE.Matrix4(), lb = new THREE.Box3(), gb = new THREE.Box3();
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    return list.map((it) => {
      const { object, objectName, ...rest } = it;
      const spec = object !== undefined ? object : (objectName ?? it.name);
      const r = this.resolveTargets(inst, spec, tLocal), o = r.objects[0] || null;
      const box = new THREE.Box3();
      if (o) box.expandByObject(o); else r.boxes.forEach((b) => box.union(b));
      const name = it.name ?? objectName ?? o?.name ?? '';
      const out = {
        ...rest, scene: inst.entry.id, tLocal, name,
        role: it.role || 'solid', allowOverlapWith: it.allowOverlapWith || [], support: it.support ?? null,
        found: !!o || r.boxes.length > 0, matrixWorld: o ? o.matrixWorld.toArray() : null,
        box: box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() },
        // ---- cộng thêm 0.1.2 ----
        metersPerUnit: meta.metersPerUnit, gravity: meta.gravity,
        relations: relations.filter((rl) => rl && (rl.a === name || rl.b === name)),
        position: null, quaternion: null, scale: null, obb: null,
      };
      if (o) {
        o.matrixWorld.decompose(pos, quat, scl);
        out.position = pos.toArray(); out.quaternion = quat.toArray(); out.scale = scl.toArray();
        // OBB: hộp bao các lưới con trong hệ trục của vật, đưa ra thế giới (tâm, nửa cạnh đã nhân scale, ma trận quay 3×3 cột trước)
        inv.copy(o.matrixWorld).invert(); lb.makeEmpty();
        o.traverse((c) => {
          if (!c.geometry || !c.geometry.attributes?.position) return;
          if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
          gb.copy(c.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, c.matrixWorld)); lb.union(gb);
        });
        if (!lb.isEmpty()) {
          const c = lb.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld), h = lb.getSize(new THREE.Vector3()).multiplyScalar(0.5).multiply(scl).toArray().map(Math.abs);
          out.obb = { center: c.toArray(), halfSize: h, rotation: new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(quat)).toArray() };
        }
      }
      if (opts.refs) out.object3d = o;
      return out;
    });
  }

  overlayInfo(state) {
    const layers = state.layers.map((L) => ({ id: L.entry.id, sceneId: this.instances[L.index].mod.id, tLocal: L.tLocal, weight: L.weight, ctx: this.instances[L.index].ctx }));
    return { t: state.t, frame: Math.round(state.t * this.format.FPS), format: this.format, tokens: TOKENS, layers, transition: state.transition, progress: state.progress, dip: state.dip, timeline: this.timeline };
  }

  // Hộp chữ tại t, gom từ overlay đăng ký kèm { boxes(info) } và từ cảnh export textBoxes(tLocal, ctx). Không vẽ.
  textBoxesAt(t) {
    const st = this.timeline.at(t);
    for (const L of st.layers) this.poseUpdate(this.instances[L.index], L.tLocal);
    const info = this.overlayInfo(st), out = [];
    for (const L of st.layers) {
      const inst = this.instances[L.index];
      if (typeof inst.mod.textBoxes === 'function') for (const b of inst.mod.textBoxes(L.tLocal, inst.ctx) || []) out.push({ ...b, source: `scene:${L.entry.id}` });
    }
    for (const o of hooks.overlays) if (typeof o.boxes === 'function') for (const b of o.boxes(info) || []) out.push({ ...b });
    return out.map((b) => ({ ...b, id: b.id ?? b.text ?? 'chu', text: b.text ?? '' }));
  }

  // Đưa một cảnh về đúng trạng thái tại tLocal (thuần): camera (M5) → cảnh → đèn.
  updateInstance(inst, tLocal) {
    const { ctx, mod } = inst;
    inst.curT = tLocal;
    for (const fn of hooks.before) fn(ctx, tLocal);
    if (hooks.camera && ctx.config.camera != null) hooks.camera.update(ctx, tLocal);
    mod.update(tLocal, ctx);
    ctx.camera.updateMatrixWorld(); ctx.camera.updateProjectionMatrix();
    if (ctx.lightRig?.provider.update) ctx.lightRig.provider.update(ctx, tLocal, ctx.lightRig.state);
    for (const fn of hooks.after) fn(ctx, tLocal);
  }

  renderLayer(inst, tLocal, t, output) {
    const r = this.renderer, { ctx } = inst, sceneRT = this.sceneRT;
    r.setRenderTarget(sceneRT); r.setClearColor(0x000000, 0); r.clear(); r.render(ctx.scene, ctx.camera);
    const renderScene = (rt = sceneRT, { clearAlpha = 0, layers } = {}) => {
      const keep = ctx.camera.layers.mask;
      if (layers !== undefined) ctx.camera.layers.mask = layers;
      r.setRenderTarget(rt); r.setClearColor(0x000000, clearAlpha); r.clear(); r.render(ctx.scene, ctx.camera);
      ctx.camera.layers.mask = keep;
    };
    this.post.render({ renderer: r, THREE, ctx, scene: ctx.scene, camera: ctx.camera, t, tLocal, format: this.format, sceneRT, output, renderScene });
  }

  drawOverlay(state) {
    const g = this.g2d, { W, H } = this.format;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.clearRect(0, 0, W, H);
    if (this.hud) {                                   // ?nohud=1 / KIT.setHud(false): bỏ overlay của cảnh và của hooks
      for (const L of state.layers) {
        const inst = this.instances[L.index];
        if (typeof inst.mod.overlay === 'function') { g.save(); g.globalAlpha = L.weight; inst.mod.overlay(g, L.tLocal, inst.ctx); g.restore(); }
      }
      const info = this.overlayInfo(state);
      for (const o of hooks.overlays) { g.save(); o.fn(g, info); g.restore(); }
    }
    if (this.guides) drawGuides(g, this.format);
    this.overlayTex.needsUpdate = true;
  }

  // Vẽ đúng MỘT khung cho t giây (đồng bộ). Kết quả nằm trên this.canvas (W×H).
  renderFrame(t) {
    const st = this.timeline.at(t);
    st.layers.forEach((L, li) => {
      const inst = this.instances[L.index];
      this.updateInstance(inst, L.tLocal);
      this.renderLayer(inst, L.tLocal, st.t, this.layerRT[li]);
    });
    this.drawOverlay(st);
    const cu = this.compositor.uniforms;
    cu.tA.value = this.layerRT[0].texture;
    cu.tB.value = this.layerRT[st.layers.length > 1 ? 1 : 0].texture;
    cu.uMix.value = st.layers.length > 1 ? st.layers[1].weight : 0;
    cu.uDip.value = st.dip;
    const dc = util.hexToRgb(st.dipColor || TOKENS.TRANSITION.dipColor); cu.uDipColor.value.set(dc[0], dc[1], dc[2]);
    this.compositor.render(this.renderer, null);
    return { t: st.t, frame: Math.round(st.t * this.format.FPS), layers: st.layers.map((L) => ({ id: L.entry.id, tLocal: L.tLocal, weight: L.weight })), transition: st.transition, dip: st.dip };
  }

  // Biên dịch trước mọi shader và tải mọi texture lên GPU: vẽ thử từng cảnh + ghép, để khung đầu không khác khung sau.
  async warmUp(passes = 1) {
    for (const inst of this.instances) {
      this.updateInstance(inst, 0);
      if (this.renderer.compileAsync) await this.renderer.compileAsync(inst.ctx.scene, inst.ctx.camera);
    }
    for (let p = 0; p < passes; p++) {
      for (const inst of this.instances) {
        for (const k of [0, 0.5, 1]) {
          const tl = inst.entry.offset + k * inst.entry.dur;
          this.updateInstance(inst, tl);
          this.renderLayer(inst, tl, inst.entry.start + k * inst.entry.dur, this.layerRT[0]);
          this.renderLayer(inst, tl, inst.entry.start + k * inst.entry.dur, this.layerRT[1]);
        }
      }
      this.drawOverlay(this.timeline.at(0));
      this.compositor.render(this.renderer, null);
      this.renderer.getContext().finish();
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  // Đọc ảnh cuối: Uint8Array RGBA, hàng trên cùng trước (W×H×4).
  readPixels() {
    const { W, H } = this.format, gl = this.renderer.getContext();
    this.renderer.setRenderTarget(null);
    const buf = new Uint8Array(W * H * 4), out = new Uint8Array(W * H * 4), row = W * 4;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    for (let y = 0; y < H; y++) out.set(buf.subarray((H - 1 - y) * row, (H - y) * row), y * row);
    return out;
  }

  // Điểm neo của chủ thể (cảnh export anchors(tLocal, ctx) → { tên: [x,y,z] }) chiếu ra px tại t — cho QA vùng an toàn.
  anchorsAt(t) {
    const st = this.timeline.at(t), out = [];
    for (const L of st.layers) {
      const inst = this.instances[L.index];
      this.updateInstance(inst, L.tLocal);
      if (typeof inst.mod.anchors !== 'function') continue;
      const a = inst.mod.anchors(L.tLocal, inst.ctx) || {};
      for (const [name, v] of Object.entries(a)) out.push({ scene: L.entry.id, name, weight: L.weight, ...inst.ctx.project(v) });
    }
    return out;
  }

  dispose() {
    for (const inst of this.instances) { try { inst.mod.dispose?.(inst.ctx); } catch (e) { console.warn(e); } }
    this.post?.dispose?.();
    this.instances = [];
    this.renderer.dispose();
  }
}

// ======================================================================
// boot(): dựng engine theo tham số trang và gắn window.KIT cho công cụ xuất.
//   ?project=<đường dẫn project.json> | ?scene=<id hoặc đường dẫn .js>   (&plugins=a.js,b.js)
// ======================================================================
export function boot({ search = typeof location !== 'undefined' ? location.search : '', container = null, plugins = [], format = FORMAT } = {}) {
  const Q = new URLSearchParams(search);
  const engine = new Engine({ format });
  if (Q.get('nohud') === '1' || Q.get('nohud') === 'true') engine.hud = false;
  if (container) container.appendChild(engine.canvas);
  let readyFlag = false;
  const ready = (async () => {
    const pageBase = new URL('.', typeof location !== 'undefined' ? location.href : KIT_ROOT.href);
    let items, base = KIT_ROOT, project = null;
    if (Q.get('project')) {
      const pu = new URL(Q.get('project'), pageBase);
      project = await fetch(pu).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).catch((e) => { throw new Error(`Không đọc được project ${pu.href}: ${e.message}`); });
      items = project.timeline || project.scenes;
      if (!Array.isArray(items) || !items.length) throw new Error('project.json cần mảng "timeline"');
      base = pu;
    } else {
      items = [{ scene: Q.get('scene') || '_selftest', start: 0 }];
      base = pageBase;
    }
    const list = [...plugins, ...(project?.plugins || []), ...(Q.get('plugins') ? Q.get('plugins').split(',') : [])];
    await engine.installPlugins(list);
    await engine.load(items, base);
    await engine.assets.idle();
    await Promise.all(hooks.readyTasks);
    if (typeof document !== 'undefined' && document.fonts) await document.fonts.ready;
    await engine.assets.idle();
    await engine.warmUp(Math.max(1, Number(Q.get('warm')) || 1));
    engine.isReady = true; readyFlag = true;
    engine.renderFrame(Q.has('t') ? Number(Q.get('t')) : 0);
    return KIT.info();
  })();
  ready.catch((e) => { KIT.error = String(e?.message || e); console.error('[KIT]', e); });

  const KIT = {
    version: VERSION,
    ready,
    engine, hooks, format, tokens: TOKENS, util,
    error: null,
    get captureCanvas() { return engine.canvas; },     // canvas cuối W×H, đã ghép lớp chữ
    get timeline() { return engine.timeline; },
    get guides() { return engine.guides; },
    set guides(v) { engine.guides = !!v; },
    // Vẽ đúng một khung cho t giây; thuần theo t (gọi theo thứ tự bất kỳ cho cùng kết quả).
    async renderAt(t) { await ready; return engine.renderFrame(Number(t) || 0); },
    info() {
      const tl = engine.timeline, f = engine.format;
      return { W: f.W, H: f.H, FPS: f.FPS, scale: f.SCALE, ss: f.SS, duration: tl ? tl.duration : 0, frames: tl ? tl.frames : 0, scenes: tl ? tl.describe() : [], ready: readyFlag, version: VERSION };
    },
    at(t) { const s = engine.timeline.at(t); return { t: s.t, transition: s.transition, progress: s.progress, dip: s.dip, layers: s.layers.map((L) => ({ id: L.entry.id, tLocal: L.tLocal, weight: L.weight })) }; },
    readPixels() { return engine.readPixels(); },
    async anchorsAt(t) { await ready; return engine.anchorsAt(Number(t) || 0); },
    // ---- bổ sung 0.1.1 (cộng thêm, API cũ giữ nguyên) ----
    get hud() { return engine.hud; },                  // lớp chữ / overlay bật (true) hay tắt (false); ?nohud=1
    set hud(v) { engine.hud = !!v; },
    setHud(on) { engine.hud = !!on; return engine.hud; },
    // hộp chữ tại t từ overlay có boxes(info) và cảnh có textBoxes(); chưa module nào báo → []
    async textBoxesAt(t) { await ready; return engine.textBoxesAt(Number(t) || 0); },
    textBoxProviders() { return hooks.overlays.filter((o) => typeof o.boxes === 'function').length + engine.instances.filter((i) => typeof i.mod.textBoxes === 'function').length; },
    // tư thế các cảnh đang hiện tại t (không vẽ): [{ id, tLocal, weight, camera, anchors, subject }]
    async poseAt(t) { await ready; const st = engine.timeline.at(Number(t) || 0); return st.layers.map((L) => ({ ...engine.evalPose(engine.instances[L.index], L.tLocal), weight: L.weight })); },
    // vật khai báo ở config.physics của các cảnh đang hiện tại t (không vẽ); cảnh không khai → []
    async sceneGraphAt(t) { await ready; const st = engine.timeline.at(Number(t) || 0); return st.layers.flatMap((L) => engine.physicsOf(engine.instances[L.index], L.tLocal).map((o) => ({ ...o, weight: L.weight }))); },
    dispose() { engine.dispose(); },
  };
  if (typeof window !== 'undefined') window.KIT = KIT;
  return KIT;
}
