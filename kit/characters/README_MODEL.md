# Tay / chân từ mô hình CC0 (M10b) — mặc định cho cảnh cận

Đây là hướng LAI: hình khối lấy từ lưới Blender Human Base Meshes (CC0), còn vật liệu (`skin()` / `keratin()`), tư thế dạng dữ liệu, đạo cụ và các cổng QA là của kit.
Module SDF cũ (`hand.js`, `foot.js`, `handrig.js`, `poses.js`) **được giữ nguyên** để làm phương án dự phòng và dùng cho cảnh xa máy. Không xoá chúng.

## API

```js
import { createModelHand, placeGrasp, MODEL_HAND_POSES } from '../../characters/model_hand.js';
import { createModelFoot, lerpFootPose, MODEL_FOOT_POSES } from '../../characters/model_foot.js';

const hand = await createModelHand(ctx, { side: 'right', soft, tone: 'peach', name: 'tay_mh' });   // side: right | left
const foot = await createModelFoot(ctx, { side: 'right', soft, name: 'chan_mh_phai' });            // side: left | right
ctx.scene.add(hand.group, foot.group);          // đặt ở gốc cảnh (hoặc nhóm KHÔNG scale âm)
hand.setPose('pinch');                          // tên hoặc object góc
const tr = hand.track([{ t: 0, pose: 'open' }, { t: 1.2, pose: 'fist' }]);   // nội suy theo t (smootherstep, thuần)
hand.setPose(tr(t));
foot.setPose(lerpFootPose(MODEL_FOOT_POSES.rest, MODEL_FOOT_POSES.hallux_up, 0.5));
placeGrasp(hand, prop, { state, press: 0, roll: 0, slide: 0 });   // cầm đạo cụ bất kỳ có khai site + grip (props.js)
```

- `soft` có thể bỏ trống. Khi đó module tự tạo một bộ vật liệu cho cảnh, lưu ở `ctx.state.__mh_soft`, và cảnh tự `dispose`.
- Tên `name` là tên lưới da. Tên này dùng để khai `config.physics`. Móng mang tên `name + '_mong'` và có cờ `qaIgnore` (QA đo theo da).
- Mỗi lần gọi đều trả một bản sao riêng (`cloneSkinned`). Vì vậy dùng được nhiều tay/chân trong một cảnh, và nhiều cảnh trong một phim.
- Các hàm tiện ích: `hand.pad(ngón)` cho điểm đệm da đầu ngón, `hand.wrist()`, `hand.point(xương, pRest)`. Với chân có `foot.nailEdge()` (mép tự do móng ngón cái, hệ group) và `foot.soleY` (≈ −10,6).

## Đầu cắt cổ tay / cổ chân (`ending`, `model_ending.js`)

Lưới gốc bị cắt khoảng 7 cm trên cổ tay / cổ chân, đầu cắt là một vòm thấp hơi loe. Tuỳ chọn khi tạo (mọi cảnh, không sửa từng cảnh):

```js
createModelHand(ctx, { side: 'right', ending: 'fade' });                     // mặc định
createModelFoot(ctx, { ending: { type: 'sleeve', color: '#3E5A78' } });      // ống quần vải
createModelHand(ctx, { ending: 'none' });                                    // như cũ (lộ vòm cắt)
```

| `ending` | Hình | Tham số (object) |
|---|---|---|
| `'fade'` (mặc định) | ống da nối tiếp cẳng tay / cẳng chân, thuôn 12 %, mờ dần tới trong suốt (kiểu hình minh hoạ y khoa) | `length` 8 cm (đoạn mờ), `hold` 0,7 cm (đặc sau vòm), `taper` 0,12, `ramp` 0,6 cm, `cover` 2,5 |
| `'sleeve'` | ống tay áo / ống quần vải (gấu cuộn, nếp nhẹ, hai mặt, sheen), đầu xa mờ dần | `color` `#46566C`, `sleeveLength` 12 cm, `length` 9 cm, `offset` 0,32 cm, `cuff` 1,6 cm |
| `'none'` | như trước 12/2026 | — |

