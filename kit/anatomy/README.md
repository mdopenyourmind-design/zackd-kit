# M9 — Giải phẫu (kit/anatomy)

Khối mô 3D cắt lớp kiểu video giải thích y học: da nhiều lớp có khối thật, lông và nang lông, mạng mạch máu, dị vật, ổ mủ, mặt cắt động có nắp.
Dùng Three.js r186 và vật liệu mềm M7 (`kit/materials/soft.js`). Mỗi khung là hàm thuần của t: hình học dựng **một lần** trong setup, còn `update(t)` chỉ đổi morph, uniform và biến đổi. Mọi ngẫu nhiên đều có seed (không dùng `Math.random`, không dùng `Date`).

| File | Nội dung |
|---|---|
| `anatomy.js` | `buildAnatomy(ctx, spec)` dựng cả cảnh từ dữ liệu, `sweatGland`, re-export mọi API dưới đây |
| `skin_block.js` | `skinBlock(ctx, soft, opts)`: khối da kín từng lớp, relief mặt cắt, morph `dent` / `swell` / `push`, mặt nạ viêm, tiểu thùy mỡ |
| `hair.js` | `planHairs`, `hairFollicle`: sợi lông thuôn, nang phồng, bao rễ, tuyến bã, cơ dựng lông, da lõm quanh chân lông |
| `vessels.js` | `vesselNetwork`: cây mạch có seed (động mạch, tĩnh mạch, mao mạch), xung chạy; `bloodCells` (tùy chọn) |
| `foreign.js` | `planForeign` / `foreignBody` (dằm gỗ `splinter`, gai `thorn`, kim loại `metal`); `planAbscess` / `abscess` |
| `cutaway.js` | `cutaway(ctx, opts)`: mặt cắt động có nắp cho vật kín bất kỳ |
| `shade.js` | `shadeUniforms` / `shadeMaterial` / `wetBelow`: bọc vật liệu mô (không sửa kit/materials). Tối dần xuống dưới và về hai mép; viền sáng ướt và bóng tiếp xúc ở ranh lớp (ranh nướng vào DataTexture); loang màu; tâm viêm đỏ thẫm, xa thì hồng nhạt; phần dị vật nằm dưới da tối và ướt hơn. Áp dụng cho cả nắp cutaway |
| `geo.js` | Công cụ hình học: `tube`, `lathe`, `grid`, `resample`, `addMorphs`, `mergeIndexed`, `weld`… |
| `../scenes/anatomy_block/scene.js` | Cảnh dùng chung, khai hoàn toàn bằng `params.anatomy` |

Đơn vị là mét-cảnh (khối mặc định rộng 2,4, sâu 1,2). Mặt cắt trước nằm ở `z = Z1` (mặc định 0,3) và nhìn về +z. Trục y hướng lên.

## 1. Dùng nhanh: cảnh chỉ bằng dữ liệu

```json
{ "id": "splitter", "scene": "anatomy_block", "dur": 5,
  "params": {
    "anchors": ["foreign_splinter_mid", "abscess"],
    "anatomy": {
      "seed": 11,
      "block":   { "layers": { "corneum": 0.02, "epidermis": 0.09, "dermis": 0.62, "fat": 0.5, "muscle": 0.3 } },
      "hairs":   { "seed": 31, "face": [{ "x": -0.4, "tilt": -13 }], "top": { "count": 12 } },
      "foreign": { "type": "splinter", "entry": [0.0], "angle": 30, "depth": 0.56, "t0": 0.35, "t1": 1.25 },
      "abscess": { "radius": 0.1, "t0": 1.7, "t1": 4.8 },
      "inflame": { "t0": 1.0, "t1": 4.6, "amount": [0, 4], "radius": 0.26 },
      "swell":   { "at": "entry", "t0": 1.4, "t1": 4.9, "height": 0.06 },
      "vessels": { "seed": 7, "face": { "embed": 0.3 }, "layers": ["dermis", "fat"],
                   "trunks": [{ "kind": "artery", "radius": 0.034, "at": 0.24 }, { "kind": "vein", "radius": 0.044, "at": 0.1 }] },
      "focus": "abscess",
      "subject": { "center": [0.12, 1.23, 0.3], "size": [1.0, 0.9, 0.3] }
    },
    "camera": { "subject": { "center": [0.12, 1.23, 0.3], "size": [1.0, 0.9, 0.3] },
                "shots": [{ "t0": 0, "t1": 5, "preset": "push_macro", "target": [0.12, 1.23, 0.3],
                            "from": { "fill": 0.34, "azim": -9, "elev": 11 }, "to": { "fill": 0.46 }, "fStop": 9 }] } } }
```

