# HƯỚNG DẪN DÙNG KIT VIDEO DỌC (Shorts 1080×1920, 60 fps)

Dành cho người không rành lập trình. Mọi lệnh dưới đây đã được chạy thật trên máy này (06/12/2026, RTX 2060 SUPER).
Gõ lệnh trong cửa sổ dòng lệnh (PowerShell hoặc Git Bash), **đứng ở thư mục gốc** `Zack D\`.

## 1. Cần có trên máy

| Thứ | Bản đã thử | Kiểm bằng lệnh |
|---|---|---|
| Node.js | 24.21 | `node -v` |
| ffmpeg + ffprobe (bản "full") | 9.0.2 | `ffmpeg -version` |
| Google Chrome | bản cài sẵn | tự dò `C:\Program Files\Google\Chrome\Application\chrome.exe`; chỗ khác thì đặt biến `CHROME_PATH` |
| Card đồ họa NVIDIA, driver có Vulkan | RTX 2060 SUPER | build in dòng "Backend đồ họa: vulkan" ở cuối |

Không cần `npm install`, không cần mạng. Three.js và thư viện phụ đã nằm sẵn trong `kit/vendor/`.
Lệnh có mở Chrome nhận `--port` (mặc định 8850; hướng dẫn này dùng 8950–8951; không dùng 8765 và 8795–8799). Hai lệnh chạy cùng lúc phải khác cổng.

## 2. Dự án là gì

Mỗi video là một thư mục `projects\<tên>\`. Dự án mẫu `projects\mau\` có đủ mọi phần:

| File | Nội dung | Ai sửa |
|---|---|---|
| `project.json` | danh sách shot (cảnh nào, dài bao lâu, tham số), chữ trên hình | bạn |
| `audio.json` | giọng (cắt đoạn nào của file giọng, đặt ở giây nào), nhạc nền, tiếng động (SFX) | bạn |
| `facts.json` | sổ số liệu: mỗi con số có mã F01, F02…, nguồn, trạng thái | bạn |
| `voice.timeline.json` | mốc từng câu / từ của giọng theo giờ phim | máy tự sinh, đừng sửa |
| `out\` | video, phụ đề, dải khung, báo cáo | máy tự sinh |
| `_work\` | khung PNG tạm, báo cáo chi tiết | máy tự sinh, xoá được |

Cảnh (hình 3D) nằm trong `kit\scenes\<tên cảnh>\`. Dự án chỉ **gọi lại** cảnh và đổi tham số; không phải viết mã.

## 3. Quy trình từ A tới Z

### Quy trình làm một tập (chủ dự án quyết định 2026-12-08)
Mỗi cảnh phải làm **chuẩn ngay từ khi dựng**. **Không còn cổng kiểm từng cảnh**: cảnh dựng xong là xong. Đủ cảnh thì dựng **một bản 1080 hoàn chỉnh** để chủ dự án tự xem bằng mắt tìm lỗi — mắt người chính xác và tiết kiệm token nhất.

| # | Ai | Làm gì | Ra |
|---|---|---|---|
| 1 | Đạo diễn hình (Fable) | Trước mỗi tập: viết định hướng đồ hoạ + **kế hoạch chi tiết bằng số** cho từng shot (giây, cỡ cảnh / `fill`, toạ độ khung, góc máy, màu, env, module kit, lỗi cần tránh). **Không cần mục "Tự kiểm"** | KE_HOACH_CHI_TIET.md trong thư mục 02_dao_dien_hinh của tập |
| 2 | Người dựng cảnh (agent) | Viết cảnh **đúng kế hoạch** rồi DỪNG. Không chạy cổng, không vòng tự kiểm / đo / sửa. Tối đa **một** lần chạy thử (vd. `--only <id> --draft`) chỉ để chắc cảnh không ném lỗi | file cảnh + `project.json` |
| 3 | Leader | Đủ cảnh: dựng bản xem **một lần** `node kit/tools/build.mjs <tên> --review` | `out\<tên>_1080x1920_60_audio.mp4` + `<tên>.de.srt` |
| 4 | Chủ dự án | Xem bằng mắt, gửi **danh sách lỗi** (giây + mô tả) | danh sách lỗi |
| 5 | Leader / người dựng | Sửa đúng các lỗi trong danh sách (bộ đệm chỉ chụp lại shot đã sửa); cần thì dựng lại `--review` cho chủ dự án xem lại | — |
| 6 | Leader | Xuất 4K: `node kit/tools/build.mjs <tên> --scale 2` | `out\<tên>_2160x3840_60_audio.mp4` |

Cổng kiểm máy (lint, camera, vật lý, tất định, màu, sáng, vùng an toàn, kiểm tiếng…) vẫn còn nguyên mã, chỉ chạy khi thêm `--qa` — dùng khi sửa kit hoặc khi nghi một lỗi kỹ thuật cụ thể, không phải bước bắt buộc của tập.

### Bước 1 — Kịch bản
Viết lời bình tiếng Đức, mỗi câu một dòng. Số nào định đưa lên hình phải ghi vào `facts.json` kèm nguồn trước.
**Luật: số chưa có nguồn (`unverified`) không lên hình, kể cả trong phụ đề** — cắt câu đó khỏi lời.

### Bước 2 — Giọng đọc
- Cách không tốn tiền (dự án mẫu dùng cách này): cắt đoạn từ giọng có sẵn trong `kit\voice\samples\` (giọng Lars, bản khô, đã có `voice.json` mốc từng câu). Khai trong `audio.json`, mục `voice`: `file`, `in`/`out` (giây trong file giọng), `offset` (giây trong phim).
- Tạo giọng mới bằng TTS: xem `kit/voice/README.md` (lệnh `make_voice.mjs`, **tốn credit**, khoảng 800–970 credit cho 100 từ). Đợt hoàn thiện kit không chạy lệnh này.
- Muốn biết câu nào nằm ở giây nào: mở `voice.json` cạnh file giọng, mỗi câu có `start`/`end` và danh sách từ.

### Bước 3 — Tạo dự án mới từ mẫu
```
node kit/tools/new_project.mjs video_01 --from mau
```
Lệnh chép `project.json`, `audio.json`, `facts.json` của `mau` sang thư mục dự án mới (`projects\<tên>\`) và đổi tên. Không ghi đè dự án đã có.
Sau đó sửa ba file đó (Notepad++ hoặc VS Code). Mỗi lần sửa xong nên dựng nháp.

### Bước 4 — Dựng nháp (tuỳ chọn, cho người dựng; nhanh, không tiếng)
```
node kit/tools/build.mjs video_01 --draft --port 8950
```
Nháp chụp 1/4 số khung và **bỏ tiếng**, nên **không dùng để gửi người dùng xem**. Ra `out\video_01_1080x1920_60_draft.mp4`.
Người dựng chỉ cần chạy thử tối đa một lần để chắc cảnh không ném lỗi (vd. thêm `--only <id>`).

### Bước 5 — Xem lại
- Bản để xem là bản ở Bước 6 (`--review`). Xem: chữ có đè lên vật chính không, phụ đề có khớp lời không, cắt cảnh có đúng nhịp không, vật có xuyên / lơ lửng không.
- Xem trước từng giây trong Chrome (không chụp):
```
node kit/tools/serve.mjs --port 8951
```
  rồi mở `http://127.0.0.1:8951/kit/index.html?project=../projects/video_01/project.json&t=2.5` (đổi `t` là giây). Tắt server bằng Ctrl+C.
