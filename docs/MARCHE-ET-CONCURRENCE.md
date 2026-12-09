# Calbasse — Taille de marché et benchmark de la concurrence

*Document de travail. Daté du 9 décembre 2026. Chaque chiffre a sa source ou son calcul écrit en dessous : si tu changes une hypothèse, tu peux refaire le calcul toi-même.*

---

## 1. En une page

| | Chiffre | Ce que ça veut dire |
| --- | --- | --- |
| **Marché total (TAM)** | ~18 millions de personnes | Adultes des villes d'Afrique de l'Ouest francophone qui ont un smartphone |
| **Marché accessible (SAM)** | ~3,6 millions | Ceux qui ont une vraie raison de surveiller ce qu'ils mangent |
| **Objectif réaliste à 3 ans (SOM)** | 40 000 à 110 000 utilisateurs actifs | 1 à 3 % du SAM |
| **Chiffre d'affaires à 3 ans** | 6 à 125 millions FCFA / an | Selon le scénario (voir §4) |
| **Marge par scan** | ~84 % | 1 500 FCFA le lot de 100 scans, 240 FCFA de coût IA |
| **Concurrent direct n°1** | **Nyam (Sénégal)** | Déjà sur les deux stores, gratuit, classé top santé au Sénégal, Bénin, Burkina |

**Le vrai enjeu n'est pas la taille du marché — elle est suffisante.** C'est que 4 à 5 applications visent déjà exactement la même chose que Calbasse, dont une sénégalaise qui a de l'avance. Notre avantage défendable est le paiement en mobile money et le prix en FCFA ; aucun concurrent ne l'a.

---

## 2. Taille de marché — le calcul

### 2.1 Point de départ : la population

