# TECH AUDIT — Mã tham khảo: dùng lại gì, phải đổi gì để chạy khung dọc

Phiên bản 0.1 · 2026-12-06 · Leader tổng hợp từ 3 báo cáo khảo sát của subagent (BUILD BASE, kit Minecraft, dự án BỒ ĐÀO NHA). Các subagent chỉ đọc mã, không chạy công cụ nào; số dòng do subagent báo, leader chưa kiểm từng dòng. Tài liệu này là đầu vào cho `KIT_PLAN.md` (bước B4).

## 1. Ba nền ứng viên

| Nền | Khung dọc | Three.js | Trạng thái | Điểm mạnh | Điểm yếu |
|---|---|---|---|---|---|
| **A. Dự án BỒ ĐÀO NHA** `C:\Users\PC\Downloads\BỒ ĐÀO NHA\app` | Dọc sẵn (`ASPECT = 9/16`, `u = W/1080`), đã xuất 2160×3840 60 fps | r186 | Một phim 36,6 s đã giao | Đúng phong cách: shader da, trường vết thương, DOF + grade tự viết, HUD karaoke; chỉ 1 199 dòng | Một cảnh, một chủ thể, hằng số cứng; không có hợp đồng cảnh, không QA, không AO/bloom |
| **B. Kit Minecraft** `...\14. MINECRAFT\0. BUILD MINECRAFT` | Có sẵn khổ 9:16 qua `03_build/kho.js`; phim "11. Foolish Axolotl" đã xuất HEVC 2160×3840 60 fps | r178 | Đường ống đầy đủ đã chạy thật ở khổ dọc | Hợp đồng cảnh, timeline, post HDR có AO/bloom/DOF, `lam_phim.mjs` một lệnh chạy mọi cổng, xuất WebCodecs có đệm theo cảnh, giọng → warp → phụ đề | Mặc định là 1,85:1; còn khoảng 25 chỗ mã cứng ngang; vùng an toàn dưới đang 35 %; phần voxel phải bỏ |
| **C. Studio kit 12** `...\B. BUILD BASE\12_studio-kit` | Chưa: 1920×1080 gắn cứng ở khoảng 40 tệp | r178 (chỉ lõi, không addons) | 2.0.0-dev, kiểm trên demo 56 s | Thẻ cảnh, cache theo cảnh, golden, hooks, agents | Không có da, chất lỏng, mặt cắt, AO, nhân vật có skin; `export.mjs` không có cờ đổi kích thước |

Ghi chú: kit Roblox (`...\ROBLOX\O. KIT ROBLOX\01_ENGINE\may_quay\format.js`) có mẫu "một chỗ duy nhất chứa số theo khổ" chạy được khổ dọc; subagent chỉ mới xem lướt.

Việc chọn nền thuộc `KIT_PLAN.md`. Nhận định ban đầu của leader: lấy đường ống và hợp đồng cảnh của B (đã chạy dọc thật), lấy phần tạo hình của A (da, mô, HUD), mượn thẻ cảnh và golden của C nếu cần. Điểm phải thử trước khi chốt: shader của A viết cho r186, đường ống B dùng r178.

## 2. Module tạo hình dùng lại từ BỒ ĐÀO NHA (`app\src`)

