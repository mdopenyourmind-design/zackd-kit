# CONTRACT — cảnh của video 03 "Blood Vessels" (giai đoạn 2: dựng shot)

Lead (Opus) giữ `common.js`, `CONTRACT.md`, `assets/`, `tools/`, `_tam.js`. Người dựng shot (Opus / Sonnet) **chỉ** viết file shot của mình:
`s01_hook.js`, `s02_feld.js`, `s03_milliarden.js`, `s04_kapillaren.js`, `s05_deutschland.js` (S05 + S06), `s07_erde.js` (S07 + S08),
`s09_liter.js`, `s10_kreislauf.js`, `s11_loop.js` — đúng tên này (build_project.mjs tự nhận file khi có; chưa có thì dùng cảnh tạm `_tam.js`).
Thứ tự ưu tiên: `02_dao_dien_hinh/DUYET_TAI_SAN.md` (mục 3.6 + 4) › `00_nhiem_vu/QUYET_DINH_P2.md` › `KE_HOACH_CHI_TIET.md` › `DAO_DIEN_HINH.md`.

> **LUẬT MỘT NGUỒN.** Mọi tài sản dùng chung CHỈ lấy từ `common.js`. Cấm dựng lại tay / sân / bản đồ / địa cầu / mặt cắt / ống đong / tim
> trong file shot, cấm chép code từ common.js sang file shot. Thiếu gì → ghi mục "Cần từ common.js" trong báo cáo nháp, lead thêm.
> **`common.js` ĐÓNG BĂNG từ 08/12/2026 (sau DUYET_TAI_SAN).** Không ai sửa nó trong giai đoạn 2 — đổi một ký tự là MỌI shot chụp lại.
> Shot cần biến thể → truyền THAM SỐ (mọi hàm nhận object tùy chọn; `update(T, {...})` nhận trạng thái theo giờ) hoặc thêm vật RIÊNG của shot
> trong file shot (fx, sợi chỉ riêng bằng `createThread`…). Thiếu tham số thật sự → báo lead, lead gom một lần. Không sửa module kit chung.

## 1. Khung một file shot

```js
// s02_feld.js
import * as THREE from 'three';
import { BEATS, LOOK, filmT, ss, keyed, loadFacts, guardScene, createPitch, createThread, createKmCounter } from './common.js';
export const id = 'bv_feld';
export const duration = 4.09;                               // chỉ mặc định; project.json quyết dur
const camera = (ctx) => ({ subject: { center: [0, 0, 0], size: [68, 0.1, 105] }, analyticAnchors: true,
  shots: [ /* t0/t1 = giây CỤC BỘ của shot: BEATS.x − ctx.params.t0 */ ] });
export const config = { ...LOOK('pitch'), camera };          // look theo loại: 'hand' 'pitch' 'tissue' 'muscle' 'map' 'globe' 'cylinder' 'circuit'
export async function setup(ctx) {
  const s = ctx.state, facts = await loadFacts(ctx);
  s.pitch = createPitch(ctx); ctx.scene.add(s.pitch.group);
  s.thread = createThread(ctx, { points: s.pitch.threadPath, radius: s.pitch.threadRadius }); ctx.scene.add(s.thread.group);
  s.counter = createKmCounter(facts, { id: 'zaehler_105', header: 'Spielfeldlänge', unit: 'm', from: 0, to: 'F01', t0: …, t1: …, count: […], lockAt: BEATS.meter105 });
  guardScene(ctx);                                          // BẮT BUỘC, cuối setup (chặn NaN → ô đen qua DOF/bloom)
}
export function update(t, ctx) { const s = ctx.state, T = filmT(ctx, t); /* mọi thứ là hàm thuần của T */ }
export function anchors(t, ctx) { return { thread_tip: ctx.state.thread.tipPos.clone() }; }   // tên ổn định, hệ thế giới
export function overlay(g, t, ctx) { ctx.state.counter.draw(g, filmT(ctx, t), ctx); }
export function textBoxes(t, ctx) { return ctx.state.counter.boxes(filmT(ctx, t), ctx); }
export function dispose(ctx) { ctx.state.soft?.dispose?.(); }
```
- **Giờ phim:** `T = filmT(ctx, t)` (= `params.t0` + t). Mốc chỉ đọc từ `BEATS` (không ghi cứng giây phim). Ranh shot: `SHOT_BOUNDS`.
- **Không** `Math.random` / `Date.now` / `performance.now` (cổng lint). Ngẫu nhiên: `H(seed, i, j)`. Không cộng dồn qua khung.
- **Cú máy** khai trong `config.camera` của shot (hàm `(ctx) => …` dùng được `ctx.params.t0`); không đặt camera trong `update`.
  S01 khung 0 và S11 khung cuối: `HAND_SHOT()` (đúng `HAND_CAM`), không giữ số riêng.
