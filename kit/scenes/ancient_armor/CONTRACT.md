# CONTRACT — cảnh của video 04 "Ancient Armor" (giai đoạn 2: dựng shot)

Lead (Opus) giữ `common.js`, `CONTRACT.md`, `assets/`, `tools/`, `_tam*.js`. Người dựng shot (Opus / Sonnet) **chỉ** viết file shot của mình, đúng tên:
`s01_schnitt.js` (S01), `s02_frage.js` (S02 + S03), `s04_kette.js`, `s05_wucht.js` (S05 + S06), `s07_beschuss.js` (S07 + S08), `s09_flug.js` (S09 + S10),
`s11_flaeche.js`, `s12_riss.js`, `s13_kette2.js`, `s14_loop.js` (S14a, GIÁ) và `s14b_loop.js` (S14b, MẶT CẮT). `tools/build_project.mjs` tự nhận file khi có
(chưa có thì dùng cảnh tạm `_tam_<sân khấu>.js`). Thứ tự ưu tiên: CONTRACT này (mục 4) › `KE_HOACH_CHI_TIET.md` › `DAO_DIEN_HINH.md`; mục 4 dưới đây
ghi các chỗ lead đã lệch kế hoạch có lý do.

> **LUẬT MỘT NGUỒN.** Mọi tài sản dùng chung CHỈ lấy từ `common.js` (đạn, giáp, manocanh, vệt lực, mặt cắt, thước, mảnh, áo xích, kiếm, búa, bi chì,
> hai nòng, vạch tốc độ, vòng tiết diện, thẻ số, nhãn hai dòng, khói/chớp, tia lửa, rung). Cấm dựng lại hay chép code từ common.js sang file shot.
> Thiếu gì → mục "Cần từ common.js" trong báo cáo nháp, lead gom một lần. **`common.js` ĐÓNG BĂNG từ 08/12/2026 (lead tự duyệt ảnh tài sản theo quy trình mới — `videos/04_ancient_armor/04_qa/tai_san/DANH_SACH.md`)** — đổi một ký tự là
> MỌI shot chụp lại. Biến thể → truyền THAM SỐ (mọi hàm nhận object tuỳ chọn) hoặc thêm vật RIÊNG của shot (fx của kit) trong file shot. Không sửa module kit.

## 1. Khung một file shot

```js
// s05_wucht.js (S05 + S06 cùng file: build_project gán params.t0 khác nhau; nhánh theo ctx.entry.id hoặc so T với BEATS.s06)
import * as THREE from 'three';
import { BEATS, LOOK, filmT, ss, warp, shakeAt, sparksAt, loadFacts, guardScene, createStandStage, createHammer, holdShot, camPose, STAND_CAM } from './common.js';
import { createForceRing } from '../../fx/forcefield.js';            // fx của kit dùng thẳng (không qua common)
export const id = 'aa_wucht';
export const duration = 2.5;                                          // chỉ mặc định; project.json quyết dur
const camera = (ctx) => ({ subject: { center: [-2, -4, 0], size: [30, 42, 38] }, analyticAnchors: true,
  shots: [ /* t0/t1 = giây CỤC BỘ: BEATS.x − ctx.params.t0; from/to dùng camPose(...) để đúng px/cm */ ] });
export const config = { ...LOOK('stand'), camera, physics: (ctx) => ctx.state.st?.physics([...], [...]) };
export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx);
  s.st = await createStandStage(ctx, { era: 'blank15' });             // manocanh + giáp + vệt lực (tự thêm vào cảnh)
  s.hm = await createHammer(ctx); ctx.scene.add(s.hm.group);
  guardScene(ctx);                                                    // BẮT BUỘC, cuối setup (chặn NaN → ô đen qua DOF/bloom)
}
export function update(t, ctx) { const s = ctx.state, T = filmT(ctx, t); /* mọi thứ là hàm thuần của T (hoặc τ = warp(...)(T)) */ shakeAt(ctx.camera, T, [{ t0: BEATS.stumpfe, amp: 0.25 }]); }
export function anchors(t, ctx) { return ctx.state.st.anchors(); }    // tên ổn định, hệ thế giới (nhãn bám theo tên — mục 3)
export function overlay(g, t, ctx) { /* thẻ số / nhãn 2 dòng: card.draw(g, filmT(ctx, t), ctx) */ }
export function textBoxes(t, ctx) { return []; /* card.boxes(filmT(ctx, t), ctx) */ }
```
- **Giờ phim:** `T = filmT(ctx, t)`. Mốc chỉ đọc từ `BEATS` (không ghi cứng giây phim). Ranh shot: `SHOT_BOUNDS`. Thời gian ảo: `const tau = warp([[t0, τ0], [t1, τ1, 'sine'], …])(T)`.
- **Không** `Math.random` / `Date.now` / `performance.now` (cổng lint, kể cả trong chuỗi). Ngẫu nhiên: `H(seed, i, j)`. Không cộng dồn qua khung.
- **Cú máy** khai trong `config.camera` (hàm `(ctx) => …` dùng `ctx.params.t0`); dùng `dist` qua `camPose(CAM, { px })` để ra đúng px/cm (px/mm) của kế hoạch.
  Không đặt camera trong `update` — riêng rung `shakeAt(ctx.camera, T, [...])` (amp ≤ 0,3°, 13 Hz, attack 0,05) gọi trong `update`.
  S01 khung 0, đầu S12, khung cuối S14b: đúng `MACRO_CAM` (`holdShot(MACRO_CAM, { t0, t1 })`), không giữ số riêng. S02 cuối, S14a: `STAND_CAM`.