| File / đoạn | Phân loại | Việc phải làm |
|---|---|---|
| `util.js` (clamp, easing, nội suy đơn điệu, rng mulberry32, noise) | Dùng nguyên | — |
| `leg.js` 149–240: shader da (tán xạ giả theo kênh, bump Mikkelsen 2 tỉ lệ, phủ màu, quét X-quang) | Dùng có sửa | Lọc specular để hết lấp lánh ở macro; tắt bump lông trên mô viêm; thêm roughness map |
| `leg.js` 80–146: texture da thủ tục 2048² có seed | Dùng có sửa | Tách thành thư viện vật liệu |
| `leg.js` 30–71, 243–253: lưới dày cục bộ + depth material dịch đỉnh | Dùng nguyên ý tưởng | Tổng quát cho mọi chủ thể |
| `wound.js`: trường độ cao dùng chung JS và GLSL | Dùng có sửa | Thành thư viện tổn thương có tham số |
| `props.js`: `writeTube`, `tubeIndex`, `upperHull`, `makeBackdrop` | Dùng nguyên | — |
| `props.js`: `growMaterial` | Dùng có sửa | Thêm `customDepthMaterial` có discard (sửa lỗi bóng ma) |
| `props.js`: chỉ khâu, mạch máu | Dùng có sửa | Đầu chỉ cắm vào da; mạch nối mượt, có dòng chảy |
| `main.js` 77–124: DOF gather 96 mẫu + grade | Dùng có sửa | Tách thành chuỗi post cắm thêm được; thêm AO và bloom |
| `main.js` 161–169: đèn theo hệ camera, shadow frustum ôm cỡ cảnh | Dùng nguyên ý tưởng | Thành rig ánh sáng của kit |
| `timeline.js`: `stateAt(t)` thuần, camera log-dist, drift tắt dần | Dùng có sửa | Mở rộng cho nhiều cảnh |
| `hud.js` 65–111: karaoke có khối màu từ khóa | Dùng có sửa | Vùng an toàn 15 % / 25 %, giới hạn x ≤ 918 ở nửa dưới, bỏ emoji hệ thống |
| `audio\mix.py` | Dùng có sửa | Đưa cue ra dữ liệu, bỏ đường dẫn tuyệt đối |
| Hình học chân, kéo, quần, tất, giày | Chỉ tham khảo | Riêng cho phim đó, quá thô |

## 3. Module đường ống dùng lại

| Nguồn | Module | Phân loại |
|---|---|---|
| Kit Minecraft | `core/egg-core.js` (registry cảnh, timeline, LOOKAHEAD, post, renderAt, KHO) | Dùng có sửa |
| Kit Minecraft | `egg-color.js`, `egg-audio.js`, `egg-subs.js` | Dùng nguyên (chỉnh số) |
| Kit Minecraft | `egg-look.js`, `egg-nguphap.js`, `egg-fx.js`, `egg-qa.js`, `egg-video.js`, `egg-render.js` | Dùng có sửa |
| Kit Minecraft | `egg-voxel.js`, `egg-mat.js`, `egg-chars*.js`, `egg-skin.js`, mọi `packs/*` trừ cơ chế `pack.json` | Không dùng (voxel) |
| Kit Minecraft | `05_TOOLS`: `cap.js`, `dense_sheet.mjs`, `dtest.js`, `white_check`, `khung_4k.js`, `phu_de.mjs`, `noi_giong.mjs`, `kiem_dong_bo.mjs`, `nuot_ma.mjs`, `phu_thuoc.mjs` | Dùng nguyên |
| Kit Minecraft | `lam_phim.mjs`, `export_4k60.mjs`, `xuat_dem.mjs`, `kiem_khung.mjs`, `kiem_truoc_xuat.mjs`, `kiem_dung_hinh.mjs`, `golden.mjs`, `new_project.mjs`, `do_khung.py`, `do_chuan_dich.py` | Dùng có sửa |
| BUILD BASE | `05_skills\studio\html-video-render\kit\render.mjs`, `verify_mp4.mjs` | Dùng nguyên với `--w 1080 --h 1920` |
| BUILD BASE | `12_studio-kit\core\vendor\fonts\*` (30 woff2, OFL) | Dùng nguyên |
| BUILD BASE | `09_toolkit\npm\n8ao-2.0.1.tgz` (ISC), `postprocessing-6.39.5.tgz` (Zlib), `@gltf-transform/cli-4.5.1.tgz` (MIT) | Có sẵn, chép không cần cài |
| BUILD BASE | `01_remotion-base\node_modules\three\examples\jsm` (addons r178: GLTFLoader, RGBELoader, MarchingCubes, GTAOPass…) | Kho addons, không dùng làm nền |
| BUILD BASE | `09_toolkit\skills\blender-kiln` (MIT) | Quy trình mẫu Blender → GLB |

