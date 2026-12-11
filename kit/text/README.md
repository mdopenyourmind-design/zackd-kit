# M4 — Chữ (phụ đề theo preset, tiêu đề hook, nhãn 3D, thẻ số liệu / so sánh / bước / cảnh báo, SRT)

Phiên bản `0.3.0` · plugin `text/text.js` · đặc tả: `_research/fonts_text/FONTS_TEXT_RESEARCH.md` (mục A.2, A.4, B.3–B.5, đã duyệt). Mọi chữ vẽ trên lớp Canvas 2D phần mềm của lõi (`hooks.addOverlay`, order 100, `willReadFrequently`), ở độ phân giải đầu ra, không chịu DOF / grade / chuyển cảnh. Mỗi khung là hàm thuần của t. Không DOM, không CSS animation.

## 1. Nạp và file

```json
"plugins": ["core/look.js", "text/text.js"]
```

| File | Nội dung |
|---|---|
| `text.js` | plugin `install(kit)`: đọc dữ liệu, chọn preset, dựng mô hình MỘT lần, bố cục theo t, vùng an toàn, cảnh báo, hộp chữ |
| `spacing.js` | khoảng trắng giữa từ theo mực (G = dấu cách của font, 0,25–0,30 em), xếp lại dòng khi từ phóng — dùng chung phụ đề + tiêu đề |
| `solver.js` | bộ xếp chỗ (thuần, tất định, chạy MỘT lần lúc dựng) + hình học dùng chung với `kit/tools/qa_safe.mjs` (khoảng hở hình chữ nhật / đoạn thẳng dày) |
| `presets.js` | `PRESETS` (3 preset phụ đề + `classic`), `GRAPHICS` (bộ chữ đồ họa), lò xo giải tích `spring(dt, ω, ζ)`, `resolvePreset`, `deepMerge` |
| `graphics.js` | tiêu đề hook (1 dòng / 2 tầng, đếm số), thẻ số liệu, thẻ so sánh đôi, viên bước, thẻ cảnh báo; `fmtNum` kiểu Đức |
| `fonts.js` | sổ font: nạp file một lần, đăng ký nhiều `FontFace` (mỗi biến thể trục một tên họ); `checkFonts` đo thật |
| `captions.js` | dữ liệu thuần (chạy cả node): tách từ, đánh dấu từ khóa, chia mốc, `voice.json`, gom thẻ, `toSRT`, `upperDE`, `germanIssues` |
| `labels.js` | chọn chỗ đặt nhãn (thuần, tất định) + vẽ thẻ / dây / chấm neo |
| `make_srt.mjs` | `node kit/text/make_srt.mjs <dự án> [--cards] [--max-line 42] [--out f.srt]` |
| `fonts/` | 9 họ font mới + Montserrat, mỗi họ kèm `OFL.txt` (Inter: `LICENSE.txt`) và `SOURCE.txt` |

## 2. Preset phụ đề

Chọn ở project.json: `"text": { "preset": "science_pro_de" }` (không khai = `science_pro_de`). Ghi đè từng thông số (trộn sâu): `"style": { "y": 1240, "shadow": { "dxU": 3 } }` hoặc `"preset": { "name": "kinetic_impact_de", "sizeU": 80 }`. Một cảnh / mục timeline đổi preset riêng: `config.text.preset` của cảnh hoặc `"params": { "text": { "preset": "sliding_pill_clean" } }` — áp cho mọi phụ đề bắt đầu khi cảnh đó đang hiện (kể cả phụ đề khai ở project.json). Khuyến nghị: một video một preset.

