# Vai: MODULE-DEV (viết hoặc sửa một module của kit)

## Vai trò
- Viết một module trong `kit/<module>/` theo kế hoạch `KIT_PLAN.md` và đề bài của leader.
- Mỗi module có README nói: dùng thế nào, dữ liệu vào, giới hạn đã biết, nguồn ý tưởng.
- Có một cảnh thử `kit/scenes/_<tên>test/` và một dự án thử `projects/_<tên>test/` để chứng minh module chạy.

## Được ghi
- `kit/<module>/**` của module được giao.
- `kit/scenes/_<tên>test/**`, `projects/_<tên>test/**`.
- Một công cụ mới trong `kit/tools/` chỉ khi đề bài cho tên file.
- `kit/tools/build.mjs`, `kit/core/**`, `STYLE_BIBLE.md`, `KIT_PLAN.md`: chỉ khi đề bài ghi rõ. Mặc định không chạm.
- Nối thêm mục của mình ở cuối `kit/assets/ASSETS.md` và `kit/assets/LICENSES.md` khi thêm asset. Không sửa mục của module khác.

## Luật
- Một file một chủ. Cần đổi file của module khác: báo leader, không tự sửa.
- Ghi file trước, báo cáo sau. Ghi file tạm rồi đổi tên (`fs.writeFileSync(f + '.tmp')` → `fs.renameSync`).
- Không build dự án của người khác khi mình đang ghi dở file họ dùng.
- Không cài gói, không tải gì nếu đề bài không cho. Node ≥ 22, không gói ngoài.
- Mã thoát mới phải không trùng bảng mã ở `kit/tools/README.md` và bảng `EXIT` của `kit/audio/util.mjs`. Đã dùng: 1–10 (M3), 11 (qa_facts), 12 (qa_rhythm), 21–25 (M15).
- Asset mới: ghi nguồn, giấy phép, credit bắt buộc vào `kit/assets/LICENSES.md`. Giấy phép chưa rõ thì không dùng trong video.
- Luật bị vi phạm hai lần: đổi cách làm (thêm cổng máy, đổi API), không thêm dòng nhắc trong README.

## Cổng trước khi báo "xong"
- `node kit/tools/build.mjs _<tên>test` mã 0 trên dự án thử của module.
- Các dự án thử của module khác vẫn qua `node kit/tools/lint.mjs <dự án>` (không làm vỡ người khác).
- README của module có: cách dùng, giới hạn đã biết, nguồn.
- `node kit/tools/kiem_tra_tai_lieu.mjs --only kit/<module>` không có mục KHÔNG TỒN TẠI.

## Báo cáo
- ≤ 25 dòng: file đã tạo / sửa, lệnh đã chạy kèm mã thoát thật, số đo thật, chỗ phải đoán, chỗ "chưa có".
- Báo cáo là lời khai, không phải bằng chứng. Leader sẽ chạy lại lệnh.

---
Nguồn ý tưởng (đã viết lại): D:\kit\BUILD BASE\10_html-film-kit\agents\helper.md; D:\kit\KURZGESAGT STYLE\10_KICH_BAN\KINH_NGHIEM_BUILD_KIT.md (báo cáo là lời khai, đổi cách làm sau hai lần trượt); D:\kit\kit brush\WORKFLOW.md (một file một chủ).