Phải viết mới (cả ba nền đều chưa có): mặt cắt có nắp nhiều lớp, chất lỏng, nhân vật thiết kế riêng có rig, nhãn bám vật 3D, bước xuất bản nộp 1080×1920, kiểm tra tự động vùng an toàn cho chữ và nhãn.

## 4. Chỗ đang giả định khung ngang và phải đổi

### 4.1 Kit Minecraft (đã có khổ dọc, cần đổi mặc định và sửa chỗ sót)

| Tệp : dòng | Hiện tại | Đổi thành |
|---|---|---|
| `core/egg-core.js` 273–280 | MODES nháp w 1920, cuối w 3840, aspect 1,85 hoặc 16/9 | Nháp 1080 × 1920, cuối 2160 × 3840, aspect 9/16 |
| `core/egg-core.js` 285–290 | Vùng an toàn dọc: trên .15, dưới .35, phụ đề dưới .37 | Dưới .25, phụ đề dưới ≈ .26; mặc định '9:16' |
| `core/egg-core.js` 2345 | `?t=` không kèm `?mode` cho ra 1920 × 3413 | Lấy từ khổ nháp (1080) |
| `core/egg-core.js` 1112, 1172, 1193, 2109 | AO, DOF, bloom, motion blur tính theo `H/1080` | Theo `min(W,H)/1080` |
| `core/egg-core.js` 1293, 1815, 2059 | Thanh đen .086; HUD x .045, trên thanh đen + .03 | Không thanh đen; HUD trên ≥ .15, phải ≤ .822 |
| `core/egg-render.js` 36–38 | PROFILES 1920×1080, 3840×2160 | 1080×1920, 2160×3840 |
| `core/egg-video.js` 50 | Mặc định 3840 × (w·9/16) | Từ khổ: 1080×1920 / 2160×3840 |
| `core/egg-qa.js` 247, 255, 609, 673 | Chiếu ×1920 / ×1080; ASPECT 16/9, lưới 32×18 | ×1080 / ×1920; 9/16, lưới 18×32 |
| `templates/scene_template.js` 48 | FOV dự phòng 2·atan(9,73/mm) | 2·atan(18/mm) |
| `05_TOOLS/lib/kho.js` 11–12 | Dưới .35; thiếu `kho.js` → '1.85' | Dưới .25; thiếu → '9:16' (phải trùng bảng ở lõi) |
| `05_TOOLS/lib/cdp.js` 63, `cdp_eval.js` 10 | Cửa sổ 1920×1080 | 1080×1920 |
| `kiem_truoc_xuat.mjs` 37–38 | Vẽ thử 480×270, viewport 960×540 | 480×853, 540×960 |
| `boundary_check.js` 12, `jerk_check.js` 16 | 1920 × (w·9/16); 640×360 | 1080×1920; 360×640 |
| `kiem_dung_hinh.mjs` 23–24, 89 | Lưới 160×90; mặt nạ phụ đề .60–.92; tile ngang | Lưới 90×160; mặt nạ ≈ .62–.72; tile dọc |
| `export_4k60.mjs` 42–43, 97 | Aspect 16/9, w 1920/3840; nhãn tệp theo chiều cao | 9/16, 1080/2160; nhãn `1080x1920p60` |
| `export_4k60.mjs` (thiếu) | Không có bước nén bản nộp | Thêm bước xuất `…_1080x1920.mp4` |
| `lam_phim.mjs` 78, 81, 262 | Viewport 1280×720; dự phòng 1920 / 1,85 | 720×1280; 1080 / 9:16 |
| `golden.mjs` 137–139, 235, 315 | Mặc định 1920 + 16/9 | Đọc khổ |
| `qa_physics/run_oncamera.js`, `run_qa.js`, `run_fg.js`, `fg_report.js` | Viewport 1920×1080, 1280×720; thumb 960×540 | Đảo chiều tương ứng |
| `do_chuan_dich.py` 64–65, 93 | Bokeh theo width/1920; ASPECT 1,85 | Theo cạnh ngắn /1080; 9/16 |
| `new_project.mjs` 190, 220 | `--kho` mặc định 1,85; ảnh bìa 16:9 | Mặc định 9:16; ảnh bìa 1080×1920 |
| `02_STYLE_BIBLE/CAMERA_GUIDE.md` §1, `TYPE_SUBS_GUIDE.md` §4, `ENGINE_API.md` §1 §6 | Viết cho 16:9 | Viết lại cho 9:16 |