- Mốc tiếng động (SFX) phải khớp hình: trích một khung ra ảnh để xem, ví dụ giây 2,45:
```
ffmpeg -y -ss 2.45 -i projects/mau/out/mau_1080x1920_60.mp4 -frames:v 1 khung_2s45.png
```

### Bước 6 — Dựng bản xem 1080 (có tiếng + phụ đề, không cổng)
```
node kit/tools/build.mjs mau --review --port 8950
```
(`build.mjs mau` không cờ cũng y như vậy; `--review` chỉ thêm việc báo lỗi nếu lỡ kèm `--draft`, `--only`, `--no-audio`, `--scale 2`.)
Một lệnh chạy các bước sản xuất: phụ đề → chụp + mã hoá từng shot (bộ đệm) → ghép → dựng tiếng (tự chuẩn hoá −14 LUFS, đỉnh ≤ −1,5 dBTP) → ghép tiếng. **Không chạy cổng kiểm nào** (từ 08/12/2026). Kết quả trong `projects\mau\out\`:
- `mau_1080x1920_60_audio.mp4` — **bản xem cho người dùng / video để đăng** (hình + tiếng);
- `mau_1080x1920_60.mp4` — hình không tiếng; `mau.de.srt` — phụ đề tiếng Đức để tải lên YouTube.
Build vẫn dừng và báo rõ khi không ra được video: cảnh ném lỗi (in tên shot + giây, hoặc ngăn xếp `[trang error]` trỏ tới file cảnh), ffmpeg lỗi, thiếu file tiếng, `audio.json` sai.
Muốn chạy lại mọi cổng kiểm máy như trước: thêm `--qa` (ra thêm `mau_1080x1920_60_sheet.png` và bảng ĐẠT/TRƯỢT từng cổng). Không muốn tiếng: `--no-audio`.
Thời gian trên dự án mẫu (12,1 s, 726 khung): xem `KIT_PLAN.md` mục 2026-12-08.

#### Sửa một shot cho nhanh (bộ nhớ đệm theo shot)
Build nhớ từng shot đã dựng trong `projects\<tên>\_cache\`. Lần sau chỉ shot có thay đổi mới bị chụp lại, các shot khác lấy lại nguyên đoạn video cũ rồi ghép nối (không mã hoá lại).
1. Sửa đúng shot cần sửa: `params` hoặc `env` của shot đó trong `project.json`, hay file cảnh của shot đó.
2. Muốn xem trước shot nào sẽ bị chụp lại và vì sao (không tốn thời gian chụp):
```
node kit/tools/shots.mjs mau --plan
```
   Dòng `PHẢI CHỤP … đổi: ~tham số shot b_bien` = chỉ shot đó đổi.
3. Chạy lại đúng lệnh build như cũ. Build in `DÙNG LẠI` / `CHỤP MỚI` cho từng shot và thời gian tiết kiệm được.

Số đo trên dự án mẫu (07/12/2026): build lại khi không đổi gì mất 51 giây (trước đây 3–4 phút). Sửa tham số máy quay của shot giữa: chỉ shot đó (216 khung) được chụp lại, cả build 2 phút 08 giây.
Những thay đổi làm NHIỀU shot cùng chụp lại (đúng như vậy, không phải lỗi):
- `dur`, `start`, `transition` của một shot: mọi shot sau nó bị dời khung;
- khối `text` (phụ đề, thẻ số, tiêu đề), `plugins`, `voice.timeline.json`: chữ phủ toàn phim;
- sửa mã dùng chung trong `kit\core`, `kit\text`, `kit\camera`, asset, font…: mọi shot dùng chúng.
Riêng `audio.json` (giọng / nhạc / SFX) thì không làm chụp lại shot nào; `facts.json`, `thumbs.json`, thư mục `_work` / `out` con (vd. `voice\_work`) cũng không.

**Người viết cảnh làm gì và dừng ở đâu** (chủ dự án, 08/12/2026):
- Viết cảnh **đúng kế hoạch chi tiết của đạo diễn hình** (giây, cỡ cảnh, toạ độ, màu, module). Làm chuẩn ngay từ lần viết.
- Viết xong thì **DỪNG**: không chạy cổng (`qa_*`, `--qa`, tất định…), không vòng tự kiểm / tự đo / tự sửa, không mở dải khung để tự chấm.
- Tối đa **một** lần chạy thử, chỉ để chắc cảnh không ném lỗi JS: `node kit/tools/build.mjs <tên> --only <id> --draft --port <cổng>`. Lỗi thì sửa lỗi đó rồi thôi.
- Lỗi nhìn thấy (xuyên vật, chữ đè, sai màu…) do chủ dự án tìm trên bản 1080 và gửi danh sách; người dựng chỉ sửa đúng danh sách đó.

**Quy ước cho người viết cảnh** (để sửa một shot chỉ chụp lại shot đó — từ 08/12/2026):
- Mỗi shot một file cảnh, phần dùng chung tách ra file riêng rồi `import` (như `kit\scenes\splinters\common.js`). Sửa file của shot A → chỉ A chụp lại; sửa file chung → mọi shot import nó chụp lại.
- Import bằng chuỗi cố định: `import … from './common.js'` hoặc `await import('./x.js')`. Đừng ghép tên file mã lúc chạy (`import('./' + ten + '.js')`): kit không đoán được nên lấy cả thư mục cảnh vào hash — sửa bất kỳ file nào trong thư mục cũng làm shot đó chụp lại.
- Asset (ảnh, HDRI, GLB, JSON, shader) đặt trong thư mục cảnh được tính cho MỌI shot của thư mục; đổi một asset làm mọi shot trong thư mục chụp lại. Công cụ node, file thumbnail (`tools\`, `thumbs\`) viết bằng `.mjs` / `.js` thì không ảnh hưởng.
- `setup()` của một shot không được sửa trạng thái dùng chung (biến cấp module, vật liệu dùng chung) mà shot khác đọc: trang dựng mọi shot lúc nạp, nên shot B có thể làm đổi hình shot A mà hash của A không đổi (từ 08/12/2026 build mặc định không vẽ lại khung mẫu nữa — chỉ `--qa` mới có; nghi thì `--fresh`).
- Khối `text: {…}` / `preset:` trong file cảnh được tính chung cho mọi shot (chữ chọn preset theo shot), nên sửa chúng làm cả phim chụp lại.
Nghi đệm dùng nhầm bản cũ: thêm `--fresh` (chụp lại tất cả). Muốn chạy kiểu cũ (không đệm): `--no-cache`.
Xoá cả thư mục `_cache` lúc nào cũng được (lần sau chụp lại hết). Mỗi shot chỉ giữ tối đa 2 phiên bản, nên thử đổi rồi trả lại tham số thì bản cũ vẫn còn và không phải chụp lại.

### Bước 7 — Bản 4K (sau khi chủ dự án đã xem bản 1080 và lỗi đã sửa)
```
node kit/tools/build.mjs mau --scale 2 --port 8950
```
Ra `mau_2160x3840_60_audio.mp4` + `mau.de.srt`, không cổng (thêm `--qa` nếu muốn). Dự án mẫu (đo 06/12, khi còn cổng): 8 phút 08 giây (chụp 2,51 khung/giây), tức khoảng 2 lần bản 1080; file 4K có tiếng 77 MB.

### Bước 8 — Thumbnail (ảnh bìa Shorts dọc)
Hai bước (skill `kit-thumbnail`): **(1)** viết `projects\<tên>\THUMBNAIL_SPEC.md` từ khung `kit\thumbs\templates\THUMBNAIL_SPEC.template.md` (3 phương án A/B/C, chữ ≤ 3 từ + 1 số đã kiểm chứng, vùng an toàn 1080×1350 giữa);
**(2)** khai 3 phương án trong `projects\<tên>\thumbs.json` (mẫu `kit\thumbs\templates\thumbs.example.json`: khung video theo id shot + giây + ghi đè máy, hoặc cảnh riêng trong `kit\scenes\<tên>\thumbs\`) rồi dựng:
```
node kit/thumbs/make_thumbs.mjs toenail_island --port 8970
```
Ra trong `projects\<tên>\out\thumbs\`: master 2160×3840 có chữ / không chữ, bản đăng 1080×1920 PNG + JPG ≤ 2 MB, `kiem_tra_160px.png`, `kiem_tra_vung_an_toan.png`, `CHECKLIST_TU_DONG.md` (máy chấm các mục đo được + tương phản chữ). Khoảng 30 s cho 3 phương án; nháp nhanh: `--draft`.
Mở ảnh kiểm ra xem rồi chép bản chọn vào `videos\<NN_tên>\05_phat_hanh\thumbnail\`. Chi tiết: `kit/thumbs/README.md`.

## 4. Tham số hay sửa

| Ở đâu | Khóa | Ý nghĩa | Ví dụ trong `mau` |
|---|---|---|---|
| `project.json` › `timeline[]` | `id` | tên shot (chữ thường, không dấu) | `a_bam_mong` |
| | `scene` | cảnh của kit: tên thư mục trong `kit\scenes\` hoặc đường dẫn file `.js` | `_modeltest`, `../../kit/scenes/_liquidtest/sea.js` |
| | `dur` | độ dài shot (giây) | `4.5` |
| | `transition` | chuyển cảnh: `cut` (mặc định), `dissolve`, `dip` | — |
| | `params` | tham số riêng của cảnh (góc máy, tư thế, mốc va chạm…) — xem chú thích đầu `scene.js` của cảnh | `camera.dist`, `chip.t0` |
| `project.json` › `text` | `preset` | kiểu chữ | `science_pro_de` |
| | `voice` | phụ đề đốt vào hình theo giọng | `voice.timeline.json` |
| | `counters[]` | thẻ đếm số: `label`, `from`, `to`, `t0`, `t1`, `fact` | `Zehennägel pro Mensch`, 0 → 10, `F01` |
| | `titles[]` | câu tiêu đề / câu hỏi: `text` (`*chữ*` = tô màu), `t0`, `t1` | `Was passiert *danach*?` |
| `project.json` › `qa` | `rhythm.events` | mốc "hình đổi" nằm trong mã cảnh mà máy không tự thấy | `[1.3]` |
| `audio.json` | `voice[]` | `file`, `in`, `out`, `offset` | 3 đoạn từ `toenail_island` |
| | `music.mood` / `gainDb` | nhạc nền: `curious`, `tense`… / chỉnh to nhỏ | `curious`, `0` |
| | `events[]` | SFX: `t` (giây phim), `type` (`impact`, `whoosh`, `tick`, `drop`, `splash`, `pop`…), `gain`, `pan` | 12 sự kiện |
| `facts.json` › `facts[]` | `id`, `claim`, `value`, `source_url`, `checked_on`, `status` | `verified` lên hình được; `illustrative` = số minh hoạ; `unverified` = không lên hình | F01–F03 |

### Đổi nền (studio xanh → biển / dưới nước) bằng project.json
Thêm khóa `env` vào shot trong `timeline` — không sửa mã cảnh, dự án cần plugin `core/look.js` (như `mau`):
```json
{ "id": "a_bam_mong", "scene": "_modeltest", "dur": 4.5,
  "env": { "preset": "sea_day", "time": 16.9, "waves": 0.45, "clouds": 0.45, "sunAz": -5, "blur": 0.3 },
  "params": { … } }
