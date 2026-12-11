# RESEARCH_LIST

Bản nháp do subagent (fable, effort low) soạn từ kiến thức sẵn có, leader lưu lại. Chưa mở trang nào để đối chiếu. Mọi giấy phép ghi là "kỳ vọng": người tải phải đọc file LICENSE hoặc trang giấy phép của từng mục. URL chỉ ghi khi chắc; còn lại ghi "cần tìm".

Ký hiệu: ƯT = ưu tiên (A cần ngay, B nên có, C tham khảo). **>2GB** = có thể vượt 2 GB (phải hỏi chủ dự án trước khi tải).

## 1. Mã nguồn mở / repo mẫu

| # | Tên | Từ khóa / URL | Lý do cần | Giấy phép kỳ vọng, điều cần kiểm | ƯT | Dung lượng |
|---|---|---|---|---|---|---|
| 1 | three.js ví dụ `webgl_clipping_stencil` | https://threejs.org/examples/#webgl_clipping_stencil (repo mrdoob/three.js) | Mặt cắt có nắp bằng stencil; nền cho cắt lớp da/mỡ/cơ/xương | MIT; kiểm bản r178/r186 | A | <1 MB (chỉ lấy file cần) |
| 2 | three.js ví dụ SSS nhanh | https://threejs.org/examples/#webgl_materials_subsurface_scattering ; `SubsurfaceScatteringShader.js` | Tán xạ dưới da kiểu thấu quang | MIT; asset mẫu có giấy phép riêng | A | <5 MB |
| 3 | `webgl_marchingcubes` + `MarchingCubes.js` | https://threejs.org/examples/#webgl_marchingcubes | Metaball cho máu, mủ, giọt nước | MIT | A | <1 MB |
| 4 | `Water.js`, `Water2.js`, `webgl_shaders_ocean` | "three.js Water2 example" | Shader mặt nước phản xạ/khúc xạ | MIT; kiểm nguồn texture normal | B | <5 MB |
| 5 | Ví dụ WebGPU: `webgpu_materials_sss`, `webgpu_compute_water`, `webgpu_mls_mpm` | cần tìm; kiểm có trong r178/r186 | SSS dạng TSL, chất lỏng hạt; chỉ dùng nếu sang WebGPURenderer | MIT; kiểm tất định khi headless | C | <5 MB |
| 6 | dli/fluid (David Li) | https://github.com/dli/fluid | FLIP + dựng bề mặt chất lỏng | MIT (kỳ vọng) | B | <20 MB |
| 7 | Ten Minute Physics | https://github.com/matthias-research/pages | Mã ngắn FLIP, SPH, PBD, soft body | MIT (kỳ vọng) | A | <50 MB |
| 8 | PavelDoGreat/WebGL-Fluid-Simulation | https://github.com/PavelDoGreat/WebGL-Fluid-Simulation | Chất lỏng 2D (máu loang) cho lớp phủ | MIT | C | <10 MB |
| 9 | WebGPU-Ocean / Splash (matsuoka-601) | cần tìm | SPH/MLS-MPM + dựng screen-space | Chưa chắc; kiểm LICENSE | C | <50 MB |
| 10 | iryoku/separable-sss | https://github.com/iryoku/separable-sss | Mã gốc Separable SSS để port thành pass | Dạng BSD/MIT; kiểm ghi công | A | <100 MB |
| 11 | three-mesh-bvh (ví dụ clipped edges) | https://github.com/gkjohnson/three-mesh-bvh | Đường viền mặt cắt, raycast cho nhãn bám vật | MIT | A | <30 MB |
| 12 | Khronos glTF-Sample-Assets | https://github.com/KhronosGroup/glTF-Sample-Assets | Model thử transmission, volume, clearcoat, sheen | Theo từng model | B | Repo đầy đủ **>2GB**; chỉ lấy vài model <200 MB |

## 2. Thư viện JS