Đã hiểu khổ, giữ nguyên: `cap.js`, `dense_sheet.mjs`, `kiem_khung.mjs`, `white_check.mjs`, `kiem_canh.mjs`, `khung_4k.js`, `egg-subs.js` (nhánh dọc: tâm phụ đề y 1360/1920; kit mới dời lên ≈ 1267).

### 4.2 Studio kit 12 (nếu mượn module)

| Tệp : dòng | Hiện tại | Đổi thành |
|---|---|---|
| `core/engine.js` 11 | `W=1920, H=1080` | Đọc từ một module khổ (1080 / 1920) |
| `core/tokens.js` 18, 65; `tokens.css` 42–51, 67 | STAGE ngang; vùng HUD ngang; thang chữ @1080 cao; lề 120/84 | STAGE dọc; vùng giao diện Shorts; thang chữ mới; lề theo lưới mục 6.2 của STYLE_BIBLE |
| `core/kinetic.js` 21–33, 415, 488, 637 | SAFE, ANCHORS trái/phải, max-width 1920 | Neo trên / giữa / dưới; theo chiều rộng khổ |
| `core/hud.js` 13–30 | HUD ngang tọa độ px | Viết mới |
| `core/shot.js` 14–19, 26–33, 141–143 | Cảm biến 36×20,25 (nửa cao 10,125 mm); aspect 16/9; SHOT_SIZES theo 16:9 | Nửa cao 18 mm; aspect 0,5625; hiệu chỉnh lại cỡ cảnh |
| `core/fx3d/world.js` 240–241 | CoC theo `W/1920` (DOF yếu đi 44 % ở dọc) | Theo `min(W,H)/1080` |
| `tools/export.mjs` 25, 107 | W/H cứng, không có cờ | Đọc từ `project.json.canvas` |
| `tools/_lib.mjs` 124, 172, 436; `_page.mjs` 19, 29 | Mặc định 1920×1080 (có tham số mức hàm); khóa cache W/H cứng | Truyền khổ; khóa cache theo khổ |
| `tools/golden.mjs` 24, `capture_boundaries.mjs` 45–47, `qa_run.mjs`, `qa_scene.mjs`, `determinism.mjs` 89 | 480×270, 640×360, kiểm tràn chữ theo 1920×1080 | 270×480, 360×640, theo khổ |
| `tools/make_srt.mjs` 14 | 42 ký tự mỗi dòng | 18–24 ký tự |
| `core/serve.mjs` | Cổng mặc định 8765 (cấm); thiếu MIME .hdr/.ktx2/.wasm | Luôn truyền `--port`; thêm MIME |
| 20 recipe trong `recipes\*` | `W=1920,H=1080` hoặc `createWorld({width:1920,height:1080})` | Không dùng; viết recipe mới |

### 4.3 Kit render ngoài (`html-video-render\kit`)