Ví dụ đầy đủ có 2 cảnh và nhãn tiếng Đức: `projects/_anatest/project.json`.

- `params.anchors`: danh sách anchor mà cảnh trả ra. qa_safe kiểm **mọi** anchor được trả, nên chỉ giữ anchor của chủ thể. Bỏ trống thì trả tất cả.
- `anatomy.focus`: tên anchor (hoặc `[x, y, z]`) dùng làm điểm lấy nét DOF. `anatomy.subject` là hộp chủ thể cho qa và camera.
- Không có `params.anatomy` thì cảnh dùng `DEFAULT_SPEC` (dằm gỗ, viêm, ổ mủ).
- Thời gian (`t0` / `t1`) trong `anatomy` tính theo t **của cảnh**. Nhãn trong `text.labels` tính theo t **toàn phim**.

## 2. `spec` của `buildAnatomy`

| Khóa | Ý nghĩa (mặc định) |
|---|---|
| `block` | Truyền thẳng vào `skinBlock` (mục 3) |
| `hairs.face[]` | Lông nằm trên mặt cắt: `{x, tilt (độ), length, shafts (1–2), side (±1), bulb}` |
| `hairs.top` | Lông rải trên mặt da: `{count, zRange:[z0,z1], length:[a,b], radius, seed}` |
| `hairs.maxRise` | Ngọn lông (mọi loại) không cao quá mặt da + maxRise (giữ lông ngoài vùng 15 % trên khung) |
| `foreign` | `{type:'splinter'\|'thorn'\|'metal', entry:[x], angle (độ so với pháp tuyến), depth, length, width, t0, t1, seed}` |
| `abscess` | `{radius, t0, t1, at:[x,y] (mặc định ở mũi dị vật), embed (0,12·R), push (0,25·R), wall (vỏ mô viêm ôm túi mủ, mặc định bật), wallColor, glow, head:{scale,t0,t1}}` |
| `inflame` | `{t0, t1, amount:[a0,a1], radius, at:'abscess'\|[x,y,z], color, skinColor, yScale}`: vùng đỏ lan dần |
| `swell` | `{at:'entry'\|[x,z], t0, t1, height, radius, fall, face:{y,r,amount}\|false}`: mặt da và mặt cắt phồng lên |
| `sweat[]` | Tuyến mồ hôi `{x, seed, coil, radius, lift}` |
| `vessels` | Mục 5. Thêm `layers:[lớp đầu, lớp cuối]`, `trunks[].layer/at/x/z`, `zRange`, `face:{embed}` |
| `cut` | `{plane:{normal, from, to, t0, t1, ease}, clipHairs (true), clipVessels (false)}` (mục 7) |
| `shade` | Tô chiều sâu (`shade.js`): `{rim, rimW, shadow, shadowW, depth, edge, back, mottle, mottleScale, focus, focusR, redden, lighten}` hoặc `false`. Tâm viêm mặc định là ổ mủ; `redden` tăng theo tiến độ viêm |

Kết quả trả về: `{group, block, hairs, vessels, foreign, abscess, cut, soft, update(t), anchors(), physics(), focusAt(t, name)}`.

Anchor có sẵn: `block_face`, `skin_top`, `hair{i}_bulb` / `_tip`, `foreign_<type>_tip` / `_entry` / `_mid`, `abscess`, `vessels_artery`, `vessels_vein`, `vessels_branch`, `vessels_capillary`, `sweat_*`.

## 3. `skinBlock(ctx, soft, opts)`

- `size {w, d}`, `front` (= Z1), `layers {corneum, epidermis, dermis, fat, muscle}` là độ dày. Đặt `muscle: 0` để bỏ lớp cơ.
- `papillae {amp, scale}` (nhú bì), `waves` (độ uốn của ranh lớp), `relief` (độ gồ của mặt cắt; 0 là phẳng), `res` (mật độ lưới; 1 ≈ 480 cột).
- `lobules {big, mid, small, seed}` hoặc `false`: tiểu thùy mỡ ba cỡ, đặt bằng loại bỏ, có thể tránh vùng cấm (`addLobules(keepout)`).
- `morphs {dent, swell, push}`: trường biến dạng dựng sẵn thành morph target tương đối. `block.setMorph(name, v)` đổi theo t, không dựng lại hình học.
- `inflame`: mặt nạ viêm ghi vào `aSoft.y`, cường độ đặt bằng `block.setInflame(a)`.
- Mỗi lớp là **vỏ kín** (mặt trước, hai bên, sau, trên, dưới), nên cắt từ hướng nào cũng không hở và không lộ mặt sau đen.
- API: `y(layer, x, z)`, `yBot`, `faceZ(x, y)` (z thật của mặt cắt có relief, dùng cho vật bám mặt cắt), `bounds(from, to, margin)`, `layerAt`, `deform(geo)` cùng `track(mesh)` (cho vật khác dùng chung biến dạng của khối), `physics()`.