```
Preset: `studio_blue` (mặc định khi không khai — y như cũ), `sea_day` (biển ban ngày, chân trời, mây, nắng lấp lánh), `sea_midday` /
`sea_clear` / `sea_sunset` (biển + bầu trời ảnh HDRI thật: trưa mây rải / trời trong / hoàng hôn; nắng trong ảnh tự xoay về `sunAz`), `underwater`
(dưới nước, tia nắng, hạt lơ lửng). Vật cắm xuống biển (đặt `seaY` = mực nước theo đơn vị cảnh) tự có viền bọt, gợn tròn và phần chìm
mờ dần vào nước; tắt bằng `"contact": false`. Hay chỉnh: `time` (giờ 5–19,5: trưa trắng → chiều vàng → hoàng hôn cam), `sunAz` (0 = nắng
ngay trước máy; khung dọc hẹp nên giữ trong khoảng −8…8 nếu muốn thấy vệt nắng trên nước), `waves` (0–1), `clouds` (0–1),
`blur` (0–1, độ mờ hậu cảnh). Ánh sáng trên tay / chân tự đổi theo nền. Đầy đủ: `kit/env/README.md`; ví dụ chạy được:
`projects/_envtest` (`node kit/tools/build.mjs _envtest --port 8970`). Tay / chân mô hình mặc định có cẳng tay / cẳng chân mờ dần
(không lộ mặt cắt); đổi bằng `ending: 'sleeve' | 'none'` khi tạo (`kit/characters/README_MODEL.md`).

Chỉ sửa `audio.json` (giọng / nhạc / SFX) mà hình giữ nguyên: build lại bình thường cũng được (mọi shot dùng lại đệm, khoảng 1 phút với dự án mẫu); hoặc chạy riêng chuỗi tiếng trên MP4 hình đã có:
```
node kit/tools/audio_render.mjs --project mau
node kit/tools/qa_audio.mjs --project mau
node kit/tools/mux.mjs --project mau --force
node kit/tools/verify_mp4.mjs --project mau --loud
```
Mức chuẩn tiếng (không cần chỉnh, `audio_render` tự chuẩn hoá): −14 LUFS, đỉnh thật ≤ −2 dBTP. Hai lệnh kiểm `qa_audio` / `verify_mp4` là tuỳ chọn (build chỉ chạy chúng khi `--qa`).

## 5. Khi build dừng: mã lỗi và cách sửa

Build in bảng TÓM TẮT, dòng TRƯỢT kèm lý do và gợi ý. Không `--qa` thì chỉ còn các mã 1 (cảnh ném lỗi / trang không nạp — in tên shot hoặc file cảnh; ffmpeg lỗi), 22, 23, 24, 130. Các mã khác chỉ gặp khi chạy `--qa` hoặc chạy riêng từng cổng. Mã thoát (số cuối cùng) cho biết cổng nào:

| Mã | Cổng | Thường do | Sửa |
|---|---|---|---|
| 1 | lỗi chung | sai tên dự án, JSON hỏng (thiếu dấu phẩy, ngoặc) | đọc dòng lỗi; dán file JSON vào trình kiểm JSON |
| 2 | ffprobe | khổ / fps / số khung sai | thường do chụp dở: chạy lại cùng lệnh |
| 3 | màu (PSNR) | lệch màu khung PNG ↔ MP4 | chạy lại; còn trượt thì báo người làm kit |
| 4 | tất định | cảnh vẽ khác nhau giữa hai lần | báo người làm kit (mã cảnh có ngẫu nhiên) |
| 5 | sáng | khung đen / phẳng | kiểm `camera` trong `params` (máy quay vào chỗ trống) |
| 6 | vùng an toàn | chữ hoặc vật chính lọt vào vùng nút bấm của Shorts (y < 288, y > 1440, x > 918 ở nửa dưới) | dời / rút ngắn chữ, chỉnh `camera` |
| 7 | lint | mã cảnh dùng `Math.random` / `Date.now` | báo người làm kit |
| 8 | camera (qa_motion) | máy giật, nhảy, vật chính ra khỏi khung | giảm biên độ / tăng thời lượng cú máy |
| 9 | vật lý (qa_physics) | vật xuyên nhau, lơ lửng, rơi sai, camera chui vào vật | đọc `out\qa_physics.json` (cặp vật, giây, độ sâu mm, gợi ý); chỉnh tham số vị trí |
| 10 | mờ tiền cảnh | > 25 % khung bị nhoè | giảm DOF / dời máy |
| 11 | số liệu (qa_facts) | số trên hình không có mã Fxx, hoặc mã trỏ tới fact `unverified` | thêm fact có nguồn, hoặc bỏ số khỏi hình |
| 21 | kiểm tiếng (qa_audio) | quá to, đỉnh > −1,5 dBTP, nhạc lấn giọng, độ dài tiếng ≠ hình | giảm `gain` SFX / `music.gainDb` |
| 22 | thiếu file | file giọng / nhạc khai trong `audio.json` không có | sửa đường dẫn `file` |
| 23 | `audio.json` sai | khóa lạ, `in` ≥ `out`, sự kiện ngoài độ dài phim | đọc dòng lỗi |
| 24 | ghép tiếng | ffmpeg lỗi | chạy lại |
| 25 | kiểm MP4 có tiếng | thiếu luồng tiếng, sai độ dài | chạy lại; còn trượt thì báo người làm kit |
| 26 | phụ đề (`make_srt --strict`) | khối phụ đề > 17 ký tự/giây | chỉ khi chạy riêng với `--strict`; trong build chỉ là cảnh báo |
| 130 | — | bạn bấm Ctrl+C | chạy lại cùng lệnh = chụp tiếp |

Chỉ **cảnh báo** (không dừng build): nhịp cắt (`qa_rhythm`, ví dụ "đầu video 2,5 s không đổi hình"), phụ đề quá nhanh, độ sáng trung bình lệch nhẹ.
Chạy riêng từng cổng để sửa nhanh, không phải build lại:
```
node kit/tools/qa_facts.mjs mau
node kit/tools/qa_rhythm.mjs mau
node kit/tools/make_srt.mjs mau
node kit/tools/qa_physics.mjs mau --port 8951
node kit/tools/verify_mp4.mjs projects/mau/out/mau_1080x1920_60_audio.mp4 --loud
```

## 6. Giới hạn đã biết (thật, chưa giải quyết)

- **Chưa có tai người trong vòng kiểm tiếng.** Máy đo được độ to, đỉnh, nhạc dưới giọng; còn hay hay dở, SFX có giả không thì phải tự nghe (`kit/audio/README.md` mục 9).
- **Mốc SFX phải khai tay** trong `audio.json` (trích khung để dò giây). Máy không tự lấy mốc va chạm từ cảnh.
- **Giọng chưa đạt đích chất lượng**: mẫu tốt nhất được chấm 8,5/10, giọng gốc tiếng Anh 9,5–9,7 (`kit/voice/README.md`). Mốc từng từ trong `voice.json` chỉ là ước lượng theo số chữ cái, nên phụ đề theo từ có thể lệch vài trăm ms.
- **Chụp chậm**: khoảng 6–9 khung/giây ở 1080×1920; phim 60 s ≈ 3 600 khung ≈ 7–10 phút chỉ riêng bước chụp (cảnh nặng còn chậm hơn); 4K chậm hơn nhiều. Chưa có đường xuất nhanh và chưa có bộ nhớ đệm theo shot: sửa một shot là chụp lại cả phim.
- **Cổng nhịp chỉ đọc `project.json`**: chuyển động viết trong mã cảnh nó không thấy, nên hay báo giả "không đổi hình" — khai mốc ở `qa.rhythm.events` (như `mau`).
- **Cổng vật lý**: chỉ kiểm vật mà cảnh đã khai trong `config.physics`; vật không khai thì không kiểm. Độ sâu xuyên là phép đo gần đúng.
- **Tay / chân mô hình**: da không tạo nếp khi gập ngón; chưa có thân người, cẳng tay bị cắt nên máy phải giấu miệng cắt (`kit/characters/README_MODEL.md`).
- **Phụ đề**: build xuất `.de.srt` theo câu (≤ 2 dòng × 42 ký tự, 1–6 s); câu đọc nhanh hơn 17 ký tự/giây chỉ được cảnh báo, phải tự sửa lời hoặc `in`/`out`.
- Chưa thử tải MP4 lên YouTube; chưa kiểm trên máy khác (tất định chỉ đảm bảo trên cùng máy, cùng bản ffmpeg / driver).
- Nền biển (`env`): vật chạm nước có bọt / gợn / phần chìm mờ dần nhưng không phản chiếu, không khúc xạ, không tóe nước; mây thủ tục là lớp 2D, mây trong ảnh HDRI đứng yên (`kit/env/README.md` mục 7).
- Không có thư viện nội tạng / nhân vật toàn thân hoàn chỉnh; dự án mới chỉ ghép lại các cảnh có sẵn trong `kit\scenes\`.

## 7. Tài liệu sâu hơn

- `STYLE_BIBLE.md` — hướng đồ họa, màu, bố cục khung dọc.
- `KIT_PLAN.md` — tình trạng từng module.
- `kit/tools/README.md` — mọi công cụ dòng lệnh và cổng kiểm.
- `kit/audio/README.md`, `kit/voice/README.md`, `kit/text/README.md`, `kit/camera/README.md`, `kit/env/README.md`, `kit/thumbs/README.md` (thumbnail) — từng module.
- Kiểm đường dẫn trong tài liệu còn đúng không: `node kit/tools/kiem_tra_tai_lieu.mjs`
