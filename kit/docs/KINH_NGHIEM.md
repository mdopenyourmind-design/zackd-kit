# KINH NGHIỆM (chọn lọc từ ba kit cũ và kit này)

> Mỗi mục 1–2 câu, kèm nguồn trong ngoặc vuông. Mã nguồn:
> [KZ] D:\kit\KURZGESAGT STYLE\10_KICH_BAN\KINH_NGHIEM_BUILD_KIT.md · [KZ-QA] D:\kit\KURZGESAGT STYLE\docs\QA.md · [KZ-S] D:\kit\KURZGESAGT STYLE\docs\SHORTS_GUIDE.md
> [BR] D:\kit\kit brush\WORKFLOW.md · [BR-T] D:\kit\kit brush\templates\ (BUILDER_BRIEF, release_pack)
> [BB-R8a] D:\kit\BUILD BASE\08_research\R8a_cinematic_grammar.md · [BB-R9] D:\kit\BUILD BASE\08_research\R9_open_source_patterns.md
> [ZD] kit này: `kit/tools/README.md`, `kit/text/README.md`, lần chạy thử M16 (06/12/2026).
> Người thêm bài học mới: thêm vào cuối nhóm phù hợp, giữ ≤ 2 câu, ghi nguồn.

## A. Điều phối agent

1. Báo cáo của agent là lời khai, không phải bằng chứng. Leader mở file và chạy lại lệnh để kiểm vài điểm then chốt. [KZ §3]
2. Ghi file trước, báo cáo sau. Bắt agent ghi sản phẩm ra đĩa ngay trong nhiệm vụ đầu; yêu cầu "chép lại báo cáo cũ ra file" sau đó từng bị bộ lọc chặn (lỗi `reasoning_extraction`). [KZ §3]
3. Cấp quyền ghi ngay trong đề bài đầu. Đề bài là tất cả những gì agent biết: mục tiêu, quyết định đã chốt, file được đọc, file được ghi, điều cấm, khung báo cáo. [KZ §3; BR-T]
4. Không để hai agent ghi cùng một file. Chia theo thư mục; khi kit đang được dùng thì agent sửa kit làm ở bản nháp rồi gộp sau. [KZ §3]
5. Phiên có thể bị ngắt. Lưu từng sản phẩm trung gian thành file có tên rõ để chạy lại chỉ cần đọc đĩa. [KZ §3]
6. Thứ được nhắc ở ≥ 2 file thì chọn một nơi gốc, các nơi khác trỏ về. Số đã chốt mà chép nhiều nơi sẽ lệch nhau. [KZ §3]
7. Trang đang bị agent khác sửa dở thì công cụ QA chạy trên đó sẽ hỏng. Chạy lại sau, hoặc QA trên bản sao ổn định. [KZ-QA]

## B. Chấm điểm và luật

8. Người làm không chấm được bài mình. Tự chấm cao hơn người ngoài 0,3–0,45 điểm. [KZ Bài 1]
9. Người chấm phải là agent mới, không nhận lịch sử làm. Nếu được thì khác model. [KZ Bài 1]
10. Chấm mù phải soi cả file phụ người chấm đọc: một lần chấm có thể đã bị neo vì đầu file còn ghi điểm cũ. [KZ Bài 10]
11. Thêm luật không làm đầu ra hay hơn (3,60 → 3,58). Một vòng phản biện độc lập rồi làm lại thì có (+0,39; +0,60). [KZ Bài 2, §7]
12. Mỗi luật mới sinh một lỗi đối xứng. Viết luật dạng "nguyên lý + khi nào phản tác dụng", không chỉ ngưỡng. [KZ Bài 3]
13. Một trục chất lượng không nhúc nhích sau 2 lần sửa luật: đổi ai làm (hoặc đổi công cụ), đừng đổi luật. [KZ Bài 11]
14. Đo bằng công cụ chung, phán bằng người. Mỗi agent tự viết script đếm sẽ ra số khác nhau. [KZ Bài 9]
15. Bắt lỗi ở tầng rẻ nhất: soát ý lõi và xương kịch bản trước khi dựng cảnh. [KZ Bài 7]
16. Ghi trung thực phần chưa kiểm thử. Bàn giao kèm danh sách "chưa có", "chưa đo". [KZ §0]

## C. Dựng hình tất định

17. Khung là hàm thuần của t: không giữ trạng thái giữa các khung, không `Math.random`, `Date`, `performance.now`. Vi phạm thì vẽ song song ra khung lệch nhau. [BR B1]
18. Mọi ngẫu nhiên đi qua `rng(seed)` có seed. Ở kit này lint chặn (mã 7). [BR B1; ZD]
19. Post-processing cũng phải tất định. Ở kit này, sau khi làm cứng post, số biến thể khi vẽ 24 lần giảm từ 12 / 8 xuống 1. [ZD tools/README]
20. Một file mỗi shot, có dấu băm: chỉ shot đổi mới vẽ lại. Sửa phần dùng chung (`core/`) là vẽ lại cả phim, nên hạn chế sửa lõi sau khi chốt. [BR B4]
21. Canvas → bộ mã hóa phần cứng có thể ra full range. Giữ bản gốc, mã hóa lại đúng một lần sang tv / BT.709 và gắn đủ thẻ màu. [BR B7]
22. Giữ phim sạch (không chữ phủ) làm sản phẩm chính; chữ là lớp riêng để sửa chữ không phải vẽ lại cảnh. [BR B8]
41. Đệm theo shot phải băm đúng thứ trang THẬT nạp (đồ thị import + asset) và băm lại sau khi trang nạp xong: ở kit này agent khác sửa `kit/env/env.js` đúng lúc giữa hai bước, nếu không kiểm thì đoạn mới mang hash của mã cũ. Ghép concat stream-copy trùng tuyệt đối với từng đoạn nhưng không trùng bit với một lần mã hoá liền cả phim (x264 nhìn trước qua chỗ nối) — muốn chứng minh "giống bản không đệm" thì so PNG nguồn (726/726) hoặc mã hoá lại theo đoạn (trùng MD5). [ZD 07/12/2026, `projects/mau`, `kit/tools/README.md` mục "Bộ nhớ đệm theo shot"]

