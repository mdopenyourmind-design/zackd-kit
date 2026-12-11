# nhap_strip.py — dải khung mỗi 0,5 s + so khung 0 ↔ khung cuối (vòng lặp) từ MP4 bản nộp. Chạy từ ROOT:
#   python kit/scenes/ancient_armor/tools/nhap_strip.py projects/ancient_armor/out/ancient_armor_1080x1920_60_audio.mp4 videos/04_ancient_armor/04_qa
import sys, os, subprocess, json
import numpy as np
from PIL import Image, ImageDraw
mp4, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
dur = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).decode().strip())
nfr = int(subprocess.check_output(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', mp4]).decode().strip())
def frame(idx):
    for k in range(4):   # gần cuối file: tua nhanh có lúc không ra khung → lùi dần
        raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', f'{max(0, idx - k) / 60 + 0.001:.4f}', '-i', mp4, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
        if len(raw) == 1920 * 1080 * 3: return np.frombuffer(raw, np.uint8).reshape(1920, 1080, 3)
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-sseof', '-0.1', '-i', mp4, '-update', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
    return np.frombuffer(raw[-1920 * 1080 * 3:], np.uint8).reshape(1920, 1080, 3)
# dải khung mỗi 0,5 s (ô 180 × 320, 10 cột)
ts = [round(0.5 * i, 2) for i in range(int(dur / 0.5) + 1)]
TW, TH, LAB, C = 180, 320, 22, 10
R = (len(ts) + C - 1) // C
sheet = Image.new('RGB', (TW * C, (TH + LAB) * R), (11, 18, 32)); d = ImageDraw.Draw(sheet)
for i, t in enumerate(ts):
    f = frame(min(nfr - 1, int(round(t * 60))))
    x, y = (i % C) * TW, (i // C) * (TH + LAB)
    sheet.paste(Image.fromarray(f).resize((TW, TH), Image.LANCZOS), (x, y + LAB)); d.text((x + 6, y + 4), f'{t:.1f} s', fill=(255, 255, 255))
sheet.save(os.path.join(out, 'NHAP_1_dai_khung_0.5s.png'))
# vòng lặp: khung 0 ↔ khung cuối
f0, f1 = frame(0).astype(np.float64), frame(nfr - 1).astype(np.float64)
mse = ((f0 - f1) ** 2).mean(); psnr = 99 if mse == 0 else 10 * np.log10(255 ** 2 / mse)
def tip(f):   # mũi đạn: điểm phải nhất của vùng đồng (r > g + 40, r > b + 60) trong dải y 600–1080
    a = f[600:1080].astype(int); m = (a[..., 0] > a[..., 1] + 40) & (a[..., 0] > a[..., 2] + 60)
    xs = np.where(m.any(axis=0))[0]; return int(xs.max()) if len(xs) else None
def steel(f):  # bề rộng dải mặt cắt ở y 840: điểm ảnh sáng xám (r≈g≈b, > 170) từ x 760
    row = f[840].astype(int); g = [x for x in range(760, 1000) if row[x].min() > 150 and row[x].max() - row[x].min() < 30]; return (min(g), max(g)) if g else None
pair = Image.new('RGB', (1080, 960)); pair.paste(Image.fromarray(f0.astype(np.uint8)).resize((540, 960)), (0, 0)); pair.paste(Image.fromarray(f1.astype(np.uint8)).resize((540, 960)), (540, 0))
pair.save(os.path.join(out, 'NHAP_1_khung0_khungcuoi.png'))
res = { 'duration': dur, 'frames': nfr, 'loop_psnr_db': round(psnr, 2), 'tip_x0': tip(f0), 'tip_xT': tip(f1), 'steel_0': steel(f0), 'steel_T': steel(f1) }
print(json.dumps(res))
json.dump(res, open(os.path.join(out, 'NHAP_1_vong_lap.json'), 'w'), indent=1)
