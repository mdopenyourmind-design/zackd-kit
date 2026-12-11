# kit/audio — âm thanh cho Shorts (M15): nhạc nền, SFX, trộn, chuẩn hoá, cổng kiểm, ghép MP4

Node ≥ 22, ES module, **không gói npm**, chỉ dùng `ffmpeg` / `ffprobe` trên PATH (giải mã giọng / mẫu Kenney, đo true peak, ghép MP4).
Tất định: không `Math.random`, không `Date.now` trong đường tạo âm; cùng `audio.json` + cùng file giọng → `mix.wav` trùng từng byte.

> ## **AGENT KHÔNG NGHE ĐƯỢC.**
> **Mọi con số trong module này là ĐO (LUFS, true peak, chênh dB, số mẫu, SHA-256), không phải nghe. Nhạc hay hay dở, SFX có "đúng cảm giác" không,
> giọng có bị nhạc lấn không, tiếng impact có hợp hình không — CẦN NGƯỜI NGHE DUYỆT (tai nghe + loa điện thoại) trước khi dùng cho video thật.**
> Danh sách file cần nghe: mục 11.

```
projects/<tên>/audio.json ──► kit/tools/audio_render.mjs ──► projects/<tên>/_work/audio/{music,sfx,voice,mix}.wav + mix.json
 (seed, mood, giọng, sự kiện)        │  music.mjs  (nhạc theo seed)                  │
                                     │  sfx.mjs    (13 loại sự kiện, Kenney + tổng hợp)├─► kit/tools/qa_audio.mjs  (cổng, mã 21 khi trượt)
                                     │  mix.mjs    (giọng mốc, duck, master −14 LUFS) │
 projects/<tên>/out/<tên>_1080x1920_60.mp4 ─────────────────────────────────────────┴─► kit/tools/mux.mjs ─► <tên>_1080x1920_60_audio.mp4
                                                                                                         └─► kit/tools/verify_mp4.mjs --loud
```

## 1. Lệnh

| Việc | Lệnh |
|---|---|
| Dựng âm thanh | `node kit/tools/audio_render.mjs --project <tên> [--no-voice] [--quiet]` |
| Kiểm | `node kit/tools/qa_audio.mjs --project <tên> [--no-determinism] [--json f]` |
| Ghép vào MP4 | `node kit/tools/mux.mjs --project <tên> [--force] [--video f.mp4] [--audio f.wav]` |
| Kiểm MP4 giao | `node kit/tools/verify_mp4.mjs --project <tên> --loud [--full] [--sheet]` hoặc `verify_mp4.mjs <file.mp4> --duration 12 --loud` |
| Tự kiểm module + bộ nghe thử | `node kit/audio/selftest.mjs [--out <thư mục>]` |

`--no-voice`: bỏ giọng (vẫn ghi `voice.wav` im lặng cho đủ bộ). `mux` không bao giờ ghi đè MP4 gốc; file `_audio.mp4` đã có thì cần `--force`.
`mux` dừng nếu độ dài `mix.wav` lệch hình quá 1 khung (MP4 vừa build lại → chạy lại `audio_render`).

## 2. Định dạng `projects/<tên>/audio.json`

Không sửa `project.json`. Thời gian `t` tính bằng **giây phim**. JSON Schema cho trình soạn thảo: `kit/audio/audio.schema.json` (ghi `"$schema": "../../kit/audio/audio.schema.json"`).

```json
{
  "seed": "video_07",
  "music": { "mood": "curious", "gainDb": 0 },
  "voice": { "file": "projects/video_07/_voice/voice.wav", "offset": 0.3 },
  "events": [
    { "t": 1.0,  "type": "impact", "material": "metal" },
    { "t": 1.0,  "type": "spark", "dur": 0.7 },
    { "t": 4.0,  "type": "whoosh", "dur": 0.5, "pan": -1 },
    { "t": 6.2,  "type": "tick", "dur": 2.0, "gain": -3 },
    { "t": 9.5,  "type": "heartbeat", "count": 3, "bpm": 72 }
  ],
  "quiet": [[11.0, 12.5]]
}
```

