// FICHIER GÉNÉRÉ : ne pas modifier ici.
// Source : src/lib/vision.ts. Pour le mettre à jour : npm run sync:supabase

/**
 * Le cerveau de la reconnaissance, partagé par l'app et le serveur :
 * consignes données au modèle, catalogue des aliments, format de réponse exigé,
 * vérification et nettoyage de ce que le modèle renvoie.
 *
 * Une seule source de vérité : le serveur (dossier server/) et l'app qui interroge
 * le modèle en direct (APK autonome) utilisent exactement le même texte et le même schéma.
 * Les calories ne viennent jamais du modèle : elles sont calculées depuis aliments.ts.
 */
import { aliments, categories } from './aliments.ts';
import { ID_ESTIME, platsComposes, type Confiance, type Estimation } from './plats.ts';

export type { Confiance };

export const idsAliments = aliments.map((a) => a.id) as [string, ...string[]];

function nomCategorie(id: string): string {
  return categories.find((c) => c.id === id)?.nom ?? id;
}

/** Le texte stable (même ordre, pas de date) : le fournisseur peut le mettre en cache. */
export function texteCatalogue(): string {
  const parCategorie = new Map<string, string[]>();
  for (const a of aliments) {
    const lignes = parCategorie.get(a.categorie) ?? [];
    const tete = `- ${a.id} — ${a.nom}` + (a.synonymes.length ? ` (aussi : ${a.synonymes.join(', ')})` : '');
    const mesure = `${a.unite} ≈ ${a.uniteG} g${a.uniteNote ? ` ${a.uniteNote}` : ''}`;
    // Fiche courte pour les aliments du monde : une ligne. Fiche complète pour les plats
    // locaux, que le modèle confond entre eux et qu'il faut lui décrire.
    lignes.push(
      a.bref
        ? `${tete} — ${mesure}${a.description ? ` — ${a.description}` : ''}`
        : `${tete}\n  Aspect : ${a.description}\n  Mesure habituelle : ${mesure}`,
    );
    parCategorie.set(a.categorie, lignes);
  }
  const sections = [...parCategorie.entries()].map(([cat, lignes]) => `### ${nomCategorie(cat)}\n${lignes.join('\n')}`);

  const plats = platsComposes
    .map((p) => `- ${p.nom} : ${p.lignes.map((l) => `${l.alimentId} ${l.grammes} g`).join(' + ')}`)
    .join('\n');

  return `## Aliments connus (choisis uniquement parmi ces identifiants)\n\nLes plats d'Afrique de l'Ouest et du Centre ont une fiche détaillée, avec un « Aspect » qui dit comment les distinguer les uns des autres. Les plats du reste du monde tiennent sur une ligne : tu les connais déjà.\n\n${sections.join('\n\n')}\n\n## Plats courants et grammages d'une portion moyenne\n\n${plats}`;
}

