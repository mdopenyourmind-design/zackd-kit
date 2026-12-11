# KIT_PLAN — Kế hoạch dựng bộ kit đồ họa video dọc

Phiên bản 0.3 · 2026-12-06 · v0.1 leader viết sau B1–B3; v0.3 (đợt hoàn thiện) cập nhật cấu trúc thư mục thật (mục 3) và tình trạng từng module (mục 10). Mục 4–8 giữ nguyên làm lịch sử kế hoạch.
Tài liệu liên quan: `STYLE_BIBLE.md` (hướng đồ họa), `TECH_AUDIT.md` (mã tham khảo), `RESEARCH_LIST.md`, `_research\RESEARCH_RESULT.md`, `_tests\` (bốn đoạn thử).

## 1. Quyết định nền

| Việc | Quyết định | Lý do |
|---|---|---|
| Khung hình | Chỉ dọc 9:16. Nháp 1080×1920, bản nộp 1080×1920 60 fps; tùy chọn master 2160×3840 | Yêu cầu dự án; khai ở một chỗ duy nhất `core/format.js` |
| Three.js | r186, chép vào `kit/vendor/` (không `node_modules`) | Cả bốn đoạn thử và dự án BỒ ĐÀO NHA chạy r186; addon r186 đã tải sẵn |
| Lõi | Viết lõi mới, gọn, theo hợp đồng `renderAt(t)`; KHÔNG bê nguyên kit Minecraft hay kit 12 | Hai kit đó gắn sâu với voxel / 1920×1080 (TECH_AUDIT mục 4); bốn đoạn thử đã chứng minh một lõi khoảng 250 dòng là đủ |
| Mượn từ kit cũ | Ý tưởng hợp đồng cảnh, cổng chặn một lệnh, golden, kiểm khung của kit Minecraft; module tạo hình của BỒ ĐÀO NHA và của bốn đoạn thử | Đã chạy thật |
| Đường xuất mặc định | Chrome headless chụp PNG qua CDP → ffmpeg libx264, ma trận BT.709 tường minh | Hai đoạn thử báo đường WebCodecs của kit render cho màu lệch trên máy này; đường PNG cho PSNR 39–41 dB và tất định. Chậm (khoảng 3 s mỗi khung ở đoạn giáp thép) |
| Đường xuất nhanh | WebCodecs/NVENC là module tùy chọn, chỉ bật sau khi tìm ra và sửa lỗi lệch màu | Chưa kiểm độc lập |
| AO | Một pass AO từ depth dùng chung (không temporal), viết lại từ ba bản của đoạn thử; N8AO giữ làm phương án so sánh | Ba subagent đều tự viết AO, không ai ghép N8AO |
| Khử răng cưa | Supersampling 2×, không MSAA trên target half-float | MSAA gây lệch ±1 LSB giữa hai lần vẽ |
| Texture Canvas2D | Luôn tạo canvas với `willReadFrequently` (raster phần mềm) | Canvas tăng tốc GPU lệch ±1 LSB giữa các lần nạp trang |
| Phụ đề | Canvas2D đốt vào hình, Montserrat 900, tâm y 1267; xuất kèm SRT | Đã thắng bản gốc ở cả bốn đoạn |
| Ngôn ngữ nội dung | Dữ liệu cảnh tách khỏi mã (JSON/JS data): lời, mốc thời gian, cú máy, nhãn | Điều kiện "dựng cảnh mới không sửa mã" |

## 2. Kết quả kiểm tài nguyên tải về (B2)

agy (Gemini 4 Carbon High) tải 30 mục + tài liệu, khoảng 616 MB, vào `_research\`. Leader đã kiểm: mọi thư mục có file, không có file rỗng, mỗi thư mục có `SOURCE.txt`; đã mở đọc giấy phép gốc của các mục bên dưới.

| Nhóm | Mục | Giấy phép leader đã đọc | Dùng trong kit |
|---|---|---|---|
| HDRI | 24 Poly Haven studio (7 file 2K, đúng định dạng Radiance) | CC0 | Có — env map mặc định `studio_small_08` |
| Texture | 25 Poly Haven, 26 ambientCG (thép, gỗ, da thuộc, bê tông) | CC0 | Có |
| Texture da/mô | 28 3dtextures.me (Human_Skin_001, Skin_Human_002, Organic_Matter_001/002) | SOURCE ghi CC0 theo trang About; kèm bản sao trang | Có, nhưng ghi nguồn trong sổ asset |
| Mô hình | 34 NIH 3D (tim, mạch + sọ, xương đùi) | Trang mục ghi Public Domain / CC0 | Có (cần giảm lưới: file mạch 85 MB) |
| Mô hình | 35 Blender Human Base Meshes | CC0 | Có — nền tạc nhân vật |
| Mô hình | 37 Quaternius (2 gói có `License.txt` CC0) | CC0 | Tham khảo rig; nhân vật kit thiết kế riêng |
| Mô hình | 39 Poly Haven Models | CC0 | Đạo cụ |
| Mô hình | 29 đầu Lee Perry-Smith | CC-BY 3.0, có file giấy phép | Chỉ để thử shader da, KHÔNG đưa vào video |
| Mã three.js | 01, 02, 03, 04, 15, 30 (bản r178 và r186) | MIT | Có |
| Thư viện | 11 three-mesh-bvh, 13 three-bvh-csg, 14 troika-three-text, 16 three-custom-shader-material, 17 drei-vanilla, 18 glTF-Transform, 19 meshoptimizer | MIT | 13 cho mặt cắt; còn lại tùy module |
| Thư viện | 20 KTX2Loader + Basis | MIT + Apache-2.0 | Tùy chọn |
| Mã tham khảo | 10 Separable SSS | BSD kiểu 2 điều khoản, có dòng ghi công bắt buộc khi phân phối nhị phân | Chỉ tham khảo thuật toán, tự viết lại |
| Mã tham khảo | 06 dli/fluid, 07 Ten Minute Physics (6 file có header MIT) | MIT | Tham khảo |
| Mã | 22 faster-whisper, stable-ts, WhisperX (chỉ mã, không model) | MIT / MIT / BSD-2 | Chưa dùng: cần cài gói và model > 2 GB → phải hỏi trước |
| Khác | 12 mẫu glTF Khronos (CC0 và CC-BY 4.0), 31 font OFL, 60 glTF Validator (Apache-2.0) | Như ghi | Thử nghiệm / dự phòng |

Loại khỏi kit (agy không tải, đúng ràng buộc): Z-Anatomy và BodyParts3D (CC-BY-SA hoặc chưa xác minh), MPFB2, Rigify/Game Rig Tools, add-on Blender Extensions (GPL — chỉ là công cụ, chưa cần), Sketchfab (cần tài khoản), các mục mức C.

Chưa kiểm tới từng file: nội dung bên trong các zip ambientCG và Human Base Meshes (mới kiểm tồn tại và dung lượng); giấy phép của từng model trong mục 39.

## 3. Cấu trúc thư mục

```
Zack D\
  STYLE_BIBLE.md  KIT_PLAN.md  HUONG_DAN.md  TECH_AUDIT.md  RESEARCH_LIST.md
  kit\
    core\        format.js tokens.js engine.js timeline.js util.js look.js post.js ao.js lights.js env.js backdrop.js
    camera\      camera.js (plugin)  presets.js  rig.js
    materials\   hard.js metal.js wood.js leather.js textures.js · skin.js soft.js tissue.js wet.js keratin.js · liquid.js
    anatomy\     anatomy.js skin_block.js vessels.js cutaway.js foreign.js hair.js geo.js shade.js
    characters\  model_hand.js model_foot.js (mặc định, mô hình CC0) · hand.js foot.js handrig.js sdf.js poses.js (SDF, dự phòng)
                 body.js bodymesh.js skinned.js grasp.js props.js
    fx\          index.js forcefield.js arrows.js impact.js sparks.js splash.js drops.js trails.js particles.js xray.js
    text\        text.js (plugin) captions.js labels.js graphics.js presets.js solver.js spacing.js fonts.js fonts\ make_srt.mjs (SRT cũ của M4)
    env\         env.js README.md (M17: nền dùng chung studio_blue / sea_day / sea_midday / sea_clear / sea_sunset (HDRI) / underwater, khai bằng "env" của shot; móc qua core/look.js)
    audio\       render.mjs mix.mjs music.mjs sfx.mjs sfxr.mjs synth.mjs meter.mjs wav.mjs schema.mjs audio.schema.json assets\
    voice\       make_voice.mjs splice_takes.mjs voice.config.json samples\ (giọng Lars khô, kèm voice.json)
    scenes\      _template\ anatomy_block\ character_stage\ toenail_island\ + các cảnh thử _…test\, _phystest_pairs\
    tools\       build.mjs capture.mjs encode.mjs verify.mjs serve.mjs new_project.mjs new_scene.mjs lint.mjs determinism.mjs
                 qa_frame.mjs qa_safe.mjs qa_motion.mjs qa_physics.mjs qa_facts.mjs qa_rhythm.mjs make_srt.mjs
                 audio_render.mjs qa_audio.mjs mux.mjs verify_mp4.mjs sheet.mjs compare.mjs kiem_tra_tai_lieu.mjs lib\ blender\
    assets\      hdri\ tex\ models\ ASSETS.md LICENSES.md
    docs\        KINH_NGHIEM.md agents\ templates\
    vendor\      three r186 + addons, three-mesh-bvh
    index.html   (xem trước: ?project=…&t=…)
  projects\      <tên video>\  project.json  audio.json  facts.json  (scenes\)  out\  _work\
                 mau\ = dự án mẫu (chép bằng new_project --from mau)
  _analysis\  _research\  _tests\   (giữ làm bằng chứng, kit không phụ thuộc)
