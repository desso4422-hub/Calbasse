// FICHIER GÉNÉRÉ : ne pas modifier ici.
// Source : src/lib/aliments.ts. Pour le mettre à jour : npm run sync:supabase

/**
 * Base d'aliments de Calbasse.
 *
 * ⚠️ VALEURS D'ILLUSTRATION. Toutes les calories, protéines, glucides, lipides et
 * grammes ci-dessous sont des exemples, cohérents avec les maquettes. Avant tout test
 * utilisateur, il faut les remplacer par une base sourcée (FAO/INFOODS, tables
 * ouest-africaines WAFCT) validée par un nutritionniste.
 *
 * Valeurs pour 100 g d'aliment prêt à manger (cuit), huile de cuisson habituelle comprise.
 */

export type Categorie = 'cereales' | 'sauces' | 'viandes' | 'autres' | 'monde' | 'laitiers' | 'sucre' | 'fruits';

export type Source = 'FAO/INFOODS' | 'estime';

export type Aliment = {
  id: string;
  nom: string;
  categorie: Categorie;
  /** Pour 100 g */
  kcal: number;
  prot: number;
  gluc: number;
  lip: number;
  /** Mesure habituelle, ex. « 1 louche » */
  unite: string;
  /** Poids de la mesure habituelle, en grammes */
  uniteG: number;
  /** Précision affichée après l'unité, ex. « (sec) » */
  uniteNote?: string;
  source: Source;
  /** false pour les aliments comptés à la pièce (cuisse, poisson, œuf) : la taille de portion ne les change pas */
  suitPortion: boolean;
  /** Couleurs de la pastille (maquette Plats) */
  couleur: string;
  contour: string;
  /** Noms locaux et variantes : recherche, indice du scanner, et vocabulaire du modèle de vision */
  synonymes: string[];
  /**
   * À quoi l'aliment ressemble dans l'assiette, et avec quoi on le confond.
   * Envoyé au modèle de vision : c'est ce qui lui permet de distinguer attiéké et couscous,
   * akassa et pâte blanche, sauce graine et sauce tomate…
   */
  description: string;
  /**
   * Fiche courte : aliment hors Afrique de l'Ouest, décrit en une ligne.
   * Le paragraphe « Aspect » est réservé aux plats locaux, qui se confondent entre eux
   * et que le modèle connaît mal. Sans ça le prompt doublerait de taille à chaque scan.
   */
  bref?: boolean;
};

export const VALEURS_ILLUSTRATIVES = true;

export const categories: { id: Categorie | 'tous'; nom: string }[] = [
  { id: 'tous', nom: 'Tous' },
  { id: 'cereales', nom: 'Pâtes et céréales' },
  { id: 'sauces', nom: 'Sauces' },
  { id: 'viandes', nom: 'Viandes et poissons' },
  { id: 'autres', nom: 'Œufs, haricots et autres' },
  { id: 'monde', nom: 'Plats du monde' },
  { id: 'laitiers', nom: 'Laitages' },
  { id: 'sucre', nom: 'Sucré et boissons' },
  { id: 'fruits', nom: 'Fruits et boissons' },
];

type Macros = [kcal: number, prot: number, gluc: number, lip: number];

function al(
  id: string,
  nom: string,
  categorie: Categorie,
  [kcal, prot, gluc, lip]: Macros,
  unite: string,
  uniteG: number,
  source: Source,
  suitPortion: boolean,
  [couleur, contour]: [string, string],
  synonymes: string[],
  description: string,
  uniteNote?: string,
): Aliment {
  return { id, nom, categorie, kcal, prot, gluc, lip, unite, uniteG, uniteNote, source, suitPortion, couleur, contour, synonymes, description };
}

/** Aliment hors Afrique de l'Ouest : fiche courte, une seule ligne envoyée au modèle. */
function am(
  id: string,
  nom: string,
  categorie: Categorie,
  macros: Macros,
  unite: string,
  uniteG: number,
  suitPortion: boolean,
  couleurs: [string, string],
  synonymes: string[],
  description = '',
): Aliment {
  return { ...al(id, nom, categorie, macros, unite, uniteG, E, suitPortion, couleurs, synonymes, description), bref: true };
}

const F = 'FAO/INFOODS' as const;
const E = 'estime' as const;

