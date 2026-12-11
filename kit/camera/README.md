# M5 — Camera (`camera/camera.js`)

Phiên bản `0.5.0` · three r186 · plugin cắm vào `hooks.setCamera` của lõi M1, không sửa lõi / M2 / M3.
Cú máy là **dữ liệu**; mỗi khung tính lại từ dữ liệu shot + trạng thái cảnh tại chính tLocal đó (thuần theo t, không cộng dồn).

## 1. File

| File | Nội dung |
|---|---|
| `presets.js` | 8 preset STYLE_BIBLE mục 7 (+ `custom`), `DEFAULTS`, `DEFAULT_LIMITS`, `FRAME` (dải dọc từ `tokens.SAFE`), `safeEaseName`, `describePresets()`. Thuần JS. |
| `rig.js` | Toán thuần JS (mảng, không THREE): `buildShots` (chuẩn hóa shot, kế thừa tư thế, unwrap góc, giới hạn tốc độ), `evalRig` (kênh tại t, hòa C¹ ở điểm nối, drift, whip), `frameDist`, `autoFrameY`, `basis`, `placeCamera` (offset khung + chống chui vào vật), `rayExit`, `softAbove`. |
| `camera.js` | Plugin `install(kit)`; `applyCamera(ctx, t)`, `frameSubject(box, fill, opts)`, `specOf(ctx)`; `window.KIT.camera` / `window.__camera`. |
| `../tools/qa_motion.mjs` | QA chuyển động (mục 8). |
| `../scenes/_camtest/`, `projects/_camtest/` | Cảnh + dự án tự kiểm (8 đoạn × 2 s, mỗi đoạn một preset). |

## 2. Bật

`project.json`: `"plugins": ["core/look.js", "camera/camera.js"]`. Lõi chỉ gọi camera khi cảnh có `config.camera` (khác `null`).
Cảnh có `config.camera` **không tự đặt camera** trong `update` (M5 đã đặt trước `update`; cảnh dời máy sau đó sẽ bị `qa_motion` bắt là nhảy).

Nguồn dữ liệu: `config.camera` (cấp cảnh) ← `params.camera` của mục timeline (ghi đè; để MỘT cảnh dùng nhiều lần với cú máy khác nhau).
Mỗi dạng đều nhận: chuỗi tên preset · object một shot · `{ shots: [...] }` · hàm `(ctx) => …`.

```js
export const config = { camera: {
  subject: 'hero', target: 'hero', analyticAnchors: true,          // cấp cảnh (mặc định cho mọi shot)
  shots: [
    { t0: 0, t1: 4, preset: 'hook_snap' },
    { t1: 7, preset: 'orbit_small', to: { azim: 80 }, fStop: 5.6 },   // t0 = t1 shot trước; tư thế đầu kế thừa → liên tục
    { t1: 7.8, preset: 'dive_through', subject: 'core', target: 'core', through: 'slab', cut: true },
  ] } };
// rút gọn: config.camera = 'drift'   hoặc   { preset: 'push_macro', target: 'subject', from: { fill: 0.3 }, to: { fill: 0.8 } }
```

## 3. Trường của shot