- **Look** cấp module → mỗi file shot đúng một `LOOK(kind)`: `'section'` (S01, S12, S14b) · `'stand'` (S02/S03, S05/S06, S11, S14a) · `'dark'` (S07/S08, rim 3,0)
  · `'mail'` (S04, S13: AO 0,7, key cao 50°) · `'flight'` (S09/S10). Exposure 1,10; khung tối hơn 0,48 (cận giáp sẫm, xích): `LOOK('dark', { look: { exposure: 1.2 } })`.
- **Chữ:** phụ đề / nhãn kit / tiêu đề do lead khai ở `project.json` (build_project.mjs). Shot chỉ vẽ `createStatCard` (S09, S10, S11) và `createNote`
  (S12) qua `overlay` + `textBoxes`. Nhãn kit bám anchor theo TÊN (mục 3) — shot phải xuất đúng tên neo đó.
- **Vật lý:** `config.physics` = `stage.physics(objects, relations)` (đã có `metersPerUnit` đúng sân khấu và `resting_on` giáp/xích ↔ manocanh). Khai thêm
  `intentional_embed` có `timeWindow` cho: (đạn, tấm thép S12 — `secStage.physics(tWin)` có sẵn), (mỏ búa, giáp S06), (bi chì, giáp S08), (đạn, miếng xích S13), (kiếm, áo xích S04).
- **Bộ đệm shot:** sửa file shot → chỉ shot đó (và shot cùng file) chụp lại. Import bằng chuỗi cố định `./common.js`.
- Cổng mạng video 04: lead 8961 (dự phòng 8963), Sonnet 8962 / 8964 (đừng dùng 8951 — bản 4K video 03). Nháp một shot:
  `node kit/tools/build.mjs ancient_armor --draft --only s05_platte --port 8962`. Sau khi có file shot: `node kit/scenes/ancient_armor/tools/build_project.mjs` (từ ROOT).
  Ảnh tài sản / ảnh thử: `node kit/scenes/ancient_armor/tools/assets.mjs --only A03 --port 8962`. Xong thì tắt Chrome / node.

**Nộp bản nháp cho chủ dự án (quyết định 08/12/2026):** khi đủ 14 shot, bản 1080 nộp chủ dự án tự xem phải XEM ĐƯỢC NHƯ BẢN THẬT — có giọng + SFX
(`audio.json`) và phụ đề đúng: build KHÔNG dùng `--draft` (`--draft` bỏ tiếng và chỉ chụp 1/4 khung): `node kit/tools/build.mjs ancient_armor --port 8961`
→ `out/ancient_armor_1080x1920_60_audio.mp4` + `ancient_armor.de.srt`. Chủ dự án liệt kê lỗi → sửa → mới xuất 4K (`--scale 2`).

