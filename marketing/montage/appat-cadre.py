import sys, cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

ref, demo, out = sys.argv[1], sys.argv[2], sys.argv[3]
FPS_REF, FPS_DEMO, VITESSE = 25.0, 24.0, 1.25
F_DEB, F_FIN = 377, 406          # le cadre est visible sur ces images
ZOOMS = [1.40, 1.22, 1.08]       # les 3 images de zoom qui suivent
Y0, Y1 = 300, 930

# La bande noire du haut : on efface la légende anglaise et on écrit la nôtre.
BANDE = 274                       # bas du bandeau tant que l'image ne zoome pas
F_ZOOM = 385                      # à partir d'ici, la bande rétrécit : l'image zoome
POLICE = "/usr/share/fonts/opentype/inter/Inter-Bold.otf"
LEGENDE = ["POV : le clutch au seau d'eau", "le plus haut de tous les temps"]

def bas_legende(img):
    """Bas du bandeau noir qui porte la legende d'origine.

    Il retrecit a la fin, quand l'image zoome vers le cadre. Tant que le jeu
    est sombre la detection n'a rien a mordre : on garde alors la valeur fixe.
    """
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)[:460]
    m = cv2.morphologyEx((g < 35).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m, 8)
    k = lab[2, g.shape[1] // 2]
    if k == 0:
        return BANDE
    x, y, w, h, a = stats[k]
    bas = y + h
    return BANDE if bas > 300 else int(bas)


def calque_legende(W, H):
    """La légende française, dessinée une fois sur un calque transparent."""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    taille = 46
    f = ImageFont.truetype(POLICE, taille)
    inter = int(taille * 1.30)
    bas = BANDE - 14
    y = bas - inter * len(LEGENDE)
    for ligne in LEGENDE:
        l, t, r, b = d.textbbox((0, 0), ligne, font=f)
        x = (W - (r - l)) // 2 - l
        d.rounded_rectangle((x - 16, y - 6, x + (r - l) + 16, y + inter - 4),
                            radius=10, fill=(0, 0, 0, 235))
        d.text((x, y - t + 6), ligne, font=f, fill=(255, 255, 255, 255))
        y += inter
    return np.array(img)


def poser(fond, calque, zoom):
    """Colle le calque sur l'image, agrandi autour du centre comme le fait le zoom."""
    H, W = fond.shape[:2]
    if zoom > 1.001:
        M = np.float32([[zoom, 0, (1 - zoom) * W / 2], [0, zoom, (1 - zoom) * H / 2]])
        calque = cv2.warpAffine(calque, M, (W, H), flags=cv2.INTER_LINEAR,
                                borderValue=(0, 0, 0, 0))
    a = (calque[:, :, 3:4].astype(np.float32)) / 255.0
    return np.clip(fond * (1 - a) + calque[:, :, :3] * a, 0, 255).astype(np.uint8)


cap = cv2.VideoCapture(ref)
refs = []
while True:
    ok, img = cap.read()
    if not ok:
        break
    refs.append(img)
cap.release()
H, W = refs[0].shape[:2]

cap = cv2.VideoCapture(demo)
dem = []
while True:
    ok, img = cap.read()
    if not ok:
        break
    dem.append(img)
cap.release()


def image_demo(f):
    """Image de la demo acceleree correspondant a l'image f de la reference."""
    t = (f - F_DEB) / FPS_REF * VITESSE
    return dem[min(len(dem) - 1, int(round(t * FPS_DEMO)))]


def rect(img):
    sub = img[Y0:Y1]
    med = np.median(sub.reshape(-1, 3), axis=0)
    d = np.abs(sub.astype(np.float32) - med).sum(2)
    m = cv2.morphologyEx((d > 90).astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cs = [c for c in cs if cv2.contourArea(c) > 120]
    x, y, w, h = cv2.boundingRect(max(cs, key=cv2.contourArea))
    return x, y + Y0, w, h


# Rectangles lisses : la detection tremble d'un pixel ou deux.
brut = np.array([rect(refs[f]) for f in range(F_DEB, F_FIN + 1)], dtype=np.float32)
lisse = brut.copy()
for i in range(len(brut)):
    a, b = max(0, i - 1), min(len(brut), i + 2)
    lisse[i] = brut[a:b].mean(0)

CALQUE = calque_legende(W, H)


def legender(f, img):
    """Efface la légende anglaise et pose la nôtre, en suivant le zoom."""
    img = img.copy()
    bas = BANDE if f < F_ZOOM else bas_legende(img)
    zoom = max(1.0, (H / 2 - bas) / (H / 2 - BANDE))
    img[:bas] = 0
    return poser(img, CALQUE, zoom)


sortie = []
for f in range(0, F_DEB):
    sortie.append(legender(f, refs[f]))

for i, f in enumerate(range(F_DEB, F_FIN + 1)):
    x, y, w, h = (int(round(v)) for v in lisse[i])
    img = refs[f].copy()
    img[y:y + h, x:x + w] = cv2.resize(image_demo(f), (w, h), interpolation=cv2.INTER_AREA)
    sortie.append(legender(f, img))

for k, z in enumerate(ZOOMS):
    src = image_demo(F_FIN + 1 + k)
    sh, sw = src.shape[:2]
    cw, ch = int(sw / z), int(sh / z)
    x0, y0 = (sw - cw) // 2, (sh - ch) // 2
    sortie.append(cv2.resize(src[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_AREA))

ecr = cv2.VideoWriter(out, cv2.VideoWriter_fourcc(*"mp4v"), FPS_REF, (W, H))
for img in sortie:
    ecr.write(img)
ecr.release()
suite = (F_FIN + 1 + len(ZOOMS) - F_DEB) / FPS_REF * VITESSE
print(f"{len(sortie)} images, {len(sortie)/FPS_REF:.3f} s ; la demo reprend a {suite:.3f} s")