```
Đây là cấu trúc thật sau đợt hoàn thiện. Bản kế hoạch v0.1 có thư mục props, file figure.js, limb.js, lesion.js, skinblock.js — các file đó không được tạo (chức năng nằm trong các file liệt kê trên).

## 4. Module và tiêu chí nghiệm thu

Mỗi module một subagent (opus, effort high), mỗi subagent chỉ được sửa các file của module mình. Leader nghiệm thu bằng hình dựng thật, không nhận lời báo "xong".

| # | Module | File sở hữu | Nội dung | Nghiệm thu |
|---|---|---|---|---|
| M1 | Lõi | `core\format.js, tokens.js, engine.js, timeline.js, util.js`, `index.html`, `vendor\` | Khổ dọc một chỗ; registry cảnh; `renderAt(t)` thuần; rng có seed; ghép nhiều cảnh trên một timeline; chế độ xem trước | Hai lần nạp trang cho ảnh trùng SHA-256 ở 3 mốc t; cấm `Math.random`/`Date.now` (lint); một cảnh mẫu rỗng hiện đúng 1080×1920 |
| M2 | Ánh sáng, nền, hậu kỳ | `core\lights.js, env.js, backdrop.js, post.js, ao.js` | Rig key/hemi/rim theo hệ camera; env từ HDRI; nền trời + sàn bóng mềm; AO depth; DOF; bloom ngưỡng; grade; supersampling 2× | Cảnh thử (cầu da + khối thép + sàn): độ sáng trung bình 0,48–0,56; gần trắng của cảnh 3D < 1 %; thấy bóng tiếp xúc; phần mờ tiền cảnh < 25 % |
| M3 | Xuất và QA | `tools\*` | `build.mjs` một lệnh: phục vụ → chụp PNG → ghép BT.709 → ffprobe → kiểm vùng an toàn → dải khung; `determinism.mjs`; `compare.mjs` ghép cạnh khung gốc; `new_scene.mjs` | Một lệnh tạo ra MP4 1080×1920 60 fps đúng số khung; trượt cổng thì dừng với thông báo tiếng Việt; không ghi gì ngoài thư mục dự án; không dùng cổng 8765, 8795–8799 |
| M4 | Chữ | `text\*` | Phụ đề karaoke từ dữ liệu (từ, mốc thời gian), khối màu từ khóa; nhãn bám điểm 3D có đường dẫn; kiểm tự động vùng an toàn; xuất SRT | Chữ không vào y < 288 và y > 1440; x ≤ 918 ở nửa dưới; tối đa 2 nhãn; chữ Đức và Việt có dấu hiển thị đúng |
| M5 | Camera | `camera\*` | 8 preset của STYLE_BIBLE mục 7 dưới dạng dữ liệu; giới hạn tốc độ; chuyển cảnh cho phép (whip, dip, dissolve) | Mỗi preset có clip 2 s; không giật (kiểm sai phân vị trí giữa các khung); chủ thể luôn trong y 480–1180 |
| M6 | Vật liệu cứng | `materials\metal.js, wood.js, textures.js` + phần `assets\tex` tương ứng | Thép, đồng thau, gỗ, da thuộc từ texture PBR CC0; nạp có cache | Thắng khung gốc AA-033 ở tiêu chí vật liệu theo đánh giá của leader (đã đạt ở `armor_v2`) |
| M7 | Da và mô mềm | `materials\skin.js, tissue.js, wet.js, keratin.js` | Da tán xạ giả + normal thật theo tỉ lệ cận cảnh; mô ướt (clearcoat, thấu quang, phồng viêm); keratin bán trong | Module khó nhất. So với SP-037 và TI-001: mô phải mọng và ướt, không như tranh 2D; da cận cảnh thấy lỗ chân lông; leader chấm ít nhất ngang bản gốc, mục tiêu thắng |
| M8 | Chất lỏng | `materials\liquid.js`, `fx\splash.js` | Mặt nước (normal động theo t, Fresnel, khúc xạ, màu theo độ sâu); giọt và vương miện nước; giọt mủ/máu bằng metaball | Tất định theo t; vương miện nước không còn dáng "giấy cắt"; giọt bán trong có viền ướt |
| M9 | Giải phẫu | `anatomy\*` | Khối da nhiều lớp có khối thật; mạng mạch phân nhánh có xung; chi (tay, chân); mặt cắt có nắp theo lớp; tổn thương có tham số | Dựng lại được cảnh dằm gỗ và cảnh mạch máu chỉ bằng dữ liệu; mặt cắt không hở, không lòi bóng đen |
| M10 | Nhân vật và bàn tay/chân | `characters\*` | Nhân vật thiết kế riêng khoảng 6,5 đầu, da mịn, không logo; rig đơn giản + bộ tư thế; bàn tay và bàn chân cận cảnh | Không giống nhân vật kênh gốc; 6 tư thế mẫu; tay cầm được đạo cụ không xuyên |
| M11 | Hiệu ứng | `fx\forcefield.js, sparks.js, xray.js, particles.js` | Vòng sóng lực, mũi tên lực 3D, tia lửa, quét X-quang, hạt | Tất cả giải tích theo t; bloom chỉ trên vật phát sáng |
| M12 | Kiểu cảnh và dữ liệu | `scenes\*`, `tools\new_scene.mjs` (phối hợp M3) | 6 kiểu cảnh mẫu: mặt cắt da, xuyên thấu chi, thử va đập vật thể, cận cảnh thao tác + chất lỏng, nhân vật toàn thân, thẻ so sánh/số liệu | Tạo cảnh mới bằng `new_scene` + sửa `scene.data.js`, không đụng mã kit |
| M13 | Tài liệu và video mẫu | `HUONG_DAN.md`, `projects\mau\` | Hướng dẫn tiếng Việt cho người không rành kỹ thuật; video mẫu dọc 25–35 s dựng từ đầu bằng kit | Chủ dự án làm theo hướng dẫn dựng được cảnh mới; ảnh tĩnh video mẫu thắng ≥ 4/5 và không kém BỒ ĐÀO NHA |

## 5. Thứ tự làm

| Đợt | Module (chạy song song trong đợt) | Điều kiện sang đợt sau |
|---|---|---|
| 1 | M1 Lõi → rồi M2 Ánh sáng/hậu kỳ và M3 Xuất/QA | Cảnh thử dựng ra MP4 bằng một lệnh, tất định |
| 2 | M4 Chữ, M5 Camera, M6 Vật liệu cứng, M7 Da và mô mềm | Leader xem ảnh từng module; M7 đạt ngưỡng |
| 3 | M8 Chất lỏng, M9 Giải phẫu, M10 Nhân vật, M11 Hiệu ứng | Dựng lại được bốn cảnh thử bằng module kit |
| 4 | M12 Kiểu cảnh | Tạo cảnh mới không sửa mã |
| 5 | M13 Hướng dẫn + video mẫu; leader chấm cuối | Tiêu chí "xong" của dự án |

Tối đa 3–4 subagent có WebGL cùng lúc; mỗi subagent một cổng riêng trong dải 8841–8860 và một profile Chrome riêng đặt trong thư mục tạm của chính nó.

## 6. Preset camera và ánh sáng cho khung dọc

- Camera: `hook_snap`, `push_macro`, `dive_through`, `orbit_small`, `rise_topdown`, `follow_lead`, `pull_scale`, `drift` (định nghĩa ở STYLE_BIBLE mục 7). Cảm biến dọc: nửa chiều cao 18 mm. Chủ thể chiếm 36–45 % chiều cao khung trong dải y 480–1180; điểm nhìn chính y 760–900.
- Ánh sáng: `studio_soft` (mặc định, theo tokens), `macro_wet` (key gần hơn, thêm kicker cho mô ướt), `metal_show` (softbox dài cho kim loại), `xray` (giảm key, tăng rim). Env mặc định `studio_small_08`.
- Sửa STYLE_BIBLE khi dựng: ngưỡng "gần trắng < 1 %" đo trên cảnh 3D, không tính chữ; hướng rim được phép nâng lên khi máy nhìn từ trên xuống.

## 7. QA và cổng chặn

1. Khung = hàm của t; lint cấm nguồn ngẫu nhiên; kiểm tất định hai lần nạp trang.
2. ffprobe: 1080×1920, 60 fps, số khung đúng, yuv420p, BT.709.
3. Vùng an toàn: kiểm tự động hộp chữ và nhãn; chủ thể chính do cảnh khai báo điểm neo để kiểm.
4. Độ sáng trung bình, tỉ lệ gần trắng (không tính chữ), tỉ lệ mờ tiền cảnh.
5. Dải khung và ảnh ghép cạnh khung gốc cho leader xem; leader chấm 5 tiêu chí.
6. Sổ asset: không asset nào vào `kit\assets` mà thiếu dòng nguồn + giấy phép.

## 8. Rủi ro và việc cần chủ dự án quyết

| Việc | Tình trạng | Đề xuất |
|---|---|---|
| Mô mềm, da cận cảnh, nước vẫn thua bản gốc ở đoạn thử | Dằm gỗ 2/5, móng chân 1/5 sau vòng nâng | Dồn sức cho M7 và M8; cho phép 2–3 vòng leader duyệt ảnh |
| Tốc độ xuất PNG chậm | Khoảng 3 s mỗi khung ở đoạn nặng nhất; video 35 s ≈ 2 100 khung ≈ gần 2 giờ | Chấp nhận ở bản đầu; sửa đường WebCodecs sau |
| Ổ E còn khoảng 44 GB; thư mục tạm của đoạn thử chiếm khoảng 6 GB (`armor` 4,3 GB, `splinter` 1,6 GB) | Chưa xóa vì cần bạn cho phép | Xin phép xóa `tmp\`, `out\`, `frames\` trong `_tests\splinter`, `_tests\armor`, `_tests\vessels`, `_tests\toenail` |
| Giải phẫu chi tiết | Chỉ có tim, mạch + sọ, xương đùi (NIH) và lưới người CC0 | Dựng thủ tục phần còn lại; BodyParts3D chỉ dùng nếu bạn đồng ý và leader xác minh giấy phép |
| Mốc thời gian từng từ cho phụ đề | Cần Whisper (cài gói, model > 2 GB) | Bản đầu nhập mốc thời gian bằng tay hoặc chia đều theo câu; hỏi lại khi cần |
| Blender | Có sẵn trên máy, chưa dùng | Chỉ dùng để giảm lưới/bake khi module cần; không cài add-on |
| Chưa xem chuyển động thời gian thực | Leader mới chấm chuyển động máy qua dải khung | Ở B5 leader kiểm thêm bằng sai phân giữa các khung; chủ dự án xem MP4 |

## 9. Điều kiện hoàn thành (nhắc lại)

Kit dựng được một cảnh mẫu mới từ đầu tới MP4 dọc 1080×1920 mà không sửa mã; có `STYLE_BIBLE.md`, `KIT_PLAN.md`, `HUONG_DAN.md` và một video mẫu dọc; ảnh tĩnh của video mẫu thắng bản gốc ít nhất 4/5 tiêu chí và không kém dự án BỒ ĐÀO NHA.

---

## Bổ sung v0.2 (2026-12-06) — M14 `qa_physics`: kiểm lỗi vật lý và xuyên vật thể

Nguồn: `_research\physics_qa\PHYSICS_QA_RESEARCH.md` (agy, Gemini Carbon High). Leader quyết định áp dụng như sau.

**Áp dụng ngay (M14, một subagent opus/high):**

| Tầng | Nội dung | Thư viện | Chi phí mỗi lần chạy |
|---|---|---|---|
| 0 | Kiểm tĩnh: khai báo `config.physics`, NaN / ma trận suy biến, tỉ lệ kích thước thật | không | < 0,5 s, 0 ảnh |
| 1a | Động học CPU trên mọi khung qua `KIT.sceneGraphAt(t)`: rơi đều không gia tốc, sai g, nhảy vị trí, nảy tăng năng lượng, vật lơ lửng không điểm tựa | không | < 0,1 s |
| 1b | Xuyên vật thể: hộp bao OBB lưới thưa → `three-mesh-bvh` ở khung nghi vấn, trả độ sâu (mm), thời điểm đỉnh, vector đẩy ra | three-mesh-bvh 0.10 (MIT), OBB r186 (MIT) | 0,2–0,9 s |
| 2 | Ảnh GPU nhỏ không hậu kỳ: camera chui vào vật (mặt sau lộ), vật bị cắt mép khung, bóng mất / tách chân | không | 0,2–0,5 s |

- Khai báo trong cảnh: mở rộng `config.physics` đã có ở lõi (không tạo `qaMeta` riêng): thêm `metersPerUnit`, `gravity`, và `relations` (`contained_within`, `intentional_embed` có độ sâu min/max, `allow_overlap` có cửa sổ thời gian, `resting_on`).
- Kết quả: JSON gọn < 30 dòng (mã lỗi, cặp vật, khoảng thời gian, đỉnh, số đo, gợi ý sửa). Không ảnh. Mã thoát riêng.
- Gắn vào `build.mjs` thành cổng chặn, cùng `qa_motion` của M5. Chạy riêng được: `node kit/tools/qa_physics.mjs <project> [--only id]` để kiểm ngay sau mỗi lần sửa cảnh.
- Ngưỡng mặc định lấy theo bảng G.2 của báo cáo; chỉnh được trong `project.json`.

**Để sau (chỉ làm khi cảnh cần):** bake quỹ đạo rơi / va đập bằng engine vật lý (`cannon-es` MIT trước; Rapier 11 MB Apache-2.0 nếu cần tất định cao) → bảng keyframe tĩnh; ảnh ghép 640×640 cho mô hình thị giác khi lỗi mơ hồ.

**Không dùng:** TransformFeedback, PhysX, MuJoCo, ammo.js, CoACD (phải cài gói), Blender headless trong vòng lặp thường.

---

## 10. Tình trạng module (đợt hoàn thiện, 2026-12-06)

"Xong" = có mã, có README, có dự án thử chạy qua build. "Giới hạn" = điều thật còn thiếu (chi tiết ở README của module).

| # | Module | Tình trạng | Giới hạn chính còn lại |
|---|---|---|---|
| M1 | Lõi | Xong. Tất định 3/3 mốc trên Vulkan | Sửa file `core/` mà trang nạp là phải chụp lại cả phim (bộ nhớ đệm theo shot — M3b — chỉ cứu khi sửa riêng một shot) |
| M2 | Ánh sáng, hậu kỳ | Xong (`core/look.js`, `core/README_LOOK.md`) | SSS màn hình làm mờ vân da khi tăng `sssWidth` |
| M3 | Xuất và QA | Xong. Một lệnh `build.mjs` chạy 18 bước, gồm cả chuỗi tiếng | Chỉ đường PNG → libx264, khoảng 6–10 khung/giây ở 1080×1920; chưa có WebCodecs/NVENC đã kiểm màu |
| M3b | Bộ nhớ đệm theo shot `tools/shots.mjs` (12/2026) | Xong, mặc định của build: mỗi shot một đoạn MP4 trong `projects/<p>/_cache/<cấu hình>/`, hash theo đồ thị import + asset + tham số shot + khung xương timeline, ghép concat stream-copy; khung mẫu kiểm lại đoạn dùng lại; giữ 2 phiên bản / shot. `mau`: build lại không đổi gì 51 s (trước 3 phút 19 giây), sửa 1 shot chỉ chụp shot đó (2 phút 08 giây), framemd5 các shot khác trùng tuyệt đối; `--no-cache` = kiểu cũ | MP4 ghép không trùng bit với một lần mã hoá liền cả phim (PNG nguồn trùng 726/726, chênh 0,002 dB so với PNG); `config.text` khai trong file cảnh của shot khác không vào hash (README mục "Rủi ro còn lại") |
| M4 | Chữ | Xong (phụ đề đốt vào hình, thẻ đếm, tiêu đề, kiểm chồng chữ) | Chữ không nằm sau vật 3D được |
| M5 | Camera | Xong (8 preset, `qa_motion`) | — |
| M6 | Vật liệu cứng | Xong | — |
| M7 | Da và mô mềm | Có, dùng được | Chưa có lông; thấu quang không theo độ dày thật |
| M8 | Chất lỏng | Có (cảnh `_liquidtest`: biển, cốc nước) | Nước không mô phỏng vật lý; biển rộng làm NỀN có ở M17 (`kit/env`) |
| M9 | Giải phẫu | Có (khối da, mạch, mặt cắt) | Vật bị cắt trong `clip` không có nắp; chưa có thư viện nội tạng |
| M10 | Nhân vật, tay / chân | Tay / chân mặc định là mô hình CC0 (`model_hand.js`, `model_foot.js`); SDF (`hand.js`, `foot.js`) giữ làm dự phòng | Da không nếp khi gập; mô hình CC0 chưa có thân người, cẳng tay bị cắt |
| M11 | Hiệu ứng | Xong | Tia lửa chỉ nảy trên một mặt phẳng |
| M12 | Kiểu cảnh | Có: `_template`, `anatomy_block`, `character_stage` + cảnh thử (`toenail_island` đã chuyển sang `_luu\toenail_island\`) | Dự án mới chủ yếu ghép cảnh có sẵn qua `params`; kiểu cảnh mới vẫn cần viết `scene.js` |
| M13 | Hướng dẫn + video mẫu | Xong: `HUONG_DAN.md`, `projects/mau` 12,1 s, 3 shot, giọng + nhạc + SFX + phụ đề + sổ số liệu | Ngắn hơn kế hoạch 25–35 s (đợt cuối yêu cầu 12–18 s); chưa có vòng chấm ảnh tĩnh 5 tiêu chí so bản gốc |
| M14 | `qa_physics` | Xong + 3 sửa đổi đợt cuối (lưới con, độ sâu xuyên, `heldBy`) | Chỉ kiểm vật đã khai trong `config.physics`; độ sâu xuyên là phép đo gần đúng |
| M15 | Âm thanh | Xong, nối vào build (−14 LUFS, đỉnh ≤ −2 dBTP) | Chưa ai nghe duyệt; mốc SFX khai tay |
| — | Giọng (`kit/voice`) | Mẫu khô Lars dùng được | Chưa đạt đích chấm > 9,0 (tốt nhất 8,5); tạo giọng mới tốn credit |
| M17 | Nền dùng chung `kit/env` (12/2026) | Xong: `studio_blue` (mặc định, pixel cũ giữ nguyên), `sea_day` (biển + chân trời + trời + mây + lấp lánh nắng + sương), `underwater` (hấp thụ, cửa sổ Snell, tia nắng, hạt, đáy cát). Đổi nền bằng khóa `"env"` của shot, không sửa mã cảnh; ánh sáng chủ thể tự khớp nền; tất định; không chậm hơn studio (đo 30–31 so với 34 ms/khung). Thử: `_envtest` qua mọi cổng. **0.2.0**: bầu trời HDRI CC0 thật (preset `sea_midday` / `sea_clear` / `sea_sunset`; 2k / 4k theo `--scale`; hướng nắng tự đo từ ảnh + bảng `HDRI_SUN`, ảnh xoay khớp `sunAz`; chân trời ảnh khớp biển; IBL + nước phản chiếu ảnh); vật chạm mặt nước tự động (phần chìm nhuộm theo độ sâu và tan vào biển qua lượt biển thứ hai, viền bọt đúng giao tuyến, gợn tròn lan theo t, bóng mềm); 31,6 (studio) / 32,0 (sea_midday + chạm nước) / 34,2 (sea_sunset) ms/khung | Biển là mặt phẳng tô pháp tuyến; không phản chiếu / khúc xạ vật trên nước; vùng giao phía nước là elip; mây thủ tục 2D, mây HDRI đứng yên |
| M4b | Sửa khoảng trắng phụ đề (12/2026) | Xong: khoảng giữa từ đo theo MỰC (viền + bóng + mép khối) = dấu cách thật của font, kẹp 0,25–0,30 em; từ phóng → xếp lại dòng từng khung (`text/spacing.js`) | Khi khối từ khóa bật từ 0,84 khoảng hở tạm rộng hơn vài khung (kẹp tỉ lệ ≥ 1 để dòng không giật vào) |
| M16 | `qa_facts`, `qa_rhythm`, `kiem_tra_tai_lieu`, `make_srt` | Xong, nối vào build (`qa_facts` chặn, mã 11; nhịp và phụ đề chỉ cảnh báo) | `qa_rhythm` không thấy chuyển động viết trong mã cảnh (khai `qa.rhythm.events`); mốc từ trong `voice.json` là ước lượng |
| M18 | Thumbnail dọc `kit/thumbs` (12/2026) | Xong 0.1.0: một lệnh `make_thumbs.mjs <dự án> --port N` đọc `projects/<p>/thumbs.json` (3 phương án: cảnh riêng hoặc khung video theo shot + t + ghi đè máy) → master 2160×3840 có / không chữ, 1080×1920 PNG + JPG ≤ 2 MB, ảnh kiểm 160 px + vùng an toàn, `CHECKLIST_TU_DONG.md` (tiêu điểm sáng nhất, chữ trong vùng an toàn / không đè tiêu điểm, cỡ chữ, số từ, màu nhấn, nền phẳng, fact verified, tương phản WCAG), `--compare` với bản cũ. Mẫu spec + cấu hình trong `kit/thumbs/templates/`; skill `kit-thumbnail`. Video 1 dựng lại: B, C trùng từng điểm ảnh, A PSNR 74 dB | Máy không chấm được "nhận ra trong 1 giây", chi tiết phụ, hứa đúng video, chính tả; chưa có lệnh quét nhiều khung để chọn; cảnh dàn lại vẫn phải viết mã (sửa `kit/thumbs` không còn làm khung chụp dở mất hiệu lực — đã sửa 2026-12-08) |

**M3b — sửa 2026-12-08 (bộ đệm theo shot + vân tay khung):**
- Nguyên nhân "sửa 1 file cảnh splinters → cả 13 shot chụp lại": `tools/lib/deps.mjs` gặp file trong `kit/scenes/<d>/` là lấy CẢ thư mục `<d>`, nên file cảnh của mọi shot cùng thư mục (cả `tools/`, `thumbs/`, `*.md`) vào hash của nhau. Nay chỉ lấy đồ thị import + mọi file KHÔNG PHẢI MÃ của `<d>` (asset); file đồ thị có `import(<biểu thức>)` / Worker không theo được → cả thư mục như cũ.
- Đồ thị còn theo `new URL('<file>', import.meta.url)` và chuỗi `'./x.js'` trong mã; khối `text: {…}` / `preset:` trong file cảnh của mọi shot băm chung (text.js đọc `config.text` của mọi shot). File dự án bỏ `out/_work/_cache` ở mọi cấp, dự án con, `thumbs.json`, `facts.json`; `kit/thumbs` ra khỏi hash shot và vân tay khung (`common.mjs`).
- Sửa kèm: shot thiếu `dur` (vd. `_selftest`) làm bước băm lại sau khi nạp trang luôn báo "mã đổi" rồi sập (`cacheDir` undefined) — nay truyền độ dài trang đọc vào lần băm lại.
- Đo trên dự án tạm 3 shot × 1 s (đã xoá): lần 1 chụp 3/3, không đổi 0/3, sửa 1 file shot 1/3, sửa file chung 3/3. Quy ước cho người viết cảnh: `HUONG_DAN.md` mục "Sửa một shot cho nhanh".

Điều kiện hoàn thành của đợt cuối: (1) một lệnh dựng dự án mẫu mới ra MP4 1080×1920 có tiếng mà không sửa mã kit; (2) có `STYLE_BIBLE.md`, `KIT_PLAN.md`, `HUONG_DAN.md` và video mẫu dọc. Tiêu chí "ảnh tĩnh thắng bản gốc 4/5" ở mục 9 chưa được chấm lại trong đợt này.

---

## 2026-12-08 — Bỏ cổng kiểm khỏi luồng mặc định; bản 1080 cho người dùng tự xem

**Quyết định của chủ dự án (nguyên văn):** "mỗi cảnh phải cố gắng làm chuẩn ngay từ khi làm như kit hiện tại. riêng phần cổng kiểm từng cảnh thì bỏ hoàn toàn mọi cổng kiểm. khi cảnh hoàn thiện xong là xong. rồi khi đủ cảnh thì tổng hợp render thành bản 1080 hoàn thiện để người dùng tự xem, tự check bằng mắt để tìm lỗi. vì check mắt là chỉnh xác và tiết kiệm token nhất."

**Quy trình mới mỗi tập:** đạo diễn hình (Fable) viết định hướng + kế hoạch chi tiết bằng số trước tập (không cần mục "Tự kiểm") → người dựng viết cảnh đúng kế hoạch rồi DỪNG (tối đa một lần chạy thử để chắc không ném lỗi; không cổng, không vòng tự kiểm / đo / sửa) → leader dựng bản xem 1080 một lần (`build.mjs <p> --review`) → chủ dự án xem bằng mắt, gửi danh sách lỗi → sửa → xuất 4K (`--scale 2`). Chi tiết: `HUONG_DAN.md` mục 3.

**Đổi trong kit (M3):**

| File | Đổi |
|---|---|
| `kit/tools/build.mjs` | Mặc định chỉ còn bước sản xuất: make_srt (chỉ tạo file) → chụp + mã hoá theo shot → ghép → `audio_render` (chuẩn hoá −14 LUFS / TP ≤ −1,5 — xử lý, không phải cổng) → `mux`. Bỏ khỏi mặc định: lint, qa_facts, qa_rhythm, qa_motion, qa_physics, tất định, ffprobe chấm điểm, PSNR màu, sáng / cháy / mờ, vùng an toàn, dải khung, qa_audio, verify_mp4, và bước `shots.mjs --plan` để bỏ qua cổng. `--qa` bật lại toàn bộ y như trước (mã cổng giữ nguyên). `--review` = mặc định nhưng báo lỗi nếu kèm `--draft` / `--every` / `--only` / `--no-audio` / `--scale ≠ 1` / `--audio`. Tên file giữ nguyên: bản xem = `out/<p>_1080x1920_60_audio.mp4` + `out/<p>.de.srt`. Cuối build in dòng "BẢN XEM CHO NGƯỜI DÙNG"; `--draft` in rõ "không tiếng, 1/4 khung — KHÔNG gửi người dùng" |
| `kit/tools/shots.mjs` | Không `--qa`: đoạn dùng lại chỉ theo hash (không mở Chrome vẽ lại 3 khung mẫu), đoạn mới không đo PSNR; vẫn kiểm sản xuất đủ khung + đúng khổ. `--qa` (build truyền xuống) bật lại cả hai. Cảnh ném lỗi khi vẽ → `Shot <id> lỗi khi vẽ khung N (giây s)` + đường xem trước; lỗi khi nạp / dựng cảnh → thêm bảng file cảnh → shot (ngăn xếp `[trang error]` đã có URL file) |
| `kit/tools/capture.mjs` | Đường không đệm (`--only`, `--audio`, `--no-cache`): lỗi vẽ khung cũng in tên shot + giây |
| Tài liệu | `HUONG_DAN.md` (quy trình tập, người viết cảnh, bước 4–7, mã lỗi), `kit/tools/README.md`, `kit/docs/agents/{scene-builder,leader,qa}.md`, `kit/docs/templates/{MAU_DE_BAI_AGENT,MAU_PHAN_CANH}.md`, `videos/KE_HOACH.md` |

Không đổi: `kit/core`, `tools/lib/*` (nên hash đệm của mọi dự án giữ nguyên, không shot nào phải chụp lại vì lần sửa này), mã các cổng.

**Đo trên `projects/mau`** (12,1 s, 726 khung, 3 shot; RTX 2060 SUPER; Chrome của người dùng mở cùng lúc nên tốc độ chụp dao động 5,5–7,9 khung/giây):

| Lệnh | Trạng thái đệm | Thời gian |
|---|---|---|
| bản cũ (mọi cổng = `--qa` bây giờ) `--fresh` | chụp lại 3/3 | 3 phút 40 giây (chụp 1 phút 45 giây, các cổng ≈ 1 phút 55 giây) |
| mới `--review --fresh` | chụp lại 3/3 | 2 phút 31 giây (chụp 2 phút 27 giây do GPU chậm hơn lần đo; mọi bước khác 4 giây) |
| bản cũ, không đổi gì | dùng lại 3/3 | 52 giây |
| mới mặc định / `--review`, không đổi gì | dùng lại 3/3 | 4 giây / 6 giây (không mở Chrome) |
| mới `--qa`, không đổi gì | dùng lại 3/3 (đoạn tạo khi không `--qa` chưa mang dấu `gated` → chạy đủ cổng, khung mẫu khớp) | 2 phút 09 giây, mọi cổng ĐẠT |

Đã thử lỗi cố ý (dự án tạm, đã xoá): cảnh ném lỗi trong `update` ở giữa shot → dừng, mã 1, in "Shot b_hong lỗi khi vẽ khung 48 (giây 0,800)"; lỗi lúc nạp (warm-up) → in ngăn xếp + bảng file cảnh → shot; `--only --draft` (không đệm) cũng in tên shot. `--review --draft` bị từ chối với lời giải thích.
Chưa đo: `--scale 2` sau khi sửa (cùng luồng bước, chỉ khác khổ).