| Khoá | Ý nghĩa |
|---|---|
| `seed` (bắt buộc) | chuỗi / số nguyên. Cùng seed → cùng nhạc (gốc, vòng hợp âm, motif, tempo) và cùng biến thể SFX (mẫu Kenney nào, pan nhẹ) |
| `duration` | giây; bỏ trống = số khung của MP4 chính trong `out/` ÷ 60 (khuyên bỏ trống) |
| `music` | `{ mood, gainDb (−24…+6) }` hoặc `null` (không nhạc) |
| `voice` | `{ file, offset, in?, out?, gainDb? }`, mảng nhiều đoạn, hoặc `null`. `offset` = giây phim lúc đoạn bắt đầu; `in`/`out` = cắt trong file giọng (giây). `file` tuyệt đối, tương đối thư mục dự án, hoặc tương đối ROOT |
| `events[]` | `{ t, type, material?, gain?, dur?, pan?, count?, bpm?, note? }` — bảng ở mục 3. `gain` = dB cộng vào mức của loại |
| `quiet` | `[[t0, t1], …]` khoảng được phép im (cổng im lặng bỏ qua) |

**Mã lỗi** (`kit/audio/schema.mjs`; lỗi → `audio_render` thoát mã 23, cảnh báo vẫn dựng):

| Mã | Nghĩa | Mã | Nghĩa |
|---|---|---|---|
| A01 | không đọc được / JSON sai cú pháp | A09 | `gain` ngoài −24…+6 |
| A02 | `seed` thiếu / sai kiểu | A10 | `duration` sai hoặc lệch MP4 > 1 khung / không biết độ dài |
| A03 | `music` sai (mood lạ, gainDb ngoài khoảng) | A11 | giọng tràn quá cuối phim (sẽ bị cắt đuôi) |
| A04 | `voice` sai (không thấy file, offset < 0, in/out sai, hai đoạn chồng) | A12 | khoá lạ (cảnh báo) |
| A05 | `events` không phải mảng | A13 | `dur` / `pan` / `count` / `bpm` sai |
| A06 | `t` sai (không phải số, < 0, ≥ độ dài phim) | A14 | events không theo thứ tự (cảnh báo, tự sắp) |
| A07 | `type` không có trong bảng | A15 | `quiet` sai |
| A08 | `material` sai (impact: metal / wood / glass / soft) | A16 | `material` ở loại không phải impact (cảnh báo) |

## 3. Bảng sự kiện (chỉnh bằng tai: MỘT bảng `SFX_TABLE` đầu `kit/audio/sfx.mjs`)

`mức` = LU so với giọng (mốc −16 LUFS), đo momentary lớn nhất của riêng âm đó. `t` của loại *đỉnh* là lúc âm tới nơi (âm bắt đầu trước `t`).

| type | Dùng cho | Nguồn âm | mức | cách tối thiểu cùng loại | nhóm | t là | dur mặc định |
|---|---|---|---|---|---|---|---|
| `impact` | va chạm cứng; `material` metal / wood / glass / soft | mẫu **Kenney CC0** + thân trầm tổng hợp (+ vành ngân cho thép) | −4 | 0,12 s | hit | bắt đầu | — |
| `hit` | nhấn mạnh, downbeat (không phải vật chạm) | sine trầm + nứt noise + đuôi | −5 | 2,0 s | hit | bắt đầu | — |
| `squish` | mô mềm bị ép / bóp | noise nâu trượt băng + bọt + thân | −10 | 0,3 s | hit | bắt đầu | — |
| `splash` | chất lỏng bắn | noise trượt xuống + giọt chirp | −8 | 0,8 s | texture | bắt đầu | 0,9 |
| `drop` | vật rơi (rít xuống) | sine + noise hẹp đi xuống, to dần | −14 | 0,6 s | move | **đỉnh = lúc chạm** | 0,4 |
| `whoosh` | camera lia / whip / chuyển cảnh; `pan` âm = lia phải → trái | noise hồng quét băng lên-xuống, lia stereo | −11 | 1,0 s | move | **đỉnh** | 0,5 |
| `riser` | dồn lên trước khoảnh khắc lớn | chồng saw + noise, cao độ và băng lên | −8 | 4,0 s | move | **lúc kết thúc** | 2,0 |
| `spark` | tia lửa | click lách tách + xèo cao | −13 | 0,4 s | texture | bắt đầu | 0,6 |
| `pop` | nhãn / chữ hiện | FM blip + click | −16 | 0,2 s | ui | bắt đầu | — |
| `tick` | counter chạy (MỘT sự kiện = cả cuộn, ≤ 10 tick/s) | sine tick lên dần | −18 | 1,0 s | ui | bắt đầu | 1,5 |
| `alert` | cảnh báo | 2 nốt vuông (sfxr) | −12 | 1,0 s | ui | bắt đầu | — |
| `heartbeat` | nhịp tim (`count`, `bpm`) | lub-dub sine trầm | −10 | 0,7 s | tone | bắt đầu | — |
| `scan` | quét x-quang | ù + băng noise hẹp quét + FM nhẹ | −15 | 1,5 s | tone | bắt đầu | 1,6 |