| # | Tên | Từ khóa / URL | Lý do cần | Giấy phép kỳ vọng, điều cần kiểm | ƯT | Dung lượng |
|---|---|---|---|---|---|---|
| 13 | three-bvh-csg | https://github.com/gkjohnson/three-bvh-csg | Boolean thật cho mặt cắt nhiều lớp | MIT; kiểm r178/r186 | A | <10 MB |
| 14 | troika-three-text | https://github.com/protectwise/troika | Chữ SDF trong WebGL: nhãn bám vật, phụ đề | MIT; kiểm dấu tiếng Việt/Đức | A | <5 MB |
| 15 | CSS2DRenderer / CSS3DRenderer | addon three.js | Nhãn DOM bám điểm 3D | MIT | B | <1 MB |
| 16 | three-custom-shader-material | https://github.com/FarazzShaikh/THREE-CustomShaderMaterial | Chèn SSS, độ ướt vào MeshPhysicalMaterial | MIT | A | <2 MB |
| 17 | drei-vanilla | https://github.com/pmndrs/drei-vanilla | MeshTransmissionMaterial, caustics | MIT | B | <5 MB |
| 18 | glTF-Transform | https://github.com/donmccurdy/glTF-Transform | Tối ưu GLB | MIT (đã có bản tgz trong BUILD BASE) | A | <50 MB |
| 19 | meshoptimizer / gltfpack | https://github.com/zeux/meshoptimizer | Nén hình học, animation | MIT | B | <10 MB |
| 20 | KTX-Software + KTX2Loader | https://github.com/KhronosGroup/KTX-Software | Texture nén GPU | Apache-2.0 (kiểm từng phần) | B | <100 MB |
| 21 | three-gpu-pathtracer | cần tìm (gkjohnson) | Ảnh tham chiếu chất lượng cao | MIT | C | <20 MB |
| 22 | faster-whisper, stable-ts, WhisperX | github SYSTRAN/faster-whisper; jianfch/stable-ts; m-bain/whisperX | Mốc thời gian từng từ cho karaoke | MIT / MIT / BSD (kiểm) | A | Mã <100 MB; model large-v3 ≈3 GB **>2GB** |
| 23 | Rhubarb Lip Sync | https://github.com/DanielSWolf/rhubarb-lip-sync | Khẩu hình nhân vật | MIT | C | <100 MB |

## 3. Vật liệu, texture, HDRI

| # | Tên | Từ khóa / URL | Lý do cần | Giấy phép kỳ vọng, điều cần kiểm | ƯT | Dung lượng |
|---|---|---|---|---|---|---|
| 24 | Poly Haven HDRI nhóm Studio | https://polyhaven.com/hdris | HDRI studio mềm | CC0 | A | 4K: 20–100 MB/file; 16K cả bộ **>2GB** |
| 25 | Poly Haven Textures (gỗ, kim loại) | https://polyhaven.com/textures | PBR thép, gỗ | CC0 | A | 2K: 20–60 MB/bộ |
| 26 | ambientCG | https://ambientcg.com | Kim loại xước, gỗ, bề mặt ướt | CC0 | A | 10–50 MB/bộ |
| 27 | Share Textures / cgbookcase | https://www.sharetextures.com | Bổ sung gỗ, kim loại, da thuộc | Kỳ vọng CC0 | C | <500 MB |
| 28 | Texture da và mô CC0 | "skin CC0 PBR", "flesh PBR CC0", "bone texture CC0" | Chi tiết normal/roughness mô; nguồn CC0 hiếm | Chỉ CC0 hoặc CC-BY | A | <300 MB |
| 29 | Đầu quét Lee Perry-Smith | trong examples/models của three.js | Model thử shader da | Kỳ vọng CC-BY 3.0; ghi công | B | <30 MB |
| 30 | three.js `RoomEnvironment` | addon | Môi trường studio thủ tục | MIT | B | 0 |
| 31 | Font: Be Vietnam Pro, Nunito, Lexend, Anton | https://fonts.google.com | Chữ đậm bổ sung Montserrat | OFL | B | <10 MB |

## 4. Mô hình 3D

