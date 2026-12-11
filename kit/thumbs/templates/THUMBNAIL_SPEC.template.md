# Thumbnail spec — „<tiêu đề video>"

<!-- Khung spec Bước 1 của skill kit-thumbnail. Chép sang projects/<dự án>/THUMBNAIL_SPEC.md, điền mọi chỗ <…>, xoá chú thích.
     Mẫu đã duyệt để tham khảo: projects/toenail_island/THUMBNAIL_SPEC.md. Toạ độ theo khổ 1080×1920. -->

Video: Shorts dọc <độ dài> s, tiếng <ngôn ngữ>, <thể loại>. Câu chuyện (1–2 câu): <…>.

Thumbnail phải hứa đúng thứ video giao: **<hình ảnh gây "cái gì vậy?">** và (nếu có) **<một con số đã kiểm chứng, mã Fxx>**.

---

## 0. Quy cách chung (áp cho cả 3 phương án)

| Mục | Giá trị |
|---|---|
| Khổ | 1080×1920 (9:16) ảnh bìa Shorts; dựng master 2160×3840 bằng `kit/thumbs/make_thumbs.mjs` |
| Vùng an toàn | Mọi thứ quan trọng trong **khung giữa 1080×1350** (y 285–1635); chữ cách mép trái/phải ≥ 90 px |
| Vùng chết | y 0–285 và 1635–1920: chỉ nền, không chữ, không tiêu điểm |
| Phép thử 160 px | Thu về rộng 160 px vẫn đọc được chữ và nhận ra tiêu điểm trong 1 giây |
| Ánh sáng | <hướng nắng / nền env của video, vd. `sea_midday` nắng trên trái>, rim light ở mép chủ thể, bóng rõ |
| Số lớp | Đúng 3: Tiêu điểm chính · Chi tiết phụ (tối đa 2) · Nền |
| Chữ | Tối đa **3 từ + 1 số**, tối đa 2 dòng, đặt sau khi dựng ảnh (không để AI vẽ chữ) |

### Bảng màu (lấy từ video)

| Vai | Màu | Hex |
|---|---|---|
| Nền tối | <…> | `#……` |
| Nền sáng / trời | <…> | `#……` |
| Tiêu điểm (sáng nhất ảnh) | <…> | `#……` |
| Nhấn chữ, khối highlight | Vàng kit | `#FDE047` |
| Nhấn nguy hiểm / mũi tên | Đỏ cam | `#FF4D2E` |
| Viền chữ, viền vật nhỏ | Mực | `#0B1220` |

Vàng và đỏ cam mỗi màu chỉ ở **một** chỗ. Tiêu điểm sáng đặt trên nền tối (hoặc ngược lại), chênh sáng lớn.

### Font (font của kit, `kit/text/fonts/`)

| Vai | Font | Thông số |
|---|---|---|
| Từ khoá | Archivo (`archivo`) wght 900, wdth 78–85 | 190–230 px, giãn −1 % |
| Con số | Archivo wght 900, wdth 75, `tnum` | 240–300 px; giữ dấu chấm / phẩy theo ngôn ngữ |
| Dòng phụ (nếu cần) | Bricolage Grotesque (`bricolage`) 800, wdth 90, opsz 96 | 80–100 px |

**Kiểu chữ chuẩn:** chữ trắng, viền mực 12–14 px, bóng cứng (+8, +10) không blur; từ khoá trong khối vàng bo 22 px xoay −2°, chữ mực. <Quy tắc hoa / thường của ngôn ngữ: vd. tiếng Đức không viết hoa toàn bộ, giữ ß.>

---

## Phương án A — „<tên>" (<kích thích: vô lý tỷ lệ / tò mò / cảm giác…>)

### 1. Ý tưởng và phân tầng
<1–2 câu: người xem thấy gì trong 0,5 giây.>

| Lớp | Nội dung |
|---|---|
| Tiêu điểm chính | <vật, chiếm ~40–50 % chiều cao vùng an toàn, toạ độ tâm / đỉnh> |
| Chi tiết phụ | (1) <…, nhỏ hơn tiêu điểm ≥ 3 lần> (2) <…> |
| Nền tương phản | <…> |

### 2. Spec
- **Nguồn 3D:** <cảnh riêng `kit/scenes/<dự án>/thumbs/thumb_a.js` (dàn lại cảnh) HOẶC khung video: shot `<id>`, t = <giây trong shot>, ghi đè máy <zoom / orbit / …>>.
- **Bố cục:** <toạ độ tiêu điểm, chân trời, chi tiết phụ; vùng tiêu điểm `focus` = { x, y, w, h }>.
- **Chữ:** dòng 1 „**<…>**" (<plain / khối>, font, cỡ) ở y ≈ <top–bottom>; dòng 2 „**<…>**" ở y ≈ <…>; căn <trái từ x 90 / giữa / phải>. Đặt trên vùng <tối / phẳng>, không đè tiêu điểm.
- **Nét viền, hiệu ứng phụ:** <rim light, viền mực cho vật nhỏ, vignette 20 %…; thứ KHÔNG thêm vì rối>.
- **Màu:** <màu tiêu điểm, nền, chỗ dùng vàng, chỗ dùng đỏ cam>.
- **Số trên ảnh:** „<…>" = <Fxx, status verified, nguồn>.

### 3. Prompt test nhanh (ảnh không chữ, chỉ để hình dung — không dùng ảnh AI làm thumbnail)
```
Vertical 9:16 photoreal 3D render, <…>, no text, no people, clean composition, large empty <dark> area for text
```

---

## Phương án B — „<tên>"
<cùng khung 1–3 như A>

## Phương án C — „<tên>"
<cùng khung 1–3 như A>

---

## So sánh nhanh và đề xuất

| | A | B | C |
|---|---|---|---|
| Kích thích | | | |
| Đọc ở 160 px (dự đoán) | | | |
| Khớp cảnh trong video (giây / shot) | | | |
| Rủi ro | | | |

Đề xuất đăng: **<…>**; A/B test: <… so với …>.

---

## Checklist chống rối (máy chấm mục có dấu *, còn lại tự xem — `CHECKLIST_TU_DONG.md`)

- [ ] 1* Rộng 160 px: trong 1 giây nói được "đây là cái gì" và đọc được chữ.
- [ ] 2* Đúng 1 tiêu điểm sáng nhất; không vật thứ hai sáng ngang nó.
- [ ] 3 Tối đa 2 chi tiết phụ; mỗi cái nhỏ hơn tiêu điểm ≥ 3 lần.
- [ ] 4* Chữ ≤ 3 từ + 1 số, ≤ 2 dòng, 1–2 font, không chữ nhỏ hơn 80 px (khổ 1080).
- [ ] 5* Vàng và đỏ cam mỗi màu một chỗ.
- [ ] 6* Chữ không đè tiêu điểm / mép nhân vật; mọi thứ quan trọng trong 1080×1350 giữa.
- [ ] 7* Có khoảng thở: ≥ 25 % diện tích là nền phẳng quanh chữ và tiêu điểm.
- [ ] 8 Viền mực chỉ cho chữ và vật nhỏ cần tách nền.
- [ ] 9 Ảnh hứa đúng cái video giao; không có thứ video không có.
- [ ] 10* Con số trên ảnh đã kiểm chứng: „<…>" = <Fxx>, <nguồn>. Không đưa số giả định / illustrative lên ảnh.
- [ ] 11 Không chép khung hình, nhân vật, logo hay bố cục của kênh khác.
- [ ] 12* Chính tả <ngôn ngữ>: <các điểm dễ sai>; không viết hoa toàn bộ.