**Luật thưa** (`plan()`): xét từ ưu tiên cao xuống; bỏ một sự kiện nếu (1) cùng loại gần hơn "cách tối thiểu", (2) **cùng nhóm** cách < 120 ms một sự kiện mạnh hơn
(khác nhóm thì được chồng: impact + spark + drop cùng lúc = một cú va có lửa), (3) thêm nó làm **một cửa sổ 1 s bất kỳ có > 4 SFX** (trần 4 SFX/giây).
Ưu tiên: impact 5 > hit 4,8 > riser 4 > alert 3,4 > whoosh 3,2 > splash 3 > squish 2,8 > heartbeat 2,6 > spark 2,2 > drop = scan 2 > pop 1,8 > tick 1,5.
SFX có đuôi > 1 % năng lượng nằm sau cuối phim bị bỏ (không cắt đuôi). Mọi sự kiện bị bỏ được ghi kèm lý do trong `mix.json` và `qa_audio` báo CẢNH BÁO.

## 4. Bảng mood (bảng `MOODS` đầu `kit/audio/music.mjs`)

| mood | Hợp với | tempo | thang | lớp |
|---|---|---|---|---|
| `curious` | câu hỏi "chuyện gì xảy ra nếu…", khám phá | 92–104 | Lydian | pad tam giác · sub sine nốt trắng · KS pluck rải 8 · mallet motif · shaker + tick |
| `tense` | nguy hiểm, đếm ngược, sắp va chạm | 72–84 | Aeolian | pad saw tối, lọc mở dần theo câu 4 ô · sub vuông móc 8 · glass motif · tick 8 + kick + tom |
| `clean_tech` | máy, phòng thí nghiệm, số liệu | 108–120 | Ionian | pad gate 16 · sub vuông nốt đen · pulse arp 16 · bell motif · hat + kick + snare nhẹ |
| `warm` | cơ thể, sức khoẻ, kết thúc dễ chịu | 76–88 | Ionian | Rhodes + pad tam giác · sub gốc-năm · kalimba rải · brush + shaker |

Cấu trúc theo độ dài D (tham số hoá, chỉnh cho 15–60 s, chạy được 6–120 s): đuôi = 1,0–2,2 s; số ô nhịp nguyên sao cho **hợp âm gốc cuối rơi đúng D − đuôi**
(tempo co giãn ≤ 8 % trong khoảng của mood); intro 1–2 ô (pad + bass), thân đủ lớp, ô ngắt giữa (≥ 12 ô: bỏ trống + bass 2 ô), hợp âm cuối ngân rồi tắt cosine về **0 đúng mẫu cuối**.
Đầu: fade-in cosine 20 ms (mẫu đầu = 0). Bus nhạc: HPF 30 Hz, dưới 120 Hz mono, reverb FDN chung (RT 0,7–1,1 s).

## 5. Chuẩn mix (bảng `TARGET` đầu `kit/audio/mix.mjs`)

Thoại làm mốc (R8c §6; R5 §3):

| Mục | Giá trị |
|---|---|
| Giọng | mỗi đoạn chuẩn **−16 LUFS** (khớp `kit/voice`), HPF 80 Hz, fade 5 ms ở chỗ cắt in/out; không kéo giãn, không cắt |
| Nhạc khi không có giọng | momentary trung vị = giọng − 3 LU (+ `music.gainDb`) |
| Nhạc khi đang nói | **thấp hơn giọng 16 dB** (trung vị momentary trên các khối 100 ms đang nói; lặp độ sâu duck tới ±0,4 dB); cổng 12–20 dB |
| Ducking | offline từ stem giọng: attack 80 ms · hold 250 ms · release 600 ms; khoảng nghỉ < 1,5 s trong câu: nhạc lên 4 dB; khoét −4 dB @ 2 kHz khi nói |
| SFX | mức theo bảng mục 3; đỉnh mỗi SFX ≤ đỉnh giọng − 3 dB; phòng nhẹ (FDN RT 0,4 s, wet 0,12) |
| Master | gain tới **−14 LUFS** tích hợp → limiter look-ahead 5 ms (ước lượng inter-sample 4x) trần −2,0 → đo true peak bằng ffmpeg, hạ trần tới khi **TP ≤ −2,0 dBTP** (biên cho AAC); cổng **≤ −1,5 dBTP** |
| Định dạng | WAV 48 kHz, 24-bit PCM, stereo, đúng **số khung × 800 mẫu** |
| MP4 | hình stream copy; AAC-LC 48 kHz stereo `-b:a 384k`, `+faststart`, ngôn ngữ `deu` |

