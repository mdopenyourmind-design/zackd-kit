# Giọng đọc tiếng Đức của kit (voice-over cho Shorts)

> **TRẠNG THÁI: CHƯA ĐẠT.** Đích: agy chấm mù (có giọng gốc làm mốc) trung vị 3 phiên > 9,0, không phiên nào < 8,7.
> Tốt nhất: **vòng 15, trung vị 8.5** (8.6 / 8.5 / 8.4; bài Splinters, giọng Lars), thắng mốc vòng 12 ở cả 3 phiên. Giọng gốc tiếng Anh được 9,5–9,7.
> `voice.config.json` = cấu hình vòng 15, dùng tạm làm mặc định. Quá trình thử ghi ở `_voice/LOG.md`.

## 1. Giọng đang dùng (tạm thời)

| Mục | Giá trị |
|---|---|
| Nền tảng | taogiongai.com → ElevenLabs |
| Model | `eleven_v4` |
| Giọng | **Lars** (`raYPS0b2ZPlIzZWkcD0G`), Bundesdeutsch |
| Thiết lập | `language_code de`, `speed 1.05`, `stability 0.35` |
| Hậu kỳ | **KHÔ hoàn toàn**: HPF 80 Hz, EQ +2 dB@180 Hz, -1 dB@320 Hz, -3 dB@3,8 kHz, high-shelf -2 dB@7,5 kHz, de-ess 0,5, nén nhẹ 1,4:1, -16 LUFS, TP ≤ -1,5 dBTP; room tone -54 dBFS (đo ≈ -65 dB RMS) ở chỗ nghỉ; hơi thở tổng hợp chỉ giữ ở cuối đoạn (¶, -12 dB), chỗ khác thay bằng room tone; nghỉ câu ≥ 0,18 s (khe dài cắt về 0,22 s), nghỉ đoạn 0,5 s |
| Vang / phòng | **TẮT** (`post.room.level = 0`). Chủ dự án nghe mẫu cũ (phòng 0,05) thấy vang khó chịu; bản khô được xác nhận "hết vang". |
| Cách đọc | theo `_voice/PRONUNCIATION.md`. Dòng có `||`: phần sau gửi thẳng TTS, không qua `rewrites`, nên phải tự ghi phiên âm (Kamikaazezellen, Dschul, Hydraulik-Kammer). |

Cách làm tốt nhất (vòng 15): 4 take đủ bài + 6 take riêng cho các câu cần diễn (hook, câu hỏi, câu chốt); agy chọn từng câu; ghép bằng `splice_takes.mjs` (cú pháp `k:j` cho take riêng) rồi `make_voice.mjs --seed-raw`.
Kiểm tra vang: `node _voice/tools/tail_check.mjs <voice.wav>` (bản khô: trung vị 50–150 ms sau âm cuối = room tone).

### Mẫu trong `samples/` (khô, Lars, cấu hình vòng 15)

| Mẫu | Thời lượng | Điểm agy | Ghi chú |
|---|---|---|---|
| `splinters` | 35,2 s | **8.5** (trung vị 3 phiên chấm đầy đủ, có REF) | vòng 15, ghép từng câu |
| `blood_vessels` | 37,1 s | 8.5 (chấm chọn take, không REF) | nguyên take |
| `ancient_armor` | 38,8 s | 8.7 (chấm chọn take, không REF) | nguyên take, tempo 1,05; "Joule" vẫn nghe "Tschul" |
| `toenail_island` | 39,4 s | 8.3 (chấm chọn take, không REF) | nguyên take, tempo 1,05 |

Chưa mẫu nào đạt đích > 9,0. Ba mẫu sau chưa được chấm đầy đủ.
Thẻ cảm xúc (`[whispers]`…) không dùng được qua taogiongai (bị bỏ trên cả eleven_v3). Bản chủ dự án làm trực tiếp trên ElevenLabs bằng eleven_v3 có thẻ được 6.5 (trung vị), thấp hơn bản kit.

## 2. Làm giọng cho một video mới

1. Viết file lời bình `lines.txt`, mỗi câu một dòng, theo cú pháp:

   ```
   # dòng chú thích
   Câu hiển thị (phụ đề)                    <- gửi TTS sau khi áp writing.rewrites
   Câu hiển thị || Văn bản gửi TTS           <- khi cần đọc khác chữ hiển thị (số, phiên âm)
   ```

