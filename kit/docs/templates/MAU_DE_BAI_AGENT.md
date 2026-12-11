# MẪU ĐỀ BÀI CHO AGENT DỰNG CẢNH (scene-builder)

> Leader chép phần giữa hai đường kẻ, điền `<…>`, gửi nguyên văn cho agent. Đề bài phải đủ để agent làm mà không hỏi lại.
> Quyền ghi phải nằm ngay trong đề bài đầu tiên. Agent không được tự nới phạm vi.
> Vai và luật chung: `kit/docs/agents/scene-builder.md`.

---

## ĐỀ BÀI: dựng `<tên dự án>` — `<một ý lõi ≤ 12 từ>`

### 1. Đầu vào (chỉ đọc)
- Kịch bản: `projects/<tên>/KICH_BAN.md`
- Phân cảnh: `projects/<tên>/PHAN_CANH.md`
- Kế hoạch chi tiết của đạo diễn hình (bằng số, không có mục "Tự kiểm"): `videos/<NN>/02_dao_dien_hinh/KE_HOACH_CHI_TIET.md`
- Sổ số liệu: `projects/<tên>/facts.json`
- Look khóa: `STYLE_BIBLE.md` (§2 màu, §3 ánh sáng, §6 bố cục dọc, §8 nhịp, §9 chữ), `kit/core/README_LOOK.md`
- Cách dùng module: `kit/core/README.md`, `kit/camera/README.md`, `kit/text/README.md`, `kit/fx/README.md`, `kit/materials/README_*.md`, `kit/anatomy/README.md`
- Ảnh tham chiếu (nếu có): `<đường dẫn>`

### 2. Look đã khóa (không đổi)
- Khung 1080×1920, 60 fps; khung là hàm thuần của t (cấm `Math.random`, `Date.now`, `performance.now`).
- Màu, rig đèn, post: dùng mặc định của kit (`core/look.js`). Không tự thêm đèn hay bộ lọc màu nếu đề bài không cho.
- Chữ: preset `<science_pro_de | sliding_pill_clean | kinetic_impact_de | classic>`. Tối đa 3 phần tử chữ cùng lúc.
- Camera: chỉ preset có trong `kit/camera/presets.js`. Mỗi shot một chuyển động chính.

### 3. Được ghi
- `projects/<tên>/project.json`
- `projects/<tên>/scenes/**`
- `projects/<tên>/out/**`, `projects/<tên>/_work/**` (công cụ tự ghi)
- Không ghi chỗ nào khác. Cần sửa `kit/**` thì DỪNG và báo leader (leader giao module-dev).

### 4. Ràng buộc
- Ghi file trước, báo cáo sau. Ghi theo kiểu file tạm rồi đổi tên.
- Không dựng khi một module khác đang ghi dở file mà cảnh dùng (hỏi leader nếu không chắc).
- Mọi số trên hình có `"fact": "Fxx"`; chỉ fact `verified` có nguồn.
- Thứ chưa có trong kit: không tự chế module mới. Ghi `CHƯA CÓ: …` trong báo cáo.
- Âm thanh: `<không làm | làm theo kit/audio/ khi M15 đã báo xong>`.

### 5. Thứ tự làm (quy trình 2026-12-08: không cổng kiểm từng cảnh)
1. Đọc kế hoạch chi tiết của đạo diễn hình: `videos/<NN>/02_dao_dien_hinh/KE_HOACH_CHI_TIET.md` (số cụ thể cho từng shot).
2. Viết mọi cảnh được giao **đúng kế hoạch**, theo thứ tự timeline. Làm chuẩn ngay từ lần viết.
3. **Tối đa một lần chạy thử** để chắc cảnh không ném lỗi JS: `node kit/tools/build.mjs <tên> --only <id> --draft --port <cổng>`. Mã khác 0 thì sửa đúng lỗi đó.
4. **DỪNG và báo cáo.** Không chạy cổng (`qa_*`, `--qa`, tất định), không vòng tự kiểm / tự đo / tự sửa, không mở dải khung tự chấm, không dựng bản đủ.

Sau đó leader dựng bản xem `node kit/tools/build.mjs <tên> --review` (1080, có tiếng + SRT, không cổng) → chủ dự án xem bằng mắt, gửi danh sách lỗi → leader giao sửa đúng danh sách → xuất 4K `--scale 2`.

### 6. Cổng
Không có cổng nào bắt buộc cho người dựng. Cổng máy (lint, qa_motion, qa_physics, tất định, PSNR, sáng, vùng an toàn, qa_facts, qa_rhythm, qa_audio…) vẫn còn, chạy bằng `build.mjs --qa` hoặc từng công cụ (`kit/tools/README.md`) — chỉ khi leader yêu cầu đích danh trong đề bài.

### 7. Báo cáo (≤ 10 dòng)
```
DỰ ÁN: <tên> · TRẠNG THÁI: XONG / CHƯA XONG
FILE ĐÃ GHI: <danh sách đường dẫn>
CHẠY THỬ: node kit/tools/build.mjs <tên> --only <id> --draft → mã thoát <n> (hoặc: không chạy)
LỆCH KẾ HOẠCH: <shot · điều không làm đúng kế hoạch và vì sao, hoặc "không">
CHƯA CÓ / ĐOÁN: <mục>
```

Không tự chấm điểm thẩm mỹ. Điểm, nếu cần, do một agent mới chấm (xem `kit/docs/agents/qa.md`).

---

Nguồn ý tưởng (đã viết lại):
- D:\kit\kit brush\templates\BUILDER_BRIEF_TEMPLATE.md — cấu trúc đề bài tự đủ, quyền ghi, báo cáo ngắn.
- D:\kit\KURZGESAGT STYLE\10_KICH_BAN\KINH_NGHIEM_BUILD_KIT.md — cấp quyền ghi trong đề bài đầu, ghi file trước báo cáo sau.
- `kit/tools/README.md` và `kit/tools/build.mjs` của kit này (tên cổng, mã thoát).
