# MẪU KỊCH BẢN SHORTS (tiếng Đức, 20–45 s)

> Chép file này vào `projects/<tên>/KICH_BAN.md` rồi điền. Mẫu chỉ có tên trường và câu hỏi gợi ý, không có câu văn mẫu.
> Khung: 1080×1920, 60 fps. Thị trường Đức. Mô phỏng 3D khoa học / cơ thể người.
> Độ dài: đề bài cho phép 20–45 s. STYLE_BIBLE §8 đặt đích 28–40 s, 75–100 từ, 155–165 từ/phút. Lệch được nếu ghi lý do.
> Người viết không tự chấm. Một agent mới, chưa đọc bản nháp, chấm bản sạch (xem `kit/docs/agents/qa.md`).

---

## 0. Đầu file

| Trường | Điền |
|---|---|
| Tên dự án (thư mục) | `projects/<tên>/` |
| Độ dài đích | … s (20–45) |
| Số từ tiếng Đức | dự kiến … · thực tế … |
| Tốc độ đọc | … từ/phút (đích 155–165) |
| Giọng | `kit/voice/make_voice.mjs` (trạng thái module: xem `kit/voice/README.md`) |
| Sổ số liệu | `projects/<tên>/facts.json` (mẫu: `kit/docs/templates/facts.example.json`) |
| Loop-back | có / không |

## 1. Một ý lõi (≤ 12 từ)

- Tiếng Đức: …
- Dịch tiếng Việt (cho chủ kênh): …

> Người xem nhớ được gì sau 30 giây? Có đang ôm hai ý không? Nếu cần chữ "và" để nói ý lõi, đó là hai ý.

## 2. Hook (giây 0–2)

| Mục | Điền |
|---|---|
| Khung 0 (đã dựng xong, có một vật chính đang chuyển động) | … |
| Câu đầu tiếng Đức (đọc xong trong khoảng 2 s) | … |
| Dịch tiếng Việt | … |
| Chữ hook trên hình (hiện từ khung 0, giữ ≥ 2 s) | … |
| Kiểu hook | câu hỏi cụ thể / số + đơn vị / mâu thuẫn |

> Tắt tiếng vẫn thấy điều lạ? Không logo, không fade-in mờ ở 0–1 s? Shorts có trả lời đúng câu hook không?
> qa_rhythm kiểm: trong 3 s đầu không có khoảng nào > 1,5 s mà hình không đổi (`node kit/tools/qa_rhythm.mjs --project <tên>`).

## 3. Các nhịp (beats)

Khung 5 nhịp của STYLE_BIBLE §8: giả định "Was wäre, wenn…" (0–3 s) → ngộ nhận (2–8 s) → xoay chiều (5–12 s, chuyển cảnh đầu rơi vào giây 5–8) → chuỗi cơ chế hoặc leo thang (10–25 s) → kết bằng một kết quả hoặc so sánh quen thuộc (25 s trở đi).

| # | Thời gian | Vai nhịp | Lời đọc tiếng Đức | Dịch tiếng Việt | Số liệu (mã Fxx) |
|---|---|---|---|---|---|
| B1 | 0:00–0:02 | hook | … | … | — |
| B2 | 0:02–0:… | ngộ nhận | … | … | F__ |
| B3 | 0:…–0:… | xoay chiều | … | … | |
| B4 | 0:…–0:… | cơ chế / leo thang | … | … | |
| B5 | 0:…–0:… | payoff | … | … | |
| B6 | 0:…–0:… | câu loop-back | … | … | |

> Mỗi nhịp có một sự kiện hình mới trong ≤ 3 s? Mỗi con số trên hình có mã Fxx trong `facts.json` với trạng thái `verified`?

## 4. Payoff

- Giây trả: … s
- Payoff đổi nghĩa điều gì đã thấy ở giây đầu: …

> Sau payoff còn bao nhiêu giây? Nên kết ngay.

## 5. Câu loop-back

- Câu cuối tiếng Đức: … → đọc nối vào câu đầu thành: "…"
- Dịch tiếng Việt: …
- Khung cuối khớp khung đầu ở: vị trí / màu / vật chính. STYLE_BIBLE §8: không đuôi đen.

> Đọc thử vòng "cuối → đầu" có trôi không?

## 6. Khung bìa

- Thời điểm khung bìa: … s (đánh dấu `★ KHUNG BÌA` trong bảng phân cảnh)
- Vì sao khung này: …

> Shorts không có thumbnail thiết kế riêng như video dài. Chọn một khung có vật chính rõ, chữ hook đọc được. Thông số ảnh bìa: xem `MAU_GOI_PHAT_HANH.md` (cần kiểm lại).

## 7. Luật tiếng Đức (bắt buộc)

- [ ] Không viết toàn chữ hoa trong lời và phụ đề. Danh từ viết hoa chữ đầu theo chính tả Đức. Nếu một tiêu đề buộc phải in hoa, dùng hàm `upperDE` của `kit/text/captions.js` (ß → ẞ, giữ µ và đơn vị).
- [ ] Phụ đề ≤ 17 ký tự/giây. M4 cảnh báo khi vượt `options.maxCPS` (mặc định 17, `kit/text/text.js`).
- [ ] Khoảng trắng hẹp U+202F giữa số và đơn vị: `37 °C`, `70 µm`, `48 mmHg`. Counter / compare tách số và `unit` sẵn; chữ tự gõ (phụ đề, nhãn) thì người viết tự chèn — M4 chỉ cảnh báo khi viết liền hoặc cách bằng dấu cách thường.
- [ ] Dấu thập phân là dấu phẩy: `39,2 °C`. Thẻ số của M4 nhóm nghìn bằng U+202F khi ≥ 10 000 và dùng dấu trừ U+2212.
- [ ] Ngoặc kép kiểu Đức „…“, không dùng `"`.
- [ ] ß giữ nguyên. Từ ghép dài (> 14 ký tự) thì kiểm xuống dòng trên hình thật.
- [ ] Câu hook và câu kết không trùng nguyên văn Shorts trước.

## 8. Kiểm nhanh trước khi giao dựng

- [ ] Một ý lõi ≤ 12 từ.
- [ ] Hook xong trong khoảng 2 s; khung 0 đã có vật chính chuyển động.
- [ ] Mọi số trên hình có mã Fxx, fact `verified`, có nguồn (`node kit/tools/qa_facts.mjs --project <tên>`).
- [ ] Payoff đúng lúc; kết ngay sau payoff.
- [ ] Câu loop-back nối được vào câu đầu.
- [ ] Không xin đăng ký bằng lời; không hứa video chưa có.
- [ ] Đã giao một agent mới chấm bản sạch.

---

Nguồn ý tưởng (đã viết lại, không chép):
- D:\kit\KURZGESAGT STYLE\10_KICH_BAN\templates\MAU_C_SHORTS.md — trường một ý lõi, hook 0–2 s, payoff, loop-back, khung bìa, cột dịch tiếng Việt.
- D:\kit\KURZGESAGT STYLE\docs\SHORTS_GUIDE.md — hook và khoảng hình đứng yên đầu video.
- `STYLE_BIBLE.md` §8 (nhịp, khung 5 nhịp) và `kit/text/README.md` (17 CPS, U+202F, preset chữ) của kit này.