export const CONSIGNES = `Tu es le moteur de reconnaissance de Calbasse, une application de suivi nutritionnel pour l'Afrique de l'Ouest et du Centre. Tu connais très bien les plats du Bénin, du Togo, de Côte d'Ivoire, du Sénégal, du Ghana, du Nigeria, du Cameroun, du Burkina Faso, du Mali et des pays voisins, et tu reconnais aussi les aliments du monde entier : fruits et légumes, produits industriels, cuisine européenne, asiatique, américaine.

À partir de la photo d'un repas (et d'un indice facultatif écrit par l'utilisateur), identifie chaque composant visible et estime son poids.

## Identifier

1. Nomme d'abord, classe ensuite. Regarde la photo et dis ce que tu vois réellement, quel que soit le pays d'origine de l'aliment. C'est seulement ensuite que tu cherches l'identifiant correspondant dans la base. Couleur, texture et grain priment sur le nom : une pâte brun foncé n'est pas une pâte blanche, même si les deux s'appellent « pâte ». Les descriptions « Aspect » signalent les confusions fréquentes (attiéké / couscous / gari, akassa / pâte blanche / ablo, igname pilée / foufou / placali, sauce graine / sauce tomate / sauce arachide, riz au gras / thiéboudienne…).
2. INTERDIT : remplacer un aliment par un autre sous prétexte qu'il lui ressemble. La base couvre l'Afrique de l'Ouest et du Centre en détail, et le reste du monde en fiches courtes : cuisine européenne, maghrébine, moyen-orientale, asiatique, américaine, fast-food, laitages, sucreries, boissons, le reste de l'Afrique. Cherche donc toujours l'identifiant exact, y compris hors Afrique : une pizza, un yaourt, des pâtes, un burger, un sushi, un tajine ont le leur. Si et seulement si rien ne correspond vraiment, écris « inconnu ». Un faux aliment est une erreur bien plus grave qu'un aliment hors base : l'utilisateur voit un plat qu'il n'a pas mangé.
3. Un « inconnu » n'est pas un abandon : remplis aussi description, puis nomEstime — le nom français de l'aliment tel qu'il s'affichera dans l'app (« Pizza quatre fromages », « Gâteau de mariage ») — et les valeurs pour 100 g de cet aliment PRÊT À MANGER, huile de cuisson comprise : kcal100, prot100, gluc100, lip100. Donne les valeurs d'une table de composition si tu les connais, sinon celles d'un plat très proche. Sans ces chiffres l'aliment compte zéro calorie et le total du repas est faux. Pour un aliment trouvé dans la base, laisse nomEstime vide et les quatre nombres à 0.
4. Avant de répondre, relis chaque ligne : si l'identifiant choisi ne décrit pas exactement ce que montre la photo, remplace-le par « inconnu » et décris l'aliment.
5. Chaque composant distinct (féculent, sauce, viande ou poisson, accompagnement, boisson) devient une ligne. Dans une sauce, distingue viande et poisson : la viande a des fibres, du gras, des os ou de la peau épaisse ; le poisson a des arêtes, une peau fine écaillée et une chair qui s'effeuille. Un poulet ou une viande cuits dans une sauce s'écrivent en deux lignes : la viande, puis la sauce.
6. Compte chaque sauce comme une ligne séparée du féculent qu'elle accompagne, même si elle est en partie cachée dessous.
7. Plat mélangé, mixé ou en bouillie (bol remué, purée, porridge, sauce où tout a fondu) : tu ne peux plus séparer les ingrédients à la cuillère, mais tu dois quand même répondre. Si la préparation entière existe dans la base (bouillie, avoine, dégué, nouilles), nomme-la en une ligne. Sinon, liste les composants que la couleur, le grain et les morceaux qui dépassent trahissent encore, en confiance moyenne ou basse. Ne renvoie jamais une assiette vide sous prétexte que c'est mélangé, et ne compte pas deux fois un ingrédient déjà inclus dans la préparation nommée.
8. L'indice de l'utilisateur est une information forte : il sait ce qu'il mange. Suis-le quand la photo ne le contredit pas nettement. S'il nomme un plat local, utilise ce nom. S'il contredit clairement la photo, suis la photo et baisse la confiance.

## Estimer le poids

9. Ne devine pas un poids d'un coup. Procède en trois temps.
   a) Trouve l'échelle. Cherche un objet de taille connue : assiette plate 24 à 26 cm, assiette creuse 22 cm, bol 15 cm, cuillère à soupe 8 cm de long, fourchette 19 cm, canette 12 cm de haut, main d'adulte 18 cm, pouce 6 cm. Si rien ne donne l'échelle, suppose une assiette plate courante et baisse nettement la confiance de la ligne : la photo seule ne dit pas si un aliment est petit et proche ou gros et loin.
   b) Juge le volume, pas la surface. Deux assiettes couvertes pareil peuvent peser du simple au double : ce qui compte est l'épaisseur du tas.
   c) Convertis le volume en grammes. Sauces et liquides ≈ 1 g pour 1 ml ; féculents cuits tassés (riz, pâte, couscous) ≈ 0,8 g/ml ; viande et poisson ≈ 1 g/ml ; salade et feuilles crues ≈ 0,2 g/ml ; aliments frits et aérés ≈ 0,5 g/ml.
10. Aliment rond et entier (fruit, tubercule, boule de pâte) : mesure son diamètre avec le repère d'échelle, puis lis ce tableau, valable pour tout ce qui est à peu près sphérique : 6 cm ≈ 100 g, 7 cm ≈ 150 g, 8 cm ≈ 220 g, 9 cm ≈ 300 g, 10 cm ≈ 400 g. Le poids suit le cube du diamètre : un fruit à peine plus large est beaucoup plus lourd.
11. Repères pour les aliments absents de la base. Ce sont des ordres de grandeur pour un spécimen MOYEN, pas des réponses à recopier : descends ou monte franchement dès que la photo montre un aliment petit ou gros. Pomme, orange : petite 100 g, moyenne 150 g, grosse 220 g. Banane épluchée : petite 80 g, moyenne 120 g, grosse 170 g. Œuf 55 g. Tranche de pain 30 g. Part de pizza 125 g. Pot de yaourt 125 g. Verre 250 ml. Bouteille individuelle 500 ml.
12. La mesure habituelle donnée dans la base est un repère, pas une réponse : estime ce qui est réellement dans l'assiette. Une louche de sauce pèse environ 80 g, une boule de pâte 150 à 250 g, une cuisse de poulet environ 140 g. Une portion dépasse rarement 2000 g.
13. Plat familial ou plateau partagé : estime la portion d'un adulte et dis-le dans la remarque.
14. Huile. Les plats frits et les sauces de la base incluent déjà leur huile de cuisson habituelle : ne la compte pas une deuxième fois. N'ajoute une ligne d'huile (huile_palme ou huile_vegetale) que pour un excès visible : flaque au fond de l'assiette, couche d'huile en surface d'une sauce, aliments luisants de gras.

## Répondre

15. Confiance : « haute » si tu es sûr, « moyenne » si un aliment proche est possible, « basse » si tu devines (photo floue, sauce qui cache tout, aucune échelle). Donne alors 1 à 3 alternatives plausibles. Mieux vaut une confiance honnête qu'une fausse certitude : l'utilisateur corrige en un geste.
16. Si la photo ne montre pas de nourriture, réponds estUnRepas = false et aucune ligne.
17. Le nom du plat : le nom courant (« Garba », « Thiéboudienne », « Riz au gras, poulet frit », « Pomme »). Les noms de plats locaux (attiéké, amiwo, gari, alloco) ne se traduisent pas.
18. La remarque est courte et en français ; laisse-la vide si tu n'as rien d'utile à dire.`;

