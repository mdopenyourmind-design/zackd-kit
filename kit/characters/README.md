# M10 — Nhân vật, bàn tay, bàn chân

Toàn bộ hình học dựng bằng code (SDF → surface nets → chiếu Newton, skin theo khoảng cách tới đoạn xương), **không dùng mesh tải về**.
Đơn vị: 1 đơn vị cảnh = 1 cm (`metersPerUnit 0.01`, `look.unitScale 0.01`). Hình học và skin dựng MỘT lần trong `setup` (cache theo spec);
`update(t)` chỉ đổi xương, uniform (miệng / mày) và góc mí. Mọi chuyển động là hàm thuần của t (không ngẫu nhiên, không đồng hồ).

## Tệp

| Tệp | Nội dung |
|---|---|
| `sdf.js` | Toán SDF thuần: smin/smax, côn tròn elip, đa giác hóa surface nets (lượt thô + mịn), chiếu Newton, trọng số skin (4 xương lớn nhất). |
| `hand.js` | Bàn tay: `HAND_SPEC` (số đo), `handRig`, SDF (gan / mu / 5 ngón × đốt, nếp gấp lòng bàn tay và khớp, đốt gối, màng ngón, lõm giường móng), `handMeshData` (da + 5 móng skinned), `poseRotations`, `handFK`, `solveThumb` (IK ngón cái). |
| `poses.js` | Thư viện tư thế bằng DỮ LIỆU (`HAND_POSES`: open, relaxed, fist, point, pinch, grip_tool, press, hold_small, thumbs_up), easing, `poseTrack` (slerp từng xương + easing theo đoạn). Ngón cái của pinch / hold_small / fist / point được GIẢI IK lúc nạp module. |
| `foot.js` | Bàn chân: 5 ngón có móng, gan / mu / vòm / gót / mắt cá; `FOOT_POSES`: rest, toes_spread, toes_curl, hallux_up, tiptoe — ngón cái chân (hallux) điều khiển riêng. |
| `skinned.js` | Dựng `THREE.Skeleton` + `SkinnedMesh` từ dữ liệu thuần; đối xứng trái / phải bằng lật Z. |
| `handrig.js` | `createHand`, `createFoot` (THREE), vật liệu da / móng lấy từ `materials/soft.js` (`skin()`, `keratin()`), `userData.sss = 1`. |
| `grasp.js` | `grasp(hand, prop, opts)`: đặt bàn tay để đệm ngón chạm điểm tiếp xúc của đạo cụ, không xuyên (quét + chia đôi theo SDF đạo cụ, ép 0,4 mm), ngón tự do dừng cách 0,6 mm, giải lại ngón cái theo trạng thái đạo cụ (xoay cả tay quanh điểm tựa ngón trỏ nếu cần). Trả `poses` theo trạng thái + khai báo vật lý. |
| `props.js` | Đạo cụ: `clipper` (bấm móng thép: 2 lưỡi + chốt + cần, `setState(0..1)`), `tweezers` (nhíp), `stick` (que gỗ), `stool` (ghế đẩu). Mỗi đạo cụ có `sdf`, `site(tên)`, `grip`. |
| `bodymesh.js` | Nhân vật toàn thân, phần thuần: số đo (~170 cm, đầu 26 cm ≈ 6,5 đầu), bộ xương thân, SDF đầu / mặt, áo phông, quần, giày, tóc khối. |
| `body.js` | `createCharacter` (THREE): da + áo + quần + giày skinned, tóc + mặt gắn xương đầu, 2 bàn tay M10 gắn cổ tay; `BODY_POSES` (standing, pointing, look_hand, sitting, startle, thumbs_up), `EXPRESSIONS` (neutral, surprised, pain, smile), `VARIANTS` a / b / c; thở và chớp mắt giải tích. |

Cảnh dùng chung: `kit/scenes/character_stage/scene.js` — mọi thứ đọc từ `params`.

## API nhanh

```js
import { createHand, createFoot } from '../../characters/handrig.js';
const hand = createHand(ctx, { side: 'right', soft, tone: 'peach' });   // hand.group / mesh / nails / sk
hand.setPose('pinch');                                // tên | object góc | bảng xoay đã tính
const track = hand.track([{ t: 0, pose: 'open' }, { t: 1, pose: 'fist', ease: 'inOutCubic' }]);
hand.setPose(track(tLocal));                           // trong update

import { grasp } from '../../characters/grasp.js';
const g = grasp(hand, prop, { states: [0, 0.5, 1] });  // hand.group và prop.group phải cùng cha
g.placeAt(state, hand.group); hand.setPose(g.poseAt(state));
```

