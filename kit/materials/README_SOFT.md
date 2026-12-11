# M7 — Da và mô mềm (`materials/soft.js`)

Vật liệu "thân thể" cho cận cảnh macro: da, mô cắt lớp (thượng bì, trung bì, mỡ, cơ, viêm, mô hạt), mạch máu, dịch ướt
(máu, mủ, nhầy, màng ướt, khum chân giọt), móng (keratin), cùng công cụ hình học (dời theo trường, tiểu thùy mỡ, bó sợi, ống mạch).
Mọi vật liệu là `MeshPhysicalMaterial` vá `onBeforeCompile`. Chúng nhận bóng đổ, đèn và env của M2 như vật liệu chuẩn,
tất định (không random, không đồng hồ: thời gian chỉ vào qua `setTime(t)`) và chạy được với three r186.

Cảnh thử: `scenes/_softtest` (dự án `projects/_softtest`). `params.shot` chọn `tissue` (khối mặt cắt) hoặc `finger` (đầu ngón có móng).
Ảnh so sánh: `compare_tissue.png`, `compare_skin.png`. Ảnh gốc: `ref_*.png`. Khung của ta: `shot_*.png`.

## Dùng nhanh

```js
import { createSoft, displaceByField, domeField, lobules, vesselGeometry, setSoftAttr, dropGeometry, placeOnSurface } from '../../materials/soft.js';
export const config = { look: { preset: 'macro_wet' }, post: { dof: { focus: (t, ctx) => ctx.state.focus, fStop: 11 }, ao: { intensity: 0.85 }, grain: 0.005 } };
export async function setup(ctx) {
  const soft = ctx.state.soft = await createSoft(ctx);           // nạp texture qua ctx.assets, tự gọi ctx.look.useEnv(m, envBoost)
  const der = soft.tissue({ type: 'dermis', wet: 1, inflame: true });
  const sk  = soft.skin({ tone: '#D0AC9C', pores: 1, wetness: 0.08, dir: [1, 0, 0], flush: { amount: 0.55 }, veins: 0.25 });
  const art = soft.vessel({ type: 'artery', pulse: 1, radius: 0.05 });
  const pus = soft.pus();  const nail = soft.keratin({ thickness: 0.35, lunula: 0.75, bed: '#EC9C9A' });  const cut = soft.cuticle();
}
export function update(t, ctx) { ctx.state.soft.setTime(t); }   // nhịp mạch, vệt chảy
export function dispose(ctx) { ctx.state.soft.dispose(); }
```

Các hàm rời (`tissue`, `skin`, `pus`, …) cũng dùng được không qua `createSoft`. Khi đó tự truyền texture
(`loadSkinTextures(ctx)`) và tự gọi `ctx.look.useEnv(m, m.userData.envBoost)`.

## Bảng vật liệu

