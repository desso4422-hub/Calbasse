import sys, cv2, numpy as np

ref, demo, out = sys.argv[1], sys.argv[2], sys.argv[3]
FPS_REF, FPS_DEMO, VITESSE = 25.0, 24.0, 1.25
F_DEB, F_FIN = 377, 406          # le cadre est visible sur ces images
ZOOMS = [1.40, 1.22, 1.08]       # les 3 images de zoom qui suivent
Y0, Y1 = 300, 930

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

sortie = []
for f in range(0, F_DEB):
    sortie.append(refs[f])

for i, f in enumerate(range(F_DEB, F_FIN + 1)):
    x, y, w, h = (int(round(v)) for v in lisse[i])
    img = refs[f].copy()
    img[y:y + h, x:x + w] = cv2.resize(image_demo(f), (w, h), interpolation=cv2.INTER_AREA)
    sortie.append(img)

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
