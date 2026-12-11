# STYLE BIBLE — Kit video ngắn dọc phong cách "3D mô phỏng / cắt lớp"

Phiên bản 0.1 · 2026-12-06 · Leader viết sau bước B1.
Định dạng bắt buộc của mọi đầu ra: **dọc 9:16, 1080 × 1920, 60 fps**. Thiết kế cho khung dọc từ đầu, không dựng ngang rồi cắt.

Tài liệu này mô tả ngôn ngữ hình ảnh học được từ 4 video tham chiếu và nêu rõ kit phải làm tốt hơn ở đâu. Kit **không** sao chép nhân vật, logo hay cảnh cụ thể của kênh tham chiếu.

## 0. Nguồn và cách đọc bằng chứng

| Mã | Nguồn | Số ảnh đã xem |
|---|---|---|
| SP | `D:\Zack D. Film\yGw0nhlUtkQ_Splinters` (dằm gỗ, 30,4 s) | 66/66 |
| BV | `D:\Zack D. Film\c5G_25dhoeU_Blood_Vessels` (mạch máu, 39,5 s) | 94/94 |
| AA | `D:\Zack D. Film\ciIAcD4eXsI_Ancient_Armor` (giáp cổ, 29,4 s) | 64/64 |
| TI | `D:\Zack D. Film\GYZ1JGPDsa8_Toenail_Island` (đảo móng chân, 29,2 s) | 65/65 |
| BDN | `C:\Users\PC\Downloads\BỒ ĐÀO NHA` (mốc chất lượng tối thiểu, 36,6 s, 2160×3840 60 fps) | 37 ảnh trích + 8 benchmark |