- **Look** là cấp module (đọc trước `setup`) → mỗi file shot đúng một `LOOK(kind)`. `LOOK` tắt SSS màn hình của kit ở mọi loại trừ
  'hand' / 'tissue' (SSS của kit nhoè theo cỡ chủ thể → mờ cả khung). Muốn ghi đè: `LOOK('map', { post: { ao: { intensity: 0.4 } } })`.
- **Vật trong suốt phải ghi depth** nếu có DOF (post đọc depth; không ghi thì vật bị nhoè như phông) — tài sản đã làm sẵn.
- **Chữ:** phụ đề / nhãn / thẻ `counters` của kit / tiêu đề do lead khai ở `project.json` (build_project.mjs). Shot chỉ vẽ thẻ
  `createKmCounter` (S02, S06, S08) qua `overlay` + `textBoxes`. Nhãn bám anchor theo tên (mục 3) — giữ đúng tên.
- **Bộ đệm shot:** sửa file shot → chỉ shot đó (và shot cùng file) chụp lại. Import bằng chuỗi cố định `./common.js`.
- Cổng mạng: lead 8951, Sonnet 8952, dự phòng 8953. Nháp một shot: `node kit/tools/build.mjs blood_vessels --draft --only s02_feld --port 8952`.
  Xong thì tắt Chrome / node. Sau khi có file shot: chạy lại `node kit/scenes/blood_vessels/tools/build_project.mjs` (từ ROOT).

## 2. Mốc (`BEATS`, giọng v3, giây phim) — bảng đầy đủ trong `common.js`

Ranh 11 shot (`SHOT_BOUNDS`, chốt): S01 0–3,35 · S02 3,35–7,44 · S03 7,44–9,35 · S04 9,35–13,63 · S05 13,63–16,47 · S06 16,47–20,62 ·
S07 20,62–23,34 · S08 23,34–27,55 · S09 27,55–28,94 · S10 28,94–33,63 · S11 33,63–37,10. `F_PULSE` = 45 / T = 1,2129 Hz.

**Nội dung đã đổi (DUYET_TAI_SAN mục 4 — thắng kế hoạch):**
- **S01:** đầu ngón trỏ ≈ (698, 472) (sau snap ≈ (726, 408)), tay PHẢI. Sợi: từ đầu ngón đi thẳng lên 1,5 cm rồi cong sang phải, ra mép phải ở
  y 330–420, không vào y < 288 trước 3,0 s; `thread_tip` trong x 420–860, y 420–900. Sợi chỉ S01 = `createThread` r 0,13 (shot tự dựng đường đi).
