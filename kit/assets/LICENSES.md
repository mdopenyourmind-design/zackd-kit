# Sổ giấy phép asset của kit

> Một dòng cho mỗi nhóm asset có trong `kit/`. Điền từ `kit/assets/ASSETS.md`, `SOURCE.txt` / `LICENSE` / `OFL.txt` trong kit, `kit/audio/assets/LICENSES.md` và thư mục `_research/`.
> Chỗ không tìm thấy bằng chứng ghi "chưa rõ". Asset có giấy phép "chưa rõ" KHÔNG được dùng trong video phát hành.
> Module thêm asset thì nối dòng mới ở cuối bảng, không sửa dòng của module khác. Gói phát hành lấy cột "credit bắt buộc" từ đây (`kit/docs/templates/MAU_GOI_PHAT_HANH.md`).
> Ngày thêm: theo `SOURCE.txt` khi có; không có thì theo ngày file trên đĩa (đánh dấu "ngày file").

| file | loại | nguồn | giấy phép | credit bắt buộc | ngày thêm |
|---|---|---|---|---|---|
| `kit/assets/tex/Metal009_2K/`, `Metal032_2K/`, `Metal038_2K/`, `Metal046B_2K/`, `Wood066_2K/`, `Leather026_2K/`, `Concrete034_2K/` | texture PBR | ambientCG — https://ambientcg.com (`_research/26_ambientcg-textures/SOURCE.txt`) | CC0 1.0 | không | 2026-12-06 |
| `kit/assets/tex/metal_plate/`, `corrugated_iron/`, `oak_veneer_01/`, `plywood/`, `wood_table_001/`, `brown_leather/`, `concrete_floor_worn_001/` | texture PBR | Poly Haven — https://polyhaven.com/textures (`_research/25_polyhaven-textures/SOURCE.txt`) | CC0 1.0 | không | 2026-12-06 |
| `kit/assets/tex/Human_Skin_001/`, `Skin_Human_002/`, `Organic_Matter_001/`, `Organic_Matter_002/` | texture da / mô | 3dtextures.me (`_research/28_skin-tissue-textures-cc0/SOURCE.txt`) | CC0 1.0 | không | 2026-12-06 (ngày file) |
| `kit/assets/tex/waternormals.jpg`, `Water_1_M_Normal.jpg`, `Water_2_M_Normal.jpg` | normal map nước | kho ví dụ three.js (`_research/04_three-water/SOURCE.txt`) | MIT (theo `ASSETS.md`) | giữ thông báo bản quyền MIT khi phân phối mã / file; trong video: không bắt buộc | 2026-12-06 (ngày file) |
| `kit/assets/hdri/studio_small_03/04/08/09_2k.hdr`, `brown_photostudio_02_2k.hdr`, `photo_studio_01_2k.hdr`, `photo_studio_loft_hall_2k.hdr` | HDRI | Poly Haven — https://polyhaven.com/hdris (`_research/24_polyhaven-studio-hdri/SOURCE.txt`) | CC0 1.0 | không | 2026-12-06 (ngày file) |
| `kit/text/fonts/Archivo/`, `BricolageGrotesque/`, `SpaceGrotesk/`, `Rubik/`, `RobotoFlex/`, `BigShouldersDisplay/`, `Outfit/`, `IBMPlexSans/` | font | Google Fonts (github.com/google/fonts, ghi trong `SOURCE.txt` từng thư mục) | SIL OFL 1.1 (`OFL.txt` từng thư mục) | không bắt buộc trong video; khi phân phối file font phải kèm OFL | 2026-12-06 |
| `kit/text/fonts/Inter/` | font | rsms/inter v4.1 — github.com/rsms/inter (`SOURCE.txt`) | SIL OFL 1.1 (`LICENSE.txt`) | như dòng trên | 2026-12-06 |
| `kit/text/fonts/Montserrat-Black.otf`, `Montserrat-ExtraBold.otf` | font | chưa rõ nơi tải (không có `SOURCE.txt`); `OFL.txt` ghi "The Montserrat Project Authors (github.com/JulietaUla/Montserrat)" | SIL OFL 1.1 (theo `kit/text/fonts/OFL.txt`) | như dòng trên; nên bổ sung `SOURCE.txt` | 2026-12-06 (ngày file) |
| `kit/vendor/three/` | thư viện mã | three.js r186 | MIT (`kit/vendor/three/LICENSE`) | không trong video; giữ `LICENSE` khi phân phối mã | 2026-12-06 (ngày file) |
| `kit/vendor/three-mesh-bvh/` | thư viện mã | three-mesh-bvh 0.10.0, Garrett Johnson (`SOURCE.txt`; gói từ `_research/11_three-mesh-bvh/`) | MIT (`LICENSE`) | không trong video; giữ `LICENSE` khi phân phối mã | 2026-12-06 (ngày file) |
| `kit/audio/assets/sfx/kenney_impact/` | âm thanh (SFX) | Kenney "Impact Sounds (1.0)" — www.kenney.nl (`License.txt`; chi tiết ở `kit/audio/assets/LICENSES.md`, M15) | CC0 1.0 | không (Kenney khuyến khích ghi "Kenney / www.kenney.nl") | 2026-12-06 |
| nhạc và SFX tổng hợp của `kit/audio/` (`music.mjs`, `sfx.mjs`, `sfxr.mjs`) | âm sinh bằng mã | viết trong kit (M15); `sfxr.mjs` port từ jsfxr (theo `kit/audio/assets/LICENSES.md`) | không có giấy phép bên thứ ba; jsfxr: Unlicense (theo M15, chưa kiểm lại) | không | 2026-12-06 |
| `kit/voice/samples/*/` (`raw.mp3`, `voice.wav`…) | mẫu giọng tham chiếu | trích từ video của kênh tham chiếu | chưa rõ | — KHÔNG phát hành, chỉ để tham chiếu | 2026-12-06 (ngày file) |
| `_research/29_lee-perry-smith-head/LeePerrySmith.glb` (ngoài `kit/`, không có trong kit) | mô hình đầu 3D | Lee Perry-Smith, dựa trên triplegangers.com (`LeePerrySmith_License.txt`) | CC BY 3.0 | BẮT BUỘC nếu dùng: "Infinite, 3D Head Scan by Lee Perry-Smith, CC BY 3.0" | chưa rõ |
| `_research/37_quaternius-rigged-gltf/` (cảnh thử `kit/scenes/_chartest/gltf_probe.js` đọc trực tiếp, ghi "chỉ để thử, không dùng trong video") | nhân vật glTF | Quaternius (theo tên thư mục) | CC0 (theo ghi chú trong `gltf_probe.js`; chưa thấy file giấy phép, chưa kiểm lại) | không | chưa rõ |
| `kit/assets/models/human_base/` (`hand_r.glb`, `hand_l.glb`, `foot_l.glb`, `foot_r.glb`; M10b) | mô hình 3D (tay, chân có skin; bản trái/phải lật gương) | Blender Studio — Human Base Meshes Bundle v1.4.1 (`kit/assets/models/human_base/SOURCE.txt`; xử lý bằng `kit/tools/blender/export_human_base.py`) | CC0 1.0 | không | 2026-12-06 |
| `kit/assets/env/{kloofendal_48d_partly_cloudy_puresky,qwantani_puresky,belfast_sunset_puresky}/*_2k.hdr, *_4k.hdr` | HDRI bầu trời (sky-only) cho `kit/env` preset sea_day | Poly Haven — https://polyhaven.com/hdris (SOURCE.txt trong từng thư mục, có sha256) | CC0 1.0 | không | 2026-12-07 |

## Ghi chú

- Đầu vào chính cho bảng này là `kit/assets/ASSETS.md` (M6). Khi hai file lệch nhau, `SOURCE.txt` / file giấy phép gốc thắng.
- Thư mục `_research/` còn nhiều asset khác (NIH 3D anatomy, Blender human base meshes, Poly Haven models…). Chúng chưa vào `kit/` nên không ghi ở đây; module nào chép vào `kit/` thì nối dòng.
- Thông số giấy phép không phải tư vấn pháp lý. Asset CC BY hoặc "chưa rõ" phải được leader duyệt trước khi lên video.

---
Nguồn ý tưởng (đã viết lại): D:\kit\kit brush\LICENSES.md và D:\kit\BUILD BASE\04_assets\LICENSES.md (bảng sổ giấy phép, cột credit bắt buộc); D:\kit\kit brush\CREDITS.md.