| | `science_pro_de` (mặc định) | `sliding_pill_clean` | `kinetic_impact_de` (thử nghiệm) | `classic` (0.1) |
|---|---|---|---|---|
| Font | Archivo 900, wdth 92 → 75 | Rubik 850 | Roboto Flex 800, wdth 95 → 75, YTLC 535, opsz 48 | Montserrat 900 |
| Cỡ / sàn | 78u / 64u | 76u / 62u | 78u / 64u | 78u / 60u |
| Tâm | (507, 1267) | (507, 1250) | (507, 1267) | (507, 1267) |
| Giãn chữ | −0,5u | −0,8u | 0 | 0 |
| Viền / bóng | viền mực 7u + bóng cứng (+4u, +6u) không blur | thanh nền `rgba(11,18,32,.78)` bo 22u + bóng mềm; viền chữ 3u | viền 7,5u + bóng cứng (+5u, +8u) | viền 7u + bóng mềm blur 16u |
| Từ chờ đọc | alpha 0,72 | alpha 0,80 | alpha 0,68 + GRAD −40 | alpha 0,72 |
| Từ đang đọc | phóng lò xo 1 → 1,07 (ω 42, ζ 0,68) | viên highlight trượt (x, w) 90 ms easeOutQuint; trong viên màu đặc chữ đảo sang mực | GRAD +150 + nhấc 4u, bề rộng KHÔNG đổi | phóng 1,06 bậc 3 |
| `*từ*` / `~từ~` | khối vàng / hồng bo 17u, xoay −1,2°, chữ mực, viền 3u, bật lò xo 0,84 → ~1,04 → 1 | viên đổi sang vàng / hồng, chữ mực | lõi chữ vàng `#FDE047` / đỏ lực `#FF4D4D`, bật 1,10 → 1 | khối vàng / hồng |
| Thẻ vào | 83 ms: scale 0,94 → 1, dy +10u, easeOutCubic | 100 ms: alpha + dy +8u, easeOutQuart | 67 ms lò xo 0,90 → ~1,02 → 1 | như science |
| Thẻ / ký tự | 2–3 từ, ≤ 20 ký tự, ≥ 0,30 s | ≤ 18 ký tự | ≤ 20 ký tự, ≥ 0,28 s | ≤ 18 ký tự |
| Từ ghép dài | co wdth (thẻ nhiều từ tới 84, từ đơn tới 75) → U+00AD → hạ cỡ | không có wdth: co cỡ tới 70u (thẻ nhiều từ) → U+00AD → hạ cỡ | co wdth (tới 83 / 75) → U+00AD → hạ cỡ | co cỡ |

Thêm cho `kinetic_impact_de`: câu có `"impact": true` rung tắt dần `dx = 8u·e^(−25·dt)·sin(90·dt)` tại từ khóa đầu của thẻ (dùng 1–2 lần / video, câu "Aber…" hoặc cú va chạm).

**Khoảng trắng giữa từ (sửa 12/2026, `spacing.js`, áp cho MỌI preset + tiêu đề hook):** khoảng người xem thấy là khoảng giữa hai mép MỰC
(viền chữ, bóng cứng, mép khối từ khóa), không phải giữa hai hộp advance. Lỗi cũ: khoảng cố định 0,3 em (23 px ở 78 px) giữa hai hộp advance,
mà viền 7u + 7u + bóng cứng 4u đã ăn 18 px → còn ≈ 5 px, từ đang phóng 1,07 ăn nốt → "EineRieseninsel?". Nay: khoảng mực G = bề rộng
dấu cách thật của font đang dùng (`measureText(' ')`, có letterSpacing), kẹp 0,25–0,30 em; khoảng giữa hai hộp advance = phần mực thừa
bên phải từ trước (viền + bóng / mép khối + xoay) + G + phần mực thừa bên trái từ sau (preset pill: viền + ¼ đệm viên highlight).
Từ phóng lò xo / khối bật / chữ màu bật → **xếp lại dòng mỗi khung** theo bề rộng đã phóng (tỉ lệ kẹp ≥ 1, dòng không giật vào khi khối
bật từ 0,84) → G không đổi khi từ đang phóng; chỗ dành cho phóng (`marginOf`) tính tổng hai nhóm liền nhau cùng phóng. Nhiều từ trong
một nhóm (khối `*a b*`) và U+202F cũng tính theo mực. Kiểu `color` (kinetic) không gộp từ cùng khóa thành một chuỗi viền nữa (mỗi từ
một nhóm). Đo thật (`kit/scenes/_texttest3/make_spacing.mjs` → `spacing_before_after.png`, `spacing_report.json`): khoảng mực
20–26 px = 0,26–0,33 em ở 78 px (trước: ≈ 0–5 px), tiêu đề "Was passiert *danach*?" 24 / 24 px = 0,26 em ở 92 px.

