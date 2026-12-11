# M6 — Vật liệu cứng (`kit/materials/`)

Phiên bản `0.1.0` · three r186 · dùng cùng plugin look (M2, `core/look.js`). Không sửa lõi.

## 1. File

| File | Nội dung |
|---|---|
| `hard.js` | Chỉ mục xuất chung + `hardLib(ctx)` (các hàm vật liệu đã gắn ctx). |
| `textures.js` | `TEX_SETS` (danh mục 14 bộ có sẵn), `loadPBR`, `pbrFile`, `colorStats`; lõi shader `applyHard` (UV hoặc triplanar, chuẩn hóa màu, chi tiết thủ tục, mép theo độ cong, chống lấp lánh, phản chiếu sàn); `hardMaterial`; texture chi tiết thủ tục `metalDetail / woodDetail / leatherDetail / microDetail`; hình học `bevelBox`, `bevelCylinder`, `boxUV`. |
| `metal.js` | `steel`, `brass`, `lead`, `castIron`, `rivetGeometry`, `rivet`. |
| `wood.js` | `wood`, `WOOD_SPECIES`. |
| `leather.js` | `leather`, `rubber`, `plastic`, `concrete`, `strap` (đai da có bề dày). |

## 2. Dùng nhanh

```js
import { hardLib, bevelBox, strap, rivet } from '../../materials/hard.js';
export const config = { look: 'metal_show' };          // hoặc studio_soft; M6 hợp với mọi preset
export async function setup(ctx) {                       // GỌI TRONG setup: env của look đã có → useEnv có hiệu lực
  const H = hardLib(ctx);
  const thep = await H.steel({ variant: 'forged', wear: 0.6, scratches: 0.7 });
  const go = await H.wood({ species: 'oak', finish: 'oiled' });
  const khoi = new ctx.THREE.Mesh(bevelBox(0.25, 0.4, 0.25, 0.02), thep);
  khoi.castShadow = khoi.receiveShadow = true; ctx.scene.add(khoi);
}
```
Mọi hàm vật liệu là `async (ctx, opts)` → `MeshPhysicalMaterial`. Có thể chỉnh tiếp `material.color`, `roughness`, `metalness` (nhân vào kết quả map), `clearcoat`…; uniform của lõi ở `material.userData.hard` (vd. `hDet.value.y` = độ xước).

## 3. Bảng vật liệu

Ảnh mẫu: `scenes/_hardtest/ref_close_metal.png` (thép rèn, thép bóng, gỗ thô, gỗ phủ dầu), `ref_close_other.png` (đồng thau, chì, da, nhựa), `ref_wide_t150.png` (cả dãy), `ref_compare_armor.png` (trái: thép/gỗ đoạn thử armor, cột phải của compare_v2 · giữa + phải: M6).

| Hàm | Tham số riêng (mặc định) | Bộ texture | Đặc điểm |
|---|---|---|---|
| `steel` | `variant` `'forged'`\|`'polished'`\|`'brushed'`\|`'blued'`, `wear 0.5`, `scratches 0.5`, `edgeDark 0.25`, `tint`, `rough [min,max]`, `hammer` | Metal038 / Metal032 / Metal009 | F0 xám trung tính hơi ấm (forged 0.56/0.546/0.522 tuyến tính); forged có gợn búa (lõm parabol chồng nhau); xước dài + xước mịn + rỗ + loang trong roughness/normal; mép mòn sáng (wear) / cáu tối (edgeDark); env × 2,3–3,2 |
| `brass` | `wear 0.45`, `tarnish 0.4`, `scratches 0.35` | Metal032 | vàng ấm hơi cũ, loang xỉn, rỗ ngả nâu, mép miết sáng; env × 2,4 |
| `lead` | `oxide 0.5`, `wear`, `scratches 0.4` | Metal046B | xám xỉn, móp nhỏ, oxit sáng loang, metalness 0,92; env × 2,2 |
| `castIron` | `wear 0.5` | Metal046B | tối, sần cát đúc, mép mòn sáng |
| `wood` | `species` `'oak'`\|`'walnut'`\|`'plywood'`\|`'mahogany'`, `finish` `'raw'`\|`'oiled'`\|`'varnished'`, `grainScale 1`, `color` (token), `wear 0.25` | oak_veneer_01 / Wood066 / plywood / wood_table_001 | màu ảnh CHUẨN HÓA về `tokens.COLOR.wood` (giữ biến thiên vân); thớ tưa + lỗ mạch thủ tục chạy theo hướng vân; oiled: tối 14 %, roughness 0,34–0,58, clearcoat 0,3; varnished: clearcoat 1 (r 0,07). `color:'native'` = giữ màu ảnh |
| `leather` | `color '#5E4030'`, `wear 0.4`, `grainScale 1`, `set 'brown_leather'`, `polish 0.12` | brown_leather (hoặc Leather026) | hạt sần rõ (normal), lỗ chân da + nếp mảnh thủ tục, sheen 0,35, mép/chỗ mòn sáng và nhám hơn |
| `rubber` | `color '#262628'`, `wear` | — | nhám 0,82, vỏ cam, bụi bám mép |
| `plastic` | `color '#DCD6CA'`, `gloss 0.6`, `scratches` | — | gloss → roughness 0,58→0,12 + clearcoat; vỏ cam rất nhẹ |
| `concrete` | `color '#9C978F'`, `set` | Concrete034 / concrete_floor_worn_001 | nhám 0,72–0,96, rỗ khí, loang |