## 2. Mốc (`BEATS`, giọng thật 37,981 s, giây phim) — bảng đầy đủ + nguồn từng mốc trong `common.js`

Ranh 14 shot (`SHOT_BOUNDS`): S01 0–1,23 · S02 1,23–3,34 · S03 3,34–6,51 · S04 6,51–8,56 · S05 8,56–11,05 · S06 11,05–13,76 · S07 13,76–16,78 ·
S08 16,78–18,88 · S09 18,88–23,13 · S10 23,13–26,42 · S11 26,42–28,60 · S12 28,60–32,32 · S13 32,32–34,15 · S14 34,15–37,98 (a 34,15–36,59; b 36,34–T, hoà 0,25 s).
Mốc sự kiện: stahl 0,60 · kugel 2,87 · ja 4,21 · **genau 4,95** · denkfehler 5,75 · schwerthiebe 7,70 · stumpfe 9,64 · flaeche 10,63 · punkt 12,25 · gibt 12,78 ·
jahrhundert 14,35 · beschuss 16,18 · delle 16,90 · keinLoch 17,42 · bestanden 18,13 · parabellum 20,33 · trifft 20,79 · kmh 22,17 · fuenfhundert 23,64 ·
vierundsechzig 24,80 · acht 27,03 · reisst 29,82 (S12.tC 29,57, S12.tR 29,82) · splitter 30,74 · kettenhemd 32,59 · keine 33,445 · gegen 35,30 · alles 36,56 · T 37,98.

**Chỗ phải chú ý khi dựng (theo giọng thật, kế hoạch dùng giọng mẫu cũ):**
- S03: „Ja" 4,21 nhưng „Genau" 4,95 (lặng 0,44 s). Giữ mốc theo từ: đạn lao `ja − 0,12`, nảy tới `ja + 0,26` rồi đứng; tua ngược bắt đầu ở `genau − 0,35`
  (4,60) tới `denkfehler` (5,75) — tức đoạn đứng dài hơn kế hoạch, KHÔNG nén hành động.
- S04 ngắn 2,05 s (kế hoạch 2,17): cắt phần giữ cuối; kiếm vẫn chạm đúng `schwerthiebe` (7,70 — whisper ghi 7,91 là trễ).
- S08 ngắn 2,10 s (kế hoạch 2,52, −17 %): giữ `delle` / `keinLoch` / `bestanden`, rút đoạn giữ + drift sau 18,4.
- S06: `punkt − s06` = 1,20 s đúng ràng buộc tối thiểu — vệt lực co từ `doch` (11,235) tới `punkt − 0,10`.
- S12: `s13 − reisst` = 2,50 ≥ 1,9 — đủ chỗ cho cả 4 pha + drift.

## 3. Tài sản (`common.js`) — tên, tham số, neo