| Hàm | Tham số chính (mặc định) | Ghi chú |
|---|---|---|
| `skin(o)` | `tone` ('light' = be hồng '#E2C0B0' \| 'mid' \| hex), `pores` 1, `wetness` 0.15, `sss` 1, `scale` 0.35 (đơn vị cảnh / 1 cm), `dir` (trục chi), `flush {color, amount}`, `veins` 0..1, `hair` (chưa hỗ trợ) | Da khô mặc định: roughness 0,45–0,56, thùy rộng mềm, sheen góc lướt. Nếp mịn CÓ HƯỚNG (vân ngang vuông góc `dir`, vân dọc mờ) chỉ lộ ở highlight; lỗ chân lông rất nhỏ, thưa, ngẫu nhiên; loang màu tần thấp hồng/vàng; normal triplanar Skin_Human_002 nhẹ; ửng theo `aSoft.y` |
| `tissue(o)` | `type`: epidermis \| dermis \| fat \| muscle \| inflamed \| granulation; `wet` 1, `translucency` 1, `scale` 1, `dir`, `inflame {color, amount}`, `cap`, `bump` | Vi cấu trúc theo loại: tế bào (Voronoi) / sợi / thớ cơ / nốt viêm. Lớp trong parallax tạo chiều sâu "thạch". Mao mạch triplanar (tự bật cho dermis/inflamed/fat trong `createSoft`) |
| `vesselMaterial(o)` | `type` artery \| vein, `pulse` (1 / 0.3), `radius`, `waves` 2, `speed` 1.15 | Mép mỏng sáng và bão hòa, lõi sẫm, dòng máu parallax chạy dọc ống, sóng phồng theo `uv.x` |
| `blood(o)` | `fresh` 1, `glow` 0 | Đỏ sẫm, clearcoat sắc, tán xạ thuận |
| `pus(o)` | `glow` 0.12, `opacity` 1, `color` '#E8C27E' | Albedo thấp (×0.6) để tone map không nén thành mảng phẳng. Lõi đục (cụm bạch cầu parallax), mép mỏng hổ phách, tán xạ thuận mạnh; phía tối ngả cam + env thấp (0,8) để đáy giọt không thành ô liu |
| `mucus(o)` | `opacity` 0.55, `tint` | Gần trong suốt, không ghi depth |
| `wetFilm(m, o)` | `amount` 1, `follow` 0.5, `ripple` 1, `streaks` 0.5, `dir`, `roughness` | Thêm màng ướt cho vật liệu có sẵn (clearcoat bám dáng lớn, gợn và vệt chảy theo trọng lực) |
| `keratin(o)` | `thickness` 0.5, `translucency` 1, `bed` '#E8A8A0' (null = mảnh cắt rời), `freeEdge` 0.8, `lunula` 0.8, `ridges` 0.5, `gloss` 0.6 (satin) | Giường móng hồng nhìn XUYÊN tấm keratin (nhìn xiên → ngả màu keratin), liềm trắng mờ biên mềm, bờ tự do trắng đục ngà, gờ dọc rất nhẹ, bóng satin (roughness ~0,3) cho một dải phản chiếu dài mềm. Cần `nailGeometry` (uv: u ngang, v dọc) |
| `cuticle(o)` + `cuticleGeometry(fn, …)` | `color` '#E8C4B6', `opacity` 0.8 | Lớp biểu bì mỏng bán trong phủ gốc móng, alpha theo đỉnh mờ dần về mép tự do |
| `softMaterial(cfg)` / `softify(m, cfg)` | xem khối cfg dưới đây | Lõi chung, dùng khi cần vật liệu mềm riêng |

Khối `cfg` của lõi: `sss {wrap, scatter[r,g,b], bleed, curv}`, `trans {color, scale, power, distort, ambient, forward}`,
`thin {base, edge, edgePow, attr}`, `lobe2 {rough, weight}`, `pattern {type: cells|fibers|muscle|pores|mottle, scale, bump, cavity, edge, dir, tint}`,
`depth {deep, edge, amount}`, `inner {amount, depth, scale, contrast, dark, light}`, `cap {tex, amount, scale, depth, color}`,
`coat {follow, ripple, rippleScale, streak, streakScale, flow, roughStreak}`, `mask {color, amount, roughness, clearcoatRoughness, glow}`,
`glow {color, intensity, power}`, `pulse {amp, freq, speed, sharp}`, `tri {normal, color, spec, scale, strength, detail, ...}`, `attr`, `saa`, `roughVar`, `hook`.

### Hình học

| Hàm | Dùng cho |
|---|---|
| `displaceByField(g, fn, {along, smooth})` | Dời đỉnh theo trường `fn(x,y,z,nx,ny,nz) → số \| [dx,dy,dz]`, rồi tính lại pháp tuyến mượt (gộp đỉnh trùng) |
| `domeField({cell, height, blob, …})` / `blobField` | Mặt phồng: cụm vòm hợp mượt (log-sum-exp). Dùng cho trung bì viêm, mặt mỡ, thượng bì |
| `lobules({count, box, rMin, rMax, detail, squash})` | Tiểu thùy mỡ thật (cầu méo, pháp tuyến mượt). Gộp thành 1 geometry |
| `fiberBundle({path, count, radius, strand, twist})` | Bó collagen, bó cơ, dây thần kinh |
| `vesselGeometry(points, {radius, taper, cap})` | Ống mạch có `uv.x` dọc ống (cho pulse) |
| `setSoftAttr(g, fn → [thin, mask])` | Thuộc tính `aSoft`: độ mỏng thêm (thấu quang) và mặt nạ viêm / ửng |
| `dropGeometry`, `meniscus`, `placeOnSurface` | Giọt có chân khum lõm (meniscus) và đặt giọt lên mặt theo pháp tuyến |
| `nailGeometry({width, length, arch, curve, thickness, freeEdge})` | Phiến móng tiết diện thấu kính có vành |