Tham số chung (mọi hàm): `triplanar` (mặc định `true`), `scale` (lặp texture / đơn vị cảnh), `detailScale`, `rotation` (rad), `seed`, `env` (hệ số `ctx.look.useEnv`; 0 = env chung), `edgeWidth` (bề rộng vùng "mép", đơn vị cảnh, mặc định 0,03), `normalScale`.

**Đơn vị:** mặc định chỉnh cho cảnh tính bằng mét-ước lệ với vật cỡ 0,1–1 (như `_looktest`, `_hardtest`). Cảnh tính bằng cm (vd. armor, vật cỡ 50): chia `scale`/`detailScale` cho ≈ 30–50 và đặt `edgeWidth ≈ 1`.

## 4. Lõi `applyHard` (dùng cho vật liệu tự viết)

`applyHard(material, cfg)` hoặc `await hardMaterial(ctx, { name, set, params, hard, detail, env })`.
- Texture không gán vào `map/normalMap…` của three mà đi qua uniform riêng → không đụng chunk gốc; `customProgramCacheKey` theo cờ tính năng (các biến thể không dùng nhầm chương trình).
- **UV hoặc triplanar**: triplanar theo toạ độ vật (texture bám vật khi vật chuyển động), normal map triplanar kiểu whiteout (Golus) có sửa dấu mặt âm; chế độ UV dùng khung tiếp tuyến từ đạo hàm.
- **Màu**: `normalize {chroma, contrast}` đổi ảnh màu thành tỉ lệ so với trung bình của chính nó (đo một lần, tuyến tính, canvas phần mềm) rồi nhân `material.color` → trung bình đúng màu chỉ định.
- **Chi tiết thủ tục** (RGB: R loang, G xước, B rỗ + normal riêng) trộn vào màu / roughness / normal / occlusion; tham số `detail.{blotch, scratch, scratchRough, pits, …}`.
- **Mép theo độ cong**: `|dN|/|dP|` (1 / bán kính cong, không phụ thuộc độ phân giải) → `edge.{dark, wear, dust}`. Cần lưới đủ mịn ở mép (bevelBox seg 6 là đủ).
- **Chống lấp lánh**: roughness² += k·|fwidth(normal)|² sau khi áp normal (`specAA`, kim loại 0,8).
- **Phản chiếu sàn** (`floor` 0..1, mặc định 0,8): HDRI không có sàn của look, nên hướng phản chiếu chúc dưới chân trời được nhân màu sàn (floorTint pha xám 85 %), chân trời mềm theo roughness. Đây là điều làm mặt đứng của kim loại đọc ra "thép" thay vì một mảng trắng. Đặt `floor: 0` nếu cảnh có sàn/phông khác hẳn.
- **Occlusion**: AO của bộ (kênh R của arm) + rỗ → giảm gián tiếp khuếch tán / phản chiếu (specular occlusion) + `cavity` lên màu.

## 5. Hình học

