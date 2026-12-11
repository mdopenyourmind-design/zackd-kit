# M8 — Chất lỏng (`materials/liquid.js`, `fx/splash.js`, `fx/drops.js`)

Mặt nước, tóe nước, giọt bám bề mặt, dòng rót và khối nước trong cốc cho kit video dọc 1080×1920. Mọi thứ là **hàm thuần của t**
(không mô phỏng bước thời gian; lịch hợp giọt dò một lần ở setup thành bảng tra). Đơn vị theo cảnh; hằng `G = 9,80665` tính bằng
m/s² — cảnh khác mét thì truyền `gravity` / `metersPerUnit` cho dòng rót, và khai `config.physics.metersPerUnit` cho QA.

Cảnh mẫu: `projects/_liquidtest` (3 cảnh × 4 s): `kit/scenes/_liquidtest/sea.js` (biển nông + vương miện + cột nước),
`glass.js` (cốc, bi, mức nước dâng, dòng rót), `skin.js` (giọt máu / mủ trên da). Dựng: `node kit/tools/build.mjs _liquidtest --port 8890`.

## 1. Mặt nước — `water(ctx, opts)`

```js
import { water } from '../../materials/liquid.js';
const W = water(ctx, { preset: 'sea_shallow', size: [160, 120], center: [0, -50], focus: [0, 0], level: 0,
                       bottomSize: [90, 60], bottomCenter: [0, -20], depth: (x, z) => 1.9 - 0.3 * z, seed: 3, name: 'bien' });
ctx.scene.add(W.group);            // update(t): W.update(t)
```

| Preset | Dùng cho | Ghi chú |
|---|---|---|
| `pool` | bể bơi | đáy gạch có ron, hấp thụ nhẹ, caustics rõ |
| `sea_shallow` | biển nông nhiệt đới | 8 sóng Gerstner + 16 gợn, bọt đỉnh sóng + mép bờ, đáy cát có gợn song song bờ, sỏi |
| `glass` | nước trong cốc (`shape: 'disc'`) | không sóng, **mặt khum** ở thành, sánh giải tích |
| `murky` | nước đục / bùn | hấp thụ + tán xạ mạnh, cát sẫm |

Khóa của preset ghi đè được qua `opts` (`absorb`, `scatter`, `waves`, `ripples`, `foam`, `caustics`, `causticA`, `causticDepth`,
`haze`, `maxLen`, `deep`, `glitter` (0..1 dải lấp lánh nắng), `mist` (0..1 sương sát chân trời), `refractMax` (độ lệch khúc xạ tối đa
so với mặt phẳng, mặc định 0,25), `sky` (tham số `skyEnvironment`; cốc dùng trời không mây), `sunColor` / `sunGain`…).
`bottomSize` / `bottomCenter`: đáy nhỏ hơn mặt nước (mặt nước rộng tới chân trời, đáy chỉ cần phủ vùng nhìn thấy).
API trả về: `group, mesh, bottom, update(t), heightAt(x, z, t)` (bản CPU khớp shader), `setLevel(y)`, `setSlosh(tx, tz, axi)`,
`addSplash(splash)`, `addDrop(x, z, t0, r)` (vòng sóng), `caustics(material)` (vá caustics cho vật dưới nước), `physics()`.

Kỹ thuật:
- **Sóng**: Gerstner có seed (`waveSet`) + gợn bằng pháp tuyến thủ tục; lưới dày dần về `focus` (lũy thừa 2,4).
- **Fresnel + phản chiếu**: MeshPhysicalMaterial với bầu trời PMREM dựng trên CPU từ token màu phông (`skyEnvironment`, tất định).
- **Khúc xạ thấy vật dưới nước**: pre-pass A (cảnh không có mặt nước) vẽ lồng trong `onBeforeRender`, FOV có **dải bảo vệ**
  (ngang ×1,3, dọc ×1,9; độ phân giải ×0,8) để tia khúc xạ tiền cảnh đi xuống dưới khung vẫn có ảnh. Tia đi trong depth của A:
  16 bước bậc hai + 6 bước chia đôi + nội suy cát tuyến (không bậc thang), chỉ `textureLod` (không đạo hàm màn hình trong vòng lặp).
  Pháp tuyến khúc xạ dịu hơn pháp tuyến phản xạ; **độ lệch khúc xạ bị giới hạn** (`refractMax`) để vật chìm không méo thành vằn;
  phép thử độ dày sau chia đôi (db < 5 % maxLen): tia chỉ lướt sau viền một vật (bi, sỏi) không bị tính là trúng → hết sọc.
  Vật chìm **mờ dần theo quãng đường** (5 mẫu, bán kính ∝ quãng đường); thành hố lõm tô xanh tối theo độ sâu của trường splash.
- **Màu theo độ sâu**: `exp(−σ·quãng đường)` theo kênh + tán xạ trong nước; xa dần hòa vào phông (`haze`) qua một dải sương nhẹ
  (`mist`) → chân trời mềm, không đường kẻ.