## Kỹ thuật

- **Tán xạ giả (SSS):** wrap lighting theo từng kênh (đỏ loang xa, lam gần Lambert), nhân độ cong màn hình (fwidth normal / fwidth vị trí).
  Mép bóng đổ ngả đỏ: `pow(shadow, 1/(1+bleed·scatter))`.
- **Thấu quang:** kiểu DICE theo độ mỏng (cơ bản + mép nhìn xiên + `aSoft.x`), dùng màu đèn KHÔNG bị bóng che,
  cộng thêm thùy "tán xạ thuận" (`trans.forward`) cho mỡ, mủ và giọt.
- **Ướt:** clearcoat có normal riêng bám dáng lớn và làm phẳng vi chi tiết (`coat.follow`), cộng gợn và vệt chảy.
  Thêm thùy specular thứ 2 và lọc phương sai pháp tuyến (Tokuyoshi–Kaplanyan) trên roughness và clearcoat roughness, nên không lấp lánh răng cưa.
  `envBoost` qua `ctx.look.useEnv` (M2 bỏ qua `envMapIntensity` khi dùng `scene.environment`).
- **Chiều sâu "thạch":** lớp trong parallax theo vector nhìn hệ vật thể, cộng tô màu sâu–mép (`depth`).
- **Vi cấu trúc thủ tục** theo hệ vật thể. Bump theo đơn vị cảnh (dFdx/dFdy), hốc ngả màu ấm sâu (không đen).

## Kết hợp với `macro_wet`

- Đặt `look: { preset: 'macro_wet' }`, `ao.intensity` khoảng 0.85 (AO mặc định làm khe giữa các vòm đen như bùn nứt), `grain` khoảng 0.005
  (vi chi tiết ướt đã đủ nhiễu tần cao; giữ PSNR ghép ≥ 38 dB).
- Khung toàn da sáng hoặc móng: cảnh tự hạ phơi sáng qua `ctx.postOverride = { __m7: true, exposure }` (cùng kênh M5 dùng cho fStop,
  nhường khi công cụ QA ghi đè). Xem `scenes/_softtest/finger_shot.js`.
- Muốn thấy thấu quang: thêm đèn ngược sáng ấm không đổ bóng sau phần mỏng, và đặt `aSoft.x` cao ở chỗ đó.

## Số đo (`_softtest`, 1080×1920, ss = 2, RTX 2060 SUPER)

- Render và đọc pixel: khối mô khoảng 200–250 ms/khung, ngón khoảng 50–120 ms/khung.
- Chụp trong build: khoảng 7,4 khung/giây.
- Xem số build mới nhất trong `projects/_softtest/_work/reports/`.

## Giới hạn

- SSS màn hình của M2 blur màu cuối (dưới ngưỡng highlight), không tách riêng irradiance: bề rộng lớn sẽ làm mờ vân da / tế bào mỡ. Giữ `sssWidth` mặc định, đừng tăng quá ~1,5.
- Thấu quang không dựa trên độ dày thật: không có depth mặt sau. Độ mỏng do mép nhìn xiên và `aSoft.x` do người dựng cấp.
- Chưa có lông (`hair: true` chỉ cảnh báo). Đáy giọt mủ vẫn hơi sẫm (vàng sẫm trong bóng tự đổ).
- Cảnh tự đặt `ctx.postOverride.exposure` cho khung toàn da: da sáng đúng màu sẽ vượt sáng TB 0,56 nếu da chiếm gần hết khung.
- (Đã giải quyết, xem "Thay đổi bởi M2") Lệch ±1 mức phụ thuộc lịch sử vẽ là do backend D3D11; công cụ dùng Vulkan.
- Vật trong suốt (`mucus`) ghi alpha < 1, nên post M2 grade một phần.
- Shader nặng (Voronoi 3D 27 ô, triplanar): HLSL cảnh báo X3595 (đạo hàm trong vòng lặp), vô hại, nhưng nên tránh hàng trăm vật liệu khác nhau.

