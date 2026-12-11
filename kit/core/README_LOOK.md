# M2 — Ánh sáng, nền, hậu kỳ (`core/look.js`)

Phiên bản `0.2.0` · three r186 · plugin cắm vào hooks của lõi M1, không sửa lõi.

## 1. File

| File | Nội dung |
|---|---|
| `look.js` | Plugin `install(kit)`: vá bóng mềm, gắn `setEnvironment` (phông + sàn + env), `setLights`, `setPost`. Export lại `LOOK_PRESETS, BLOOM_LAYER, markBloom, resolveLook, resolvePost`. |
| `lights.js` | Preset, gom cấu hình (`resolveLook`), rig key/hemi/rim/kicker theo hệ camera, shadow map ôm sát chủ thể, bóng mềm "contact hardening". |
| `env.js` | Env PMREM từ HDRI (gain + kẹp đỉnh), softbox chính của HDRI xoay trùng hướng key, tấm sáng mềm (strips) theo camera, dự phòng RoomEnvironment; `useEnv()` cho vật liệu cần phản chiếu mạnh. |
| `backdrop.js` | Phông gradient `COLOR.bgCenter/bgMid/bgEdge` (alpha 0 = giữ đúng màu token) + sàn `floorTint` nhận bóng, mờ dần về đúng màu phông tại từng điểm ảnh (không đường chân trời). |
| `ao.js` | AO từ depth, 2 bán kính theo đơn vị thế giới, IGN cố định theo điểm ảnh, blur theo độ sâu tương đối. |
| `post.js` | Chuỗi: AO → lọc SS×SS xuống W×H → SSS (vật khai `userData.sss`) → DOF → nhòe hướng whip (`camera.userData.whip`) → bloom (chỉ `BLOOM_LAYER`, có kiểm che khuất) → Neutral (điểm đen tham số) → saturation / sCurve → vignette ≤ 12 % → grain tất định → sRGB. Lớp chữ / overlay do lõi ghép SAU post → không bao giờ bị nhòe. `stats()` cho QA. |

## 2. Bật look cho một cảnh

`project.json`: `"plugins": ["core/look.js"]` (hoặc `index.html?scene=x&plugins=core/look.js`; leader có thể thêm vào khối `kit-plugins` của `index.html`).

```js
export const config = {
  look: 'studio_soft',                                   // hoặc { preset: 'metal_show', key: { angle: 6 }, backdrop: { floor: false } }
  post: { dof: { focus: 'subject', fStop: 5.6 }, bloom: { strength: 0.4 } },
};
export async function setup(ctx) {
  // ctx.look có sẵn (env.setup chạy trước scene.setup)
  ctx.look.markBloom(glowMesh);            // vật phát sáng nhận bloom (emissive tuyến tính > ngưỡng 1,0)
  ctx.look.useEnv(steelMaterial, 2.6);     // kim loại: env × 2,6 (xem mục 5)
}
```
Cảnh KHÔNG cần tự dựng sàn, phông, đèn, env. Nếu cảnh tự có sàn: đặt `look.backdrop.floor = false` (sàn look được hạ 0,1 %·R nên không z-fight, nhưng mép sàn của cảnh sẽ lộ).

## 3. `config.look`