| Hàm | Trả về / tham số chính | Neo / đơn vị | Phóng to |
|---|---|---|---|
| `createSectionStage(ctx, { shards, gauge })` | `{ section, bullet, gauge, shards, set({ k, tipX, mushroom, spin, gaugeK, gaugeAlpha, tau }), anchors(), physics(tWin), subject }` | mm; neo `bullet_tip`, `bullet_base`, `bullet_center`, `plate_front`, `plate_back`, `cut_face` | thật (×1) |
| `createSection(ctx)` | `setTear(k, { tipX, m })`, `frontX(k)`, `backX(k)`, `holeR()`, `stats()`, `setReflect(base, tip, r)` | tấm ở GỐC THẾ GIỚI, đừng dời (phản chiếu đạn tính theo đó) | ×1 |
| `createGauge(ctx, { y = 8 })` | `set(k 0..1 khép, alpha)`, `at = { x0, x1, y }` — **shot xuất neo `gauge` = (x0+x1)/2, y, 0.3** cho nhãn „≈ 2 mm" | mm | ×1 |
| `createShards(ctx, { tR, tS })` | `update(τ)`, `count(τ)`, `countBig(τ)`; 46 nêm dẹt (14 lớn 3–5 mm) + 30 bụi | mm | ×1 |
| `createBullet(ctx, { scale, origin: 'tip'\|'center'\|'base', unit: 'mm'\|'cm' })` | `setSpin(rad)`, `setMushroom(m)`, `setDir(v)`, `length()`, `tipWorld()`, `anchors()`, `makeTrail(ctx, posOfT, { pxPerUnit })` | trục +x | **×4 ở GIÁ** (`{ scale: 4, unit: 'cm' }` → 6,2 cm); ×1 ở MẶT CẮT, BAY, S13 |
| `bulletRadiusAt(d, m)` | bán kính đạn ở d mm sau mũi (để vật bám biên dạng đạn) | mm | — |
| `createStandStage(ctx, { era: 'blank15'\|'spaet16'\|null, mail, footprint })` | `{ bust, cuirass, footprint, mail, standBullet(cam, [x, y]), anchors(), physics(objects, relations) }` | cm; neo `hit`, `hit_n` | — |
| `createCuirass(ctx, { era })` | `group`, `hit`, `hitN`, `setDent(i, { depth, sigma, pit: { depth, sigma }, k, center, ring })`, `setSmear(k)`, `dentDepthAt(p)`, `surfacePoint(θ, y)`, `anchors()` | cm; θ dương = phía +z (phía máy ở azim âm); `cuirassPoint(θ, y, era)` / `cuirassNormal` | — |
| `createBust(ctx)` | `group`, `mount` (gắn giáp/xích vào đây để lắc cùng), `setSway(độ, 'z'\|'x')` quanh (0; −125; 0), `surface(θ, y, off)`, `normal(θ, y)` | cm | — |
| `createFootprint(ctx, cuirass)` | `set({ R, mix, alpha })` (tự bám vết lõm), `state()` | cm; R búa 1,75→13 · mỏ 0,6 · đạn 0,45 | — |
| `createMail(ctx, { shape: 'bust'\|'swatch', bust })` | `update(τ)`, `setWave({ center \| path:[p0,p1], t0, t1, amp, speed, decay, freq })`, `setHole({ center, t0, dir })`, `setSwing(độ)`, `count`, `ringPx(pxPerCm)` | cm; swatch: gốc nhóm ở (0;0;0), mép trên y +19, lỗ ở `center` thế giới | — |
| `createSword(ctx)` | `{ group, blade, tip, length }` gốc = chắn tay, lưỡi +y | cm | — |
| `createHammer(ctx)` | `{ group, face, beak, headCenter }` mặt đập +x, mỏ −x, gai +y, cán −y (S06: xoay 180° quanh trục cán) | cm | — |
| `createLeadBall(ctx)` | `{ group, mesh, radius, setSplat(s) }` (+x cục bộ = hướng bay; đĩa Ø 6,6 dày 0,9 khi s = 1) | cm | **×3** (Ø 3,7) |
| `createOldBarrel(ctx)` | `{ group, muzzle, radius }` miệng ở gốc, trục +x, 14 cm cuối | cm | **×3** (Ø ngoài 6,6) |
| `createMuzzle(ctx)` | `{ group, muzzle }` Ø 14 / lòng 9,1, dài 40, miệng ở gốc | mm | ×1 |
| `createFlightStage(ctx, { muzzle, lines, ring })` | `{ bullet (gốc = TÂM), muzzle, lines, area, anchors(), physics() }` | mm | ×1 |
| `createSpeedLines(ctx)` | `update(T, { t0, boostAt, boost = 1.6 })` | mm | — |
| `createAreaRing(ctx)` | `set({ ring, disc, discX })` (đặt sẵn ở chỗ to nhất khi dùng FlightStage) | mm | — |
| `createMuzzleBlast(ctx, { at, dir, t0, unit, smoke, sparks })` | `{ object3D, update(τ) }` chớp 2 khung #FFE9A8 + tia lửa + khói `dust` #D8DCE0 ≤ 0,5 | — | — |
| `sparksAt(ctx, o)` · `shakeAt(camera, T, events)` · `warp(keys)` | tia lửa mặt trước (≤ 40, 0,12–0,35 s) · rung ≤ 0,3° · τ(t) | — | — |
| `createStatCard(facts, { … dec, group })` | như createKmCounter video 03 + `dec` (dấu phẩy) + nghìn có chấm từ 1.000; số Archivo 800 tnum | lớp 2D | — |
| `createNote({ lines:[a, b], box:[x0,y0,x1,y1], key, t0, t1 })` | nhãn thẻ 1–2 dòng kiểu kit (S12 „Simulation, 2-mm-Stahl" / „dickere Platten des 16. Jh. waren stärker", F11) | lớp 2D | — |
| `MACRO_CAM`, `STAND_CAM`, `RISS_END_CAM`, `FLIGHT_CAM`, `camPose`, `holdShot`, `distForPx`, `camProject`, `camUnproject` | hằng số cú máy + toán chiếu y như M5 (không drift) | — | — |
| `LOOK`, `STRIPS`, `UNIT`, `physicsConfig`, `guardScene`, `nanGuard`, `HIDDEN`, `loadFacts`, `factValue`, `factRange`, `fmtDE(n, dec)` | | | |