- **Vì sao mặc định `'fade'`**: trên ảnh `_envtest` / bảng tư thế `_modeltest` nó trông tự nhiên trong cả studio xanh, biển và dưới nước,
  không thêm màu / trang phục (phim khoa học thường chỉ có bộ phận cơ thể), không cần chọn màu theo từng video; `'sleeve'` hợp khi cảnh
  có người mặc đồ (cần chọn màu).
- **Cách làm**: đo lưới da ở tư thế nghỉ (trục xương gốc forearm / leg; vòm cắt = dải đỉnh còn |n·trục| > 0,2; mặt cắt ngang 48 góc
  ngay dưới vòm, bán kính lớn nhất + pháp tuyến thật của da) → ống mới (`<tên>_noi` / `<tên>_ong_vai`, SkinnedMesh cùng skeleton,
  100 % theo xương gốc) bắt đầu ĐÚNG trên thành da, hiện dần trên 0,6 cm chồng da (không thấy đường nối). Vòm loe được ép vào trong
  bán kính thành trên BẢN SAO thuộc tính vị trí của riêng lưới đó (lưới vẫn kín; QA vật lý, tư thế, cầm vật không đổi).
- Độ đục tính trong shader theo s (cm dọc trục) VÀ góc nhìn: nhìn gần song song trục chi (từ dưới lên) thì đoạn đặc dài thêm
  R·min(cot θ, `cover`) → vòm bên trong vẫn bị che. Vật liệu `'fade'` = `skin()` cùng tham số với da (giữ wrap tán xạ gốc vì nằm ngoài
  mặt nạ SSS), trong suốt, không ghi depth, không đổ bóng. Ống mang cờ `lookIgnore` / `camIgnore` / `qaIgnore`.
- `hand.ending` / `foot.ending` = `{ type, mesh, cut, profile }`.
- Giới hạn: nhìn ĐÚNG dọc trục (θ < ~20°) vẫn thấy vòm qua đoạn mờ; phần mờ trên phông studio hơi ngả tím (pha màu da với nền xanh,
  pha alpha một phần qua tone map của post); ống không đổ bóng (bóng cẳng tay vẫn dừng ở chỗ cắt cũ); ống trong suốt không được
  vá "chạm nước" (bị mặt biển che phẳng nếu chìm).

## Tư thế

| Tay (`MODEL_HAND_POSES`) | Chân (`MODEL_FOOT_POSES`) |
|---|---|
| `open`, `relaxed`, `fist`, `point`, `pinch`, `grip_tool` (cùng `rest`) | `rest`, `toes_spread`, `hallux_up` |

- Quy ước góc giống `poses.js`. Tay: `wrist [gập, lệch, xoắn]`, `thumb [gập, dạng, xoắn CMC, gập MCP, gập IP]`, `index…pinky [MCP, PIP, DIP, dạng]`. Chân: `ankle`, `hallux [MTP, IP]`, `toes`, `spread`.
- Tay trái và chân phải dùng **cùng bảng góc**. Lưới đã được lật gương sẵn, còn dấu của dạng/xoắn do module tự đổi.
- Bảng hình: `kit/scenes/_modeltest/poses_model_sheet.png`. Hàng 1: open, relaxed, fist. Hàng 2: point, pinch, grip_tool. Hàng 3: chân rest, toes_spread, hallux_up.

## Cầm vật (`graspProp` / `placeGrasp`)

Cơ chế này chạy với mọi đạo cụ có `site(tên) → { p, n }` và `grip = { pose, contacts: { thumb, index }, axis }`. Các đạo cụ trong `props.js` (bấm móng, nhíp, que) đều đã khai sẵn hai thứ này. Cách giải như sau, thuần và tất định:

1. Hướng tay: hướng đệm ngón trỏ → đệm ngón cái căn theo hướng site index → site thumb. Hướng cổ tay → chỗ kẹp căn theo `axis`. `roll` xoay thêm quanh trục kẹp, `slide` dời chỗ kẹp dọc trục.
2. Đẩy tay sao cho **mọi đỉnh da phía gan** của ngón cái nằm ngoài mặt tiếp xúc (mặt phẳng qua site, pháp tuyến n). Da lún tối đa `press` cm; nếu `press` âm thì ngón cách ra. Nhờ đó cạnh ngón không xiên qua vật mỏng.
3. Chia đôi hệ số trộn `GRASP_PRESHAPE[pose] → MODEL_HAND_POSES[pose]` cho đến khi mặt gan đốt giữa và đốt xa của ngón trỏ, ngón giữa vừa chạm mặt site index.