Cách chọn cỡ (MỘT lần lúc dựng, không tính lại theo khung): thử wdth từ lớn xuống nhỏ ở cỡ chuẩn; thẻ vừa khi bề rộng chữ + ≥ 25 % chỗ cho phóng / bật. Thiếu chỗ cho đủ biên độ thì giảm biên độ nhấn của riêng thẻ đó (`peakK`) thay vì hạ cỡ. Hết wdth mới hạ cỡ (và báo nếu dưới sàn). Bù sớm hình so với tiếng: `options.lead` (giây), mặc định **1 khung (1/60 s)** — áp cho thẻ và từ đang đọc.

## 3. Dữ liệu

Ở `project.json` mốc theo t TOÀN PHIM; trong `config.text` của cảnh / `params.text` của mục timeline mốc theo **tLocal** (tự đổi theo timeline; `params.text` trộn đè lên `config.text`).

```json
"text": {
  "preset": "science_pro_de",
  "style": { },
  "voice": "voice.json",
  "captions": [
    ["Der *Fremdkörper* bleibt stecken.", 5.05, 6.6],
    { "text": "Lực *xuyên thấu* mạnh gấp đôi", "t0": 6.65, "t1": 8.9 },
    { "t0": 9, "t1": 10.2, "impact": true, "words": [ { "w": "Aber", "t0": 9, "t1": 9.3 }, { "w": "Delle", "t0": 9.3, "t1": 10.2, "key": "accentKey2" } ] }
  ],
  "titles":   [ { "kicker": "Was passiert bei einer", "text": "*Entzündung*?", "t0": 0.1, "t1": 1.6 },
                { "text": "*×{n}* Druck", "count": [1, 10], "t0": 20.0, "t1": 21.4 } ],
  "labels":   [ { "text": "Blutgefäß", "anchor": "gefaess", "t0": 1.8, "t1": 3.2, "key": "accentKey2" } ],
  "counters": [ { "label": "Körpertemperatur", "from": 36.6, "to": 37.5, "dec": 1, "unit": "°C", "t0": 3.3, "t1": 4.5 } ],
  "compare":  [ { "t0": 4.6, "t1": 6.0, "left": { "label": "Haar", "value": 70, "unit": "µm" },
                  "right": { "label": "Holzsplitter", "value": 950, "unit": "µm", "note": "×13" } } ],
  "steps":    [ { "t0": 1.7, "t1": 6.0, "prefix": "Schritt", "items": [ { "t": 1.7, "text": "Eindringen" }, { "t": 3.0, "text": "Entzündung" }, { "t": 4.6, "text": "Abstoßung" } ] } ],
  "alerts":   [ { "text": "Kritischer Druck", "t0": 2.3, "t1": 3.3 } ],
  "options":  { "lead": 0.0167, "hideCaptionsDuringTitle": true, "maxCPS": 17, "srt": "phrases" }
}
```

**Câu phụ đề** — `[text, t0, t1]`; `{ text, t0, t1, keys?, impact? }`; `{ t0, t1, words:[{ w, t0?, t1?, key? }] }` (từ thiếu mốc → chia theo số ký tự). `*từ*` → `accentKey` (vàng: cơ chế, số), `~từ~` → `accentKey2` (hồng: đau, viêm); bao được nhiều từ liền. `"split": false` = giữ một thẻ. **voice.json**: `{ sentences:[{ text, start, end, words?:[{ word, start, end }] }] }` (cả `segments`, mảng trần, `t0/t1`, ms).