| # | Tên | Từ khóa / URL | Lý do cần | Giấy phép kỳ vọng, điều cần kiểm | ƯT | Dung lượng |
|---|---|---|---|---|---|---|
| 32 | Z-Anatomy | https://www.z-anatomy.com | Bộ giải phẫu tách lớp | Kỳ vọng CC-BY-SA 4.0: ghi công + share-alike; cần quyết | A | 0,3–1 GB |
| 33 | BodyParts3D / Anatomography | cần tìm | Lưới từng cơ quan | Kỳ vọng CC-BY-SA 2.1 JP | B | Có thể **>2GB** |
| 34 | NIH 3D | https://3d.nih.gov | Tim, mạch, xương | Theo từng model; lọc bỏ NC | B | 5–200 MB/model |
| 35 | Blender Studio Human Base Meshes | "Blender Human Base Meshes bundle" | Lưới người sạch để tạc nhân vật | Kỳ vọng CC0 | A | <300 MB |
| 36 | MakeHuman / MPFB2 | https://github.com/makehumancommunity/mpfb2 | Người có rig, xuất GLB | Mã GPL (công cụ); asset lõi CC0; gói cộng đồng kiểm từng gói | A | Add-on <100 MB; asset 0,5–2 GB |
| 37 | Quaternius | https://quaternius.com | Nhân vật có rig + animation glTF | Kỳ vọng CC0 | A | 50–500 MB |
| 38 | Kenney | https://kenney.nl | Đạo cụ low-poly | CC0 | C | <300 MB |
| 39 | Poly Haven Models | https://polyhaven.com/models | Đạo cụ PBR | CC0 | B | 20–300 MB/model |
| 40 | Sketchfab (chỉ CC0 / CC-BY) | "skin cross section", "blood vessel", "nail"… | Lấp chỗ trống | Loại NC, ND, Editorial | B | 5–500 MB/model |
| 41 | Smithsonian Open Access 3D | cần tìm | Xương, mẫu vật quét | Chỉ mục CC0 | C | 50–500 MB/model |
| 42 | Nhân vật Blender Studio | https://studio.blender.org | Tham khảo rig mặt, shader da | Kỳ vọng CC-BY; có file trả phí | C | bộ sản xuất **>2GB** |

## 5. Shader / kỹ thuật

| # | Tên | Từ khóa | Lý do cần | Giấy phép | ƯT |
|---|---|---|---|---|---|
| 43 | Thấu quang nhanh DICE (Barré-Brisebois, GDC 2011) | "Approximating Translucency for a Fast, Cheap and Convincing Subsurface Scattering Look" | Tai, ngón tay hồng khi ngược sáng | Tài liệu; tự viết mã | A |
| 44 | Pre-integrated skin shading (Penner) | "Pre-Integrated Skin Shading SIGGRAPH 2011" | SSS rẻ không cần pass mờ | Tài liệu; tự sinh LUT | A |
| 45 | Separable SSS / Burley | "Jimenez Separable Subsurface Scattering" | SSS screen-space cho cận cảnh | Tài liệu; mã ở mục 10 | B |
| 46 | Capped clipping nhiều lớp | "three.js stencil cap clipping multiple meshes renderOrder" | Mỗi lớp một nắp màu riêng | Tự viết từ mẫu MIT | A |
| 47 | Screen-space fluid (Simon Green, GDC 2010) | "Screen Space Fluid Rendering for Games" | Hạt → bề mặt mượt | Tài liệu | B |
| 48 | Metaball SDF + smooth-min (Inigo Quilez) | https://iquilezles.org/articles | Máu, mủ, giọt bằng raymarch | Kiểm giấy phép snippet; không chép shader Shadertoy | A |
| 49 | Mô ướt bằng MeshPhysicalMaterial + extension glTF | KHR_materials_clearcoat / volume / transmission / sheen / diffuse_transmission | Bóng ướt, độ sâu màu mô | Spec mở | A |
| 50 | Bake mô phỏng Blender → morph / VAT | "vertex animation texture Blender glTF" | Chất lỏng Mantaflow phát lại theo t | Tự làm | B |

## 6. Tài liệu

