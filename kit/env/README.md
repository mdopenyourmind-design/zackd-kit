# M17 — Nền dùng chung (`kit/env/env.js`)

Phiên bản `0.2.0` (thêm bầu trời HDRI thật, preset `sea_midday` / `sea_clear` / `sea_sunset`, vật chạm mặt nước) · móc vào vòng vẽ qua plugin M2 `core/look.js` (dự án nào có `"plugins": ["core/look.js", …]` là dùng được) ·
cảnh thử `kit/scenes/_envtest` + dự án `projects/_envtest`.

Mọi cảnh của kit có nền studio xanh (`studio_blue`). Module này thêm nền ngoài trời **mà không sửa mã cảnh**: chỉ khai khóa `env`
ở mục timeline (shot) trong `project.json`.

## 1. Cách dùng

```json
"timeline": [
  { "id": "a", "scene": "_modeltest", "dur": 4,
    "env": { "preset": "sea_day", "time": 16.9, "waves": 0.45, "clouds": 0.45, "sunAz": -5, "blur": 0.3 },
    "params": { … } },
  { "id": "b", "scene": "_envtest", "dur": 3, "env": "underwater" },
  { "id": "c", "scene": "_liquidtest", "dur": 3 }
]
```

- Không khai `env` (hoặc `"studio_blue"`) → **y như cũ**, không đổi một điểm ảnh (đã kiểm: `_modeltest` dựng lại tất định, xem mục 6).
- Cũng nhận `"params": { "env": … }` hoặc `config.env` của cảnh. Thứ tự ưu tiên: `env` của shot > `params.env` > `config.env`.
- Chuỗi = tên preset với tham số mặc định; đối tượng = preset + ghi đè.

## 2. Preset

| Preset | Nội dung |
|---|---|
| `studio_blue` | phông gradient + sàn bóng mềm + HDRI studio của M2 (mặc định) |
| `sea_day` | biển ban ngày: mặt biển có sóng (8 sóng + 3 lớp gợn), chân trời theo độ cong Trái Đất, trời gradient + dải sương chân trời, mây khối mềm trôi theo t, đĩa nắng + quầng, lấp lánh nắng (Beckmann, gần = hạt lấp lánh, xa = vệt nắng loe), màu ngọc ở sườn sóng ngược nắng, bọt đầu sóng khi sóng lớn, sương khí quyển theo quãng đường |
| `sea_midday` | = `sea_day` + HDRI `kloofendal_48d_partly_cloudy_puresky` (trưa, mây rải, nắng cao 47,9°) |
| `sea_clear` | = `sea_day` + HDRI `qwantani_puresky` (trời trong, nắng 28,1°) |
| `sea_sunset` | = `sea_day` + HDRI `belfast_sunset_puresky` (hoàng hôn, nắng 3,8° sau mây), fill 0,7 |
| `underwater` | xanh sâu dần theo hướng nhìn, hấp thụ theo kênh (đỏ mất trước), cửa sổ Snell nhìn lên mặt nước gợn, đáy cát + caustics giả, tia nắng xuyên (vệt hội tụ về phía nắng + tích phân 12 mẫu), hạt lơ lửng (THREE.Points, vị trí băm theo chỉ số + trôi theo t) |

## 3. Tham số (đều tùy chọn)

