# M11 — Hiệu ứng (`kit/fx/`)

Phiên bản `0.1.0` · three r186 · ES module, không plugin, không sửa lõi. Mọi hiệu ứng là **hàm thuần của t** (vị trí / màu / cỡ tính đóng từ t và seed; không `Math.random`, không đồng hồ, không trạng thái giữa các khung — `renderAt(t)` theo thứ tự bất kỳ ra cùng ảnh). Không dùng `dFdx/dFdy/fwidth`.
`splash.js`, `drops.js` thuộc M8 (chất lỏng), không nằm trong chỉ mục này.

## 1. File

| File | Nội dung |
|---|---|
| `index.js` | Chỉ mục + `fxFromData(ctx, list, opts)` + `FX_TYPES` |
| `particles.js` | Bộ hạt dùng chung `createParticles` (InstancedMesh: burst / path / radial / bubbles) **và tiện ích chung**: `seedOf, H, colorOf, gravityOf, makePoint, tagFx, additive, premulOver, bloomTwin, valueOf, scalarOf, coneDir, basisOf` |
| `forcefield.js` | `createForceRing`, `createShockwave` — vòng sóng lực trên mặt phẳng / mặt cầu |
| `arrows.js` | `createForceArrow`, `createArrowPair`, `createTorqueArrow`, `inkMaterial`, `arrowMaterial` |
| `sparks.js` | `createSparks` — tia lửa kim loại |
| `xray.js` | `createXray` — quét nhìn xuyên |
| `trails.js` | `createTrail` — vệt chuyển động |
| `impact.js` | `createImpact` (gói va chạm), `shakeOffset`, `applyShake` |

Mỗi hàm `create*(ctx, opts)` trả `{ type, object3D, update(t), dispose() }` (một số có thêm: `params`, `radiusAt`, `shake`, `progressAt`). Vật hiệu ứng tự khai `userData.qaIgnore = camIgnore = lookIgnore = true`, không đổ bóng → cổng vật lý (M14), khung chủ thể của M5 và vùng chủ thể của M2 đều bỏ qua.

## 2. Dùng từ dữ liệu

```js
import { fxFromData } from '../../fx/index.js';
export async function setup(ctx) {
  /* dựng vật… */
  ctx.state.fx = fxFromData(ctx, ctx.params.fx || [], { anchors: fxPoints });   // fxPoints(t) → { ten: [x,y,z] | số }
}
export function update(t, ctx) { /* đặt vật theo t… */ ctx.state.fx.update(t); }   // GỌI SAU KHI ĐÃ ĐẶT VẬT
```

`project.json` (mục timeline):
```json
"params": { "fx": [
  { "type": "trail", "path": "ball", "length": 0.075, "width": 0.021 },
  { "type": "impact", "at": "impact", "normal": [0, 1, 0], "t0": 1.0, "scale": 0.09, "floorY": 0.03,
    "ring": { "rings": 3, "bounds": { "center": [0, 0.03, 0], "u": [1, 0, 0], "halfU": 0.6, "halfV": 0.4 } },
    "sparks": { "count": 120, "cone": 78, "flat": 0.45 }, "debris": { "count": 26 }, "shake": { "amp": 0.26, "apply": true } },
  { "type": "forceArrow", "at": "ball_top", "dir": [0, 1, 0], "mode": "pull", "mag": [[0.98, 0.3], [1.02, 1.25], [1.7, 0.35]], "t0": 0.98, "t1": 1.75 },
  { "type": "arrowPair", "kind": "compress", "at": "center", "axis": [1, 0, 0], "gap": "gap", "mag": "mag" },
  { "type": "xray", "shells": ["shell"], "cores": ["core"], "axis": [0, -1, 0], "t0": 0.5, "t1": 2.3 },
  { "type": "flow", "points": [[-0.18, 0.07, -0.09], [0, 0.1, 0.1], [0.18, 0.11, -0.1]], "radius": 0.0085, "count": 46 }
] }
```
`type`: `forceRing` `shockwave` `forceArrow` `arrowPair` `torqueArrow` `sparks` `particles` `dust` `debris` `flow` `radial` `bubbles` `xray` `trail` `impact`. `off: true` = bỏ qua mục. `id` → `fx.byId[id]`.

