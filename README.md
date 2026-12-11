# Zack D style kit — YouTube Shorts 3D khoa học (9:16)

Kit dựng video dọc 1080×1920 / 2160×3840, 60 fps bằng HTML + Three.js r186 (khung = hàm thuần của thời gian), chụp bằng headless Chrome rồi mã hoá ffmpeg (H.264 BT.709). Có sẵn: tay/chân CC0, da/mặt cắt mô, nền env + HDRI CC0, hiệu ứng, chữ/phụ đề tiếng Đức, trộn tiếng −14 LUFS, phụ đề SRT, module thumbnail dọc, giọng đọc qua TTS.

- Hướng dẫn đầy đủ: [HUONG_DAN.md](HUONG_DAN.md) · Kế hoạch & lịch sử module: [KIT_PLAN.md](KIT_PLAN.md) · Báo cáo kit: [BAO_CAO_KIT.md](BAO_CAO_KIT.md)

## Dùng nhanh

```
node kit/tools/build.mjs <dự_án> --port 8940            # bản 1080 hoàn thiện có tiếng + SRT để xem
node kit/tools/build.mjs <dự_án> --scale 2 --port 8940  # bản 4K
node kit/tools/build.mjs <dự_án> --qa --port 8940       # bật lại toàn bộ cổng kiểm
node kit/thumbs/make_thumbs.mjs <dự_án> --port 8941     # 3 thumbnail dọc
```

Dự án đặt ở `projects/<tên>/` (không kèm trong repo), cảnh ở `kit/scenes/<tên>/`. Cần Node.js, Google Chrome, ffmpeg.

## Giọng đọc (TTS)

`kit/voice/make_voice.mjs` gọi API taogiongai (ElevenLabs). **Không có API key trong repo**: đặt biến môi trường `TAOGIONGAI_API_KEY` hoặc file cấu hình riêng ngoài repo.

## Giấy phép tài sản

Tài sản bên thứ ba ghi nguồn trong các file `SOURCE.txt` / `LICENSES.md` cạnh tài sản (HDRI Poly Haven CC0, mô hình CC0, Natural Earth public domain…). Font và mẫu giọng thuộc giấy phép của nhà cung cấp tương ứng.
