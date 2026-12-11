# srt_de.py — phụ đề .de.srt viết tay cho video 04 (nguyên văn cột hiển thị lines.txt, giữ „–" „…", mốc theo mép tiếng thật / BEATS).
# make_srt (build.mjs) ghi đè file → chạy lại SAU mỗi build:
#   python kit/scenes/ancient_armor/tools/srt_de.py projects/ancient_armor/out/ancient_armor.de.srt
# Khối kéo dài hết khoảng lặng tới khối sau; câu 1, 3, 4 giọng đọc nhanh hơn 19 kt/s kể cả khi kéo hết khoảng lặng → khối được phép hiện
# sớm ≤ 0,2 s trong khoảng lặng trước câu (in cảnh báo nếu vẫn > 19).
import sys
B = [
 (0.000, 3.45, "Zwei Millimeter Stahl: Stoppt eine\nRitterrüstung eine moderne Kugel?"),
 (3.45, 6.62, "Viele denken: Ja.\nGenau da liegt der Denkfehler."),
 (6.62, 8.42, "Ein Kettenhemd\nblockt Schwerthiebe,"),
 (8.42, 11.10, "Plattenpanzer verteilt stumpfe\nWucht über die Fläche."),
 (11.10, 13.80, "Doch trifft die Wucht einen Punkt,\ngibt der Stahl nach."),
 (13.80, 16.95, "Im 16. Jahrhundert prüften Plattner\nRüstungen per Beschuss:"),
 (16.95, 18.95, "Delle, kein Loch – bestanden."),
 (19.00, 23.18, "Eine 9-Millimeter-Parabellum\ntrifft mit bis zu 1.400 km/h."),
 (23.18, 26.48, "Rund 500 Joule auf\n64 Quadratmillimetern –"),
 (26.48, 28.66, "knapp acht Joule\npro Quadratmillimeter."),
 (28.66, 32.37, "Bei zwei Millimetern reißt der Stahl,\nSplitter schießen hinten heraus."),
 (32.37, 34.20, "Das Kettenhemd?\nKeine Chance."),
 (34.20, 37.90, "Alte Schmiedekunst gegen moderne Ballistik –\nalles entscheidet sich …"),
]
def ts(t):
    ms = round(t * 1000); return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"
out = []; worst = 0; over = []
for i, (a, b, t) in enumerate(B, 1):
    n = len(t.replace('\n', ' ')); r = n / (b - a); worst = max(worst, r)
    assert all(len(l) <= 46 for l in t.split('\n')), t
    if i > 1: assert a >= B[i - 2][1] - 1e-9
    if r > 19: over.append(i)
    print(f"{i:2} {a:6.3f}-{b:6.3f} {n:3} kt {r:5.1f} kt/s  {t!r}".encode('ascii', 'replace').decode())
    out.append(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n")
print('max', round(worst, 1), 'kt/s; khoi > 19:', over)
if len(sys.argv) > 1: open(sys.argv[1], 'w', encoding='utf-8-sig', newline='\n').write('\n'.join(out))
