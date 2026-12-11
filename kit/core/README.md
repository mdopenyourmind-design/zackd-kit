# Lõi kit (M1) — API cho các module khác

Phiên bản lõi `0.1.1` (0.1.1 chỉ CỘNG THÊM, API 0.1.0 giữ nguyên — xem mục 9) · three r186 (`kit/vendor/three/`) · ES module thuần, không phụ thuộc gì ngoài `kit/vendor`.

## 1. File

| File | Nội dung |
|---|---|
| `format.js` | NƠI DUY NHẤT khai khổ: `BASE_W 1080`, `BASE_H 1920`, `FPS 60`, `ASPECT 9/16`; `FORMAT` của trang đọc `?scale=` (1–4, 2 = master 2160×3840) và `?ss=` (supersampling 1–4, mặc định 2), `?guides=1`. `makeFormat({scale, ss})` cho công cụ node. Trường: `W H u SS RW RH SCALE FPS px(v) frames(dur) timeOf(f) frameOf(t) guides`. `u = W/1080`. |
| `tokens.js` | `SAFE` (px khung chuẩn), `COLOR`, `LIGHT`, `POST`, `TYPE`, `TRANSITION` (dip 0,27 s màu `#0A2C52`, dissolve 0,5 s), `CAMERA` (fovY 30), `safeRect(format)` → vùng an toàn theo px đầu ra. |
| `util.js` | `clamp lerp invLerp remap smoothstep smootherstep fract mod deg window01`, `ease.*` + `getEase(name)` + `tween(t,t0,t1,a,b,ease)`, `monotone(xs, ys)` (Fritsch–Carlson, không vọt lố), `monotoneVec([[t,[x,y,z]],…])`, `hashString`, `mulberry32(seed)`, `rng(seed)` (`next float range int sign chance pick gauss shuffle onSphere`), `hash01(seed,i,j)` (không trạng thái), `createNoise(seed)` (`noise1/2/3`, `fbm1/2/3`), `makeCanvas(w,h)` → `{canvas, g}` với `willReadFrequently` (tất định), `hexToRgb`. |
| `timeline.js` | `createTimeline(items)` → `{ entries, duration, frames, at(t), toLocal(t, id), toGlobal(tLocal, id), describe(), warnings }`; `normalizeTransition`. |
| `engine.js` | `boot()`, lớp `Engine`, `hooks`, `defaultLights`, `defaultEnvironment`, `defaultPost`, `makePass`, `GLSL_COMMON`, `createAssets`, `drawGuides`, `KIT_ROOT`, `ASSETS_ROOT`. |

Không viết số 1080/1920 ở module khác: đọc `format` (hoặc `ctx.format`). Mọi cỡ chữ / nét nhân `format.u`.

## 2. Hợp đồng cảnh

Mỗi cảnh là một ES module (`scenes/<id>/scene.js`, dữ liệu ở `scene.data.js`), export tên hoặc `export default {…}`:

```js
export const id = 'ten_canh';
export const duration = 4;                    // giây (timeline có thể ghi đè bằng dur)
export async function setup(ctx) {}           // dựng MỘT lần; await asset ở đây; thêm vật theo thứ tự cố định
export function update(tLocal, ctx) {}        // đặt MỌI thứ chuyển động theo tLocal ∈ [0, dur]
export function dispose(ctx) {}               // tùy chọn
export const config = { lights, camera, post, exposure };   // tùy chọn, module cắm đọc qua ctx.config
export function overlay(g, tLocal, ctx) {}    // tùy chọn: vẽ 2D riêng của cảnh (W×H, đã nhân trọng số chuyển cảnh)
export function anchors(tLocal, ctx) { return { chu_the: vec3 }; }   // tùy chọn: điểm neo chủ thể cho QA
```

Luật: `update` là hàm thuần của `tLocal` — không cộng dồn, không nguồn ngẫu nhiên hay đồng hồ của trình duyệt (random của Math, now của Date / performance). Ngẫu nhiên dùng `ctx.rng(seed)` / `util.createNoise(seed)` / `util.hash01`. Texture canvas dùng `util.makeCanvas` + `ctx.canvasTexture`. Một module có thể xuất hiện nhiều lần trên timeline (mỗi lần một bản dựng riêng) → giữ tham chiếu vật trong `ctx.state`, không ở biến cấp module.

