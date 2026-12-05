#!/usr/bin/env bash
# Colle l'outro Calbasse à la fin d'une vidéo, avec un court fondu.
#
#   marketing/outro/ajouter-outro.sh video.mp4 [sortie.mp4] [outro-sombre|outro-clair]
#
# L'outro n'a pas de son : la bande-son de la vidéo s'éteint en fondu avant lui, puis le silence
# prend le relais. L'outro est remis à la cadence et à la taille de la vidéo, quelles qu'elles soient.
set -euo pipefail
ICI="$(cd "$(dirname "$0")" && pwd)"
ENTREE=${1:?donne la vidéo à compléter}
SORTIE=${2:-${ENTREE%.mp4}-outro.mp4}
OUTRO="$ICI/${3:-outro-sombre}.mp4"
[ -f "$OUTRO" ] || { echo "outro introuvable : $OUTRO" >&2; exit 1; }

# cadence et taille de la vidéo d'entrée : l'outro s'y plie, pas l'inverse
FPS=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$ENTREE")
TAILLE=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$ENTREE")
L=${TAILLE%x*}; H=${TAILLE#*x}

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
# même cadence, même taille, et une piste muette : sans ça, le collage refuse ou décale le son
ffmpeg -v error -y -i "$OUTRO" -f lavfi -t 30 -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -vf "fps=$FPS,scale=$L:$H" -c:v libx264 -crf 17 -preset medium -pix_fmt yuv420p -c:a aac -shortest "$TMP/outro.mp4"

D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$ENTREE")
# le fondu démarre un quart de seconde avant la fin, et le son s'éteint une demi-seconde avant
DEBUT=$(python3 -c "print(max(0, $D - 0.25))")
SON=$(python3 -c "print(max(0, $D - 0.5))")
# settb : les deux entrées doivent partager la même base de temps, sinon xfade refuse
ffmpeg -v error -y -i "$ENTREE" -i "$TMP/outro.mp4" -filter_complex \
  "[0:v]fps=$FPS,scale=$L:$H,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[a];\
   [1:v]fps=$FPS,scale=$L:$H,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[b];\
   [a][b]xfade=transition=fade:duration=0.25:offset=$DEBUT[v];\
   [0:a]afade=t=out:st=$SON:d=0.5[a0];[a0][1:a]concat=n=2:v=0:a=1[aa]" \
  -map "[v]" -map "[aa]" -c:v libx264 -crf 17 -preset medium -pix_fmt yuv420p -c:a aac "$SORTIE"
echo "OK : $SORTIE"
