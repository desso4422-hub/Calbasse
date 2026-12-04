# Démonstration « colis tombé du camion → plat → scan » : les prompts Google Flow

Reprise du format où un camion trop chargé perd un carton sous un pont, et où un passant
l'ouvre sur le trottoir. Ici le carton contient un plat, et le passant lance le scan.

Le montage est celui des autres démonstrations (`marketing/demo/`) : l'écran vert du téléphone
est remplacé par l'enregistrement d'écran de Calbasse. Le code ne change pas — il cherche le
vert image par image, et les plans qui n'en contiennent pas passent tels quels.

## Ce qui rend ce format efficace

Dans la vidéo de référence, rien n'est expliqué pendant huit secondes. Un camion passe, un
carton tombe, il reste là, une main l'ouvre. On regarde jusqu'au bout parce qu'on veut savoir
ce qu'il y a dedans.

Pour nous, le contenu du carton est le plat, et la question « qu'est-ce qu'il y a dedans ? »
est exactement celle à laquelle Calbasse répond. Le gag et la promesse disent la même chose.

## Deux plans, pas un

La scène complète — le camion, la chute, le passant, l'ouverture, le plat, le téléphone — ne
tient pas en huit secondes. La vidéo de référence met déjà huit secondes rien que pour le
camion et l'ouverture, et elle n'a pas de scan à montrer.

On génère donc **deux plans**, et le montage les recolle. Le premier n'a aucun écran vert : il
ne sert qu'à faire tomber le carton.

## Plan 1 — le camion et la chute

À générer **sans photo de plat**, le plat n'apparaît pas dans ce plan.

```
Vidéo verticale 9:16, rendu photo de téléphone, lumière du jour.

Depuis une passerelle piétonne au-dessus d'une route à quatre voies, en Afrique de l'Ouest.
Au premier plan, le garde-corps métallique de la passerelle et son trottoir en béton.

CAMÉRA : tenue à la main, filmée par quelqu'un debout sur la passerelle, penché vers la route.
Le cadre bouge légèrement, comme une vidéo prise sur le vif.

SECONDE 0 À 2 : un camion plateau arrive sur la route, chargé d'une pile de cartons bruns
beaucoup trop haute, qui dépasse largement la cabine et frôle le dessous de la passerelle.

SECONDE 2 À 4 : la pile accroche la passerelle. Plusieurs cartons basculent et tombent. La
caméra les suit maladroitement, perd le camion de vue.

SECONDE 4 À 6 : un carton brun fermé retombe sur le trottoir de la passerelle, juste devant la
caméra, rebondit une fois et s'immobilise, rabats vers le haut, entièrement dans le cadre.

SECONDE 6 À 8 : le carton reste immobile au sol. La caméra s'approche d'un pas.

Les cartons sont des cartons de livraison ordinaires, bruns, sans aucune inscription ni logo.

Son : la route, le moteur du camion, le choc des cartons qui tombent.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

## Plan 2 — le passant, le plat, le scan

À générer **avec la photo du plat**, recadrée verticale 9:16.

Le raccord tient si le décor, la lumière et la hauteur de caméra ressemblent à la fin du plan 1.
Le plus sûr : extraire la dernière image du plan 1 et la donner à Flow comme première image,
avec la photo du plat.

```
À partir de cette photo de plat.

Vidéo verticale 9:16, rendu photo de téléphone, lumière du jour.

Un carton brun fermé est posé sur le trottoir en béton d'une passerelle piétonne, au-dessus
d'une route. Vue en plongée, caméra tenue à la main, le cadre bouge légèrement.

SECONDE 0 À 2 : les deux mains d'un passant noir africain entrent par le bas du cadre,
décollent les rabats du carton et les ouvrent en grand vers les côtés.

SECONDE 2 À 3 : à l'intérieur du carton, l'assiette du plat, intacte. Les mains la saisissent,
la sortent et la posent sur le béton à côté du carton, bien au centre du cadre.

SECONDE 3 À 8 : une main du même passant entre par le bas de l'image en tenant un téléphone
bien vertical, l'amène au-dessus de l'assiette et l'y maintient jusqu'à la fin, avec les
légers tremblements naturels d'une main qui tient un téléphone.

Le téléphone reste vertical et droit, centré, son écran entièrement visible dans le cadre.
L'écran est un rectangle vert vif uni et mat, sans rien dessus : ni interface, ni texte, ni
reflet, ni éclat de lumière.

Le carton est brun, sans aucune inscription ni logo.

Son : la route en fond, le bruit du carton qu'on ouvre.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

## Si Veo s'égare

| Ce qui arrive | Ce qu'on ajoute |
| --- | --- |
| Le camion n'a pas de pile de cartons | « La pile de cartons sur le camion est deux fois plus haute que la cabine. » |
| Rien ne tombe | « Au contact de la passerelle, la pile s'effondre et les cartons tombent sur la route et le trottoir. » |
| Le carton tombe hors du cadre | « Le carton atterrit exactement devant la caméra, entièrement visible dans le cadre. » |
| Le plat apparaît sans le carton | « L'assiette est à l'intérieur du carton et n'est visible qu'une fois les rabats ouverts. » |
| Le téléphone arrive trop tard | « Le téléphone est déjà dans le cadre dès la quatrième seconde. » |
| Le passant regarde la caméra | « Le passant ne regarde jamais la caméra, on ne voit que ses mains. » |
| Une inscription sur le carton | « Le carton est entièrement lisse et brun, sans étiquette, sans ruban adhésif imprimé. » |

Pour tout le reste — téléphone à l'horizontale, interface sur l'écran vert, tremblement trop
sage — les remèdes de `ugc-demo-plat.md` s'appliquent à l'identique.

## Au montage

Les deux plans sont collés bout à bout avant de passer dans `incruster.py` :

```bash
ffmpeg -i plan1.mp4 -i plan2.mp4 -filter_complex \
  "[0:v][0:a][1:v][1:a]concat=n=2:v=1:a=1[v][a]" -map "[v]" -map "[a]" flow-carton.mp4
```

Le reste ne change pas : `flow-carton.mp4` devient le champ `flow` de la configuration, et le
montage trouve l'écran vert là où il se trouve.