| Khóa | Mặc định | Ý nghĩa |
|---|---|---|
| `preset` | `studio_soft` | `studio_soft`, `macro_wet` (key mềm hơn + kicker ấm + env 1,35× + DOF f/2.8), `metal_show` (softbox dài sáng, mép rõ), `xray` (key 0,38×, rim 2×, trời lạnh) |
| `subject` | tự đo | `{ center:[x,y,z], radius }` vùng chủ thể: shadow camera, bán kính AO, vùng sàn. Không khai thì dùng `config.lights {target, radius}` (hợp đồng lõi), không có nữa thì hợp khối bao các mesh `castShadow` ở 5 thời điểm của cảnh |
| `lock` | `true` | `true`: hướng đèn + xoay env tính MỘT lần từ tư thế camera giữa cảnh (bóng không trôi). Số = tLocal dùng để khóa. `false`: theo camera từng khung |
| `key` | tokens.LIGHT.key × preset | `{ color, intensity, dirCam:[x,y,z] (hệ camera), angle (độ, đường kính góc nguồn → độ loe bóng; 10 ở studio_soft), shadowMap, bias, normalBias, softShadow:false }` |
| `hemi` | tokens | `{ sky, ground, intensity }` |
| `rim` | tokens | `{ color, intensity, dirCam, minY:0.22 }` hoặc `false`. `minY` giữ rim trên sàn khi máy nhìn từ trên |
| `kicker` | chỉ macro_wet | `{ color, intensity, dirCam }` hoặc `false` (không đổ bóng) |
| `env` | `hdri/studio_small_08_2k.hdr` | `{ file, intensity (0,32 × preset), gain 1.3, max 6, strips:[{az, el, w, h, intensity, color, soft}], rotation:'camera' \| số độ (khóa theo thế giới), rotationOffset, alignKey:true, hdriKeyAz }` hoặc `false`. `az` của strip: 0 = phía camera, + = phải camera |
| `backdrop` | có phông + sàn | `false` hoặc `{ floor:true, floorY:0, fade:[r0,r1] (tự: 1,4R → 5,5R), floorCenter:[x,z], shadowColor '#0B3466', shadowOpacity 0.55, floorFalloff 0.1, gradientCenter [-0.06,0.2], inner, outer, shapeY 0.82, floorMix 0.25, center/mid/edge/floorColor }` |
| `exposure` | 1 | nhân sáng phần 3D (phông không đổi) |
| `unitScale` | 1 | mét / đơn vị cảnh (cho DOF theo f-stop) |

## 4. `config.post` (mỗi khóa: `false` = tắt, `true`/bỏ trống = mặc định, object = ghi đè)

**Thứ tự ưu tiên** (cao → thấp): `ctx.postOverride` của công cụ QA › `camera.userData` (M5) › `config.post` › preset › `tokens.POST`.
Camera (M5) đặt theo từng khung: `userData.fStop` hoặc `userData.aperture` (có là BẬT DOF với khẩu độ đó), `userData.focusDistance` hoặc `userData.focus` (độ sâu nhìn, đơn vị thế giới), `userData.whip = { px, dir:[x,y] }`. M5 đã bỏ kênh cũ `ctx.postOverride = { __m5: true, … }`. Nếu còn gặp cờ đó (bản cũ), post vẫn hiểu là dữ liệu camera, không phải ghi đè QA.

| Bước | Mặc định | Tham số |
|---|---|---|
| `ao` | bật | `intensity 1.25, radius 0.32·R, radius2 0.07·R` (đơn vị thế giới), `intensity2, bias 0.1, maxPx 160`, `refDepth` (độ sâu đổi bán kính → px; mặc định = khoảng cách tới chủ thể, tính 1 lần/khung) |
| `dof` | tắt (bật khi camera có `fStop`/`aperture`) | `focus: 'subject' \| số (độ sâu nhìn) \| [x,y,z] \| (tLocal, ctx) => …`; `fStop 4` (cảm biến dọc 36 mm, tiêu cự suy từ fov) hoặc `aperture` (px CoC ở 1080 khi vô cực); `maxBlur 14` px@1080; `unitScale` |
| `motion` | bật, chỉ chạy khi `camera.userData.whip.px ≥ 0,5` | `whip: true, maxPx 60` (px@1080). Hộp 24 mẫu dọc `dir` (y xuống), dài đúng `px` = vệt trong một khung (màn trập 180° của M5), lệch mẫu theo IGN cố định, nội suy song tuyến tự viết. Không whip → không tốn pass |
| `sss` | bật, chỉ chạy khi có mesh `userData.sss > 0` đang hiện | xem mục 5b |
| `bloom` | bật nếu có vật `markBloom` | `threshold 1.0, strength 0.35` (tokens.POST.bloom), `radius 1`, `source 'layer'` (`'scene'` = lọc ngưỡng toàn cảnh, không khuyên dùng) |
| `grade` | tokens.POST | `blackPoint 0.04` (điểm đen của Neutral), `saturation 1.08, sCurve 0.18` (chỉ phần 3D) |
| `vignette` | 0.12 | số ≤ 0,12 (bị kẹp) |
| `grain` | 0.015 | biên độ grain tam giác, hash(điểm ảnh, số khung) — cũng là dither chống banding phông |
| `exposure` | 1 | như `look.exposure` |
| `view` | — | QA: `'ao'`, `'coc'` hoặc `'sss'` (mặt nạ: đỏ = cường độ) xuất bộ đệm thay ảnh |

