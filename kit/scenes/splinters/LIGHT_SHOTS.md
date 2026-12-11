# LIGHT_SHOTS — 6 cảnh NHẸ video 02 "Splinters" (S03, S04, S05, S08, S12, S13)

Người dựng: Sonnet. Theo `KE_HOACH_CHI_TIET.md` mục 4 + `DUYET_TAI_SAN.md` (thắng khi khác). Mọi mốc đọc từ `BEATS` của `common.js` (không ghi cứng giây phim);
thế giới mặt cắt / ngón tay lấy từ `common.js` (`setupSection`, `createFinger`, `FINGER_CONFIG`, `plankMesh`). Cảnh KHÔNG vẽ chữ; chữ do lead khai ở `project.json`.

## 0. File

| Shot | File | `id` cảnh | duration mặc định |
|---|---|---|---|
| S03 `pinzette` | `light_pinzette.js` | `splinters_pinzette` | 1,71 |
| S04 `notfall` | `light_notfall.js` | `splinters_notfall` | 2,15 |
| S05 `alarm` | `light_alarm.js` | `splinters_alarm` | 2,41 |
| S08 `falsch` (hiển thị `nicht_nur`) | `light_falsch.js` | `splinters_falsch` | 2,51 |
| S12 `ziehen` | `light_ziehen.js` | `splinters_ziehen` | 1,82 |
| S13 `loop` | `light_loop.js` | `splinters_loop` | 2,80 |
| (dùng chung, không phải shot) | `light__shared.js` | — | nhíp phẳng (`makeTweezers`, `placeTweezers`), `phaseWarp`, `prepVessels` / `driveVessels`, `fixDupNames` |

Tên file khớp `tools/build_project.mjs` (`pick('light_pinzette.js')`…): lead không phải sửa gì ở bảng shot.

**Cú máy.** Mỗi cảnh có `config.camera` MẶC ĐỊNH là hàm theo kế hoạch (đích = anchor của cảnh, `subject` = `sec.subject`, nên tự theo khi lead đổi hình khối da).
`params.camera` (nếu `build_project.mjs` còn điền `CAMS` cho s03/s04/s05/s08) GHI ĐÈ cái mặc định: **khuyến nghị xoá bốn mục `CAMS.s03_pinzette / s04_notfall / s05_alarm / s08_falsch`** — `CAM_SUB` tuyệt đối `[0.1, 0.95, 0.3]` đã lỗi thời so với khối da mới (mặt da y ≈ 2,29) và thiếu `frameY` / cỡ ×1,0 của S03 (DUYET mục 7). S12 và S13 chưa có trong `CAMS`.

## 1. Mục timeline mẫu (dán vào `project.json`; `start` / `dur` do `build_project.mjs` ánh xạ theo giọng thật, bảng dưới là giọng mẫu)

