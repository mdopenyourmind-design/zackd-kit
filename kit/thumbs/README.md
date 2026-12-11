# kit/thumbs — M18: thumbnail dọc 9:16 dựng bằng chính kit 3D

Phiên bản 0.1.0 · 08/12/2026 · tách từ bản đã chạy của video 1 (`kit/scenes/toenail_island/thumbs/`, giữ nguyên, không còn cần dùng).
Quy trình 2 bước (viết spec → dựng 3 phương án) nằm trong skill `kit-thumbnail` (`C:\Users\PC\.claude\skills\kit-thumbnail\SKILL.md`).

## 1. Một lệnh

```
node kit/thumbs/make_thumbs.mjs <dự án> --port 8970
```
Đọc `projects/<dự án>/thumbs.json` → ghi vào `projects/<dự án>/out/thumbs/`. Mỗi phương án ≈ 7–10 s ở 2160×3840 (RTX 2060 SUPER, Vulkan), tự tắt Chrome / server.

| Tuỳ chọn | Ý nghĩa |
|---|---|
| `--port N` | **bắt buộc**; hai lệnh chạy cùng lúc phải khác cổng |
| `--only a,c` | dựng lại vài phương án; số đo của phương án khác lấy lại từ `bao_cao.json` cũ; ảnh kiểm ghép khi đủ master |
| `--draft` | 1080×1920 nhanh (≈ 4 s / phương án), mặc định ghi `out/thumbs_draft/` |
| `--out <thư mục>` | thư mục ra (tính từ ROOT) — dùng khi không muốn đè bản đã duyệt |
| `--config <file>` | dùng file cấu hình khác `thumbs.json` |
| `--compare <thư mục>` | so với bản cũ cùng tên file: SSIM / PSNR + `so_sanh.png` (cũ \| mới \| chênh ×6) |
| `--scale 1\|2`, `--ss N` | khổ master (mặc định 2 = 2160×3840) và siêu lấy mẫu (mặc định 2) |
| `--nosheets`, `--keep` | bỏ ảnh kiểm; giữ thư mục tạm `<out>/_tmp_work` để soi |

## 2. File ra

| File | Nội dung |
|---|---|
| `thumb_<x>_2160x3840.png` | master có chữ |
| `thumb_<x>_noText_2160x3840.png` | không chữ (đã có grade + đồ hoạ phẳng) — để làm lại chữ / dịch |
| `thumb_<x>_1080x1920.png`, `.jpg` | bản đăng (lanczos); JPG sRGB 4:2:0, tự hạ chất lượng tới ≤ 2 MB |
| `kiem_tra_160px.png` | hàng trên: các phương án rộng 160 px (ô lưới điện thoại); hàng dưới: 320 px |
| `kiem_tra_vung_an_toan.png` | thu 50 %: đỏ = vùng chết, vàng = khung an toàn, xanh = lề chữ, tím = vùng tiêu điểm đã khai |
| `CHECKLIST_TU_DONG.md` | checklist chống rối 12 mục: mục đo được có Đạt / **Chưa** + số; mục còn lại ghi "tự xem" |
| `bao_cao.json` | toàn bộ số đo: hộp chữ, tương phản, font, tư thế máy (`cameraScene` / `camera`), luật chữ, so sánh |

## 3. thumbs.json

Mẫu đủ khoá, chạy được với `toenail_island`: `kit/thumbs/templates/thumbs.example.json`. Bản thật: `projects/toenail_island/thumbs.json`.
Toạ độ luôn theo khổ **1080×1920** (công cụ nhân lên khi dựng master). Khoá bắt đầu bằng `_` là chú thích.

Cấp gốc: `out` (mặc định `out/thumbs`), `scale`, `ss`, `sceneDir` (mặc định `kit/scenes/<dự án>/thumbs`), `plugins` (mặc định `["core/look.js"]`),
`palette` (`ink`, `white`, `accent`, `accent2`), `accents` (màu nhấn để đếm), `safe` (`x0 x1 y0 y1 tol`, mặc định 90 / 990 / 285 / 1635, dung sai 8 px), `variants`.