2. Chạy lệnh:

   ```
   node kit/voice/make_voice.mjs <lines.txt> <thư_mục_ra>
   ```

   Mặc định dùng `kit/voice/voice.config.json`, có thể đổi bằng `--config <file>`.

   Lệnh tạo ra:
   - `voice.wav`: 48 kHz, mono, 24-bit, -16 LUFS.
   - `voice.json`: thời điểm bắt đầu/kết thúc của từng câu, lấy từ SRT của API. Thời điểm từng từ chỉ là **ước lượng** theo số chữ cái.
   - `raw.mp3` và `raw.srt`: bản gốc từ API.
   - `tts_text.txt`: văn bản đã thực sự gửi đi.
   - `post.log`: mọi lệnh ffmpeg đã chạy.

   Chi phí khoảng 1 credit/ký tự, cộng thêm khoảng 15% cho phụ đề. Một bài 100 từ tốn khoảng 800–970 credit.

3. Nghe lại. Chỉ muốn chỉnh hậu kỳ thì thêm `--reuse-raw` để không tốn credit.

4. Nên tạo 2–3 take (mỗi take một thư mục) rồi chọn bản tốt nhất. Chất lượng giữa các take chênh nhau rất nhiều: có lần cùng cấu hình mà take tốt được 6.8, take dở chỉ 4.8.

5. **Kết vòng lặp** (câu cuối nối lại câu đầu):
   - Viết `…wieder… ⟂ und zwar beim nächsten Splitter.`
   - Phần sau `⟂` là câu nối giả. Nó giúp giữ ngữ điệu mở và sẽ bị cắt bỏ khi hậu kỳ.
   - Nếu script báo `no pause found`, nó sẽ in danh sách "dip" ranh giới từ. Nghe thử rồi chạy lại với `--reuse-raw --cut-at <giây>`.

6. **Ghép take theo câu** (tuỳ chọn):
   - Chạy `node kit/voice/splice_takes.mjs <lines> <out.wav> <lựa chọn> <take1> <take2>…`, rồi `make_voice … --seed-raw <out.wav>`.
   - Lưu ý: ở vòng 3, ghép theo câu không nâng được điểm cả bài.

Muốn đổi giọng thì sửa `tts.voice_id` / `tts.voice_name` trong `voice.config.json`. Tìm giọng bằng `python -I ~/.claude/skills/taogiongai-tts/tts.py find --target "..." --lang de`.
API key không bao giờ nằm trong project. Script đọc key từ biến môi trường `TAOGIONGAI_API_KEY` hoặc từ `~/.claude/skills/taogiongai-tts/config.json`.

## 3. Mẹo viết để có nhấn nhá (đã đo trên dự án này)

**Những gì không có tác dụng:**
- Thẻ cảm xúc `[excited]`, `[whispers]`… bị taogiongai **xoá** trước khi gửi, nên không có tác dụng mà vẫn bị tính credit.
- Lời dẫn trong ngoặc tròn sẽ bị **đọc thành tiếng**.

**Số và cách đọc từ:**
- Số luôn viết bằng chữ ở phần TTS: `zwei Komma vier Millimeter`, `hundertzwanzig Joule`.
- Số thập phân đọc từng chữ số (`eins Komma acht fünf Bar`). Giám khảo đổi ý giữa các vòng, nhưng phần lớn các lần đều chọn cách đọc từng chữ số.
- Từ ghép nên viết liền, không gạch nối: `Notfallprogramm`, `Hydraulikkammer`. Gạch nối làm trọng âm bị tách đôi.
- Chữ dễ đọc sai: `Pinzette` → `Pintzette`.
- Đã thử nhưng **chưa sửa được**:
  - `Kamikaze`: viết thành `Kamikahze` hay `Kamikaaze` thì chữ "a" vẫn ngắn.
  - `Joule`: bị đọc thành "Dschule" (hai âm tiết).
  - `Schnipsel`: dễ nghe thành "Schnitzel".
  - `durchbricht`: bị nhấn sai vào "DURCH".

  Với những chữ này, nên đổi sang từ khác nếu có thể.

**Ngắt nghỉ:**
- Dấu phẩy cho nghỉ ngắn và tự nhiên. Đây là lựa chọn tốt nhất cho chỗ gạch ngang "–".
- `…` cho nghỉ khoảng 0,2–0,36 s. Nhưng với Marcel, `…` hay kéo theo giọng thì thầm hoặc fry ở vế sau.
- ElevenLabs v4 gần như **không nghỉ giữa các câu**, kể cả khi có dòng trống. Vì vậy make_voice tự chèn thêm khoảng lặng vào đúng khe giữa câu:
  - `post.sentence_gap_min_s` = 0,22 s cho mọi câu.
  - `post.para_gap_s` = 0,42 s cho dòng kết thúc bằng `¶`. Dùng `¶` sau câu chốt, ví dụ "Falsch gedacht. ¶".
  - Không đặt `¶` ngay sau một câu có từ dài ở cuối. Các take có `¶` sau "…Förderband hoch." đều bị bật hơi thì thầm.