Pays visés en priorité (Afrique de l'Ouest francophone) :

| Pays | Population 2026 | Taux d'urbanisation |
| --- | --- | --- |
| Côte d'Ivoire | 32,7 M | ~50 % |
| Mali | 25,2 M | ~47 % |
| Burkina Faso | 24,1 M | ~33 % |
| Sénégal | 18,9 M | ~53 % |
| Guinée | 15,1 M | ~39 % |
| Bénin | 14,8 M | ~48 % |
| Togo | 9,7 M | ~45 % |
| **Total** | **140,5 M** | **~45 % en moyenne** |

*Source : Worldometer 2026 et Atlasocio. Extension possible : Cameroun (~30 M), et la diaspora en France.*

### 2.2 Les trois filtres

```
140,5 M habitants
   × 45 % de citadins                  = 63 M citadins
   × 52 % d'adultes (18 ans et plus)   = 33 M adultes urbains
   × 55 % qui ont un smartphone         = 18 M  ← TAM
```

**Pourquoi ces filtres**

- **Citadins** : Calbasse sert à mesurer des repas achetés ou variés. En zone rurale, l'alimentation est répétitive et le pouvoir d'achat trop faible.
- **Adultes** : part standard de la population adulte en Afrique de l'Ouest (pyramide des âges très jeune).
- **Smartphone** : la GSMA donne **24 % de la population d'Afrique subsaharienne** propriétaire d'un smartphone, et seulement **28 % des Africains** utilisent l'internet mobile sur leur propre appareil. Mais ces chiffres mélangent villes et campagnes. Chez les adultes urbains, le taux est bien plus élevé — j'ai retenu 55 %, ce qui est prudent. **C'est l'hypothèse la plus fragile du calcul** : entre 40 % et 70 %, le TAM va de 13 à 23 millions.

### 2.3 Du TAM au SAM : qui a une raison d'utiliser Calbasse

Trois motifs, mesurables :

| Motif | Chiffre | Source |
| --- | --- | --- |
| **Hypertension** | 32 à 34 % des adultes d'Afrique de l'Ouest | Méta-analyses 2025-2026 (30 études, 10 pays, ~70 000 participants) |
| **Diabète** | ~5 à 6 % (Côte d'Ivoire), largement sous-diagnostiqué | PREVADIA 2017 / IDF Diabetes Atlas |
| **Obésité** | ~8 % en population générale, **12 % chez les femmes** | Étude Bouaké, Côte d'Ivoire |

Ces motifs se recoupent, et tous ceux qui sont malades ne téléchargeront pas une app. À l'inverse, il y a aussi le motif esthétique (perte de poids, sport) qui n'apparaît dans aucune statistique de santé.

**J'ai retenu 20 % du TAM** comme population plausiblement intéressée :

```
18 M × 20 % = 3,6 M  ← SAM
```

### 2.4 Du SAM au SOM : ce que Calbasse peut réellement prendre

Une application de niche sans budget marketing prend **1 à 3 %** de son marché accessible en trois ans.

```
3,6 M × 1 %  =  36 000 utilisateurs actifs   (prudent)
3,6 M × 3 %  = 110 000 utilisateurs actifs   (bon scénario)
```

**Ce n'est pas une petite ambition.** 100 000 utilisateurs actifs en Afrique de l'Ouest francophone sur une app de nutrition, ce serait le leader du marché.

---

## 3. Économie à l'unité : est-ce que ça gagne de l'argent ?

**Coût réel d'un scan : ~2,4 FCFA** (mesuré sur 24 photos, modèle `google/gemini-3.1-flash-lite` via RodiumAI).

| Ce que le client achète | Prix | Coût IA | Marge brute |
| --- | --- | --- | --- |
| Lot de 30 scans | 600 FCFA | 72 FCFA | **88 %** |
| Lot de 100 scans | 1 500 FCFA | 240 FCFA | **84 %** |
| Lot de 300 scans | 3 500 FCFA | 720 FCFA | **79 %** |
| Forfait 30 jours (10 scans/jour max) | 1 500 FCFA | 720 FCFA au pire | **52 % au pire** |
| Forfait annuel | 12 000 FCFA | 8 760 FCFA au pire | **27 % au pire** |

À retirer encore : la commission de paiement SasPay (quelques %) et l'hébergement Supabase (quelques milliers de FCFA par mois, fixe).

**Conclusions**
1. **Les lots sont très rentables.** C'est le bon produit à pousser.
2. **Le forfait annuel est le point faible** : un client qui scanne 10 repas par jour pendant un an coûte presque ce qu'il paie. En pratique personne ne fait ça, mais le plafond de 10 scans/jour est ce qui t'empêche de perdre de l'argent — ne le retire jamais.
3. **Les 10 scans offerts coûtent 24 FCFA par inscription.** Pour 100 000 inscriptions : 2,4 M FCFA de coût d'acquisition total. C'est ton budget marketing réel, et il est faible.

---

## 4. Chiffre d'affaires : trois scénarios à 3 ans

Hypothèse de revenu par client payant : **3 000 à 5 000 FCFA par an** (soit deux lots de 100 scans, ou trois mois de forfait).

| Scénario | Utilisateurs actifs | % qui paient | Clients payants | CA annuel |
| --- | --- | --- | --- | --- |
| **Prudent** | 40 000 | 5 % | 2 000 | **6 M FCFA** (~9 000 €) |
| **Médian** | 100 000 | 7 % | 7 000 | **28 M FCFA** (~43 000 €) |
| **Haut** | 250 000 | 10 % | 25 000 | **125 M FCFA** (~190 000 €) |

**Le taux de conversion (5 à 10 %) est le chiffre à surveiller en premier.** C'est le seul des trois que tu peux mesurer dès les 100 premiers utilisateurs, et c'est celui qui fait tout basculer. 3 % au lieu de 7 % divise le CA par deux.

---

## 5. Benchmark de la concurrence

### 5.1 Les concurrents directs — plats africains

| Application | Origine | Plateformes | Prix | Statut | Menace |
| --- | --- | --- | --- | --- | --- |
| **Nyam : Calories & Nutrition** | **Sénégal** | **Android + iOS** | **Gratuit** | **Actif, classé top santé gratuit au Sénégal (22e), Bénin, Burkina, Congo, France** | 🔴 **Élevée** |
| **AfriCal** | ? (App Store US) | iOS seulement | Non communiqué | Actif | 🟠 Moyenne |
| **AfroCal** | Nestamedia Studios | iOS seulement | Gratuit en beta | Beta, 100-112 plats | 🟠 Moyenne |
| **AfroCalorie** | ? | Web, stores « bientôt » | Gratuit | Très petit : 87 scans par 13 personnes en 30 jours | 🟢 Faible |
| **AfriNutri** | DAH Projects | Code source ouvert | — | Projet, pas un produit | 🟢 Faible |
| **african-food-calories** | Backaad | Code ouvert, hors ligne | — | Licence non commerciale, données FAO WAFCT 2019 | 🟢 Faible |
| **PushNcare** | Cameroun (Gilbert Mbeh) | Plateforme santé | — | Plus large que la nutrition seule | 🟢 Faible |

**Ce qu'il faut retenir : Nyam est le seul vrai concurrent.** Sénégalais, sur les deux stores, gratuit, déjà classé dans les top santé de plusieurs pays francophones, et il met en avant exactement notre argument — « les plats africains que les apps classiques ignorent ».

Les autres sont soit **iOS seulement** — donc hors marché, l'iPhone est marginal en Afrique de l'Ouest — soit des projets de code sans produit fini.

### 5.2 Les concurrents mondiaux

| Application | Utilisateurs | Prix | Pourquoi ils ne nous bloquent pas |
| --- | --- | --- | --- |
| **MyFitnessPal** | 280 M (2026) | Abonnement en $ / € | Aucun plat ouest-africain, paiement par carte |
| **Cal AI** | 15 M+ téléchargements, 30 à 50 M$ de CA annuel. **Racheté par MyFitnessPal en mars 2026** | 2,49 à 9,99 $/mois | Même chose : plats occidentaux, carte bancaire |
| **Yazio, Foodvisor, Yuka, Lose It** | Millions | Abonnement en € | Base de données européenne |

**Le rachat de Cal AI par MyFitnessPal est un signal fort** : le scan de repas par photo est désormais une fonctionnalité standard, validée, qui rapporte des dizaines de millions de dollars. Ce n'est plus une idée à prouver. Mais ça veut aussi dire que la fonctionnalité seule n'est plus un avantage — ce qui compte maintenant, c'est **pour qui** on la fait.

### 5.3 Notre position

**Ce que Calbasse a et que personne n'a**

1. **Le paiement en mobile money (SasPay).** Tous les autres passent par l'App Store, le Play Store ou la carte bancaire. La majorité de nos clients n'a pas de carte. **C'est notre avantage le plus solide, et le plus difficile à copier pour un concurrent étranger.**
2. **Le prix en FCFA, au scan.** 600 FCFA pour 30 scans, sans abonnement obligatoire. Les concurrents mondiaux demandent 6 000 FCFA par mois.
3. **Android + site web (PWA).** Les concurrents directs les plus avancés sont iOS seulement.
4. **Tout en français**, et les plats sont nommés comme chez nous.

**Nos faiblesses, à dire franchement**

1. **Nyam a de l'avance en téléchargements**, et il est gratuit.
2. **Nous faisons payer, eux non.** C'est courageux mais c'est un frein à l'installation. Les 10 scans offerts doivent donc convaincre vite.
3. **Nous ne sommes pas encore sur le Play Store** — seulement APK et site web. C'est le plus gros frein à la croissance aujourd'hui.
4. **La qualité de la base de plats** est notre argument principal, mais le client ne peut pas la vérifier avant d'avoir scanné. Il faut la montrer, pas la promettre.

---

## 6. Les trois choses à faire maintenant

1. **Publier sur le Play Store.** Tant que Calbasse s'installe par fichier APK, on ne jouera jamais dans la même cour que Nyam. C'est la priorité absolue.
2. **Installer Nyam et le tester sur 20 plats ouest-africains**, à côté de Calbasse. Si nos valeurs sont meilleures, c'est notre argument commercial n°1 et il faut le montrer en vidéo. Si elles ne le sont pas, il faut le savoir maintenant.
3. **Mesurer le taux de conversion sur les 100 premiers utilisateurs.** Combien, parmi ceux qui épuisent leurs 10 scans offerts, achètent un lot ? Ce seul chiffre vaut mieux que tout ce document.

---

## 7. Ce que ce document ne sait pas

Pour être honnête sur les limites :

- **Pas de chiffre officiel de pénétration du smartphone en ville** en Afrique de l'Ouest francophone. Les 55 % sont une estimation, et c'est l'hypothèse qui porte tout le calcul.
- **Aucune donnée de téléchargement ni de revenu** sur Nyam, AfriCal, AfroCal. On sait qu'ils existent et qu'ils sont classés ; on ne sait pas s'ils gagnent de l'argent.
- **Pas d'enquête nationale récente** sur le diabète et l'hypertension au Sénégal, au Mali ou au Burkina. Les chiffres viennent de méta-analyses régionales.
- **Les prix des concurrents directs ne sont pas publics** — ils sont tous gratuits ou en beta pour l'instant. Ça peut changer, et ça changera.

Ce qui manquerait pour aller plus loin : les rapports **GSMA Mobile Economy Sub-Saharan Africa 2026** (données smartphone par pays) et les enquêtes **STEPS de l'OMS** par pays.

---

## Sources

**Population et équipement**
- [Worldometer — Population Afrique de l'Ouest 2026](https://www.worldometers.info/fr/population-mondiale/afrique-de-l-ouest-population/)
- [Worldometer — Population Côte d'Ivoire 2026](https://www.worldometers.info/fr/population-mondiale/cote-d-ivoire-population/)
- [Atlasocio — Taux d'urbanisation en Afrique](https://atlasocio.com/classements/demographie/urbanisation/classement-etats-par-taux-urbanisation-afrique.php)
- [Agence Ecofin — UEMOA, urbanisation d'ici 2030](https://www.agenceecofin.com/actualites/1403-126680-uemoa-la-cote-divoire-comptera-la-population-la-plus-urbanisee-dici-2030)
- [GSMA — Accelerating Smartphone Adoption in Africa](https://www.gsmaintelligence.com/research/accelerating-smartphone-adoption-in-africa)
- [GSMA — Africa's digital progress, 64 % usage gap](https://www.gsma.com/newsroom/press-release/africas-digital-progress-accelerates-but-64-usage-gap-shows-next-challenge-for-policymakers/)
- [Ecofin — Le smartphone coûte 26 % du revenu mensuel en Afrique subsaharienne](https://www.ecofinagency.com/news-digital/1003-53619-smartphone-costs-equal-26-of-monthly-income-in-sub-saharan-africa-gsma-says)
- [PressAfrik — Afrique de l'Ouest : 30 % d'adoption, 63 % d'écart d'usage](https://www.pressafrik.com/30-d-adoption-mais-63-d-ecart-d-usage-le-grand-paradoxe-de-la-connectivite-en-Afrique-de-l-Ouest_a313289.html)

**Santé**
- [Hypertension in West Africa : systematic review and meta-analysis](https://www.researchgate.net/publication/396059386_Hypertension_in_West_Africa_a_systematic_review_and_meta-analysis_of_prevalence_and_associated_risk_factors)
- [IDF Diabetes Atlas — Côte d'Ivoire](https://diabetesatlas.org/data-by-location/country/cte-divoire/)
- [Maladies métaboliques et habitudes alimentaires à Bouaké](https://www.researchgate.net/publication/415815114_Evolution_of_metabolic_diseases_in_urban_areas_and_dietary_habits_as_risk_factors_in_Bouake_Ivory_Coast)
- [KOACI — Côte d'Ivoire, lutte contre diabète, hypertension et obésité](https://www.koaci.com/index.php/article/2025/09/23/cote-divoire/sante/cote-divoire-maladies-metaboliques-des-producteurs-de-ciment-sassocient-au-gouvernement-pour-intensifier-la-lutte-contre-le-diabete-lhypertension-et-lobesite-a-anyama_190436.html)

**Concurrents**
- [Nyam : Calories & Nutrition — Google Play](https://play.google.com/store/apps/details?id=cloud.nyam.app&hl=en_US)
- [Nyam — classements App Store par pays (IndieTower)](https://indietower.com/apps/ios/6770985805)
- [AfriCal — App Store](https://apps.apple.com/us/app/africal/id6760078954)
- [AfroCal — App Store](https://apps.apple.com/gb/app/afrocal/id6761397974)
- [AfroCalorie](https://afrocalorie.com/)
- [AfriNutri — code source](https://github.com/DAH-Projects-and-Innovations/afrinutri)
- [african-food-calories — code source](https://github.com/Backaad/african-food-calories)
- [PushNcare — Gilbert Mbeh, IA nutrition africaine](https://startupmedias.africa/articles/gilbert-mbeh-ia-nutrition-afrique)

**Concurrents mondiaux**
- [CNBC — Cal AI, comment un PDG adolescent a construit son app](https://www.cnbc.com/make-it/2025/09/06/cal-ai-how-a-teenage-ceo-built-a-fast-growing-calorie-tracking-app.html)
- [Cal AI — ARR et rachat par MyFitnessPal](https://clinkbill.com/arr-leaderboard/calai)
- [Cal AI — tarifs 2026](https://www.eesel.ai/blog/cal-ai-pricing)
- [MyFitnessPal — Wikipedia](https://en.wikipedia.org/wiki/MyFitnessPal)
