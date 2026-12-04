# Démonstration « colis → plat → scan » : le prompt Google Flow

Une variante de `ugc-demo-plat.md`, sur le modèle des vidéos où un carton tombe du ciel et où
une main l'ouvre devant la caméra. Ici le carton contient le plat, et le scan part aussitôt.

Le montage est le même que pour les autres démonstrations (`marketing/demo/`) : l'écran vert du
téléphone est remplacé par l'enregistrement d'écran de Calbasse. Le code n'a pas besoin d'être
changé — il cherche le vert image par image, et les premières secondes n'en contiennent
simplement pas.

## Ce qui rend ce format efficace

Dans la vidéo de référence, rien n'est expliqué pendant huit secondes. On voit un carton tomber,
rouler, s'immobiliser, puis une main l'ouvre. On regarde jusqu'au bout parce qu'on veut savoir ce
qu'il y a dedans. C'est la curiosité qui retient, pas le produit.

Pour nous, le contenu du carton est le plat, et la question « qu'est-ce qu'il y a dedans ? » est
exactement celle à laquelle Calbasse répond. Le gag et la promesse disent la même chose.

## Avant de générer

Recadre la photo du plat en **vertical 9:16**, assiette au centre, table vide autour, comme pour
les autres démonstrations.

## Le prompt, à coller avec la photo

```
À partir de cette photo de plat.

Vue en plongée sur une table en bois, lumière du jour, rendu photo de téléphone.

CAMÉRA : tenue à la main, pas sur pied. Le cadre respire légèrement, avec deux ou trois
micro-secousses, comme quelqu'un qui filme avec son téléphone. Le cadrage reste le même du
début à la fin : pas de panoramique, pas de zoom.

SECONDE 0 À 1 : la table en bois est vide. Un carton brun fermé tombe d'en haut, entre dans le
cadre par le haut, rebondit une fois sur la table et s'immobilise au centre, bien à plat,
rabats vers le haut. La caméra sursaute très légèrement au moment de l'impact.

SECONDE 1 À 3 : les deux mains d'une personne noire africaine entrent par le bas du cadre,
décollent les rabats du carton et les ouvrent en grand vers les côtés.

SECONDE 3 À 4 : à l'intérieur du carton, l'assiette du plat. Les mains la saisissent, la
sortent du carton et la posent au centre de la table, devant le carton. Le carton ouvert et
vide reste visible en haut du cadre.

SECONDE 4 À 8 : une main de la même personne entre par le bas de l'image en tenant un téléphone
bien vertical, l'amène au-dessus de l'assiette et l'y maintient jusqu'à la fin, avec les légers
tremblements naturels d'une main qui tient un téléphone.

Le téléphone reste vertical et droit, centré, son écran entièrement visible dans le cadre.
L'écran est un rectangle vert vif uni et mat, sans rien dessus : ni interface, ni texte, ni
reflet, ni éclat de lumière.

Le carton est un carton de livraison ordinaire, brun, sans aucune inscription ni logo.

Son : l'impact sourd du carton sur la table, le bruit du carton qu'on ouvre, puis une pièce
calme.

Pas de texte à l'image, pas de sous-titres, pas de logo.
```

## Huit secondes, c'est court

Cinq moments à tenir dans un seul plan : la chute, l'ouverture, la découverte, la sortie du
plat, l'arrivée du téléphone. Veo y arrive, mais pas à tous les coups — le plus souvent il
escamote l'un des cinq, ou arrive au téléphone trop tard pour qu'il reste de quoi montrer
l'écran.

Regénère deux ou trois fois avant de changer le prompt. Si ça résiste, coupe en deux :

**Premier plan** — la table vide, le carton qui tombe, les mains qui l'ouvrent, le plat sorti et
posé au centre. On s'arrête là.

**Second plan** — les démonstrations déjà faites, telles quelles. Les onze commencent toutes par
le plat posé sur la table.

Le raccord tient si les deux plans partagent la table, la lumière et le cadrage. Pour s'en
assurer, génère le premier plan à partir d'une image extraite de la démonstration existante
plutôt qu'à partir de la photo du plat.

## Si Veo s'égare

| Ce qui arrive | Ce qu'on ajoute |
| --- | --- |
| Le carton n'apparaît qu'ouvert | « La première image montre la table vide. Le carton entre dans le cadre en tombant. » |
| Le carton tombe hors du cadre | « Le carton s'immobilise exactement au centre du cadre, entièrement visible. » |
| Les mains ouvrent le carton trop lentement | « Les rabats sont ouverts d'un seul geste rapide, en moins d'une seconde. » |
| Le plat apparaît sans le carton | « L'assiette est à l'intérieur du carton et n'est visible qu'une fois les rabats ouverts. » |
| Le téléphone n'arrive jamais | Couper en deux plans, voir plus haut. |
| Une inscription sur le carton | « Le carton est entièrement lisse et brun, sans étiquette, sans ruban adhésif imprimé. » |

Pour tout le reste — téléphone à l'horizontale, interface sur l'écran vert, tremblement trop
sage — les remèdes de `ugc-demo-plat.md` s'appliquent à l'identique.