| Trường | Ý nghĩa |
|---|---|
| `t0, t1` / `dur` | tLocal (giây). Thiếu → nối tiếp; shot cuối tới hết cảnh. |
| `preset` | một trong 8 preset (mục 4) hoặc `custom`. |
| `target` | điểm nhìn: `[x,y,z]` · tên điểm neo (`anchors()` của cảnh) · tên vật (`scene.getObjectByName`, lấy tâm hộp) · `'subject'` (tâm hộp chủ thể) · `{ anchor\|object\|point, offset }`. `to.target` = đổi đích trong shot (nội suy theo ease). |
| `subject` | hộp đóng khung + hộp tránh: `'auto'` (mặc định: hợp các mesh `castShadow`, bỏ `lookIgnore`/`camIgnore`) · tên vật · mảng tên · `{min,max}` · `{center,size}` · `{center,radius}`. |
| `from`, `to` | `{ dist \| fill \| fillW, azim, elev, roll, fov, frameY, frameX, drift, fStop }`. `fill` = tỉ lệ chiều CAO khung hộp chủ thể chiếm; `fillW` = theo chiều rộng; `dist` = khoảng cách tuyệt đối tới đích. `frameY`: px khung chuẩn (1920) của đích hoặc `'auto'`. `to` giãn tỉ lệ các mốc giữa của preset (vẫn đơn điệu). |
| `keys` | thay mốc preset: `[{ at: 0..1 \| s: giây (âm = từ cuối), …giá trị tuyệt đối hoặc dAzim/dElev/dRoll/dFov/mFill }]`. |
| `ease` | uốn thời gian cả shot (`util.ease`); loại vọt lố (`*Back`, elastic, bounce) tự đổi sang cubic + cảnh báo. |
| `focus` | `'surface'` (mặc định: mặt chủ thể trên đường ngắm qua đích) · `'target'` · tên neo/vật · `[x,y,z]` · số (độ sâu) · `false`. |
| `fStop` | khẩu độ cho DOF của M2 (nội suy log nếu `from`/`to` khác nhau). |
| `drift` | biên độ rung tay (độ). Cấp cảnh: `seed`, `fade` (0,5 s: tắt dần hai đầu cảnh). |
| `cut: true` | cắt: không kế thừa, không hòa, `qa_motion` miễn kiểm nhảy ở t0. |
| `blend` | nửa bề rộng cửa sổ hòa ở điểm nối (mặc định 0,25 s, ≤ 30 % mỗi shot). |
| `through` | tên vật được phép xuyên qua (chỉ khai cho `dive_through`). `avoid`: thêm vật phải tránh. `minDist`: khoảng hở (mặc định 0,12 × bán kính hộp). `clearance: false` tắt chống chui. |
| `smooth` | giây (σ Gauss) làm mượt đích là điểm neo — chỉ khi cảnh khai `analyticAnchors: true` (anchors là hàm giải tích của t). |
| `limits` | `{ ang °/s, fov °/s, log 1/s }` hoặc `false`. |
| `whipIn`, `whipOut` | `{ dir: 'left'\|'right'\|'up'\|'down', dur: 0,1, deg: 8 }` lia máy ở mép shot (dùng với cut / ranh giới cảnh). 8° < nửa fov ngang 8,6° của khung dọc → điểm neo không rời khung (cổng vùng an toàn của M3 chưa miễn khung whip); lớn hơn thì cần M3 miễn. |
| `path: 'long'` | `to.azim` đi đường dài (mặc định đường ngắn nhất). |

Cấp cảnh thêm: `near`, `far`, `preUpdate: false` (không chạy `update` của cảnh trước khi đo chủ thể), `enabled: false`.

## 4. Preset (mặc định cho khung dọc; fov 30° dọc, cảm biến dọc 36 mm của M2)

| Preset | Mốc chính (so với tư thế đầu) | Ease | Giới hạn | Drift | STYLE_BIBLE |
|---|---|---|---|---|---|
| `hook_snap` | +13 % cỡ trong 0,4 s, tổng +18 %, azim +3°, elev −1° | linear (mốc) | 30°/s · ln 0,9/s | 0,2° | 0,4 s + 3–5 s |
| `push_macro` | cỡ ×2,4 (log), azim +5°, elev −4° | inOutSine | 20°/s · 0,5/s | 0,15° | 4–6 s |
| `dive_through` | đầu elev 40°, fill 0,14 (vật trong); 0,8 s cuối lặn: cỡ ×3, elev −28° qua mặt `through` | linear (mốc) | 90°/s · 2,5/s | 0,1° | 0,6–0,9 s |
| `orbit_small` | azim +70°, cỡ ×1,03, đích ở 45 %H (864) | inOutSine | 40°/s · 0,3/s | 0,15° | 3–4 s |
| `rise_topdown` | elev 14° → 86°, cỡ ×0,72, đích 55 %H (1056) → 860 | inOutSine | 60°/s · 0,5/s | 0,12° | 2–3 s |
| `follow_lead` | elev 18°, azim +8°, cỡ ×1,06; đích động làm mượt σ 0,12 s; nét = vật dẫn | inOutSine | 20°/s · 0,3/s | 0,2° | 3–6 s |
| `pull_scale` | fill 0,85 → `fillW` 0,58 (chủ thể cuối 58 % chiều rộng), elev +3° | inOutSine | 30°/s · 0,9/s | 0,2° | 2–3 s |
| `drift` | cỡ ×1,03; rung ±0,5° (noise có seed, 0,17–0,31 Hz) | inOutSine | — | 0,5° | suốt phim |

