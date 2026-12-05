#!/usr/bin/env python3
"""
Le « Time Warp Scan » de TikTok, refait à la main.

    python3 balayage.py entree.mp4 sortie.mp4 [--debut 0.5] [--fin 6.0] [--tenue 0.8]
                                              [--sens horizontal] [--retour]

Le principe du vrai filtre, et la raison pour laquelle on ne peut pas le demander à un
générateur de vidéo : ce n'est pas un effet posé par-dessus l'image, c'est une façon de
choisir, pour CHAQUE COLONNE DE PIXELS, à quel INSTANT on la regarde.

Une ligne traverse l'image. Devant elle, on voit le direct. Derrière elle, on voit l'image
telle qu'elle était à la seconde où la ligne est passée à cet endroit-là. Quelqu'un qui
change de pose pendant le balayage se retrouve donc coupé en deux : l'ancienne pose d'un
côté, la nouvelle de l'autre.

La caméra doit être immobile et la lumière constante dans le plan d'origine : sinon le fond
ne se recolle pas d'une moitié à l'autre, et la supercherie saute aux yeux.
"""
import argparse
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

VERT = (210, 255, 120)   # BGR : le vert d'eau du filtre
EPAISSEUR = 5
HALO = 26                # largeur du halo de part et d'autre du trait


def lire(chemin):
    cap = cv2.VideoCapture(str(chemin))
    fps = cap.get(cv2.CAP_PROP_FPS) or 24
    images = []
    while True:
        ok, f = cap.read()
        if not ok:
            break
        images.append(f)
    cap.release()
    if not images:
        raise SystemExit(f"aucune image lue dans {chemin}")
    return images, round(fps)


def tracer_ligne(img, pos, horizontal):
    """Le trait lumineux, avec son halo : c'est lui qui vend l'effet."""
    h, w = img.shape[:2]
    out = img.astype(np.float32)
    bande = np.arange(w if not horizontal else h, dtype=np.float32)
    d = np.abs(bande - pos)
    # halo doux qui retombe à zéro, puis le trait franc au milieu
    force = np.clip(1.0 - d / HALO, 0, 1) ** 2 * 0.55
    force[d <= EPAISSEUR / 2] = 1.0
    forme = force[None, :, None] if not horizontal else force[:, None, None]
    couleur = np.array(VERT, dtype=np.float32)[None, None, :]
    out = out * (1 - forme) + couleur * forme
    return np.clip(out, 0, 255).astype(np.uint8)


def composer(images, fps, debut, fin, tenue, horizontal):
    h, w = images[0].shape[:2]
    n = len(images)
    taille = h if horizontal else w
    i_debut, i_fin = int(debut * fps), min(int(fin * fps), n - 1)
    if i_fin <= i_debut:
        raise SystemExit("la fin du balayage doit venir après son début")

    gel = np.zeros_like(images[0])   # ce qui est déjà figé derrière la ligne
    rendu = []
    bord = 0                         # jusqu'où la ligne est allée
    for i, img in enumerate(images):
        if i < i_debut:
            rendu.append(img.copy())
            continue
        avance = min(1.0, (i - i_debut) / (i_fin - i_debut))
        pos = int(avance * (taille - 1))
        # la tranche que la ligne vient de parcourir est gelée sur CETTE image-ci
        if horizontal:
            gel[bord:pos + 1] = img[bord:pos + 1]
            comp = img.copy()
            comp[:pos + 1] = gel[:pos + 1]
        else:
            gel[:, bord:pos + 1] = img[:, bord:pos + 1]
            comp = img.copy()
            comp[:, :pos + 1] = gel[:, :pos + 1]
        bord = pos + 1
        rendu.append(comp if pos >= taille - 1 else tracer_ligne(comp, pos, horizontal))

    # le composite final reste à l'écran un instant : c'est lui qu'on vient voir
    rendu += [rendu[-1].copy() for _ in range(int(tenue * fps))]
    return rendu


def ecrire(images, chemin, fps, source):
    h, w = images[0].shape[:2]
    muet = str(Path(chemin).with_suffix(".muet.mp4"))
    v = cv2.VideoWriter(muet, cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    for f in images:
        v.write(f)
    v.release()
    # on repasse en H.264 et on récupère le son du plan d'origine
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", muet, "-i", str(source),
                    "-map", "0:v", "-map", "1:a?", "-c:v", "libx264", "-crf", "17",
                    "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
                    str(chemin)], check=True)
    Path(muet).unlink(missing_ok=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("entree")
    p.add_argument("sortie")
    p.add_argument("--debut", type=float, default=0.5, help="seconde où la ligne entre")
    p.add_argument("--fin", type=float, default=6.0, help="seconde où elle sort")
    p.add_argument("--tenue", type=float, default=0.8, help="temps d'arrêt sur l'image finale")
    p.add_argument("--sens", choices=["vertical", "horizontal"], default="vertical",
                   help="vertical : la ligne va de gauche à droite ; horizontal : de haut en bas")
    a = p.parse_args()
    images, fps = lire(a.entree)
    print(f"{len(images)} images à {fps} i/s")
    rendu = composer(images, fps, a.debut, a.fin, a.tenue, a.sens == "horizontal")
    ecrire(rendu, a.sortie, fps, a.entree)
    print(f"OK : {a.sortie} ({len(rendu) / fps:.2f} s)")


if __name__ == "__main__":
    main()
