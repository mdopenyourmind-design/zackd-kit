# CONTRACT — cảnh của video 02 "Splinters"

Người tích hợp: lead builder (Opus). Cảnh nhẹ (Sonnet): S03 `pinzette`, S04 `notfall`, S05 `alarm`, S08 `falsch`, S12 `ziehen`, S13 `loop`
trong file riêng `kit/scenes/splinters/light_<id>.js`; ghi mô tả tích hợp vào `kit/scenes/splinters/LIGHT_SHOTS.md`.
**Không sửa** `common.js`, `CONTRACT.md`, file cảnh nặng, `projects/splinters/**`.

> **LUẬT MỘT NGUỒN (KE_HOACH_CHI_TIET mục 2):** khối da, dằm, gỗ, ngón tay, mốc giờ chỉ lấy từ `common.js` (`setupSection` / `createSection`, `SECTION_CONFIG`,
> `woodMaterial`, `splinterMesh`, `plankMesh`, `createFinger`, `BEATS`). Cấm dựng khối da / dằm bằng spec riêng (`baseSpec`) hay gỗ của `hard.js`.
> `light__shared.js` chỉ được chứa nhíp (`makeTweezers`, `placeTweezers`), `phaseWarp`, `prepVessels` / `driveVessels` và hàm tiện ích.
> Kế hoạch `videos/02_splinters/02_dao_dien_hinh/KE_HOACH_CHI_TIET.md` thắng `DAO_DIEN_HINH.md` khi khác nhau. Cần thêm gì ở common.js → ghi vào LIGHT_SHOTS.md mục "Cần từ common.js".
Phân cảnh bắt buộc: `videos/02_splinters/02_dao_dien_hinh/DAO_DIEN_HINH.md` (lưu ý đổi số: 65 mbar, "Nicht nur!", "Beispiel" — xem đầu README này ở mục 6).

## 1. Chữ ký cảnh (hợp đồng cảnh của kit, như `kit/scenes/_template/scene.js`)

```js
// light_notfall.js
import * as THREE from 'three';
import { BEATS, PAL, filmT, setupSection, SECTION_CONFIG, keyed, ss } from './common.js';
export const id = 'splinters_notfall';
export const duration = 2.15;                                  // chỉ là mặc định; project.json đặt dur thật
export const config = SECTION_CONFIG({ fStop: 9 });            // look macro_wet, DOF, AO, camera drift mặc định, physics
export async function setup(ctx) { await setupSection(ctx); /* + vật riêng của shot (fx, nhíp…) */ }
export function update(t, ctx) {
  const s = ctx.state, T = filmT(ctx, t);                      // T = giây PHIM
  s.sec.update(T);                                             // BẮT BUỘC: thế giới mặt cắt theo giờ phim
  s.focusPoint.copy(s.sec.focusAt(T));
  /* vật riêng: hàm thuần của T hoặc t */
}
export function anchors(t, ctx) { const a = ctx.state.sec.anchors(filmT(ctx, t)); return { splinter_tip: a.splinter_tip }; }
export function dispose(ctx) { ctx.state.soft?.dispose(); }
```

- Mọi chuyển động là hàm thuần của t; không `Math.random`, `Date.now`, `performance.now` (cổng lint chặn). Ngẫu nhiên: `H(seed, i, j)` của common.js.
- **Không tự đặt camera trong `update`** khi cảnh có `config.camera` — cú máy khai trong `params.camera` của project.json (M5, `kit/camera/README.md`).
- `anchors()` chỉ trả điểm của chủ thể (qa_safe kiểm mọi anchor trả về: y 288–1440). Nhãn chữ bám anchor theo tên.

## 2. Giờ phim và mốc

- `filmT(ctx, t)` = `params.t0` + t. Tool sinh project.json ghi `params.t0` = giây phim bắt đầu shot vào **mọi** shot → nháp `--only` vẫn đúng giờ.
- Mốc sự kiện **chỉ đọc từ `BEATS`** của common.js (vd. `BEATS.notfall` = 5,60, `BEATS.alarm` = [7,3, 7,8, 8,3], `BEATS.nichtNur`, `BEATS.grip`, `BEATS.pull`, `BEATS.touch`).
  Khi giọng thật về, lead sửa `BEATS` → cảnh tự theo. Không ghi cứng giây phim trong cảnh.
- Thời lượng thật mỗi shot do project.json quyết (đọc `ctx.entry.dur` nếu cần).

## 3. Thế giới mặt cắt dùng chung (S02–S12): `createSection` / `setupSection`

Một khối da đầu ngón (không lông, lớp sừng dày 0,06, 2 tuyến mồ hôi, mạch), dằm gỗ, viêm, ổ/buồng mủ, sưng — tất cả theo **giờ phim**,
nên mọi shot nhìn vào cùng một thế giới liền mạch. Đơn vị mét-cảnh của kit/anatomy: khối rộng 2,4; mặt cắt ở z = 0,3 nhìn về +z; y lên;
mặt da ở y = `SECTION_TOP` ≈ 2,29 (lớp cơ dày 1,1 để đáy khối luôn ngoài khung; khối sâu 3,0). Dằm cắm ở x = −0,12, nghiêng 25°, mũi lệch sang +x.
Hộp chủ thể mặc định: `{ center: [0.1, SECTION_TOP − 0.38, 0.3], size: [1.1, 0.95, 0.3] }` (có trong `SECTION_CONFIG`).