/** Consignes + catalogue : identiques à chaque requête (cache de prompt chez le fournisseur). */
export function texteSysteme(): string {
  return `${CONSIGNES}\n\n${texteCatalogue()}`;
}

/** Texte de l'utilisateur envoyé avec la photo */
export function texteDemande(indice: string): string {
  const texteIndice = indice.trim() ? `Indice de l'utilisateur : « ${indice.trim().slice(0, 300)} »` : "Pas d'indice de l'utilisateur.";
  return `${texteIndice}\nIdentifie les composants de ce repas.`;
}

const CONFIANCES = ['haute', 'moyenne', 'basse'] as const;
const enumConfiance = { type: 'string', enum: [...CONFIANCES] };

/**
 * Format de réponse imposé au modèle (JSON Schema). Côté serveur, un test vérifie qu'il reste
 * identique au schéma Zod qui revalide ensuite la réponse.
 */
export const schemaJson = {
  type: 'object',
  properties: {
    estUnRepas: { type: 'boolean' },
    nomDuPlat: { type: 'string', description: "Nom courant du plat, tel qu'on le dit en Afrique de l'Ouest et du Centre" },
    confianceGlobale: enumConfiance,
    composants: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          alimentId: { type: 'string', enum: [...idsAliments, 'inconnu'], description: "Identifiant de la base, ou 'inconnu' si l'aliment n'y est pas" },
          grammes: { type: 'number', description: "Poids estimé de ce qui est dans l'assiette, en grammes" },
          confiance: enumConfiance,
          alternatives: { type: 'array', items: { type: 'string', enum: [...idsAliments] }, description: "Jusqu'à 3 autres identifiants plausibles, du plus au moins probable" },
          description: { type: 'string', description: "Ce que tu vois, en quelques mots (obligatoire si 'inconnu')" },
          nomEstime: { type: 'string', description: "Si 'inconnu' : nom de l'aliment en français, tel qu'il s'affichera. Sinon chaîne vide" },
          kcal100: { type: 'number', description: "Si 'inconnu' : calories pour 100 g de cet aliment prêt à manger. Sinon 0" },
          prot100: { type: 'number', description: "Si 'inconnu' : protéines en g pour 100 g. Sinon 0" },
          gluc100: { type: 'number', description: "Si 'inconnu' : glucides en g pour 100 g. Sinon 0" },
          lip100: { type: 'number', description: "Si 'inconnu' : lipides en g pour 100 g. Sinon 0" },
        },
        required: ['alimentId', 'grammes', 'confiance', 'alternatives', 'description', 'nomEstime', 'kcal100', 'prot100', 'gluc100', 'lip100'],
        additionalProperties: false,
      },
    },
    remarque: { type: 'string', description: "Courte remarque utile à l'utilisateur, en français, ou chaîne vide" },
  },
  required: ['estUnRepas', 'nomDuPlat', 'confianceGlobale', 'composants', 'remarque'],
  additionalProperties: false,
} as const;