- `bevelBox(w, h, d, r, { seg 6, uvScale })` — hộp bo mép bán kính r, lưới dồn vào vùng bo, pháp tuyến giải tích, UV hộp theo đơn vị thế giới.
- `bevelCylinder(radius, height, bevel, { radial 96, arc 6 })` — trụ đáy ở y = 0, hai mép bo.
- `boxUV(geometry, scale)` — UV theo trục trội cho hình không có UV (hình cong: dùng `triplanar`).
- `rivetGeometry({ radius, height })`, `rivet(material, [{ p, n }], { radius, height })` → InstancedMesh đinh tán mũ vòm có gờ chân.
- `strap(points, { width, thickness, normalAt(p,i,t) | side, segments, bevel, caps })` — đai da tiết diện chữ nhật vát nhỏ, mặt tách đỉnh (mép bắt sáng), nắp hai đầu, UV không méo; `normalAt` cho đai áp theo bề mặt cong (vd. pháp tuyến tấm giáp).

## 6. Lưu ý khi dùng với look

1. Gọi hàm vật liệu trong `setup` (sau env). Kim loại tự gọi `ctx.look.useEnv` (r186 bỏ qua `envMapIntensity` khi dùng `scene.environment`). Không có look → vẫn chạy, chỉ thiếu env riêng.
2. Preset hợp nhất: `metal_show` (softbox dài cho vệt phản chiếu). `studio_soft` cũng được.
3. Kim loại bóng + mặt phẳng lớn quay thẳng máy dễ thành mảng trắng/đen: giữ `floor` mặc định, xoay vật lệch 10–15°.
4. Độ sáng khung: cảnh `_hardtest` cần `look.exposure 1.1` để giữ ≥ 0,48 khi máy đẩy vào (kim loại phản chiếu sàn tối hơn).
5. Màu gỗ: albedo trung bình = token. Ảnh ra vẫn ấm/đậm hơn mã hex vì grade của look (điểm đen 0,04 + sCurve + saturation 1,08 làm kênh lam tối đi); cầu trơn màu token cho kết quả y hệt (kiểm bằng `scenes/_hardtest/ref_token.json`). Mặt gỗ lit đo được ≈ (147,106,65) so với token (138,106,74).
6. Hiệu năng: triplanar ≈ 15–20 lần lấy mẫu / điểm ảnh; cảnh 8 mẫu × 2 vật chụp 7–8 khung/giây ở 1080×1920 ss2 (RTX 2060 SUPER). Cần nhẹ hơn: `triplanar:false` với hình có UV tốt.

## 7. Tự kiểm (`scenes/_hardtest`, `projects/_hardtest`)

`node kit/tools/build.mjs _hardtest --port 8853` — 3 s, 8 mẫu (thép rèn, thép bóng, đồng thau, chì / gỗ thô, gỗ phủ dầu, da, nhựa), máy đẩy + orbit chậm. Lần cuối: mọi cổng ĐẠT; tất định 3/3 mốc trùng SHA-256; sáng TB 0,494 (khung 0,490–0,495); gần trắng 3D tối đa 0,64 %; PSNR 38,4 dB. Ảnh cận: `close_metal.json`, `close_organic.json` (params `cam` = máy đứng yên). Lấp lánh: `ref_frames_119_120.png` (2 khung liền, phóng 2×); hiệu bậc hai theo thời gian (|f − (f₋₁+f₊₁)/2|) ở mặt thép 2,6–3,5 mức xám so với 1,5 của phông (grain) — không có đốm nhảy; gỗ 6–7,6 do vân tương phản cao trôi theo máy (đã xem trực tiếp: không nhấp nháy).

Thử khói (một khung, không phải cổng): thép chải, thép xanh, gang, cao su, bê tông, gỗ đỏ phủ vecni, `bevelCylinder`, `strap`, `rivet` và `loadPBR` bộ Poly Haven có arm đều dựng và biên dịch được. Thép chải còn rối, chưa ra vệt chải một chiều. Da trên đai ngả đỏ dưới góc nhìn đó.

Đã thấy một lần lệch ±1 (26 398 kênh, 1 mốc) ở cổng tất định trong lần dựng đầu, các lần sau trùng hoàn toàn — giống hiện tượng đã ghi ở README lõi mục 8 (driver/ANGLE).