## 4. Lông: `hairFollicle(ctx, block, plan, {soft})`

Gồm sợi thuôn nhọn (gộp thành một mesh `hair_shafts`), bầu nang tối, bao rễ, tuyến bã và cơ dựng lông. Độ nghiêng ngẫu nhiên lấy từ seed. Da lõm quanh chân lông nhờ `dimples` và `holes` mà `planHairs` đưa cho khối.

## 5. Mạch: `vesselNetwork(ctx, opts)`

- `bounds {x, z, yMin(x,z), yMax(x,z)}` là khối chứa; ngọn mạch bị lái và kẹp lại nên không chui ra ngoài. `trunks[] {kind, radius, from, to, wander}`.
- `levels` (3), `spacing`, `ratio` (bán kính con / cha, 0,62), `lengthRatio`, `rise`, `branchUpBias`, `wiggle`, `freq`, `maxLen[]`, `branchProb[]` (xác suất giữ nhánh theo cấp), `seed`.
- **Không bắt chéo:** nhánh mới chạm nhánh đã có (cách nhau < r₁ + r₂ + `clearance`) thì bị bỏ cùng các nhánh con. Trong chế độ bám mặt cắt, nhánh đi qua thân hoặc nhánh cấp 1 khác loại thì **lặn vào mô** (tâm lùi 2,4 r) rồi trồi lại, không bắt chéo trên mặt cắt. `obstacles [{a, b, r}]` là vật cản theo xy; `buildAnatomy` tự thêm đường đi của dị vật, nang lông và ổ mủ.
- `capillaries {radius, spacing, length:[a,b], fork, depth}`: cành mao mạch mảnh mọc dọc các nhánh động mạch, chỉ trong phần trên của khối chứa (`depth` tính từ mép trên), có thể rẽ đôi một lần.
- Ống bám mặt cắt đi theo **bao trên mượt** của relief, nên không lượn sóng theo gồ nhỏ. Phân đoạn dọc dày (khoảng 0,3 r), nên bóng đổ liền mạch.
- `pulse {artery, vein, capillary, waves, speed}`: nên dùng `waves` thấp (0,7) để không thành vệt "ống tre".
- `face {zAt, embed}`: mạch **bám mặt cắt**, tâm ống đặt ở `faceZ − embed·r` theo relief thật, nên mạch nổi nửa khối trên mặt cắt.
- Vật liệu `soft.vessel` có xung `pulse {speed, waves, artery, vein, capillary}`; tĩnh mạch chạy ngược chiều và chậm hơn. Có thể ghi đè màu bằng `arteryColor`, `veinColor`, `capillaryColor`.
- Trả về `centerlines[] {kind, level, points, r0, r1, length}`, `pointAt`, `anchors`, `physics`, `update(t)`.

## 6. Dị vật và ổ mủ

- `foreignBody` tịnh tiến dị vật dọc trục theo `t0..t1` (ease out). Morph `dent` làm da lõm, mô hai bên bị ép thành gờ, và mặt cắt có rãnh để dị vật luôn hiện.
- `abscess`: khối mủ có cục (vật liệu `soft.pus`), lớn dần theo t. Morph `push` ép mô ra xa và là phẳng relief quanh ổ mủ.

## 7. Mặt cắt có nắp: `cutaway(ctx, opts)`

```js
const cut = cutaway(ctx, {
  parts: [{ name: 'skin_dermis', object: dermisGroup /*, cap: material */ }],   // khối KÍN, có nắp
  clip:  [lobules, hairs],                                                      // chỉ bị cắt, không nắp
  plane: { normal: [0, 0, -1], from: [0, 0, 0.38], to: [0, 0, -0.04], t0: 0.1, t1: 2.4 },  // hoặc (t) => ({normal, point})
});
// trong update(t): cut.update(t)
```