## D. Hình, camera, nhịp

23. Mỗi shot một chuyển động camera chính; hai chuyển động cùng lúc làm mắt không biết theo đâu. [BB-R8a]
24. Cứ vài giây phải có "điều mới" trên hình (vật mới, chữ mới, đổi cỡ cảnh). Shorts: sự kiện hình mới mỗi ≤ khoảng 3 s. [BB-R8a; KZ-S]
25. Khung 0 phải đã dựng xong và có vật chính đang chuyển động; không mở từ trống hay fade-in. [KZ-S]
26. Ba shot liền nhau cùng độ dài tạo cảm giác máy móc. qa_rhythm của kit này cảnh báo trường hợp này. [D:\kit\KURZGESAGT STYLE\tools\qa_rhythm.mjs, luật S4; ZD]
27. Cắt bên trong một cảnh (đổi camera tức thì) công cụ đo cắt dựa trên timeline không thấy. Kit này đọc thêm `params.camera.shots[].cut` để bù một phần. [KZ-QA; ZD]
28. Hai nhân vật cùng clip cùng pha trông như soi gương. Lệch pha hoặc dùng clip khác. [BR B12]

## E. Chữ, tiếng Đức, số liệu

29. Phụ đề tiếng Đức ≤ 17 ký tự/giây. M4 cảnh báo qua `options.maxCPS`. [ZD text/README]
30. Số và đơn vị cách bằng U+202F. Dấu cách thường làm "%" rơi sang thẻ phụ đề khác. [ZD text/README]
31. In hoa tiếng Đức phải qua `upperDE`: ß → ẞ và giữ µ, vì `toUpperCase` biến µ thành chữ Hy Lạp. [ZD text/README]
32. Chưa xác minh thì không lên hình. Mỗi số có mã Fxx trong sổ, có nguồn, có ngày kiểm. [KZ Bài 6; skill explainer-script-factcheck]
33. Whisper bịa lời ở đoạn không có giọng rõ. Chỉ dùng Whisper lấy mốc thời gian, lời phải từ bản gốc. [BR B9]
34. Thông số nền tảng YouTube đổi thường xuyên. Mẫu phát hành cũ ghi ngày tra; luôn tra lại trước khi đăng. [BR-T release_pack]

## F. Công cụ QA

35. Công cụ kiểm tĩnh nên in mã luật và một dòng "Cách sửa" cho mỗi lỗi; người sửa không phải đoán. [BB-R9]
36. Cổng dựa trên dữ liệu (project.json) không thấy chuyển động viết trong scene.js. Lần chạy thử qa_rhythm báo LỖI "khoảng đứng yên đầu video" trên 3 dự án thử (`_texttest3`, `_selftest`, `_liquidtest`) mà hình thật có chuyển động. [ZD M16]
37. Công cụ dò đường dẫn trong tài liệu ra nhiều báo giả nếu chỉ dựa vào dấu "/" (phân số, đơn vị, danh sách tên khóa). Lần đầu chạy: 136 "thiếu", sau khi lọc còn 17, phần lớn là tên file của kit khác trong `TECH_AUDIT.md`. [ZD M16]
38. Ngưỡng mới của một cổng là giá trị khởi đầu. Chạy trên vài dự án thật, đọc từng báo giả, rồi mới cho cổng chặn build. [ZD M16; KZ Bài 9]
39. PSNR toàn khung không tách được "nén mất chi tiết" với "sai ma trận màu": shot mặt nước màu đúng chỉ 35 dB, sai BT.601 cũng 30–34 dB. So ở 1/4 khung (co trung bình vùng) thì tách rõ: đúng 42–49 dB, sai 30–35 dB. [ZD đợt cuối, `projects/mau`]
40. Đo độ sâu xuyên theo một hướng đẩy chung phóng đại chỗ kẹp hai phía (0,5 mm thành 31 mm); chỉ dùng mặt gần nhất thì sai khi vật lún sâu hẳn. Kết hợp: dùng hướng chung khi nó ≤ 2 × khoảng tới mặt gần nhất. [ZD đợt cuối, `projects/_phystest_pairs`]

## Giới hạn đã biết của từng cổng QA

> Leader điền. Mỗi cổng: báo giả (dương tính giả) đã gặp, bỏ sót (âm tính giả) đã gặp, dự án làm chứng, ngày.

### lint

### qa_motion

### qa_physics

### determinism

### verify (ffprobe)

### color

### qa_frame

### qa_safe

### qa_facts

### qa_rhythm

### qa_audio (M15)

### kiem_tra_tai_lieu

---

Nguồn: các file liệt kê ở đầu trang (D:\kit, chỉ đọc). Nội dung đã viết lại và rút gọn, không chép nguyên văn.