Stem `music/sfx/voice.wav` ghi ở mức bus (trước gain master và limiter): cộng 3 stem × gain master (`mix.json` → `master.gainDb`) ≈ `mix.wav`.

## 6. Cổng `qa_audio` và mã thoát

| Cổng | Cần | Đo từ |
|---|---|---|
| LUFS tích hợp | −14 ± 1 | ffmpeg ebur128 trên `mix.wav` |
| True peak | ≤ −1,5 dBTP | ffmpeg ebur128 `peak=true` |
| Nhạc dưới giọng | 12–20 dB | `voice.wav` vs `music.wav`, trung vị momentary khi đang nói |
| SFX trong mọi cửa sổ 1 s | ≤ 4 | danh sách giữ trong `mix.json` (cửa sổ trượt) |
| Clip | 0 mẫu ≥ 0 dBFS | mẫu `mix.wav` |
| Im lặng ngoài ý muốn | ≤ 1,5 s dưới −60 dBFS (trừ `quiet`) | khung 50 ms |
| Độ dài | = số khung MP4 × 800 ± 1 khung | ffprobe đếm gói hình |
| Đầu / cuối không click | mẫu đầu, mẫu cuối < −60 dBFS | mẫu |
| Tất định | dựng lại 2 lần trong tiến trình: SHA-256 lần 1 = lần 2 = `mix.wav` trên đĩa | sha256 |
| Định dạng | 48 kHz · 2 kênh · 24-bit | header WAV |
| (CẢNH BÁO) | giọng ≠ −16 ± 1 LUFS · DC ≥ 0,001 · tương quan L/R < 0,3 · có SFX bị bỏ | |
| (THÔNG TIN) | LRA | |

Mã thoát nhóm âm thanh (không trùng 0–10 của `kit/tools`): **0** đạt · **21** qa_audio trượt · **22** thiếu file / dự án / MP4 · **23** audio.json sai · **24** mux lỗi / độ dài lệch / file ra đã có · **25** verify_mp4 trượt · **1** lỗi khác.

## 7. Nối vào build (đã nối ở đợt cuối: `build.mjs` tự chạy 4 bước này khi dự án có `audio.json`, bản đủ, không `--only` / `--no-audio`)

Thứ tự sau bước encode + verify hình của `build.mjs`:
```
node kit/tools/audio_render.mjs --project <tên>          # 0 | 22 | 23
node kit/tools/qa_audio.mjs     --project <tên>          # 0 | 21  (trượt -> dừng, không ghép)
node kit/tools/mux.mjs          --project <tên> --force  # 0 | 24  -> out/<tên>_1080x1920_60_audio.mp4
node kit/tools/verify_mp4.mjs   --project <tên> --loud   # 0 | 25
```
Gợi ý nối: trong `build.mjs` thêm các bước `child('audio_render.mjs', ['--project', p.name])` … chỉ khi `projects/<tên>/audio.json` tồn tại
(dự án không có audio.json: bỏ qua, giữ hành vi cũ). Chỉ chạy khi build bản cuối (không `--draft`, không `--only`): `--only` làm MP4 ngắn hơn → độ dài lệch → mux dừng (đúng ý).
Không dùng `build.mjs --audio mix.wav` cho bản giao: `encode.mjs` đặt AAC 256k và `apad`; `mux.mjs` stream copy hình (không nén lại) và AAC 384k.
Cổng `qa_audio` dựng lại 2 lần (≈ 2 × thời gian `audio_render`; đo được 1,2–2,6 s mỗi lần cho phim 12 s, phim 60 s chưa đo); có thể thêm `--no-determinism` cho bản nháp.

## 8. Thử thật `projects/_audiotest` (2026-12-06)