export const aliments: Aliment[] = [
  // ——— Pâtes, céréales, tubercules ———
  al('attieke', 'Attiéké', 'cereales', [150, 1, 35, 0.3], '1 louche', 120, F, true, ['#F1E3B8', '#E3CF94'], ['attieke', 'atieke', 'garba', 'acheke'],
    "Semoule de manioc fermentée cuite à la vapeur : petits grains blanc cassé à jaune pâle, légèrement collants, en tas aéré. Grains plus irréguliers et plus mats que le couscous de blé ; plus gros, humides et cuits que le gari (sec, fin, crème)."),
  al('akassa', 'Akassa', 'cereales', [100, 2, 22, 0.5], '1 boule', 150, F, true, ['#E9DCC6', '#D2C1A3'], ['akassa', 'agidi', 'eko', 'akasan'],
    "Pâte de maïs fermentée blanche, lisse, ferme, souvent servie emballée ou moulée en pavé/boule dans une feuille. Plus blanche, plus lisse et plus gélifiée que la pâte blanche (owo) ; l'ablo est en petits pains spongieux."),
  al('pate-rouge', 'Pâte rouge', 'cereales', [110, 2, 22, 1.5], '1 boule', 200, F, true, ['#C9532B', '#A7411D'], ['pate rouge', 'amiwo', 'amiwô', 'djinkoumé', 'djenkoume'],
    "Pâte de maïs cuite dans un bouillon de tomate et d'huile : boule ou dôme ORANGE-ROUGE (couleur de sauce tomate), lisse et brillante, souvent avec poulet ou poisson frit. À ne pas confondre avec l'eba, qui est JAUNE vif et granuleux, ni avec le riz au gras (grains visibles)."),
  al('pate-blanche', 'Pâte blanche (maïs)', 'cereales', [105, 2, 23, 0.6], '1 boule', 200, E, true, ['#F4EEDC', '#DCD2B6'], ['pate', 'pâte', 'owo', 'wo', 'ugali', 'sadza', 'nshima'],
    "Pâte épaisse de farine de maïs : boule ou galette blanc crème, MATE, à la surface légèrement irrégulière, qu'on découpe à la main, servie surtout avec sauce gombo, sauce légumes ou sauce arachide au Bénin et au Togo. Plus mate et plus friable que l'igname pilée (lisse et brillante) ou l'akassa."),
  al('to-mil', 'Tô (mil ou sorgho)', 'cereales', [110, 3, 23, 1], '1 boule', 250, E, true, ['#C9B48C', '#A9946C'], ['to', 'tô', 'toh', 'tuo zaafi', 'tz', 'tô de mil'],
    "Pâte de mil, de sorgho ou de maïs du Sahel : boule beige, grise ou brun clair, plus terne que la pâte de maïs blanche, servie avec une sauce gluante (gombo, feuilles, baobab)."),
  al('igname-pilee', 'Igname pilée', 'cereales', [120, 2, 28, 0.2], '1 boule', 200, F, true, ['#EFE0B8', '#DCC892'], ['igname pilee', 'agoun', 'pounded yam', 'iyan', 'foutou igname'],
    "Igname bouillie puis pilée : boule ou forme allongée BLANC PUR à ivoire, très lisse, élastique et légèrement brillante, sans grain, souvent posée à côté d'une sauce feuilles (efo riro), egusi ou sauce graine. C'est la pâte blanche la plus courante avec ces sauces ; le foufou de manioc est plus gris et collant, la pâte de maïs plus mate et crème."),
  al('foutou-banane', 'Foutou banane', 'cereales', [150, 1.2, 36, 0.3], '1 boule', 250, E, true, ['#E9C46A', '#CFA94B'], ['foutou banane', 'foutou', 'foufou banane', 'fufu plantain'],
    "Banane plantain (parfois avec manioc) pilée : boule lisse JAUNE PÂLE à orangée, compacte et collante, sans grain, servie avec sauce graine ou sauce arachide en Côte d'Ivoire. L'eba est plus jaune vif et granuleux."),
  al('telibo', 'Télibo / amala', 'cereales', [120, 1.5, 28, 0.3], '1 boule', 250, E, true, ['#6E5A4E', '#54443A'], ['telibo', 'télibo', 'amala', 'lafun', 'pate noire', 'pâte noire', 'pate de cossette', 'kokonte', 'konkonte'],
    "Pâte de cossettes d'igname (ou de manioc) séchées : boule lisse brun gris à presque noire, brillante, très différente des pâtes blanches. Servie avec sauce feuilles (ewedu), gbegiri ou sauce tomate et viandes."),
  al('foufou', 'Foufou (manioc)', 'cereales', [160, 1.5, 38, 0.3], '1 boule', 200, E, true, ['#F6F0E2', '#DED3BA'], ['foufou', 'fufu', 'water fufu', 'kpokpo', 'chikwangue'],
    "Pâte de manioc fermentée : boule blanc GRISÂTRE, un peu translucide et collante, odeur de fermentation. Plus grise et plus terne que l'igname pilée, qui est d'un blanc pur et brillant."),
  al('placali', 'Placali', 'cereales', [120, 0.5, 29, 0.2], '1 boule', 250, E, true, ['#EDE8DA', '#CFC7B0'], ['placali', 'placaly'],
    "Pâte de manioc fermentée ivoirienne, très lisse, élastique et luisante, blanc gris, servie dans une assiette creuse avec sauce claire, kopè ou gombo."),
  al('eba', 'Eba (gari cuit)', 'cereales', [160, 1, 38, 0.3], '1 boule', 200, E, true, ['#EAD39A', '#CDB570'], ['eba', 'gari cuit', 'piron', 'piron blanc'],
    "Gari mélangé à l'eau chaude : boule ou rouleau JAUNE vif (gari jaune à l'huile rouge) ou blanc cassé, surface finement GRANULEUSE ou sablée, parfois découpé en tranches ou en boules par 2 ou 3. Servi avec egusi, sauce gombo, sauce feuilles ou viande. Appelé piron au Bénin et au Togo. Plus jaune et plus granuleux que l'igname pilée ou la pâte blanche ; la pâte rouge est orange-rouge et lisse ; le piron rouge, cuit dans la sauce tomate, est orange."),
  al('piron-rouge', 'Piron rouge', 'cereales', [190, 1.5, 35, 5], '1 boule', 150, E, true, ['#E8A04A', '#C98330'], ['piron rouge', 'gari rouge', 'gari à la sauce', 'eba rouge'],
    "Gari cuit dans une sauce tomate à l'huile rouge (Bénin, Togo) : boules ou dômes ORANGE à jaune-orangé, surface GRANULEUSE et sablée, souvent servis par 2 ou 3 avec viande de chèvre ou de mouton grillée, oignons, tomate et piment. Plus orange et plus gras que l'eba simple ; la pâte rouge (amiwo) est lisse, sans grains."),
  al('banku', 'Banku', 'cereales', [120, 2, 26, 1], '1 boule', 200, E, true, ['#EFE7D2', '#D6CBAE'], ['banku', 'akple', 'akplé'],
    "Pâte fermentée de maïs et manioc : boule blanc cassé lisse, un peu collante, souvent avec sauce gombo, piment et poisson."),
  al('kenkey', 'Kenkey', 'cereales', [130, 2.5, 28, 1], '1 boule', 200, E, true, ['#E4D7B6', '#C3B38A'], ['kenkey', 'dokounou', 'dokunu', 'komi'],
    "Pâte de maïs fermentée cuite dans des feuilles (maïs ou bananier) : boule ou cylindre ferme, beige, surface marquée par la feuille, souvent servie avec poisson frit et piment."),
  al('ablo', 'Ablo', 'cereales', [200, 4, 42, 1], '3 pièces', 150, E, true, ['#F7F1E1', '#DED4B9'], ['ablo', 'abolo'],
    "Petits pains de maïs (ou riz) cuits à la vapeur, ronds, blancs, spongieux et légèrement sucrés, servis par 3 à 6 avec poisson frit et sauce tomate-piment."),
  al('gari', 'Gari', 'cereales', [360, 1, 85, 0.5], '1 bol', 100, F, true, ['#E8C98A', '#CFAE6B'], ['gari', 'tapioca', 'garri'],
    "Semoule de manioc grillée, sèche, en grains fins jaune pâle ou crème, saupoudrée sur les haricots ou trempée dans l'eau. Grains plus fins et plus secs que l'attiéké.", '(sec)'),
  al('baton-manioc', 'Bâton de manioc', 'cereales', [160, 1, 38, 0.3], '1 bâton', 150, E, true, ['#E8E1CC', '#C7BC9C'], ['baton de manioc', 'miondo', 'bobolo', 'chikwangue', 'kwanga'],
    "Pâte de manioc fermentée enroulée dans des feuilles : bâton cylindrique, blanc gris à translucide, très lisse et élastique."),
  al('riz-au-gras', 'Riz au gras', 'cereales', [155, 3, 23.7, 5.2], '1 assiette', 300, F, true, ['#F1D9A0', '#D9B96C'], ['riz au gras', 'riz gras', 'jollof', 'jollof rice', 'riz rouge', 'zame', 'benachin'],
    "Riz cuit dans une sauce tomate-oignon huileuse : grains séparés, orange à rouge orangé, luisants, parfois avec morceaux de légumes. Plus rouge et plus gras que le riz blanc ; le riz du thiéboudienne est plus brun-orangé et servi avec poisson et gros légumes."),
  al('riz-thieb', 'Riz thiéboudienne', 'cereales', [175, 3.5, 28, 5.5], '1 assiette', 300, E, true, ['#D9A066', '#B9824A'], ['thieboudienne', 'thiéboudienne', 'ceebu jen', 'tieb', 'thieb', 'riz au poisson'],
    "Riz brisé cuit dans le bouillon de poisson à la tomate : grains fins cassés, brun orangé, avec croûte (xoon) parfois ; servi en plat large avec poisson farci, manioc, chou, carotte, aubergine."),
  al('riz-blanc', 'Riz blanc', 'cereales', [130, 2.7, 28, 0.3], '1 assiette', 250, F, true, ['#FBF8F0', '#E3DCCB'], ['riz blanc', 'riz', 'riz sauce', 'riz nature', 'riz bouilli', 'riz basmati', 'riz vapeur'],
    "Riz nature cuit, grains blancs. Ce que la sauce posée dessus recouvre reste blanc."),
  al('waakye', 'Waakye / riz-haricot', 'cereales', [150, 5, 28, 1.5], '1 assiette', 300, E, true, ['#8E5B48', '#6F4434'], ['waakye', 'ayimolou', 'riz haricot', 'riz au haricot', 'watche', 'atassi riz'],
    "Riz cuit avec des haricots (niébé) : grains brun-rouge à violacés parsemés de haricots, souvent avec spaghetti, gari, œuf, sauce tomate-piment (shito)."),
  al('fonio', 'Fonio', 'cereales', [120, 2, 26, 0.5], '1 assiette', 200, E, true, ['#EFE3C4', '#D3C29C'], ['fonio', 'findi'],
    "Très petites graines cuites, plus fines que le couscous, beige clair, légères et aérées."),
  al('couscous-mil', 'Couscous de mil (thiéré)', 'cereales', [130, 3.5, 27, 1], '1 assiette', 250, E, true, ['#B9A27C', '#977F5A'], ['thiere', 'thiéré', 'cere', 'couscous de mil', 'couscous'],
    "Couscous de mil : petits grains gris-beige à brun, plus foncés que l'attiéké, souvent avec sauce mafé ou viande."),
  al('spaghetti', 'Spaghetti', 'cereales', [160, 5.5, 31, 1.5], '1 assiette', 250, E, true, ['#EBC873', '#D2AD55'], ['spaghetti', 'spaghettis', 'pates', 'pâtes', 'macaroni', 'spaghetti sauté', 'tagliatelle', 'penne'],
    "Pâtes longues (ou macaroni), souvent sautées à la tomate et à l'huile, ORANGÉES et droites. Les nouilles instantanées (Indomie) sont jaune pâle et ondulées : ce n'est pas le même aliment."),
  al('alloco', 'Alloco', 'cereales', [250, 1.5, 32, 13], '1 portion', 150, E, true, ['#E59B3A', '#C67D22'], ['alloco', 'aloco', 'dodo', 'plantain frit', 'banane frite', 'kelewele'],
    "Banane plantain mûre frite : rondelles ou dés jaune-orange à brun caramélisé, brillants d'huile."),
  al('nouilles', 'Nouilles instantanées', 'cereales', [150, 3.5, 20, 6.5], '1 sachet', 210, E, true, ['#EBD07A', '#CDAF55'], ['nouilles', 'nouille', 'indomie', 'nouilles instantanées', 'ramen', 'noodles', 'mama noodles', 'nouilles chinoises'],
    "Nouilles instantanées (Indomie) : longues nouilles fines JAUNE PÂLE et ONDULÉES, souvent servies avec œuf, oignon émincé et piment. Plus claires et plus frisées que les spaghetti sautés, qui sont droits et orangés par la tomate."),
  al('avoine', "Bouillie de flocons d'avoine", 'cereales', [95, 3.5, 15, 2.5], '1 bol', 300, E, true, ['#EFE4CF', '#D2C3A6'], ['avoine', "flocons d'avoine", 'flocons davoine', 'oats', 'oatmeal', 'porridge', 'porridge avoine', "bouillie d'avoine", 'quaker'],
    "Flocons d'avoine cuits à l'eau ou au lait : bouillie ÉPAISSE BEIGE CLAIR à blanc crème, grumeleuse, où l'on distingue encore des flocons plats. Servie au bol, souvent sucrée, parfois avec banane ou lait. Se confond avec la bouillie de mil (plus lisse, plus foncée, plus liquide) et avec le dégué (petits grains ronds dans du lait caillé)."),
  al('banane-plantain', 'Banane plantain bouillie', 'cereales', [120, 1, 31, 0.2], '1 banane', 180, E, true, ['#E9C46A', '#CFA94B'], ['plantain', 'banane bouillie', 'plantain bouilli', 'plantain braisé', 'bole', 'boli'],
    "Plantain bouilli ou braisé : gros tronçons jaunes (bouilli) ou à peau noircie (braisé, boli), sans huile apparente."),
  al('igname-bouillie', 'Igname bouillie', 'cereales', [115, 1.5, 27, 0.2], '2 morceaux', 200, E, true, ['#F1E6C8', '#D8C99F'], ['igname', 'igname bouillie', 'yam'],
    "Gros morceaux d'igname cuits à l'eau, blancs à jaune pâle, farineux, aux bords nets."),
  al('igname-frite', 'Igname frite', 'cereales', [230, 2, 32, 10], '1 portion', 150, E, true, ['#E8C27A', '#C9A158'], ['igname frite', 'yam frite', 'dundu', 'yam chips'],
    "Bâtonnets ou tranches d'igname frits, dorés, plus épais et plus pâles que les frites de pomme de terre."),
  al('patate-douce', 'Patate douce', 'cereales', [90, 1.6, 21, 0.1], '1 morceau', 150, E, true, ['#E8955A', '#C8763E'], ['patate douce', 'patate'],
    "Patate douce bouillie ou braisée, chair orange ou blanche."),
  al('frites', 'Frites', 'cereales', [300, 3, 38, 15], '1 portion', 150, E, true, ['#F0C35A', '#D2A33C'], ['frites', 'frites de pomme de terre', 'chips frites', 'french fries', 'pommes allumettes'],
    "Frites de pomme de terre dorées, fines et régulières."),
  al('pain', 'Pain', 'cereales', [270, 9, 53, 2], '1 demi-baguette', 125, F, true, ['#D9A15B', '#B98340'], ['pain', 'baguette', 'tapalapa', 'pain de mie'],
    "Pain de type baguette ou tapalapa, croûte dorée, souvent fourré (omelette, haricot, viande)."),
  al('beignets', 'Beignets (puff-puff)', 'cereales', [350, 6, 45, 16], '3 beignets', 90, E, true, ['#C98A3E', '#A86E28'], ['beignet', 'beignets', 'puff puff', 'puff-puff', 'botokoin', 'gbofloto', 'bofrot', 'mikate', 'yovo doko', 'chin chin'],
    "Boules de pâte de farine frites, brun doré, rondes et gonflées, intérieur blanc moelleux."),
  al('bouillie', 'Bouillie (mil ou maïs)', 'cereales', [60, 1.5, 12, 0.5], '1 bol', 300, E, true, ['#E6D3AE', '#C8B38A'], ['bouillie', 'koko', 'hausa koko', 'akassan', 'ogi', 'pap', 'bouillie de mil', 'kossam'],
    "Bouillie liquide de mil ou maïs fermenté, beige à brun clair, servie au bol, souvent avec beignets."),

  // ——— Sauces ———
  al('sauce-tomate', 'Sauce tomate', 'sauces', [117, 1.7, 8.3, 9], '1 louche', 60, E, true, ['#C4421C', '#A8371A'], ['sauce tomate', 'tomate', 'sauce rouge', 'stew', 'shito', 'sauce pimentée tomate'],
    "Sauce rouge vif d'huile, tomate, oignon et piment, brillante, sans grains ni feuilles."),
  al('sauce-gombo', 'Sauce gombo', 'sauces', [60, 2, 5, 3.5], '1 louche', 80, F, true, ['#7E8F3A', '#65742B'], ['gombo', 'sauce gombo', 'okra', 'okro', 'fetri', 'ademe gombo', 'sauce gluante', 'kopè'],
    "Sauce verte gluante et filante avec rondelles ou morceaux de gombo, souvent avec poisson fumé ou crabe."),
  al('sauce-graine', 'Sauce graine', 'sauces', [150, 3, 4, 14], '1 louche', 80, F, true, ['#B5481F', '#93381A'], ['sauce graine', 'graine', 'noix de palme', 'banga', 'banga soup', 'sauce palme', 'palm nut soup', 'aboloo'],
    "Sauce à la pulpe de noix de palme : rouge-orangé profond à brun-rouge, épaisse, veloutée et huileuse, plus foncée et plus crémeuse que la sauce tomate."),
  al('sauce-arachide', 'Sauce arachide', 'sauces', [180, 6, 7, 15], '1 louche', 80, E, true, ['#A86A35', '#8A5326'], ['arachide', 'mafé', 'mafe', 'domoda', 'sauce cacahuete', 'groundnut soup', 'tigadèguèna', 'sauce arachide'],
    "Sauce à la pâte d'arachide : brun-orangé, épaisse et opaque, avec huile rouge en surface ; souvent avec viande et gros légumes (mafé)."),
  al('sauce-feuilles', 'Sauce feuilles', 'sauces', [90, 3, 4, 7], '1 louche', 80, E, true, ['#3F6B2E', '#2F5422'], ['feuilles', 'sauce feuilles', 'legumes', 'légumes', 'gboma', 'crincrin', 'adémè', 'épinards', 'sauce verte', 'baobab', 'lalo', 'kouka', 'efo riro', 'pondu', 'saka saka', 'feuilles de manioc', 'ewedu', 'adémè', 'ademe', 'corète', 'gboma dessi'],
    "Sauce de légumes-feuilles hachés (gboma, épinards, crincrin, manioc, baobab) : vert foncé, filandreuse, plus ou moins huileuse, parfois avec poisson fumé ou viande."),
  al('ndole', 'Ndolè', 'sauces', [180, 8, 6, 14], '1 louche', 100, E, true, ['#4E6A34', '#3B5225'], ['ndole', 'ndolè', 'ndolé'],
    "Feuilles amères hachées cuites avec pâte d'arachide : vert foncé à vert kaki, épais, granuleux, souvent avec crevettes ou viande. Plus clair et plus crémeux que la sauce feuilles simple."),
  al('eru', 'Eru / okok', 'sauces', [190, 5, 4, 17], '1 louche', 100, E, true, ['#2F5A2A', '#22441E'], ['eru', 'okok', 'okazi', 'afang'],
    "Feuilles finement émincées de gnetum cuites dans beaucoup d'huile rouge : vert sombre luisant, filaments fins, avec peau de bœuf ou poisson fumé."),
  al('sauce-egusi', 'Sauce egusi', 'sauces', [220, 8, 6, 18], '1 louche', 80, E, true, ['#C9A24A', '#A88430'], ['egusi', 'sauce egusi', 'sauce pistache', 'agoussi', 'gboman egusi', 'ngondo'],
    "Graines de courge moulues : sauce jaune-orangée grumeleuse comme des œufs brouillés, souvent avec feuilles vertes, huile rouge et viande."),
  al('sauce-claire', 'Sauce claire', 'sauces', [35, 2, 3, 1.5], '1 louche', 100, E, true, ['#C76A3A', '#A65428'], ['sauce claire', 'light soup', 'soupe', 'pepper soup', 'soupe de poisson', 'bouillon', 'kpètè'],
    "Bouillon léger et liquide rouge-orangé (tomate, piment), peu gras, avec morceaux de viande ou de poisson, servi dans un bol ou une assiette creuse."),
  al('sauce-yassa', 'Sauce yassa', 'sauces', [110, 1.5, 9, 8], '1 louche', 100, E, true, ['#D9B65C', '#B8963E'], ['yassa', 'sauce oignon', 'sauce yassa'],
    "Oignons émincés fondus au citron et à la moutarde : sauce jaune pâle à dorée, pleine de lamelles d'oignon translucides, parfois avec olives."),
  al('piment', 'Piment écrasé', 'sauces', [40, 1.5, 5, 2], '1 cuillère', 20, E, true, ['#B3261E', '#8E1C16'], ['piment', 'pili pili', 'shito', 'kpètè piment', 'sauce piment', 'piment vert', 'sauce verte de piment'],
    "Piment écrasé ou en sauce, en petite quantité au bord de l'assiette ou dans une coupelle : ROUGE (piment rouge, souvent mélangé à la tomate) ou VERT VIF (piment vert écrasé, purée grumeleuse vert clair). Une petite portion de purée verte vif à côté du plat est du piment vert, pas une sauce feuilles (qui est vert foncé, filandreuse, avec des feuilles hachées et servie en grande quantité)."),

  // ——— Viandes et poissons ———
  al('poulet-frit', 'Poulet frit', 'viandes', [236, 20.7, 5.7, 15], '1 cuisse', 140, F, false, ['#8A4519', '#6E3612'], ['poulet frit', 'poulet', 'cuisse de poulet'],
    "Morceau de poulet frit, peau brun doré à brun foncé, croustillante et brillante."),
  al('poulet-braise', 'Poulet braisé', 'viandes', [190, 27, 0, 9], '1 cuisse', 140, E, false, ['#9A5424', '#7B4019'], ['poulet braise', 'poulet braisé', 'poulet bicyclette', 'poulet grillé', 'poulet piqué', 'poulet yassa', 'choukouya poulet'],
    "Poulet grillé au feu de bois : peau marquée, zones noircies, rouge-brun épicé, plus sec que le poulet frit."),
  al('kedjenou', 'Kedjenou (poulet mijoté)', 'viandes', [150, 18, 4, 7], '1 portion', 250, E, false, ['#B0602F', '#8E4A21'], ['kedjenou', 'kédjénou', 'poulet mijoté', 'poulet en sauce', 'poulet dg'],
    "Poulet mijoté avec tomate, oignon, aubergine et piment : morceaux de poulet dans une sauce rouge-orangé peu grasse avec légumes fondus."),
  al('pintade', 'Pintade', 'viandes', [160, 25, 0, 6.5], '1 cuisse', 140, E, false, ['#6B3D25', '#53301C'], ['pintade', 'guinea fowl'],
    "Volaille à chair plus foncée que le poulet, souvent braisée ou en sauce."),
  al('gesiers', 'Gésiers', 'viandes', [150, 25, 0, 5], '1 portion', 100, E, false, ['#7E3B2A', '#61301F'], ['gesier', 'gésiers', 'gesiers', 'gizzard'],
    "Petits morceaux ronds et fermes de gésiers de volaille, bruns, sautés ou en brochette."),
  al('boeuf', 'Viande de bœuf', 'viandes', [220, 26, 0, 13], '1 morceau', 100, F, false, ['#7A3A24', '#5F2B1A'], ['viande', 'boeuf', 'bœuf', 'brochette', 'suya', 'choukouya', 'kilishi', 'viande en sauce'],
    "Morceaux de bœuf brun foncé, en sauce ou grillés (brochette, suya couvert d'épices d'arachide rouges)."),
  al('mouton', 'Viande de mouton ou chèvre', 'viandes', [250, 25, 0, 16], '1 morceau', 100, E, false, ['#6E3B28', '#552C1D'], ['mouton', 'agneau', 'chèvre', 'chevre', 'cabri', 'dibi', 'méchoui', 'goat'],
    "Morceaux de mouton ou chèvre avec os et gras visible, grillés (dibi) ou en sauce."),
  al('peau-boeuf', 'Peau de bœuf (kpanman)', 'viandes', [150, 30, 0, 3], '1 portion', 80, E, false, ['#D8C2A0', '#B39C78'], ['kpanman', 'peau de boeuf', 'kanda', 'ponmo', 'wele'],
    "Morceaux de peau de bœuf cuite, gélatineux, beige à brun clair, en sauce."),
  al('tripes', 'Tripes (shaki)', 'viandes', [85, 12, 0, 4], '1 portion', 100, E, false, ['#D9C9A3', '#B8A57E'], ['tripes', 'tripe', 'shaki', 'gras double', 'gras-double', 'panse', 'abats'],
    "Estomac de bœuf cuit : morceaux beige pâle à jaunâtres, en nid d'abeille ou en feuillets, souvent dans la sauce feuilles ou la sauce tomate."),
  al('poisson-braise', 'Poisson braisé', 'viandes', [170, 22, 0, 9], '1 morceau', 150, E, false, ['#8C6A4A', '#6F5236'], ['poisson braise', 'poisson braisé', 'poisson grillé', 'capitaine', 'tilapia', 'carpe braisée', 'chinchard braisé'],
    "Poisson entier ou en morceaux grillé : peau noircie et marquée par la grille, souvent garni d'oignon et tomate crus."),
  al('poisson-frit', 'Poisson frit', 'viandes', [200, 20, 3, 12], '1 morceau', 150, E, false, ['#A0703F', '#81572C'], ['poisson frit', 'poisson', 'chinchard', 'maquereau', 'sardine', 'carpe frite', 'fried fish'],
    "Poisson frit en tranches ou entier, peau brun doré uniforme et brillante."),
  al('thon-frit', 'Thon frit (garba)', 'viandes', [220, 25, 0, 13], '1 morceau', 120, E, false, ['#8E5A35', '#704526'], ['thon', 'thon frit', 'garba thon'],
    "Gros morceaux de thon frits, chair brun foncé dense, typiques du garba."),
  al('poisson-fume', 'Poisson fumé', 'viandes', [250, 35, 0, 12], '1 morceau', 80, E, false, ['#6E4B2C', '#553820'], ['poisson fume', 'poisson fumé', 'poisson sec', 'kobo', 'adowévi', 'stockfish', 'momoni'],
    "Poisson fumé ou séché, brun foncé à noir, sec, souvent émietté dans les sauces."),
  al('crevettes', 'Crevettes', 'viandes', [100, 20, 0, 1.5], '1 portion', 100, E, false, ['#E58A6B', '#C66F52'], ['crevette', 'crevettes', 'gambas', 'shrimp'],
    "Crevettes roses à orange, entières ou décortiquées."),
  al('crabe', 'Crabe', 'viandes', [90, 18, 0, 1.5], '1 crabe', 100, E, false, ['#C0502A', '#9E3F20'], ['crabe', 'crabes'],
    "Crabe entier ou pinces, carapace orange-rouge, souvent dans la sauce gombo."),
  al('escargot', 'Escargots', 'viandes', [90, 16, 2, 1.5], '5 escargots', 100, E, false, ['#5B4636', '#463428'], ['escargot', 'escargots', 'achatine', 'igbin'],
    "Chair d'escargot géant (achatine), brun gris, ferme, en sauce ou grillée."),
  al('wagashi', 'Wagashi (fromage peul)', 'viandes', [290, 18, 2, 23], '1 tranche', 80, E, false, ['#F3E9D2', '#C9532B'], ['wagashi', 'fromage', 'waragashi', 'gasaru', 'wangash'],
    "Fromage peul de lait de vache : galette ou tranche blanche, souvent à croûte rouge (teintée au sorgho), frite ou en sauce."),

  // ——— Œufs, haricots et autres ———
  al('omelette', 'Omelette', 'autres', [155, 11, 1, 12], '2 œufs', 120, F, false, ['#F2C94C', '#D9AE2E'], ['omelette', 'omelet', 'oeufs brouillés', 'œufs brouillés', 'oeufs brouilles', 'scrambled eggs', 'oeufs au plat'],
    "Œufs battus et cuits à la poêle : galette jaune pliée (omelette), ou masse jaune en morceaux irréguliers mélangés (œufs brouillés), parfois avec oignon, tomate ou piment."),
  al('oeuf', 'Œuf dur', 'autres', [155, 13, 1, 11], '1 œuf', 50, F, false, ['#FBF3DA', '#F2C94C'], ['oeuf', 'œuf', 'oeufs', 'œufs', 'oeuf dur', 'oeuf bouilli'],
    "Œuf dur entier ou coupé, blanc et jaune visibles."),
  al('haricots', 'Haricots (niébé)', 'autres', [115, 8, 20, 0.5], '1 louche', 150, F, true, ['#8B4A3A', '#6E392C'], ['haricot', 'haricots', 'niebe', 'niébé', 'abobo', 'atassi', 'beans', 'red red', 'cowpea'],
    "Haricots niébé cuits (beiges, bruns ou rouges, à œil noir), entiers, souvent avec huile rouge et gari."),
  al('akara', 'Akara (beignets de haricot)', 'autres', [270, 11, 20, 16], '4 boules', 100, E, false, ['#B8742F', '#985E22'], ['akara', 'accra', 'acarajé', 'ata', 'kosai', 'koose', 'beignets de haricot'],
    "Petites boules frites de pâte de niébé, brun doré irrégulier, intérieur beige dense."),
  al('moi-moi', 'Moin-moin', 'autres', [150, 9, 13, 7], '1 part', 150, E, false, ['#D97A4A', '#B86235'], ['moi moi', 'moin moin', 'moyinmoyin', 'koki', 'ablo haricot'],
    "Gâteau de niébé cuit à la vapeur : pavé ou dôme orange-rose lisse, parfois dans une feuille, peut contenir œuf ou poisson."),
  al('legumes-cuits', 'Légumes cuits', 'autres', [45, 1.2, 9, 0.3], '1 portion', 120, E, true, ['#7FA35A', '#5E7F40'], ['legumes', 'chou', 'carotte', 'aubergine', 'manioc bouilli', 'navet', 'gombo entier'],
    "Gros morceaux de légumes cuits dans le plat : chou, carotte, aubergine, manioc, patate, navet (thiéboudienne, mafé, kedjenou)."),
  al('salade-mayo', 'Salade mayonnaise (coleslaw)', 'autres', [150, 1.5, 7, 13], '1 portion', 100, E, true, ['#E9EEC8', '#C9D29A'], ['coleslaw', 'salade mayonnaise', 'salade composée', 'macédoine', 'salade russe'],
    "Légumes crus coupés (chou, carotte, concombre, maïs, poivron) enrobés de mayonnaise ou de crème : aspect blanc crémeux et brillant. Beaucoup plus calorique que les crudités sans sauce."),
  al('crudites', 'Crudités', 'autres', [20, 1, 3.5, 0.2], '1 portion', 80, E, true, ['#9BC26B', '#79A04B'], ['salade', 'crudites', 'crudités', 'oignon cru', 'tomate crue', 'concombre'],
    "Salade, tomate, oignon ou concombre crus, sans sauce grasse (oignons et tomates émincés, vinaigrette légère). Avec de la mayonnaise, c'est la salade mayonnaise."),
  al('avocat', 'Avocat', 'autres', [160, 2, 9, 15], '1 demi', 100, F, false, ['#8DA33E', '#6C8128'], ['avocat', 'avocado'],
    "Demi-avocat ou tranches à chair vert clair et beurrée."),
  al('arachides', 'Arachides grillées', 'autres', [590, 25, 16, 49], '1 poignée', 30, F, true, ['#C9935A', '#A87740'], ['arachide grillée', 'arachides', 'cacahuetes', 'cacahuètes', 'groundnuts', 'kuli kuli'],
    "Arachides grillées décortiquées, petites graines brun clair."),
  al('degue', 'Dégué / thiakry', 'autres', [140, 4, 20, 4.5], '1 bol', 200, E, true, ['#F2EBDD', '#D8CDB5'], ['degue', 'dégué', 'thiakry', 'chakery', 'lait caillé', 'yaourt mil', 'fura'],
    "Mil ou couscous mélangé à du lait caillé sucré : bol blanc crémeux avec petits grains."),

  // ——— Fruits et boissons ———
  al('mangue', 'Mangue', 'fruits', [60, 0.8, 15, 0.4], '1 mangue', 200, F, false, ['#F2A93B', '#D68B22'], ['mangue', 'mango'], "Mangue en tranches ou entière, chair orange."),
  al('banane', 'Banane douce', 'fruits', [89, 1.1, 23, 0.3], '1 banane', 120, F, false, ['#F4D35E', '#D8B63F'], ['banane douce', 'banane', 'banana'], "Banane dessert jaune."),
  al('papaye', 'Papaye', 'fruits', [43, 0.5, 11, 0.3], '1 tranche', 150, F, true, ['#F28C4B', '#D67133'], ['papaye', 'papaya'], "Tranches de papaye à chair orange et graines noires."),
  al('ananas', 'Ananas', 'fruits', [50, 0.5, 13, 0.1], '1 tranche', 120, F, true, ['#F1D15C', '#D3B23D'], ['ananas', 'pineapple'], "Tranches ou morceaux d'ananas jaune."),
  al('bissap', 'Bissap sucré', 'fruits', [60, 0, 15, 0], '1 verre', 250, E, true, ['#8E1B3A', '#6D142C'], ['bissap', 'foléré', 'zobo', 'jus d hibiscus', 'sobolo'], "Boisson rouge foncé à l'hibiscus, sucrée."),
  al('gingembre', 'Jus de gingembre', 'fruits', [70, 0, 17, 0], '1 verre', 250, E, true, ['#E7D49A', '#C9B577'], ['gingembre', 'jus de gingembre', 'ginger', 'nyamanku'], "Boisson jaune pâle trouble au gingembre, sucrée."),

  // ——————————————————————————————————————————————————————————————
  //  Le reste du monde. Fiches courtes : ces plats ne se confondent pas
  //  entre eux comme les plats locaux, le modèle les connaît déjà bien.
  // ——————————————————————————————————————————————————————————————

  am('pain-mie', 'Pain de mie', 'cereales', [270, 8, 49, 4], '2 tranches', 60, true, ['#E8D7B5', '#C9B48C'], ['pain de mie', 'toast', 'pain carré', 'sandwich bread']),
  am('baguette', 'Baguette / pain blanc', 'cereales', [270, 9, 55, 1.5], '1 morceau', 80, true, ['#E8D7B5', '#C9B48C'], ['baguette', 'pain blanc', 'pain français']),
  am('pain-complet', 'Pain complet', 'cereales', [250, 9, 43, 3.5], '2 tranches', 60, true, ['#C9A97E', '#A98A5F'], ['pain complet', 'pain céréales', 'pain intégral', 'brown bread']),
  am('croissant', 'Croissant', 'cereales', [440, 8, 45, 25], '1 croissant', 60, false, ['#E7B86A', '#C79847'], ['croissant', 'viennoiserie']),
  am('pain-chocolat', 'Pain au chocolat', 'cereales', [450, 8, 45, 26], '1 pièce', 70, false, ['#8A5A3B', '#6B4229'], ['pain au chocolat', 'chocolatine']),
  am('brioche', 'Brioche', 'cereales', [370, 8, 50, 15], '1 part', 60, true, ['#E8C487', '#C9A462'], ['brioche', 'pain brioché']),
  am('cereales-petit-dej', 'Céréales petit-déjeuner', 'cereales', [380, 7, 80, 3], '1 bol', 40, true, ['#D9A441', '#B88326'], ['cereales', 'corn flakes', 'cornflakes', 'muesli', 'granola', 'céréales au lait', 'weetabix']),
  am('crepe', 'Crêpe', 'cereales', [220, 6, 30, 8], '1 crêpe', 70, false, ['#E6C98F', '#C7A96D'], ['crepe', 'crêpe', 'pancake', 'pancakes']),
  am('gaufre', 'Gaufre', 'cereales', [290, 7, 35, 13], '1 gaufre', 80, false, ['#E0B86E', '#C0984D'], ['gaufre', 'waffle']),
  am('biscotte', 'Biscotte / pain grillé', 'cereales', [390, 12, 72, 6], '3 biscottes', 30, true, ['#E8D7B5', '#C9B48C'], ['biscotte', 'pain grillé', 'cracker', 'crackers']),
  am('semoule', 'Semoule / couscous (grain)', 'cereales', [115, 4, 23, 0.2], '1 assiette', 250, true, ['#EBD9AE', '#CCBA8D'], ['semoule', 'couscous grain', 'boulgour', 'quinoa']),
  am('pain-pita', 'Pain pita / naan', 'cereales', [280, 9, 50, 4], '1 pain', 80, true, ['#E8D7B5', '#C9B48C'], ['pita', 'naan', 'chapati', 'pain libanais', 'galette de blé']),
  am('tortilla', 'Tortilla / wrap', 'cereales', [300, 8, 50, 8], '1 tortilla', 60, true, ['#E8D7B5', '#C9B48C'], ['tortilla', 'wrap', 'galette de maïs']),
  am('porridge-lait', 'Porridge au lait', 'cereales', [95, 3.5, 15, 2.5], '1 bol', 300, true, ['#EFE4CF', '#D2C3A6'], ['porridge lait', 'bouillie lait']),
  am('pates-sauce-tomate', 'Pâtes à la sauce tomate', 'monde', [130, 4.5, 22, 2.5], '1 assiette', 300, true, ['#E08A5A', '#BE6B3E'], ['pates tomate', 'spaghetti bolognaise', 'penne tomate', 'pates napolitaine']),
  am('pates-carbonara', 'Pâtes carbonara / crème', 'monde', [210, 8, 20, 10], '1 assiette', 300, true, ['#EEDBA8', '#CFBC86'], ['carbonara', 'pates creme', 'pates au fromage', 'mac and cheese', 'macaroni cheese']),
  am('lasagne', 'Lasagnes', 'monde', [160, 8, 14, 8], '1 part', 300, true, ['#C96B43', '#A64F2B'], ['lasagne', 'lasagnes', 'gratin de pates']),
  am('riz-cantonais', 'Riz cantonais / riz sauté', 'monde', [165, 5, 26, 4.5], '1 assiette', 280, true, ['#E2C77E', '#C2A75D'], ['riz cantonais', 'riz sauté', 'fried rice', 'nasi goreng']),
  am('puree', 'Purée de pommes de terre', 'monde', [90, 2, 14, 3], '1 portion', 200, true, ['#F2E6C6', '#D4C7A3'], ['puree', 'purée', 'mashed potatoes']),
  am('pomme-terre', 'Pomme de terre bouillie / au four', 'monde', [85, 2, 19, 0.1], '1 pomme de terre', 150, true, ['#E3CF9E', '#C4B07C'], ['pomme de terre', 'patate', 'potato', 'pomme de terre au four']),
  am('gratin-dauphinois', 'Gratin de pommes de terre', 'monde', [150, 3.5, 15, 8], '1 part', 200, true, ['#E8CE93', '#C9AD6F'], ['gratin dauphinois', 'gratin de pommes de terre']),
  am('chips', 'Chips', 'monde', [540, 6, 53, 33], '1 petit sachet', 40, true, ['#EEC663', '#CDA441'], ['chips', 'crisps', 'chips de pomme de terre']),
  am('pizza', 'Pizza', 'monde', [270, 11, 30, 11], '1 part', 125, true, ['#D96A3C', '#B44E25'], ['pizza', 'part de pizza', 'margherita', 'pizza pepperoni']),
  am('burger', 'Hamburger', 'monde', [250, 13, 20, 13], '1 burger', 220, false, ['#B4712F', '#8F531A'], ['burger', 'hamburger', 'cheeseburger', 'big mac', 'sandwich burger']),
  am('hot-dog', 'Hot-dog', 'monde', [250, 10, 20, 15], '1 hot-dog', 140, false, ['#C96B43', '#A64F2B'], ['hot dog', 'hotdog']),
  am('sandwich-jambon', 'Sandwich jambon-fromage', 'monde', [240, 11, 28, 9], '1 sandwich', 200, false, ['#E0C48B', '#C0A469'], ['sandwich', 'sandwich jambon', 'sandwich fromage', 'club sandwich', 'panini']),
  am('kebab', 'Kebab / shawarma', 'monde', [230, 14, 20, 11], '1 sandwich', 350, false, ['#C07A42', '#9C5C28'], ['kebab', 'shawarma', 'chawarma', 'doner', 'durum', 'grec']),
  am('nuggets', 'Nuggets de poulet', 'monde', [290, 15, 16, 18], '6 nuggets', 100, true, ['#D9A74E', '#B8862D'], ['nuggets', 'nugget', 'chicken nuggets']),
  am('poulet-pane', 'Poulet pané / escalope panée', 'monde', [260, 20, 14, 14], '1 morceau', 150, false, ['#C98B4A', '#A66C2E'], ['poulet pane', 'escalope panee', 'schnitzel', 'cordon bleu', 'fried chicken', 'poulet kfc']),
  am('steak', 'Steak / viande grillée', 'viandes', [240, 26, 0, 15], '1 steak', 150, false, ['#9A5B3C', '#7A432A'], ['steak', 'bifteck', 'entrecote', 'viande grillée', 'steak haché']),
  am('saucisse', 'Saucisse', 'viandes', [300, 14, 2, 26], '1 saucisse', 80, false, ['#A8542F', '#85401F'], ['saucisse', 'merguez', 'chipolata', 'hot dog saucisse', 'sausage']),
  am('jambon', 'Jambon', 'viandes', [145, 20, 1, 7], '2 tranches', 60, true, ['#E09A95', '#C17A75'], ['jambon', 'jambon blanc', 'ham', 'charcuterie']),
  am('bacon', 'Bacon / lard', 'viandes', [400, 25, 1, 33], '3 tranches', 40, true, ['#C06A4A', '#9D4E31'], ['bacon', 'lard', 'lardons', 'poitrine fumée']),
  am('poulet-roti', 'Poulet rôti', 'viandes', [200, 27, 0, 10], '1 morceau', 150, false, ['#C98B4A', '#A66C2E'], ['poulet roti', 'poulet rôti', 'poulet au four', 'roast chicken']),
  am('quiche', 'Quiche / tarte salée', 'monde', [260, 9, 20, 16], '1 part', 150, true, ['#E0B46C', '#C0944B'], ['quiche', 'quiche lorraine', 'tarte salée', 'tourte']),
  am('soupe-legumes', 'Soupe de légumes', 'monde', [40, 1.5, 7, 0.8], '1 bol', 300, true, ['#C96B43', '#A64F2B'], ['soupe', 'soupe de legumes', 'potage', 'velouté', 'minestrone']),
  am('salade-composee', 'Salade composée', 'monde', [120, 6, 6, 8], '1 assiette', 250, true, ['#8FB55F', '#6D9341'], ['salade composee', 'salade cesar', 'caesar', 'salade grecque', 'buddha bowl', 'poke bowl']),
  am('sushi', 'Sushi / maki', 'monde', [150, 6, 30, 1.5], '8 pièces', 200, true, ['#E8DCC2', '#C9BDA0'], ['sushi', 'maki', 'california roll', 'sashimi', 'onigiri']),
  am('hachis', 'Hachis parmentier / shepherd pie', 'monde', [130, 8, 12, 5], '1 part', 300, true, ['#C98B4A', '#A66C2E'], ['hachis parmentier', 'shepherds pie', 'moussaka']),
  am('paella', 'Paella', 'monde', [160, 9, 20, 5], '1 assiette', 300, true, ['#E0A84B', '#BE882A'], ['paella', 'riz aux fruits de mer']),
  am('fish-chips', 'Poisson pané / fish and chips', 'monde', [230, 14, 18, 11], '1 portion', 200, false, ['#D9A74E', '#B8862D'], ['fish and chips', 'poisson pane', 'filet pané', 'fish finger']),
  am('nouilles-sautees', 'Nouilles sautées (chow mein)', 'monde', [180, 6, 25, 6], '1 assiette', 280, true, ['#E2C77E', '#C2A75D'], ['nouilles sautees', 'chow mein', 'yakisoba', 'pad thai', 'lo mein']),
  am('soupe-nouilles', 'Soupe de nouilles (ramen, pho)', 'monde', [90, 5, 12, 2.5], '1 bol', 500, true, ['#D9B271', '#B99250'], ['ramen', 'pho', 'soupe de nouilles', 'udon', 'bun bo']),
  am('nem', 'Nem / rouleau de printemps frit', 'monde', [250, 8, 25, 13], '3 nems', 120, true, ['#D9A063', '#B88042'], ['nem', 'nems', 'rouleau de printemps', 'spring roll', 'samoussa', 'samosa']),
  am('raviolis-vapeur', 'Raviolis vapeur (dim sum)', 'monde', [180, 9, 22, 6], '6 pièces', 150, true, ['#EDE2C6', '#CEC3A5'], ['dim sum', 'raviolis vapeur', 'gyoza', 'dumpling', 'bao']),
  am('curry', 'Curry (poulet, légumes)', 'monde', [150, 9, 9, 9], '1 assiette', 300, true, ['#D9962F', '#B87714'], ['curry', 'curry de poulet', 'tikka masala', 'massaman', 'butter chicken']),
  am('poulet-aigre-doux', 'Poulet aigre-doux / à la sauce soja', 'monde', [180, 14, 14, 7], '1 assiette', 250, true, ['#C96B2F', '#A54E16'], ['poulet aigre doux', 'poulet sauce soja', 'poulet caramel', 'teriyaki', 'general tso']),
  am('riz-biryani', 'Biryani / riz épicé indien', 'monde', [180, 7, 26, 5], '1 assiette', 300, true, ['#E0A84B', '#BE882A'], ['biryani', 'riz indien', 'pilaf', 'pulao']),
  am('dahl', 'Dahl / lentilles épicées', 'monde', [110, 6, 15, 3], '1 bol', 250, true, ['#D9A63F', '#B8851F'], ['dahl', 'dal', 'lentilles indiennes', 'curry de lentilles']),
  am('tofu', 'Tofu', 'autres', [130, 13, 2, 8], '1 portion', 120, true, ['#F2EDDC', '#D4CFB9'], ['tofu', 'soja ferme']),
  am('couscous-plat', 'Couscous (plat complet)', 'monde', [150, 7, 22, 4], '1 assiette', 350, true, ['#E8D4A0', '#C9B57F'], ['couscous', 'couscous royal', 'seffa']),
  am('tajine', 'Tajine', 'monde', [130, 10, 10, 6], '1 assiette', 300, true, ['#D98B3F', '#B86B1F'], ['tajine', 'tagine', 'tajine poulet', 'tajine agneau']),
  am('houmous', 'Houmous', 'monde', [170, 8, 14, 9], '1 portion', 100, true, ['#E5D6A8', '#C6B786'], ['houmous', 'hummus', 'purée de pois chiches']),
  am('falafel', 'Falafel', 'monde', [330, 13, 32, 18], '5 boules', 100, true, ['#9C8A3F', '#7B6A22'], ['falafel', 'falafels']),
  am('taboule', 'Taboulé', 'monde', [130, 3, 20, 4], '1 portion', 150, true, ['#A8BE62', '#869C40'], ['taboule', 'taboulé', 'salade de semoule']),
  am('brick', 'Brick / böreki', 'monde', [290, 9, 25, 17], '1 brick', 100, false, ['#D9A063', '#B88042'], ['brick', 'bourek', 'borek', 'feuille de brick']),
  am('chorba', 'Chorba / harira', 'monde', [60, 3, 8, 2], '1 bol', 300, true, ['#C96B43', '#A64F2B'], ['chorba', 'harira', 'soupe marocaine']),
  am('kefta', 'Kefta / brochette d’agneau', 'viandes', [250, 20, 2, 18], '2 brochettes', 150, false, ['#9A5B3C', '#7A432A'], ['kefta', 'kofta', 'brochette agneau', 'chich kebab', 'mouton grillé']),
  am('agneau', 'Viande de mouton / agneau', 'viandes', [250, 25, 0, 17], '1 morceau', 120, false, ['#9A5B3C', '#7A432A'], ['agneau', 'mouton', 'gigot', 'viande de mouton']),
  am('tacos-mexicain', 'Tacos / burrito', 'monde', [220, 11, 25, 9], '1 pièce', 250, false, ['#D9843F', '#B8641F'], ['tacos', 'burrito', 'fajita', 'quesadilla', 'enchilada']),
  am('guacamole', 'Guacamole', 'monde', [160, 2, 9, 15], '1 portion', 80, true, ['#8DA33E', '#6C8128'], ['guacamole', 'purée d avocat']),
  am('haricots-rouges', 'Haricots rouges / noirs', 'autres', [130, 9, 22, 0.5], '1 louche', 150, true, ['#8B3A3A', '#6E2C2C'], ['haricots rouges', 'black beans', 'feijao', 'frijoles', 'chili con carne']),
  am('lait', 'Lait', 'laitiers', [62, 3.3, 4.8, 3.3], '1 verre', 250, true, ['#F3F0E6', '#D6D1BE'], ['lait', 'lait de vache', 'milk', 'lait entier', 'lait demi écrémé']),
  am('lait-poudre', 'Lait en poudre (préparé)', 'laitiers', [70, 3.5, 5.5, 3.8], '1 verre', 250, true, ['#F3F0E6', '#D6D1BE'], ['lait en poudre', 'nido', 'peak', 'lait concentré']),
  am('yaourt', 'Yaourt nature', 'laitiers', [60, 4, 5, 3], '1 pot', 125, true, ['#F3F0E6', '#D6D1BE'], ['yaourt', 'yoghourt', 'yogurt', 'yaourt nature']),
  am('yaourt-sucre', 'Yaourt sucré / aux fruits', 'laitiers', [95, 3.5, 15, 2.5], '1 pot', 125, true, ['#F3E3D0', '#D6C5B0'], ['yaourt sucré', 'yaourt aux fruits', 'danone', 'activia']),
  am('fromage-blanc', 'Fromage blanc / skyr', 'laitiers', [75, 8, 4, 3], '1 pot', 150, true, ['#F3F0E6', '#D6D1BE'], ['fromage blanc', 'skyr', 'cottage cheese', 'petit suisse']),
  am('fromage-dur', 'Fromage (gouda, cheddar, emmental)', 'laitiers', [370, 25, 1, 30], '1 portion', 40, true, ['#EFC762', '#CFA740'], ['fromage', 'gouda', 'cheddar', 'emmental', 'comté', 'gruyère', 'parmesan']),
  am('fromage-frais', 'Fromage à tartiner / mozzarella', 'laitiers', [250, 12, 3, 21], '1 portion', 50, true, ['#F6F2E6', '#D8D4C3'], ['mozzarella', 'fromage à tartiner', 'vache qui rit', 'kiri', 'feta', 'ricotta']),
  am('beurre', 'Beurre', 'laitiers', [740, 0.7, 0.6, 82], '1 noix', 10, true, ['#F2D98A', '#D4BB68'], ['beurre', 'margarine']),
  am('creme', 'Crème fraîche', 'laitiers', [290, 2.5, 3, 30], '1 cuillère', 30, true, ['#F6F1E2', '#D8D3C0'], ['creme fraiche', 'crème', 'crème liquide', 'chantilly']),
  am('glace', 'Glace / crème glacée', 'sucre', [200, 3.5, 24, 10], '2 boules', 100, true, ['#F2DDD2', '#D4BFB4'], ['glace', 'creme glacee', 'ice cream', 'sorbet', 'cornet']),
  am('oeuf-frit', 'Œuf au plat / frit', 'autres', [195, 13, 1, 15], '1 œuf', 60, false, ['#F8E9B0', '#D9CA91'], ['oeuf au plat', 'oeuf frit', 'sunny side up']),
  am('thon-boite', 'Thon en boîte', 'viandes', [130, 26, 0, 3], '1 boîte', 80, true, ['#C8B79A', '#A9987B'], ['thon en boite', 'thon conserve', 'sardine en boite', 'maquereau boite']),
  am('saumon', 'Saumon', 'viandes', [200, 22, 0, 13], '1 pavé', 130, false, ['#E99573', '#C77551'], ['saumon', 'salmon', 'saumon fumé', 'truite']),
  am('fruits-mer', 'Fruits de mer', 'viandes', [90, 18, 2, 1.5], '1 portion', 120, true, ['#8FB3C9', '#6D93A9'], ['fruits de mer', 'moules', 'calamar', 'poulpe', 'huitres', 'seiche']),
  am('lentilles', 'Lentilles', 'autres', [115, 9, 20, 0.4], '1 louche', 150, true, ['#7E6A3C', '#5F4E26'], ['lentilles', 'lentille', 'pois cassés']),
  am('pois-chiches', 'Pois chiches', 'autres', [160, 9, 27, 2.6], '1 louche', 150, true, ['#D9C089', '#B9A068'], ['pois chiches', 'chickpeas', 'garbanzo']),
  am('noix', 'Noix, amandes, noix de cajou', 'autres', [600, 20, 20, 50], '1 poignée', 30, true, ['#C9935A', '#A87740'], ['noix', 'amandes', 'cajou', 'noisettes', 'pistaches', 'noix de cajou', 'fruits secs']),
  am('legumes-vapeur', 'Légumes vapeur / sautés', 'autres', [50, 2, 8, 1], '1 portion', 150, true, ['#8FB55F', '#6D9341'], ['legumes vapeur', 'brocoli', 'haricots verts', 'courgette', 'petits pois', 'epinards', 'legumes sautes']),
  am('tomate', 'Tomate', 'autres', [20, 0.9, 3.9, 0.2], '1 tomate', 120, true, ['#D94A3D', '#B52C21'], ['tomate', 'tomates', 'tomato']),
  am('concombre', 'Concombre', 'autres', [15, 0.7, 3.6, 0.1], '1 portion', 100, true, ['#8FBF6A', '#6D9D48'], ['concombre', 'cucumber']),
  am('carotte', 'Carotte', 'autres', [35, 0.9, 8, 0.2], '1 carotte', 80, true, ['#E08534', '#BE6614'], ['carotte', 'carottes', 'carrot']),
  am('mais', 'Maïs en grains', 'cereales', [95, 3.4, 19, 1.5], '1 portion', 120, true, ['#E8C44B', '#C7A32A'], ['mais', 'maïs', 'corn', 'mais doux', 'epi de mais']),
  am('champignons', 'Champignons', 'autres', [25, 3, 1, 0.3], '1 portion', 100, true, ['#C7B49A', '#A8957B'], ['champignons', 'mushroom', 'pleurote']),
  am('olives', 'Olives', 'autres', [150, 1, 4, 15], '1 poignée', 40, true, ['#6E7B3F', '#4F5C22'], ['olives', 'olive']),
  am('pomme', 'Pomme', 'fruits', [52, 0.3, 14, 0.2], '1 pomme', 150, false, ['#D94A3D', '#B52C21'], ['pomme', 'apple']),
  am('orange', 'Orange / mandarine', 'fruits', [47, 0.9, 12, 0.1], '1 orange', 150, false, ['#F2962B', '#D3770C'], ['orange', 'mandarine', 'clementine', 'tangerine']),
  am('raisin', 'Raisin', 'fruits', [69, 0.7, 18, 0.2], '1 grappe', 120, true, ['#7A4B8C', '#5B2E6D'], ['raisin', 'raisins', 'grapes']),
  am('fraise', 'Fraise', 'fruits', [32, 0.7, 8, 0.3], '1 portion', 150, true, ['#D93A54', '#B51C36'], ['fraise', 'fraises', 'strawberry']),
  am('pasteque', 'Pastèque / melon', 'fruits', [30, 0.6, 8, 0.2], '1 tranche', 200, true, ['#E8556A', '#C6374B'], ['pasteque', 'pastèque', 'melon', 'watermelon']),
  am('goyave', 'Goyave', 'fruits', [68, 2.6, 14, 1], '1 goyave', 120, false, ['#E8A07A', '#C78159'], ['goyave', 'guava']),
  am('citron', 'Citron', 'fruits', [29, 1.1, 9, 0.3], '1 citron', 80, false, ['#F2DE4B', '#D3BF2B'], ['citron', 'lime', 'lemon']),
  am('coco', 'Noix de coco', 'fruits', [350, 3.3, 15, 33], '1 portion', 80, true, ['#F2EBDD', '#D4CDBE'], ['coco', 'noix de coco', 'coconut']),
  am('datte', 'Dattes', 'fruits', [280, 2.5, 70, 0.4], '5 dattes', 40, true, ['#8A5A3B', '#6B4229'], ['datte', 'dattes', 'dates']),
  am('corossol', 'Corossol / fruit de la passion', 'fruits', [60, 1, 15, 0.3], '1 fruit', 150, false, ['#C9D98E', '#A7B86C'], ['corossol', 'fruit de la passion', 'maracuja', 'soursop']),
  am('anacarde-pomme', 'Pomme cajou / anacarde', 'fruits', [45, 0.8, 10, 0.3], '1 fruit', 80, false, ['#F2B33B', '#D4951F'], ['pomme cajou', 'anacarde', 'pomme d anacarde']),
  am('kiwi', 'Kiwi', 'fruits', [60, 1.1, 14, 0.5], '1 kiwi', 80, false, ['#8FB55F', '#6D9341'], ['kiwi']),
  am('chocolat', 'Chocolat', 'sucre', [540, 7, 55, 32], '1 barre', 40, true, ['#5C3A24', '#3F2514'], ['chocolat', 'tablette', 'chocolat au lait', 'snickers', 'bounty', 'barre chocolatée']),
  am('biscuit', 'Biscuits / gâteaux secs', 'sucre', [470, 6, 65, 20], '4 biscuits', 40, true, ['#D9A963', '#B88942'], ['biscuit', 'biscuits', 'cookies', 'petit beurre', 'galette', 'gateau sec', 'digestive']),
  am('gateau', 'Gâteau / part de cake', 'sucre', [380, 5, 50, 17], '1 part', 100, true, ['#C98B4A', '#A66C2E'], ['gateau', 'gâteau', 'cake', 'part de gateau', 'muffin', 'brownie', 'tarte sucrée']),
  am('bonbon', 'Bonbons', 'sucre', [380, 0, 95, 0], '1 poignée', 30, true, ['#E8556A', '#C6374B'], ['bonbon', 'bonbons', 'sucette', 'chewing gum sucré', 'candy']),
  am('confiture', 'Confiture / miel', 'sucre', [290, 0.4, 70, 0], '1 cuillère', 20, true, ['#C9442E', '#A62613'], ['confiture', 'miel', 'honey', 'jam', 'nutella', 'pate a tartiner']),
  am('sucre', 'Sucre', 'sucre', [400, 0, 100, 0], '1 morceau', 5, true, ['#F6F2E6', '#D8D4C3'], ['sucre', 'sugar', 'morceau de sucre']),
  am('popcorn', 'Pop-corn', 'sucre', [420, 9, 60, 15], '1 bol', 40, true, ['#F2E2B8', '#D4C496'], ['popcorn', 'pop corn', 'mais souffle']),
  am('yaourt-glace', 'Dessert lacté / flan', 'sucre', [130, 3.5, 20, 4], '1 pot', 120, true, ['#E8CE93', '#C9AD6F'], ['flan', 'creme dessert', 'danette', 'pudding', 'mousse au chocolat', 'tiramisu']),
  am('eau', 'Eau', 'fruits', [0, 0, 0, 0], '1 verre', 250, true, ['#BBD9E8', '#99B7C6'], ['eau', 'water', 'eau minérale']),
  am('cafe', 'Café', 'fruits', [2, 0.1, 0, 0], '1 tasse', 150, true, ['#5C3A24', '#3F2514'], ['cafe', 'café', 'nescafe', 'expresso', 'coffee']),
  am('cafe-lait-sucre', 'Café ou thé au lait sucré', 'fruits', [60, 1.5, 10, 1.5], '1 tasse', 200, true, ['#B98A5E', '#97683C'], ['cafe au lait', 'the au lait', 'nescafe sucre', 'lipton sucre', 'cafe sucre']),
  am('the', 'Thé / infusion', 'fruits', [1, 0, 0, 0], '1 tasse', 200, true, ['#C9A963', '#A88942'], ['the', 'thé', 'infusion', 'tisane', 'green tea']),
  am('soda', 'Soda sucré', 'fruits', [42, 0, 10.6, 0], '1 canette', 330, true, ['#5C3A24', '#3F2514'], ['soda', 'coca', 'coca cola', 'fanta', 'sprite', 'pepsi', 'limonade', 'boisson gazeuse']),
  am('jus-fruit', 'Jus de fruit', 'fruits', [46, 0.5, 11, 0.1], '1 verre', 250, true, ['#F2962B', '#D3770C'], ['jus de fruit', 'jus d orange', 'jus de mangue', 'jus ananas', 'juice']),
  am('boisson-energie', 'Boisson énergisante', 'fruits', [45, 0, 11, 0], '1 canette', 250, true, ['#C9D94B', '#A7B82B'], ['boisson energisante', 'red bull', 'monster', 'xxl energy', 'power horse']),
  am('biere', 'Bière', 'fruits', [43, 0.5, 3.6, 0], '1 bouteille', 330, true, ['#E8B84B', '#C7982B'], ['biere', 'bière', 'beer', 'flag', 'castel', 'beaufort']),
  am('vin', 'Vin', 'fruits', [82, 0.1, 2.6, 0], '1 verre', 150, true, ['#7A2B3F', '#5B0E20'], ['vin', 'vin rouge', 'vin blanc', 'wine']),
  am('lait-vegetal', 'Lait végétal (soja, amande)', 'laitiers', [40, 1.5, 3, 2], '1 verre', 250, true, ['#EFE8DA', '#D1CABC'], ['lait de soja', 'lait d amande', 'lait vegetal', 'soy milk']),
  am('smoothie', 'Smoothie / milkshake', 'sucre', [90, 2, 15, 2.5], '1 verre', 300, true, ['#E8A0A8', '#C77F87'], ['smoothie', 'milkshake', 'frappe', 'jus mixé']),
  am('yaourt-boire', 'Yaourt à boire', 'laitiers', [75, 3, 12, 1.5], '1 bouteille', 250, true, ['#F3E3D0', '#D6C5B0'], ['yaourt a boire', 'yoplait', 'actimel', 'lait fermenté']),
  am('injera', 'Injera', 'monde', [150, 4, 30, 0.8], '1 galette', 200, true, ['#D9C9A8', '#BAAA89'], ['injera', 'enjera', 'galette ethiopienne']),
  am('doro-wat', 'Doro wat / ragoût éthiopien', 'monde', [160, 13, 6, 9], '1 portion', 250, true, ['#B04A2A', '#8D2E12'], ['doro wat', 'wot', 'ragout ethiopien', 'shiro']),
  am('pondu', 'Pondu / saka-saka (feuilles de manioc)', 'sauces', [140, 5, 7, 11], '1 louche', 150, true, ['#3F5E2A', '#2A4417'], ['pondu', 'saka saka', 'feuilles de manioc', 'mpondu', 'kisangani']),
  am('matoke', 'Matoke / banane plantain vapeur', 'cereales', [110, 1, 27, 0.3], '1 portion', 250, true, ['#E9C46A', '#CFA94B'], ['matoke', 'matooke', 'banane vapeur']),
  am('ugali', 'Ugali / sadza / nshima', 'cereales', [110, 2, 24, 0.4], '1 part', 250, true, ['#F3EFE2', '#D6D1BE'], ['ugali', 'sadza', 'nshima', 'pap maïs', 'fufu de maïs']),
  am('sukuma', 'Sukuma wiki / chou sauté', 'autres', [60, 3, 6, 3], '1 portion', 150, true, ['#8FB55F', '#6D9341'], ['sukuma wiki', 'chou sauté', 'collard greens']),
  am('koshari', 'Koshari', 'monde', [160, 6, 28, 3], '1 assiette', 350, true, ['#C9843F', '#A7641F'], ['koshari', 'koshary', 'kushari']),
  am('foul', 'Foul medames / fèves', 'autres', [110, 7, 16, 2.5], '1 bol', 250, true, ['#7E6A3C', '#5F4E26'], ['foul', 'ful medames', 'feves', 'fève égyptienne']),
  am('molokheya', 'Molokheya / corète', 'sauces', [70, 4, 6, 3.5], '1 louche', 150, true, ['#3F5E2A', '#2A4417'], ['molokheya', 'mouloukhia', 'corete', 'crincrin']),
  am('bobotie', 'Bobotie / ragoût sud-africain', 'monde', [180, 12, 10, 10], '1 part', 250, true, ['#D9A273', '#B88150'], ['bobotie', 'chakalaka', 'bunny chow']),
  am('mandazi', 'Mandazi / beignet est-africain', 'sucre', [350, 7, 45, 16], '2 pièces', 80, true, ['#D9A963', '#B88942'], ['mandazi', 'beignet est africain', 'vitumbua']),
  am('plantain-frit', 'Chips de plantain', 'monde', [500, 2, 60, 28], '1 sachet', 50, true, ['#E8B84B', '#C7982B'], ['chips de plantain', 'plantain chips', 'banane chips']),
  am('manioc-frit', 'Manioc frit', 'cereales', [270, 1.5, 38, 12], '1 portion', 180, true, ['#EFE4CF', '#D2C3A6'], ['manioc frit', 'cassava chips', 'atieke frit']),
  am('patate-frite', 'Patate douce frite', 'cereales', [230, 2, 33, 10], '1 portion', 180, true, ['#E08534', '#BE6614'], ['patate douce frite', 'sweet potato fries']),
  am('ratatouille', 'Ratatouille / légumes mijotés', 'monde', [70, 1.5, 8, 3.5], '1 portion', 200, true, ['#D9A273', '#B88150'], ['ratatouille', 'legumes mijotes', 'caponata']),
  am('risotto', 'Risotto', 'monde', [160, 4, 24, 5], '1 assiette', 300, true, ['#EEDBA8', '#CFBC86'], ['risotto', 'riz cremeux']),
  am('gnocchi', 'Gnocchi', 'monde', [160, 4, 30, 2], '1 assiette', 250, true, ['#F2E6C6', '#D4C7A3'], ['gnocchi', 'gnocchis']),
  am('polenta', 'Polenta', 'cereales', [100, 2, 22, 0.5], '1 portion', 250, true, ['#E8C44B', '#C7A32A'], ['polenta', 'semoule de mais']),
  am('blanquette', 'Blanquette / ragoût en sauce blanche', 'monde', [140, 13, 5, 8], '1 assiette', 300, true, ['#EEDBA8', '#CFBC86'], ['blanquette', 'fricassee', 'ragout creme', 'stroganoff']),
  am('pot-au-feu', 'Pot-au-feu / bœuf mijoté', 'monde', [110, 11, 6, 4.5], '1 assiette', 350, true, ['#D9A273', '#B88150'], ['pot au feu', 'boeuf bourguignon', 'goulash', 'ragout de boeuf', 'daube']),
  am('choucroute', 'Choucroute', 'monde', [130, 8, 5, 9], '1 assiette', 350, true, ['#E0D7B8', '#C1B899'], ['choucroute', 'sauerkraut']),
  am('cassoulet', 'Cassoulet / haricots à la viande', 'monde', [160, 10, 14, 7], '1 assiette', 350, true, ['#C9843F', '#A7641F'], ['cassoulet', 'haricots viande', 'baked beans']),
  am('croque-monsieur', 'Croque-monsieur', 'monde', [280, 14, 22, 15], '1 croque', 180, false, ['#E0C48B', '#C0A469'], ['croque monsieur', 'croque madame', 'toast fromage']),
  am('pate-rillettes', 'Pâté / rillettes / terrine', 'viandes', [320, 14, 1, 28], '1 portion', 50, true, ['#C09070', '#9E6E4E'], ['pate', 'paté', 'rillettes', 'terrine', 'foie gras', 'mortadelle']),
  am('saucisson', 'Saucisson / salami', 'viandes', [420, 22, 2, 36], '5 tranches', 40, true, ['#A8542F', '#85401F'], ['saucisson', 'salami', 'chorizo', 'pepperoni']),
  am('tarte-legumes', 'Tarte aux légumes / pissaladière', 'monde', [210, 6, 22, 11], '1 part', 150, true, ['#D9A273', '#B88150'], ['tarte aux legumes', 'pissaladiere', 'tarte oignon']),
  am('bruschetta', 'Bruschetta / tartine garnie', 'monde', [230, 7, 28, 10], '1 tartine', 100, false, ['#E0C48B', '#C0A469'], ['bruschetta', 'tartine', 'avocado toast', 'pain garni']),
  am('omelette-espagnole', 'Tortilla espagnole', 'monde', [180, 7, 13, 11], '1 part', 150, true, ['#F2C94C', '#D9AE2E'], ['tortilla espagnole', 'omelette pomme de terre', 'frittata']),
  am('pierogi', 'Raviolis / pierogi / tortellini', 'monde', [200, 7, 28, 6], '1 assiette', 250, true, ['#F2E6C6', '#D4C7A3'], ['raviolis', 'pierogi', 'tortellini', 'ravioli']),
  am('bibimbap', 'Bibimbap / riz coréen', 'monde', [150, 7, 22, 4], '1 bol', 350, true, ['#C96B2F', '#A54E16'], ['bibimbap', 'riz coreen']),
  am('kimchi', 'Kimchi / légumes fermentés', 'autres', [30, 1.5, 4, 0.5], '1 portion', 80, true, ['#C9442E', '#A62613'], ['kimchi', 'legumes fermentes', 'achard']),
  am('tempura', 'Tempura / beignets de légumes', 'monde', [280, 7, 28, 16], '1 portion', 120, true, ['#D9A063', '#B88042'], ['tempura', 'beignets de legumes', 'pakora', 'bhaji']),
  am('satay', 'Brochettes satay / yakitori', 'viandes', [220, 20, 5, 13], '3 brochettes', 120, false, ['#9A5B3C', '#7A432A'], ['satay', 'yakitori', 'brochette asiatique', 'sate']),
  am('rendang', 'Rendang / curry sec', 'monde', [190, 15, 6, 12], '1 portion', 250, true, ['#8A4A2A', '#6B2E14'], ['rendang', 'curry sec', 'beef rendang']),
  am('congee', 'Congee / riz bouilli clair', 'cereales', [55, 1.5, 11, 0.3], '1 bol', 350, true, ['#F3EFE2', '#D6D1BE'], ['congee', 'jook', 'riz bouilli clair', 'soupe de riz']),
  am('mochi', 'Mochi / pâtisserie asiatique', 'sucre', [250, 3, 55, 2], '2 pièces', 60, true, ['#F2DDD2', '#D4BFB4'], ['mochi', 'daifuku', 'patisserie asiatique']),
  am('edamame', 'Edamame', 'autres', [120, 11, 9, 5], '1 portion', 100, true, ['#8FB55F', '#6D9341'], ['edamame', 'feves de soja']),
  am('vermicelle-riz', 'Vermicelles de riz', 'cereales', [110, 2, 25, 0.2], '1 assiette', 250, true, ['#F3EFE2', '#D6D1BE'], ['vermicelle de riz', 'bun', 'mi fen', 'nouilles de riz']),
  am('nachos', 'Nachos', 'monde', [450, 10, 50, 24], '1 portion', 120, true, ['#E8B84B', '#C7982B'], ['nachos', 'doritos', 'tortilla chips']),
  am('cheesecake', 'Cheesecake', 'sucre', [320, 6, 30, 20], '1 part', 120, true, ['#F2E3C0', '#D4C59E'], ['cheesecake', 'gateau au fromage']),
  am('donut', 'Donut / beignet sucré', 'sucre', [420, 5, 50, 22], '1 donut', 70, false, ['#D98E6A', '#B56F4C'], ['donut', 'doughnut', 'beignet sucre']),
  am('bagel', 'Bagel', 'cereales', [270, 10, 52, 1.5], '1 bagel', 100, false, ['#E8D7B5', '#C9B48C'], ['bagel', 'pain rond']),
  am('ribs', 'Travers de porc / ribs', 'viandes', [290, 22, 5, 20], '1 portion', 200, false, ['#9A5B3C', '#7A432A'], ['ribs', 'travers de porc', 'pulled pork', 'barbecue']),
  am('cornbread', 'Pain de maïs / cornbread', 'cereales', [300, 6, 45, 10], '1 part', 80, true, ['#E8C44B', '#C7A32A'], ['cornbread', 'pain de mais']),
  am('pancake-sirop', 'Pancakes au sirop', 'sucre', [280, 6, 45, 8], '3 pancakes', 150, true, ['#E6C98F', '#C7A96D'], ['pancakes sirop', 'pancake maple']),
  am('pain-beurre', 'Pain beurre', 'cereales', [330, 9, 48, 12], '1 morceau', 120, true, ['#E8D7B5', '#C9B48C'], ['pain beurre', 'pain au beurre', 'pain margarine']),
  am('pain-perdu', 'Pain perdu / french toast', 'sucre', [250, 8, 30, 11], '2 tranches', 120, true, ['#E6C98F', '#C7A96D'], ['pain perdu', 'french toast']),
  am('beurre-cacahuete', 'Beurre de cacahuète', 'autres', [590, 25, 20, 50], '1 cuillère', 20, true, ['#C9935A', '#A87740'], ['beurre de cacahuete', 'peanut butter', 'pate d arachide tartiner']),
  am('compote', 'Compote de fruits', 'fruits', [70, 0.4, 17, 0.1], '1 pot', 100, true, ['#E8C47A', '#C9A458'], ['compote', 'purée de fruits', 'applesauce']),
  am('barre-cereales', 'Barre de céréales', 'sucre', [420, 6, 65, 14], '1 barre', 30, false, ['#D9A963', '#B88942'], ['barre de cereales', 'barre energetique', 'granola bar']),
  am('yaourt-grec', 'Yaourt grec', 'laitiers', [110, 9, 4, 6], '1 pot', 150, true, ['#F3F0E6', '#D6D1BE'], ['yaourt grec', 'greek yogurt', 'skyr epais']),
  am('bouillie-bebe', 'Bouillie infantile', 'cereales', [90, 2.5, 15, 2], '1 bol', 200, true, ['#EFE4CF', '#D2C3A6'], ['bouillie bebe', 'cerelac', 'bouillie infantile', 'blédine']),
  am('mayonnaise', 'Mayonnaise', 'sauces', [700, 1, 2, 76], '1 cuillère', 15, true, ['#F6F2E6', '#D8D4C3'], ['mayonnaise', 'mayo']),
  am('ketchup', 'Ketchup', 'sauces', [110, 1.2, 25, 0.2], '1 cuillère', 15, true, ['#D94A3D', '#B52C21'], ['ketchup', 'sauce tomate industrielle']),
  am('moutarde', 'Moutarde', 'sauces', [100, 6, 6, 6], '1 cuillère', 10, true, ['#D9C04B', '#B8A02B'], ['moutarde', 'mustard']),
  am('vinaigrette', 'Vinaigrette', 'sauces', [450, 0.5, 4, 48], '1 cuillère', 15, true, ['#C9B46A', '#A89448'], ['vinaigrette', 'sauce salade', 'sauce cesar']),
  am('sauce-soja', 'Sauce soja', 'sauces', [55, 8, 5, 0], '1 cuillère', 10, true, ['#3F2514', '#2A1708'], ['sauce soja', 'soy sauce', 'sauce nuoc mam', 'sauce huitre']),
  am('piment-sauce', 'Sauce piment / pili-pili', 'sauces', [90, 2, 10, 4], '1 cuillère', 15, true, ['#C9442E', '#A62613'], ['piment', 'pili pili', 'sauce piment', 'harissa', 'shito', 'sriracha']),
  am('bouillon-cube', 'Bouillon cube (préparé)', 'sauces', [10, 0.4, 1, 0.4], '1 bol', 200, true, ['#D9A441', '#B88326'], ['bouillon', 'maggi', 'jumbo', 'cube maggi', 'bouillon cube']),
  am('huile-olive', 'Huile d’olive', 'sauces', [880, 0, 0, 100], '1 cuillère', 12, true, ['#9CA83F', '#7B8722'], ['huile d olive', 'olive oil']),
  am('chocolat-chaud', 'Chocolat chaud / Milo', 'sucre', [80, 3, 12, 2], '1 tasse', 250, true, ['#5C3A24', '#3F2514'], ['milo', 'ovaltine', 'chocolat chaud', 'bournvita', 'chocolat au lait chaud']),
  am('bubble-tea', 'Bubble tea', 'sucre', [90, 1, 20, 1], '1 verre', 400, true, ['#C9A963', '#A88942'], ['bubble tea', 'boba', 'the aux perles']),
  am('eau-coco', 'Eau de coco', 'fruits', [20, 0.7, 4, 0.2], '1 verre', 250, true, ['#E8F2E2', '#C9D4C3'], ['eau de coco', 'coconut water']),
  am('sirop-menthe', 'Sirop dilué / grenadine', 'sucre', [50, 0, 13, 0], '1 verre', 250, true, ['#C9442E', '#A62613'], ['sirop', 'grenadine', 'sirop de menthe', 'diluted squash']),
  am('lait-concentre', 'Lait concentré sucré', 'laitiers', [320, 8, 55, 8], '1 cuillère', 20, true, ['#F3E3D0', '#D6C5B0'], ['lait concentre', 'lait concentré sucré', 'condensed milk']),
  am('whisky', 'Alcool fort', 'fruits', [250, 0, 0, 0], '1 verre', 40, true, ['#B07A2F', '#8E5A12'], ['whisky', 'vodka', 'rhum', 'gin', 'liqueur', 'sodabi']),
];

const index = new Map(aliments.map((a) => [a.id, a]));

export function trouverAliment(id: string): Aliment {
  const a = index.get(id);
  if (!a) throw new Error(`Aliment inconnu : ${id}`);
  return a;
}

export function alimentExiste(id: string): boolean {
  return index.has(id);
}

/** Retire accents et majuscules, pour comparer des saisies libres. */
export function normaliser(texte: string): string {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function rechercherAliments(requete: string, categorie: Categorie | 'tous' = 'tous'): Aliment[] {
  const q = normaliser(requete);
  return aliments.filter((a) => {
    if (categorie !== 'tous' && a.categorie !== categorie) return false;
    if (!q) return true;
    return normaliser(a.nom).includes(q) || a.synonymes.some((s) => normaliser(s).includes(q));
  });
}