## SSS màn hình (M2, đã áp dụng)

Pass SSS tách 2 lượt của M2 (`core/post.js`, `core/README_LOOK.md` mục 5b) đọc `mesh.userData.sss` hoặc, nếu mesh không khai, `material.userData.sss`.
Vật liệu tự khai nên không phải làm gì thêm: ghi đè trên mesh (`mesh.userData.sss = 0` để tắt riêng một vật).

## Thay đổi bởi M2 (06/12/2026)

- **Nguyên nhân lệch ±1 mức ở mục Giới hạn đã tìm ra**: lỗi không nằm trong vật liệu mà ở ANGLE D3D11 + driver NVIDIA, vốn thay bản biên dịch shader sau vài giây. Công cụ giờ chạy Chrome với Vulkan: 0/20 lần nạp `_softtest` lệch. Đạo hàm màn hình (`dFdx` bump) chỉ khuếch đại ulp trên D3D11 (`kit/tools/README.md`, mục "Tất định và backend đồ họa"). `tissue.js` không sửa gì về đạo hàm.
- `skin.js`: `userData.sss = o.sss` (mặc định 1), `userData.sssWorld = 0,3 cm × scale × o.sssWidth`, tức bề rộng hồ sơ ±3 mm theo thang cảnh, mặc định ×1,1. `sss.wrap` 0,36 → 0,18.
- `tissue.js`:
  - `tissue()`: `userData.sss` theo loại mô (thượng bì 0,6, trung bì 0,75, viêm 0,8, mỡ 0,8, cơ 0,55, mô hạt 0,7) × `translucency`; `userData.sssWidth = o.sssWidth ?? 0,5` (× `widthWorld` của post = 0,05 R chủ thể).
  - `vessel`: `sss` 0,6, `sssWidth` 0,4.
  - `wrap` của cả hai × 0,5 (`SCREEN_SSS_WRAP`).
- `keratin.js`: móng `sss = 0` (thấu quang do vật liệu tự làm, không nhòe vân móng); `cuticle` `sss` 0,3, `sssWidth` 0,6.
- `wet.js`: không đổi (mủ / máu / nhầy không khai sss).
- Cảnh `_softtest`, cảnh ngón: tông da '#D0AC9C' → '#D2B0B4' (bớt vàng), phơi sáng 0,5–0,42 → 0,505–0,428. Không nâng hơn được: sáng TB của khung ngón đã sát 0,56, vì phông xanh sáng chiếm nửa khung, còn SSS không làm đổi sáng TB. Ảnh `compare_skin.png`, `compare_tissue.png` (trái ref gốc, phải khung mới), `skin_sss_off_on.png` (cận ngón, trái pass tắt, phải bật).
- Mặt nạ SSS vẽ bằng vật liệu cơ bản, nên không có dịch đỉnh (`pulse` của mạch) và `discard`. Ở mép mạch đang phồng, SSS thiếu vài px, không lem sai.

## Đề xuất cho M2 / lõi

1. **Pass SSS màn hình** (Jimenez separable SSS): render mặt nạ "soft" (stencil hoặc MRT từ `userData.softKind`) và profile theo kênh,
   blur khuếch tán chỉ trên vùng da/mô trước tone map. Đây là bước lớn nhất để da đạt mức ảnh thực.
2. **Hook post tùy biến** (`config.post.passes`) để module vật liệu chèn pass riêng mà không sửa M2.
3. **Depth mặt sau** (pass back-face depth) để tính độ dày thật cho thấu quang của ngón, tai, mép mô.
4. `config.post.exposure` nhận hàm `(t, ctx)` như `dof.focus`, để khỏi phải dùng kênh `postOverride`.
5. Tôn trọng `envMapIntensity` theo vật liệu khi dùng `scene.environment`.