**Kiểu dữ liệu đồ họa** (đều có `t0`, `t1`; tùy chọn `style` ghi đè thông số trong `GRAPHICS`):

| Khóa | Trường | Mặc định / ghi chú |
|---|---|---|
| `titles` | `text` (có `*…*`, `{n}`), `kicker?` (dòng nhỏ phía trên), `upper?` (viết hoa kiểu Đức), `count?: [a, b]`, `countDur?`, `dec?`, `y?`, `size?`, `hideCaptions?` | Bricolage 800 opsz 96, 92u (1 dòng, ≤ 2 dòng; có `kicker` → 2 tầng 60u viền 10 px tổng + 96u, khoảng hở mực hai tầng ≥ 14u), wdth 95 → 75 rồi mới co (sàn 68u), tâm (540, 490) kẹp trong 300–640, viền 8u + bóng cứng (+5u, +7u), từ khóa trong hộp xoay −1,5°. Thẻ đếm đo theo chuỗi rộng nhất của hai đầu, số vẽ giữa ô cố định. Câu hỏi cuối video: dùng lại `titles` |
| `counters` | `label?`, `from?` (0), `to` / `value`, `dec?`, `unit?`, `x?`, `y?`, `dur?` (0,8 s), `danger?` (≥ ngưỡng → đỏ lực), `key?` | số Space Grotesk 700 tnum 96u vàng, đơn vị 52u `#9FE6FF` cách số ≥ 0,18 em (U+202F), nhãn phụ Archivo 700 wdth 88 38u; đệm 28u, khung `rgba(11,18,32,.88)` bo 22u, rộng ≥ 360u, (540, 460). Bề rộng đo theo giá trị lớn nhất, số căn phải nên đơn vị đứng yên |
| `compare` | `left`, `right`: `{ label, value, unit?, note?, from?, dec?, key? }`, `count?` (true), `x?: [300, 780]`, `y?` (460) | hai thẻ cùng bề rộng (≤ 408u, tự co chữ nếu dài + cảnh báo); thẻ phải vào trễ 180 ms kèm bật lò xo 0,90 → 1,05 → 1; giá trị đếm từ `from` (0) |
| `steps` | `items: [{ t, text }]` (hoặc chuỗi), `prefix?` ("Schritt"), `total?`, `upper?` (true), `y?` (340) | viên dẹt cao 56u, Archivo 800 wdth 84 34u giãn +1,5u, IN HOA kiểu Đức ("ABSTOẞUNG"); bề rộng theo bước dài nhất (khung không nháy); đổi bước: chữ trượt dọc 18u trong 100 ms; thanh tiến trình 4u vàng ở đáy |
| `alerts` | `text`, `upper?` (true), `y?` (390), `pulseHz?` (2,5) | Archivo 900 wdth 88 50u, nền `rgba(127,29,29,.92)`, viền `#FF4D4D` 3u nhịp cos; tam giác ⚠ vẽ bằng path (không emoji). `pulseHz` > 3 → hạ về 3 + cảnh báo (WCAG 2.3.1) |

**Nhãn** — `{ text, anchor: [x,y,z] | "tên neo", scene?, t0, t1, side?, key?: "accentKey"|"accentKey2"|"accentInfo", size?, at?: [x, y] }`: Archivo 700 wdth 88 46u (sàn 44u), thẻ `rgba(11,18,32,.90)` bo 14u, cao 66u, vạch trái 6u, dây trắng 3u viền mực, chấm neo r 9u; vào 3 pha chấm (0–100 ms) → dây (30–160 ms) → thẻ (80–180 ms). Tối đa 2 nhãn cùng lúc; chỗ đặt do bộ xếp chỗ chọn (mục 3b). `side` là ưu tiên (bộ xếp chỗ được đổi phía khi phía đó làm chồng / bắt chéo dây). `config.text.subjects`, `config.text.avoid` như 0.1. Mọi hộp vẫn qua kiểm vùng an toàn (dời / co + cảnh báo).