| Khóa | Mặc định sea_day / underwater | Ý nghĩa |
|---|---|---|
| `time` | 11 / 12 | giờ trong ngày 5–19,5 → độ cao mặt trời (`64·sin(π(time−6)/12)`, kẹp 2–75°) và màu nắng / trời (trưa trắng, chiều vàng, hoàng hôn cam) |
| `sunEl` | null | độ cao mặt trời (độ), ghi đè `time` cho hướng (màu vẫn theo độ cao) |
| `sunAz` | −6 / −10 | phương vị nắng (độ) so với hướng nhìn ngang của máy **giữa shot**: 0 = nắng phía trước máy (ngược sáng, vệt lấp lánh nằm trong khung), + = lệch phải, ±180 = sau lưng máy. Khung dọc chỉ rộng ≈ ±8° (fov 30): muốn thấy vệt nắng thì để \|sunAz\| ≤ 8 |
| `waves` | 0,45 / 0,5 | độ sóng 0–1 (bước sóng + độ dốc; > 0,45 bắt đầu có bọt đầu sóng) |
| `clouds` | 0,4 / 0 | mật độ mây 0–1 |
| `blur` | 0,25 / 0,2 | độ mềm hậu cảnh 0–1 (lọc dải tần thủ tục: tắt sóng ngắn, nới độ nhám, mềm mép chân trời / mây). Độc lập với DOF |
| `haze` | 0,45 / 0,5 | sương khí quyển 0–1 (tầm nhìn 16 → 3,5 km) |
| `height` | 1,6 | (sea_day) mắt = camera giữa shot cao bao nhiêu mét trên mặt biển |
| `seaY` | null | mực nước theo đơn vị cảnh (ghi đè `height` / `depth`) |
| `depth`, `floor` | 4,5 / 11 | (underwater) camera sâu bao nhiêu mét; đáy cát ở độ sâu (m), 0 = không đáy |
| `rays`, `particles` | 0,85 / 0,7 | (underwater) cường độ tia nắng xuyên; mật độ hạt (120 + 520·particles hạt) |
| `metersPerUnit` | null | null = `config.look.unitScale` của cảnh (vd. 0,01 khi cảnh dùng cm), không có thì 1 |
| `wind` | 35 | hướng gió / sóng chính (độ, quanh trục y, tính từ trục x thế giới) |
| `fill` | 0,55 / 0,6 | đèn fill phía camera (mặt chủ thể không đen khi ngược nắng) |
| `sun`, `exposure` | 1, 1 / 1, 1,22 | hệ số nắng (đèn + trời); phơi sáng riêng của nền |
| `seed` | 7 / 11 | hạt giống mây / hạt lơ lửng |
| `hdri` | — (sea_* có sẵn) | ảnh bầu trời HDR equirect: **tên thư mục** trong `kit/assets/env/` (vd. `"qwantani_puresky"` → `env/qwantani_puresky/qwantani_puresky_2k.hdr`, tự lấy `_4k` khi `--scale ≥ 2`, thiếu bản nào thì thử bản kia) hoặc đường dẫn `.hdr`. Thay trời thủ tục (tắt mây thủ tục), làm IBL cho chủ thể, nước phản chiếu trời của ảnh. **Thiếu file / lỗi nạp → cảnh báo `[env]` và tự dùng trời thủ tục** (build không dừng) |
| `sunAz` (khi có `hdri`) | | ảnh được XOAY để mặt trời trong ảnh nằm đúng `sunAz` → vệt lấp lánh, đèn key, bóng và mặt trời trong ảnh cùng một hướng. Độ cao nắng lấy từ ảnh (`time`, `sunEl` không dùng cho hướng) |
| `hdriRot` | null | khai số độ → xoay ảnh cố định, nắng suy ngược từ ảnh (bỏ qua `sunAz`) |
| `hdriGain`, `hdriMax` | 1, 40 | nhân thêm độ sáng ảnh (sau chuẩn hoá tự động, mục 4); kẹp điểm ảnh trước khi dùng (đĩa nắng) |
| `contact` | true | (sea_*) vật chạm mặt nước — mục 4b. `false` = như bản 0.1 (phần dưới mặt nước bị biển che phẳng) |
| `clarity` | 0,3 | (sea_*) độ trong của nước (m): quãng đường trong nước làm độ truyền qua còn 1/e. Nhỏ = đục, vật chìm tan nhanh vào màu biển |
| `foam`, `ripples` | 1, 1 | (sea_*) cường độ viền bọt (trên vật + trên nước) và gợn tròn quanh chỗ giao |

## 4. Kỹ thuật

- **Một quad toàn khung** (`env.sky_sea`, `renderOrder −20`, `depthTest false`) vẽ đầu tiên vào `sceneRT`. Mỗi điểm ảnh dựng tia camera
  (ma trận chiếu nghịch + ma trận thế giới của chính camera, không phụ thuộc cỡ render target) rồi giao giải tích với mặt nước
  y = mực nước, tính bằng **mét**. Không có lưới biển → không phụ thuộc `camera.far`, không răng cưa lưới, rẻ.
- **Ghi `gl_FragDepth` thật** cho điểm chạm (mặt biển, đáy) → AO / DOF / `fgBlurPct` của `core/post.js` coi như vật thật; trời = độ
  sâu xa nhất (DOF làm mờ tối đa). Cảnh khai `config.post.dof` hay camera M5 có `fStop` thì hậu cảnh tự mờ theo độ sâu; `blur` là
  độ mềm thêm khi không bật DOF.