| # | Tên | Từ khóa / URL | Lý do cần | ƯT |
|---|---|---|---|---|
| 51 | GPU Gems 3 ch.14, GPU Gems 1 ch.16 | developer.nvidia.com | Lý thuyết SSS da | B |
| 52 | Blog Maxime Heckel | https://blog.maximeheckel.com | Khúc xạ, caustics, post | B |
| 53 | Tài liệu three.js (clipping, stencil, color management) | https://threejs.org/manual/ | Tham số chuẩn | A |
| 54 | Blender Manual: glTF 2.0 | "Blender manual glTF 2.0 add-on" | Cái gì xuất được | A |
| 55 | The Book of Shaders | https://thebookofshaders.com | Nhiễu thủ tục | C |
| 56 | Karaoke ASS `\k` + libass, hoặc JSON từng từ | "ASS karaoke tags" | Hai đường làm phụ đề | B |

## 7. Blender → GLB

| # | Tên | Từ khóa / URL | Lý do cần | Giấy phép | ƯT |
|---|---|---|---|---|---|
| 57 | Rigify + công cụ tách rig biến dạng (Game Rig Tools) | "Rigify export glTF deform bones only" | Rig nhân vật, xuất xương sạch | GPL (công cụ); kiểm | A |
| 58 | Add-on Blender Extensions (Bool Tool, 3D Print Toolbox, VAT) | https://extensions.blender.org | Cắt boolean, kiểm lưới kín | GPL | B |
| 59 | Bake procedural → PBR, gộp ORM, KTX2 | "Blender bake procedural to PBR glTF" | Vật liệu thủ tục không tự xuất sang GLB | Tự làm | A |
| 60 | Quy trình xuất GLB + glTF Validator | "Khronos glTF Validator" | Tránh lỗi rig/animation | Apache-2.0 | A |
| 61 | Blender headless (`blender -b -P`) | đã có trên máy | Xuất hàng loạt | GPL (công cụ) | B |

## Loại ngay (hoặc chỉ dùng sau khi đọc kỹ điều khoản)

| Nguồn | Vấn đề |
|---|---|
| Asset CC-BY-NC, CC-BY-NC-SA, CC-BY-ND | Không thương mại hoặc không cho sửa |
| Model nhãn "Editorial" (Sketchfab Store, TurboSquid, CGTrader) | Không dùng cho video kiếm tiền |
| Shader Shadertoy | Mặc định CC-BY-NC-SA; chỉ học ý tưởng |
| Mixamo | Điều khoản Adobe riêng, cấm phân phối lại file; không đưa vào kit |
| Ready Player Me, VRoid Hub, MetaHuman, Daz/Character Creator miễn phí | Điều khoản riêng, ràng buộc nền tảng |
| BioDigital, Complete Anatomy, Visible Body, Zygote, Anatomage | Sản phẩm đóng |
| Digital Emily, bộ quét đầu "free sample" | Giấy phép nghiên cứu/cá nhân hoặc không rõ |
| Textures.com miễn phí, Poliigon miễn phí, Megascans/Fab | Giấy phép độc quyền theo tài khoản/nền tảng |
| Site "free textures" không có trang giấy phép; Free3D, TurboSquid free, Thingiverse | Không rõ hoặc personal use |
| Asset rip từ game/phim, fan art | Vi phạm bản quyền |
| Mã GPL/AGPL nhúng vào kit JS; Theatre.js Studio, GSAP, Remotion | Lây giấy phép hoặc giấy phép riêng |
| Model AI gói miễn phí (Meshy, Tripo…) | Thường cấm thương mại |

## Ghi chú cho người tải

- Mục có thể >2 GB: 12 (repo đầy đủ), 22 (model Whisper large), 24 (bản 16K), 33, 36 (đủ gói asset), 42. Không tải các bản này khi chưa hỏi.
- Điểm cần chủ dự án quyết: mục 32–33 là CC-BY-SA (ghi công + share-alike).
- Thứ tự nhóm A: 1, 2, 3, 11, 13, 14, 16, 18, 24, 25, 26, 32, 35, 36, 37, rồi tài liệu 43, 44, 46, 48, 49.
- Sổ asset: mỗi mục lưu tên, URL, ngày tải, loại giấy phép, bản sao trang/file giấy phép, dòng ghi công cho CC-BY.
