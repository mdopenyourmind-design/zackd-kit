# Sổ asset của kit (`kit/assets/`)

Mỗi asset: đường dẫn (tính từ `kit/assets/`), nguồn, giấy phép, module dùng. Module mới nối thêm mục của mình ở cuối file, không sửa mục của module khác. Nguồn gốc và file giấy phép gốc nằm ở `ROOT/_research/<số>_*/SOURCE.txt`.

## 1. Texture PBR (`tex/`) và HDRI (`hdri/`) — ghi bởi M6 (vật liệu cứng)

Tất cả là CC0 1.0 (public domain), không bắt buộc ghi công. Không sửa file ảnh; M6 chỉ đọc.

### 1.1 ambientCG — CC0 1.0 · https://ambientcg.com · `_research/26_ambientcg-textures/SOURCE.txt` (tải 2026-12-06)

Quy ước tên: `tex/<Tên>/<Tên>-JPG_{Color, NormalGL, Roughness, Metalness, Displacement}.jpg` (2048², JPG). Kèm .blend/.mtlx/.tres/.usdc/.png xem trước (không dùng).

| Bộ | Map có | Nội dung | Dùng ở M6 |
|---|---|---|---|
| `Metal009_2K` | Color, NormalGL, Roughness, Metalness, Displacement | thép chải xước dọc | `steel({variant:'brushed'})` |
| `Metal032_2K` | như trên | kim loại mịn, loang nhẹ | `steel` polished / blued, `brass` |
| `Metal038_2K` | như trên | thép thô, rỗ, xước | `steel` forged (mặc định) |
| `Metal046B_2K` | như trên | sắt tối, sần | `lead`, `castIron` |
| `Wood066_2K` | Color, NormalGL, Roughness, Displacement | óc chó, vân ngang (trục U) | `wood({species:'walnut'})` |
| `Leather026_2K` | Color, NormalGL, Roughness, Displacement | da hạt mịn (màu đen) | `leather({set:'Leather026_2K'})` |
| `Concrete034_2K` | Color, NormalGL, Roughness, Displacement | bê tông sáng, loang | `concrete` (mặc định) |

### 1.2 Poly Haven — CC0 1.0 · https://polyhaven.com/textures · `_research/25_polyhaven-textures/SOURCE.txt` (tải 2026-12-06)

Quy ước tên: `tex/<tên>/<tên>_{diff, nor_gl, rough, arm, metal}_2k.jpg` (arm: R = AO, G = roughness, B = metalness).

| Bộ | Map có | Nội dung | Dùng ở M6 |
|---|---|---|---|
| `metal_plate` | diff, nor_gl, rough, arm, metal | thép tấm chống trượt | qua `loadPBR` (chưa có preset) |
| `corrugated_iron` | diff, nor_gl, rough, arm, metal | tôn sóng | qua `loadPBR` (chưa có preset) |
| `oak_veneer_01` | diff, nor_gl, rough, arm | sồi lạng, vân dọc (trục V) | `wood({species:'oak'})` (mặc định) |
| `plywood` | diff, nor_gl, rough, arm | ván ép | `wood({species:'plywood'})` |
| `wood_table_001` | diff, nor_gl, rough, arm | gỗ đỏ sẫm, vân dọc | `wood({species:'mahogany'})` |
| `brown_leather` | **albedo** (không phải diff), nor_gl, rough, arm | da nâu hạt sần rõ | `leather` (mặc định) |
| `concrete_floor_worn_001` | diff, nor_gl, rough, arm | sàn bê tông mòn | `concrete({set:'concrete_floor_worn_001'})` |

### 1.3 Texture khác trong `tex/` (M6 không dùng; module chủ quản bổ sung chi tiết)

| Đường dẫn | Nguồn · giấy phép |
|---|---|
| `Human_Skin_001/`, `Skin_Human_002/`, `Organic_Matter_001/`, `Organic_Matter_002/` | 3dtextures.me · CC0 1.0 · `_research/28_skin-tissue-textures-cc0/SOURCE.txt` |
| `waternormals.jpg`, `Water_1_M_Normal.jpg`, `Water_2_M_Normal.jpg` | normal map nước từ kho three.js · MIT · `_research/04_three-water/SOURCE.txt` |

### 1.4 HDRI (`hdri/`) — Poly Haven · CC0 1.0 · https://polyhaven.com/hdris/studio · `_research/24_polyhaven-studio-hdri/SOURCE.txt`

| File | Dùng |
|---|---|
| `studio_small_08_2k.hdr` | env mặc định của look (M2, `core/env.js`); M6 phản chiếu qua `ctx.look.useEnv` |
| `studio_small_03_2k.hdr`, `studio_small_04_2k.hdr`, `studio_small_09_2k.hdr`, `brown_photostudio_02_2k.hdr`, `photo_studio_01_2k.hdr`, `photo_studio_loft_hall_2k.hdr` | dự phòng (đổi qua `config.look.env.file`) |

### 1.5 Texture thủ tục của M6 (không có file)

Sinh lúc dựng bằng `util.makeCanvas` + `util.rng(seed)` (tất định): `metalDetail`, `woodDetail`, `leatherDetail`, `microDetail` trong `kit/materials/textures.js`. Không có vấn đề giấy phép.