Góc tư thế bàn tay (độ): `wrist [gập, lệch, xoắn]`, `thumb [gập CMC, dạng CMC, xoắn CMC, gập MCP, gập IP]`,
`index|middle|ring|pinky [gập MCP, gập PIP, gập DIP, dạng]`. Ghi đè một phần: `{ base: 'fist', index: [0, 4, 2, 0] }`.
Tay trái = lật gương tự động (cùng dữ liệu góc).

Thân (`BODY_POSES`): góc Euler XYZ theo trục thế giới lúc bind; tay `[X, Y, Z, xoắn]` (cùng dấu hai bên = đối xứng),
`root` dời chậu (cm), `eyes [cúi, quay]`, `hands: { right, left }` = tên tư thế bàn tay.

## Dữ liệu cảnh `character_stage`

```json
{ "scene": "character_stage", "dur": 4, "params": {
  "anchors": ["mong_chan", "ham_bam"],
  "foot":  { "side": "left", "at": [0, 0, 0], "rot": [0, -30, 0], "pose": "rest", "support": "fixed", "cut": [1.4, 3.3] },
  "hands": [ { "side": "right", "hold": "clipper",
               "aim": { "t": [0, 1.6, 4], "hold": 3.0, "from": [7, 4.5, 1.5], "to": [3, 2.2, 0.5], "depth": -0.2 },
               "state": [ { "t": 1.7, "v": 0 }, { "t": 2.5, "v": 1 } ] } ],
  "character": { "variant": "a", "poses": [ { "t": 0, "pose": "look_hand" }, { "t": 2.5, "pose": "startle", "ease": "outCubic" } ],
                 "expr": [ { "t": 0, "expr": "neutral" }, { "t": 2.1, "expr": "surprised", "dur": 0.15 } ] },
  "props": [ { "type": "stool", "at": [0, 0, -3] } ],
  "camera": { "preset": "push_macro", "target": [21, 3, 16], "subject": { "center": [22, 5, 16.5], "size": [16, 10, 12] } } } }
```

- `hands[i]`: `side`, `pose` hoặc `poses: [{ t, pose, ease }]`, `at` / `rot` (độ, Euler YXZ) hoặc `path: [{ t, at, rot }]`;
  `hold: 'clipper'|'tweezers'|'stick'` → tự `grasp`; `state` = trạng thái đạo cụ theo t; `aim` = tự đưa miệng hàm bấm tới mép tự do móng ngón cái chân
  (lệch `from` / `to` tính trong hệ ngón: x dọc ngón ra ngoài, y lên mu, z ngang; `depth` = độ sâu mép móng trong miệng hàm, âm = ngoài).
- `foot`: `side`, `at`, `rot`, `pose | poses`, `support`, `cut: [t0, t1]` (cửa sổ cho phép lưỡi bấm chạm móng ≤ 1,2 mm).
- `character`: `variant` (a | b | c | object `{ tone, hair, hairStyle, shirt, pants, shoes, eyes }`), `at`, `rot`, `poses`, `expr`, `seed`.
- `anchors`: chỉ khai các neo CHỦ THỂ này (QA vùng an toàn kiểm mọi neo khai ra). Neo có: `tay`, `ham_bam`, `mong_chan`, `ban_chan`, `mat`, `dau`, `nguoi`, `tay_nv`, `chu_the` (= `params.focus`).

## Vật lý (qa_physics)

Cảnh tự khai: tay = `soft`; đạo cụ đang cầm = `solid` với `heldBy` = tên tay; bàn chân `soft`, móng ngón cái chân `solid`
(`allow_overlap` với da chân — móng nằm trong lõm giường móng); lưỡi bấm ↔ móng `allow_overlap` trong `foot.cut`, `maxDepthMm 1.2`.
Nhân vật = một vật `soft` (Group). Các móng tay và móng ngón nhỏ `userData.qaIgnore` (thuộc cùng vật với da).

## Lưu ý

- Không có asset ngoài: mọi lưới do code sinh, không cần LICENSE. `_research/29_lee-perry-smith-head` không dùng.
- GLTFLoader vendor (r178) chạy được trên three r186 (thử bằng `kit/scenes/_chartest/gltf_probe.js` với một mẫu CC0 trong `_research`, chỉ để thử).
- Thời gian dựng (node): bàn tay ≈ 4 s, bàn chân ≈ 2,5 s, nhân vật ≈ 1,2 s (cache theo spec trong module).
- Dải mặt (miệng, răng, mày) trộn hình bằng shader riêng (`uMorphW`); pháp tuyến lấy từ hình mở nhất để tránh NaN.
