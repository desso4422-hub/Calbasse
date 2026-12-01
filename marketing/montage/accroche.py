# -*- coding: utf-8 -*-
"""Incruste une accroche ecrite en haut de chaque temoignage.

Elle reste a l'ecran le temps de la premiere phrase dite, puis disparait en fondu.
Le texte est ecrit, pas dit : il doit donc dire autre chose que les sous-titres.
"""
import re, subprocess, sys
from pathlib import Path
from PIL import ImageFont

SRC = Path("/home/user/Calbasse/marketing/temoignages")
POLICE_DIR = Path("/home/user/Calbasse/marketing/montage/police")
TTF = POLICE_DIR / "PlusJakartaSans_800ExtraBold.ttf"
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)

W, H = 1080, 1920
TAILLE = 86
Y = 268                      # au-dessus du visage, sous la barre de progression
LARGEUR_MAX = 940
BLANC = "&H00FFFFFF"
CONTOUR = "&H00101828"       # brun tres fonce de la marque

ACCROCHES = {
  1:  "MANGER PLUS\nNE SUFFIT PAS",
  2:  "SAUTER DES REPAS\nNE MARCHE PAS",
  3:  "UN AN DE SALLE\nZÉRO RÉSULTAT",
  4:  "L'HUILE QUE TU\nNE COMPTES JAMAIS",
  5:  "ON NE GROSSIT\nPAS PAR HASARD",
  6:  "ON M'APPELAIT\nALLUMETTE",
  7:  "MA CEINTURE\nNE FERMAIT PLUS",
  8:  "MANGER BEAUCOUP\nNE SUFFIT PAS",
  9:  "TU T'ENTRAÎNES\nÀ L'AVEUGLE",
  10: "APRÈS MON\nDEUXIÈME ENFANT",
}

def fin_premiere_phrase(srt):
    """Fin de la premiere phrase dite : on garde l'accroche affichee jusque-la."""
    blocs = re.findall(r"\d\d:(\d\d):(\d\d),(\d\d\d) --> \d\d:(\d\d):(\d\d),(\d\d\d)\n(.+)",
                       srt.read_text(encoding="utf-8"))
    for m, s, ms, m2, s2, ms2, texte in blocs:
        if texte.strip().endswith((".", "?", "!")):
            return int(m2) * 60 + int(s2) + int(ms2) / 1000
    return 3.0

def t_ass(s):
    h = int(s // 3600); m = int(s % 3600 // 60)
    return f"{h}:{m:02d}:{s % 60:05.2f}"

mesure = ImageFont.truetype(str(TTF), 200)
def trop_large(ligne):
    b = mesure.getbbox(ligne)
    return (b[2] - b[0]) * TAILLE / 200 > LARGEUR_MAX

for n, texte in ACCROCHES.items():
    v = SRC / f"temoignage-{n:02d}.mp4"
    for l in texte.split("\n"):
        if trop_large(l):
            print(f"  !! ligne trop large sur {n:02d} : {l}")
    fin = max(2.6, min(4.2, fin_premiere_phrase(SRC / f"temoignage-{n:02d}.srt") + 0.35))
    ass = OUT / f"accroche-{n:02d}.ass"
    ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Accroche,Plus Jakarta Sans ExtraBold,{TAILLE},{BLANC},{BLANC},{CONTOUR},&H78000000,0,0,0,0,100,100,0,0,1,7,3,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,{t_ass(0.12)},{t_ass(fin)},Accroche,,0,0,0,,{{\\an5\\pos({W//2},{Y})\\fad(220,320)}}{texte.replace(chr(10), r'\N')}
""", encoding="utf-8")
    sortie = OUT / f"temoignage-{n:02d}-accroche.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v),
        "-vf", f"ass='{ass}':fontsdir='{POLICE_DIR}'",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "copy", str(sortie)], check=True)
    print(f"{n:02d}  {texte.replace(chr(10), ' / '):40s} 0,1 s → {fin:.1f} s")