**Neo bắt buộc theo tên (nhãn kit trong project.json bám vào):** S01 `gauge`, `plate_front` · S03 `hit` · S07 `armor_top` (mép trên-trái giáp: `cuirass.surfacePoint(-60, 14)` qua
`group.localToWorld`) · S08 `hit` · S12 `gauge` · S13 `hole`. Neo phải nằm trong khung an toàn khi nhãn hiện (cổng qa_safe kiểm `anchors()`); điểm ra ngoài khung
(bi chì đang ở ngoài, đạn chưa vào) đặt trong hàm riêng cho fx, không trả qua `anchors()`.

**Toạ độ đã đo trên ảnh duyệt (`videos/04_ancient_armor/04_qa/tai_san/_bao_cao.json`):**
- MACRO_CAM: mũi đạn (661, 841), mặt trước thép x 800 ở y 840, dải thép 800–880, Ø đạn 360 px (y 660–1020) — bề dày : Ø = 80 : 360 = 2 : 9.
- STAND_CAM (blank15 và spaet16 trùng): `hit` = **(505, 746)** (kế hoạch ước (560, 800) — lệch vì v 0,57 = y +2,4 cm); giáp x 405–850, y 495–1180;
  đạn ×4 `standBullet()` mũi (300, 810), đáy (201, 841), dài 100 px. Nòng cổ: miệng ở (190, 800) khi đặt `camUnproject(STAND_CAM, 190, 800, độ sâu hit)`.
