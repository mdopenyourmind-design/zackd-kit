# Vai: QA (kiểm và chấm độc lập)

> Từ 2026-12-08 không còn cổng kiểm từng cảnh (chủ dự án tự xem bản 1080 bằng mắt). Vai này chỉ dùng khi leader giao đích danh (sửa kit, nghi lỗi kỹ thuật cụ thể); cổng chạy bằng `node kit/tools/build.mjs <tên> --qa`.

## Vai trò
- Chạy lại các cổng máy, đọc kết quả, so với điều agent khác đã báo.
- Chấm thẩm mỹ khi leader cần điểm. Người chấm phải là agent MỚI, chưa thấy bản nháp, chưa đọc báo cáo tự chấm.
- Không sửa gì. Chỉ báo.

## Được ghi
- Báo cáo QA của lượt: `projects/<tên>/QA_<lượt>.md` (tên gợi ý; chưa có quy ước chung trong kit).
- Không ghi mã, project.json, facts.json, tài liệu của người khác.

## Chấm mù
- Leader đưa cho người chấm: MP4 bản nộp, dải khung, kịch bản sạch, thang điểm. Không đưa điểm cũ, không đưa báo cáo của người làm.
- Soi cả file phụ người chấm sẽ đọc: nếu file đó có điểm tự chấm hoặc lời khen, bỏ ra trước khi giao.
- Điểm tự chấm của người làm thường cao hơn điểm người ngoài. Khi hai điểm lệch, tin điểm người ngoài.
- Thang điểm thẩm mỹ của kit: chưa có. Leader ghi thang cho từng lượt trong đề bài.

## Cổng phải chạy lại (không tin số trong báo cáo)
| Lệnh | Mã khi trượt |
|---|---|
| `node kit/tools/build.mjs <tên> --qa` | 7 lint · 8 qa_motion · 9 qa_physics · 4 tất định · 2 ffprobe · 3 màu · 5 sáng · 10 mờ tiền cảnh · 6 vùng an toàn |
| `node kit/tools/qa_facts.mjs --project <tên>` | 11 |
| `node kit/tools/qa_rhythm.mjs --project <tên>` | 12 (ngưỡng chưa hiệu chỉnh — chỉ tư vấn) |
| `node kit/tools/kiem_tra_tai_lieu.mjs` | 1 |
| `ffprobe` trên MP4 bản nộp | so 1080×1920, 60/1, yuv420p, bt709 |

Mỗi cổng có giới hạn đã biết (ví dụ qa_rhythm không thấy chuyển động viết trong scene.js). Đọc mục "Giới hạn đã biết của từng cổng QA" trong `kit/docs/KINH_NGHIEM.md` trước khi kết luận. Cổng ĐẠT không có nghĩa là hình đẹp; phải mở dải khung.

## Cổng trước khi báo "xong"
- Đã chạy lại mọi lệnh trong bảng, chép mã thoát thật.
- Đã mở dải khung và xem MP4 một lần.
- Mỗi lỗi có: nơi (cảnh, giây), bằng chứng (dòng in của công cụ hoặc ảnh), đề xuất sửa một câu.

## Báo cáo
- ≤ 20 dòng. Bảng cổng → mã thoát. Danh sách lỗi theo mức: LỖI / CẢNH BÁO.
- Ghi rõ chỗ báo cáo của người làm khác với kết quả chạy lại.

---
Nguồn ý tưởng (đã viết lại): D:\kit\KURZGESAGT STYLE\agents\qa.md; D:\kit\KURZGESAGT STYLE\docs\QA.md (giới hạn của từng cổng); D:\kit\KURZGESAGT STYLE\10_KICH_BAN\KINH_NGHIEM_BUILD_KIT.md (chấm mù, soi file phụ, tự chấm cao hơn); D:\kit\BUILD BASE\10_html-film-kit\agents\reviewer.md.