**Cảm xúc và tốc độ:**
- Tránh `!` cùng câu cực ngắn. Albert thì hét, Marcel thì đọc giọng trailer.
- Giám khảo thích giọng bình tĩnh, tò mò và hơi tinh nghịch hơn là kịch tính.
- Tốc độ: `speed 1.15` cho khoảng 145–150 từ/phút.
- Bản Đức nhiều âm tiết hơn bản Anh khoảng 75%. Bài trên 100 từ sẽ dài hơn 40 s:
  - Kit đặt `target_wpm 150` và cho tăng tempo tối đa 1,12.
  - Nếu vẫn quá dài thì nên rút gọn kịch bản. Đừng tăng tempo thêm, vì tempo cao bị chê là đọc vội.

## 4. Bảng điểm từng vòng (giám khảo agy `gemini-4-carbon-high`, cùng một rubric 6 tiêu chí, thang 10)

Bài Splinters. REF là giọng gốc tiếng Anh, được chấm cùng rubric trong cùng phiên.

| Vòng | Giọng / thay đổi chính | Thời lượng, từ/phút | X TỔNG | REF | Kết luận |
|---|---|---|---|---|---|
| 1 | Finn, speed 1.1, atempo 1,11 | 33,6 s, 168 | 6.6 | 9.3 | KÉM HƠN |
| 2 | Marcel, 1 take | 34,8 s, 162 | 6.8 | 9.4 | KÉM HƠN |
| 3 | Marcel, ghép 4 take theo câu | 37,6 s, 150 | 6.7 | 9.4 | KÉM HƠN |
| 4 | Marcel, văn bản liền mạch, mẹo kết vòng lặp | 36,4 s, 155 | 6.9 | 9.5 | KÉM HƠN |
| 5 | Albert, như vòng 4 | 37,0 s, 153 | 6.0 | 9.4 | KÉM HƠN |
| 6 | Marcel, dấu phẩy + chèn khoảng nghỉ + EQ mới | 39,1 s, 144 | **7.2** | 9.2 | KÉM HƠN |
| 7 | Jan, như vòng 6 | 38,0 s, 148 | 6.4 | 9.3 | KÉM HƠN |
| 8 | Marcel, sửa theo vòng 6 (chọn 1/5 take) | 38,6 s, 146 | 6.6 | 9.2 | KÉM HƠN |
| Chấm lại độc lập vòng 6 | phiên agy mới, chấm mù | 39,1 s, 144 | 7.2 | 9.4 | KÉM HƠN |

**Chấm nhanh 3 bài còn lại** (một lượt agy, có giọng gốc từng bài làm mốc):

| Bài | X TỔNG | REF | Kết luận |
|---|---|---|---|
| blood_vessels | 7.6 | 9.2 | KÉM HƠN |
| ancient_armor | 6.2 | 9.2 | KÉM HƠN |
| toenail_island | 6.8 | 9.3 | KÉM HƠN |

**Đo khách quan mẫu trong `samples/`** (không bản nào bị clip):

| Bài | Thời lượng | Từ/phút | Độ lớn | True peak |
|---|---|---|---|---|
| splinters (chính là file vòng 6) | 39,1 s | 144 | -16,1 LUFS | -1,8 dBTP |
| blood_vessels | 43,6 s | 150 | -16,1 LUFS | -1,8 dBTP |
| ancient_armor | 41,0 s | 147 | -16,2 LUFS | -1,8 dBTP |
| toenail_island | 40,0 s | 150 | -16,2 LUFS | -1,8 dBTP |

Vì kịch bản dài, blood_vessels và ancient_armor vượt 40 s.

**Lưu ý về giám khảo:**
- agy tự mâu thuẫn giữa các vòng:
  - Lúc thì đòi đọc "acht fünf", lúc lại đòi "fünfundachtzig".
  - Lúc khen REF là giọng "sáng, trẻ", lúc lại tả là "baritone ấm, trầm".
  - Lúc đòi bỏ `…`, lúc lại đòi thêm `…`.
- Mốc thời gian agy đưa ra lệch khoảng ±1 s, có khi bị giãn khoảng 15%.
- Riêng tổng điểm thì khá ổn định: chấm lại vòng 6 trong phiên mới vẫn ra đúng 7.2. REF dao động trong khoảng 9.2–9.5.

Nhật ký đầy đủ, mọi lệnh và mọi file `agy_*.json` nằm trong `_voice/LOG.md` và `_voice/`.