```json
{ "id": "s03_pinzette", "scene": "../../kit/scenes/splinters/light_pinzette.js", "start": 3.08, "dur": 1.71, "params": { "t0": 3.08 } },
{ "id": "s04_notfall",  "scene": "../../kit/scenes/splinters/light_notfall.js",  "start": 4.79, "dur": 2.15, "params": { "t0": 4.79 },
  "transition": { "type": "dip", "dur": 0.27, "color": "#1F7FCC" } },
{ "id": "s05_alarm",    "scene": "../../kit/scenes/splinters/light_alarm.js",    "start": 6.94, "dur": 2.41, "params": { "t0": 6.94, "anchors": ["splinter_tip", "dermis_label"] } },
{ "id": "s08_falsch",   "scene": "../../kit/scenes/splinters/light_falsch.js",   "start": 15.39, "dur": 2.51, "params": { "t0": 15.39 } },
{ "id": "s12_ziehen",   "scene": "../../kit/scenes/splinters/light_ziehen.js",   "start": 30.08, "dur": 1.82, "params": { "t0": 30.08 } },
{ "id": "s13_loop",     "scene": "../../kit/scenes/splinters/light_loop.js",     "start": 32.40, "dur": 2.80, "params": { "t0": 32.40 } }
```
(Lưu ý `transition` dip về xanh góc phông `#1F7FCC` thuộc ranh S03 → S04 theo kế hoạch ghi ở S03 „Ra: dip"; `build_project.mjs` hiện đặt dip ở VÀO S04 — giữ như lead đã làm.)
`params.t0` bắt buộc (giờ phim của đầu shot). Tham số riêng (tuỳ chọn): xem từng mục dưới. Cảnh đọc `ctx.entry.dur` để dựng cú máy nên đổi `dur` là cú máy co theo.

## 2. Từng shot

### S03 `pinzette` — `light_pinzette.js` · câu 2 · fact: không
- Nhíp: hai má DẸT (DUYET mục 7) — rộng 0,05 u ở mũi → 0,16 u tại 1,0 u, dày 0,018 u, mũi cắt phẳng, thép `hard.steel` brushed, env × 2,6; dài 2,2 u. Mũi vào kẹp phần nhô của dằm (điểm kẹp 0,09 u trên mặt da dọc trục dằm).
- Mốc (đều tương đối `BEATS.snap`): hạ SN−0,90 → SN−0,20 (0,9 u ease out) · khép SN−0,20 → SN−0,05 (khe 0,16 → 0,075 = bề rộng dằm) · `snap`: `sec.stubRoot` bị kéo ra khỏi mô dọc trục, xoay 35° quanh điểm gãy, bay lên-phải khỏi khung (ẩn lúc SN+0,62) · da lõm thêm (`dent` ×2,1) rồi nảy lại xong SN+0,30 · nhíp khép hụt (khe → 0,03), trượt lên 0,25 u SN+0,05 → +0,55 · đĩa lỗ da 0,03 u hiện lúc gãy (DUYET mục 3).
- Điểm gãy: GIỮ như `common.js` (0,30 u DƯỚI mặt da) — nửa trên bị rút ra, đầu gãy nằm sâu 0,30 u (DUYET mục 3, bỏ „ngang mặt da").
- Cú máy mặc định: `rise_topdown` rút gọn, `target skin_entry`, from `{fill 0.36, elev 6, azim −9, frameY 700}` → to `{fill 0.36 (cỡ ×1,0), elev 22, azim −6}`, f/9.
- Chữ (lead): phụ đề „Keine *Pinzette*?" (`*Pinzette*` khoá vàng). Không nhãn / bộ đếm.
- Anchor trả ra: `skin_entry`, `splinter_top`.
- SFX gợi ý: `tick` kim loại tại `BEATS.snap − 0,15` (khép) và `+ 0,15`; `pop` nhỏ `BEATS.snap + 0,05` (da nảy).
- `params.pinzette` (tuỳ chọn): `{ length 2.2, grip 0.09, open 0.16, hold 0.075, closed 0.03 }`.

### S04 `notfall` — `light_notfall.js` · câu 3 · fact: không
- `sec.update` đặt viêm 0 → 2,5 tại `BEATS.notfall`. Riêng shot: mạch giãn (biên độ nhịp ×2 trong 0,6 s) + nhịp đập 1× → 2× (`phaseWarp(T, BEATS.notfall, 0,4)`), dùng chung với S05 nên liền mạch.
- Cú máy mặc định: `push_macro` fill 0,34 → 0,50, azim −9° → −4°, elev 11°, `target splinter_tip`, frameY 880, f/9.
- Chữ (lead): phụ đề „~Notfallprogramm~" (một từ, hồng); `alerts` „Notfall" y 390, `BEATS.notfall` → +1,30 s (nhịp 2,5 Hz). Không fact.
- Anchor: `splinter_tip`.
- SFX: `impact` trầm tại `BEATS.notfall`; nhịp tim hai tiếng tại `BEATS.notfall + 0,5`.

### S05 `alarm` — `light_alarm.js` · câu 4 · fact F03
- 3 vòng sóng `forceRing` màu `info` `#9FE6FF` (lõi `#E8FAFF`) từ `splinter_tip` tại `BEATS.alarm[0..2]`, mỗi vòng 0 → 0,6 u trong 0,9 s, nằm trên mặt cắt (z = mặt cắt + 0,05), CẮT theo ranh trung bì (không tràn lên biểu bì / ra ngoài khối) nhờ `bounds`. Đoạn mạch sáng +55 % (xanh nhạt) trong ≈ 0,6 s khi vòng quét qua (vá shader mạch: khoảng cách tới mũi dằm so với `radiusAt` thật của vòng). Mạch giãn / đập 2× nối tiếp S04.
- Cú máy mặc định: `orbit_small` azim −4° → +22°, fill 0,50 → 0,515, elev 11°, `target splinter_tip`, frameY 864, f/9.
- Chữ (lead): phụ đề „*Lederhaut* … Alarm"; nhãn „Lederhaut" (`key accentInfo`, `side left`) neo **`dermis_label`**, `BEATS.alarm[0] − 0,20` → hết shot − 0,15, fact F03.
  **`dermis_label` do chính `light_alarm.js` trả ra** (tip.x − 0,30, tip.y + 0,24, mặt cắt): điểm của `common.js` (x −0,62) rơi ra ngoài khung ở cỡ S05 → qa_safe trượt (x −258). Khai `params.anchors: ["splinter_tip","dermis_label"]`.
- SFX: `whoosh` ngắn × 3 đúng `BEATS.alarm`.
- `params.alarm` (tuỳ chọn): `{ radius 0.6, life 0.9, glow 0.55 }`.

### S08 `falsch` (tên hiển thị `nicht_nur`) — `light_falsch.js` · câu 6–7 · fact F07, F08
- Trước `BEATS.nichtNur`: mủ xỉn (glow 0,12 của `sec` + màu mủ ×0,62), exposure 0,92. Tại `nichtNur`: glow → 0,45 (`sec`), màu mủ → ×1,0 và exposure → 1,0 trong 0,3 s, bloom 0,35 → 0,45 (`ctx.postOverride`), vách buồng căng +6 % trong 0,12 s rồi về +3 %, 1 vòng sóng vàng `key` `#FDE047` từ đáy buồng (bám mặt cắt, cắt theo ranh trung bì), dằm giật 0,016 u (`splinterOut` của common). Thân mủ `markBloom` (bỏ qua nếu common đã đánh dấu).
- Cú máy mặc định: `orbit_small` azim +14° → −10° tới `nichtNur`, rồi `hook_snap` (+13 % trong 0,4 s); `target abscess`, frameY 900, f/9. **`subject` = hộp quanh ổ mủ `[0.62, 0.56, 0.3]`** (không phải `CAM_SUB`) để ổ mủ chiếm trung tâm mà đầu dằm còn trong y 288–1440. Mốc đổi shot đọc `BEATS.nichtNur − params.t0`.
- Chữ (lead): phụ đề „*Eiter* = Abfall?" (`BEATS.eiter` → hết câu 6); `titles` „Nicht *nur!*" y 520, `BEATS.nichtNur` → +0,90 s (phụ đề ẩn), fact F07 (+ F08). Không bộ đếm.
- Anchor: `abscess`, `splinter_tip`.
- SFX: im 0,2 s trước `nichtNur`; `impact` + `pop` đúng `BEATS.nichtNur`.
- `params.falsch` (tuỳ chọn): `{ ring (true), tense (0.06) }`.

### S12 `ziehen` — `light_ziehen.js` · câu 12–13 · fact: không (không thêm chữ y tế, F14)
- Nhíp (như S03) vào từ phải-trên: hạ `BEATS.grip − 0,20` → `−0,02` (xuất phát cách 1,1 u), khép kẹp chắc đầu dằm (khe 0,16 → 0,075) quanh `BEATS.grip`. Rút THÊM vào `splinterOut`: `sec.splinter.position += axis × extra(T)`, `extra` = 1,05 u (ease in-out) theo `BEATS.pull`, rồi tăng tốc ra khỏi khung tới 1,9 u (không sửa common). Dằm rút ra dài đúng phần còn lại sau gãy (0,44 u, DUYET mục 3). Mũi dằm mang giọt mủ 0,02 u (rơi tại `BEATS.pull[1] + 0,05`). Lỗ da (đĩa tối) khép 0,05 → 0 u từ `BEATS.pull[1] − 0,05` (0,4 s); `dent` giảm 50 % (giảm hết làm buồng mủ bị mặt cắt đè — xem mục 4). `sec.stub` luôn ẩn.
- Cú máy mặc định: `orbit_small` azim 0° → +8°, elev 38° → 33°, fill 0,55 → 0,57, `target skin_entry`, frameY 864, f/8. (Kế hoạch ghi azim +22° / fill 0,42: ở azim > 10° mép trái mặt da và mép dưới khối lọt vào khung — cấm 4 — nên thu azim và tăng fill.)
- Chữ (lead): phụ đề „*Einmal* ziehen." → „Alles *raus*.".
- Anchor: `skin_entry`.
- SFX: `tick` kim loại tại `BEATS.grip`; `drop` ướt tại `BEATS.pull[0] + 0,10`; `pop` nhẹ tại `BEATS.pull[1]`.
- `params.ziehen` (tuỳ chọn): `{ length 2.2, dirTail [0.55,0.8,0.25], end 1.9, h0 1.1, dentRelax 0.5 }`.

### S13 `loop` — `light_loop.js` · câu 14 · fact: không
- Ngón trỏ lành (`createFinger`, cm) quầng ửng 0; mảnh gỗ `plankMesh` 6 × 0,55 × 3 cm (kế hoạch 1,2 cm: hạ còn 0,55 để chỉ lộ một góc ≈ 180 px; bo `r 0.05`, 4 xơ dựng) trượt vào từ mép trái `BEATS.touch − 0,90` → `−0,10` (2,5 cm ease out); `BEATS.touch`: ngón nhích 2 mm về trái chạm gỗ, dằm MỌC RA từ điểm cắm (scale dọc trục quanh điểm cắm, 0,14 s, che bằng điểm chạm), mảnh gỗ rút ra `touch + 0,15` → `+0,70`, quầng ửng 0 → 1 (độ đục 0,55) `touch` → `+0,80`, ngón trở về đúng chỗ. 0,2 s cuối đứng yên đúng trạng thái khung 0 của S01 (dằm hiện, quầng 1, không gỗ trong khung).
- Cú máy mặc định (từ `FINGER_CAM`, nên tự theo khi lead đổi): `pull_scale` tới `BEATS.loop + 1,4`: fill 0,85 → `FINGER_CAM.fill`, azim 12° → `FINGER_CAM.azim`, elev `FINGER_CAM.elev`; rồi `drift` giữ đúng `FINGER_CAM`; `target dam_dau`, `focus 'target'`, f = `FINGER_CAM.fStop`.
- Anchor `dam_dau` ĐỨNG YÊN (máy không bám theo cú nhích 2 mm; không thì không thấy ngón nhích).
- `f.hand` đánh dấu `camIgnore` (máy macro đứng trong hộp bao lưới tay → qa_motion `trong_vat`).
- Chữ (lead): phụ đề „beim *nächsten* Splitter …".
- SFX: `whoosh` nhẹ tại `BEATS.loop`; `tick` gỗ tại `BEATS.touch` (cùng mẫu S01).
- `params.loop` (tuỳ chọn): `{ nudge 0.2 (cm), plank [6,0.55,3], slide 2.5, contact −0.98 }`.
- Khớp S01: khung cuối dùng đúng `createFinger` + `FINGER_CAM` + quầng `setFlush(1)`; kiểm sau khi S01 xong (ảnh `qa/final_t13.35.png` ↔ khung 0 của S01).

## 3. Thử riêng (dự án `projects\_splinters_light\`)

- `project.json` do `make_project.mjs` sinh (6 shot nối tiếp, `params.t0` = giờ phim thật, chữ khai theo giờ thử). `node projects/_splinters_light/make_project.mjs [--camera]` (`--camera` điền `params.camera` theo kế hoạch để thử cú máy ghi đè).
- Nháp: `node kit/tools/build.mjs _splinters_light --draft --no-audio --port 8945`; đủ cổng (tất định): `--port 8946`.
- Xem khung: `node projects/_splinters_light/snap.mjs --only s05_alarm --times 0.3,1.2 --full --nohud --port 8945 --tag s05` (bản chép của `tools/snap.mjs` trỏ tới dự án thử); `world.mjs` / `probe.mjs` in anchor thế giới / px.
- Khung kiểm (1080×1920, trong `projects\_splinters_light\qa\`): xem mục 5.

## 4. Cần từ common.js (đề xuất; tôi không sửa)

1. **qa_physics `DECL_INVALID`**: hai tuyến mồ hôi cùng tên `sweat_gland` → thêm `name` vào `SECTION_SPEC.sweat` (`sweat_gland_1/_2`). Tôi vá cục bộ bằng `fixDupNames` (đổi tên bản thứ hai) — bỏ được khi lead sửa.
2. **qa_physics `FLOATING foreign_splinter` (mọi shot mặt cắt, gap null)**: mục `physics()` của thân dằm khai `support: 'skin_dermis'`; đổi thành `'fixed'` (S12 `'none'` khi đang rút). `fixDupNames` đặt tạm.
3. **`INTERPENETRATION_RIGID splinter_stub ↔ foreign_splinter` (0,025 u ở vết gãy) và `INTERPENETRATION_SOFT abscess_wall ↔ skin_fat` (0,018 u)**: khai `allowOverlapWith` hai chiều / thêm `skin_fat`, `skin_dermis` cho vách. `fixDupNames` đặt tạm.
4. **`dermis_label` x −0,62** ra ngoài khung ở S05 (qa_safe): đổi thành (`splinter_tip.x − 0,30`, `splinter_tip.y + 0,24`) hoặc để mặc định của `light_alarm.js`.
5. **`createFinger`**: đánh dấu mọi mesh của `hand.group` `userData.camIgnore = true` (qa_motion `trong_vat`, áp cho S01 và S13); ngón nhoè mạnh (ảnh `zz_t0.50.png` cùng khung với `finger.js` của lead) — DUYET mục 1 đã chốt f/16, đợi lead.
6. **`markBloom` thân mủ** cho mọi shot có mủ (S08 chỉ tự đánh dấu khi common chưa làm).
7. **LỖI của khối da (không phải của cảnh nhẹ)**: từ T ≈ 9,2 s (`section.js` ở T 9,3, chụp được cả khi không có cảnh của tôi) hiện một ô ĐEN mờ mép ≈ 120 px ở góc trên-trái mặt cắt, cạnh đỉnh mạch bên trái (nghi giá trị NaN bị SSS/DOF nhoè thành ô vuông; không do shader mạch của S05 hay bloom vòng sóng — đã thử tắt cả hai). Sẽ rơi vào S05 cuối (khung `final_t6.10.png`) và S06. Lead kiểm tra vật mới bắt đầu quanh BEATS.rasen − 0,2.
8. **Mép khối (cấm 4)**: ở fill 0,50 (S04, S05) đáy khối hiện trong khung ở y ≈ 1490 (với khối mới: lớp cơ dày, đã giảm). Kiểm lại sau khi lead chốt `SECTION.layers`.

## 5. Khung kiểm (đã mở xem)

Thư mục `ROOT\projects\_splinters_light\qa\` (T = giây của dự án thử; mỗi shot có sheet `…_sheet.png` kèm các khung nguyên cỡ):
Tờ tổng: `final_sheet.png` (20 ô, chữ đã bật, dự án đầy đủ). Khung nguyên cỡ `final_t<T>.png` (T = giây dự án thử):

| Shot (bắt đầu T) | Khung kiểm | Sự kiện |
|---|---|---|
| S03 (0,00) | `final_t0.55.png` · `final_t1.00.png` · `final_t1.50.png` | nhíp hạ · kẹp / gãy (SN = 0,97) · nhíp trượt, lỗ 0,03 u, phần nhô đã bay |
| S04 (1,71) | `final_t1.80.png` · `final_t2.70.png` · `final_t3.75.png` | trước viêm · alerts „Notfall" (BEATS.notfall = T 2,52) · cuối |
| S05 (3,86) | `final_t4.00.png` · `final_t4.90.png` · `final_t6.10.png` | nhãn Lederhaut · vòng sóng 2 + mạch sáng · cuối |
| S08 (6,27) | `final_t6.40.png` · `final_t7.75.png` · `final_t8.00.png` · `final_t8.60.png` | xỉn · ngay trước nichtNur (7,83) · tiêu đề „Nicht *nur!*" + vòng vàng · cuối |
| S12 (8,78) | `final_t8.90.png` · `final_t9.10.png` · `final_t9.75.png` · `final_t10.40.png` | nhíp vào · kẹp (BEATS.grip = T 9,00) · rút (giọt mủ) · da sạch |
| S13 (10,60) | `final_t10.70.png` · `final_t12.30.png` · `final_t13.35.png` | MACRO ngón lành · chạm gỗ (touch = T 12,40) · khung cuối (đối chiếu khung 0 của S01) |

Tham chiếu `zz_t0.50.png`: `finger.js` của lead, cũ, trước khi sửa mục 1 DUYET (không phải shot của tôi).

**Cổng đã qua** (`build.mjs _splinters_light --no-audio --port 8946`, bản đủ, 804 khung, 08/12/2026): lint, qa_facts, qa_rhythm (cảnh báo nhịp thuộc về việc thử 6 shot cạnh nhau), qa_motion 0 lỗi, qa_physics 0 lỗi (17 cảnh báo `INTERSECT_UNMEASURED` / `DECL_NO_MESH` của khối da), **tất định 3/3 mốc trùng SHA-256** (2 tiến trình × 2 lần vẽ), PSNR màu ≥ 44,8 dB (1/4 khung), mờ tiền cảnh tối đa 6,6 %, vùng an toàn 0 lỗi (204 neo, 216 hộp chữ, 0 chồng). Video thử: `projects/_splinters_light/out/_splinters_light_1080x1920_60.mp4`. Chưa có `audio.json` (SFX chỉ là gợi ý ở trên).