`ctx` (mỗi bản dựng một ctx):
`THREE, renderer, scene, camera (Perspective, fov tokens.CAMERA), format, tokens, util, assets, hooks, rng(seed), id (id trên timeline), sceneId, entry {start, dur, offset…}, params (từ timeline), config, moduleURL, state {}, lightRig {provider, state}, canvasTexture(canvas, {srgb, repeat, nearest}), project(vec3|[x,y,z]) → {x, y, z, inFront} px đầu ra`.

Thứ tự mỗi khung cho một cảnh: `hooks.before` → camera M5 (nếu cảnh có `config.camera`) → `update(tLocal)` → `camera.updateMatrixWorld/ProjectionMatrix` → `lights.update` → `hooks.after` → vẽ cảnh vào `sceneRT` → `post.render` → lớp chữ → ghép.

## 3. Asset (`ctx.assets`, cache theo URL + tùy chọn)

Đường dẫn: `'tex/a.jpg'` → `kit/assets/tex/a.jpg`; `'kit:scenes/x/a.png'` → `kit/scenes/x/a.png`; `new URL('./a.hdr', import.meta.url)` hoặc URL đầy đủ → giữ nguyên.
`texture(p, {srgb=true, repeat, flipY, anisotropy})`, `hdri(p, {gain, max})` (RGBELoader r178, đã chạy với r186), `envMap(p, opts)` (PMREM, gán `scene.environment`), `gltf(p)` (**cần chép `GLTFLoader.js` r186 vào `vendor/three/addons/loaders/`**, M1 chưa có nguồn hợp lệ), `json(p)`, `text(p)`, `url(p)`, `idle()`. `KIT.ready` chờ mọi asset đã yêu cầu.

## 4. Điểm cắm (hooks) cho M2 / M4 / M5

Plugin là ES module `export function install(kit)`; `kit = { THREE, hooks, format, tokens, util, makePass, GLSL_COMMON, assets, renderer, createTimeline, version, engine }`. Nạp theo thứ tự: khối `<script id="kit-plugins">` trong `index.html` (leader thêm khi module có thật) → `project.json "plugins"` → `?plugins=a.js,b.js`. Đường dẫn tính từ `kit/`. Đăng ký trong `install` (trước `KIT.ready`). Ví dụ chạy được: `scenes/_selftest/plugin_example.js`.

| Hook | Chữ ký | Mặc định của lõi |
|---|---|---|
| `hooks.setLights(p)` (M2) | `p.setup(ctx) → state`, `p.update(ctx, tLocal, state)` | `defaultLights`: hemi + key directional theo `LIGHT`, hướng key trong hệ camera mỗi khung, bóng 4096 vừa `config.lights {target, radius}` hoặc khối bao vật đổ bóng. Cảnh tắt bằng `config.lights = false`. Có thể gọi lại `defaultLights.setup/update` rồi thêm đèn. |
| `hooks.setEnvironment(p)` (M2) | `async p.setup(ctx)` (trước `scene.setup`) | nền phẳng `COLOR.bgMid` nếu cảnh chưa đặt |
| `hooks.setPost(factory)` (M2) | `factory({renderer, THREE, format, tokens, makePass, GLSL_COMMON}) → { render(f), dispose? }`; `f = { renderer, ctx, scene, camera, t, tLocal, format, sceneRT, output, renderScene(rt, {clearAlpha, layers}) }`. `sceneRT`: HalfFloat RW×RH, HDR tuyến tính, có `depthTexture` (Float), alpha 0 ở chỗ trống. Phải ghi vào `output` (W×H) ảnh ĐÃ mã hóa sRGB 0..1. | `defaultPost`: lọc hộp SS×SS (`texelFetch`) + tone map Khronos Neutral + OETF sRGB; không AO/DOF/bloom/grade |
| `hooks.setCamera(p)` (M5) | `p.update(ctx, tLocal)`; chỉ gọi khi cảnh có `config.camera` (dữ liệu shot), gọi TRƯỚC `scene.update` | không có (cảnh tự đặt camera trong `update`) |
| `hooks.addOverlay(fn, {order})` (M4) | `fn(g, info)`; `g` = CanvasRenderingContext2D W×H phần mềm, đã xóa mỗi khung; `info = { t, frame, format, tokens, layers:[{id, sceneId, tLocal, weight, ctx}], transition, progress, dip, timeline }`. Chiếu điểm 3D: `layer.ctx.project(v)`. Lớp này ghép trên cùng, không chịu post/chuyển cảnh. | — |
| `hooks.addReadyTask(promise)` | `KIT.ready` chờ thêm (vd. `document.fonts.load('900 40px Montserrat')`) | lõi luôn chờ `document.fonts.ready` |
| `hooks.onBeforeUpdate(fn)` / `onAfterUpdate(fn)` | `fn(ctx, tLocal)` | — |

