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

On génère donc **deux plans**, chacun à partir d'une image de départ, et le montage les recolle.
Le premier n'a aucun écran vert : il ne sert qu'à faire tomber le carton.

## Partir d'une image, et écrire le mouvement seulement

Quand on donne une image de départ à Flow, le décor est déjà décidé : le redécrire dans le
prompt ne sert à rien, et le plus souvent Veo s'en écarte pour satisfaire le texte. On ne décrit
donc que **ce qui bouge**, seconde par seconde.

Les deux images de départ :

- **Plan 1** : une capture de la vidéo de référence — la vue depuis la passerelle, la route,
  le camion qui approche.
- **Plan 2** : la **dernière image du plan 1 généré**, celle où le carton est immobile au sol.
  C'est elle qui rend le raccord invisible : même béton, même lumière, même position du carton.

## Plan 1 — le camion et la chute

Image de départ : la capture de la référence. **Sans la photo du plat.**

```
À partir de cette image, continuer le mouvement. Ne change ni le décor, ni le cadrage, ni la
lumière : tout est déjà dans l'image.

CAMÉRA : tenue à la main par une personne noire africaine debout sur la passerelle. Le cadre
bouge légèrement.

Si des mains apparaissent en bas du cadre, posées sur le garde-corps, ce sont celles de cette
personne : des mains noires, à la peau foncée. Aucune main à peau claire n'apparaît dans le
plan.

SECONDE 0 À 2 : le camion avance vers le pont, sa pile de cartons dépasse la hauteur du pont.

SECONDE 2 À 3 : la pile heurte le pont. Les cartons du dessus sont arrachés et projetés en
l'air. La caméra sursaute et les suit maladroitement.

SECONDE 3 À 5 : un carton brun fermé retombe en tournoyant vers la caméra, passe par-dessus le
garde-corps et disparaît du cadre par le bas.

SECONDE 5 À 8 : la caméra bascule vers le bas et découvre le carton immobile sur le trottoir
en béton de la passerelle, juste devant elle, rabats vers le haut, entièrement dans le cadre.
Le carton ne bouge plus. Le plan se termine sur lui, bien net.

Son : la route, le choc des cartons contre le pont.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

La dernière seconde compte autant que la chute : c'est elle qui fournit l'image de départ du
plan 2. Si le carton n'y est pas net, entier et immobile, le plan est à refaire.

## Plan 2 — le passant, le plat, le scan

Image de départ : la dernière image du plan 1. **Plus la photo du plat**, en image de référence.

```
À partir de cette image, continuer le mouvement. Le carton et le décor sont déjà dans l'image,
ne les change pas.

CAMÉRA : tenue à la main, en plongée sur le carton, le cadre bouge légèrement.

SECONDE 0 À 2 : les deux mains d'un passant noir africain entrent par le bas du cadre,
décollent les rabats du carton et les ouvrent en grand vers les côtés.

SECONDE 2 À 3 : à l'intérieur du carton, l'assiette du plat de la photo de référence, intacte.
Les mains la saisissent, la sortent et la posent sur le béton à côté du carton, au centre du
cadre.

SECONDE 3 À 8 : une main du même passant entre par le bas de l'image en tenant un téléphone
bien vertical, l'amène au-dessus de l'assiette et l'y maintient jusqu'à la fin, avec les
légers tremblements naturels d'une main qui tient un téléphone.

Le téléphone reste vertical et droit, centré, son écran entièrement visible dans le cadre.
L'écran est un rectangle vert vif uni et mat, sans rien dessus : ni interface, ni texte, ni
reflet, ni éclat de lumière.

On ne voit jamais le visage du passant, seulement ses mains.

Son : la route en fond, le bruit du carton qu'on ouvre.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

## Si Veo s'égare

| Ce qui arrive | Ce qu'on ajoute |
| --- | --- |
| Le camion ralentit ou s'arrête | « Le camion garde sa vitesse, il ne freine pas. » |
| Rien ne tombe | « Au contact du pont, les cartons du dessus sont arrachés et projetés en l'air. » |
| Le carton tombe hors du cadre | « Le carton atterrit exactement devant la caméra, entièrement visible dans le cadre. » |
| Le plan 1 ne finit pas sur le carton | « Les deux dernières secondes ne montrent que le carton immobile au sol, net et entier. » |
| Flow réinvente le décor | Retirer toute description de décor du prompt : l'image de départ suffit. |
| Les mains sont blanches | « Les mains visibles sont noires, à la peau foncée. Aucune main à peau claire n'apparaît. » |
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

Flow rend parfois en 720 × 1280. Le montage agrandit alors l'image à 1080 × 1920, ce qui coûte
un peu de netteté. Quand l'option existe, générer directement en 1080.