Hình: bản chép `projects/_fxtest/out/_fxtest_1080x1920_60.mp4` (12 s, 720 khung; bi thép va tấm thép, ép khối mềm, quét x-quang).
Mốc lấy bằng cách trích khung ffmpeg (bi chạm ở khung 60 = 1,00 s; dip 4,0 / 8,0 s; nén 5,32 s; scan 8,5–10,3 s; vòng nhịp 10,45 s; nhãn 1,06 / 1,93 / 5,08 / 10,45 / 10,68 s).
Giọng (cập nhật đợt cuối): mẫu khô hiện tại `kit/voice/samples/ancient_armor/voice.wav` (Lars, không vang), hai đoạn: câu 0–1 (in 0,0–6,15 s) đặt ở 1,35–7,5 s, câu 3 (in 11,75–14,4 s) đặt ở 8,6–11,25 s. Nhạc: `curious`.
Bảng dưới: cột "Có giọng" đo lại với giọng Lars (06/12/2026, đợt cuối); cột `--no-voice` là số đo cũ (không đổi vì không có giọng).

| Đo | Có giọng | `--no-voice` |
|---|---|---|
| LUFS tích hợp (mix.wav / MP4) | −14,0 / −14,1 | −14,0 |
| True peak wav / MP4 AAC | −2,0 / −2,0 dBTP | −2,1 dBTP |
| LRA | 2,8 LU | 2,3 LU |
| Nhạc dưới giọng | 15,9 dB (80 khối đang nói; hạ nhạc 13 dB) | bỏ qua |
| SFX | 14 khai, 13 giữ, 1 bỏ (pop 1,93 s: quá 4 SFX/giây cửa sổ từ 1,00 s); lớn nhất 4 / giây | như bên trái |
| Độ dài | 576 000 mẫu = 720 khung, lệch 0 | như trái |
| SHA-256 mix.wav | `e460240c180a…` (2 lần dựng trong qa_audio + file trên đĩa: trùng) | `83e503bd9d638b33…` (trùng) |
| qa_audio | ĐẠT (1 cảnh báo: SFX bị bỏ) | ĐẠT |
| verify_mp4 `--loud` | mọi mục đạt (AAC 48 kHz stereo 288 kbps, 12,000 s = hình) | — |

Ra: `projects/_audiotest/out/_audiotest_1080x1920_60_audio.mp4`. Phụ đề: `node kit/tools/make_srt.mjs _audiotest` → `out/_audiotest.de.srt` (3 khối; khối 1 cảnh báo 21,7 ký tự/giây vì câu 0–1 đọc nhanh).

## 9. Giới hạn

- **Không ai trong pipeline nghe được** (xem đầu file). Bảng mức SFX, độ sâu duck và giai điệu là điểm khởi đầu từ tài liệu + đo, chưa qua tai.
- Bộ `KURZGESAGT STYLE` mà phần DSP chép từ đó cũng tự ghi "chưa ai nghe": thuật toán đã chạy và đo được, chất lượng âm nhạc chưa được kiểm.
- Sự kiện phải khai tay trong `audio.json` (chưa tự trích từ `params.fx` của cảnh). Lấy mốc: trích khung bằng ffmpeg (ví dụ ở mục 8).
- Mẫu Kenney `impactMetal_heavy` ngắn (0,17 s) và sáng; đã thêm thân trầm + vành ngân tổng hợp — cần nghe xem có giả không.
- Bộ mã AAC sẵn của ffmpeg không lấp đủ 384k với nội dung đơn giản (đo: ~283 kbps); `verify_mp4` chỉ cảnh báo khi < 192 kbps.
- ffmpeg có thể ghi edit list cho độ trễ AAC (tài liệu YouTube khuyên không edit list); chưa kiểm cấu trúc atom và chưa thử tải lên YouTube.
- Tất định trên cùng máy + cùng bản ffmpeg (giải mã giọng / Kenney qua ffmpeg); máy khác hoặc ffmpeg khác có thể lệch vài LSB → SHA khác.
- `tense` 12 s cho tempo ~90 bpm (ngoài 72–84 nhưng trong ±8 % mở rộng); với phim < 15 s nhạc chỉ có 4–5 ô nhịp.
- Không có dither (24-bit nên không cần), không có mastering EQ / nén bus; LRA thấp (≈ 2,4 LU) vì phim ngắn và có giọng liên tục.

## 10. Nguồn gốc file