| Tệp : dòng | Hiện tại | Ghi chú |
|---|---|---|
| `render.mjs` 31 | Có `--w --h` | Dùng `--w 1080 --h 1920` |
| `verify_mp4.mjs` 34, 61 | Có `--w --h`; sheet `scale=480:-1, tile=4x3` | Sheet dọc `scale=-1:480, tile=6x2` |
| `jobs.mjs` 42 | `w = h·16/9` cứng | Sửa hoặc không dùng |
| `ui/render-button.js` 46 | Chỉ có lựa chọn 1920×1080 | Thêm khổ dọc |
| `probe_encoders.mjs` 19 | Chỉ dò khổ ngang | Thêm 1080×1920, 2160×3840 |
| `deliver_youtube.ps1` 14, 30–33 | Preset ngang | Thêm preset Shorts |

### 4.4 Khác
- `06_scripts\upscale_4k.ps1` 13: `scale=3840:2160` → `2160:3840`.
- `06_scripts\blender_render.ps1`: đã có `-Res`, dùng `-Res 1080x1920`.
- Template Gemini `D:\Zack D. Film\06_german_html_scripts\template_9x16_player.html`: chỉ Canvas 2D; vòng xem trước ghi đè `renderAtTime` nên không tất định; HUD (y 120–216) và phụ đề (y 1430–1586) đều nằm trong vùng cấm; phóng CSS lên 4K bị mờ. Chỉ giữ ý tưởng dữ liệu tách khỏi mã.

## 5. Môi trường máy

- ffmpeg, ffprobe, node có trong PATH.
- Blender: không có trong PATH; có 5.2.3 LTS tại `C:\Program Files\Blender Foundation\Blender 5.2` và 4.5.15 portable trong `B. BUILD BASE\02_blender`. Chưa có đường ống Blender → GLB → Three.js nào chạy sẵn.
- Ổ trống lúc bắt đầu: E 52,9 GB, D 104,7 GB, C 15,2 GB. E là exFAT cluster lớn: không chép `node_modules`.
- Cổng 8765 và 8795–8799 không được dùng.

## 6. Luật đã đúc kết ở các kit cũ nên mang sang

1. Mọi khung là hàm của thời gian; cấm `Math.random`, `Date.now`, trạng thái tích lũy; kiểm tất định hai lần nạp trang.
2. Dựng cảnh cắt lát, làm ấm shader trước, nếu không sẽ khựng ở chỗ nối.
3. Luật tiền cảnh: mảng mờ không quá 25 % khung. Luật "không bề mặt nào gần ống kính hơn 0,35–0,6 m" xung đột với cú máy chui vào cơ thể; kit mới cần ngoại lệ bằng cách đổi thang thế giới khi vào bên trong.
4. Vùng trắng không quá 1 % khung; bloom có ngưỡng.
5. Khổ khung khai ở một chỗ duy nhất; bảng ở lõi và ở công cụ phải trùng.
6. Một lệnh chạy mọi cổng chặn; trượt thì dừng.
7. Kiểm chuyển động trên chính file MP4; leader tự xem ảnh.
8. Thứ tự giọng → warp → phụ đề làm bằng công cụ; lệch không quá 0,15 s.
9. Phụ đề đốt vào hình và có SRT kèm theo.
10. Khóa hình (chủ thể, bảng màu) trước khi dựng hàng loạt.
11. Sửa một cảnh thì chỉ dựng và xuất lại cảnh đó.
12. Số liệu trên hình phải có nguồn; chưa xác minh thì không lên hình.
13. Hiệu ứng temporal bị cấm; SSAO của thư viện postprocessing hỏng khi chạy headless, dùng N8AO hoặc GTAO.
14. Mỗi agent một cổng và một profile Chrome riêng; chỉ tắt tiến trình do mình mở.

## 7. Chưa kiểm được

- Không công cụ nào của ba nguồn được chạy trong bước khảo sát; mọi đề xuất đổi khổ là phân tích tĩnh.
- Tốc độ xuất ở khổ dọc trên kit 12 và NVENC cho AVC 2160×3840 chưa đo. HEVC 2160×3840 60 fps đã có bằng chứng chạy ở kit Minecraft.
- Shader của BỒ ĐÀO NHA chưa thử trên r178.
- Kích thước vùng giao diện Shorts thật chưa đo trên ứng dụng.