- 44 px/cm, azim −28, elev 10, `hit` ở (540, 800) (ảnh A05a/A06b). 20 px/cm azim −40: vệt R 13 rộng ≈ 390 px ngang × 430 px dọc (mặt cong co ngắn — tiêu chí S05 „≥ 480 px" cần R lớn hơn hoặc azim nhỏ hơn).
- Mắt xích trên khung: 24 px/cm nhỏ nhất 22,2 px (trung vị 24,8); 48 px/cm nhỏ nhất 40,4; swatch 64 px/cm nhỏ nhất 55,8.
- BAY 36 px/mm azim −12: đạn x 241–799 (558 px), Ø 324 px. Trước-bên azim +58, 30 px/mm: tâm đạn (540, 900).

## 4. Lệch so với kế hoạch (lead quyết, có lý do, đã tự duyệt bằng ảnh tài sản)

1. **Xé cánh hoa:** bản lề cánh r **6,5 mm** (kế hoạch 10,2), cánh dài 6,5 → **5,0** (vật liệu mất ở tâm 0 → 1,5), gập ~95° + đầu cánh cuộn ra 45°. Với 10,2 + 75° lỗ
   còn Ø ≈ 18 mm (gấp đôi đạn), trái điều „lỗ mở theo biên dạng đạn + 0,3 mm" và ảnh thử đọc thành lỗ đột có gờ, không thấy cánh. Cánh mở THEO ĐẠN khi truyền
   `tipX` (phủ lên mũi lúc xuyên, ôm thân + 0,3 mm, mở hết khi mũi qua đầu cánh 3 mm) → hình theo kịp bảng `x mũi` của S12. `k = 2` mà đạn còn trong lỗ thì cánh vẫn ôm.
2. **Mặt trước tấm (tại tâm) ở x = 2,4 khi k = 1** → mũi đạn 2,38 (dùng `section.frontX(k) − 0,02` cho k ≤ 1), không phải 2,2.
3. **Bán kính cong ogive của đạn 12,49** (kế hoạch 9) để mũi dài đúng 9,0 mm và tổng 15,5 mm; rãnh xoắn sâu 0,05 nhưng pháp tuyến nghiêng ×2,5 để thấy ở 36 px/mm.
4. **DOF:** `unitScale` của MẶT CẮT / BAY = 0,004 (không phải 0,001): DOF macro thật ở 9 cm, f/8 mờ ~70 px → đạn nhoè hẳn. Giữ fStop 8 danh nghĩa.
5. **Khoét nách** là rãnh chữ U (đáy y 4, nửa rộng 8) thay vòng tròn tâm y 12 (vòng tròn đó nằm hẳn dưới mép trên y 17 → thành lỗ kín, không phải khoét).
6. **Lưới giáp 321 × 233** (≥ 220 × 160) để hố nhọn σ 0,35 không thành mặt khối. Hố nhọn tối 60 % + nhám (không loé trắng như lỗ); vệt chì phủ cả đáy 35 % → đáy không đen.
7. **Xích màu `#6A747F`** (phương án dự phòng của kế hoạch S13) — `#7F8994` trên phông xanh ngả xanh nhạt, thiếu tương phản. ≈ 5.700 mắt ở `bust` (kế hoạch ước 11–12 nghìn;
   đúng vùng θ ±110°, y −24…+20 với bước 0,86 × 0,43), 3.115 mắt ở `swatch`.
8. **Thẻ:** số Archivo 800 tnum (bài học video 03), không Space Grotesk. Thẻ có footer cao 227 px → tâm y ≥ 402 để mép trên ≥ 288 (S09: y 405). S10 dùng 2 `createStatCard`
   (`compare` của kit không tách mốc hai thẻ): `{ x: 292 | 722, y: 450, minW: 400, scale: 0.9, group: 'karten_s10' }` → hộp x 110–475 và 560–902.
9. **S14 = 2 mục timeline** (a GIÁ `s14_loop.js`, b MẶT CẮT `s14b_loop.js`, hoà 0,25 s từ `alles − 0,22`) vì look/đơn vị cấp module.
10. **θ của cú chém S04:** kế hoạch ghi chạm ở θ −30°, nhưng θ âm là phía −z (khuất máy ở azim −30 → −22). Dùng **θ +30°** (phía máy). Đường chém đi xuống-phải trên khung.
11. `facts.json` của dự án: F10 thêm `source_url` của F08 (phép tính 500/64) để `qa_facts` không chặn; leader nên ghi tương tự vào `01_kich_ban/facts.json`.

## 4b. Kit cần bổ sung (ghi lại, không sửa kit)
- Lưới mắt xích 4-trong-1, mảnh kim loại dẹt cho `particles` (hạt `rock` đọc thành sỏi), khói nòng, thẻ số có header/footer + dấu phẩy thập phân (đã làm cấp cảnh).
- Phản chiếu gần (SSR / planar) — phản chiếu đạn trên tấm thép đang làm giả bằng tia phản xạ ↔ khối đạn giải tích trong shader cảnh.
- `compare` tách mốc hai thẻ; thẻ `counters` dùng font số không nứt „1"; nhãn kit nhiều dòng.
- Nhạc đổi mood theo đoạn; SFX loại xé kim loại, xích leng keng, gió đạn; make_srt giữ „–" „…".
- Kênh rung máy cộng sau M5 (`config.camera.shake`) thay cho `applyShake` trong `update`.

## 5. Cảnh tạm `_tam.js` (+ `_tam_<sân khấu>.js` mang look)
`params.tam` = 'section' | 'stand' | 'dark' | 'mail' | 'swatch' | 'flight' — đặt tài sản tĩnh để bản nháp chạy qua mọi cổng. Không dùng cho phim cuối;
tự bị thay khi file shot thật có mặt (`build_project.mjs`).