- **Caustics giả trên đáy**: `1/|det(I + a·Hess h)|²` của trường gợn, **3 lớp** khác tỉ lệ (×1, ×1,63, ×0,57) trôi khác hướng, tán
  sắc nhẹ ở lớp chính; tương phản thấp (0,84 + 0,16·c), tắt dần theo độ sâu (`causticDepth`) và theo khoảng cách tới máy (4–16 đv).
  Hướng nắng đọc mỗi khung từ `ctx.look.lightState.keyDir`.
- **Đáy cát**: gợn cát nhỏ (bước 10 cm, đỉnh bất đối xứng, vặn theo nhiễu) bằng pháp tuyến trong shader, tắt dần theo khoảng cách;
  hạt sẫm + mảnh vỏ thưa; ~90 sỏi instanced ở trung cảnh (chừa vòng 0,9 đv quanh điểm chạm).
- **Dải lấp lánh nắng**: specular rất hẹp (mũ 1100–2600) trên pháp tuyến vi mô từ nhiễu tất định trôi theo t; đặt hướng key
  của look thấp và gần giữa khung (vd. `key.dirCam: [-0.1, 0.33, -0.94]`) để vệt nắng nằm trong khung.
- **Bọt có cấu trúc** (`lqFoamNet`): mạng thành bọt = cạnh ô Voronoi 2 cỡ, thành dày dần theo mật độ, đứt quãng theo nhiễu, xa máy
  thay bằng trung bình; nguồn: đỉnh sóng (Jacobian Gerstner < ngưỡng), mép tiếp xúc / bờ, vành bọt quanh chân vương miện, vòng sóng
  lan và giọt rơi lại — tan dần theo t. Bọt cộng thêm tán xạ ánh trời (không xám khi nắng ngược).

## 2. Tóe nước — `splash(ctx, opts)` (`fx/splash.js`)

```js
const S = splash(ctx, { at: [0, 0, 0], t0: 0.85, radius: 0.12, speed: 8.3, seed: 5, water: W, name: 'splash' });
ctx.scene.add(S.group);           // update(t): S.update(t)
```
Tham số: `radius`, `speed` (hoặc `energy`), `t0`, `seed`, `crownScale`, `jetScale`, `fingers`, `spray`, `bound` (bán kính lòng cốc).
Tỉ lệ theo số Froude e = U/√(gR): hố lõm sâu `Dm`, vương miện **màng có độ dày** (2 mặt, `aLqR` = độ dày, mép cuộn thành ống dày
lên, tách thành ngón có bầu đầu rồi thành giọt), cột Worthington (lathe, giọt đỉnh tách), vòng sóng lan (gói sóng tán sắc, vận tốc
nhóm c/2), giọt bay **parabol đúng g** rồi rơi lại tạo vòng nhỏ, bụi nước instanced. Vật liệu: `liquidMaterial` 'sheet' (màng: alpha =
1 − (1−F)·T(độ dày)) và 'thick' (khúc xạ thấu kính cầu theo bán kính cục bộ, ảnh ngược phóng to). `physics()` khai mỗi giọt rời là
`role: 'liquid'`, `freeFall` theo cửa sổ bay. `water` không bắt buộc (trong cốc nên bỏ, chỉ thêm `addDrop` vòng sóng).
Biến thiên theo seed (±35 %): khoảng cách, tốc độ mọc, độ nghiêng ra ngoài + nghiêng ngang của từng ngón; mỗi ngón tách 0, 1 hoặc 2
giọt (ngón không tách co về màng); cỡ giọt × 0,6–1,45; bụi nước phân bố lũy thừa (đa số nhỏ, vài giọt lớn). Màng mỏng dần lên trên,
có **gợn dọc** (nếp từ chân lên mép, lệch nhịp theo góc); mép cuộn dày hơn. Cột Worthington: chân loe, thân thuôn **thắt cổ** ngay
dưới **bầu đầu hình cầu** (bằng giọt đỉnh sẽ tách), thân hơi cong.

## 3. Giọt bám bề mặt + dòng rót — `fx/drops.js`

```js
import { drops, stream, heightSurface } from '../../fx/drops.js';
const surf = heightSurface((x, z) => …);                      // mặt đỡ y = f(x, z), u = x, v = z
const D = drops(ctx, { surface: surf, soft, duration: 4, items: [
  { kind: 'blood', at: [0.6, -0.4], t0: 0.1, grow: [0.1, 1.9], volume: [0.002, 0.03] },
  { kind: 'blood', at: [-0.6, -0.2], t0: 0.4, grow: [0.4, 1.8], volume: [0.002, 0.034], slide: { t: 1.8, v: 0.8 } },
  { kind: 'pus', at: [-0.1, 0.8], … } ] });
```
- `kind`: `blood` | `pus` | `mucus` (dùng lại `soft.blood()` của M7, mủ dùng `pusCream(ctx)` của drops.js — cùng khung
  `softMaterial` của M7 nhưng lõi kem, tán xạ / thấu quang ngả vàng kem, bớt cam; truyền `soft = await createSoft(ctx)`) | `water`
  (`liquidMaterial` 'thick', khúc xạ). Mỗi loại một lưới UV chỉ phủ vùng giọt đi qua; `materials: { pus: … }` để ghi đè.
