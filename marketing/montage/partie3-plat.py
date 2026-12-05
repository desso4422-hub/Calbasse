#!/usr/bin/env python3
"""Troisieme partie de la video « time warp » : le plat sur la balance,
la ligne verte passe, et derriere elle une main scanne le plat avec Calbasse.

Usage : python3 partie3-plat.py balance.mp4 scan.mp4 sortie.mp4
"""
import sys
import cv2
import numpy as np

FPS = 24
LARGE, HAUT = 1080, 1920

# Fenetre commune, mesuree sur le cercle rouge de l'assiette dans les deux plans.
CADRE_A = (67, 0, 645, 1147)            # x, y, largeur, hauteur (plan balance, 720x1280)
CADRE_B = (65, 199, 967, 1720)          # idem (plan scan, 1080x1920)

# Ecran de la balance, dans le plan balance avant recadrage.
LCD = (297, 898, 151, 72)

VERT = (210, 255, 120)                  # BGR, le meme vert que TikTok
EPAISSEUR = 6
HALO = 30

T_A_DEBUT, T_A_FIN = 0.70, 3.40         # plan balance
T_B_FIN = 6.40                          # plan scan
DUREE_BALAYAGE = 2.80                   # le balayage demarre des la premiere image
DUREE_BALANCE = 1.00                    # le plat se pose vite, puis la balance se fige

# Ce qu'affiche la balance selon l'instant du plan balance.
PESEE = [(0.95, "0"), (1.05, "312"), (1.15, "691"), (1.25, "803"), (1.35, "774")]

SEGMENTS = {
    "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
    "5": "afgcd", "6": "afgecd", "7": "abc", "8": "abcdefg", "9": "abcdfg",
}


def lire(chemin, t_debut, t_fin):
    cap = cv2.VideoCapture(chemin)
    fps = cap.get(cv2.CAP_PROP_FPS) or FPS
    images = []
    i = 0
    while True:
        ok, img = cap.read()
        if not ok:
            break
        t = i / fps
        if t >= t_debut and t < t_fin:
            images.append(img)
        i += 1
    cap.release()
    return images


def chiffres(img, texte, x, y, h, couleur):
    """Dessine des chiffres sept segments, legerement penches."""
    w = int(h * 0.46)
    ep = max(2, int(h * 0.11))
    ecart = int(h * 0.12)
    pas = w + ecart
    depart = x - len(texte) * pas + ecart
    for k, c in enumerate(texte):
        if c not in SEGMENTS:
            continue
        ox = depart + k * pas
        m = h // 2
        bar = {
            "a": (ox, y, w, ep),
            "g": (ox, y + m - ep // 2, w, ep),
            "d": (ox, y + h - ep, w, ep),
            "f": (ox, y, ep, m),
            "b": (ox + w - ep, y, ep, m),
            "e": (ox, y + m, ep, m),
            "c": (ox + w - ep, y + m, ep, m),
        }
        for s in SEGMENTS[c]:
            bx, by, bw, bh = bar[s]
            pts = np.array([
                [bx + (y + h - by) * 0.07, by],
                [bx + bw + (y + h - by) * 0.07, by],
                [bx + bw + (y + h - by - bh) * 0.07, by + bh],
                [bx + (y + h - by - bh) * 0.07, by + bh],
            ], dtype=np.int32)
            cv2.fillConvexPoly(img, pts, couleur, lineType=cv2.LINE_AA)


def ecrire_pesee(img, valeur, fond):
    x, y, w, h = LCD
    cv2.rectangle(img, (x + 3, y + 3), (x + w - 3, y + h - 3), fond, -1)
    hc = int(h * 0.80)
    chiffres(img, valeur, x + w - 12, y + (h - hc) // 2, hc, (74, 80, 72))


def recadrer(img, cadre):
    x, y, w, h = cadre
    return cv2.resize(img[y:y + h, x:x + w], (LARGE, HAUT), interpolation=cv2.INTER_LANCZOS4)


def tracer_ligne(img, pos):
    h = img.shape[0]
    bande = np.arange(h, dtype=np.float32)
    d = np.abs(bande - pos)
    force = np.clip(1.0 - d / HALO, 0, 1) ** 2 * 0.55
    force[d <= EPAISSEUR / 2] = 1.0
    forme = force[:, None, None]
    couleur = np.array(VERT, dtype=np.float32)[None, None, :]
    out = img.astype(np.float32) * (1 - forme) + couleur * forme
    return np.clip(out, 0, 255).astype(np.uint8)


def main():
    balance, scan, sortie = sys.argv[1], sys.argv[2], sys.argv[3]

    brutes = lire(balance, T_A_DEBUT, T_A_FIN)
    x, y, w, h = LCD
    fond = tuple(int(v) for v in np.median(
        brutes[0][y + 8:y + h - 8, x + 8:x + int(w * 0.35)].reshape(-1, 3), axis=0))

    plan_a = []
    for i, img in enumerate(brutes):
        t = T_A_DEBUT + i / FPS
        valeur = "780"
        for borne, v in PESEE:
            if t < borne:
                valeur = v
                break
        img = img.copy()
        ecrire_pesee(img, valeur, fond)
        plan_a.append(recadrer(img, CADRE_A))

    plan_b = [recadrer(img, CADRE_B) for img in lire(scan, 0.0, T_B_FIN)]

    # La ligne part des la premiere image : le plan balance est accelere pour
    # tenir dans la duree du balayage, et il reste vivant sous la ligne.
    n_bal = min(int(DUREE_BALAYAGE * FPS), len(plan_b))
    rendu = []
    for i in range(n_bal):
        avance = (i + 1) / n_bal
        pos = int(avance * (HAUT - 1))
        n_pose = max(1, int(DUREE_BALANCE * FPS))
        sous = plan_a[min(len(plan_a) - 1, int(i * len(plan_a) / n_pose))]
        comp = sous.copy()
        comp[:pos + 1] = plan_b[i][:pos + 1]
        rendu.append(comp if pos >= HAUT - 1 else tracer_ligne(comp, pos))
    rendu += plan_b[n_bal:]

    ecrivain = cv2.VideoWriter(sortie, cv2.VideoWriter_fourcc(*"mp4v"), FPS, (LARGE, HAUT))
    for img in rendu:
        ecrivain.write(img)
    ecrivain.release()
    print(f"{len(rendu)} images, {len(rendu) / FPS:.2f} s -> {sortie}")


if __name__ == "__main__":
    main()