Mặc định chung: `fill 0,36` (hộp cao 36 % khung ≈ 691 px), `frameY 'auto'`, `azim 18°`, `elev 12°`.
Vượt giới hạn → tự co biên độ kênh đó + cảnh báo (`console.warn`, `qa_motion` in lại). Shot ngắn/dài hơn khung STYLE_BIBLE → chỉ cảnh báo.

## 5. Đóng khung dọc, chống chui vào vật

- `frameDist(box, fill)`: giải khoảng cách để HÌNH CHIẾU 8 góc hộp chiếm đúng `fill` chiều cao (hoặc rộng) ở góc máy của mốc — không phải bán kính cầu. Mỗi mốc được giải ở góc của chính mốc đó rồi nội suy ln(khoảng cách) → khoảng cách đơn điệu kể cả khi orbit quanh hộp dẹt.
- `frameY 'auto'`: chọn vị trí đích sao cho TÂM HÌNH CHIẾU hộp chủ thể ở y 830 (giữa dải nhìn 760–900), rồi kẹp đích vào 760–900. Máy dời song song theo trục lên/phải của nó (không xoay) để đích hiện đúng chỗ đó.
- Chống chui: khoảng cách cuối = max mềm (softplus) của khoảng cách muốn và điểm ra khỏi hộp (chủ thể + `avoid`, nở thêm `minDist`) dọc tia đích → máy: khả vi, không giật khi chạm giới hạn. Hộp khai `through` được bỏ qua. `near` tự nhỏ dần khi máy sát/trong vật (≥ 0,001), `far` ≥ 1000.
- API cho module khác: `frameSubject(box3, 0.36, { azim, elev, fov })` → `{ dist, target, frameY, radius }`.

## 6. Nối shot, drift, whip

- Shot nối tiếp (không `cut`) kế thừa tư thế cuối shot trước; mọi kênh (ln khoảng cách, azim đã unwrap, elev, roll, fov, frameY, frameX, đích, drift, ln fStop) được hòa bằng smootherstep giữa shot trước (kéo dài tuyến tính theo vận tốc cuối) và shot sau → liên tục vị trí **và** vận tốc. `from` khác tư thế cuối mà không `cut` → cảnh báo + hòa mượt (không nhảy).
- Trong một shot: mốc nội suy Fritsch–Carlson trên trục thời gian đã uốn bởi ease → đơn điệu, không vọt lố.
- Drift: `createNoise(seed)` (seed = `config.camera.seed` hoặc id mục timeline), xoay tại chỗ yaw/pitch/roll trong hệ máy, bao smootherstep 0,5 s hai đầu cảnh.
- Whip: lia tại chỗ ra (u⁴, tăng tốc tới mép) / vào ((1−u)⁴, từ phía đối diện, giảm tốc) → cùng hướng chuyển động qua điểm cắt. Camera cấp **tham số blur hướng giải tích** mỗi khung: `camera.userData.whip = { px, dir:[x,y], degPerSec, dirName }` (px@1080 mỗi khung, màn trập 180°; `dir` = hướng ảnh trôi, y xuống). Pass blur hướng của M2 (`config.post.motion`) đọc trường này → whip nhòe theo hướng lia; `null` / px < 0,5 thì pass tắt. dip/dissolve: dùng `transition` của timeline lõi.

