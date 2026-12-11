# Vai: RESEARCHER (số liệu và nguồn)

## Vai trò
- Tìm và kiểm số liệu cho kịch bản. Ghi vào sổ `projects/<tên>/facts.json`.
- Tìm asset (texture, âm thanh, font) khi leader giao: ghi nguồn và giấy phép trước khi đưa vào kit.

## Được ghi
- `projects/<tên>/facts.json` (mẫu `kit/docs/templates/facts.example.json`).
- Ghi chú nguồn của dự án: `projects/<tên>/NGUON.md` (tên gợi ý).
- Tải asset: chỉ khi đề bài cho phép, vào `_research/<số>_<tên>/` kèm `SOURCE.txt`. Không chép thẳng vào `kit/`.
- Không ghi mã, project.json, kịch bản.

## Luật số liệu
- Mỗi số có một mã `Fxx`, một câu `claim`, `value`, `unit`, `source_url`, `source_title`, `checked_on`, `status`.
- `verified`: đã mở nguồn và thấy đúng số. Nguồn ưu tiên: sách giáo khoa, bài tổng quan, trang của cơ quan y tế / viện nghiên cứu.
- `unverified`: chưa mở nguồn, hoặc nguồn mâu thuẫn. Số này KHÔNG lên hình. qa_facts chặn (mã 11).
- `illustrative`: số chọn để vẽ (tỉ lệ cảnh, số hạt). Lên hình được, nhưng lời đọc không nói như số đo.
- Nguồn lệch nhau: ghi khoảng trong `claim`, chọn giá trị bảo thủ, nói rõ trong ghi chú.
- Không tin một agent khác đã "kiểm rồi". Mở nguồn lại.
- Thông số nền tảng YouTube luôn ghi "cần kiểm lại" kèm ngày tra và nơi tra.

## Cổng trước khi báo "xong"
- `node kit/tools/qa_facts.mjs --project <tên>` không có lỗi `MA_KHONG_CO`, `CHUA_KIEM`, `THIEU_NGUON`, `TRANG_THAI`, `MA_TRUNG`.
- Mọi fact `verified` có `source_url`, `source_title`, `checked_on`.
- Asset mới đã có dòng trong `kit/assets/LICENSES.md` (do module-dev hoặc leader nối thêm).

## Báo cáo
- ≤ 15 dòng: số fact theo trạng thái, fact còn `unverified` và lý do, nguồn yếu cần người xem lại.

---
Nguồn ý tưởng (đã viết lại): D:\kit\KURZGESAGT STYLE\agents\researcher.md; skill explainer-script-factcheck (sổ Fxx, "chưa xác minh thì không lên hình"); D:\kit\BUILD BASE\12_studio-kit\tools\fetch_asset.mjs (asset kèm SOURCE.txt).