`sec` (sau `await setupSection(ctx)` có ở `ctx.state.sec`):

| Trường | Ý nghĩa |
|---|---|
| `sec.update(T)` | đặt viêm (0 → 2,5 lúc `BEATS.notfall` → 4), sưng, buồng mủ (glow 0,12 → 0,45 lúc `BEATS.nichtNur`), dằm đi ngược ra (`splinterOut(T)`), phần nhô ẩn sau `BEATS.snap` |
| `sec.anchors(T)` | `splinter_tip`, `splinter_mid`, `splinter_top` (đầu gãy dưới da), `abscess`, `skin_entry`, `block_face`, `dermis_label` (điểm trong trung bì bên trái, cho nhãn „Lederhaut"), `epidermis_label`, `vessels_artery` — Vector3 hệ cảnh |
| `sec.focusAt(T)` | điểm lấy nét (giữa dằm) |
| `sec.block` | khối da của kit (`setMorph('dent'\|'swell'\|'push', v)`, `setInflame(a)`, `top(x, z)`, `y(layer, x, z)`) |
| `sec.splinter` | nhóm dằm (vị trí = trục × splinterOut). `sec.body` = mesh phần dưới da; `sec.stub` = mesh phần nhô (trước khi gãy) |
| `sec.stubRoot` | nhóm cha của phần nhô — S03 dời / xoay nhóm này để diễn cảnh nhíp kẹp làm gãy đầu dằm; nếu muốn tự quyết hiện/ẩn thì đặt `sec.stub.visible` SAU `sec.update(T)` |
| `sec.axis` | Vector3 đơn vị: hướng dằm đi RA khỏi da |
| `sec.abscess` | `{ mesh, wall, material }` của kit |
| `sec.wood` | vật liệu gỗ dằm (dùng lại cho mảnh gỗ khác) |
| `sec.subject` | hộp chủ thể mặc định `{ center, size }` |

Ghi đè đường cong (hiếm): `setupSection(ctx, { inflame: (T) => …, glow: (T) => …, swell: (T) => … })`.
`setupSection(ctx, { surface: true })` (S11, S12): thêm tấm da phủ TRƯỚC mặt cắt (cùng cao độ, cùng vòm sưng) → nhìn từ trên là "cảnh quan da"
liền, không lộ mặt cắt; kèm hạt mủ `sec.drop` trào ở đỉnh vòm lúc `BEATS.durch` (`dropOff: T` để ẩn nó, vd. khi nhíp rút).
Khác: `sec.faceZ(x, y)` (z mặt cắt có relief — vật bám mặt cắt đặt ở faceZ + bán kính), `sec.setVesselOpacity(op, ['artery'])`,
`sec.trunk('artery')` (đường tâm thân mạch), `sec.wood.userData.setWetY(y)` (gỗ dưới mức y tối 15 % + ướt — `update` tự đặt theo mặt da).

## 3b. Tài sản thêm (mục 2.4–2.9 kế hoạch)

| Hàm | Dùng | Ghi chú |
|---|---|---|
| `createWbc(ctx, { count, radius, leadRadius, lead })` | bạch cầu instanced + con dẫn đầu | `wbc.set(i, pos, quat, scale, squash, squashAxis)`, `wbc.hide(i)`, `wbc.commit()`, `wbc.setLead(pos, quat, squash, axis)`, `wbc.roll(dir, quãngĐường, r)` → quaternion lăn không trượt. Đặt z = `sec.faceZ(x, y)` + bán kính |
| `createBacteria(ctx, sec, { count })` | 48 vi khuẩn bám 40 % thân dằm phía mũi (đi theo dằm) | `bact.eatAt[i] = T` (bị nuốt: thu nhỏ 0,3 s), `bact.worldPos(i, T)`, `bact.update(T)` |
| `createConveyor(ctx, sec)` | băng chuyền biểu bì 2 × 5 làn, 0,05 u/s, hiện từ `BEATS.band` | `conv.update(T)`; không hạt nào chồng thân dằm |
| `createScaleBar({ t0, t1, value, max })` | thang 0–100 mbar 2D | `overlay(g,t,ctx){ bar.draw(g, T, ctx) }` + `textBoxes(t,ctx){ return bar.boxes(T, ctx) }` |
| `plankMesh(ctx, { w, h, d })` | mảnh gỗ thô S13 (cm) | cùng gỗ dằm, 4 xơ dựng |
| `woodMaterial(ctx, { rim, wetY })`, `splinterMesh(ctx, { length, width, from, to })` | gỗ dằm / que dằm (dọc +X) | `alignAlong(mesh, tail, tip)` đặt vào đoạn |
| `createTweezers(ctx)` | nhíp BẢN DẸT (DUYET mục 7): má rộng 0,05 → 0,16 u, dày 0,018 u, mặt rộng quay về máy | cùng giao diện `makeTweezers` (`{ root, prop.setState(v), tipLocal }`) → dùng thẳng với `placeTweezers(tw, tip, toTail, pinch)`; pinch nằm trong mặt phẳng khung |
| `nanGuard(material)` | chặn điểm ảnh NaN/Inf (ô đen lan qua DOF/bloom) | `createSection` tự vá mọi vật liệu có trong cảnh lúc dựng; vật liệu thêm SAU `setupSection` nên gọi `nanGuard` |

Ẩn instance: không dùng ma trận scale 0 (NaN → ô đen qua post); dùng ma trận dời xa + thu 1e-4 như common.js.

## 4. Ngón tay (S01, S13): `createFinger` + `FINGER_CONFIG` + `FINGER_CAM` (cm, đệm ngón ở y = 12 trên sàn studio; dằm rộng 0,55 mm, nhô 3 mm, nghiêng 28° lên-trái; nét ở `dam_dau` gần chân dằm, f/11)

```js
import { createFinger, FINGER_CONFIG, FINGER_CAM, plankMesh, BEATS, filmT } from './common.js';
export const config = FINGER_CONFIG();                         // cm (unitScale 0,01), studio, DOF f/5,6
export async function setup(ctx) { ctx.state.f = await createFinger(ctx); /* S13: + plankMesh(ctx, { w, h, d }) */ }
export function anchors(t, ctx) { return ctx.state.f.anchors(); }   // { dam_dau }
```
- Đệm đầu ngón trỏ ở gốc toạ độ, ngón dựng đứng nghiêng 8°, mặt gan quay về +z (về phía máy). Dằm `dam_dau` nhô 3 mm (0,3 cm).
- `f.setFlush(a)` (0..1) độ ửng quanh dằm. `f.splinter` mesh dằm (S13 có thể ẩn tới lúc ngón chạm gỗ ở `BEATS.touch`).
- **Khung cuối S13 phải trùng khung 0 của S01**: tư thế máy cuối S13 = `{ preset … to: { fill: FINGER_CAM.fill, azim: 18, elev: 12 }, target: 'dam_dau' }`,
  `setFlush(1)`, dằm hiện. Lead sẽ khai cú máy S01 bắt đầu đúng tư thế đó.

## 5. Khai trong project.json (lead sinh bằng `kit/scenes/splinters/tools/build_project.mjs` — đừng sửa tay project.json)

```json
{ "id": "s04_notfall", "scene": "../../kit/scenes/splinters/light_notfall.js", "start": 4.79, "dur": 2.15,
  "params": { "t0": 4.79,
              "camera": { "subject": { "center": [0.1, 0.95, 0.3], "size": [1.1, 0.95, 0.3] },
                          "shots": [{ "preset": "push_macro", "target": "splinter_tip",
                                      "from": { "fill": 0.34, "azim": -9, "elev": 11 }, "to": { "fill": 0.5, "azim": -4 }, "fStop": 9 }] } } }
```
- Cảnh nhẹ nên **nhận cú máy qua `params.camera`** (lead điền theo phân cảnh); cảnh chỉ cần `config = SECTION_CONFIG()` làm mặc định.
- Tham số riêng của cảnh nhẹ (nếu có) đặt trong `params.<tên>` và mô tả trong LIGHT_SHOTS.md (tên, mặc định, ý nghĩa).
- Chữ (phụ đề, nhãn, bộ đếm, tiêu đề, alerts) do lead khai ở khối `text` của project.json — cảnh nhẹ **không vẽ chữ**; chỉ cần trả anchor có tên ổn định
  và ghi vào LIGHT_SHOTS.md anchor nào dùng cho nhãn nào.
- Vùng an toàn: chủ thể, điểm tác động trong y 288–1440 (điểm nhìn chính y 760–900).

## 6. Đổi số so với phân cảnh (bắt buộc)
- Áp suất: „rund 65 Millibar" (thang 0–100 mbar), nhãn „Abszess, gemessen (Kiefer)" — S09 (lead).
- Thước 2,4 mm có nhãn „Beispiel" — S02 (lead).
- S08: stamp „Nicht nur!" thay „Falsch gedacht!" (mốc `BEATS.nichtNur`). S10b: „Oberhaut hilft manchmal…".

## 7. Thử cảnh
Lead tạo `projects/splinters/project.json` sớm (có đủ 13 shot, cảnh nhẹ chưa có thì tạm trỏ cảnh mặt cắt chung `section.js`).
Nháp một shot: `node kit/tools/build.mjs splinters --draft --only s04_notfall --port 8943` (cổng 8940–8944; lead dùng 8940–8941, Sonnet dùng 8943–8944).
Tự tắt Chrome / server sau khi xong.