## 7. DOF (M2)

- `camera.userData.focus` = độ sâu lấy nét theo trục nhìn (M2 ưu tiên hơn `config.post.dof.focus`); `userData.focusPoint` = điểm 3D.
- `camera.userData.fStop` khi shot/cảnh khai `fStop`; post của M2 đọc thẳng (ưu tiên: ghi đè QA `ctx.postOverride` › `camera.userData` › `config.post`); khai `fStop` nghĩa là bật DOF cho cảnh đó. Không khai thì M5 không đụng khẩu độ. (Kênh cũ `ctx.postOverride = { __m5: true, … }` đã bỏ.)
- Gợi ý: cổng "mờ tiền cảnh" của `qa_frame` (< 25 %) — macro nên `fStop ≥ 11` với cảnh cỡ ~1 đơn vị; `focus 'surface'` tránh nhòe mặt trước chủ thể.

## 8. `kit/tools/qa_motion.mjs`

```
node kit/tools/qa_motion.mjs <dự án> [--only id] [--port 8852] [--json] [--tj 400] [--aj 20000]
```
Lấy mẫu MỖI KHUNG của từng cảnh trên timeline (`engine.updateInstance`, không vẽ / chụp), đọc `camera` + `ctx.camRig` (bản ghi M5: shot, đích, hộp tránh, through, cut, whip). Sai phân lùi → vận tốc, gia tốc, jerk (tịnh tiến chia khoảng cách tới đích; góc từ vector quay giữa hai quaternion). Báo: giật (jerk > 400 ×d/s³ hoặc > 20 000 °/s³), nhảy (> 3 % khoảng cách hoặc > 2,5° trong 1 khung và gấp ≥ 5 lần khung kề, không khai cut), đứng chết > 0,8 s (máy và chủ thể trên màn hình đều gần như đứng), đích ra khỏi y 480–1180 / ra khỏi khung, khoảng hở < mức tối thiểu, máy trong hộp bao của vật không khai `through`. Miễn: 3 khung đầu cảnh, ±3 khung quanh cut khai báo và whip. Cảnh không dùng M5 → kiểm các điểm neo của cảnh. In bảng tiếng Việt + JSON; báo cáo `_work/reports/qa_motion.json`; lỗi → mã 8.

## 9. Đề xuất cho module khác (chưa làm vì không thuộc quyền ghi của M5)

1. ~~M2 — pass blur hướng (whip)~~ — đã có (`config.post.motion`, README_LOOK.md).
2. ~~M2 — đọc `camera.userData.fStop` / `aperture`~~ — đã có; M5 đã bỏ kênh `postOverride.__m5`.
3. **M1 — `transition: 'whip'`** trong `timeline.js` (cut + hai cảnh cùng cấp `whipOut`/`whipIn`), và `KIT.cameraAt(t)` trả `ctx.camRig` của lớp chính.
4. **M3 — thêm `qa_motion` vào `build.mjs`** sau cổng vùng an toàn (mã 8); `fingerprint` đã tính `kit/camera`.
5. **M4 (chữ)**: đọc `ctx.camRig.frameY` để đặt nhãn tránh đích; nhãn 3D dùng `userData.focusPoint`.

## 10. Đã biết / chưa làm

- Chống chui chỉ với hộp AABB của chủ thể + `avoid` (không với mọi mesh); máy trong hộp vật khác do `qa_motion` báo. Vật xoay → AABB đổi cỡ → khoảng cách theo `fill` "thở" nhẹ: khai `subject: { center, size }` cố định.
- Đích là vật đứng SAU một vật khác (tia đích→máy cắt qua hộp tránh từ ngoài vào) → đẩy máy ra sau vật đó là bước nhảy; nên đổi góc máy.
- Làm mượt đích động cần `anchors()` giải tích (`analyticAnchors: true`); nếu không, `follow_lead` bám đúng vật (vật va chạm → máy giật theo).
- Không có tránh sàn tự động (elev âm sâu có thể xuống dưới sàn của look).