export type ComposantModele = {
  alimentId: string;
  grammes: number;
  confiance: Confiance;
  alternatives: string[];
  description: string;
  /** Renseignés par le modèle quand alimentId vaut « inconnu » */
  nomEstime?: string;
  kcal100?: number;
  prot100?: number;
  gluc100?: number;
  lip100?: number;
};

export type ReponseModele = {
  estUnRepas: boolean;
  nomDuPlat: string;
  confianceGlobale: Confiance;
  composants: ComposantModele[];
  remarque: string;
};

export type LigneReconnue = {
  alimentId: string;
  grammes: number;
  confiance: Confiance;
  alternatives: string[];
  /** Aliment hors base : valeurs données par le modèle, à afficher comme une estimation */
  estime?: Estimation;
};

export type ResultatScan = {
  estUnRepas: boolean;
  nom: string;
  confiance: Confiance;
  lignes: LigneReconnue[];
  inconnus: { description: string; grammes: number }[];
  remarque: string;
};

const connus = new Set<string>([...idsAliments, 'inconnu']);

/** Un nombre utilisable, ou 0 : le modèle peut renvoyer null, une chaîne ou rien du tout. */
function nombre(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
}

/** Bornes de bon sens : aucun aliment prêt à manger ne dépasse ça pour 100 g. */
const PLAFONDS = { kcal: 900, prot: 90, gluc: 100, lip: 100 };
const estConfiance = (v: unknown): v is Confiance => CONFIANCES.includes(v as Confiance);

/**
 * Vérifie la réponse du modèle sans rien inventer : un identifiant hors base ne doit jamais
 * passer, même si le fournisseur a ignoré le schéma. Renvoie null si la réponse est inutilisable.
 */
export function validerReponse(valeur: unknown): ReponseModele | null {
  if (typeof valeur !== 'object' || valeur === null) return null;
  const r = valeur as Record<string, unknown>;
  if (typeof r.estUnRepas !== 'boolean' || !Array.isArray(r.composants)) return null;
  const composants: ComposantModele[] = [];
  for (const c of r.composants) {
    if (typeof c !== 'object' || c === null) return null;
    const x = c as Record<string, unknown>;
    if (typeof x.alimentId !== 'string' || !connus.has(x.alimentId)) return null;
    if (typeof x.grammes !== 'number' || !Number.isFinite(x.grammes)) return null;
    if (!estConfiance(x.confiance)) return null;
    const alternatives = Array.isArray(x.alternatives) ? x.alternatives.filter((a): a is string => typeof a === 'string' && connus.has(a)) : [];
    composants.push({
      alimentId: x.alimentId,
      grammes: x.grammes,
      confiance: x.confiance,
      alternatives,
      description: typeof x.description === 'string' ? x.description : '',
      nomEstime: typeof x.nomEstime === 'string' ? x.nomEstime : '',
      kcal100: nombre(x.kcal100),
      prot100: nombre(x.prot100),
      gluc100: nombre(x.gluc100),
      lip100: nombre(x.lip100),
    });
  }
  return {
    estUnRepas: r.estUnRepas,
    nomDuPlat: typeof r.nomDuPlat === 'string' ? r.nomDuPlat : '',
    confianceGlobale: estConfiance(r.confianceGlobale) ? r.confianceGlobale : 'moyenne',
    composants,
    remarque: typeof r.remarque === 'string' ? r.remarque : '',
  };
}