`config.post = false` → chỉ tone map + sRGB. Công cụ QA ghi đè không sửa cảnh: `ctx.postOverride = { ao: false }` (vd. `KIT.engine.instances[0].ctx.postOverride`). `KIT.engine.post.stats()` → `{ fgBlurPct, blurPct, focus, cocScalePx, fStop, whipPx, sssObjects }` của khung vừa vẽ (mờ tiền cảnh = CoC < −1,5 px@1080).

## 5. Điểm M6 / M7 (vật liệu) cần biết

1. **Phản chiếu env**: three r186 BỎ QUA `material.envMapIntensity` khi vật dùng `scene.environment` (cường độ chung 0,32 — thấp cho kim loại / mô ướt). Muốn mạnh hơn: `ctx.look.useEnv(material, factor)` (gán envMap riêng, cường độ = 0,32 × factor, tự xoay đồng bộ với env). Thép ở `_looktest` dùng 2,6. Cần gọi trong `setup` (sau env, trước khi đèn khóa).
2. **Alpha = "độ 3D"**: post coi alpha 0 trong sceneRT là phông (không tone map/grade). Vật liệu đục phải ghi alpha 1 (mặc định). Vật trong suốt ghi alpha < 1 sẽ bị grade một phần — chấp nhận được; đừng ghi alpha 0 cho vật thật.
3. **Bloom chỉ qua `markBloom`** (layer 10, vẫn vẽ ở layer 0). Emissive phải > 1,0 tuyến tính mới loe. Vật không đánh dấu dù emissive cao cũng không bloom (đúng STYLE_BIBLE). Bloom có kiểm che khuất bằng depth.
4. **Bóng**: chỉ key đổ bóng (4096, ôm sát vùng chủ thể). Vật đổ bóng phải `castShadow = true` và nằm trong vùng chủ thể (khai `look.subject` nếu vật bay ra xa). `shadow.radius < 0` là chế độ contact-hardening của M2; đèn khác (M11 kicker) dùng `radius ≥ 0` = PCF 40 mẫu bán kính cố định (texel). Vật "mọc" bằng discard cần `customDepthMaterial` cùng discard (STYLE_BIBLE 3.2).
5. **AO là screen-space**: chỉ tối khe ≥ vài px. Lỗ chân lông, thớ gỗ, xước kim loại phải nằm trong normal/roughness/AO map của vật liệu. AO ngả lạnh nhẹ (`pow(ao, [1, .96, .88])`).
6. **Màu và độ sáng**: Neutral nén highlight từ 0,76; giữ albedo trong khoảng token (da `skinMid` …). Độ sáng trung bình khung do phông quyết định phần lớn (≈ 0,52 ở cảnh thử); vật liệu quá tối (albedo < 0,04) sẽ tạo mảng đen bệt.
7. **Sàn của look không chiếu sáng** (màu token cố định + bóng + AO). Vật liệu không cần tự dựng sàn.

## 5b. SSS — tán xạ dưới bề mặt trong không gian màn hình (cho M7: da, mô mềm)

