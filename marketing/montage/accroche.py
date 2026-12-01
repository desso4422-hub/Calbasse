# -*- coding: utf-8 -*-
"""Incruste une accroche ecrite en haut de chaque temoignage.

Elle reste affichee du debut a la fin : quelqu'un qui tombe sur la video au milieu
doit comprendre tout de suite de quoi on parle. Le texte est ecrit, pas dit : il
doit donc dire autre chose que les sous-titres.

Pour qu'elle tienne sur n'importe quel fond, elle est posee sur un bandeau brun
plein, aux couleurs de la marque, avec la chute en peche.
"""
import subprocess, sys
from pathlib import Path
from PIL import ImageFont

SRC = Path("/home/user/Calbasse/marketing/temoignages")
POLICE_DIR = Path("/home/user/Calbasse/marketing/montage/police")
TTF = POLICE_DIR / "PlusJakartaSans_800ExtraBold.ttf"
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)

W, H = 1080, 1920
TAILLE = 84
Y = 290                      # au-dessus du visage, sous la barre de progression
LARGEUR_MAX = 880            # le bandeau ajoute 2 x 26 px de marge
BLANC = "&H00FFFFFF"
PECHE = "&H00A6C9FF"         # #FFC9A6 : la chute de l'accroche
BANDEAU = "&H000B121E"       # #1E120B : le brun nuit de la marque
OMBRE = "&H78000000"         # ombre portee douce sous le bandeau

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

def t_ass(s):
    h = int(s // 3600); m = int(s % 3600 // 60)
    return f"{h}:{m:02d}:{s % 60:05.2f}"

mesure = ImageFont.truetype(str(TTF), 200)
def trop_large(ligne):
    b = mesure.getbbox(ligne)
    return (b[2] - b[0]) * TAILLE / 200 > LARGEUR_MAX


def duree(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", str(video)], capture_output=True, text=True)
    return float(r.stdout)

for n, texte in ACCROCHES.items():
    v = SRC / f"temoignage-{n:02d}.mp4"
    haut, bas = texte.split("\n")
    for l in texte.split("\n"):
        if trop_large(l):
            print(f"  !! ligne trop large sur {n:02d} : {l}")
    fin = duree(v)                       # l'accroche reste du debut a la fin
    ass = OUT / f"accroche-{n:02d}.ass"
    ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Accroche,Plus Jakarta Sans ExtraBold,{TAILLE},{BLANC},{BLANC},{BANDEAU},{OMBRE},0,0,0,0,100,100,1,0,3,26,7,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,{t_ass(0.12)},{t_ass(fin)},Accroche,,0,0,0,,{{\\an5\\pos({W//2},{Y})\\fad(260,0)}}{haut}\\N{{\\c{PECHE}}}{bas}
""", encoding="utf-8")
    sortie = OUT / f"temoignage-{n:02d}-accroche.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v),
        "-vf", f"ass='{ass}':fontsdir='{POLICE_DIR}'",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "copy", str(sortie)], check=True)
    print(f"{n:02d}  {texte.replace(chr(10), ' / '):40s} 0,1 s → {fin:.1f} s (toute la video)")