Lõi tắt stencil, nên dùng **stencil giả**:
1. Mỗi khung vẽ proxy của các phần vào một render target RGBA8 (cỡ RW×RH): r = id phần, g = 1 nếu mặt gần nhất sau mặt cắt là mặt SAU.
2. Nắp là một tấm phẳng mang vật liệu của phần (dựng lại từ `softCfg` và dùng chung uniform, nên viêm và thời gian khớp nhau). Nắp chỉ giữ điểm ảnh có id khớp và g = 1.
3. Nắp ghi depth đúng mặt phẳng, nên AO, DOF và mạch đứng trước mặt cắt đều đúng.

Pass này chạy qua `ctx.hooks.onAfterUpdate`, sau khi camera đã chốt. Nắp có `lookIgnore` / `camIgnore`, và `physics` của nắp là `ghost`.

## 8. Khai báo vật lý (`config.physics`)

Cảnh trả `config.physics = (ctx) => anat.physics()`, là mảng `{name, object, role, …}`:

| Trường | Ý nghĩa |
|---|---|
| `role` | `'soft'` (mô, mạch), `'solid'` (lông, dị vật), `'liquid'` (mủ), `'ghost'` (nắp mặt cắt, bỏ qua) |
| `contained_within` | Tên vật chứa nó (tiểu thùy trong `skin_fat`, mạch trong `skin_dermis`, mủ trong `skin_dermis`) |
| `intentional_embed` | Các vật mà nó **cố ý** cắm xuyên (lông và dị vật xuyên `skin_corneum` / `skin_epidermis` / `skin_dermis`) |
| `allowOverlapWith` | Các vật được phép chồng lấn (lớp kề nhau, mạch với lớp chứa) |
| `support` / `touching` | `'fixed'` cho các lớp da, mạch, lông và nang (khối mẫu cố định; các lớp xếp chồng bằng chung hàm ranh nên không có khe theo cấu tạo). `restsOn` ghi lớp nằm dưới để tham khảo. `touching` = các lớp kề |

Khai báo có chủ ý (để qa_physics đạt 0 lỗi và chạy dưới 15 s ở tầng 1b):
- Động mạch, tĩnh mạch và mao mạch được `allowOverlapWith` lẫn nhau: mao mạch nối vào ngọn động mạch, còn trong chế độ bám mặt cắt các mạch bắt chéo trên cùng một mặt. Ống tuyến mồ hôi và mạch cũng được phép chồng nhau.
- Tiểu thùy mỡ và mao mạch dùng `role: 'ghost'`: chúng là trang trí, rất nhiều tam giác, và nằm trong lớp chứa theo cách đặt (tiểu thùy chừa đáy 1,3 r và tránh đường tâm mạch). Đặt `vessels.checkCapillaries: true` nếu muốn kiểm cả mao mạch.
- Còn lại 2 cảnh báo `INTERSECT_UNMEASURED` (tuyến mồ hôi hoặc ổ mủ với `skin_dermis`): mỗi lớp da là vỏ kín ghép từ 5 tấm có mật độ lưới khác nhau, nên phép thử cạnh-đôi của công cụ không coi là lưới kín và không đo được độ sâu chứa.

## 9. Giới hạn đã biết

- Nắp mặt cắt chỉ đúng khi phần được cắt là khối kín. Vật bị cắt trong `clip` không có nắp, nên mạch bị cắt sẽ hở ống; vì vậy mặc định mạch không bị cắt mà đứng trước mặt cắt.
- Relief mặt cắt là tĩnh, chỉ có morph thay đổi theo t. Tiểu thùy không có biến dạng `push`.
- Mạch bám mặt cắt được đặt theo `faceZ` lúc chưa biến dạng; vùng có rãnh hoặc ổ mủ được bù bằng `deform`.
- `bloodCells` có sẵn nhưng hai cảnh mẫu không dùng.

## 10. Đề xuất cho module khác

- **M7 (vật liệu):** thêm `soft.hair()` (keratin sẫm, có sheen dị hướng) thay cho `hairMaterial` tự dựng trong `hair.js`. Thêm tùy chọn để xung mạch vừa phồng vừa **sáng lên** (emissive theo uPulse), vì biên độ 0,06·r khó thấy ở cỡ cảnh rộng. Thêm hook `discardMask` chính thức cho nắp cutaway thay vì vá `onBeforeCompile`.
- **Lõi:** cho phép tùy chọn stencil trên sceneRT (cutaway sẽ khỏi cần thêm một lượt vẽ). Cho phép `params.post` ghi đè `config.post` theo từng cảnh, ví dụ bán kính AO cho cảnh macro.
- **M5 (camera):** thêm preset `cross_section`, góc thấp nhìn thẳng mặt cắt, kèm `fill` theo bề rộng khối.