## 3b. Chống chồng chữ: bộ xếp chỗ (0.3, bắt buộc)

Chạy MỘT lần lúc dựng (tất định), không tính lại theo khung. Tắt (chỉ để thử cổng QA): `"text": { "layout": false }` hoặc `?textLayout=0`.

1. **Phần tử**: mỗi thẻ phụ đề, hook, nhãn (thẻ + chấm neo + DÂY DẪN), thẻ số, so sánh, viên bước, cảnh báo. Khoảng hiện gồm pha vào / ra. Hình bao = hợp các hộp MỰC THẬT của từng khung trong đời phần tử (viền, bóng cứng, xoay, phóng lò xo, số đếm lớn nhất); nhãn: quỹ đạo neo lấy mẫu mỗi 0,05 s → mỗi mẫu một đoạn dây (dày 6 px) + chấm neo.
2. **Xung đột**: hai phần tử trùng thời gian mà hình (lề 20 px) chạm nhau; hoặc hook đang hiện (mọi thứ khác phải ẩn); hoặc viên bước gặp cảnh báo; hoặc vượt **ngân sách chú ý: tối đa 3 phần tử chữ cùng lúc, kể cả phụ đề**.
3. **Ưu tiên**: hook > phụ đề > cảnh báo > thẻ số / so sánh > nhãn > viên bước (hook và phụ đề cố định, không bao giờ bị dời).
4. **Giải, theo thứ tự**: (a) dời — đồ họa dời dọc trong dải 300–640 (bước 8 px, gần chỗ gốc trước); nhãn đổi hàng (372 / 470 / 568 / 335 / 607) và phía (trái / phải / trên neo), xếp theo dây ngắn nhất, dây không cắt dây khác, không xuyên thẻ khác, ít đi qua chủ thể; (b) co 95 / 90 % (không dưới sàn cỡ); (a') quay lui một bậc: dời phần tử cùng loại đã đặt trước để cả hai có chỗ; (c) lùi lúc hiện tới khi phần tử kia đi hẳn nếu còn ≥ 0,6 s — riêng viên bước thì TỰ ẨN (mờ 100 ms) rồi hiện lại, các khoảng ẩn cách nhau < 0,5 s được nối; (d) bỏ + `KIT.textWarnings` mức `error`.
5. **Dây dẫn và dải phụ đề**: neo nằm dưới mép trên dải phụ đề − 24 px (dải y ≈ 1190–1340) → dây được rút tới đó và ẩn chấm neo, không bao giờ kéo xuyên phụ đề.
6. Kết quả: `KIT.text.plan` (`{ id, kind, pres, key, deferredTo, masks }`), `KIT.text.elements`, cảnh báo `doi_` / `lui_` / `an_` / `bo_`.

**Cổng QA** (`kit/tools/qa_safe.mjs`, thoát mã 6 khi trượt): lấy mẫu mỗi 0,25 s + dày quanh lúc vào / ra của từng phần tử (khung đầu, +2, +5, +10; 10 / 5 / 2 / 1 khung trước lúc ra).
- `TEXT_OVERLAP`: hai hộp khác phần tử (kể cả dây kiểu `leader` = đoạn thẳng dày 6 px, chấm neo) giao nhau hoặc cách < 12 px → LỖI, in cặp, thời điểm, khung, hình chữ nhật giao.
- `hộp khai sai`: điểm ảnh chữ thật (alpha lớp 2D > 24) nằm ngoài mọi hộp khai báo quá 4 px mà sát (≤ 24 px) một hộp → LỖI. Cụm điểm ảnh ở xa mọi hộp = overlay chưa khai báo → cảnh báo (vẫn kiểm vùng an toàn và chồng).
- `KIT.textBoxesAt(t)` khai: `{ id, text, kind, group, x, y, w, h }`; dây: `{ kind: 'leader', group, x1, y1, x2, y2, lw }`; chấm: `{ kind: 'dot', group }`. Hai hộp cùng `group` không bị so với nhau.
- Thử cổng bắt lỗi: `node kit/tools/qa_safe.mjs <dự án> --text-layout off`.

## 4. Quy tắc tiếng Đức (đã cài)

- KHÔNG tự viết hoa phụ đề (giữ hoa–thường: danh từ viết hoa là tín hiệu đọc; IN HOA rộng thêm 15–22 %). IN HOA chỉ ở `steps`, `alerts` (mặc định) và `titles` khi `upper: true`.
- `upperDE(s)` (captions.js): ß → ẞ (U+1E9E) TRƯỚC `toUpperCase`; giữ µ (U+00B5 — `toUpperCase` biến thành chữ Hy Lạp Μ) và phần đơn vị đứng sau U+202F / U+00A0.
- Tách từ bằng `/[ \t\r\n]+/` (không dùng `\s`): `"50 %"` viết với U+202F / U+00A0 là MỘT token, không bao giờ rơi "%" sang thẻ khác. Từ ghép ngắt ở U+00AD (gạch mềm) gần giữa nhất, giữ "-" ở nửa đầu (`Entzündungs-` + `reaktion`).
- Cảnh báo (`KIT.textWarnings`, `{ key, msg, t }`, không trùng): thẻ > 17 ký tự/giây (`options.maxCPS`); số và đơn vị viết liền (`50%`, `37,5°C`, `120µm`) hoặc cách bằng dấu cách thường; ngoặc kép thẳng `"` (hoặc ngoặc đóng kiểu Anh `”`) thay cho „…“. Tắt: `options.germanChecks: false`.
- U+202F trong phụ đề và thẻ số được VẼ rộng ≥ 0,18 em (tách chuỗi tại U+202F, đặt khoảng = max(bề rộng thật, 0,18 · cỡ)) để "37,5 °C" không trông như viết liền.
- Số trong thẻ đếm / so sánh / tiêu đề đếm: dấu phẩy thập phân, nhóm nghìn bằng U+202F khi ≥ 10 000, dấu trừ U+2212.

## 5. Font và vai trò (`kit/text/fonts/`, đều OFL 1.1 trừ Inter — OFL trong `LICENSE.txt`)

Chốt 0.3: mặc định chỉ 3 họ — **Archivo** (phụ đề + mọi chữ giao diện), **Bricolage Grotesque** (hook / câu hỏi cuối), **Space Grotesk** (chỉ con số). Rubik / Roboto Flex chỉ dùng trong 2 preset phụ; các họ khác nằm trong thư mục, không preset nào dùng mặc định.


| Họ (file) | Tên họ trong Canvas | Vai trò |
|---|---|---|
| Archivo `[wdth,wght]` | `KitArchivo_w92` … `_w75` (900, bước 1); `KitArchivoL_w88` (700), `KitArchivoM_w84` (800) | phụ đề `science_pro_de`; cảnh báo (900 `_w88`); nhãn bám điểm + nhãn phụ thẻ số / so sánh (700 wdth 88); viên bước + ghi chú so sánh (800 wdth 84) |
| Roboto Flex `[GRAD,opsz,slnt,wdth,wght]` | `KitRobotoFlex_w{95,91,87,83,79,75}_{g0,g150,gm40}` (800, YTLC 535, opsz 48) | chỉ preset phụ `kinetic_impact_de` (THỬ NGHIỆM) |
| Rubik `[wght]` | `KitRubik` (300–900) | chỉ preset phụ `sliding_pill_clean` |
| Bricolage Grotesque `[opsz,wdth,wght]` | `KitBricolage_w{95,90,85,80,75}` (800, opsz 96) | tiêu đề hook / câu hỏi cuối |
| Space Grotesk `[wght]` | `KitSpaceGrotesk`, `KitSpaceGroteskT` (+ tnum) | CHỈ con số lớn + đơn vị trong thẻ số / so sánh |
| Montserrat Black / ExtraBold | `KitMontserrat` | preset `classic` |
| Big Shoulders Display, Outfit, Inter (`KitInter`, `KitInterT`), IBM Plex Sans (`KitPlex_w90`, `_w75`) | nạp khi gọi `loadFamily(tên)` | dự phòng (bộ phối 2 / 3), mẫu chữ |

Chỉ nạp họ của preset có mặt trong dự án (đọc `text.preset`, `params.text.preset`, `config.text.preset` của cảnh) + Bricolage, Space Grotesk, Archivo (900 + 700 / 800). Mẫu: `kit/scenes/_texttest2/fonts_specimen.png`.

## 6. Trục biến thiên trong Canvas 2D (đã kiểm)

`ctx.font` không nhận `font-variation-settings`. M4 tải mỗi file MỘT lần (ArrayBuffer) rồi đăng ký nhiều `FontFace` dưới tên họ riêng, descriptor đơn trị: `weight: '900'`, `stretch: '92%'` (Chrome áp thành trục wght / wdth) và `variationSettings: "'GRAD' 150, 'YTLC' 535, 'opsz' 48"` cho trục không có descriptor CSS; tnum bằng `featureSettings: '"tnum" 1'`. Kiểm bằng `measureText` trong Chrome headless (ANGLE D3D11), "Entzündungsreaktion" 78 px:

| Biến thể | Đo | Bảng A.2 (fontTools) |
|---|---:|---:|
| Archivo 900 wdth 100 | 899,6 | 900,4 |
| Archivo 900 wdth 92 | 835,2 | — |
| Archivo 900 wdth 75 | 697,7 | 698,2 (lệch 0,1 %) |
| Roboto Flex 900 wdth 100 / 75 (không YTLC/opsz) | 828,3 / 750,1 | 828,8 / 750,8 |
| Roboto Flex 800 wdth 95 GRAD 0 / +150 / −40 | 763,7 cả ba (lượng mực +5,3 % / −1,3 %) | — |
| Bricolage 800 wdth 100 / 75 (opsz tự động) | 766,9 / 565,6 | 767,7 / 566,5 |
| Montserrat Black / Rubik 900 | 921,4 / 908,6 | 921,4 / 908,9 |

YTLC 535 + opsz 48: chiều cao x tăng 36 → 39 px (đo `actualBoundingBoxAscent` của "x"). Space Grotesk tnum: "1" / "7" / "0" từ 32,5 / 39,9 / 46,7 px thành 44,6 px cả ba. Lúc nạp, `checkFonts` đo lại và ghi `KIT.text.fontCheck`; lệch > 2 % hoặc wdth / GRAD không có tác dụng → cảnh báo.

## 7. API trong trang

- `await KIT.textBoxesAt(t)` → `[{ id, text, x, y, w, h }]` px đầu ra, gồm phụ đề, tiêu đề, nhãn, thẻ số, so sánh, bước, cảnh báo.
- `KIT.textWarnings`, `KIT.text.cards | labels | titles | graphics | fontCheck | families | presets`, `KIT.text.srt({ mode, maxLine })`.
- Mã khác: `import { createText, loadFonts } from 'text/text.js'`, `import { PRESETS, spring } from 'text/presets.js'`, `import { loadFamily } from 'text/fonts.js'`, `import { upperDE, germanIssues, toSRT } from 'text/captions.js'`.

## 8. Tự kiểm

- `projects/_texttest2` + `kit/scenes/_texttest2`: 3 cảnh × 6 s, mỗi cảnh một preset (qua `params.text.preset`), cùng lời Đức có mốc từng từ ("Entzündungsreaktion", "Blutgefäße", "37,5 °C", "120 µm", "50 %", `*…*`, `~…~`), hook 2 tầng, 2 nhãn, viên bước, cảnh báo, thẻ đếm, thẻ so sánh. `node kit/tools/build.mjs _texttest2 --port 8901`.
- Ảnh: `node kit/scenes/_texttest2/make_sheets.mjs --port 8901 [--crops thư_mục]` → `presets_sheet.png` (3 preset × hook / giữa câu có từ khóa / thẻ số liệu), `fonts_specimen.png`.
- `projects/_texttest3` + `kit/scenes/_texttest3`: 7 ca cố ý gây chồng (2 nhãn neo sát · neo trong dải phụ đề · cảnh báo + bước + thẻ số · hook trùng phụ đề / thẻ số · 2 thẻ so sánh + nhãn · neo chuyển động quét qua thẻ · dây hai nhãn bắt chéo). Bật bộ xếp chỗ: build qua qa_safe 0 lỗi; tắt (`--text-layout off`): qa_safe bắt từng ca. Ảnh: `node kit/scenes/_texttest3/make_overlap.mjs --port 8901` → `overlap_before_after.png` (trên tắt, dưới bật).
- Khoảng trắng giữa từ: `node kit/scenes/_texttest3/make_spacing.mjs --port 8960` (trước = khung MP4 cũ đã lưu trong `spacing_before/`, sau = vẽ lại; đo khoảng mực); hồi quy bộ xếp chỗ không ghi vào `projects/`: `node kit/scenes/_texttest3/check_layout.mjs --port 8960` (hộp chữ nhật chồng / cách < 12 px, ra ngoài y 288–1440, cảnh báo mức error).
- `make_sheets.mjs` cũng ghi 3 khung nguyên cỡ của preset mặc định: `full_science_hook.png`, `full_science_keyword.png`, `full_science_counter.png`.
- Dự án cũ `projects/_texttest` (không khai preset → `science_pro_de`) vẫn dựng qua mọi cổng.

## 9. Giới hạn đã biết

- Lời thử của `_texttest2` cố ý nhanh (≈ 2,6 từ/giây) nên có cảnh báo > 17 ký tự/giây ở thẻ ngắn "Bei der", "weiten sich" và từ ghép một mình — cảnh báo đúng, không phải lỗi module.
- Rubik (sliding_pill_clean) không có trục wdth: "Entzündungsreaktion" một mình phải hạ cỡ còn ≈ 65u (trên sàn 62u). Muốn giữ 76u: chèn U+00AD (`Entzündungs­reaktion`).
- `build --only <cảnh>`: chữ khai ở project.json vẫn theo t toàn phim (khai trong `config.text` của cảnh để nháp từng cảnh).
- SRT `--cards` gom theo số ký tự (node không đo bề rộng); mặc định SRT theo câu.
- Bộ xếp chỗ tham lam theo ưu tiên + quay lui MỘT bậc: có thể bỏ một phần tử mà người sắp tay vẫn xếp được (luôn có cảnh báo `bo_…` mức error). Không tự dời hook / phụ đề.
- Nhãn chỉ đặt trong dải 300–640 (không còn kiểu "cạnh vật" chạy theo neo của 0.2).
- Hộp khai báo của thẻ nhãn / thanh pill / bóng mềm được nới theo bóng (vài px) → hộp hơi rộng hơn mực thật; cổng chỉ bắt trường hợp hộp NHỎ hơn chữ.

## 10. Để sau (chưa làm)

- Chữ nằm SAU vật 3D (depth occlusion bằng `depthTexture`, mã mẫu B.4 đoạn 4).
- Chữ SDF trong không gian 3D (troika / MSDF — không nội suy được font biến thiên, cần file tĩnh).
- Emoji / biểu tượng kèm từ (chỉ biểu tượng vector của kit nếu làm).
- Phụ đề 2 dòng; karaoke quét màu; thẻ chương.