- Viền ướt quanh chân hẹp (1,08 a) và gần trong suốt (aSoft.x 0,97) — không thành vành màu đậm kiểu trứng ốp.
- Khối bao (sphere + box) tính lại mỗi khung (look đo vùng chủ thể từ vật đổ bóng); cảnh nên khai `look.subject` cho chắc.
- Chỏm cầu theo góc tiếp xúc (máu 72°, mủ 84°, nước 88°); thể tích → bán kính chân. Hợp nhau bằng **smooth-max đa thức** của trường
  độ cao kéo dài âm (metaball/SDF): cổ nối tự mọc. Mặt khum lõm ở chân (smax với mặt đỡ), viền ướt mỏng quanh chân.
- Trượt giải tích (khởi động mượt), chân kéo dài về phía sau, **vệt ướt** mỏng dần theo tuổi, còn lại sau khi giọt nhập vào giọt khác.
  Hợp giọt: dò ở setup (bảng `mergeOrder`), thể tích chuyển dần ~0,28 s, giọt gộp trượt tiếp theo động lượng.
- `aSoft.x` = độ mỏng (mép / vệt bán trong); đỉnh mỏng hơn ngưỡng bị loại trong shader → không z-fight với da.

`stream(ctx, { from, vel, radius, t0, t1, end, ripple, seed })`: ống theo parabol của các gói rơi tự do đúng g, bán kính theo
liên tục r = r0·√(v0/v), gợn varicose Rayleigh–Plateau (bước sóng ≈ 9 r0) gắn theo gói và lớn dần, đầu / đuôi bo cầu.
`volumeAt(t)` = thể tích đã chạm mặt hứng (cấp cho `inflow` của cốc), `impactAt(t)` = điểm chạm (đặt `addDrop`).

## 4. Khối nước trong cốc — `container(ctx, opts)`

```js
const cup = container(ctx, { at: [0, 0, 0], radius: 0.036, height: 0.12, level0: 0.052,
  bodies: [{ radius: 0.015, center: (t) => [x, y(t), z] }], inflow: (t) => pour.volumeAt(t),
  sloshes: [{ t0: 1.2, amp: 0.0009, dir: 0, axi: 0.0007 }] });
```
Mức nước giải lặp **bảo toàn thể tích**: π r² (h − h0) = V_rót(t) + Σ thể tích chỏm cầu chìm. Mặt sánh giải tích: mode nghiêng
sin(πr/2R) và mode đối xứng cos(πr/R), tần số từ quan hệ tán sắc với k = 1,8412/R và 3,8317/R, tắt dần. Thủy tinh hòa trộn
(Fresnel + tối mép), khối nước 'body' khúc xạ theo dây cung trụ, thấy bi qua depth A. `physics()` khai cốc (solid), mặt nước và
khối nước (liquid). Quan hệ chứa: dựng một vỏ kín vô hình (ghost) cho lòng cốc rồi khai `contained_within` (xem `glass.js`).

## 5. Khai báo vật lý

Mỗi hàm có `physics()` trả mảng `{ name, role, support, freeFall }`: mặt nước / giọt / dòng = `role: 'liquid'`, giọt tóe có
`freeFall` (QA kiểm gia tốc = g). Gộp vào `config.physics = (ctx) => ({ metersPerUnit, objects: [...], relations: [...] })`.

## 6. Hiệu năng / tất định / lưu ý

- Pre-pass A (và B khi có vật 'over') vẽ một lần mỗi khung, ẩn vật 'surface' / 'over'; đổi tạm `uBgRes` của phông, tắt cập nhật
  bóng trong pre-pass, khôi phục render target / clear color. Đo trên RTX 2060 ss 2×: 35–110 ms/khung (khung đầu có biên dịch shader).
- Không `Math.random` / `Date`, không trạng thái cộng dồn; mọi uniform (kể cả hướng nắng) đặt lại mỗi khung.
- Vật dưới nước ở tiền cảnh bị khúc xạ phóng to mạnh khi nhìn xiên — `refractMax` + làm mờ theo quãng đường giảm hẳn, sỏi vẫn
  rải từ sau điểm chạm trở ra.
- Độ sáng trung bình mục tiêu 0,48–0,56: cảnh mẫu dùng `look.exposure` (biển 0,74, da 0,6) và key biển 3,2.
- Sàn của look ở y = 0: cảnh tự có mặt đỡ thấp hơn 0 (da, đáy biển) phải đặt `look.backdrop.floor = false`.
- Chưa có: phản xạ màn hình (SSR) vật trên mặt nước (chỉ phản chiếu bầu trời), bọt khí dưới nước, giọt nước dạng 'water' trên da
  chưa thử trong cảnh mẫu, dòng rót chưa đổi tiết diện khi chạm mặt (chỉ thêm vòng sóng).