**Giao diện cho vật liệu** (không cần import gì):
```js
mesh.userData.sss = 0.8;        // 0..1 cường độ (không có / 0 = không tán xạ). Nhân vào bề rộng.
mesh.userData.sssWidth = 1.5;   // tùy chọn, hệ số nhân bề rộng của riêng vật này (mặc định 1)
```
Không có mesh nào đang hiện mang `sss > 0` → pass tắt hẳn (0 ms). Đặt trên chính Mesh (không phải Group).
Vật liệu cũng có thể tự khai trên `material.userData` (cùng tên khóa); mesh khai thì thắng (`mesh.userData.sss = 0` tắt riêng vật đó).
`userData.sssWorld` (mesh hoặc vật liệu) = bề rộng TUYỆT ĐỐI theo đơn vị thế giới (ứng với hồ sơ ±3 mm), thay cho hệ số `sssWidth`. Vật liệu biết thang cảnh dùng cái này: `skin()` đặt `0,3 × scale × 1,1`.
Vật liệu da / mô của M7 đã tự khai (`skin` 1, `tissue` 0,55–0,8, `vessel` 0,6, `cuticle` 0,3, móng 0); xem README_SOFT.md, "Thay đổi bởi M2". Ảnh cận ngón: `scenes/_softtest/skin_sss_off_on.png`.

**Cách làm**: (1) vẽ lại cảnh ở ½ độ phân giải với vật liệu mặt nạ (vật sss = cường độ/bề rộng, vật khác = đen để che khuất đúng; điểm, đường, phông, sàn ẩn); (2) độ sâu nhìn tuyến tính W×H; (3) blur tách 2 lượt ngang/dọc 17 mẫu theo hồ sơ da 6 Gauss (đỏ rộng hơn lục/lam rõ rệt), bán kính trên màn hình = `widthWorld × sss × sssWidth / độ sâu` (đơn vị thế giới → px đúng phối cảnh); mẫu chênh sâu lớn hơn bề rộng hoặc nằm ngoài mặt nạ dùng lại màu tâm → không lem qua mép vật / sang vật khác. Chỉ phần **dưới ngưỡng sáng** (`specThreshold`, độ sáng tuyến tính) bị nhòe; phần vượt ngưỡng của điểm tâm (highlight specular) cộng lại nguyên vẹn. Chạy trước DOF/bloom/tone map, trên HDR tuyến tính; lớp chữ không bị ảnh hưởng.

| `config.post.sss` | Mặc định | Ý nghĩa |
|---|---|---|
| `false` | — | tắt hẳn |
| `strength` | 1 | hệ số chung nhân vào bề rộng (0 = tắt) |
| `widthWorld` | 0,05 · R chủ thể | bề rộng tán xạ (đơn vị thế giới) ứng với hồ sơ ±3 mm; da người thật ở thang mét ≈ 0,003–0,006 |
| `specThreshold` | 0,85 | độ sáng tuyến tính trên đó coi là highlight, không nhòe |
| `follow` | 1 | độ gắt khi dừng ở chênh sâu (lớn hơn = dừng sớm hơn) |
| `maskScale` | 0,5 | độ phân giải mặt nạ so với W×H (0,25–1) |

QA: `config.post.view = 'sss'` (hoặc `ctx.postOverride = { view: 'sss' }`) hiện mặt nạ; `ctx.postOverride = { sss: false }` để so tắt/bật. Cảnh thử: `scenes/_looktest/project_sss.json` (cầu + khối da khai sss, khối nhỏ cùng vật liệu không khai làm đối chứng), ảnh `scenes/_looktest/sss_off_on.png`.
Ảnh `sss_off_on.png`: trái = tắt, giữa = bật, phải = hiệu ×16 (đỏ loang ở vùng chuyển sáng–tối, dừng ở mép vật; khối đối chứng không đổi). PSNR tắt↔bật cả khung 54,5 dB (hiệu ứng có chủ đích nhẹ ở mặc định; tăng `strength`/`sssWidth` nếu cần rõ hơn).
Chi phí đo thật (RTX 2060 SUPER, 1080×1920, cảnh `project_sss.json`, 2 vật sss, trung vị 60 khung × 4 lượt xen kẽ tắt/bật × 2 lần): tắt 25,6–27,8 ms, bật 27,7–28,8 ms → **≈ 2 ms/khung** (mặt nạ ½ độ phân giải + 2 lượt blur). Không vật nào khai sss → 0 ms.
Giới hạn: vật dùng `discard` (mọc dần) không mang discard sang vật liệu mặt nạ → phần đã bị cắt vẫn che như còn nguyên; vật khác nằm SAU phần đó có thể bị coi là "ngoài mặt nạ" (không nhòe) — không lem sai, chỉ thiếu SSS chỗ đó. Vật trong suốt chưa hỗ trợ.