Đặt tay bằng `placeGrasp` mỗi khung, sau khi đã đặt đạo cụ. **Không** để tay làm con của đạo cụ, vì `qa_physics` gom lưới con vào vật cha (xem Giới hạn). Với `press: 0`, cặp tay ↔ đạo cụ đo được 0 mm. Nên giữ `press: 0`. Nếu `press > 0`, `qa_physics` đo độ xuyên theo hướng thoát xiên qua cần mỏng, nên 0,5 mm lún có thể báo thành vài chục mm. `graspProp` luôn đưa `hand.group` về đơn vị trước khi giải, nên kết quả không phụ thuộc khung trước (tất định khi render song song).

## Vật lý (qa_physics) — khai như sau

```js
objects: [{ name: 'tay_mh', role: 'soft', support: 'none' }, { name: 'bam_mong', role: 'solid', support: 'none' }, { name: 'chan_mh_phai', role: 'soft', support: 'fixed' }],
relations: [{ a: 'tay_mh', b: 'bam_mong', type: 'allow_overlap', maxDepthMm: 2.5 }, { a: 'bam_mong', b: 'chan_mh_phai', type: 'allow_overlap', maxDepthMm: 1.5 }]
```

Lưới da kín (đã bịt miệng cắt cổ tay / cổ chân), nên QA đo được trong/ngoài. Công cụ đọc lưới skinned **ở tư thế đã xoay xương** (`getVertexPosition` có áp skinning), nên không phải sửa gì trong công cụ.

## Quy trình GLB

Script `kit/tools/blender/export_human_base.py` (Blender 5.2, chạy nền) xuất ra 4 GLB vào `kit/assets/models/human_base/`. Nguồn và các bước xử lý ghi trong `SOURCE.txt` ở cùng thư mục.

| GLB | Tam giác | Xương |
|---|---|---|
| `hand_r` / `hand_l` | 31 044 (da + 5 tấm móng) | 17 |
| `foot_l` / `foot_r` | 40 430 | 8 |

Tổng dung lượng khoảng 4,7 MB. Nạp xong một tay và một chân mất khoảng 1–2 s. Chụp 1080×1920 mất khoảng 166 ms/khung (6,0 khung/s trong build đầy đủ `_modeltest`), kể cả đọc pixel. Cơ chế cầm tốn thêm khoảng 20 lần đặt tư thế mỗi khung.

Móng là tấm cong theo ngón: vồng ngang, mép bên và gốc lún dưới da thành rãnh và nếp móng, góc đầu bo tròn. Bờ tự do mỏng 0,3–0,6 mm, màu ngà theo `keratin({ freeEdge: 0.935 })`, có đường "cười" cong.

## Giới hạn

- Da không tạo nếp khi gập ngón (skin tuyến tính, không có shape key). Mỗi đỉnh chịu tối đa 4 xương.
- Nếp da quanh móng chỉ có được nhờ tấm móng lún dưới da. Không có lớp biểu bì (cuticle) riêng.
- Ngón cái không đối diện hoàn toàn với ngón trỏ (rig CMC chỉ có gập/dạng/xoắn). Cầm vật mỏng đạt, còn kẹp đầu ngón sát nhau (pinch) thì đệm vẫn hở khoảng 1,7 cm.
- Chưa có thân người. Cẳng tay bị cắt ở khoảng 7 cm trên cổ tay; từ 12/2026 miệng cắt được che bằng `ending` (mục trên, mặc định `'fade'`).
- Về `qa_physics`: ba điểm từng ghi ở đây (lưới con bị gom vào vật cha; độ sâu xuyên đo theo một hướng chung nên tấm mỏng bị kẹp ra 31 mm; `heldBy` bị bỏ qua) **đã được sửa trong công cụ ở đợt cuối** — xem mục qa_physics của `kit/tools/README.md`. Tự kiểm: `projects/_phystest_pairs`. `_modeltest` đạt 0 lỗi, không cần cờ bỏ qua.
