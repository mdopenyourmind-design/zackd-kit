# Báo cáo kit Zack D: đã có gì, thiếu gì, vì sao

Ngày 2026-12-07. Kit dựng YouTube Shorts dọc (1080×1920, 60 fps, xuất được 2160×3840), thị trường Đức, phong cách mô phỏng 3D khoa học/cơ thể kiểu Zack D. Films, thiết kế riêng.

Nguồn số liệu: lần build cuối do leader tự chạy (`node kit/tools/build.mjs mau --port 8951`, exit 0, 48 giây), bảng tình trạng trong `KIT_PLAN.md` mục 10, README của từng module và ảnh kiểm đã mở xem. Chi tiết kỹ thuật nằm trong README từng thư mục; báo cáo này chỉ tóm tắt.

---

## 1. Tóm tắt một màn hình

| | |
|---|---|
| Trạng thái | **Đạt hai điều kiện "kit xong"**: (1) một lệnh dựng dự án mới ra MP4 có tiếng mà không sửa mã kit; (2) có `STYLE_BIBLE.md`, `KIT_PLAN.md`, `HUONG_DAN.md` và video mẫu dọc `projects\mau\` |
| Chưa làm | Chấm ảnh tĩnh so với bản gốc (tiêu chí ≥ 4/5), bỏ khỏi đợt cuối vì video mẫu chỉ ghép cảnh thử. Nên chấm trên video thật đầu tiên |
| Mạnh nhất | Quy trình: một lệnh, 20 cổng tự kiểm, tất định, bộ nhớ đệm theo shot, chuỗi tiếng −14 LUFS, phụ đề SRT |
| Yếu nhất | Thư viện nội dung: mới có tay/chân, khối giải phẫu, chất lỏng, nền biển. Chưa có thân người, nội tạng, đầu cắt lớp, lửa/khói |
| Giọng | Lars khô, agy chấm 8,5/10 (người thật 9,2–9,6). Đã chốt, chưa qua tai người nghe |

---

## 2. Kit đã có gì

### 2.1 Quy trình và công cụ (`kit\tools\`)

| Thành phần | Làm gì | Bằng chứng |
|---|---|---|
| `build.mjs` | Một lệnh: lint → kiểm số liệu → nhịp → phụ đề → camera → vật lý → tất định → chụp → mã hoá → kiểm màu/sáng/vùng an toàn → dải khung → tiếng → ghép → kiểm MP4 | `mau`: exit 0, mọi cổng đạt |
| Bộ nhớ đệm theo shot (`shots.mjs`) | Sửa 1 shot thì chỉ chụp lại shot đó, ghép không mã hoá lại; trước khi dùng lại một đoạn thì vẽ lại 3 khung mẫu để đối chiếu | Build lại không đổi gì: 48 giây (trước khoảng 3 phút 13 giây). Sửa 1 shot: các shot khác trùng tuyệt đối từng khung |
| Xuất 4K | `--scale 2` → 2160×3840, chạy cùng các cổng | `mau_2160x3840_60_audio.mp4`, 8 phút cho 12 s |
| Cổng chặn | `qa_facts` (số trên hình phải có nguồn), `qa_motion`, `qa_physics` (xuyên vật, lơ lửng, rơi), `qa_safe` (vùng an toàn Shorts, chữ chồng chữ), tất định 2 tiến trình × 2 lần vẽ, PSNR màu, độ sáng/cháy/mờ tiền cảnh | Mã thoát riêng từng cổng, liệt kê trong `HUONG_DAN.md` |
| Cổng cảnh báo | `qa_rhythm` (nhịp cắt), `make_srt` (tốc độ đọc) | Không làm hỏng build vì có thể báo sai |
| Dựng dự án mới | `new_project.mjs` (có `--from mau`), `new_scene.mjs` | Đã thử tạo dự án từ `mau` rồi build nháp: exit 0 |
| Dải khung, so sánh | `sheet.mjs`, `compare.mjs` | Ảnh `*_sheet.png` trong `out\` |
| Kiểm tài liệu | `kiem_tra_tai_lieu.mjs` | 16 mục báo "không tồn tại" đều là tham chiếu sang kit khác trong `TECH_AUDIT.md` hoặc tên mẫu như `_4k.hdr` |
| Blender headless | `tools\blender\export_human_base.py` xuất GLB tay/chân | 4 GLB trái/phải |

### 2.2 Hình (`kit\core`, `camera`, `materials`, `fx`, `text`, `env`, `characters`, `anatomy`)

| Module | Có gì | Ảnh kiểm |
|---|---|---|
| Lõi + ánh sáng | Khung = hàm thuần của t, hậu kỳ, AO, SSS da, Vulkan | `_looktest` |
| Camera | 8 cú máy dựng sẵn cho khung dọc: hook_snap, push_macro, dive_through, orbit_small, rise_topdown, follow_lead, pull_scale, drift | `_camtest` |
| Vật liệu | Cứng (kim loại, nhựa, kính), mềm (`skin()`, `tissue()`, keratin), chất lỏng (`liquid.js`) | `_hardtest`, `_softtest`, `_liquidtest` |
| Hiệu ứng | Vòng lực, sóng xung kích, mũi tên lực/mô-men, tia lửa, hạt, x-quang, vệt, va chạm, bắn tóe, giọt; khai bằng dữ liệu | `_fxtest\fx_sheet.png` |
| Chữ | Phụ đề đốt vào hình (đã sửa lỗi dính chữ), tiêu đề hook, nhãn neo, thẻ đếm, thẻ so sánh. Tối đa 3 phần tử chữ cùng lúc, bộ xếp chỗ chống chồng; font Archivo/Bricolage/Space Grotesk; theo quy tắc chữ tiếng Đức | `_texttest3\spacing_before_after.png` |
| Nền `kit\env\` | `studio_blue` (mặc định), `sea_midday`/`sea_clear`/`sea_sunset` dùng bầu trời HDRI CC0 thật, `underwater`. Vật chạm nước tự có bọt và gợn. Đổi nền bằng một dòng `"env"` trong `project.json` | `_envtest\env_sheet_v2.png` |
| Tay/chân | Mô hình CC0 trái/phải, móng cong, 6 tư thế tay + 3 tư thế chân nội suy theo t, cơ chế cầm đạo cụ dùng chung, cổ tay/cổ chân mờ dần (không lộ mặt cắt). SDF cũ giữ làm dự phòng | `_modeltest\poses_model_sheet.png`, `compare_model.png` |
| Giải phẫu | Khối da nhiều lớp, mạch máu, mặt cắt | `_anatest` |

### 2.3 Tiếng (`kit\audio`, `kit\voice`)

- Nhạc tạo bằng mã với 4 mood (curious, tense, clean_tech, warm) và 130 SFX Kenney CC0, khai trong `audio.json`. Đầu ra −14 LUFS, đỉnh −2 dBTP, nhạc thấp hơn giọng khoảng 16 dB.
- Giọng: cấu hình Lars khô (`voice.config.json`) và 4 mẫu sẵn. `make_voice.mjs` tạo giọng mới qua taogiongai (tốn credit).
- Phụ đề `.de.srt` lấy mốc từ dữ liệu giọng.

### 2.4 Tài liệu

`HUONG_DAN.md` (tiếng Việt, cho người không lập trình), `KIT_PLAN.md`, `STYLE_BIBLE.md`, `kit\docs\templates\` (mẫu kịch bản, phân cảnh, đề bài agent, gói phát hành, facts), `kit\docs\agents\` (vai leader/scene-builder/module-dev/qa/researcher), `kit\docs\KINH_NGHIEM.md` (bài học), `kit\assets\LICENSES.md` (sổ giấy phép).

### 2.5 Tài nguyên

HDRI studio và bầu trời CC0, GLB tay/chân CC0, font, SFX Kenney CC0. Ngoài kit có `_research\libs\` với 49 gói (1,56 GB), chưa tích hợp; xem mục 3.1.

---

## 3. Kit thiếu gì và vì sao

### 3.1 Thiếu nội dung: cố ý để sau

Quy tắc của dự án: chỉ làm thứ mọi video sau dùng được. Mỗi thư viện dưới đây chỉ có ích cho một nhóm đề tài, nên để tới khi chọn đề tài thật. Thứ tự ưu tiên theo khảo sát 1.156 video của kênh gốc (`_research\channel_topics\CHANNEL_TOPICS.md`): nhóm cơ thể chỉ chiếm 20 % số video nhưng 32 % trong top-100.

| Thiếu | Vì sao chưa làm | Khi làm thì từ đâu | Ước lượng |
|---|---|---|---|
| Thân người toàn thân, 25–30 tư thế, biểu cảm mặt | Lớn nhất và tốn nhất; tay/chân đã đủ cho cảnh cận | `_research\libs\` (nhóm characters + mocap). Mocap chỉ lấy vị trí khớp. Thử 1 mô hình trước | 1 ngày |
| Đầu cắt lớp, tai mũi họng | Chỉ hợp đề tài đầu/mặt | Z-Anatomy chỉ làm tham chiếu vì giấy phép CC BY-SA | 0,5–1 ngày |
| Nội tạng chuyển động, xương, não | Như trên | `_research\libs\` nhóm anatomy | 0,5–1 ngày mỗi nhóm |
| Lửa, khói, nổ, băng, sét | Chỉ hợp đề tài "what if" vật lý | Viết shader trong `kit\fx` | 0,5 ngày |
| Đạo cụ (bấm móng mới, tàu cá, bể bơi...) | Đạo cụ một lần không đáng đưa vào kit | Một số còn trong `_luu\toenail_island\scenes\` để dùng lại | Theo video |

### 3.2 Thiếu kỹ thuật: giới hạn đã biết

| Giới hạn | Vì sao còn | Ảnh hưởng | Cách đi tiếp nếu cần |
|---|---|---|---|
| Chụp chậm ở lần build đầu: 8–10 khung/giây (1080), 2,5 (4K) | Đường PNG → libx264 là đường duy nhất đã kiểm màu; WebCodecs/NVENC bị cắt khỏi đợt cuối | Video 40 s mất khoảng 5 phút (1080) hoặc 16 phút (4K) lần đầu; build lại nhanh nhờ đệm | Đường WebCodecs từ `D:\kit\kit brush\render_wc.mjs`, phải kiểm lại màu BT.709 |
| Nước không phản chiếu/khúc xạ vật, không tóe nước theo vật | Biển là mặt phẳng tô pháp tuyến để giữ tốc độ | Cảnh vật rơi xuống biển chưa thật | Lượt phản chiếu phẳng (planar reflection) và splash gắn sự kiện |
| Mây HDRI đứng yên, hơi nhoè | Ảnh tĩnh, bị phóng to trên khung dọc | Shot trời dài thấy tĩnh | Lớp mây thủ tục trôi phủ lên HDRI |
| Da không nếp khi gập, không lông | Lưới CC0 không có blendshape | Cận cảnh ngón gập sâu | Blendshape trong Blender |
| Chữ không nằm sau vật 3D được | Chữ vẽ lớp 2D trên cùng | Không làm được chữ "xuyên" cảnh | Chữ 3D trong cảnh khi cần |
| Kiểu cảnh mới phải viết `scene.js` | Kit ghép cảnh có sẵn qua tham số; cảnh mới là việc lập trình | Mỗi video có cảnh lạ cần một agent dựng | Tích luỹ dần cảnh vào `kit\scenes\` sau mỗi video |
| `qa_physics`, `qa_rhythm` chỉ thấy cái đã khai | Không suy được ý đồ từ mã cảnh | Lỗi ở vật chưa khai lọt qua | Khai `config.physics` và `qa.rhythm.events` trong mẫu cảnh |
| Đệm theo shot có vài kẽ hiếm | Hash dùng kích thước + thời gian sửa file; driver GPU đổi mà tên không đổi | Rất hiếm khi dùng nhầm đoạn cũ | Nghi ngờ thì build `--fresh` |

### 3.3 Chưa được người kiểm

| Hạng mục | Tình trạng | Vì sao quan trọng |
|---|---|---|
| Tiếng (nhạc + SFX + mix) | Máy đo đạt; chưa ai nghe | Máy không phán được nhạc có hợp không |
| Giọng | agy 8,5; dưới đích 9,0 sau 17 vòng; agy tự lệch khoảng 1 điểm giữa các phiên | Có thể đã chạm trần TTS; trên 9 có thể cần người đọc hoặc nhân bản giọng |
| Ảnh tĩnh so bản gốc ≥ 4/5 | Chưa chấm trong đợt cuối | Đây là tiêu chí chất lượng hình duy nhất chưa đo |
| Số liệu mẫu | `facts.json` của `mau` chỉ minh hoạ | Video thật cần nguồn cho từng số trên hình |

---

## 4. Khuyến nghị bước tiếp (rẻ nhất, lợi nhất)

1. **Làm video thật đầu tiên bằng kit** theo `HUONG_DAN.md`, chọn đề tài trong nhóm cơ thể (tay, chân, da) vì kit mạnh nhất ở đó. Video đó dùng để chấm ≥ 4/5 và nghe duyệt tiếng/giọng; một lần chấm thay cho nhiều vòng đoán.
2. Thêm thư viện theo đề tài thật (mục 3.1): mỗi nhóm thử 1 mô hình trước, đạt mới làm tiếp.
3. Chỉ làm đường xuất nhanh WebCodecs khi bắt đầu ra video đều đặn (lợi về thời gian, không lợi về chất lượng).

---

## 5. Lịch sử đợt hoàn thiện (2026-12-06 → 07)

| Đợt | Kết quả |
|---|---|
| Một lệnh có tiếng | `build.mjs` nối chuỗi tiếng, `qa_facts` chặn, `qa_rhythm` cảnh báo, `make_srt` |
| Cổng vật lý | Sửa 3 lỗi (lưới con, độ sâu xuyên, `heldBy`); `_phystest` 0 lỗi, `_phystest_bugs` bắt đủ 7/7 |
| Tay/chân CC0 | 4 GLB, tư thế, cầm đạo cụ, cổ tay/chân mờ dần |
| Phụ đề | Sửa lỗi dính chữ ở mọi preset |
| Nền | `kit\env` + 3 HDRI bầu trời CC0 (71 MB, md5 khớp nguồn) + vật chạm nước |
| Bộ nhớ đệm | Theo shot, mặc định của build |
| Giọng | Chốt Lars vòng 15 (8,5) |
| Dọn dẹp | Video móng chân dừng, lưu ở `_luu\toenail_island\`; xoá file tạm `.agy_*`, `_tmp_*`, `_work` của dự án đã dừng |