Mỗi phương án (`variants.a`, `.b`, `.c`…):

| Khoá | Nội dung |
|---|---|
| `source` | **Cảnh riêng**: `{ "scene": "thumb_a.js", "t": 0.5, "env": {…}, "params": {…} }` — file trong `sceneDir` hoặc id cảnh của kit. **Khung video**: `{ "shot": "s10_berg", "t": 2.6, "camera": {…}, "env": {…}, "params": {…} }` — `t` tính từ đầu shot (hoặc `tGlobal`), env / params gộp đè lên shot, chữ của video tự tắt |
| `source.camera` | ghi đè máy SAU khi cảnh đặt máy (đèn tính lại theo máy mới): `pos`, `target`, `orbit {yaw, pitch, dist}` (độ; quay quanh `target` hoặc điểm cách máy `dist`), `dolly` (+ = tiến), `shift [x,y,z]` theo trục máy, `roll` (độ), `fov`, `zoom` (chia fov). Đơn vị của cảnh: đọc `cameraScene` trong `bao_cao.json` để chọn số |
| `focus` | hình chữ nhật (hoặc mảng) bao tiêu điểm — dùng cho phép đo "tiêu điểm sáng nhất" và "chữ không đè tiêu điểm" |
| `grade` | `vignette` (0–1), `bands[]` (`y0 y1 a color dir:'up' mode`), `seams[]` (làm mềm dải ngang cố định: `y h blur`) |
| `graphics` | đồ hoạ phẳng thuộc ảnh: `waterline`/`hline {y, w, ink}`, `arrow {x, y0, y1, w, color}` (y1 > y0 = chỉ xuống), `ring {x, y, r \| rx ry, w, ink, rotate, color}` |
| `text[]` | các dòng chữ (xem dưới) |

Một mục `text`:

| Khoá | Mặc định | Ý nghĩa |
|---|---|---|
| `kind` | `plain` | `plain` = chữ trắng viền mực + bóng cứng; `block` = khối nhấn bo góc xoay, chữ mực |
| `text` | — | chuỗi; `\n` = nhiều dòng (hoặc `lines: [...]`) |
| `font` | `archivo` | khoá file font của kit: `archivo`, `bricolage`, `spacegrotesk`, `rubik`, `robotoflex`, `bigshoulders`, `outfit`, `inter`, `ibmplex`, `montserrat`, `montserrat800` (hoặc đường dẫn `/kit/text/fonts/…`) |
| `weight`, `wdth`, `opsz`, `tnum` | 900, —, —, false | trục font (mỗi tổ hợp một FontFace riêng; công cụ đo lại trục có tác dụng) |
| `size`, `track` | —, 0 | cỡ px (khổ 1080), giãn chữ (em, vd. −0,01) |
| `align`, `x` | `left`, 90 | `left`: mép trái ngoài cùng ở x; `center`: tâm ở x (mặc định 540); `right`: mép phải ở x (mặc định 990) |
| `top`, `bottom` | — | dải dọc: plain = cụm mực căn giữa trong [top, bottom]; block 1 dòng = khối đúng từ top tới bottom |
| `lineGap`, `blockH` | 0,12 em / 14; 0,95 em | nhiều dòng: khe giữa hai viền (plain) / giữa hai khối; chiều cao mỗi khối |
| `maxWidth` | bề rộng vùng an toàn | dòng rộng hơn → tự thu cỡ (ghi `size` thật vào báo cáo) |
| `outline`, `shadow` | 13, [8, 10] | viền mực (px), bóng cứng lệch không blur (`false` = tắt) |
| `color`, `outlineColor`, `shadowColor` | trắng, mực, mực | màu chữ plain |
| `fill`, `padX`, `radius`, `rotate`, `border` | vàng, 32, 22, −2, 6 | khối nhấn |
| `fact` | — | mã fact trong `projects/<dự án>/facts.json` cho dòng có số — bắt buộc `verified` |

## 4. Máy chấm được gì (CHECKLIST_TU_DONG.md)

