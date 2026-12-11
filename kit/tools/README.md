# Công cụ xuất hình và QA (M3)

Mọi lệnh chạy **từ thư mục gốc** (`Zack D\`), chỉ cần `node`, `ffmpeg`, `ffprobe` trong PATH và Google Chrome đã cài (tự dò; hoặc đặt biến `CHROME_PATH`). Không cần `npm install`.

Dự án nằm ở `projects\<tên>\project.json`. Công cụ chỉ ghi vào `projects\<tên>\out\` (video, dải khung), `projects\<tên>\_work\` (khung PNG tạm, profile Chrome tạm — tự xóa, báo cáo JSON) và `projects\<tên>\_cache\` (đoạn MP4 từng shot của bộ nhớ đệm — mục "Bộ nhớ đệm theo shot"; xoá cả thư mục này lúc nào cũng được, lần build sau chụp lại).

## Dùng hằng ngày

```
node kit/tools/new_project.mjs video_01 --from mau            # tạo dự án bằng cách chép dự án mẫu (giọng + nhạc + phụ đề + sổ số liệu), dựng được ngay
node kit/tools/new_project.mjs video_01                       # hoặc dự án trống (một cảnh _template)
node kit/tools/new_scene.mjs video_01 mo_dau --from _template  # thêm cảnh (chép cảnh mẫu của kit)
node kit/tools/serve.mjs                                       # xem trước trong Chrome (cổng 8850)
node kit/tools/build.mjs video_01 --review                     # BẢN XEM cho người dùng: 1080×1920 đủ khung, tiếng + SRT, KHÔNG cổng (= mặc định)
node kit/tools/build.mjs video_01                              # như --review (mặc định không cổng từ 2026-12-08)
node kit/tools/build.mjs video_01 --scale 2                    # bản 4K 2160×3840 có tiếng + SRT, không cổng
node kit/tools/build.mjs video_01 --qa                         # bật lại MỌI cổng như trước (lint, qa_motion, qa_physics, tất định, PSNR, sáng, vùng an toàn, sheet, qa_audio, verify_mp4)
node kit/tools/build.mjs video_01 --draft                      # nháp cho NGƯỜI DỰNG: 1/4 số khung, KHÔNG tiếng — không gửi người dùng
node kit/tools/build.mjs video_01 --only mo_dau --draft        # nháp riêng một cảnh
node kit/tools/build.mjs video_01 --audio nhac.wav             # ghép một file nhạc lúc mã hoá (không đệm)
```

Kết quả: `projects\video_01\out\video_01_1080x1920_60.mp4` (hình) và, khi dự án có `audio.json`, `…_60_audio.mp4` = **bản xem / bản đăng** (hình + tiếng) + `<dự án>.de.srt`. Tên file giữ như cũ (`_audio.mp4`), không có tên `_review` riêng. Dải khung `…_sheet.png` chỉ còn ra khi `--qa`.
Mỗi lệnh có mở Chrome nên ghi `--port` (ví dụ `--port 8950`); hai lệnh chạy song song phải khác cổng.

## Quyết định 2026-12-08: mặc định KHÔNG cổng kiểm

Chủ dự án: mỗi cảnh làm chuẩn ngay từ đầu; bỏ hoàn toàn cổng kiểm từng cảnh; đủ cảnh thì dựng một bản 1080 hoàn chỉnh để người dùng tự xem bằng mắt tìm lỗi (chính xác và tiết kiệm token nhất). Vì vậy:

| Chế độ | Bước chạy | Ra |
|---|---|---|
| mặc định = `--review` | make_srt (chỉ tạo file, cảnh báo không chặn) → chụp + mã hoá theo shot (`shots.mjs`, đệm theo hash, KHÔNG vẽ lại khung mẫu, KHÔNG đo PSNR đoạn) → ghép concat → `audio_render` (trộn + chuẩn hoá −14 LUFS, TP ≤ −1,5 dBTP — đây là xử lý) → `mux` | `…_1080x1920_60_audio.mp4` + `<dự án>.de.srt` |
| `--scale 2` | như trên ở 2160×3840 | `…_2160x3840_60_audio.mp4` + `<dự án>.de.srt` |
| `--draft` | như trên nhưng 1/4 khung, không tiếng | `…_draft.mp4` — chỉ cho người dựng |
| `--qa` (kèm được mọi cờ trên) | toàn bộ bảng cổng bên dưới, y như trước | như trên + `…_sheet.png`, báo cáo cổng |

`--review` khác mặc định ở chỗ báo lỗi nếu đi cùng `--draft`, `--every`, `--only`, `--no-audio`, `--scale ≠ 1`, `--audio` (để chắc bản gửi người dùng đủ khung và có tiếng).
Vẫn DỪNG (không cần `--qa`) khi không ra được video: trang kit không nạp được / cảnh ném lỗi khi dựng (in ngăn xếp `[trang error]` + bảng file cảnh → shot), cảnh ném lỗi khi vẽ một khung (in `Shot <id> lỗi khi vẽ khung N (giây s)`), ffmpeg mã hoá / ghép lỗi, đoạn mã hoá thiếu khung hoặc sai khổ (đếm gói bằng ffprobe — kiểm sản xuất, không chấm điểm), thiếu file tiếng (22), `audio.json` sai (23), mux lỗi (24), Ctrl+C (130).
Mã cổng giữ nguyên, không xoá; chạy riêng từng cổng vẫn được (bảng "Từng công cụ"). Đoạn đệm tạo khi không `--qa` không mang dấu `gated`, nên lần `--qa` sau chạy đủ `qa_motion` / `qa_physics` / tất định trên cả phim.

## build.mjs --qa — chạy các cổng theo thứ tự, trượt là DỪNG (trước 2026-12-08 đây là mặc định)

| # | Cổng | Trượt khi |
|---|---|---|
| 1 | lint | cảnh của dự án, cảnh kit dự án dùng, plugin, `kit/core` có `Math.random`, `Date.now`, `performance.now` (bỏ qua chú thích) |
| 1′ | số liệu (`qa_facts.mjs`, chỉ khi có `facts.json`) | số trên hình không gắn mã Fxx / mã trỏ tới fact `unverified` — mã 11 (`--strict` thì cảnh báo cũng chặn) |
| 1″ | nhịp (`qa_rhythm.mjs`) | **chỉ cảnh báo**, không dừng build. Chuyển động trong mã cảnh không thấy được → khai mốc ở `"qa": { "rhythm": { "events": [giây] } }` |
| 1‴ | phụ đề (`make_srt.mjs`, khi `audio.json` có giọng kèm `voice.json`) | **chỉ cảnh báo**; ra `out/<dự án>.de.srt` + `voice.timeline.json` (mục make_srt) |
| 1a | chuyển động camera (`qa_motion.mjs`, M5) | giật / nhảy / đứng chết / chủ thể ra khỏi dải y — mã 8. Bỏ bằng `--skip-motion` |
| 1b | vật lý (`qa_physics.mjs`, M14) | xuyên vật, lơ lửng, rơi sai g, camera chui vào vật… (mục qa_physics bên dưới) — mã 9. Cảnh chưa khai `config.physics` chỉ cảnh báo (`--strict` thì chặn). Bỏ bằng `--skip-physics` |
| 2 | tất định | 2 tiến trình Chrome riêng, thứ tự vẽ khác nhau, mỗi mốc vẽ 2 lần cách 1,5 s trong cùng tiến trình; SHA-256 ở 3 mốc phải trùng cả giữa 2 tiến trình lẫn giữa 2 lần vẽ (bỏ qua ở `--draft`) — mã 4 |
| 3 | chụp (mặc định: `shots.mjs`, chỉ shot chưa có trong `_cache`) | trang kit lỗi, GPU phần mềm, ghi PNG lỗi; đoạn mới thiếu khung / sai khổ / PSNR khung giữa < 38 dB |
| 4 | ghép (mặc định: concat stream-copy các đoạn) | ffmpeg lỗi, thiếu khung, thiếu đoạn |
| 5 | ffprobe | khác 1080×1920 (hoặc 2160×3840 khi `--scale 2`), khác 60 fps, số khung ≠ thời lượng × 60, không phải yuv420p / BT.709 |
| 6 | màu | PSNR giữa khung PNG giữa phim và khung đó trong MP4 < 38 dB (lệch màu / lệch khung), đo sau khi co cả hai về 1/4 khung (270×480, trung bình vùng). Lý do: ở toàn khung, shot mặt nước của `mau` nén crf 16 chỉ được 34,8–36,9 dB dù màu đúng, còn giải mã sai ma trận BT.601 cho 30–34 dB → không tách được. Ở 1/4 khung: đúng 41,9–48,9 dB, sai ma trận 30,5–34,6 dB, lệch 1 khung 20,3 dB. Bảng tóm tắt in thêm PSNR toàn khung để tham khảo |
| 7 | sáng + mờ tiền cảnh | mờ tiền cảnh > 25 % (khi có `post.stats()` của M2) — mã 10; khung gần như phẳng / đen — mã 5. Sáng TB ngoài 0,48–0,56 hoặc cảnh 3D cháy trắng > 1 % chỉ CẢNH BÁO; `--strict` (hoặc `"qa": {"strict": true}` trong project.json) thì chặn |
| 8 | vùng an toàn | điểm neo chủ thể hoặc chữ vào y < 288 / y > 1440; chữ ở nửa dưới vượt x 918 |
| 9 | dải khung | ffmpeg lỗi |
| 10 | tiếng (chỉ khi có `audio.json`, bản đủ, không `--only` / `--draft` / `--audio` / `--no-audio`) | `audio_render` (22 thiếu file, 23 `audio.json` sai) → `qa_audio` (21) → `mux --force --video <MP4 vừa ghép>` (24) → `verify_mp4 <…_audio.mp4> --loud --frames N` (25; `--scale 2` thì kiểm 2160×3840). Chi tiết: `kit/audio/README.md` |

Tham số: `--qa` (bật bảng cổng này), `--review` (bản xem, xem mục trên), `--draft` (chụp thưa, mặc định `--every 4`), `--every N`, `--only <idCảnh>`, `--scale 2` (master 2160×3840), `--audio file`, `--nvenc`, `--crf 16`, `--strict`, `--keep-frames` (giữ PNG; mặc định xóa khi mọi cổng đạt), `--skip-motion`, `--skip-physics`, `--no-audio` (không chạy chuỗi tiếng dù có `audio.json`), `--fresh` (bỏ qua bộ nhớ đệm: chụp lại mọi shot, ghi đè đệm), `--no-cache` (kiểu cũ: `capture.mjs` → `encode.mjs` một mạch), `--no-probe` (không vẽ lại khung mẫu để kiểm đoạn dùng lại), `--port 8850`, `--angle vulkan|d3d11` (mọi công cụ đều nhận; tương đương biến `KIT_ANGLE`).
Cổng 1a, 1b chạy TRƯỚC khi chụp (không vẽ khung lớn, vài giây mỗi cảnh) để lỗi chuyển động / vật lý bị chặn trước khi tốn thời gian chụp. Dự án cũ chưa từng qua `qa_motion` có thể bắt đầu trượt ở cổng 1a: sửa theo gợi ý hoặc tạm thêm `--skip-motion`.
Khi trượt: shot đã vào `_cache` được giữ, shot đang chụp dở giữ PNG trong `_work/shots/…`; sửa rồi chạy lại cùng lệnh sẽ chụp tiếp. Kiểu cũ (`--no-cache`): khung PNG đã chụp được giữ; nếu mã cảnh / dữ liệu / lõi đổi, khung cũ tự bị xóa và chụp lại (in tên file đã đổi). Vân tay của kiểu cũ nay tính cả cảnh khai bằng đường dẫn `.js` (vd. `../../kit/scenes/_liquidtest/sea.js`) và module chúng import — trước đây sửa `sea.js` mà khung cũ vẫn được dùng.

## Bộ nhớ đệm theo shot (`shots.mjs`) — sửa 1 shot thì chỉ chụp lại shot đó

Mặc định của `build.mjs` (trừ khi `--no-cache`, `--only`, `--audio` — ba trường hợp này chạy kiểu cũ). Mỗi shot được chụp và mã hoá thành một đoạn `projects/<dự án>/_cache/<cấu hình>/<idShot>_<hash16>.mp4` (kèm file mô tả cùng tên đuôi .json và ảnh khung giữa gốc đuôi .ref.png). Thư mục cấu hình gồm khổ, fps, nháp và bộ mã hoá, ví dụ `1080x1920_60_x264-crf16-slow`, `1080x1920_60_nhap-e4_x264-crf16-slow`, `2160x3840_60_x264-crf16-slow`: nháp / đủ / 4K / crf khác không bao giờ lẫn nhau. Các đoạn được ghép bằng `ffmpeg -f concat -c copy` (không mã hoá lại) thành đúng file `out/<dự án>_1080x1920_60.mp4` như trước.

```
node kit/tools/build.mjs mau --port 8965             # lần đầu: chụp mọi shot; lần sau: chỉ shot đổi
node kit/tools/shots.mjs mau --plan                  # chỉ xem shot nào có sẵn / phải chụp và VÌ SAO (không mở Chrome)
node kit/tools/build.mjs mau --port 8965 --fresh     # chụp lại tất cả (ghi đè đệm)
node kit/tools/build.mjs mau --port 8965 --no-cache  # kiểu cũ
```

**Chia đoạn.** Khung i thuộc đoạn của cảnh `timeline.at(i/60).index` — chính hàm của lõi (`shots.mjs` import `kit/core/timeline.js`; khi mở trang còn đối chiếu số khung, `start`, `dur` với timeline của trang). Hệ quả với chuyển cảnh: khung hoà hình (`dissolve`) nằm trong đoạn của shot SAU và shot trước được tính vào hash của đoạn đó (in "gồm chuyển cảnh với …"); `dip` và mọi `start`/`dur`/`offset`/`transition` nằm trong "khung xương timeline" mà mọi đoạn đều băm, nên đổi chuyển cảnh hay độ dài một shot làm các shot sau (bị dời khung) chụp lại — đúng, vì chữ toàn phim (`text.*`, mốc giây toàn phim) rơi vào khung khác.

**Hash của một đoạn** (sha256 của các dòng, ghi đủ trong `.json` để in lý do đổi):
- phiên bản đệm, thư mục cấu hình, Chrome (đường dẫn, cỡ file, thư mục phiên bản) + backend ANGLE, khoảng khung [f0, f1) và `--every`;
- phần chung của `project.json` (mọi khoá trừ `timeline`, `note`, `qa`: plugin, khối `text`…) và khung xương timeline (id, scene, start, dur, offset, transition, `params.text` của MỌI shot);
- toàn văn mục timeline (cả `params`) của các shot có mặt trong đoạn;
- nội dung (sha1, nhớ theo cỡ + mtime trong `projects/<dự án>/_cache/filehash.json`) của: **file JS theo đồ thị import** (`lib/deps.mjs`: từ `kit/index.html`, `core/engine.js`, plugin của dự án và của index.html, và file cảnh của các shot trong đoạn; đặc tả trần `three`, `three/addons/…` đổi qua importmap; theo cả `new URL('<file>', import.meta.url)` và chuỗi `'./x.js'` trong mã; file nằm trong `kit/scenes/<d>/` thì lấy thêm mọi file KHÔNG PHẢI MÃ của `<d>` (asset, trừ `*.md`) — file mã khác của `<d>` (cảnh shot khác, `tools/`, `thumbs/`) không lấy, trừ khi một file đồ thị trong `<d>` có `import(<biểu thức>)` / Worker → cả thư mục; sửa 2026-12-08, trước đó lấy cả thư mục nên sửa 1 file cảnh splinters làm 13 shot chụp lại), khối `text: {…}` / `preset:` trong file cảnh của MỌI shot (băm chung), **mọi file không phải JS** trong `kit/**` trừ `tools`, `docs`, `audio`, `scenes`, `thumbs`, `*.md` (asset, GLB, HDRI, font, JSON dữ liệu — đường dẫn asset hay ghép lúc chạy nên lấy hết cho an toàn), `tools/lib/chrome.mjs` + `session.mjs` (cờ Chrome), file trong thư mục dự án trừ `out`, `_work`, `_cache` (ở mọi cấp), thư mục con có `project.json` riêng, `project.json` (đã tính theo cấu trúc), `audio.json`, `thumbs.json`, `facts.json`, file âm thanh, `.srt`, `.md` — và file `voice` của khối `text`.
- Chọn đồ thị import thay vì "mọi `kit/**/*.js`": module kit không ai nạp (thư mục đang làm dở của người khác) đổi thì không làm mất đệm. Import động bằng chuỗi ghép lúc chạy không theo được — trong kit chỉ có plugin / cảnh (đã thêm làm điểm vào) và `ctx.moduleURL` (chính file cảnh).
- Không tính: `audio.json` (sửa giọng / nhạc / SFX → build lại chỉ dựng lại tiếng, hình dùng lại 100 %), `note`, `qa`.
- Cái giá của an toàn: thêm / sửa BẤT KỲ file không phải JS trong `kit/assets`, `kit/text`… (kể cả asset không shot nào dùng) làm mọi shot chụp lại. Ví dụ 07/12/2026: thêm HDRI vào `kit/assets/env` làm cả 3 shot của `mau` mất đệm. `shots.mjs --plan` in đúng file gây ra.

**Lưới an toàn** (vì hash tĩnh có thể sót phụ thuộc):
1. (chỉ khi `--qa`; từ 2026-12-08 mặc định tắt) Trước khi dùng lại một đoạn, mở trang và vẽ lại 3 khung mẫu (đầu, giữa, cuối đoạn), so SHA-256 điểm ảnh với lúc tạo; chuỗi GPU khác lúc tạo cũng tính là cũ → chụp lại (in lý do). Tốn một lần mở trang (≈ 5–7 s với `mau`); `--qa --no-probe` bỏ riêng bước này. Không `--qa` và mọi shot trùng hash → không mở Chrome. Nghi đệm cũ: `--fresh`.
2. Băm lại ngay sau khi trang nạp xong (module + asset đã nạp hết ở `KIT.ready`); khác lần băm đầu = có file đổi giữa chừng (người khác đang sửa kit) → đóng trang, đợi 20 s, thử lại (tối đa 3 lần). Không có bước này thì đoạn mới bị dán nhãn bằng hash của mã cũ.
3. Bước ghép (`--join`) dùng đúng danh sách đoạn mà bước chụp vừa chọn (`_work/shots/<cấu hình>/plan.json`), không băm lại.

**Cổng QA** (chỉ khi `--qa`; mặc định chỉ còn kiểm sản xuất: đoạn mới đủ số khung + đúng khổ, phim ghép đủ số khung). Đoạn mới: đủ số khung, đúng khổ, PSNR (1/4 khung) giữa ảnh mẫu .ref.png và khung đó trong đoạn ≥ 38 dB — trượt thì đoạn không vào đệm. Toàn phim (sau khi ghép): ffprobe, PSNR ảnh mẫu của TỪNG shot ↔ khung đúng chỉ số toàn phim (bắt lệch / lặp / mất khung ở chỗ nối, lệch 1 khung ≈ 20 dB), sáng, vùng an toàn, dải khung, chuỗi tiếng — như cũ. `qa_motion`, `qa_physics`, tất định: nếu MỌI shot đều có sẵn trong đệm và đoạn được tạo trong một build đã qua 3 cổng này (`gated` trong `.json`) thì BỎ QUA (không có khung mới để kiểm); nếu khung mẫu buộc chụp lại thì 3 cổng được CHẠY BÙ ngay sau bước chụp. Có shot đổi → chạy như cũ trên cả phim.

**Dọn đệm.** Sau mỗi lần ghép: mỗi shot giữ tối đa 2 phiên bản dùng gần nhất trong một thư mục cấu hình (thử đổi rồi trả lại tham số → bản cũ vẫn còn, không chụp lại). Chỉ xoá file đúng mẫu `<id>_<hash16>.(mp4|json|ref.png)` có `.json` với `"tool": "shotcache"`. PNG của đoạn bị xoá ngay khi đoạn đã vào đệm (giữ bằng `--keep-frames`).

**Nháp** (`--draft`/`--every N`): mỗi đoạn lấy mẫu từ khung đầu CỦA SHOT (f0, f0 + N, …) thay vì từ khung 0 của phim, nên nháp có đệm có thể khác nháp `--no-cache` ở vài khung giữ quanh chỗ nối (bản đủ không bị ảnh hưởng).

**Số đo** (`projects/mau`, 12,1 s, 726 khung, 3 shot cắt thẳng; RTX 2060 SUPER, ngày 07/12/2026; agent khác đang sửa `kit/env`, `kit/core` cùng lúc):

| Phép thử | Kết quả |
|---|---|
| Lần 1, đệm trống (`--keep-frames`) | 3/3 shot chụp mới, 726 khung 9,81 khung/giây; bước chụp + mã hoá 1 phút 25 giây; cả build 3 phút 13 giây |
| Lần 2, không đổi gì | 0 shot chụp lại (3 khung mẫu/shot khớp); bước chụp 12 giây (mở trang + khung mẫu); 3 cổng tiền chụp bỏ qua; **cả build 51,5 giây**; framemd5 726/726 khung trùng lần 1 |
| Đổi `params.camera` (to.dist 4,1 → 4,05) của shot giữa `b_bien` (rồi trả lại nguyên văn) | chỉ `b_bien` chụp lại (216 khung, 10,07 khung/giây); bước chụp 35 giây; cả build 2 phút 08 giây (có shot đổi nên 3 cổng tiền chụp chạy: 52 giây); khung 0–269 và 486–725: 270/270 và 240/240 trùng framemd5, khung 270–485: 0/216 trùng (đúng: máy quay khác) |
| Điểm nối (2 chỗ ghép) | PTS bước 256/15360 s đều cả 725 bước, không khung trùng liền kề; framemd5 phim = nối framemd5 từng đoạn; khung 269/270 và 485/486 khớp đoạn nguồn |
| So với `--no-cache` | PNG nguồn: 726/726 trùng framemd5. MP4 giải mã: 264/726 khung trùng — x264 một mạch cả phim có lookahead / mbtree vượt qua chỗ nối, mã hoá từng shot thì không. PSNR giữa hai MP4 trung bình 47,3 dB (tối thiểu 41,1 dB); so với PNG gốc: 39,044 dB (không đệm) và 39,042 dB (đệm) — chênh 0,002 dB, mắt thường không thấy. Mã hoá lại PNG của bản `--no-cache` theo từng shot cùng tham số → 3 file MP4 trùng MD5 từng byte với 3 đoạn trong đệm, framemd5 726/726 |
| `--no-cache` (đối chứng) | cả build 3 phút 19 giây (chụp 1 phút 36 giây, ghép 12 giây) |

**Rủi ro còn lại — khi nào đệm có thể dùng nhầm bản cũ:**
- Phụ thuộc chéo giữa shot ngoài những gì hash tính: `kit/text/text.js` nạp file cảnh của MỌI shot để đọc `config.text`. Từ 2026-12-08 các khối `text: {…}` / `preset:` viết trong file cảnh được băm chung cho mọi shot, nhưng `config.text` dựng gián tiếp (biến, hàm) thì không bắt được. Trang dựng (`setup`) mọi shot lúc nạp: shot B sửa trạng thái module dùng chung có thể đổi hình shot A. Khung mẫu bắt được nếu hình đổi ở khung mẫu; chắc chắn thì `--fresh`.
- File đổi nội dung mà giữ nguyên cỡ VÀ mtime (công cụ chép giữ mtime) → nhớ băm `filehash.json` trả hash cũ. Xoá `projects/<dự án>/_cache/filehash.json` để băm lại hết.
- Driver GPU / Chrome cập nhật mà chuỗi renderer và thư mục phiên bản Chrome không đổi; trạng thái module dùng chung giữa hai shot cùng một file cảnh; import động bằng chuỗi ghép lúc chạy. Khung mẫu (trừ khi `--no-probe`) là lưới cuối, nhưng chỉ nhìn 3 khung mỗi shot.
- `shots.mjs` chạy tay (không qua build) tạo đoạn chưa qua `qa_motion` / `qa_physics` (`gated: false`): build sau sẽ chạy lại 3 cổng đó, không bỏ qua.

## Từng công cụ

| Lệnh | Việc |
|---|---|
| `serve.mjs [--port 8850] [--log]` | server tĩnh gốc ROOT (project ngoài `kit/` vẫn nạp được). Mở `http://127.0.0.1:8850/kit/index.html?project=../projects/<tên>/project.json&t=2.5&guides=1` |
| `capture.mjs <dự án> [--from s] [--to s] [--scale 1\|2] [--every N] [--only id] [--fresh]` | chụp `frame_%06d.png` vào `_work/frames…/`; in tiến độ, tốc độ, thời gian còn lại; Ctrl+C rồi chạy lại = chụp tiếp |
| `shots.mjs <dự án> --port N [--scale 2] [--every N] [--crf 16] [--nvenc] [--fresh] [--keep-frames] [--qa [--no-probe]] [--plan] [--no-join \| --join]` | bộ nhớ đệm theo shot (`--qa`: vẽ lại khung mẫu của đoạn dùng lại + PSNR đoạn mới; mặc định tắt từ 2026-12-08) (mục riêng ở trên): chụp + mã hoá shot thiếu vào `_cache`, rồi ghép concat stream-copy; `--plan` chỉ in shot nào có sẵn / phải chụp và lý do, ghi `_work/reports/shots_plan.json` |
| `encode.mjs <dự án> [--audio f] [--nvenc] [--crf 16] [--preset slow] [--from --to] [--every N] [--only id] [--scale 2]` | PNG → MP4 libx264, yuv420p, `scale=out_color_matrix=bt709:out_range=tv`, gắn cờ BT.709; nháp giữ mỗi ảnh N khung để vẫn đúng 60 fps / đủ số khung |
| `verify.mjs <file.mp4> [--frames N \| --duration s] [--scale 2] [--audio]` | ffprobe, trượt → mã 2 |
| `qa_frame.mjs <dự án> [--n 8 \| --times 0.5,2] [--strict] [--only id]` | độ sáng TB, % gần trắng (Y > 0,95) của cảnh 3D (đã tắt lớp chữ) và của khung có chữ |
| `qa_safe.mjs <dự án> [--step 0.25] [--only id]` | vùng an toàn với `KIT.anchorsAt(t)` + hộp chữ |
| `determinism.mjs <dự án> [--n 3 \| --marks 0.5,2.5] [--tol 0] [--gap 1.5] [--only id]` | 2 tiến trình Chrome × 2 lần vẽ mỗi mốc cách `--gap` giây, so SHA-256 (A₁↔B₁, A₁↔A₂, B₁↔B₂), báo số kênh lệch và lệch tối đa; trượt → mã 4 |
| `lint.mjs <dự án>` | như cổng 1 |
| `sheet.mjs <video.mp4> [--n 12] [--cols 6] [--w 270] [--no-label]` | dải khung dọc, nhãn "giây · #khung" |
| `compare.mjs <ảnh tham chiếu> <video.mp4> [--t 2.5 \| --frame 150] [--psnr]` | ghép cạnh: tham chiếu (co về cao 1920) \| khung MP4; cùng cỡ thì in PSNR |
| `new_project.mjs <tên> [--from <dự án>]` / `new_scene.mjs <dự án> <id> [--from _template] [--no-add]` | tạo dự án (trống, hoặc chép file gốc + `scenes/` của dự án nguồn, bỏ `out/`, `_work/`, `voice.timeline.json`, đổi `name` và đường dẫn `projects/<nguồn>/`) / chép cảnh mẫu thành cảnh của dự án, thêm vào timeline; không ghi đè |
| `qa_facts.mjs <dự án> [--strict] [--json] [--report]` | cổng số liệu (đầu file ghi định dạng `facts.json`); 0 / 11 |
| `qa_rhythm.mjs <dự án> [--strict] [--json] [--report]` | nhịp cắt; 0 / 12 (trong build chỉ cảnh báo) |
| `make_srt.mjs <dự án> [--max-line 42] [--max-cps 17] [--min-dur 1] [--max-dur 6] [--strict] [--no-timeline]` | phụ đề `<dự án>.de.srt` từ mốc từ / câu trong `voice.json` + `offset`/`in`/`out` của `audio.json` (mục make_srt) |
| `audio_render.mjs`, `qa_audio.mjs`, `mux.mjs`, `verify_mp4.mjs` | chuỗi tiếng, xem `kit/audio/README.md` |

Cổng mặc định 8850; cấm 8765 và 8795–8799. Hai lệnh chạy cùng lúc phải khác `--port`.

## Ghi chú kỹ thuật

- Chụp: `KIT.renderAt(i/60)` → `KIT.readPixels()` → POST về node → PNG RGB 8 bit (nén zlib trong node, không mất dữ liệu). Đã kiểm: PNG giải mã ra trùng SHA-256 với ảnh vẽ ở một tiến trình Chrome khác.
- Chrome: `--headless --use-angle=vulkan --enable-gpu --ignore-gpu-blocklist --force-color-profile=srgb` (backend: mục "Tất định và backend đồ họa"), profile + TEMP trong `_work/chrome-<pid>-<n>/`, xóa khi đóng; profile sót của lần bị tắt ngang được dọn ở lần sau.
- Mỗi lần kiểm tất định / QA dùng một tiến trình Chrome mới (trang thứ hai trong cùng tiến trình đôi khi lệch ±1).
- Tắt lớp chữ để đo cảnh 3D: dùng `KIT.setHud(false)` của lõi 0.1.1 (tương đương `?nohud=1`); lõi cũ không có cờ thì công cụ tạm thay `engine.drawOverlay` trong trang.
- Hộp chữ: khi `KIT.textBoxProviders() > 0` dùng hộp khai báo `KIT.textBoxesAt(t)` (overlay đăng ký `{ boxes }` hoặc cảnh export `textBoxes`) VÀ vẫn đo alpha lớp 2D để bắt overlay không khai báo; khi = 0 chỉ đo alpha. Báo cáo ghi số hộp theo từng nguồn.
- Mờ tiền cảnh: lấy `KIT.engine.post.stats().fgBlurPct` (post của M2, plugin `core/look.js`) trên 8 khung, trượt khi > `tokens.POST.maxForegroundBlurPct` (25 %), mã 8; post mặc định không có `stats()` → bỏ qua kèm ghi chú.
- Mã thoát: 0 đạt; 1 lỗi chung; 2 ffprobe; 3 màu; 4 tất định; 5 sáng / khung phẳng; 6 vùng an toàn; 7 lint; 8 qa_motion; 9 qa_physics; 10 mờ tiền cảnh (`qa_frame.mjs`, trước đây dùng chung mã 8); 11 qa_facts; 12 qa_rhythm (chạy riêng; trong build chỉ cảnh báo); 21 qa_audio; 22 thiếu file tiếng; 23 `audio.json` sai; 24 mux; 25 verify_mp4; 26 make_srt `--strict` có cảnh báo; 130 người dùng dừng.

## make_srt — phụ đề `.de.srt` (đợt cuối)

```
node kit/tools/make_srt.mjs <dự án> [--max-line 42] [--max-cps 17] [--min-dur 1] [--max-dur 6] [--strict] [--no-timeline]
```

- Đọc các đoạn `voice[]` của `audio.json` và `voice.json` nằm cạnh file giọng. Lấy những từ nằm trọn trong [`in`, `out`]; giờ phim = `offset` + (t − `in`).
- Chia khối: ≤ 2 dòng × 42 ký tự, ưu tiên cắt ở dấu câu; kéo dài cuối khối để đạt ≥ 1 s và ≤ 17 ký tự/giây nhưng không đè khối sau, không quá 6 s, không quá độ dài phim. Không đạt được thì CẢNH BÁO (ví dụ `_audiotest` khối 1: 21,7 ký tự/giây vì câu đọc nhanh).
- Ghi nguyên tử `out/<dự án>.de.srt` (UTF-8 có BOM) và `projects/<dự án>/voice.timeline.json` (định dạng voice.json theo giờ phim, cho `"text": { "voice": "voice.timeline.json" }` đốt phụ đề vào hình); chỉ ghi khi nội dung đổi để không làm khung đã chụp mất hiệu lực.
- Mã thoát: 0; 26 khi `--strict` và có cảnh báo; 22 thiếu file; 1 sai tham số. `kit/text/make_srt.mjs` (M4) là bản cũ xuất SRT từ khối `text` của project.json, không đọc `audio.json`; build dùng bản trong `kit/tools/`.
- Mốc từng từ trong `voice.json` của `make_voice` chỉ là ước lượng theo số chữ cái (`kit/voice/README.md`), nên khối có thể lệch giọng vài trăm ms.

## Tất định và backend đồ họa

**Mặc định Chrome chạy ANGLE Vulkan** (`--use-angle=vulkan`). Ghi đè: biến môi trường `KIT_ANGLE=d3d11|vulkan` hoặc cờ `--angle d3d11` cho bất kỳ công cụ nào (build.mjs truyền xuống công cụ con qua biến môi trường). Sau khi mở trang, `lib/session.mjs` đọc chuỗi renderer WebGL; không khớp backend yêu cầu (ví dụ Chrome tự rơi về D3D11) → in khung cảnh báo to tiếng Việt, ghi `_work/reports/backend.json`, và bảng tóm tắt của build.mjs in dòng "!! CẢNH BÁO BACKEND ĐỒ HỌA". Không bao giờ âm thầm đổi backend.

**Nguyên nhân gốc lỗi "ảnh lệch ±1 LSB chập chờn" (M2 đo ngày 06/12/2026, RTX 2060 SUPER):** với ANGLE D3D11, driver NVIDIA thay bản biên dịch shader ở nền vài giây sau lần dùng đầu (lặp lại trong 20+ s). Cùng shader, cùng đầu vào cho ra số thực lệch vài ulp. Ma trận, camera bóng và depth buffer đã lấy vân tay, trùng tuyệt đối, vậy mà output AO và màu cảnh vẫn đổi. Phép cắt float → chỉ số texel (AO, DOF) và đạo hàm màn hình (`dFdx` bump) khuếch đại ulp thành ±1 LSB. "Phụ thuộc cảnh trước" chỉ là hệ quả: shader chạy càng lâu càng hay bị thay bản.

| Phép thử (mỗi lần nạp = 1 Chrome mới) | D3D11 | Vulkan |
|---|---|---|
| Vẽ lại cùng mốc trong cùng tiến trình, cách 3 s (_camtest, trước khi làm cứng post) | hash đổi ở 5/20 lần nạp | — |
| Vẽ 8 lần cách 3 s, 3 lần nạp (_softtest / _camtest, sau khi làm cứng post) | 12 / 8 biến thể trên 24 lần vẽ | 1 biến thể |
| 1 lần vẽ/mốc, 20 lần nạp (_camtest), trước → sau khi làm cứng post | 3/120 → 1/80 ảnh lệch | 0 |
| 2 lần vẽ cách 1,5 s, thứ tự xen kẽ: _softtest 20, _camtest 20, _hardtest 12, _looktest 12 lần nạp | — | **0/64 lần nạp lệch** |

Tốc độ chụp, đo xen kẽ ngay sau nhau: _hardtest D3D11 6,00 / 6,81, Vulkan 6,92 / 6,71 khung/giây; _softtest D3D11 7,63, Vulkan 7,58. Tức là ngang nhau, chênh nằm trong nhiễu do các build khác chạy cùng GPU. Backend `gl` vẽ hỏng trên máy này. Vì vậy cổng tất định giờ vẽ mỗi mốc 2 lần cách 1,5 s trong cùng tiến trình (bắt đúng kiểu trôi này) và so thêm giữa 2 tiến trình mới. Lệch nhỏ (±1–2) chỉ trong cùng tiến trình = trôi driver, không phải lỗi cảnh.

## qa_physics (M14) — xuyên vật, lơ lửng, rơi / nảy, camera chui vào vật

```
node kit/tools/qa_physics.mjs <dự án> [--only id] [--port 8850] [--json] [--strict] [--verbose]
```

Không chụp khung. Nạp trang kit một lần (một Chrome), rồi với mỗi cảnh:
- **Tầng 0 (tĩnh):** khai báo hợp lệ, vật có thật, NaN / định thức ≤ 0, kích thước thật (khi có `metersPerUnit`; khai `realSize: [min, max]` mét để chặn).
- **Tầng 1a (CPU, MỌI khung, `engine.physicsOf`, không vẽ):** vận tốc / gia tốc bằng đạo hàm Savitzky–Golay 5 điểm; nhảy vị trí; rơi đều / sai g trong cửa sổ `freeFall`; nảy tăng năng lượng; vật solid/soft đứng yên mà không chạm gì bên dưới.
- **Tầng 1b (three-mesh-bvh, `kit/vendor/three-mesh-bvh`):** hộp bao chính xác (đỉnh vỏ lồi) mọi khung → khung nghi vấn đo thưa mỗi 4 khung, đo tinh ở biên và ±3 khung quanh đỉnh. Đo độ sâu xuyên, vector đẩy ra, khoảng lòi ra, độ sâu cắm. Tôn trọng `clippingPlanes`; bỏ Points / Line / Sprite, vật `role: 'ghost'`, `userData.qaIgnore`.
- **Tầng 2:** vật `mustStayInFrame` bị cắt mép (chiếu đỉnh vỏ lồi lên khung 1080×1920 trên CPU, mọi khung); camera chui vào vật (vẽ ID 270×480 không hậu kỳ, đếm mặt sau lộ ra); vật đổ bóng mà không thấy bóng (so ảnh có / không castShadow ở 4 khung đứng yên có chạm sàn).

**Ba sửa đổi ở đợt cuối (trước đây ghi là giới hạn trong `kit/characters/README_MODEL.md`):**
- **Lưới con của vật đã khai:** trước kia mọi lưới con bị gom vào vật cha (`ancestorPair` luôn sai). Nay khi lấy lưới của một vật, công cụ dừng ở mọi Object3D con cũng được khai → con là vật riêng và cặp cha ↔ con vẫn được kiểm. Chỉ cặp dùng chung lưới mới được bỏ qua.
- **Độ sâu xuyên:** trước kia lấy quãng thoát theo MỘT hướng đẩy chung → tấm mỏng bị kẹp hai phía 0,5 mm ra khoảng 31 mm. Nay với mỗi điểm nằm trong: quãng thoát theo hướng chung nếu nó ≤ 2 × khoảng tới mặt gần nhất, ngược lại lấy khoảng tới mặt gần nhất (đẩy ra theo pháp tuyến mặt đó). Lý do giữ hướng chung: vật lún sâu hẳn (ví dụ khối lún 0,25 vào sàn dày 0,4) thì mặt gần nhất là đáy sàn (0,15), sai. Kết quả: kẹp 0,50 mm (trước 31 mm); `_phystest_bugs` vẫn 25 mm; độ sâu cắm (`intentional_embed`) vẫn đo theo hướng.
- **`heldBy`:** `{ name: 'que', heldBy: 'tay' }` → cặp que ↔ tay dùng ngưỡng cầm `heldWarnMm` 1,5 / `heldFailMm` 2,5 (hoặc 5 % / 10 % bề dày nhỏ hơn) thay ngưỡng rigid / soft, và vật được cầm không bị kiểm lơ lửng (trừ khi khai `support`). `heldBy` phải là tên một vật đã khai (sai → `DECL_INVALID`). Cặp có quan hệ khai riêng thì theo quan hệ đó.
- Tự kiểm 3 sửa đổi: `node kit/tools/qa_physics.mjs _phystest_pairs --port 8951` (5 cảnh `params.case`; đúng là đúng 2 lỗi cố ý `child_bad` 3 mm, `held_bad` 4 mm; `clamp` 0,50 mm, `held` 1,41 mm đạt).

### Khai báo trong scene.js

```js
export const config = { physics: {
  metersPerUnit: 0.1,            // 1 đơn vị cảnh = 10 cm → g = 98,07 đv/s² theo −Y (hoặc gravity: số | [gx, gy, gz])
  objects: [                     // name = mesh.name (hoặc object: Object3D | hàm (tLocal, ctx), objectName)
    { name: 'san', role: 'solid', support: 'fixed' },          // support: 'fixed' | 'none' (không kiểm lơ lửng) | 'ground' | tên vật
    { name: 'hop', role: 'solid', freeFall: [[0, 0.378]] },    // cửa sổ rơi tự do (giây của cảnh) → kiểm g
    { name: 'vo', role: 'solid', mustStayInFrame: true },      // true = mép khung | 'safe' = y 288–1440
    { name: 'khoi', role: 'soft' }, { name: 'tia_sang', role: 'ghost' },   // role: solid | soft | liquid | ghost
    { name: 'que', role: 'solid', heldBy: 'tay' },              // vật được tay cầm: ngưỡng xuyên nới (heldWarnMm / heldFailMm), không kiểm lơ lửng
  ],
  relations: [                   // mặc định mọi cặp phải RỜI nhau
    { a: 'que', b: 'khoi', type: 'allow_overlap', timeWindow: [1.2, 2.5] },          // + maxDepth: chặn khi quá sâu
    { a: 'que', b: 'khoi', type: 'intentional_embed', timeWindow: [2.5, 4], minDepth: 0.6, maxDepth: 1.0 },
    { a: 'qua_cau', b: 'vo', type: 'contained_within' },                             // + maxProtrusion
    { a: 'coc', b: 'ban', type: 'resting_on' },                                      // mặt đỡ khi đứng yên
  ],                             // độ sâu theo đơn vị cảnh; …Mm (minDepthMm, maxDepthMm, maxProtrusionMm) khi có metersPerUnit
  cuts: [2.0],                   // giây của cảnh được phép nhảy vị trí (cắt cảnh)
  thresholds: { gapFailPx: 4 },  // ghi đè ngưỡng riêng cảnh này
} };
```

Dạng cũ vẫn chạy: mảng `[{ name, role, allowOverlapWith, support }]` hoặc hàm `(ctx, tLocal) → mảng`; khóa theo vật `contained_within: tên` thành quan hệ, `intentional_embed: [tên]` (không độ sâu) coi như `allowOverlapWith`. Cảnh không khai → cảnh báo `NO_DECLARATION` (`--strict` hoặc `"qa": { "physics": { "strict": true } }` thì trượt).

### Mã lỗi và ngưỡng mặc định (gốc: bảng G.2 của `_research/physics_qa`)

`u_mm` = 1 mm theo đơn vị cảnh (chỉ có khi khai `metersPerUnit`; không có thì chỉ dùng phần tương đối). `D_min` = bề dày nhỏ hơn của hai vật. px thế giới = cỡ 1 px khung 1080 tại khoảng cách tới vật.

| Mã | warn | fail | Ghi chú |
|---|---|---|---|
| `INTERPENETRATION_RIGID` | > max(0,15 mm; 0,5 % D_min) | > max(0,40 mm; 2 % D_min) | `rigid*Mm`, `rigid*Rel` |
| `INTERPENETRATION_SOFT` (có vật soft) | > max(0,5 mm; 1 % D_min) | > max(1,2 mm; 4 % D_min) | `soft*` |
| `ALLOW_OVERLAP_EXCEEDED` | — | sâu hơn `maxDepth` của allow_overlap | |
| `EMBED_TOO_SHALLOW` / `EMBED_TOO_DEEP` | — | ngoài [minDepth, maxDepth] | độ sâu đo theo hướng a đi vào b |
| `CONTAINMENT_BREACH` | > max(0,05 mm; 0,2 % cỡ a) | > max(0,2 mm; 1 % cỡ a) | hoặc `maxProtrusion` |
| `FLOATING` | khe > max(0,5 mm; 1,2 px) | khe > max(1,5 mm; 3 px) hoặc không có gì đỡ | vật đứng yên ≥ 9 khung (`restFrames`), đo tia xuống |
| `LINEAR_FALL` | — | \|a\| < 15 % g khi đang rơi trong `freeFall` | `linFrac` |
| `GRAVITY_MISMATCH` | lệch g 15–25 % | lệch > 25 % (chỉ warn khi g giả định) | `gWarn`, `gFail` |
| `BOUNCE_ENERGY_GAIN` | — | e = √(cao sau / cao trước) > 1,02 | `eFail` |
| `TELEPORT` | — | dời > 10 % cỡ vật và > 5 × khung bên cạnh, hoặc xoay > 30° | `teleportRel`, `spike`, `teleportDeg`; miễn ở `cuts` |
| `FRAME_CLIP` | — | lố mép > 2 px (khung 1080×1920) | `clipPx` |
| `CAMERA_INSIDE` | ≥ 4 px mặt trong ở 270×480 | > 0,025 % khung | `camWarnPx`, `camFailFrac` |
| `SHADOW_MISSING` | — | bóng < 8 px (270×480) khi vật castShadow đứng yên chạm sàn | `shadowMinPx`; bỏ qua khi vật chiếm < 20 px |
| `NAN_TRANSFORM`, `DECL_INVALID`, `DECL_NOT_FOUND`, `SCALE_IMPLAUSIBLE` (có realSize) | | fail | tầng 0 |
| `NEGATIVE_SCALE`, `DECL_UNSUPPORTED` (InstancedMesh), `DECL_NO_MESH`, `INTERSECT_UNMEASURED` (lưới hở), `NO_DECLARATION` | warn | | |
| `BUDGET_UNMEASURED` | warn | | tầng 1b của một cảnh vượt `budget1bMs` (mặc định 90 000 ms): các khung còn lại chưa đo. Chỉ khi chạm ngân sách thì kết quả mới không tất định |

Ghi đè ngưỡng: `project.json` → `"qa": { "physics": { "thresholds": { "gapFailPx": 4, "rigidFailMm": 0.6 }, "strict": false } }`; `config.physics.thresholds` của cảnh thắng project. Tên khóa xem `DEFAULTS` đầu `qa_physics.mjs`.

### Đọc JSON (`projects/<dự án>/out/qa_physics.json`, mỗi lỗi một dòng)

`ok`, `fail`, `warn`, `scenes` (cảnh nào đã khai), `framesChecked`, `bvhFrames`, `gpuRenders`; `errors[]` / `warnings[]`: `{ scene, code, sev, pair: [a, b] | obj, tRange: [t0, t1] (giây phim), frames: [i0, i1] (khung trong cảnh), peakT, value: {...số đo; depth / gap… theo đơn vị cảnh, …Mm khi có metersPerUnit, push = vector dời a ra}, hint }`; `timing` ở cuối (trường duy nhất đổi giữa hai lần chạy). Báo cáo đầy đủ (kèm `checks`: số đo đỉnh từng phép kiểm) ở `_work/reports/qa_physics.json`. Trượt → mã 9.

Tự kiểm: `projects/_phystest` (bản đúng, 0 lỗi), `projects/_phystest_bugs` (7 lỗi cố ý qua `params.bug`, mỗi lỗi đúng mã / vật / khung) và `projects/_phystest_pairs` (3 sửa đổi đợt cuối, đúng 2 lỗi cố ý).