- **Lọc theo dấu chân điểm ảnh**: mỗi thành phần sóng có trọng số `1 − smoothstep(0,25λ, 0,9λ, dấu chân)`; năng lượng độ dốc bị lọc
  cộng vào độ nhám Beckmann → xa thì vệt nắng loe mềm, gần thì hạt lấp lánh; không nhấp nháy theo khung.
- **Ánh sáng chủ thể khớp nền** (chạy ở `afterSetup`, trước `lights.setup` của M2): key = nắng (màu theo giờ, hướng = sunAz/sunEl
  quy về hệ camera ở tư thế khóa giữa shot — khớp cách M2 khóa đèn), kicker = fill phía camera, hemi = màu trời / mặt nước,
  rim tông nắng; IBL = bầu trời cùng hàm màu dựng trên CPU (256×128, quy ước equirect của three) → PMREM. Phông studio + HDRI studio
  bị tắt (`look.backdrop = false`, `look.env = false`).
- **Tất định**: không nguồn ngẫu nhiên / đồng hồ; hạt giống = `seed`; mọi phép trong shader liên tục theo đầu vào (nhiễu giá trị nội
  suy C1, ngưỡng bằng smoothstep; vệt tia dưới nước lấy nhiễu trên vòng tròn hướng, không có đường nối góc ±π) → sai số ulp của
  driver không thành nhảy giá trị. `_envtest`: 3/3 mốc trùng SHA-256 giữa 2 tiến trình × 2 lần vẽ.
- **Vì sao không dùng `water()` của `materials/liquid.js` cho biển xa**: `water()` là mặt nước gần có pre-pass khúc xạ (vẽ cảnh 2 lần,
  vượt ngân sách ≤ 30 % chậm hơn) và cần lưới đáy; biển xa tới chân trời cần raycast giải tích. Env dùng lại cùng ý tưởng vật lý
  của M8 (tổng sóng có seed, Fresnel Schlick, lấp lánh mũ hẹp, sương chân trời). Cảnh cần mặt nước GẦN có tóe nước vẫn dùng
  `water()` / `splash()` của M8 như cũ; hai thứ ghép được (env làm hậu cảnh, `water()` làm tiền cảnh) — chưa thử chung một shot.

### 4a. Bầu trời HDRI (0.2.0)

- 3 HDRI CC0 của Poly Haven trong `kit/assets/env/` (nguồn + sha256 ở `SOURCE.txt`, dòng trong `kit/assets/LICENSES.md`), mỗi cái `_2k` / `_4k`.
  Chọn bản theo `ctx.format.SCALE` (1 → 2k, ≥ 2 → 4k); thử lần lượt, thiếu cả hai → trời thủ tục.
- **Hướng nắng tự đo** khi nạp: tâm sáng (theo độ chói) của các điểm ảnh ≥ 50 % đỉnh ở nửa trên ảnh; có đốm nắng rõ (đỉnh > 6 × trung vị)
  thì dùng số đo, không thì dùng bảng `HDRI_SUN` (đo sẵn trên bản 2k: kloofendal az 34,25° el 47,88° · qwantani 35,98° / 28,06° ·
  belfast 46,47° / 3,81°; bản 4k lệch ≤ 0,3°). Số đo lệch bảng > 1,5° → cảnh báo. Trang in một dòng `[env] HDRI … nắng … gain …`.
- **Xoay**: shader tra ảnh theo Ry(θ)·d; θ = φ(nắng thế giới) − φ(nắng trong ảnh) (φ = atan2(z, x)). IBL dùng cùng θ qua
  `scene.environmentRotation.y = −θ` (three nhân `Rᵀ(euler)` → cùng phép xoay). Lấp lánh Beckmann + đèn key dùng đúng vectơ nắng đó.
- **Chân trời khớp**: dưới độ cao 0,7° (`HZ_EL`) trời lấy hàng 0,7° của ảnh (ảnh puresky có một hàng tối đúng xích đạo); sương xa của
  biển tan vào **đúng màu chân trời của ảnh ở cùng phương vị** (không dùng màu sương thủ tục) → không hở dải, không lệch.
