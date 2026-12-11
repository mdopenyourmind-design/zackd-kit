# MẪU GÓI PHÁT HÀNH (Shorts tiếng Đức)

> Chép vào `projects/<tên>/PHAT_HANH.md`. Điền `<…>`.
> Thông số nền tảng YouTube trong file này CHƯA được kiểm lại trong kit này. Mọi con số đều ghi "cần kiểm lại" kèm nơi lấy. Tra lại trên YouTube Help ngay trước khi đăng, rồi ghi ngày tra.
> Ngày tra của người phát hành: `<yyyy-mm-dd>`.

---

## 1. Tiêu đề (tiếng Đức)

| # | Tiêu đề | Số ký tự | Dịch tiếng Việt |
|---|---|---|---|
| 1 | … | … | … |
| 2 | … | … | … |
| 3 | … | … | … |

- Ba cách đặt khác nhau thật (câu hỏi / số + đơn vị / mâu thuẫn).
- Không viết toàn chữ hoa. Số trong tiêu đề phải có trong `facts.json` với trạng thái `verified`.
- Giới hạn độ dài: "≤ 100 ký tự; điện thoại hiện khoảng 40–60 ký tự đầu" — **cần kiểm lại** (mẫu cũ ghi nguồn YouTube Help answer 57404, tra 05/12/2026).
- Chọn: tiêu đề số `<n>`. Lý do: …

## 2. Mô tả (tiếng Đức)

```
<dòng 1: một câu nói ý lõi>
<dòng 2: một câu mở thêm, không lộ payoff>

Quellen:
- <source_title> — <source_url>      (một dòng cho mỗi fact verified lên hình)

Credits:
- <dòng ghi công bắt buộc, chép từ mục 5>

<#hashtag1> <#hashtag2> <#hashtag3>
```
- Dịch tiếng Việt cho chủ kênh: …
- Số ký tự: `<n>`. Giới hạn "≤ 5.000 ký tự" — **cần kiểm lại** (mẫu cũ: answer 57404).
- Danh sách "Quellen" lấy từ `facts.json`: mọi fact `verified` có `"fact"` trên hình. Fact `illustrative` ghi "Illustrative Darstellung" thay cho nguồn.

## 3. Hashtag

- `<#…>` `<#…>` `<#…>` (tiếng Đức, đúng chủ đề).
- "Tối đa 3 hashtag hiện cạnh tiêu đề; quá 60 hashtag thì bị bỏ qua toàn bộ" — **cần kiểm lại** (mẫu cũ: answer 6390658).

## 4. Khung bìa

- Thời điểm: `<t>` s — khung đánh dấu `★ KHUNG BÌA` trong `projects/<tên>/PHAN_CANH.md`.
- Xuất ảnh: chưa có công cụ riêng trong kit. Tạm dùng ffmpeg lấy một khung từ MP4 bản nộp:
  `ffmpeg -ss <t> -i projects/<tên>/out/<tên>_1080x1920_60.mp4 -frames:v 1 projects/<tên>/out/bia.png`
  Muốn ảnh 2160×3840: build với `--scale 2` (`kit/tools/build.mjs`).
- Kích thước khuyến nghị "2160×3840 (9:16), cao tối thiểu 640 px; JPG hoặc PNG" — **cần kiểm lại** (mẫu cũ: answer 72431). Shorts có cho chọn ảnh bìa tải lên hay chỉ chọn khung trong video: **cần kiểm lại**.

## 5. Ghi công bắt buộc theo giấy phép asset

Lấy từ `kit/assets/LICENSES.md`. Chỉ liệt kê asset thật sự xuất hiện trong video.

| Asset dùng trong video | Giấy phép | Dòng ghi công bắt buộc |
|---|---|---|
| … | … | … / không bắt buộc |

- CC0 (ambientCG, Poly Haven, 3dtextures.me, Kenney): không bắt buộc ghi công; ghi thêm là tùy chọn.
- CC-BY: bắt buộc ghi tên tác giả, tên tác phẩm, giấy phép.
- Giấy phép "chưa rõ": KHÔNG được dùng trong video phát hành.

## 6. Danh sách kiểm kỹ thuật

- [ ] `node kit/tools/build.mjs <tên>` mã thoát 0 (đủ cổng, không `--draft`, không `--skip-*`).
- [ ] `node kit/tools/qa_facts.mjs --project <tên>` ĐẠT.
- [ ] `node kit/tools/qa_rhythm.mjs --project <tên>` đã chạy, đã đọc cảnh báo.
- [ ] ffprobe: 1080×1920, 60/1, yuv420p, bt709 (chép số thật vào đây): `…`
- [ ] Âm thanh: chưa có quy trình chốt trong kit (`kit/audio/` M15 đang làm). Khi M15 xong: `node kit/tools/qa_audio.mjs --project <tên>` ĐẠT.
- [ ] Phụ đề SRT: `kit/text/make_srt.mjs` (xem `kit/text/README.md`).
- [ ] Độ dài 20–45 s. Shorts dài tới 3 phút vẫn là Short (từ 15/10/2024) — **cần kiểm lại** (mẫu cũ).
- [ ] Short trên 1 phút có khiếu nại Content ID bị chặn toàn cầu — **cần kiểm lại** (mẫu cũ). Video của kit dưới 60 s nên không chạm luật này.
- [ ] Vùng giao diện Shorts che chữ: kit dùng y 288–1440 và x ≤ 918 ở nửa dưới (cổng `qa_safe`). Số đo vùng che của YouTube chỉ có từ nguồn bên thứ ba — **cần kiểm lại** trên điện thoại thật.
- [ ] Xem bản nộp trên điện thoại thật, tắt tiếng, một lần.

---

Nguồn ý tưởng (đã viết lại):
- D:\kit\kit brush\templates\release_pack_TEMPLATE.md — cấu trúc gói phát hành và các thông số YouTube (tra 05/12/2026 trong mẫu đó, kèm số answer YouTube Help). File này chỉ chép lại thông số kèm nhãn "cần kiểm lại", không khẳng định.
- D:\kit\KURZGESAGT STYLE\docs\SHORTS_GUIDE.md — vùng an toàn dọc là số bên thứ ba.
- `kit/tools/README.md`, `kit/assets/LICENSES.md` của kit này.