## 6. Ghi chú kỹ thuật

- Thuần theo t: không target nào mang dữ liệu sang khung sau; nhiễu (shadow, AO, DOF) là IGN cố định theo điểm ảnh, grain theo số khung. Không MSAA (lõi).
- **Tất định và driver GPU (đo ngày 06/12/2026)**: lỗi "ảnh lệch ±1 LSB chập chờn giữa các lần nạp" có nguyên nhân gốc ở **ANGLE D3D11 + driver NVIDIA**: cùng shader, cùng đầu vào (đã lấy vân tay ma trận, camera bóng, depth buffer — trùng tuyệt đối), kết quả float lệch vài ulp sau khi shader đã chạy vài giây (driver thay bản biên dịch nền, lặp lại trong 20+ s). Chứng cứ: vẽ lại cùng mốc t trong CÙNG một tiến trình cách nhau 3 s → hash đổi (5/20 lần nạp); depth giữ nguyên trong khi output AO và màu cảnh đổi. Cùng máy với `--use-angle=vulkan`: 0/64 lần nạp lệch (_softtest 20, _camtest 20, _hardtest 12, _looktest 12; mỗi lần nạp vẽ 2 lần cách 1,5 s); D3D11 cùng phép thử: 7–12 biến thể/24 lần vẽ. Backend `gl` vẽ hỏng. **Khuyến nghị**: công cụ (tools/lib/chrome.mjs) chạy Chrome với `--use-angle=vulkan` và kiểm chuỗi GPU có "Vulkan".
  M2 đã làm cứng post/AO để không KHUẾCH ĐẠI lệch ulp (D3D11, công cụ chuẩn, 1 lần vẽ/mốc: _camtest 3/120 → 1/80 ảnh lệch, _softtest 0/60): không đổi float → chỉ số texel trên GPU (vị trí mẫu AO/DOF là số nguyên tính sẵn trong JS, bảng 8×8); lấy mẫu phân số dùng bilinear thủ công liên tục; so sánh cứng (`a < b ? 1 : 0`) đổi thành smoothstep; bán kính AO tính một lần/khung trong JS. Quy tắc cho shader mới (vật liệu, chữ): tránh `int(floatExpr)`/`floor` trên giá trị phụ thuộc nhiều phép tính, tránh đạo hàm màn hình (`dFdx`) của giá trị nhiễu cao tần, tránh ngưỡng cứng — các chỗ đó biến ulp thành 1 LSB. Phần lệch còn lại trên D3D11 nằm ở shader vật liệu (PBR three, `dFdx` bump của tissue.js) → chỉ hết hẳn khi dùng Vulkan.
- `lights.setup` gọi lại `update(t)` của cảnh (nhập lại `ctx.moduleURL`) ở 5 thời điểm + thời điểm khóa để đo vùng chủ thể và tư thế máy; vì `update` thuần nên vô hại.
- `config.lights = false` → lõi không gọi rig M2 → không đo chủ thể: sàn dùng vùng mờ mặc định, AO bán kính theo R = 1, env không xoay theo camera.
- Thời gian (RTX 2060 SUPER, 1080×1920): ≈ 29 ms/khung ở ss=2, ≈ 16,5 ms ở ss=1 (cảnh thử).
- Cảnh thử: `scenes/_looktest/` (`ref_t05/15/25.png`, `ao_off_on.png` trái = AO tắt, phải = AO bật). `ref_t*` là ảnh của bản trước khi làm cứng tất định; bản hiện tại lệch nhẹ có chủ đích (mẫu AO/DOF nguyên): PSNR 53,1 / 52,5 / 52,0 dB.
- Post đọc thẳng `camera.userData` (`fStop`, `focusDistance`/`focus`, `whip`); M5 đã bỏ kênh `postOverride.__m5`.
- Công cụ chạy Chrome với ANGLE Vulkan (mặc định từ 06/12/2026, `kit/tools/README.md`, mục "Tất định và backend đồ họa").