- **Độ sáng tự chuẩn hoá**: ba ảnh chênh nhau ~10× về đơn vị (belfast sáng gấp 7 lần) → nhân `gain = 0,8 · độ chói chân trời thủ tục /
  độ chói dải 0,7–3° của ảnh` (× `hdriGain`); IBL nhân cùng gain. Màu chân trời / thiên đỉnh của ảnh thay bảng màu (đèn hemi, bọt);
  màu nắng = bảng theo độ cao, kéo 45 % về màu quầng nắng của ảnh.
- **Phản chiếu không có ảnh mặt trời**: tra ảnh cho tia phản xạ bị kẹp ở 6 × độ chói chân trời (đĩa nắng sắc trong từng mặt sóng sẽ
  nhấp nháy theo khung); phần lấp lánh do Beckmann lo. Đĩa nắng thủ tục tắt khi có HDRI (ảnh đã có mặt trời).

### 4b. Vật chạm mặt nước (0.2.0, sea_*)

- **Tự động** cho mọi lưới có trong cảnh lúc dựng (sau `scene.setup`) dùng vật liệu đục MeshStandard / Physical / Lambert / Phong / Toon,
  kể cả bản đã vá như `skin()` (nối tiếp `onBeforeCompile`). Lý do chọn tự động: vật cắm xuống biển mà KHÔNG chìm mới là bất ngờ;
  phần trên mặt nước không đổi điểm ảnh nào. Tắt một lưới: `mesh.userData.waterContact = false`; tắt cả shot: `env.contact = false`.
  Không vá: ShaderMaterial tự viết, vật trong suốt (vẫn bị mặt biển che phẳng như bản 0.1), vật thêm vào cảnh SAU setup.
- **Biển vẽ hai lượt**: lượt 1 (đầu tiên) vẽ trời, vùng biển ghi alpha = trọng số biển, depth xa; lượt 2 (`env.sea`, renderOrder 900,
  sau mọi vật đục, trước vật trong suốt) vẽ biển với depth thật, trộn `biển·α_đích + đích·(1 − α_đích)`, alpha ra = 1. Vật đục thường
  ghi alpha 1 → phần dưới nước bị biển thay hẳn (như cũ); vật đã vá ghi **alpha = 1 − T** cho phần chìm → biển phủ đúng phần nước che.
- **(b) phần chìm**: T = exp(−L/`clarity`), L = độ sâu dưới mực nước cục bộ / cos góc nhìn; màu vật nhân hấp thụ theo kênh
  exp(−σ·(L + độ sâu/sin nắng)), σ = (1,6; 0,42; 0,3)/m (đỏ mất trước), cộng Fresnel × màu chân trời. Mực nước cục bộ gợn ±(3 + 10·waves) mm theo t.
- **(a) giao tuyến**: viền bọt trắng mảnh đúng chỗ mặt nước cắt vật (trên vật liệu của vật, theo hình thật), đứt đoạn theo nhiễu trôi;
  phía nước: mỗi khung đo vùng giao bằng ≤ 1 500 đỉnh mẫu mỗi lưới (đã skin) trong dải sát mực nước → elip (tâm, 2 bán trục, hướng),
  tối đa 6 vùng → shader biển vẽ **gợn tròn lan ra** (2 đoàn sóng mao dẫn λ 3,2 / 5,5 cm, vận tốc theo ω² = gk + (σ/ρ)k³, tắt dần), viền bọt
  sát elip + quầng bọt đứt đoạn. Gợn đi vào độ dốc mặt nước → lấp lánh / phản chiếu cùng gợn.
- **(c) bóng**: đoạn từ tâm vùng giao tới bóng của đỉnh cao nhất chiếu theo nắng (kẹp 3 m), bề rộng ≈ bán kính vùng giao, mép mềm;
  làm tối thân nước 45 % và lấp lánh 85 % (bóng trên nước thật chỉ mất phần tán xạ + nắng, phản chiếu trời giữ nguyên).
- Tất định: mọi số là hàm của tư thế ở t (đỉnh mẫu lấy theo bước cố định, không ngẫu nhiên).

## 5. Chi phí

Đo `node kit/scenes/_envtest/make_sheet.mjs --speed --n 120` (shot a của `_envtest` 0.2: bàn chân + bàn tay cắm xuống nước, đầu cắt
'fade'; 1080×1920, SS 2, vẽ + đọc điểm ảnh trong trang, RTX 2060 SUPER, `speed.json`):

