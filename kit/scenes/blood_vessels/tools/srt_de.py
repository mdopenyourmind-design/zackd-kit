# srt_de.py — phụ đề .de.srt viết tay cho video 03 (giữ „–" „…", ≤ 19 kt/s, mốc theo từ của giọng). make_srt (build.mjs) ghi đè file này → chạy lại SAU mỗi build:
#   python kit/scenes/blood_vessels/tools/srt_de.py projects/blood_vessels/out/blood_vessels.de.srt
import sys
B=[(0.115,3.49,"Wie lang wären deine Blutgefäße,\nwenn du sie alle herausziehst?"),
(3.49,6.25,"Ein Bundesliga-Spielfeld,\nalso gerade mal 105 Meter?"),
(6.28,7.50,"Falsch."),
(7.55,9.29,"In dir stecken\nMilliarden Adern –"),
(9.29,12.06,"pro Quadratmillimeter Muskel\nHunderte Kapillaren,"),
(12.06,13.65,"zehnmal dünner als ein Haar."),
(13.66,16.60,"Starten wir am Berliner Fernsehturm\nund spulen alles ab."),
(16.605,20.70,"Nach 13.200 Kilometern liegen alle\ndeutschen Autobahnen hinter dir."),
(20.735,23.45,"Weiter über die Alpen,\nüber Kontinente und Meere …"),
(23.475,26.21,"Am Ende: geschätzt bis zu\n19.000 Kilometer –"),
(26.21,27.60,"fast halb um die Erde!"),
(27.64,28.90,"Und deine 5 Liter Blut?"),
(28.95,30.70,"Weil alles parallel läuft,"),
(30.75,33.60,"pumpt dein Herz sie in\n60 Sekunden einmal durch."),
(33.905,34.98,"Sechzig Sekunden."),
(34.98,36.90,"Genau jetzt, in dir.")]
def ts(t):
    ms=round(t*1000); h=ms//3600000; m=ms//60000%60; s=ms//1000%60; return f"{h:02}:{m:02}:{s:02},{ms%1000:03}"
out=[]; worst=0
for i,(a,b,t) in enumerate(B,1):
    n=len(t.replace('\n','')); r=n/(b-a); worst=max(worst,r)
    assert all(len(l)<=42 for l in t.split('\n')), t
    if i>1: assert a>=B[i-2][1]-1e-9
    print(f"{i:2} {a:6.3f}-{b:6.3f} {n:3} kt {r:5.1f} kt/s  {t!r}")
    out.append(f"{i}\n{ts(a)} --> {ts(b)}\n{t}\n")
print('max',round(worst,1))
if len(sys.argv)>1: open(sys.argv[1],'w',encoding='utf-8-sig',newline='\n').write('\n'.join(out))