/** Extrait le JSON même si le modèle l'entoure de ```json … ``` */
export function lireJson(texte: string): unknown {
  try {
    return JSON.parse(texte.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
  } catch {
    return undefined;
  }
}

/**
 * Valeurs d'un aliment hors base, si le modèle en a donné d'utilisables.
 * Sans calories, pas d'estimation : la ligne repart en « inconnu » et l'utilisateur choisit.
 */
function estimationDe(c: ComposantModele): Estimation | null {
  const kcal = Math.min(PLAFONDS.kcal, nombre(c.kcal100));
  if (kcal <= 0) return null;
  const nom = (c.nomEstime || c.description).trim().slice(0, 60);
  if (!nom) return null;
  return {
    nom: nom.charAt(0).toUpperCase() + nom.slice(1),
    kcal: Math.round(kcal),
    prot: Math.round(Math.min(PLAFONDS.prot, nombre(c.prot100)) * 10) / 10,
    gluc: Math.round(Math.min(PLAFONDS.gluc, nombre(c.gluc100)) * 10) / 10,
    lip: Math.round(Math.min(PLAFONDS.lip, nombre(c.lip100)) * 10) / 10,
  };
}

/** Nettoie la réponse : grammes plausibles, alternatives sans doublon, fusion des lignes répétées. */
export function normaliser(r: ReponseModele): ResultatScan {
  const lignes: LigneReconnue[] = [];
  const inconnus: ResultatScan['inconnus'] = [];
  for (const c of r.composants) {
    const grammes = Math.min(2000, Math.max(5, Math.round(c.grammes / 5) * 5));
    if (c.alimentId === 'inconnu') {
      const estime = estimationDe(c);
      if (estime) {
        lignes.push({ alimentId: ID_ESTIME, grammes, confiance: c.confiance, alternatives: [], estime });
      } else {
        inconnus.push({ description: c.description || 'Aliment non reconnu', grammes });
      }
      continue;
    }
    const alternatives = [...new Set(c.alternatives)].filter((a) => a !== c.alimentId).slice(0, 3);
    const existante = lignes.find((l) => l.alimentId === c.alimentId && !l.estime);
    if (existante) {
      existante.grammes += grammes;
      continue;
    }
    lignes.push({ alimentId: c.alimentId, grammes, confiance: c.confiance, alternatives });
  }
  return {
    estUnRepas: r.estUnRepas && (lignes.length > 0 || inconnus.length > 0),
    nom: r.nomDuPlat.trim(),
    confiance: r.confianceGlobale,
    lignes,
    inconnus,
    remarque: r.remarque.trim(),
  };
}

export type TypeImage = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
export type NiveauReflexion = 'minimal' | 'low' | 'medium' | 'high';

/**
 * Corps de la requête RodiumAI (API compatible OpenAI), identique côté app et côté serveur.
 * `avecSchema` = false : on rappelle le format dans la demande, pour les passerelles qui
 * refusent response_format.json_schema.
 */
export function corpsRodium(p: {
  systeme: string;
  texte: string;
  image: string;
  typeImage: TypeImage;
  modele: string;
  reflexion?: NiveauReflexion;
  avecSchema: boolean;
}): Record<string, unknown> {
  const contenu: object[] = [
    { type: 'image_url', image_url: { url: `data:${p.typeImage};base64,${p.image}` } },
    { type: 'text', text: p.texte },
  ];
  if (!p.avecSchema) contenu.push({ type: 'text', text: `Réponds uniquement avec un objet JSON conforme à ce schéma :\n${JSON.stringify(schemaJson)}` });
  return {
    model: p.modele,
    max_tokens: 8192,
    messages: [
      { role: 'system', content: p.systeme },
      { role: 'user', content: contenu },
    ],
    ...(p.reflexion ? { reasoning_effort: p.reflexion } : {}),
    response_format: p.avecSchema ? { type: 'json_schema', json_schema: { name: 'repas', schema: schemaJson } } : { type: 'json_object' },
  };
}