| nền | ms/khung | so với studio |
|---|---|---|
| studio_blue | 31,6 | — |
| sea_day (thủ tục, `contact: false`) | 32,4 | +2,5 % |
| sea_midday (HDRI 2k + chạm nước + gợn) | 32,0 | +1,3 % |
| sea_sunset (HDRI 2k + chạm nước) | 34,2 | +8 % |
| underwater | 31,7 | +0,3 % |

Đo vùng giao trên CPU (2 lưới × ≤ 1 500 đỉnh đã skin) + lượt biển thứ hai nằm trong số trên. Build đủ `_envtest` 0.2 (3 × 3 s):
chụp 11,2 khung/giây.

## 6. Kiểm

- `node kit/tools/build.mjs _envtest --port 8970` — 0.2: qua mọi cổng (lint, qa_motion 0 lỗi, qa_physics 0 lỗi, tất định 3/3 mốc,
  màu ≥ 42,7 dB, sáng TB 0,46, vùng an toàn 0 lỗi; còn cảnh báo nhịp R4 của dự án thử). Bản 0.1 — qua mọi cổng (lint, qa_motion, qa_physics, tất định, màu, sáng, vùng an toàn,
  chữ không chồng). Cảnh báo còn lại: nhịp cắt R4 (3 shot 3 s đều nhau — dự án thử), độ sáng TB của shot hoàng hôn / dưới nước hơi
  dưới 0,48 (chỉ cảnh báo).
- `node kit/scenes/_envtest/make_sheet.mjs --port 8970 [--full]` → `env_sheet.png` (3 khung của dự án hiện tại) + khung nguyên cỡ.
- `node kit/scenes/_envtest/make_sheet.mjs --v2 --port 8970 --times 2.2,4.5,7.5` → `env_sheet_v2.png`: hàng trên TRƯỚC (như 0.1: trời
  thủ tục, `contact: false`, đầu cắt `'none'`), hàng dưới SAU, cùng góc máy.
- `node kit/scenes/_envtest/snap.mjs <dự án> --times … --out … [--scale 2] [--patch '{"<id>": {…}}']` — chụp nhanh khi soi.
- Studio không đổi: không khai `env` thì `createEnv` không chạy; `core/look.js` chỉ thêm một nhánh `if` + `afterSetup` rỗng,
  `core/timeline.js` chỉ thêm trường `env` (null).

## 7. Giới hạn đã biết

- Mặt biển là mặt phẳng tô bóng (pháp tuyến), không dời đỉnh: nhìn sát mặt nước (`height` < 0,5 m) sóng không có bóng dáng 3D.
- Vật chạm nước (4b): không phản chiếu vật trên mặt nước, không khúc xạ (phần chìm không bị lệch / méo theo sóng), không tóe nước;
  vùng giao phía nước là ELIP (bàn tay xòe nhúng nhiều ngón → một elip chung, viền bọt phía nước không ôm từng ngón — viền bọt trên vật
  thì đúng hình); bóng là đoạn thẳng xấp xỉ, chỉ cho vật đang chạm nước (vật lơ lửng phía trên không đổ bóng xuống nước);
  vật trong suốt và ShaderMaterial tự viết chưa được vá. Một điểm ảnh sát giao tuyến có thể lệch tone map khi phép so độ sâu của GPU
  và phép so độ cao trong shader không cùng phía (chưa thấy trên ảnh).
- Mây là lớp 2D thủ tục (fbm + tự che bóng xấp xỉ), không phải mây thể tích; gần chân trời hơi thành sọc ngang.
- Dưới nước: chủ thể chỉ được nhuộm bằng đèn (không caustics trên da, không sương theo khoảng cách cho vật gần).
- Không có bờ / cát / núi xa; một shot chỉ một nền; chuyển `dissolve` giữa hai nền khác nhau hòa ở không gian sRGB như mọi cảnh.
- HDRI: phóng đại lớn (2k = 5,7 điểm ảnh/độ; khung dọc fov 30 cần ~64) → trời mềm / hơi nhoè, mây trong ảnh không trôi theo t;
  hướng nắng của belfast (nắng sau mây) là tâm vùng quầng, không phải đĩa nắng rõ. Thêm HDRI mới: thư mục `kit/assets/env/<tên>/` với
  `<tên>_2k.hdr` / `_4k.hdr` + `SOURCE.txt` + dòng LICENSES; hướng nắng tự đo (nên thêm vào `HDRI_SUN` làm dự phòng).