Pass toàn màn hình: `makePass(frag, uniforms, {defines})` → `{ material, uniforms, render(renderer, target) }`; shader là GLSL ES 3.0 (dùng được `texelFetch`). `GLSL_COMMON` có `kitNeutral(vec3)` và `kitOETF(vec3)`.

## 5. Timeline và project

`project.json`: `{ "plugins": [...], "timeline": [ { "id", "scene", "start"?, "dur"?, "transition"?, "offset"?, "params"? } ] }`. `scene` = id thư mục trong `kit/scenes/` hoặc đường dẫn `.js` tính từ project.json. `transition` mô tả cách cảnh VÀO: `"cut"` | `"dissolve"` (gối hình `dur` giây, mặc định tự lùi start) | `"dip"` (nháy màu quanh điểm nối, `[start − dur/2, start + dur/2]`) hoặc `{ type, dur, color, ease }`. Hòa hình làm trong không gian sRGB sau post của từng cảnh. Ví dụ: `scenes/_selftest/project.json`.

## 6. Hàm toàn cục cho công cụ xuất (`window.KIT`)

- `KIT.ready` — Promise → `info()`; xong khi plugin, cảnh, asset, font đã nạp và shader đã biên dịch + vẽ thử (`?warm=N` số lượt vẽ thử, mặc định 1). Lỗi → reject và `KIT.error`.
- `await KIT.renderAt(t)` — vẽ đúng một khung cho t giây (kẹp vào [0, duration]); trả `{ t, frame, layers, transition, dip }`.
- `KIT.info()` → `{ W, H, FPS, duration, frames, scenes, scale, ss, ready, version }`; `frames = round(duration × FPS)`, khung n ở t = n / FPS.
- `KIT.captureCanvas` — canvas WebGL W×H (`preserveDrawingBuffer`), đã ghép lớp chữ. `KIT.readPixels()` → Uint8Array RGBA, hàng trên trước.
- `KIT.at(t)`, `await KIT.anchorsAt(t)` (điểm neo chiếu ra px), `KIT.guides = true/false`, `KIT.timeline`, `KIT.engine`, `KIT.hooks`.

## 7. Xem trước (`index.html`)

`?scene=<id>` hoặc `?project=<đường dẫn project.json tính từ index.html>`; `&t=<giây>` đứng hình; không có `t` thì phát vòng lặp (chỉ khi xem trước); `&guides=1` vẽ vùng an toàn vào ảnh (15 % trên, 25 % dưới, cột x > 918 ở nửa dưới, dải nhãn / chủ thể / phụ đề); `&render=1` ẩn giao diện (công cụ xuất); `&scale=2`, `&ss=1..4`. Phím: cách = phát/dừng, G = vùng an toàn, ←/→ = từng khung. Project ngoài `kit/` (vd. `ROOT/projects`) cần server phục vụ thư mục ROOT.

## 8. Tất định — đã biết

- Không MSAA; supersampling SS× lọc hộp. Canvas 2D luôn `willReadFrequently`. Cảnh dựng tuần tự theo thứ tự timeline.
- Hai lần nạp trang (Chrome headless, ANGLE D3D11, RTX 2060 SUPER) cho SHA-256 trùng ở các mốc thử. Đã thấy hiếm khi lệch ±1 ở 1 kênh của 1 điểm ảnh (mép cầu MeshPhysical) khi trang THỨ HAI trong cùng một tiến trình Chrome vẽ lại nhiều lần; trang đầu của một Chrome mới chưa lần nào lệch. Nghi do driver/ANGLE biên dịch lại shader nền. Khuyến nghị cho M3: mỗi lần nạp dùng một tiến trình Chrome mới; báo kèm số kênh lệch và độ lệch tối đa.

## 9. Bổ sung 0.1.1 (cộng thêm)