**Điểm (`at`, `path`)**: `[x,y,z]` · tên trong `opts.anchors(t)` · tên vật (`scene.getObjectByName`, tâm hộp bao) · `{ anchor, offset }` · hàm `(t, ctx)`. Hàm neo được gọi ở t **bất kỳ** (vệt lấy quá khứ, tia lửa lấy t0) → phải giải tích theo t. Nên dùng một hàm riêng (vd. `fxPoints`) rộng hơn `anchors()` của cảnh: `anchors()` bị cổng vùng an toàn kiểm (viên bi lúc còn ở trên khung sẽ làm trượt cổng), còn `fxPoints` thì không.
**Giá trị theo t** (`mag`, `gap`): số · `[[t, v], …]` (nội suy đơn điệu) · hàm · **chuỗi** = tên khóa số trong hàm neo (vd. `"mag"` khi `fxPoints(t)` trả `{ mag: 0.8 }`) — để JSON bám một đại lượng của cảnh.
**Màu**: hex · tên token (`'force'` #FF4D4D, `'key'` #FDE047, `'info'` #9FE6FF, hoặc khóa `tokens.COLOR`).
**Đơn vị / trọng lực**: theo đơn vị cảnh; g mặc định = 9,80665 / `config.physics.metersPerUnit` (ghi đè bằng `g`). Mặc định cỡ / tốc độ tính cho cảnh tính bằng mét, vật 0,05–0,5 m.

## 3. Từng hiệu ứng (tham số chính; mặc định trong ngoặc)

**`forceRing` / `shockwave`** — mỗi vòng = viền sáng mảnh (dải băng bám mặt, mặt cắt Gauss lõi mảnh + quầng, phát sáng HDR + bloom, pha **phủ** để giữ đúng đỏ trên phông xanh) + thấu kính khúc xạ (dải gồ dùng `MeshPhysicalMaterial.transmission`, bề dày về 0 ở hai mép → méo ảnh thật phía sau, không lộ đường nối). `r(u) = R·(1−(1−u)^2,2)`, `T = 2,2R/speed`, tắt dần `(1−u)^1,4`, vòng sau yếu hơn `decay`. `at, t0, radius (0,25), speed (3R), rings (3), gap (0,11 s), decay (0,5), width (0,035R), color ('force'), core, intensity (3,2), bloom (1,4), distort (0,8; 0 = không thấu kính), normal ([0,1,0])` · mặt cầu: `sphere: { center, radius }` (khoảng cách trắc địa; vòng đi qua cực đối diện thì khép lại) · `bounds: { center, u, halfU, halfV, edge }` (mờ ngoài hình chữ nhật, vd. mép tấm) · `follow: Object3D` (chép matrixWorld) · `blend: 'add'`. `shockwave` = 4 vòng, gap 0,07, distort 1.

**`forceArrow`** — thân tròn thuôn (đuôi bo), cổ vát, đầu nón vát mũi; MeshPhysical clearcoat nhận ánh sáng; **viền mực 2,6 px** cố định theo px đầu ra (vỏ mặt sau đẩy theo pháp tuyến trong clip space). `at, dir, mode 'push' (mũi chạm at) | 'pull' (đuôi ở at), mag (1), size (0,35 = dài ở mag 1), thickness (0,075·size), gap, t0, t1, grow (0,3 s), pulse (0,05), pulseHz (1,6), color, outline (px), shadow`. Dài = size·(0,3 + 0,7·mag). Bám điểm neo mỗi khung.
**`arrowPair`** — `kind: 'compress' | 'tension', at, axis, gap` (khoảng từ at tới mũi mỗi bên — vd. nửa bề rộng vật đang bị ép) + khóa của forceArrow.
**`torqueArrow`** — cung ống thuôn quanh trục (quy tắc tay phải) + đầu nón tiếp tuyến; cung mọc dần trong `grow`. `at, axis, radius (0,2), sweep (250°), start (°), thickness, mag, t0, t1, grow (0,5)`.

**`sparks`** — hạt bay parabol đúng g (CPU tính sẵn lúc chạm sàn, trạng thái sau chạm; vertex shader chỉ đánh giá hàm đóng), nảy một lần trên `floorY` (hồi `restitution 0,35`, ma sát ngang `friction 0,6`). Vệt = đoạn từ vị trí ở `τ − streak` tới `τ` (dài theo vận tốc, như màn trập 0,022 s), vẽ thành viên nang hướng máy, đầu tròn mềm. Nguội: trắng → vàng → cam → đỏ sẫm theo `heat × (1 − τ/life)`. `at, t0, count (90), seed, dir, cone (65°), flat (ép về mặt), speed [1,8; 5,5] m/s, life [0,25; 0,75], emit (0,07 s), width [2,5; 5] mm, intensity (5), bloom (1,6), heat [0,5; 1], colors`.

**`particles`** (preset `dust` `debris` `flow` `radial` `bubbles`, hoặc `mode` + `shape`) — InstancedMesh, cỡ / xoay / màu biến thiên theo seed. `burst`: đạn đạo + cản tuyến tính giải tích `p = p0 + v(1−e^{−kτ})/k + g(τ − (1−e^{−kτ})/k)/k`, `buoy` bù trọng lực (bụi), `grow`, `floorY`. `path`: hạt trôi theo đường tâm `points` (Catmull-Rom centripetal, khung Frenet tính sẵn), rải trong ống `radius`, `speed` đv/s, mờ ở hai đầu. `radial`: tỏa / hút (`attract`) về `at`. `bubbles`: nổi + lắc ngang, vỡ ở đỉnh. Hình: `rock` (đa diện méo, phẳng mặt), `dust` (cụm mềm, mép mờ theo fresnel), `rbc` (đĩa lõm hai mặt Evans–Fung), `bubble` (vỏ trong, viền sáng, iridescence), `sphere`.

**`xray`** — `shells, cores, mode 'plane' | 'sphere', axis ([0,-1,0]), from/to (tự theo hộp bao), center, t0, t1, ease, back {t0,t1}, color ('info'), lineColor, lineWidth, lineIntensity (2,2), base (0,08), rim (0,9), coreColor, coreGlow (1,1), coreBloom, sheet (true), cutShadow (false)`. Vỏ: **vá vật liệu** (onBeforeCompile nối tiếp bản vá sẵn có, ví dụ của M6) để discard phía đã quét; bản sao "kính X-quang" fresnel cộng sáng thay vào; dải sáng ở giao tuyến + tấm sáng mỏng của mặt quét; lõi tăng emissive. Mặc định vỏ **vẫn đổ bóng** khi đã quét (vật vẫn ở đó; cổng `SHADOW_MISSING` của M14 cũng đòi vậy). Vỏ dùng chung vật liệu với vật khác → clone vật liệu trước.

**`trail`** — dải băng hướng máy dọc `path` (hàm / tên neo), lấy mẫu `[t − length, t]`, thuôn về đuôi, mờ theo tuổi + mặt cắt Gauss, tự tắt khi vật chậm. `path, length (0,14 s), samples (48), width (nửa bề rộng ở đầu), taper, color, head, alpha (0,6), blend 'over' | 'add', minSpeed, fullSpeed, t0, t1, bloom (0)`.

**`impact`** — `at, normal, t0, seed, scale (0,1 → vòng R = 0,25), floorY` + phần con: `ring`, `sparks`, `dust` (mặc định bật), `debris` (mặc định tắt), `flash { intensity (độ rọi ≈ ở khoảng reach), reach (3·scale), color, frames (2), tail (0,06 s), glow, glowIntensity, size }`, `shake { amp (°), pos (đv), decay, freq, attack (0,05 s), apply }` — mỗi khóa `false` = bỏ. Chớp: `PointLight` luôn có trong cảnh (số đèn không đổi → không biên dịch lại shader), cường độ theo t: đủ 2 khung rồi tắt mũ; quầng tròn Gauss 1–2 khung + bloom.

## 4. Rung camera và M5

M5 (`camera/README.md`) **không có kênh cộng offset** từ module khác: camera đặt trước `update` của cảnh, cảnh dời máy sau đó bị `qa_motion` đo như mọi chuyển động. Vì vậy:
- `shakeOffset(t, { t0, amp, pos, decay, freq, attack, seed })` → `{ yaw, pitch, roll (°), x, y, z (đv, hệ camera), k }` — hàm thuần, xuất cho module khác.
- `impact.shake.apply: true` → `applyShake(ctx.camera, …)` trong `update` (sau M5). Phải giữ trong giới hạn jerk của `qa_motion` (20 000 °/s³): `amp ≤ 0,3°`, `freq ≈ 13 Hz`, `attack ≥ 0,05 s` qua được (cảnh `aufprall`: jerk 16 600 °/s³). Biên độ lớn hơn → trượt cổng 1a.
- **Đề xuất cho M5**: thêm kênh `config.camera.shake = [{ t0, amp, decay, freq, seed }]` (hoặc `camera.userData.shakeFn`) cộng SAU khi đặt máy, kèm khai báo cửa sổ miễn kiểm jerk cho `qa_motion` (như `cut`).

## 5. Ghi chú kỹ thuật

- **Bloom** (M2 chỉ nhận vật ở layer 10 và kiểm che khuất bằng depth của bloomRT): vật phát sáng của M11 không ghi depth ở lớp chính (không làm bẩn AO / DOF), nên `bloomTwin(ctx, mesh, gain)` thêm một bản sao CHỈ ở layer 10 (gọi `ctx.look.markBloom` rồi bỏ layer 0), ghi depth, dùng chung uniform, riêng `uGain`. Phải tạo trong `setup` (M2 lập danh sách vật bloom ở khung đầu).
- **Alpha**: post của M2 coi alpha 0 là phông (không tone map). Hiệu ứng phát sáng dùng pha `additive()` / `premulOver()` có **ghi alpha** → điểm ảnh hiệu ứng trên phông vẫn được tone map, không cháy trắng.
- Thấu kính vòng sóng dùng `transmission` của three: thêm một lượt vẽ cảnh đục khi có vòng đang hiện (chỉ khi `distort > 0`).
- Hình học CPU (dải vòng, cung mô-men, vệt, tiện mũi tên) tính lại mỗi khung từ t — vài nghìn đỉnh, < 1 ms.
- Thời gian khung (RTX 2060 SUPER, 1080×1920, ss 2, Vulkan, máy đang chạy song song agent WebGL khác): 26–64 ms ở các mốc chụp fx_sheet; khung va chạm nặng nhất (tia lửa + bụi + thấu kính + chớp) 48–64 ms; lần vẽ đầu sau khi biên dịch shader có lúc tới ~120 ms. Bản dựng đầy đủ `_fxtest`: 720 khung chụp với tốc độ 9,75 khung/giây.

## 6. Tự kiểm

`projects/_fxtest/project.json` (3 cảnh × 4 s, cảnh ở `kit/scenes/_fxtest/`): (a) `aufprall` bi thép R 3 cm rơi 4,9 m vào tấm thép (rơi / nảy giải tích đúng g, khai `config.physics`), impact đầy đủ + mũi tên lực + vệt; (b) `druck` khối nhựa ép hai phía (cặp mũi tên bám nửa bề rộng đang co), vòng sóng trên mặt + sàn, bụi; (c) `roentgen` quét X-quang khối có lõi + hồng cầu theo mạch + vòng sóng trên mặt cầu của lõi. Nhãn tiếng Đức: Stoßkraft, Stahlkugel, Druckkraft, Kern, Blutzellen. `projects/_fxtest/demo.json` + `scenes/_fxtest/demo.js`: cảnh trưng bày phụ (mô-men, bong bóng, hạt hút) chỉ để chụp `scenes/_fxtest/fx_sheet.png`.

```
node kit/tools/build.mjs _fxtest --port 8910
```

## 7. Giới hạn đã biết

- Thấu kính khúc xạ khá kín đáo (thấy rõ trên tấm kim loại có vân, gần như không thấy trên phông trơn); trên mặt gần song song tia nhìn nó gây bóng ma ở mép → tắt `distort` cho vòng trên mặt bên.
- Tia lửa chỉ nảy trên một mặt phẳng ngang (`floorY`); không va vào vật khác.
- Hạt `burst` chạm sàn thì kẹp lên mặt sàn (không lăn).
- `xray` mode `sphere` chưa có tấm sáng mặt quét; vá vật liệu cần shader có `#include <project_vertex>` (mọi vật liệu chuẩn của three, kể cả M6).
- Rung camera: xem mục 4.