- Cách dẫn: `SP-013` = `frames\fps_samples\frame_013_*.png` của video SP. `BDN bm_05` = ảnh trong `_analysis\bo_dao_nha\benchmark\`. `BDN new_17` = ảnh trích mỗi giây trong `_analysis\bo_dao_nha\frames_new\`.
- Tổng 289 ảnh nguồn (286 PNG + 4 WebP, trừ 1 dashboard do agent dữ liệu chung xem) do 4 subagent xem từng ảnh qua bản thu nhỏ cao 960 px, kèm 52 vùng cắt 1:1. Leader tự mở lại 4 contact sheet, SP-013, SP-037, BDN bm_01 và bm_05 để đối chiếu; các nhận định dưới đây khớp với những ảnh đó.
- Mã màu là trung vị hoặc trung bình vùng đo trên PNG gốc, không lấy từ palette median-cut của dữ liệu Gemini (palette đó có màu pha trộn không tồn tại trong cảnh).
- `%H` tính từ mép trên khung (0 %) xuống mép dưới (100 %).
- Độ tin cậy: phần "pipeline / engine / shader" trong báo cáo Gemini gần như toàn suy đoán và không dùng làm căn cứ. Hai số đo hỏng cần tránh: "vignette 8,07×" và "DOF 3,19×" của BV (do chia cho gần 0 ở đuôi đen; trung vị thật 1,01 và 2,08).

## 1. Tinh thần chung (một đoạn)

Một câu hỏi "Nếu…" đời thường, trả lời bằng một cú máy gần như liền mạch đi từ vật quen thuộc trên phông xanh sáng, chui vào bên trong hoặc lùi ra quy mô lớn, rồi quay về với một kết quả gọn. Hình sáng, sạch, bão hòa; chủ thể ấm trên nền lạnh; mỗi khung chỉ có một ý. Kit giữ đúng tinh thần đó và nâng phần "nhìn đắt tiền": ánh sáng có khối, vật liệu phân biệt được da – mô – chất lỏng, chữ đọc được trên điện thoại và nằm trong vùng an toàn.

## 2. Bảng màu

### 2.1 Màu đo được ở bản gốc

| Vai trò | Hex đo | Bằng chứng |
|---|---|---|
| Phông studio: tâm / góc | #54A5E0 / #0F75A6 (SP), #69CFFF / #13ABFC (BV) | SP-005, BV-020 |
| Trời ngoài trời | #65ACFF → #99C6F4 (AA), #43B7FE (BV), #5067AD (TI) | AA-001, BV-003, TI-006 |
| Da vùng sáng | #B58279 (AA), #C98E71 (BV), #D17869 (SP), #A7705D (TI) | AA-019, BV-020, SP-005, TI-001 |
| Biểu bì mặt cắt | #FEBCB5 | SP-013 |
| Trung bì: thường / viêm | #DB594F / #FC4328 | SP-013, SP-037 |
| Mỡ dưới da | #DD7933 | SP-013 |
| Mạch máu | #C01C23–#C61F31 (BV), nâu đen #1B0806 (SP) | BV-030, SP-013 |
| Mủ phát sáng: lõi / thân | #FEFDE9 / #ECD651 | SP-035 |
| Đỏ nhấn lực, tổn thương | #E35755, #F78E8D | AA-031, AA-045 |
| Mũi tên lực: thân / quầng | #FDFFFF / #6F80E4 | SP-037 |
| Thép | #959E9F, tối #36383F | AA-045, AA-053 |
| Keratin (móng) | #E8D2CE, #EDD6BB | TI-040, TI-051 |
| Nước dưới biển | #387B9E, sâu #405469 | TI-018, TI-043 |
| Chữ phụ đề | trắng #FDFEFF, viền đen | BV-020 |

Quy luật rút ra:
- Xanh lam chiếm 32–46 % điểm ảnh ở cả 4 video; độ sáng trung bình gần như khóa ở 0,49–0,54.
- Cặp chủ đạo là **nền cyan lạnh ↔ chủ thể ấm** (da, mô, máu). Đỏ là màu nhấn duy nhất cho lực và tổn thương (AA-026→039). Vàng chanh phát sáng chỉ dùng ở cao trào (SP-026→044).
- Nhiệt độ màu đổi hẳn ở chuyển cảnh đầu tiên, lúc "bước vào bên trong": SP 4,5→5,0 s, warmth −0,40 → +0,09.

### 2.2 Token màu của kit

| Token | Hex | Dùng cho |
|---|---|---|
| `bg.center` | #BFEBFF | Tâm phông studio (sáng hơn gốc để chủ thể có nền sạch) |
| `bg.mid` | #5BB6F2 | Thân phông |
| `bg.edge` | #1F7FCC | Góc phông; vignette màu, không tối quá 12 % |
| `floor.tint` | #3F97DC | Sàn, tối hơn phông 10–15 % để chủ thể không lơ lửng |
| `skin.light` | #EDB194 | Da vùng sáng |
| `skin.mid` | #D08A6C | Da trung tính |
| `skin.shadow` | #8E4F3A | Da vùng tối, ngả đỏ nhờ tán xạ |
| `epi` | #F7B9AE | Biểu bì ở mặt cắt |
| `dermis` | #D9574C | Trung bì |
| `dermis.inflamed` | #F2452C | Viêm |
| `fat` | #E89A3C | Mỡ |
| `muscle` | #B23A36 | Cơ |
| `bone` | #EFE6D2 | Xương |
| `artery` | #D4202B | Động mạch |
| `vein` | #7A2A55 | Tĩnh mạch (bản gốc không phân biệt: BV-030) |
| `blood.wet` | #8E0D12 | Máu, lòng vết thương |
| `pus` | #F2DA58 | Dịch viêm, phát sáng nhẹ |
| `keratin` | #EADCC6 | Móng, sừng |
| `steel` | #9AA3A6 | Kim loại |
| `wood` | #8A6A4A | Gỗ (bản gốc để dằm xám như kim: SP-005) |
| `accent.force` | #FF4D4D | Mũi tên lực, sóng va chạm |
| `accent.key` | #FDE047 | Khối từ khóa trong phụ đề |
| `accent.key2` | #FB7185 | Khối từ khóa thứ hai (đau, viêm) |
| `accent.info` | #9FE6FF | Chữ phụ của nhãn |
| `text` | #FFFFFF | Chữ |
| `text.ink` | #0B1220 | Viền chữ, chữ trong khối từ khóa |

Luật dùng màu:
1. Mỗi khung tối đa 1 màu nhấn nóng ngoài chủ thể.
2. Màu của một vật liệu không đổi giữa các cảnh. Bản gốc để sợi mạch ngả cam khi ra biển (BV-057) và tông da lệch giữa hai cảnh (SP-001 so với SP-005).
3. Độ sáng trung bình khung giữ 0,48–0,56; cảnh macro không được tối hơn cảnh rộng quá 10 %. Dự án BDN tối đi khoảng 20 % ở macro (BDN new_16→33).

## 3. Ánh sáng

### 3.1 Bản gốc
- Một key kiểu nắng cộng fill từ trời; mỗi vật một bóng đổ (AA-015, AA-041, AA-059). Bóng mềm, mặt người sáng gần đều.
- Hướng key đổi theo từng cảnh (AA-015 so với AA-041 và AA-059).
- Không có đèn viền riêng; viền sáng chỉ là phản xạ trời (AA-023) hoặc sheen ngược sáng (SP-017).
- AO có ở khe (AA-021, SP-013), nhưng thiếu bóng tiếp xúc: chân người và vật như lơ lửng trên sàn cùng màu trời (AA-014, BV-020).
- Đen bị nâng (AA: P05 ≈ 0,2). Highlight hay cháy (AA-051, TI-017, TI-030, BV-042).
- Bloom chỉ ở vật phát sáng (SP-033→041). DOF nông ở macro (AA-006→012, SP-047→061).

### 3.2 Rig ánh sáng của kit (khóa cho mọi cảnh)

| Đèn | Thông số | Ghi chú |
|---|---|---|
| Key | Directional ấm #FFF2E2, trên-trái-trước, cao 40°, lệch 35° so với trục máy | Đặt theo hệ camera để bóng luôn đổ sang phải-dưới. Đèn duy nhất đổ bóng; shadow map 4096, độ mềm tăng theo khoảng cách |
| Fill | Hemisphere: trời #E2F1FF / đất #A77C64, cường độ ≈ 1/8 key | Giữ vùng tối ngả lạnh |
| Rim | Directional cyan #74D0FF từ sau-phải, không đổ bóng | Tách chủ thể khỏi phông; bản gốc không có |
| Môi trường | Studio thủ tục qua PMREM: vòm gradient + 2 softbox | Cho phản xạ có hình dạng trên mô ướt và kim loại |
| Kicker (tùy cảnh) | Đèn ấm ngắn 2–4 frame | Cho tia lửa, va chạm, lửa đầu nòng. Bản gốc để lửa không chiếu sáng gì (AA-001) |

Quy tắc kèm theo:
- **Có AO và bóng tiếp xúc** ở mọi cảnh (N8AO hoặc GTAO, không dùng hiệu ứng temporal). Dự án BDN không có AO (BDN new_18→24).
- Tone map kiểu neutral/AgX, điểm đen 0,03–0,05, highlight không cháy quá 1 % điểm ảnh.
- Bloom có ngưỡng, chỉ nhận từ vật liệu phát sáng.
- DOF: tiền cảnh mờ không chiếm quá 25 % khung (bản gốc để tới 50 %: TI-036, TI-037).
- Motion blur chỉ ở cú chuyển 4–8 frame; chủ thể dẫn mắt luôn nét. Bản gốc có khoảng 15 % khung không đọc được vì blur (BV-013, BV-048→053).
- Vật đang "mọc" bằng discard phải có depth material discard tương ứng. Lỗi "bóng ma" của BDN (`ev_ghost_shadows_t01_4Kcrop.jpg`) không được lặp lại.

## 4. Vật liệu

| Vật liệu | Bản gốc | Kit |
|---|---|---|
| Da | Mịn như sáp, không lỗ chân lông, lộ đa giác ở viền (AA-019, SP-005, BV-020) | Physical + tán xạ giả theo kênh màu, bump 2 tỉ lệ theo đơn vị thế giới, roughness map, lọc specular để không lấp lánh ở macro (lỗi BDN `ev_macro_sparkle…`), viền mịn |
| Mô mặt cắt | Mọi lớp cùng một lớp bóng như thạch (SP-013) | Mỗi lớp một bộ thông số, roughness chênh ≥ 0,15: biểu bì khô, trung bì ẩm có sợi, mỡ hạt bóng, cơ có thớ |
| Mô viêm | Vòm đỏ trơn, texture bị kéo giãn (SP-025) | Displacement theo trường độ cao giải tích, đỏ dần từ tâm, bóng mọng; không mang bump lông của da (lỗi BDN new_15) |
| Mạch máu | Ống nhựa một màu (BV-030), vỡ răng cưa khi gần máy (SP-041) | Động mạch / tĩnh mạch khác màu, chỗ nối mượt, lớp ướt, có dòng hạt bên trong khi cận |
| Chất lỏng, mủ | Chấm bokeh rời (SP-035) | Khối liền (metaball hoặc mesh) có truyền sáng và highlight ướt, cộng hạt phát sáng |
| Kim loại | Xước đều, phản chiếu trời (AA-045); áo xích trông như len đan (AA-021) | PBR có phản xạ softbox, mép mòn; vật ghép mảnh dùng instancing đúng cấu trúc |
| Gỗ | Dằm xám, không ra gỗ (SP-005) | Thớ tưa, đầu gãy, nâu ấm |
| Keratin | Mảnh dẹt như giấy vụn, đổi màu theo cảnh (TI-038, TI-055) | Lưỡi liềm có độ dày, mép trong mờ, một shader cho mọi cỡ cảnh |
| Vải | Phẳng, ít nếp (AA-043, BV-023) | Nếp gấp dựng sẵn + normal sợi vải |
| Nước | Ổn ở cảnh rộng, đáy biển xám trơn (TI-023) | Mặt nước có khúc xạ, caustics, đáy có gợn |

## 5. Nhân vật

Bản gốc: người tỉ lệ thật khoảng 7,5 đầu, mặt bán tả thực, ít biểu cảm, mắt không có điểm sáng (AA-003, BV-020, TI-044). Một mô hình dùng lại qua các cảnh, chỉ thay trang phục (AA S1→S5). Diễn chủ yếu bằng tay, chân và đạo cụ (SP-001→010, TI-049→052).

Kit thiết kế nhân vật riêng, không dựa trên mô hình của kênh tham chiếu:
- Tỉ lệ cách điệu nhẹ khoảng 6,5 đầu, đầu và bàn tay lớn hơn thật một chút để đọc rõ trên điện thoại.
- Mắt có điểm sáng, lông mày và miệng diễn được 5 trạng thái: bình thường, tò mò, ngạc nhiên, đau, nhẹ nhõm.
- Trang phục trơn, một màu nhận diện của kit; không in logo lên đạo cụ.
- Dáng có trọng tâm, có chuyển động nhỏ khi đứng yên. Không dùng A-pose (BV-020).
- Thư viện tối thiểu: toàn thân nam, toàn thân nữ, bàn tay, bàn chân, cẳng chân, đầu. Cảnh nhạy cảm (bạo lực) dùng giá thử thay người, như AA-053→059.
- Hiện trạng (đợt hoàn thiện, 06/12/2026): bàn tay và bàn chân cận cảnh mặc định dùng mô hình CC0 (`kit/characters/model_hand.js`, `kit/characters/model_foot.js`, từ Blender Human Base Meshes); bản SDF dựng thủ tục (`kit/characters/hand.js`, `kit/characters/foot.js`) giữ làm dự phòng và cho cảnh xa máy. Giọng lời bình của kit là Lars (tiếng Đức chuẩn), bản khô không vang (`kit/voice/README.md`).

## 6. Bố cục dọc

### 6.1 Bản gốc
- Điểm nhìn chính gần như luôn ở 42–52 %H, giữa hoặc lệch nhẹ (AA-006→012, AA-031, SP-051→055).
- Cảnh mặt cắt: trời 0–33 %H, khối mô 33–100 %H (SP-013). Cảnh bề mặt: chân trời 23–36 %H (SP-017, SP-048).
- Toàn thân: người cao 55–75 % khung (AA-015, BV-003).
- Vi phạm vùng an toàn Shorts: phụ đề ở 76–81 %H ở cả 4 video (AA-001, BV-020, SP-004, TI-018); đầu bị cắt ở mép trên (AA-045→051, BV-020); chân và chủ thể nhỏ rơi xuống 85–96 %H (BV-013, AA-014).
- Khoảng trống chết: địa cầu chỉ chiếm 29 % chiều cao (BV-075); nửa trên trống 3 s (SP-004).

### 6.2 Lưới của kit (đơn vị px trên khung 1080 × 1920)

| Vùng | y | Nội dung |
|---|---|---|
| Cấm trên | 0–288 (15 %) | Chỉ nền; không chữ, không mặt, không điểm tác động |
| Nhãn / tiêu đề | 300–640 | Thẻ nhãn, tiêu đề hook; tâm tiêu đề ≈ 27 %H |
| Chủ thể | 480–1180 | Điểm nhìn chính ở 760–900 (≈ 40–47 %H) |
| Phụ đề | 1190–1340 | Tâm ≈ 66 %H, tối đa 2 dòng |
| Đệm | 1340–1440 | Chỉ phần phụ của chủ thể |
| Cấm dưới | 1440–1920 (25 %) | Chỉ nền hoặc phần thân vật kéo dài; không hành động chính |

- Chữ nằm trong x 96–918; từ y 960 trở xuống không vượt x 918 để tránh cột nút bên phải. BDN để phụ đề dài lấn cột này (BDN new_29).
- Hành động quan trọng không diễn ở đáy khung. BDN để cú cắt chỉ ở 83–100 %H (BDN new_11).
- Chủ thể chiếm ít nhất 45 % chiều cao vùng chủ thể; không để quá 30 % khung trống mà không có lý do kể chuyện.
- Chừa đầu 4–8 %; nếu cắt người thì cắt ở cổ hoặc ngang ngực, không cắt ngang trán.

## 7. Cỡ cảnh và chuyển động camera

Bản gốc:
- Camera gần như không dừng; cảnh nối bằng chuyển động chứ ít cắt (SP 5–30 s là một cú máy; TI 0–8 s và 8–21 s mỗi đoạn một cú máy).
- Các nước đi lặp lại: push-in chậm vào chủ thể (SP-026→037, AA-018→022); orbit quanh vật nhỏ đang bay chậm (AA-006→012); crane lên top-down để so quy mô (BV-013→018); hạ máy xuyên bề mặt vào mặt cắt (SP 12,0–12,7 s); bay bám đầu một vật dẫn (BV-037→055); kéo lùi lộ quy mô (BV-072→075, TI-053→057).
- Góc máy ngang tầm mắt hoặc thấp, hiếm khi cao (AA).

Preset camera của kit (thiết kế cho tỉ lệ 9:16, fov dọc):

| Preset | Mô tả | Thời lượng | Ghi chú |
|---|---|---|---|
| `hook_snap` | Push-in gắt 10–15 % rồi chậm lại | 0,4 s + 3–5 s | Mở đầu (đã dùng tốt ở BDN bm_01) |
| `push_macro` | Từ cận tới macro, khoảng cách nội suy theo log | 4–6 s | Không đứng yên quá 4 s; BDN đứng 12 s (new_18→25) |
| `dive_through` | Hạ máy xuyên bề mặt vào mặt cắt | 0,6–0,9 s | Thay cho lật thẻ 3D nền đen của bản gốc (SP cut_01, AA-013) |
| `orbit_small` | Orbit 60–90° quanh vật nhỏ, thời gian chậm | 3–4 s | Chủ thể giữ ở 45 %H |
| `rise_topdown` | Crane lên nhìn thẳng xuống để so sánh | 2–3 s | Neo điểm đầu ở 55–70 %H |
| `follow_lead` | Bay bám một vật dẫn, vật dẫn luôn nét | 3–6 s | Cho hành trình, liệt kê |
| `pull_scale` | Kéo lùi lộ quy mô | 2–3 s | Chủ thể cuối chiếm ≥ 55 % chiều rộng |
| `drift` | Rung tay rất nhẹ ±0,5° | suốt phim | Tắt dần ở hai đầu để lặp vòng |

Chuyển cảnh được dùng: `dive_through`, match-cut theo hình dạng, whip cùng hướng chuyển động (4–8 frame), nháy tối 0,27 s (chữ ký của bản gốc: SP 4,94 s, AA 6,17 s, BV 8,98 s) nhưng nháy về màu phông tối thay vì đen hẳn. Không dùng lật thẻ 3D trên nền đen.

## 8. Nhịp

| Thông số | Bản gốc (đo) | Kit |
|---|---|---|
| Thời lượng | 29–39 s | 28–40 s |
| Lời thoại | 75–118 từ, 153–179 từ/phút | 75–100 từ, 155–165 từ/phút |
| Đoạn hình | 5–9 đoạn, trung bình 4,4–5,8 s | 5–8 đoạn, 2,5–6 s mỗi đoạn |
| Thẻ phụ đề | Đổi mỗi ≈ 0,8 s | 0,6–1,0 s mỗi thẻ |
| Chuyển cảnh đầu | Giây 5–8, trùng câu "But…" (4,97 / 6,04 / 6,21 / 8,01 s) | Giây 5–8, trùng câu xoay chiều, kèm đổi nhiệt độ màu |
| Cắt thẳng | Gần như không có (điểm scene cao nhất 0,19–0,27) | Chỉ khi liệt kê nhanh 0,5–0,7 s |
| Kết | Không lặp vòng; BV có 2,9 s đuôi đen | Khung cuối nối được với khung đầu; không đuôi đen |

Khung kể chuyện 5 nhịp: giả định "Nếu…" (0–3 s) → ngộ nhận (2–8 s) → xoay chiều (5–12 s) → chuỗi cơ chế hoặc leo thang (10–25 s) → kết bằng một kết quả hoặc so sánh quen thuộc (25 s trở đi).

Lưu ý về số liệu: con số "1 / 11 / 1 / 3 cắt cảnh" trong dữ liệu Gemini phụ thuộc ngưỡng dò và không phản ánh số shot thật. BV có 9 đoạn, 7 trên 11 điểm cắt tự động là phát hiện sai.

## 9. Chữ và nhãn

Bản gốc: chỉ có phụ đề cháy cứng, 1–4 từ mỗi thẻ, sans rất đậm (dáng giống Verdana/Tahoma Bold, chưa xác minh), trắng viền đen 3–4 px, tâm ở ≈ 78 %H, bật tắt tức thì, không tô từ khóa (AA-001, BV-020, SP-004, TI-018). Không có nhãn, mũi tên chú thích hay số liệu, kể cả ở cảnh so sánh khó đọc (TI-057). Báo cáo Gemini bỏ sót toàn bộ lớp phụ đề này.

Hệ chữ của kit:

| Thành phần | Quy cách |
|---|---|
| Font | Montserrat Black 900 / ExtraBold 800 (OFL, đủ dấu tiếng Việt, Đức, Bồ); nạp xong mới render |
| Đơn vị | `u = W / 1080`; mọi cỡ tính theo `u` để sắc ở 4K |
| Phụ đề | 2–3 từ, tối đa 18 ký tự mỗi thẻ; chữ 72–84u; trắng, viền `text.ink` 6–8u, bóng mềm; tâm 66 %H |
| Từ đang đọc | Phóng 1,06; từ chưa đọc mờ 72 % |
| Từ khóa | Đặt trong khối bo góc màu `accent.key` hoặc `accent.key2`, chữ `text.ink`, bật nảy 3–4 frame |
| Tiêu đề hook / kết | 84–96u, tâm 27 %H, một khối màu cho từ quan trọng; khi tiêu đề hiện thì phụ đề ẩn |
| Nhãn bám vật | Thẻ nhỏ + đường dẫn mảnh tới vật 3D; chữ ≥ 44u; tối đa 2 nhãn cùng lúc; nằm trong y 300–640 hoặc cạnh vật, không đè điểm tác động |
| Thẻ chương (tùy chọn, mặc định tắt) | Viên kính mờ, y ≥ 300. BDN đặt ở y 262 nên lấn vùng 15 % trên (BDN bm_01) |
| Số so sánh | Đếm lên theo thời gian, ví dụ "×10" ở cảnh quy mô |

Mọi chữ vẽ ở độ phân giải đầu ra và không chịu DOF hay grade. Biểu tượng dùng ảnh hoặc vector của kit; không dùng emoji hệ thống vì khác nhau giữa các máy.

## 10. Hiệu ứng đặc trưng

| Hiệu ứng | Ở bản gốc | Trong kit |
|---|---|---|
| Mặt cắt khối mô nối liền với bề mặt | SP-016, SP-026, SP-047 | Module mặt cắt có nắp nhiều lớp; mặt cắt chạy được theo thời gian |
| Lột lớp bằng mặt phẳng cắt | BV-026→029 (nắp phẳng một màu: BV-023, BV-028) | Mặt cắt lộ da – mỡ – cơ – xương, mép có viền sáng |
| Quét kiểu X-quang | Không có ở bản gốc; có ở BDN bm_04 | Dải quét phát sáng lộ cấu trúc ngầm |
| Biến dạng kèm đổi màu (sưng, lõm) | SP-021→025, SP-049→053 | Trường độ cao dùng chung CPU và GPU để vật khác ngồi đúng lên bề mặt |
| Sóng lực | AA-026→039 (vòng mảnh, loang bẩn) | 3–5 vòng dày có độ tắt dần, kèm mũi tên lực 3D |
| Mũi tên lực | SP-034→044 (phẳng, đè lên mạch) | Mũi tên 3D có vát cạnh, nhận ánh sáng cảnh, đặt ở khoảng trống |
| Hạt phát sáng | SP-026→044 | Hạt có seed, vị trí là hàm của thời gian |
| Thời gian chậm quanh vật bay | AA-006→012 | Preset `orbit_small` + vệt chuyển động |
| Vật dẫn có bóng thể hiện độ cao | BV-040→061 | Giữ; vật dẫn giữ đúng một màu |
| Nhân bản số lượng lớn | TI-005→009, TI-057 | Instancing có seed, có bộ đếm trên hình |
| So sánh quy mô bằng vật quen thuộc | BV-017, TI-057 | Giữ; thêm nhãn số |
| Tilt-shift sa bàn | BV-039→040 | Giữ, giới hạn vùng mờ |

## 11. Loại cảnh kit phải dựng được

1. Hook đời thường trên phông xanh (SP-001→010, AA-001→005).
2. Mặt cắt nhiều lớp (SP-011→015).
3. Bề mặt macro góc thấp có DOF (SP-017→025, SP-048→061).
4. Biến dạng và lực (SP-026→046, AA-023→039).
5. Hệ cơ quan tách khỏi cơ thể (BV-026→035).
6. So sánh quy mô nhìn từ trên (BV-013→018, TI-053→058).
7. Hành trình bám vật dẫn (BV-037→061).
8. Va chạm thời gian chậm (AA-006→012, AA-053→059).
9. Hệ hạt số lượng lớn và tích tụ (TI-008→042).
10. Môi trường nước (TI-017→042).
11. Toàn thân nhân vật có phản ứng (BV-063→070, TI-044→048).

## 12. Điểm yếu của bản gốc và cách kit làm tốt hơn (theo 5 tiêu chí nghiệm thu)

| Tiêu chí | Điểm yếu của bản gốc | Bằng chứng | Kit làm tốt hơn bằng |
|---|---|---|---|
| **1. Ánh sáng và bóng đổ** | Không có đèn viền; chủ thể lơ lửng vì thiếu bóng tiếp xúc | AA-014, BV-020 | Rig 3 đèn + môi trường; AO và bóng tiếp xúc bắt buộc |
| | Hướng key đổi giữa các cảnh | AA-015, AA-041, AA-059 | Key đặt theo hệ camera, khóa cho cả phim |
| | Đen bị nâng, highlight cháy, bloom nuốt chi tiết | AA-051, TI-017, TI-030, BV-042 | Tone map neutral, giới hạn highlight, bloom có ngưỡng |
| | Lửa và tia lửa không chiếu sáng lên vật | AA-001 | Đèn kicker ngắn đồng bộ với hiệu ứng |
| **2. Vật liệu** | Da như sáp, lộ đa giác | AA-019, SP-005, BV-020 | Shader da có tán xạ giả, bump 2 tỉ lệ, viền mịn |
| | Mọi lớp mô bóng như nhau | SP-013 | Thông số riêng từng lớp |
| | Mạch như nhựa, vỡ răng cưa khi gần | BV-030, SP-041 | Hai loại mạch, lớp ướt, mesh liền |
| | Mủ là chấm rời; mũi tên phẳng | SP-035, SP-037 | Khối chất lỏng liền; mũi tên 3D |
| | Texture thấp khi cận; vật liệu đổi giữa các cảnh | BV-023, BV-054, TI-055, SP-006 so với SP-057 | Vật liệu thủ tục không vỡ khi cận; một shader cho mọi cỡ cảnh |
| **3. Độ sạch bố cục dọc** | Phụ đề nằm trong vùng 25 % dưới | AA-001, BV-020, SP-004, TI-018 | Phụ đề tâm 66 %H |
| | Đầu bị cắt, chủ thể rơi vào vùng giao diện | AA-045→051, BV-013 | Lưới mục 6.2 + kiểm tra tự động vùng an toàn |
| | Khoảng trống chết, tiền cảnh mờ nuốt khung | BV-075, SP-004, TI-037 | Chủ thể ≥ 45 % vùng chủ thể; mờ tiền cảnh ≤ 25 % |
| **4. Chuyển động camera** | Blur quá tay làm mất hình | BV-013, BV-048→053, TI-003 | Blur 4–8 frame, vật dẫn luôn nét |
| | Lật thẻ 3D lộ nền đen | SP cut_01, AA-013, BV-019 | `dive_through`, match-cut |
| | 30 fps | ffprobe 4 video | 60 fps thật, camera nội suy đơn điệu không vọt lố |
| | Kết không lặp vòng, có đuôi đen | SP-061, BV 36,5–39,4 s | Khung cuối nối khung đầu |
| **5. Chữ và nhãn** | Viền mảnh, chìm trên nền sáng | BV-042, SP-042, TI-037 | Viền 6–8u + bóng; khối màu cho từ khóa |
| | Không tô từ khóa, không có hiệu ứng vào | cả 4 video | Karaoke theo từ, bật nảy |
| | Không có nhãn dù là video giải thích | TI-057, AA toàn video | Nhãn bám vật và số so sánh |

Mốc không được kém: dự án BDN. Theo chấm của subagent (leader chưa chấm lại), BDN hơn bản gốc rõ ở chữ (8 so với 1) nhưng thua ở ánh sáng (6 so với 8) và vật liệu macro (5 so với 8). Vì vậy kit phải vượt BDN ở chính hai mục đó: thêm AO, sửa da macro, mô viêm, mạch máu, đầu chỉ, và giữ độ sáng ở macro.

## 13. Điều chưa chắc

- Font phụ đề của bản gốc chỉ đoán theo dáng chữ.
- Kích thước vùng giao diện Shorts (15 % trên, 25 % dưới, cột phải) lấy theo yêu cầu của chủ dự án; chưa đo trên ứng dụng thật.
- Các điểm chấm BDN so với video gốc là của một subagent, chưa được chấm độc lập lần hai.
- Phần kỹ thuật (nền mã, chỗ phải đổi sang khung dọc) nằm ở `TECH_AUDIT.md`. Kit Minecraft đang đặt tâm phụ đề dọc ở y 1360 (70,8 %H); kit này dời lên ≈ 1267 (66 %H).
- Báo cáo chi tiết từng ảnh: chỉ `_analysis\ancient_armor\REPORT.md` được lưu thành file. Sáu báo cáo còn lại subagent trả về dạng văn bản trong phiên làm việc (trình chạy không cho subagent ghi file báo cáo); nội dung đã được gộp vào tài liệu này và `TECH_AUDIT.md`. Ảnh thu nhỏ, vùng cắt và dải chuyển cảnh của cả 4 video vẫn nằm trong `_analysis\`.