- **S02:** máy `rise_topdown` fill 0,37 → 0,40, **frameY 920**; cú lùi „Falsch." fill 0,40 → 0,32. Hở đáy thẻ (478) ↔ mép khối sân ≥ 24 px; sợi 10–18 px.
- **S03 (1,91 s):** 7,44–7,54 `whipIn` down; 7,44–8,10 `dive_through` (elev 40 → 10, fill 0,20 → 0,40); 8,10–9,35 `push_macro` (fill 0,40 → 0,66,
  đích trung bì → cơ, azim −8 → −2, elev 10 → 6). `sec.update(T, { reveal })`: cấp 1–2 = 1 từ khung đầu; cấp 3 lộ 7,90–8,25; mao mạch (`reveal[3]`)
  từ `BEATS.milliarden` trong 0,8 s (xong 9,05); `capGlow` 0,5 → 0,25 lúc 9,35. **Không nhãn** (đã bỏ „etwa 10 Milliarden"). Tiêu chí ở 9,15 s.
- **S04:** nhịp a: ngoặc + tối ngoài ô xong trước 10,0 s rồi giữ; `capDim` 0 → 1 trong 12,25–12,75.
- **S06:** frameY **930** trong 16,47–19,60 (đỉnh nước Đức ≥ y 495); hở thẻ ↔ tấm Đức ≥ 20 px.
- **S08:** `dist` **9,9 R**; nhãn vạch „Hälfte" (không số).
- **S09 (1,39 s):** một cú đẩy fill 0,43 → 0,45 suốt shot (bỏ `hook_snap`), azim 14, elev 8, frameX 400 (−140), frameY 832. Máu `L(t)` 0 → 44,2 cm
  từ 27,62 tới **28,31** (ease-out), chốt 5 ± 3 khung + tick; 28,31–28,84 sóng sánh rồi lặng; **bỏ nhịp máu tụt**; ra `whipOut` down 28,84–28,94.
- **S10:** thẻ tâm (540, 400), chốt 60 tại `BEATS.durch` (33,36), chữ thẻ „in Ruhe, ca. 60 s" từ 33,46 không đổi số nữa.

## 3. Tài sản (`common.js`)

| Hàm | Trả về / tham số chính | Neo (anchors) | Ghi chú |
|---|---|---|---|
| `createThread(ctx, { points, radius, closed, tip, material, castShadow })` | `{ group, mesh, tip, curve, length, setProgress(p), pointAt(p), tangentAt(p), tipPos, makeTrail(ctx, pOfT) }` | `tipPos` (hệ cha) | vẽ dần theo **chiều dài cung**; đầu sợi cầu #FF8A80 r 1,6×; phải `add(thread.group)` |
| `createHandRig(ctx, { side = 'right', light, emis, pull, opacity, veinColor, ending })` async | `rig.update(T, { drain, glow, base, wave: { t0, amp }, fill: { t0, level } })`, `rig.hand`, `rig.vessels`, `rig.halo` | `index_tip`, `palm`, `wrist` | 1 u = 1 cm, cổ tay ở gốc, ngón +y, lòng +z; 64 đoạn mạch (động / tĩnh tím); nhịp theo T toàn phim; mặt nạ depth |
| `HAND_CAM`, `HAND_SUBJECT`, `HAND_SHOT(o)` | `{ fill .47, azim 12, elev 6, frameY 830, fStop 5,6 }`, hộp (0; 9,5; 0) 10×19×3 | — | S01 khung 0 = S11 khung cuối |
| `createKmCounter(facts, { id, header, footer, prefix, unit, from, to, x, y \| right, top, scale, minW, t0, t1, count:[tA,tB], lockAt, valueAt(T), widest })` | `{ draw(g,T,ctx), boxes(T,ctx), valueAt(T), text(T), box() }` | — | `from/to` = số hoặc mã fact; footer `'Schätzung: {F08:lo}–{F08:hi} km'`; số Đức „13.200" (không U+202F); số Archivo 800 tnum (`loadFacts` tự nạp font) |
| `createPitch(ctx)` | `{ group, threadPath, threadRadius (0,7), progressAtZ(z), goals, subject }` | (shot tự đặt) | 1 u = 1 m; biên 105 × 68; khung thành z ±52,5 |
| `createArmSection(ctx)` async | `sec.update(T, { reveal: [c1, c2, c3, mao], capGlow })`, `sec.levelOK`, `sec.bed`, `sec.subject`, `sec.physics()` | `block_face`, `skin_top`, `dermis_center`/`_top`/`_bot`, `muscle_center`/`_top`/`_bot`, `vessels_capillary` | tự thêm vào cảnh; 2 mạng mạch + giường mao mạch, không hồng cầu |
| `createGermanyMap(ctx)` (88 cạnh, 150 chóp Alpen) | `map.setCover(g)`, `map.coveredFrac(g)`, `map.kmAt(g, facts)`, `map.setFlash(k)`, `map.setSpool(f, angle)`, `map.toWorldLL(lat, lon, y)`, `map.network`, `map.subject` | `berlin`, `tower_ball`, `tower_top`, `spool`, `kiefersfelden`, `alps`, `germany_center` | 1 u = 100 km; `mapXZ(lat, lon)`; Natural Earth 1:50m; số thẻ S06 = `map.kmAt(g)` (khớp hình) |
| `createTower(ctx, { height })`, `createSpool(ctx)` | Group tháp (chân ở gốc) / `{ group, setFill, setAngle }` | — | đã có sẵn trong map và globe |
| `createGlobe(ctx, facts)` async | `globe.setArc({ tipDeg, height, tangle, bead, half, ring })`, `globe.faceQuat(lat, lon, roll)`, `globe.s08Quat(20)`, `globe.arcTipLatLon()`, `globe.beadDeg` | `arc_tip`, `berlin`, `tower_top`, `bead`, `half_mark`, `alps`, `africa` | R = 1; `GC(δ)`, `gcDir(δ)`, `geoDir(lat, lon)`, `kmToDeg(km, facts)` |
| `createMuscleSection(ctx)` async | `mus.update(T, { dim, brackets, capDim, pop: [t0, t1], capR, hair, main })`, `fibersIn` (324), `capsIn` (350) | `square_tl`, `square_center`, `hair`, `capillary_main` | 1 u = 0,1 mm; ô 10 × 10 u tâm gốc |
| `createCylinder(ctx)` | `cyl.setLevel(L, amp, T)`, `cyl.levelForLiters(l)` (8,84 cm/lít) | `surface`, `mouth`, `mark5`, `base` | 1 u = 1 cm; trục ở x = 0 |
| `createCircuit(ctx)` async (thành đục 0,8; trái `#D4202B`, phải `#7A2A55`) | `cir.update(T, { phase, flash, beat })`, `cir.bandX(phase)`, `cir.heartScale(T, beat)` | `heart`, `top_branch`, `bottom_branch`, `aorta`, `vein` | 1 u = 1 cm; tư thế cuối x_px = 540 + 24x, y_px = 900 − 24y |
| `LOOK(kind, o)`, `guardScene(ctx)`, `nanGuard(m)`, `HIDDEN` | | | ẩn instance bằng `HIDDEN`, không scale 0 |
| `loadFacts(ctx)`, `factValue`, `factRange`, `fmtDE(n, minGroup)` | | | mọi số trên hình đọc từ facts.json |

**Thẻ đếm — vị trí chốt (DUYET_TAI_SAN 3.6). MỌI thẻ đếm (kể cả S09, S10) dùng `createKmCounter` trong file shot** (thẻ `counters` của kit
dùng Space Grotesk → „1" nứt; project.json không khai counters nữa):

| Shot | Gọi | Hộp |
|---|---|---|
| S02 | `createKmCounter(facts, { header: 'Spielfeldlänge', unit: 'm', from: 0, to: 'F01', x: 735, y: 385, lockAt: BEATS.meter105, … })` | x 586–884, y 292–478 |
| S06 | `{ header: 'Autobahnen', prefix: '≈', unit: 'km', from: 0, to: 'F06', widest: 13200, right: 918, top: 292, valueAt: (T) => map.kmAt(g(T), facts) }` | mép phải 918, y 292–478 |
| S08 | `{ header: 'geschätzt bis zu', footer: 'Schätzung: {F08:lo}–{F08:hi} km', unit: 'km', from: 'F06', to: 'F08', scale: 0.92, right: 918, top: 292, count: [BEATS.geschaetzt, BEATS.km19] }` | x 478–918, y 292–501 |
| S09 | `{ header: 'Blut', unit: 'Liter', from: 0, to: 5, minW: 360, x: 735, y: 400, count: [27.62, BEATS.s09 + 0.76] }` (5 = lời nói „5 Liter", F10 ghi lượng máu) | x 555–915, y 307–493 |
| S10 | `{ header: 'in Ruhe, ca.', unit: 's', from: 0, to: 'F10', minW: 360, x: 540, y: 400, count: [BEATS.pumpt, BEATS.durch] }` | x 360–720, y 307–493 |

Toạ độ đã đo trên ảnh duyệt (`videos/03_blood_vessels/04_qa/tai_san/_bao_cao.json`): tay ở `HAND_CAM` y ≈ 352–1280, đầu ngón trỏ ≈ (698, 472);
địa cầu tư thế cuối S08 (`dist` 9,9): Berlin (415, 437), vạch nửa vòng (675, 1152), hạt (398, 1056), đầu sợi (639, 1167); tim (538, 640), nhánh y 806 … 1157;
ống đong mặt máu (398, 508); sân (fill 0,40, frameY 920): đầu sợi ở vạch xa (370, 555); ô 1 mm²: ngoặc x 162–920, y 421–1180;
mao mạch chính nhịp b x ≈ 203–919; khối da–cơ S03: trung bì y 759–1029, cơ y 1239–1660 (fill 0,66, đích `block_face`).

## 4. Lệch so với kế hoạch (đã được đạo diễn chấp nhận — DUYET_TAI_SAN mục 5)

1. Tay PHẢI, đầu ngón trỏ ≈ (698, 472) (toạ độ (455, 450) của kế hoạch là lỗi gương). `HAND_SHOT()` cho S01 khung 0 và S11 khung cuối.
2. Sân `threadRadius` 0,8. 3. Mặt sợi cơ PBR thường + hông không ăn đèn. 4. `LOOK('muscle')` unitScale 0,02. 5. Vòng thước bị cung / cầu che.
6. Địa cầu: xoay `globe.group` (slerp `faceQuat(48, 11)` → … → `s08Quat(20)`), máy azim 0 / elev 0, đổi `dist` / `frameY`.
7. Quầng mạch tay × 2,6. 8. Nhạc một mood `clean_tech`. 9. Mạch tay vẽ bằng mặt nạ depth (không cần đẩy lên trước da).
10. Cẳng tay: đoạn nối đặc tới ≈ y 1860 rồi mới mờ (mờ sớm hơn bằng alpha thì ám tím).
11. Khối da–cơ không còn hồng cầu (`sec.cells` rỗng); mao mạch có thêm "giường mao mạch" (`sec.bed`), lộ cùng `reveal[3]`.

## 4b. Kit cần bổ sung (ghi lại, không sửa kit)
- Thẻ `counters` (Space Grotesk biến thiên): chữ số „1" bị tô thủng khe chéo → dùng font số không chồng đường bao hoặc tô bằng path.
- `bloodCells` theo đường tâm đã bám mặt cắt; mao mạch `vesselNetwork` có hướng (song song thớ cơ) và phủ cả dưới thân.
- Đoạn nối cẳng tay `ending: 'fade'`: hẹp hơn da ở chỗ nối (≈ 10 px), mờ alpha bị ám tím trên phông xanh.
- SSS màn hình bề rộng tuyệt đối; nhạc đổi mood theo đoạn; make_srt giữ „–" „…".

## 5. Cảnh tạm `_tam.js`
`params.tam` = 'hand' | 'pitch' | 'arm' | 'muscle' | 'map' | 'globe' | 'cylinder' | 'circuit' — đặt tài sản tĩnh ở tư thế cuối shot để bản nháp
chạy qua mọi cổng. Không dùng cho phim cuối; tự bị thay khi file shot thật có mặt (`build_project.mjs`).
