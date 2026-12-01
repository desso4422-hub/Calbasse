# -*- coding: utf-8 -*-
"""Incruste une accroche ecrite en haut de chaque temoignage.

Elle couvre tout le temoignage du premier avatar, puis cede la place, le temps
du CTA, au rappel « numero WhatsApp en bio » : c'est la que le spectateur doit
savoir ou aller.
Le texte est ecrit, pas dit : il doit donc dire autre chose que les sous-titres.

Pas de fond : des lettres larges, cernees de brun et colorees, qui tiennent aussi
bien sur un mur clair que sur un ciel.
"""
import subprocess, sys
from pathlib import Path
from PIL import ImageFont

SRC = Path("/home/user/Calbasse/marketing/temoignages")
POLICE_DIR = Path("/home/user/Calbasse/marketing/montage/police")
TTF = POLICE_DIR / "PlusJakartaSans_800ExtraBold.ttf"
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)

W, H = 1080, 1920
TAILLE = 94                  # au plus gros : la plus longue ligne frole les bords
Y = 300                      # au-dessus du visage, sous la barre de progression
LARGEUR_MAX = 980
BLANC = "&H00FFFFFF"         # la mise en place
MANGUE = "&H002B8AFF"        # #FF8A2B : la chute, l'orange qui attrape l'oeil
CONTOUR = "&H000B121E"       # #1E120B : le brun nuit de la marque
OMBRE = "&H64000000"

RAPPEL = "NUMÉRO WHATSAPP\nEN BIO"      # affiche pendant le CTA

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


def debut_du_cta(srt):
    """Instant ou le deuxieme avatar prend la parole : son premier mot est « deviner »."""
    blocs = srt.read_text(encoding="utf-8").split("\n\n")
    for b in blocs:
        l = b.strip().split("\n")
        if len(l) >= 3 and "deviner" in l[2]:
            h, m, reste = l[1].split(" --> ")[0].split(":")
            s, ms = reste.split(",")
            return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000
    raise SystemExit(f"Debut du CTA introuvable dans {srt.name}")

for n, texte in ACCROCHES.items():
    v = SRC / f"temoignage-{n:02d}.mp4"
    haut, bas = texte.split("\n")
    r_haut, r_bas = RAPPEL.split("\n")
    for l in texte.split("\n") + RAPPEL.split("\n"):
        if trop_large(l):
            print(f"  !! ligne trop large sur {n:02d} : {l}")
    fin = debut_du_cta(SRC / f"temoignage-{n:02d}.srt")   # elle s'arrete quand le CTA commence
    bout = duree(v)
    ass = OUT / f"accroche-{n:02d}.ass"
    ass.write_text(f"""[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Accroche,Plus Jakarta Sans ExtraBold,{TAILLE},{BLANC},{BLANC},{CONTOUR},{OMBRE},0,0,0,0,100,100,1,0,1,10,5,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,{t_ass(0.12)},{t_ass(fin)},Accroche,,0,0,0,,{{\\an5\\pos({W//2},{Y})\\fad(260,300)}}{haut}\\N{{\\c{MANGUE}}}{bas}
Dialogue: 0,{t_ass(fin + 0.30)},{t_ass(bout)},Accroche,,0,0,0,,{{\\an5\\pos({W//2},{Y})\\fad(280,0)}}{r_haut}\\N{{\\c{MANGUE}}}{r_bas}
""", encoding="utf-8")
    sortie = OUT / f"temoignage-{n:02d}-accroche.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(v),
        "-vf", f"ass='{ass}':fontsdir='{POLICE_DIR}'",
        "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "copy", str(sortie)], check=True)
    print(f"{n:02d}  {texte.replace(chr(10), ' / '):40s} 0,1 s → {fin:.2f} s (le CTA commence là)")
