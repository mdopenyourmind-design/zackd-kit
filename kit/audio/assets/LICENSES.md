# Giấy phép tài nguyên — kit/audio/assets/

## sfx/kenney_impact/

| Mục | Nội dung |
|---|---|
| Bộ | **Impact Sounds (1.0)** — Kenney (www.kenney.nl), tạo ngày 19-12-2019 |
| Giấy phép | **CC0 1.0 (Creative Commons Zero, public domain)** — http://creativecommons.org/publicdomain/zero/1.0/ |
| Dùng thương mại / YouTube kiếm tiền | Được. Không bắt buộc ghi công (Kenney khuyến khích ghi "Kenney / www.kenney.nl") |
| Nguồn trong máy | `D:\kit\BUILD BASE\09_toolkit\audio\kenney_impact-sounds.zip` (800 850 byte) |
| Đã giải nén | 130 file `.ogg` (thư mục `Audio/` trong zip, làm phẳng) + `License.txt` nguyên bản. Không lấy `Kenney.url`, `Patreon.url` |
| Định dạng | Ogg Vorbis 44,1 kHz stereo, 0,1–0,6 s. `sfx.mjs` giải mã bằng ffmpeg sang 48 kHz khi dựng (file gốc không bị sửa) |
| Ngày giải nén | 2026-12-06 (M15) |

Văn bản giấy phép gốc: `sfx/kenney_impact/License.txt`.

Kit chỉ dùng các nhóm `impactMetal_*`, `impactPlate_heavy_*`, `impactWood_*`, `impactPlank_medium_*`, `impactGlass_*`, `impactSoft_*`, `impactPunch_heavy_*`
(bảng `MATERIALS` trong `kit/audio/sfx.mjs`). Các nhóm `footstep_*`, `impactBell_*`, `impactMining_*`, `impactTin_*`, `impactGeneric_*` có sẵn nhưng chưa nối.

## Âm tổng hợp bằng code

Nhạc (`music.mjs`) và mọi SFX ngoài `impact` (`sfx.mjs`, `sfxr.mjs`) sinh bằng code, không dùng mẫu thu âm: không có giấy phép bên thứ ba.
`sfxr.mjs` là port tất định của jsfxr (Unlicense / public domain). Giọng đọc là file của dự án (kit/voice), không thuộc thư mục này.
