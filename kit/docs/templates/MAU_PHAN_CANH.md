# MẪU PHÂN CẢNH (một dòng = một ý hình)

> Chép vào `projects/<tên>/PHAN_CANH.md`. Mỗi dòng là một ý hình, không phải một câu thoại.
> Mọi tên dưới đây (preset camera, loại fx, loại chữ, loại cảnh) lấy từ file thật của kit. Không tự đặt tên mới; cần thứ chưa có thì ghi `CHƯA CÓ: <mô tả>` để leader giao module.
> Bảng này là bản thiết kế. Dữ liệu chạy nằm trong `projects/<tên>/project.json` (timeline, `params.camera`, `params.text`, `params.fx`).

---

## 1. Bảng phân cảnh

| # | Thời gian | Lời đọc (DE) | Hình cụ thể | Loại cảnh kit | Preset camera | Chữ trên hình (loại: nội dung) | fx | Sự kiện âm thanh | Mã fact | Năng lượng 1–5 | Vai nhịp |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 01 | 0:00.0–0:02.0 | … | … | §11-… · `<id cảnh>` | `hook_snap` | titles: … | — | … | — | 5 | hook ★ KHUNG BÌA |
| 02 | 0:02.0–0:0… | … | … | | | | | | F__ | | |
| … | | | | | | | | | | | |

Luật chung:
- Tối đa 3 phần tử chữ cùng lúc trên hình (đếm cả phụ đề).
- Hình cụ thể: vật gì, ở đâu, làm gì, nhìn từ đâu. Tránh chữ chung chung như "mô tả cơ chế".
- Đoạn hình 2,5–6 s. Chuyển cảnh đầu ở giây 5–8. Cắt thẳng chỉ khi liệt kê nhanh 0,5–0,7 s (STYLE_BIBLE §8).
- Chủ thể nằm trong dải y 480–1180; chữ không vào y < 288 hay y > 1440; nửa dưới chữ không vượt x 918 (cổng `qa_safe`).

## 2. Giá trị được phép cho từng cột

### Loại cảnh kit
Ghi cả số loại theo STYLE_BIBLE §11 và id cảnh trong `kit/scenes/`.

| Số §11 | Loại | Cảnh có sẵn để dựa vào |
|---|---|---|
| 1 | Hook đời thường trên phông xanh | `_template` (khung trống) |
| 2 | Mặt cắt nhiều lớp | `anatomy_block` (M9) |
| 3 | Bề mặt macro góc thấp có DOF | cảnh thử `_looktest`, `_hardtest` |
| 4 | Biến dạng và lực | cảnh thử `_softtest`, `_fxtest`, `_phystest` |
| 5 | Hệ cơ quan tách khỏi cơ thể | `anatomy_block` (một phần) — chưa có cảnh riêng |
| 6 | So sánh quy mô nhìn từ trên | chưa có cảnh riêng (dùng `compare` của M4 + preset `rise_topdown`) |
| 7 | Hành trình bám vật dẫn | chưa có cảnh riêng (preset `dive_through`, `follow_lead`) |
| 8 | Va chạm thời gian chậm | cảnh thử `_fxtest` (fx `impact`) |
| 9 | Hệ hạt số lượng lớn và tích tụ | fx `particles` / `dust` / `debris` / `flow`; chưa có cảnh riêng |
| 10 | Môi trường nước | cảnh thử `_liquidtest` |
| 11 | Toàn thân nhân vật có phản ứng | `character_stage` (M10) |

Cảnh tên bắt đầu bằng `_` là cảnh thử của module. Dựa vào để học cách dùng, không đưa thẳng vào phim.

### Preset camera (`kit/camera/presets.js`)
`hook_snap` · `push_macro` · `dive_through` (cần khóa `through`) · `orbit_small` · `rise_topdown` · `follow_lead` · `pull_scale` · `drift` · `custom`.
Một shot có nhiều cú máy: `params.camera = { "shots": [ { "t0", "t1", "preset", "cut" } ] }` (xem `kit/camera/README.md`). Mỗi shot một chuyển động chính.

### Chữ trên hình (`kit/text/README.md`, M4)
Loại: `captions` · `titles` · `labels` · `counters` · `compare` · `steps` · `alerts`.
Preset: `science_pro_de` · `sliding_pill_clean` · `kinetic_impact_de` · `classic`.
Ghi theo dạng `loại: nội dung`, ví dụ `counters: Körpertemperatur 37 → 39,2 °C`.
Phần tử có số thì thêm trường `"fact": "F03"` trong project.json (qa_facts đọc trường này; M4 bỏ qua).

### fx (`kit/fx/index.js`, `FX_TYPES`)
`forceRing` · `shockwave` · `forceArrow` · `arrowPair` · `torqueArrow` · `sparks` · `particles` · `dust` · `debris` · `flow` · `radial` · `bubbles` · `xray` · `trail` · `impact`.
Dữ liệu: `params.fx = [ { "type": "…", … } ]` (xem `kit/fx/README.md`).

### Sự kiện âm thanh
Module âm thanh M15 (`kit/audio/`) đang được agent khác viết, chưa chốt. Bản hiện tại đọc `projects/<tên>/audio.json`, mục `events: [ { "t", "type", "material" } ]`; danh sách `type` nằm trong `SFX_TABLE` của `kit/audio/sfx.mjs`. Kiểm lại tên khi M15 báo xong. Trong bảng này ghi bằng lời: `va chạm gỗ`, `whoosh`, `tick đếm số`…

### Mã fact
Mã `Fxx` trong `projects/<tên>/facts.json` (mẫu `kit/docs/templates/facts.example.json`). Chỉ fact `verified` có nguồn mới được lên hình. `illustrative` được lên hình nhưng không được nói như số đo thật.

### Năng lượng (1–5) và vai nhịp
- 1 tĩnh, giải thích · 3 có chuyển động rõ · 5 va chạm / hook.
- Vai nhịp: `hook` · `ngộ nhận` · `xoay chiều` · `cơ chế` · `leo thang` · `payoff` · `loop-back`.
- Không để ba dòng liền nhau cùng năng lượng và cùng độ dài (qa_rhythm báo "ba shot bằng nhau").

## 3. Kiểm bảng trước khi dựng

- [ ] Mọi preset, loại chữ, loại fx có trong danh sách trên.
- [ ] Mỗi dòng ≤ 3 phần tử chữ cùng lúc.
- [ ] Mọi số trên hình có mã fact.
- [ ] Có đúng một dòng `★ KHUNG BÌA`.
- [ ] (Tuỳ chọn, không phải cổng từ 2026-12-08) Sau khi có project.json có thể chạy `node kit/tools/qa_rhythm.mjs <tên>` và `node kit/tools/qa_facts.mjs <tên>` để tham khảo.

---

Nguồn ý tưởng (đã viết lại):
- D:\kit\KURZGESAGT STYLE\10_KICH_BAN\templates\MAU_B_PHAN_CANH.md — bảng cảnh dạng dữ liệu, cột năng lượng và vai nhịp.
- D:\kit\BUILD BASE\08_research\R8a_cinematic_grammar.md — mỗi shot một chuyển động chính.
- `STYLE_BIBLE.md` §6, §8, §11; `kit/camera/presets.js`; `kit/fx/index.js`; `kit/text/README.md`; `kit/audio/sfx.mjs` của kit này.