- **Tắt lớp chữ:** `?nohud=1`, `KIT.hud` (get/set), `KIT.setHud(on)`. Khi tắt: bỏ `overlay` của cảnh và mọi `hooks.addOverlay`; guides vẫn theo cờ riêng. Phím H / nút "Chữ bật/tắt" ở trang xem trước.
- **Hộp chữ:** `hooks.addOverlay(fn, { order, boxes: (info) => [{ id, text, x, y, w, h }] })` (px đầu ra, góc trên trái); cảnh cũng có thể export `textBoxes(tLocal, ctx)`. `await KIT.textBoxesAt(t)` gom tất cả (không vẽ); chưa ai báo → `[]`. `KIT.textBoxProviders()` = số nguồn đang báo (0 → công cụ nên tự đo từ điểm ảnh).
- **Tư thế không vẽ:** `ctx.evalPose(tLocal)` / `await KIT.poseAt(t)` (mảng theo lớp đang hiện, kèm `weight`) → `{ id, tLocal, camera: { position, quaternion, fov, aspect, near, far, matrixWorld }, anchors: { tên: { world, x, y, z, inFront } }, subject: { min, max, center, size, screen: { x0, y0, x1, y1, w, h, clipped } } | null }`. Chủ thể: cảnh export `subject(tLocal, ctx)` hoặc khai `config.subject` = tên vật (`scene.getObjectByName` hoặc `ctx.state[tên]`), Object3D, Box3, `[[min],[max]]`, mảng các thứ đó, hoặc hàm `(tLocal, ctx)`. evalPose chỉ chạy camera M5 + `scene.update` (không đèn, không hooks before/after). Gọi từ `lights.update`/post giữa khung thì lõi tự đưa cảnh về đúng tLocal của khung (đã kiểm: ảnh trùng SHA-256 với khi không gọi). Gọi lồng từ camera hook hay `update` của cảnh → báo lỗi.
- **afterSetup:** `hooks.setEnvironment({ setup, afterSetup(ctx) })` chạy ngay sau `scene.setup`; `hooks.setLights({ setup, update, afterSetup(ctx, state) })` chạy sau `lights.setup`. Không bắt buộc.
- **Đồ thị vật lý:** cảnh khai `config.physics = [{ name, object | objectName, role: 'solid'|'soft'|'liquid'|'ghost', allowOverlapWith: [...], support: 'ground'|tên vật|null }]` (hoặc hàm `(ctx, tLocal) → mảng`; `object` có thể là Object3D hoặc hàm `(tLocal, ctx)`; thiếu cả hai thì tìm theo `name`). `await KIT.sceneGraphAt(t)` cập nhật cảnh tới t KHÔNG vẽ, trả `[{ ...mục khai, scene, tLocal, weight, name, role, allowOverlapWith, support, found, matrixWorld (16 số, cột trước), box: { min, max } | null }]`; cảnh không khai → `[]`.

## 10. Bổ sung 0.1.2 — đồ thị vật lý mở rộng cho M14 (cộng thêm, dạng 0.1.1 giữ nguyên)

- `config.physics` nhận thêm **dạng đối tượng** (hoặc hàm `(ctx, tLocal)` trả đối tượng đó): `{ metersPerUnit, gravity, objects: [...] | hàm (ctx, tLocal) → mảng, relations: [{ a, b, type: 'contained_within'|'intentional_embed'|'allow_overlap'|'resting_on', timeWindow, minDepth, maxDepth, maxProtrusion }], cuts, thresholds }`. Mục vật có thêm `mustStayInFrame: true|'safe'`, `freeFall: [[t0, t1], …]`, `support: 'fixed'|'none'|'ground'|tên vật`, `realSize: [min, max]` (mét). Mảng / hàm trả mảng như 0.1.1 vẫn chạy y như cũ.
- Chỉ đổi `engine.physicsOf(inst, tLocal, opts = {})` (và qua nó `KIT.sceneGraphAt(t)`, không sửa hàm này): mỗi mục trả thêm `metersPerUnit`, `gravity`, `relations` (các quan hệ có vật này là a hoặc b), `position`, `quaternion`, `scale` (tách từ matrixWorld), `obb: { center, halfSize, rotation (3×3, cột trước) }` (hộp bao lưới con trong hệ trục của vật). Các trường 0.1.1 không đổi.
- `opts.refs = true` thêm `object3d` (tham chiếu Object3D; chỉ dùng trong trang, công cụ `kit/tools/qa_physics.mjs`). Mặc định không có, nên `sceneGraphAt` vẫn tuần tự hóa được qua CDP.
- Giới hạn: mỗi mục lấy Object3D đầu tiên tìm được (`object` là mảng thì chỉ phần tử đầu) — muốn kiểm nhiều lưới như một vật thì gom chúng vào một Group.
