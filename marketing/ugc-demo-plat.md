# Démonstration « plat → scan » : le prompt Google Flow

Une vidéo de 7 à 8 secondes où une main tient un téléphone au-dessus d'un plat, écran vert.
L'écran de Calbasse est incrusté ensuite, au montage (`marketing/demo/`).

## Avant de générer

Recadre la photo du plat en **vertical 9:16**, assiette au centre, table vide autour. Sans ça,
Veo invente ce qui manque en haut et en bas du cadre : une deuxième assiette, un couvert, un verre.

## Le prompt, à coller avec la photo

```
À partir de cette photo de plat.

Vue en plongée sur une table en bois, lumière du jour, rendu photo de téléphone.

CAMÉRA : tenue à la main, pas sur pied. Le cadre respire légèrement, avec de très petites
dérives et deux ou trois micro-secousses, comme quelqu'un qui filme avec son téléphone. Le
cadrage reste globalement le même du début à la fin : pas de panoramique, pas de zoom,
l'assiette ne sort jamais du cadre.

DÉBUT : la table est vide, on ne voit que le bois. Rien dessus.

Puis la main d'une personne noire africaine entre par le côté droit du cadre en poussant
l'assiette du plat, la fait glisser jusqu'au centre du cadre, la lâche et ressort.

Aussitôt après, une main de la même personne entre par le bas de l'image en tenant un
téléphone bien vertical, l'amène au-dessus de l'assiette et l'y maintient jusqu'à la fin,
avec les légers tremblements naturels d'une main qui tient un téléphone.

Le téléphone reste vertical et droit, centré, son écran entièrement visible dans le cadre.
L'écran est un rectangle vert vif uni et mat, sans rien dessus : ni interface, ni texte, ni
reflet, ni éclat de lumière.

Une seule assiette sur la table, rien d'autre. Elle n'apparaît que quand la main la pousse.

Son : une pièce calme, un très léger bruit d'ambiance de cuisine.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

## Si Veo s'égare

| Ce qui arrive | Ce qu'on ajoute |
| --- | --- |
| Le téléphone bascule à l'horizontale | « Le téléphone est tenu comme posé sur un support invisible, parfaitement vertical. » |
| Une interface apparaît sur l'écran | « L'écran est éteint et recouvert d'un autocollant vert uni. » |
| Le téléphone arrive trop tard | « Le téléphone est déjà dans le cadre dès la deuxième seconde. » |
| La génération audio échoue | Supprimer la ligne « Son : … » : l'audio sera remplacé au montage. |
| Le mouvement est trop sage | Le montage peut l'ajouter : voir `tremblement` dans `demo/config.json`. |
| L'assiette est là dès la première image | « La première seconde montre uniquement la table en bois, parfaitement vide. » |

## Le tremblement, mesuré sur la référence

La publicité de Cal AI qui sert de modèle bouge très peu, mais elle bouge : environ 20 pixels
de balayage sur une image de 1080 de large, plus deux ou trois petites secousses. C'est ce
réglage que reproduit `tremblement` dans la configuration du montage, quand le plan de Veo
est trop figé.