| File | Nguồn | Mức thay đổi |
|---|---|---|
| `synth.mjs` | `D:\kit\KURZGESAGT STYLE\tools\audio\synth.mjs` | chép nguyên (chỉ đổi dòng đầu) |
| `wav.mjs` | `…\tools\audio\wav.mjs` | ffmpeg từ PATH, thêm `decodeStereo` |
| `meter.mjs` | `…\tools\audio\meter.mjs` | ffmpeg từ PATH, thêm `blockRmsDb`, LRA |
| `sfx.mjs` | `…\tools\audio\sfx.mjs` | khung bảng / plan / renderEvent + công thức hit, riser, tick, pop; bảng 13 loại, impact Kenney, 9 công thức mới, nhóm trùng, cửa sổ trượt: viết mới |
| `music.mjs` | `…\tools\audio\music.mjs` | giọng nhạc cụ, percHit, motif, bus M/S chép; mood, cấu trúc theo độ dài, kết thúc đúng mẫu: viết mới |
| `mix.mjs` | `…\tools\audio\mix.mjs` + R8c §6 + R5 §3 | activity / duck / carve / hiệu chỉnh SFX / vòng limiter chép; mục tiêu, giọng nhiều đoạn, bỏ đuôi vượt cuối: mới |
| `sfxr.mjs` | `D:\kit\BUILD BASE\12_studio-kit\core\sfxr.js` (jsfxr, Unlicense) | rng từ synth.mjs, bỏ phần trình duyệt |
| `util.mjs`, `schema.mjs`, `render.mjs`, `selftest.mjs`, `audio.schema.json` | — | viết mới |
| `kit/tools/audio_render.mjs` | ý tưởng `D:\kit\KURZGESAGT STYLE\tools\audio_render.mjs` | viết lại |
| `kit/tools/qa_audio.mjs` | ý tưởng `D:\kit\KURZGESAGT STYLE\tools\qa_audio.mjs` | viết lại theo cổng Shorts |
| `kit/tools/mux.mjs` | chuẩn AAC từ R5 §3 | viết mới |
| `kit/tools/verify_mp4.mjs` | `D:\kit\BUILD BASE\05_skills\studio\html-video-render\kit\verify_mp4.mjs` | chỉnh 1080×1920@60, cổng tiếng, tiếng Việt |
| `assets/sfx/kenney_impact/` | `D:\kit\BUILD BASE\09_toolkit\audio\kenney_impact-sounds.zip` (CC0) | giải nén; xem `assets/LICENSES.md` |

Tham khảo, không chép mã: chuỗi ffmpeg `loudnorm → sidechaincompress → loudnorm 2 lượt` trong `D:\kit\BUILD BASE\12_studio-kit\tools\export.mjs` (khoảng dòng 427–507).
Kit này làm cùng việc bằng Node thuần để giữ tất định từng byte; muốn trộn stem ngoài (nhạc mua) có thể dùng lại chuỗi đó.

## 11. File cần người nghe duyệt

| File | Nghe gì |
|---|---|
| `projects/_audiotest/out/_audiotest_1080x1920_60_audio.mp4` | xem cùng hình: impact 1,0 s có khớp cú chạm, có "thép" không; whoosh 4,0 / 8,0 s; riser → squish 5,3 s; scan; heartbeat; giọng có rõ trên nhạc không |
| `projects/_audiotest/_work/audio/mix.wav` | cân bằng tổng; nghe cả loa điện thoại |
| `projects/_audiotest/_work/audio/music.wav`, `sfx.wav`, `voice.wav` | từng stem (mức bus, trước master) |
| `projects/_audiotest/_work/audio/catalog/sfx_catalog.wav` (+ `sfx_catalog.txt` mốc) | 16 âm (13 loại, impact × 4 vật liệu), cùng −20 LUFS-M: âm nào giả / chói / quá to tương đối → sửa `level` trong `SFX_TABLE` |
| `projects/_audiotest/_work/audio/catalog/music_{curious,tense,clean_tech,warm}_30s.wav` | 4 mood, 30 s, cùng −20 LUFS: giai điệu, cảm xúc có đúng nhãn mood không, đoạn kết có gọn không |

Sau khi nghe: chỉnh `SFX_TABLE` (sfx.mjs), `MOODS` (music.mjs), `TARGET` (mix.mjs); chạy lại `audio_render` + `qa_audio`; ghi kết quả nghe vào đây.