| # | Mục | Cách đo |
|---|---|---|
| 1 | Đọc ở 160 px | chiều cao mực của dòng nhỏ nhất × 160/1080 ≥ 12 px |
| 2 | Một tiêu điểm sáng nhất | p90 độ chói WCAG trong `focus` ≥ p90 của mọi ô (lưới 6×6 trong vùng an toàn) ngoài tiêu điểm, đo trên ảnh không chữ |
| 4 | ≤ 3 từ + 1 số, ≤ 2 dòng, ≤ 2 font, cỡ ≥ 80 px | đếm từ cấu hình ("82 Mrd." = 1 số) |
| 5 | Mỗi màu nhấn một chỗ | điểm ảnh gần sắc độ màu nhấn (ảnh có chữ, 1080×1920) → vùng liền đã gộp (≤ 12 px); ≤ 1 vùng mỗi màu |
| 6 | Chữ trong vùng an toàn, không đè tiêu điểm | hộp chữ gồm viền, bóng, góc khối xoay; dung sai `safe.tol` |
| 7 | ≥ 25 % nền phẳng | tỷ lệ điểm ảnh lệch luma < 0,02 so với 4 lân cận cách 4 px (ước lượng thô) |
| 10 | Số đã kiểm chứng | mỗi dòng có chữ số phải có `fact` trỏ tới fact `verified` |
| 12 | Không viết hoa toàn bộ | từ ≥ 4 chữ cái toàn hoa → Chưa |
| — | Tương phản WCAG | chữ ↔ viền, viền ↔ nền, chữ ↔ nền (plain); chữ ↔ khối, khối ↔ nền, viền khối ↔ nền (block) |

Máy **không** chấm: nhận ra "cái gì" trong 1 giây ở 160 px, số chi tiết phụ và tỷ lệ của chúng, viền mực dùng đúng chỗ, ảnh hứa đúng video, chép kênh khác, chính tả. Leader / agent mở ảnh ra xem và ghi vào `CHECKLIST.md`.
Ngưỡng mục 2 nhạy với vùng sáng tự nhiên (bãi cát trắng, trời gắt): "Chưa" nghĩa là phải xem lại, không phải lỗi máy (video 1, phương án C: bãi ngà 0,74 > chân 0,57 — đúng như lần tự kiểm tay).

## 5. Bằng chứng (08/12/2026)

Video 1 chuyển sang công cụ này (`projects/toenail_island/thumbs.json`, cảnh `thumb_a|b|c.js` giữ nguyên), dựng vào `out/thumbs_v2/` và so với bản cũ `out/thumbs/`:
B và C trùng từng điểm ảnh (PSNR ∞), A SSIM 1,0000 / PSNR 74 dB (lệch ±1 mức ở vài điểm ảnh 3D, chữ trùng). Hộp chữ đo được lệch số ghi tay cũ 0–14 px chỉ vì bản mới tính cả bóng cứng và nét viền khối. Cả lần dựng 28 s.
Đường "khung video + ghi đè máy" và chữ nhiều dòng / căn phải / vòng khoanh: chạy bằng mẫu `thumbs.example.json` → `out/thumbs_v2/vi_du/`.

## 6. Giới hạn

- Cảnh 3D riêng cho thumbnail (dàn lại đạo cụ, đổi tỷ lệ) vẫn phải viết `thumb_<x>.js` — công cụ chỉ lo phần chụp, chữ, xuất, đo.
- Phép đo màu nhấn theo sắc độ: da cam đậm hoặc cát vàng bão hoà có thể bị đếm; xem danh sách vùng (toạ độ) trong `bao_cao.json`.
- Ghi đè máy dùng đơn vị của cảnh; `orbit` không tự biết tâm chủ thể — khai `target` hoặc `dist`.
- Sửa file trong `kit/thumbs/` làm đổi vân tay mã của `capture.mjs` (thư mục này nằm trong `kit/`) → khung PNG đang chụp dở của dự án khác sẽ bị chụp lại từ đầu (bộ nhớ đệm theo shot `_cache` không bị ảnh hưởng). Tránh sửa công cụ khi đang có build dài.
