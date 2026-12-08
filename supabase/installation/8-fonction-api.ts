// Calbasse : fonction « api ». À coller en entier dans Supabase → Edge Functions → fonction « api » (éditeur), puis Deploy.
// Penser à désactiver « Verify JWT » dans les réglages de la fonction (la fonction vérifie elle-même les connexions).
// FICHIER GÉNÉRÉ depuis supabase/functions/api/ : ne pas modifier ici (npm run installation).

// supabase/functions/api/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// supabase/functions/api/cinetpay.ts
var ErreurCinetPay = class extends Error {
};
async function creerPaiementCinetPay(config2, d, http = fetch) {
  const reponse = await http(`${config2.urlApi}/payment`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apikey: config2.apiKey,
      site_id: config2.siteId,
      transaction_id: d.transactionId,
      amount: d.montant,
      // doit être un multiple de 5
      currency: "XOF",
      description: d.description,
      notify_url: `${config2.urlPublique}/cinetpay/notification`,
      return_url: `${config2.urlPublique}/cinetpay/retour`,
      channels: "ALL",
      // Mobile Money, cartes, wallets
      lang: "fr",
      metadata: d.compteId
    })
  });
  const donnees = await reponse.json().catch(() => ({}));
  if (donnees.code !== "201" || !donnees.data?.payment_url) {
    throw new ErreurCinetPay(`Cr\xE9ation du paiement refus\xE9e : ${donnees.code ?? reponse.status} ${donnees.message ?? ""} ${donnees.description ?? ""}`.trim());
  }
  return donnees.data.payment_url;
}
async function verifierPaiementCinetPay(config2, transactionId, http = fetch) {
  const reponse = await http(`${config2.urlApi}/payment/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apikey: config2.apiKey, site_id: config2.siteId, transaction_id: transactionId })
  });
  const donnees = await reponse.json().catch(() => ({}));
  const statut = donnees.data?.status;
  return {
    accepte: donnees.code === "00" && statut === "ACCEPTED",
    echoue: statut === "REFUSED" || statut === "CANCELED",
    montant: donnees.data?.amount !== void 0 ? Number(donnees.data.amount) : null,
    devise: donnees.data?.currency ?? null,
    brut: donnees
  };
}

// supabase/functions/api/saspay.ts
var ErreurSasPay = class extends Error {
  statut;
  code;
  constructor(message, statut, code = "autre") {
    super(message);
    this.statut = statut;
    this.code = code;
  }
};
async function appeler(config2, chemin, init, http) {
  let reponse;
  try {
    reponse = await http(`${config2.urlApi}${chemin}`, {
      ...init,
      headers: { Authorization: `Bearer ${config2.cle}`, "Content-Type": "application/json", ...init.headers ?? {} }
    });
  } catch {
    throw new ErreurSasPay("SasPay est injoignable.", 0, "reseau");
  }
  const brut = await reponse.json().catch(() => ({}));
  if (reponse.status < 200 || reponse.status >= 300) {
    const e = brut.error;
    throw new ErreurSasPay(e?.message ?? `SasPay a refus\xE9 la demande (${reponse.status}).`, reponse.status, e?.code ?? "autre");
  }
  const d = brut.data;
  return d && typeof d === "object" ? d : brut;
}
function montantSasPay(francs) {
  return `${Math.round(francs)}.00`;
}
async function creerCheckout(config2, d, http = fetch) {
  const data = await appeler(
    config2,
    "/checkout-sessions/",
    {
      method: "POST",
      body: JSON.stringify({
        amount: montantSasPay(d.montant),
        currency: config2.devise,
        description: d.description,
        customer_email: d.email,
        customer_name: d.nom,
        return_url: config2.urlRetour,
        fee_charge_mode: config2.modeFrais,
        metadata: { reference: d.reference }
      })
    },
    http
  );
  const url = typeof data.checkout_url === "string" ? data.checkout_url : "";
  const sessionId = typeof data.id === "string" ? data.id : "";
  if (!url || !sessionId) throw new ErreurSasPay("SasPay n\u2019a pas renvoy\xE9 de page de paiement.", 502, "reponse_inattendue");
  return { sessionId, url };
}
function lireStatut(valeur) {
  return typeof valeur === "string" ? valeur.toUpperCase() : "";
}
async function verifierCheckout(config2, sessionId, http = fetch) {
  const data = await appeler(config2, `/checkout-sessions/${encodeURIComponent(sessionId)}/status/`, { method: "GET" }, http);
  const session = lireStatut(data.status);
  const transaction = lireStatut(data.transaction_status);
  return {
    accepte: transaction === "SUCCESS",
    // Une session expirée ou annulée ne mènera jamais à un paiement, même sans transaction.
    echoue: transaction === "FAILED" || transaction === "CANCELLED" || !transaction && (session === "EXPIRED" || session === "CANCELLED"),
    net: null,
    devise: null,
    transactionId: typeof data.transaction_id === "string" ? data.transaction_id : null,
    brut: data
  };
}
async function verifierPaiement(config2, paiementId, http = fetch) {
  const data = await appeler(config2, `/payments/${encodeURIComponent(paiementId)}/verify/`, { method: "GET" }, http);
  const statut = lireStatut(data.status);
  const net = data.net_amount;
  return {
    accepte: statut === "SUCCESS",
    echoue: statut === "FAILED" || statut === "CANCELLED",
    net: typeof net === "string" || typeof net === "number" ? Number(net) : null,
    devise: typeof data.currency === "string" ? data.currency : null,
    transactionId: paiementId,
    brut: data
  };
}
var TOLERANCE_SECONDES = 300;
function hexVersOctets(hex) {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
function memeSignature(a, b) {
  const x = hexVersOctets(a);
  const y = hexVersOctets(b);
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function webhookValide(secret, corps, signature, horodatage, maintenant = Date.now()) {
  if (!secret || !signature || !horodatage) return false;
  const t = Number(horodatage);
  if (!Number.isFinite(t)) return false;
  if (Math.abs(Math.floor(maintenant / 1e3) - t) > TOLERANCE_SECONDES) return false;
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sceau = await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(`${horodatage}.${corps}`));
  const attendue = Array.from(new Uint8Array(sceau)).map((o) => o.toString(16).padStart(2, "0")).join("");
  return memeSignature(signature.trim().toLowerCase(), attendue);
}
function lireEvenement(corps) {
  let brut;
  try {
    brut = JSON.parse(corps);
  } catch {
    return null;
  }
  const type = typeof brut.event === "string" ? brut.event : "";
  if (!type) return null;
  const d = brut.data && typeof brut.data === "object" ? brut.data : {};
  const meta = d.metadata && typeof d.metadata === "object" ? d.metadata : {};
  const net = d.net_amount;
  return {
    type,
    reference: typeof meta.reference === "string" ? meta.reference : typeof d.reference === "string" ? d.reference : null,
    transactionId: typeof d.id === "string" ? d.id : null,
    net: typeof net === "string" || typeof net === "number" ? Number(net) : null,
    devise: typeof d.currency === "string" ? d.currency : null
  };
}

// supabase/functions/_shared/aliments.ts
var categories = [
  { id: "tous", nom: "Tous" },
  { id: "cereales", nom: "P\xE2tes et c\xE9r\xE9ales" },
  { id: "sauces", nom: "Sauces" },
  { id: "viandes", nom: "Viandes et poissons" },
  { id: "autres", nom: "\u0152ufs, haricots et autres" },
  { id: "monde", nom: "Plats du monde" },
  { id: "laitiers", nom: "Laitages" },
  { id: "sucre", nom: "Sucr\xE9 et boissons" },
  { id: "fruits", nom: "Fruits et boissons" }
];
function al(id, nom, categorie, [kcal, prot, gluc, lip], unite, uniteG, source, suitPortion, [couleur, contour], synonymes, description, uniteNote) {
  return { id, nom, categorie, kcal, prot, gluc, lip, unite, uniteG, uniteNote, source, suitPortion, couleur, contour, synonymes, description };
}
function am(id, nom, categorie, macros, unite, uniteG, suitPortion, couleurs, synonymes, description = "") {
  return { ...al(id, nom, categorie, macros, unite, uniteG, E, suitPortion, couleurs, synonymes, description), bref: true };
}
var F = "FAO/INFOODS";
var E = "estime";
var aliments = [
  // ——— Pâtes, céréales, tubercules ———
  al(
    "attieke",
    "Atti\xE9k\xE9",
    "cereales",
    [150, 1, 35, 0.3],
    "1 louche",
    120,
    F,
    true,
    ["#F1E3B8", "#E3CF94"],
    ["attieke", "atieke", "garba", "acheke"],
    "Semoule de manioc ferment\xE9e cuite \xE0 la vapeur : petits grains blanc cass\xE9 \xE0 jaune p\xE2le, l\xE9g\xE8rement collants, en tas a\xE9r\xE9. Grains plus irr\xE9guliers et plus mats que le couscous de bl\xE9 ; plus gros, humides et cuits que le gari (sec, fin, cr\xE8me)."
  ),
  al(
    "akassa",
    "Akassa",
    "cereales",
    [100, 2, 22, 0.5],
    "1 boule",
    150,
    F,
    true,
    ["#E9DCC6", "#D2C1A3"],
    ["akassa", "agidi", "eko", "akasan"],
    "P\xE2te de ma\xEFs ferment\xE9e blanche, lisse, ferme, souvent servie emball\xE9e ou moul\xE9e en pav\xE9/boule dans une feuille. Plus blanche, plus lisse et plus g\xE9lifi\xE9e que la p\xE2te blanche (owo) ; l'ablo est en petits pains spongieux."
  ),
  al(
    "pate-rouge",
    "P\xE2te rouge",
    "cereales",
    [110, 2, 22, 1.5],
    "1 boule",
    200,
    F,
    true,
    ["#C9532B", "#A7411D"],
    ["pate rouge", "amiwo", "amiw\xF4", "djinkoum\xE9", "djenkoume"],
    "P\xE2te de ma\xEFs cuite dans un bouillon de tomate et d'huile : boule ou d\xF4me ORANGE-ROUGE (couleur de sauce tomate), lisse et brillante, souvent avec poulet ou poisson frit. \xC0 ne pas confondre avec l'eba, qui est JAUNE vif et granuleux, ni avec le riz au gras (grains visibles)."
  ),
  al(
    "pate-blanche",
    "P\xE2te blanche (ma\xEFs)",
    "cereales",
    [105, 2, 23, 0.6],
    "1 boule",
    200,
    E,
    true,
    ["#F4EEDC", "#DCD2B6"],
    ["pate", "p\xE2te", "owo", "wo", "ugali", "sadza", "nshima"],
    "P\xE2te \xE9paisse de farine de ma\xEFs : boule ou galette blanc cr\xE8me, MATE, \xE0 la surface l\xE9g\xE8rement irr\xE9guli\xE8re, qu'on d\xE9coupe \xE0 la main, servie surtout avec sauce gombo, sauce l\xE9gumes ou sauce arachide au B\xE9nin et au Togo. Plus mate et plus friable que l'igname pil\xE9e (lisse et brillante) ou l'akassa."
  ),
  al(
    "to-mil",
    "T\xF4 (mil ou sorgho)",
    "cereales",
    [110, 3, 23, 1],
    "1 boule",
    250,
    E,
    true,
    ["#C9B48C", "#A9946C"],
    ["to", "t\xF4", "toh", "tuo zaafi", "tz", "t\xF4 de mil"],
    "P\xE2te de mil, de sorgho ou de ma\xEFs du Sahel : boule beige, grise ou brun clair, plus terne que la p\xE2te de ma\xEFs blanche, servie avec une sauce gluante (gombo, feuilles, baobab)."
  ),
  al(
    "igname-pilee",
    "Igname pil\xE9e",
    "cereales",
    [120, 2, 28, 0.2],
    "1 boule",
    200,
    F,
    true,
    ["#EFE0B8", "#DCC892"],
    ["igname pilee", "agoun", "pounded yam", "iyan", "foutou igname"],
    "Igname bouillie puis pil\xE9e : boule ou forme allong\xE9e BLANC PUR \xE0 ivoire, tr\xE8s lisse, \xE9lastique et l\xE9g\xE8rement brillante, sans grain, souvent pos\xE9e \xE0 c\xF4t\xE9 d'une sauce feuilles (efo riro), egusi ou sauce graine. C'est la p\xE2te blanche la plus courante avec ces sauces ; le foufou de manioc est plus gris et collant, la p\xE2te de ma\xEFs plus mate et cr\xE8me."
  ),
  al(
    "foutou-banane",
    "Foutou banane",
    "cereales",
    [150, 1.2, 36, 0.3],
    "1 boule",
    250,
    E,
    true,
    ["#E9C46A", "#CFA94B"],
    ["foutou banane", "foutou", "foufou banane", "fufu plantain"],
    "Banane plantain (parfois avec manioc) pil\xE9e : boule lisse JAUNE P\xC2LE \xE0 orang\xE9e, compacte et collante, sans grain, servie avec sauce graine ou sauce arachide en C\xF4te d'Ivoire. L'eba est plus jaune vif et granuleux."
  ),
  al(
    "telibo",
    "T\xE9libo / amala",
    "cereales",
    [120, 1.5, 28, 0.3],
    "1 boule",
    250,
    E,
    true,
    ["#6E5A4E", "#54443A"],
    ["telibo", "t\xE9libo", "amala", "lafun", "pate noire", "p\xE2te noire", "pate de cossette", "kokonte", "konkonte"],
    "P\xE2te de cossettes d'igname (ou de manioc) s\xE9ch\xE9es : boule lisse brun gris \xE0 presque noire, brillante, tr\xE8s diff\xE9rente des p\xE2tes blanches. Servie avec sauce feuilles (ewedu), gbegiri ou sauce tomate et viandes."
  ),
  al(
    "foufou",
    "Foufou (manioc)",
    "cereales",
    [160, 1.5, 38, 0.3],
    "1 boule",
    200,
    E,
    true,
    ["#F6F0E2", "#DED3BA"],
    ["foufou", "fufu", "water fufu", "kpokpo", "chikwangue"],
    "P\xE2te de manioc ferment\xE9e : boule blanc GRIS\xC2TRE, un peu translucide et collante, odeur de fermentation. Plus grise et plus terne que l'igname pil\xE9e, qui est d'un blanc pur et brillant."
  ),
  al(
    "placali",
    "Placali",
    "cereales",
    [120, 0.5, 29, 0.2],
    "1 boule",
    250,
    E,
    true,
    ["#EDE8DA", "#CFC7B0"],
    ["placali", "placaly"],
    "P\xE2te de manioc ferment\xE9e ivoirienne, tr\xE8s lisse, \xE9lastique et luisante, blanc gris, servie dans une assiette creuse avec sauce claire, kop\xE8 ou gombo."
  ),
  al(
    "eba",
    "Eba (gari cuit)",
    "cereales",
    [160, 1, 38, 0.3],
    "1 boule",
    200,
    E,
    true,
    ["#EAD39A", "#CDB570"],
    ["eba", "gari cuit", "piron", "piron blanc"],
    "Gari m\xE9lang\xE9 \xE0 l'eau chaude : boule ou rouleau JAUNE vif (gari jaune \xE0 l'huile rouge) ou blanc cass\xE9, surface finement GRANULEUSE ou sabl\xE9e, parfois d\xE9coup\xE9 en tranches ou en boules par 2 ou 3. Servi avec egusi, sauce gombo, sauce feuilles ou viande. Appel\xE9 piron au B\xE9nin et au Togo. Plus jaune et plus granuleux que l'igname pil\xE9e ou la p\xE2te blanche ; la p\xE2te rouge est orange-rouge et lisse ; le piron rouge, cuit dans la sauce tomate, est orange."
  ),
  al(
    "piron-rouge",
    "Piron rouge",
    "cereales",
    [190, 1.5, 35, 5],
    "1 boule",
    150,
    E,
    true,
    ["#E8A04A", "#C98330"],
    ["piron rouge", "gari rouge", "gari \xE0 la sauce", "eba rouge"],
    "Gari cuit dans une sauce tomate \xE0 l'huile rouge (B\xE9nin, Togo) : boules ou d\xF4mes ORANGE \xE0 jaune-orang\xE9, surface GRANULEUSE et sabl\xE9e, souvent servis par 2 ou 3 avec viande de ch\xE8vre ou de mouton grill\xE9e, oignons, tomate et piment. Plus orange et plus gras que l'eba simple ; la p\xE2te rouge (amiwo) est lisse, sans grains."
  ),
  al(
    "banku",
    "Banku",
    "cereales",
    [120, 2, 26, 1],
    "1 boule",
    200,
    E,
    true,
    ["#EFE7D2", "#D6CBAE"],
    ["banku", "akple", "akpl\xE9"],
    "P\xE2te ferment\xE9e de ma\xEFs et manioc : boule blanc cass\xE9 lisse, un peu collante, souvent avec sauce gombo, piment et poisson."
  ),
  al(
    "kenkey",
    "Kenkey",
    "cereales",
    [130, 2.5, 28, 1],
    "1 boule",
    200,
    E,
    true,
    ["#E4D7B6", "#C3B38A"],
    ["kenkey", "dokounou", "dokunu", "komi"],
    "P\xE2te de ma\xEFs ferment\xE9e cuite dans des feuilles (ma\xEFs ou bananier) : boule ou cylindre ferme, beige, surface marqu\xE9e par la feuille, souvent servie avec poisson frit et piment."
  ),
  al(
    "ablo",
    "Ablo",
    "cereales",
    [200, 4, 42, 1],
    "3 pi\xE8ces",
    150,
    E,
    true,
    ["#F7F1E1", "#DED4B9"],
    ["ablo", "abolo"],
    "Petits pains de ma\xEFs (ou riz) cuits \xE0 la vapeur, ronds, blancs, spongieux et l\xE9g\xE8rement sucr\xE9s, servis par 3 \xE0 6 avec poisson frit et sauce tomate-piment."
  ),
  al(
    "gari",
    "Gari",
    "cereales",
    [360, 1, 85, 0.5],
    "1 bol",
    100,
    F,
    true,
    ["#E8C98A", "#CFAE6B"],
    ["gari", "tapioca", "garri"],
    "Semoule de manioc grill\xE9e, s\xE8che, en grains fins jaune p\xE2le ou cr\xE8me, saupoudr\xE9e sur les haricots ou tremp\xE9e dans l'eau. Grains plus fins et plus secs que l'atti\xE9k\xE9.",
    "(sec)"
  ),
  al(
    "baton-manioc",
    "B\xE2ton de manioc",
    "cereales",
    [160, 1, 38, 0.3],
    "1 b\xE2ton",
    150,
    E,
    true,
    ["#E8E1CC", "#C7BC9C"],
    ["baton de manioc", "miondo", "bobolo", "chikwangue", "kwanga"],
    "P\xE2te de manioc ferment\xE9e enroul\xE9e dans des feuilles : b\xE2ton cylindrique, blanc gris \xE0 translucide, tr\xE8s lisse et \xE9lastique."
  ),
  al(
    "riz-au-gras",
    "Riz au gras",
    "cereales",
    [155, 3, 23.7, 5.2],
    "1 assiette",
    300,
    F,
    true,
    ["#F1D9A0", "#D9B96C"],
    ["riz au gras", "riz gras", "jollof", "jollof rice", "riz rouge", "zame", "benachin"],
    "Riz cuit dans une sauce tomate-oignon huileuse : grains s\xE9par\xE9s, orange \xE0 rouge orang\xE9, luisants, parfois avec morceaux de l\xE9gumes. Plus rouge et plus gras que le riz blanc ; le riz du thi\xE9boudienne est plus brun-orang\xE9 et servi avec poisson et gros l\xE9gumes."
  ),
  al(
    "riz-thieb",
    "Riz thi\xE9boudienne",
    "cereales",
    [175, 3.5, 28, 5.5],
    "1 assiette",
    300,
    E,
    true,
    ["#D9A066", "#B9824A"],
    ["thieboudienne", "thi\xE9boudienne", "ceebu jen", "tieb", "thieb", "riz au poisson"],
    "Riz bris\xE9 cuit dans le bouillon de poisson \xE0 la tomate : grains fins cass\xE9s, brun orang\xE9, avec cro\xFBte (xoon) parfois ; servi en plat large avec poisson farci, manioc, chou, carotte, aubergine."
  ),
  al(
    "riz-blanc",
    "Riz blanc",
    "cereales",
    [130, 2.7, 28, 0.3],
    "1 assiette",
    250,
    F,
    true,
    ["#FBF8F0", "#E3DCCB"],
    ["riz blanc", "riz", "riz sauce", "riz nature", "riz bouilli", "riz basmati", "riz vapeur"],
    "Riz nature cuit, grains blancs. Ce que la sauce pos\xE9e dessus recouvre reste blanc."
  ),
  al(
    "waakye",
    "Waakye / riz-haricot",
    "cereales",
    [150, 5, 28, 1.5],
    "1 assiette",
    300,
    E,
    true,
    ["#8E5B48", "#6F4434"],
    ["waakye", "ayimolou", "riz haricot", "riz au haricot", "watche", "atassi riz"],
    "Riz cuit avec des haricots (ni\xE9b\xE9) : grains brun-rouge \xE0 violac\xE9s parsem\xE9s de haricots, souvent avec spaghetti, gari, \u0153uf, sauce tomate-piment (shito)."
  ),
  al(
    "fonio",
    "Fonio",
    "cereales",
    [120, 2, 26, 0.5],
    "1 assiette",
    200,
    E,
    true,
    ["#EFE3C4", "#D3C29C"],
    ["fonio", "findi"],
    "Tr\xE8s petites graines cuites, plus fines que le couscous, beige clair, l\xE9g\xE8res et a\xE9r\xE9es."
  ),
  al(
    "couscous-mil",
    "Couscous de mil (thi\xE9r\xE9)",
    "cereales",
    [130, 3.5, 27, 1],
    "1 assiette",
    250,
    E,
    true,
    ["#B9A27C", "#977F5A"],
    ["thiere", "thi\xE9r\xE9", "cere", "couscous de mil", "couscous"],
    "Couscous de mil : petits grains gris-beige \xE0 brun, plus fonc\xE9s que l'atti\xE9k\xE9, souvent avec sauce maf\xE9 ou viande."
  ),
  al(
    "spaghetti",
    "Spaghetti",
    "cereales",
    [160, 5.5, 31, 1.5],
    "1 assiette",
    250,
    E,
    true,
    ["#EBC873", "#D2AD55"],
    ["spaghetti", "spaghettis", "pates", "p\xE2tes", "macaroni", "spaghetti saut\xE9", "tagliatelle", "penne"],
    "P\xE2tes longues (ou macaroni), souvent saut\xE9es \xE0 la tomate et \xE0 l'huile, ORANG\xC9ES et droites. Les nouilles instantan\xE9es (Indomie) sont jaune p\xE2le et ondul\xE9es : ce n'est pas le m\xEAme aliment."
  ),
  al(
    "alloco",
    "Alloco",
    "cereales",
    [250, 1.5, 32, 13],
    "1 portion",
    150,
    E,
    true,
    ["#E59B3A", "#C67D22"],
    ["alloco", "aloco", "dodo", "plantain frit", "banane frite", "kelewele"],
    "Banane plantain m\xFBre frite : rondelles ou d\xE9s jaune-orange \xE0 brun caram\xE9lis\xE9, brillants d'huile."
  ),
  al(
    "nouilles",
    "Nouilles instantan\xE9es",
    "cereales",
    [150, 3.5, 20, 6.5],
    "1 sachet",
    210,
    E,
    true,
    ["#EBD07A", "#CDAF55"],
    ["nouilles", "nouille", "indomie", "nouilles instantan\xE9es", "ramen", "noodles", "mama noodles", "nouilles chinoises"],
    "Nouilles instantan\xE9es (Indomie) : longues nouilles fines JAUNE P\xC2LE et ONDUL\xC9ES, souvent servies avec \u0153uf, oignon \xE9minc\xE9 et piment. Plus claires et plus fris\xE9es que les spaghetti saut\xE9s, qui sont droits et orang\xE9s par la tomate."
  ),
  al(
    "avoine",
    "Bouillie de flocons d'avoine",
    "cereales",
    [95, 3.5, 15, 2.5],
    "1 bol",
    300,
    E,
    true,
    ["#EFE4CF", "#D2C3A6"],
    ["avoine", "flocons d'avoine", "flocons davoine", "oats", "oatmeal", "porridge", "porridge avoine", "bouillie d'avoine", "quaker"],
    "Flocons d'avoine cuits \xE0 l'eau ou au lait : bouillie \xC9PAISSE BEIGE CLAIR \xE0 blanc cr\xE8me, grumeleuse, o\xF9 l'on distingue encore des flocons plats. Servie au bol, souvent sucr\xE9e, parfois avec banane ou lait. Se confond avec la bouillie de mil (plus lisse, plus fonc\xE9e, plus liquide) et avec le d\xE9gu\xE9 (petits grains ronds dans du lait caill\xE9)."
  ),
  al(
    "banane-plantain",
    "Banane plantain bouillie",
    "cereales",
    [120, 1, 31, 0.2],
    "1 banane",
    180,
    E,
    true,
    ["#E9C46A", "#CFA94B"],
    ["plantain", "banane bouillie", "plantain bouilli", "plantain brais\xE9", "bole", "boli"],
    "Plantain bouilli ou brais\xE9 : gros tron\xE7ons jaunes (bouilli) ou \xE0 peau noircie (brais\xE9, boli), sans huile apparente."
  ),
  al(
    "igname-bouillie",
    "Igname bouillie",
    "cereales",
    [115, 1.5, 27, 0.2],
    "2 morceaux",
    200,
    E,
    true,
    ["#F1E6C8", "#D8C99F"],
    ["igname", "igname bouillie", "yam"],
    "Gros morceaux d'igname cuits \xE0 l'eau, blancs \xE0 jaune p\xE2le, farineux, aux bords nets."
  ),
  al(
    "igname-frite",
    "Igname frite",
    "cereales",
    [230, 2, 32, 10],
    "1 portion",
    150,
    E,
    true,
    ["#E8C27A", "#C9A158"],
    ["igname frite", "yam frite", "dundu", "yam chips"],
    "B\xE2tonnets ou tranches d'igname frits, dor\xE9s, plus \xE9pais et plus p\xE2les que les frites de pomme de terre."
  ),
  al(
    "patate-douce",
    "Patate douce",
    "cereales",
    [90, 1.6, 21, 0.1],
    "1 morceau",
    150,
    E,
    true,
    ["#E8955A", "#C8763E"],
    ["patate douce", "patate"],
    "Patate douce bouillie ou brais\xE9e, chair orange ou blanche."
  ),
  al(
    "frites",
    "Frites",
    "cereales",
    [300, 3, 38, 15],
    "1 portion",
    150,
    E,
    true,
    ["#F0C35A", "#D2A33C"],
    ["frites", "frites de pomme de terre", "chips frites", "french fries", "pommes allumettes"],
    "Frites de pomme de terre dor\xE9es, fines et r\xE9guli\xE8res."
  ),
  al(
    "pain",
    "Pain",
    "cereales",
    [270, 9, 53, 2],
    "1 demi-baguette",
    125,
    F,
    true,
    ["#D9A15B", "#B98340"],
    ["pain", "baguette", "tapalapa", "pain de mie"],
    "Pain de type baguette ou tapalapa, cro\xFBte dor\xE9e, souvent fourr\xE9 (omelette, haricot, viande)."
  ),
  al(
    "beignets",
    "Beignets (puff-puff)",
    "cereales",
    [350, 6, 45, 16],
    "3 beignets",
    90,
    E,
    true,
    ["#C98A3E", "#A86E28"],
    ["beignet", "beignets", "puff puff", "puff-puff", "botokoin", "gbofloto", "bofrot", "mikate", "yovo doko", "chin chin"],
    "Boules de p\xE2te de farine frites, brun dor\xE9, rondes et gonfl\xE9es, int\xE9rieur blanc moelleux."
  ),
  al(
    "bouillie",
    "Bouillie (mil ou ma\xEFs)",
    "cereales",
    [60, 1.5, 12, 0.5],
    "1 bol",
    300,
    E,
    true,
    ["#E6D3AE", "#C8B38A"],
    ["bouillie", "koko", "hausa koko", "akassan", "ogi", "pap", "bouillie de mil", "kossam"],
    "Bouillie liquide de mil ou ma\xEFs ferment\xE9, beige \xE0 brun clair, servie au bol, souvent avec beignets."
  ),
  // ——— Sauces ———
  al(
    "sauce-tomate",
    "Sauce tomate",
    "sauces",
    [117, 1.7, 8.3, 9],
    "1 louche",
    60,
    E,
    true,
    ["#C4421C", "#A8371A"],
    ["sauce tomate", "tomate", "sauce rouge", "stew", "shito", "sauce piment\xE9e tomate"],
    "Sauce rouge vif d'huile, tomate, oignon et piment, brillante, sans grains ni feuilles."
  ),
  al(
    "sauce-gombo",
    "Sauce gombo",
    "sauces",
    [60, 2, 5, 3.5],
    "1 louche",
    80,
    F,
    true,
    ["#7E8F3A", "#65742B"],
    ["gombo", "sauce gombo", "okra", "okro", "fetri", "ademe gombo", "sauce gluante", "kop\xE8"],
    "Sauce verte gluante et filante avec rondelles ou morceaux de gombo, souvent avec poisson fum\xE9 ou crabe."
  ),
  al(
    "sauce-graine",
    "Sauce graine",
    "sauces",
    [150, 3, 4, 14],
    "1 louche",
    80,
    F,
    true,
    ["#B5481F", "#93381A"],
    ["sauce graine", "graine", "noix de palme", "banga", "banga soup", "sauce palme", "palm nut soup", "aboloo"],
    "Sauce \xE0 la pulpe de noix de palme : rouge-orang\xE9 profond \xE0 brun-rouge, \xE9paisse, velout\xE9e et huileuse, plus fonc\xE9e et plus cr\xE9meuse que la sauce tomate."
  ),
  al(
    "sauce-arachide",
    "Sauce arachide",
    "sauces",
    [180, 6, 7, 15],
    "1 louche",
    80,
    E,
    true,
    ["#A86A35", "#8A5326"],
    ["arachide", "maf\xE9", "mafe", "domoda", "sauce cacahuete", "groundnut soup", "tigad\xE8gu\xE8na", "sauce arachide"],
    "Sauce \xE0 la p\xE2te d'arachide : brun-orang\xE9, \xE9paisse et opaque, avec huile rouge en surface ; souvent avec viande et gros l\xE9gumes (maf\xE9)."
  ),
  al(
    "sauce-feuilles",
    "Sauce feuilles",
    "sauces",
    [90, 3, 4, 7],
    "1 louche",
    80,
    E,
    true,
    ["#3F6B2E", "#2F5422"],
    ["feuilles", "sauce feuilles", "legumes", "l\xE9gumes", "gboma", "crincrin", "ad\xE9m\xE8", "\xE9pinards", "sauce verte", "baobab", "lalo", "kouka", "efo riro", "pondu", "saka saka", "feuilles de manioc", "ewedu", "ad\xE9m\xE8", "ademe", "cor\xE8te", "gboma dessi"],
    "Sauce de l\xE9gumes-feuilles hach\xE9s (gboma, \xE9pinards, crincrin, manioc, baobab) : vert fonc\xE9, filandreuse, plus ou moins huileuse, parfois avec poisson fum\xE9 ou viande."
  ),
  al(
    "ndole",
    "Ndol\xE8",
    "sauces",
    [180, 8, 6, 14],
    "1 louche",
    100,
    E,
    true,
    ["#4E6A34", "#3B5225"],
    ["ndole", "ndol\xE8", "ndol\xE9"],
    "Feuilles am\xE8res hach\xE9es cuites avec p\xE2te d'arachide : vert fonc\xE9 \xE0 vert kaki, \xE9pais, granuleux, souvent avec crevettes ou viande. Plus clair et plus cr\xE9meux que la sauce feuilles simple."
  ),
  al(
    "eru",
    "Eru / okok",
    "sauces",
    [190, 5, 4, 17],
    "1 louche",
    100,
    E,
    true,
    ["#2F5A2A", "#22441E"],
    ["eru", "okok", "okazi", "afang"],
    "Feuilles finement \xE9minc\xE9es de gnetum cuites dans beaucoup d'huile rouge : vert sombre luisant, filaments fins, avec peau de b\u0153uf ou poisson fum\xE9."
  ),
  al(
    "sauce-egusi",
    "Sauce egusi",
    "sauces",
    [220, 8, 6, 18],
    "1 louche",
    80,
    E,
    true,
    ["#C9A24A", "#A88430"],
    ["egusi", "sauce egusi", "sauce pistache", "agoussi", "gboman egusi", "ngondo"],
    "Graines de courge moulues : sauce jaune-orang\xE9e grumeleuse comme des \u0153ufs brouill\xE9s, souvent avec feuilles vertes, huile rouge et viande."
  ),
  al(
    "sauce-claire",
    "Sauce claire",
    "sauces",
    [35, 2, 3, 1.5],
    "1 louche",
    100,
    E,
    true,
    ["#C76A3A", "#A65428"],
    ["sauce claire", "light soup", "soupe", "pepper soup", "soupe de poisson", "bouillon", "kp\xE8t\xE8"],
    "Bouillon l\xE9ger et liquide rouge-orang\xE9 (tomate, piment), peu gras, avec morceaux de viande ou de poisson, servi dans un bol ou une assiette creuse."
  ),
  al(
    "sauce-yassa",
    "Sauce yassa",
    "sauces",
    [110, 1.5, 9, 8],
    "1 louche",
    100,
    E,
    true,
    ["#D9B65C", "#B8963E"],
    ["yassa", "sauce oignon", "sauce yassa"],
    "Oignons \xE9minc\xE9s fondus au citron et \xE0 la moutarde : sauce jaune p\xE2le \xE0 dor\xE9e, pleine de lamelles d'oignon translucides, parfois avec olives."
  ),
  al(
    "piment",
    "Piment \xE9cras\xE9",
    "sauces",
    [40, 1.5, 5, 2],
    "1 cuill\xE8re",
    20,
    E,
    true,
    ["#B3261E", "#8E1C16"],
    ["piment", "pili pili", "shito", "kp\xE8t\xE8 piment", "sauce piment", "piment vert", "sauce verte de piment"],
    "Piment \xE9cras\xE9 ou en sauce, en petite quantit\xE9 au bord de l'assiette ou dans une coupelle : ROUGE (piment rouge, souvent m\xE9lang\xE9 \xE0 la tomate) ou VERT VIF (piment vert \xE9cras\xE9, pur\xE9e grumeleuse vert clair). Une petite portion de pur\xE9e verte vif \xE0 c\xF4t\xE9 du plat est du piment vert, pas une sauce feuilles (qui est vert fonc\xE9, filandreuse, avec des feuilles hach\xE9es et servie en grande quantit\xE9)."
  ),
  // ——— Viandes et poissons ———
  al(
    "poulet-frit",
    "Poulet frit",
    "viandes",
    [236, 20.7, 5.7, 15],
    "1 cuisse",
    140,
    F,
    false,
    ["#8A4519", "#6E3612"],
    ["poulet frit", "poulet", "cuisse de poulet"],
    "Morceau de poulet frit, peau brun dor\xE9 \xE0 brun fonc\xE9, croustillante et brillante."
  ),
  al(
    "poulet-braise",
    "Poulet brais\xE9",
    "viandes",
    [190, 27, 0, 9],
    "1 cuisse",
    140,
    E,
    false,
    ["#9A5424", "#7B4019"],
    ["poulet braise", "poulet brais\xE9", "poulet bicyclette", "poulet grill\xE9", "poulet piqu\xE9", "poulet yassa", "choukouya poulet"],
    "Poulet grill\xE9 au feu de bois : peau marqu\xE9e, zones noircies, rouge-brun \xE9pic\xE9, plus sec que le poulet frit."
  ),
  al(
    "kedjenou",
    "Kedjenou (poulet mijot\xE9)",
    "viandes",
    [150, 18, 4, 7],
    "1 portion",
    250,
    E,
    false,
    ["#B0602F", "#8E4A21"],
    ["kedjenou", "k\xE9dj\xE9nou", "poulet mijot\xE9", "poulet en sauce", "poulet dg"],
    "Poulet mijot\xE9 avec tomate, oignon, aubergine et piment : morceaux de poulet dans une sauce rouge-orang\xE9 peu grasse avec l\xE9gumes fondus."
  ),
  al(
    "pintade",
    "Pintade",
    "viandes",
    [160, 25, 0, 6.5],
    "1 cuisse",
    140,
    E,
    false,
    ["#6B3D25", "#53301C"],
    ["pintade", "guinea fowl"],
    "Volaille \xE0 chair plus fonc\xE9e que le poulet, souvent brais\xE9e ou en sauce."
  ),
  al(
    "gesiers",
    "G\xE9siers",
    "viandes",
    [150, 25, 0, 5],
    "1 portion",
    100,
    E,
    false,
    ["#7E3B2A", "#61301F"],
    ["gesier", "g\xE9siers", "gesiers", "gizzard"],
    "Petits morceaux ronds et fermes de g\xE9siers de volaille, bruns, saut\xE9s ou en brochette."
  ),
  al(
    "boeuf",
    "Viande de b\u0153uf",
    "viandes",
    [220, 26, 0, 13],
    "1 morceau",
    100,
    F,
    false,
    ["#7A3A24", "#5F2B1A"],
    ["viande", "boeuf", "b\u0153uf", "brochette", "suya", "choukouya", "kilishi", "viande en sauce"],
    "Morceaux de b\u0153uf brun fonc\xE9, en sauce ou grill\xE9s (brochette, suya couvert d'\xE9pices d'arachide rouges)."
  ),
  al(
    "mouton",
    "Viande de mouton ou ch\xE8vre",
    "viandes",
    [250, 25, 0, 16],
    "1 morceau",
    100,
    E,
    false,
    ["#6E3B28", "#552C1D"],
    ["mouton", "agneau", "ch\xE8vre", "chevre", "cabri", "dibi", "m\xE9choui", "goat"],
    "Morceaux de mouton ou ch\xE8vre avec os et gras visible, grill\xE9s (dibi) ou en sauce."
  ),
  al(
    "peau-boeuf",
    "Peau de b\u0153uf (kpanman)",
    "viandes",
    [150, 30, 0, 3],
    "1 portion",
    80,
    E,
    false,
    ["#D8C2A0", "#B39C78"],
    ["kpanman", "peau de boeuf", "kanda", "ponmo", "wele"],
    "Morceaux de peau de b\u0153uf cuite, g\xE9latineux, beige \xE0 brun clair, en sauce."
  ),
  al(
    "tripes",
    "Tripes (shaki)",
    "viandes",
    [85, 12, 0, 4],
    "1 portion",
    100,
    E,
    false,
    ["#D9C9A3", "#B8A57E"],
    ["tripes", "tripe", "shaki", "gras double", "gras-double", "panse", "abats"],
    "Estomac de b\u0153uf cuit : morceaux beige p\xE2le \xE0 jaun\xE2tres, en nid d'abeille ou en feuillets, souvent dans la sauce feuilles ou la sauce tomate."
  ),
  al(
    "poisson-braise",
    "Poisson brais\xE9",
    "viandes",
    [170, 22, 0, 9],
    "1 morceau",
    150,
    E,
    false,
    ["#8C6A4A", "#6F5236"],
    ["poisson braise", "poisson brais\xE9", "poisson grill\xE9", "capitaine", "tilapia", "carpe brais\xE9e", "chinchard brais\xE9"],
    "Poisson entier ou en morceaux grill\xE9 : peau noircie et marqu\xE9e par la grille, souvent garni d'oignon et tomate crus."
  ),
  al(
    "poisson-frit",
    "Poisson frit",
    "viandes",
    [200, 20, 3, 12],
    "1 morceau",
    150,
    E,
    false,
    ["#A0703F", "#81572C"],
    ["poisson frit", "poisson", "chinchard", "maquereau", "sardine", "carpe frite", "fried fish"],
    "Poisson frit en tranches ou entier, peau brun dor\xE9 uniforme et brillante."
  ),
  al(
    "thon-frit",
    "Thon frit (garba)",
    "viandes",
    [220, 25, 0, 13],
    "1 morceau",
    120,
    E,
    false,
    ["#8E5A35", "#704526"],
    ["thon", "thon frit", "garba thon"],
    "Gros morceaux de thon frits, chair brun fonc\xE9 dense, typiques du garba."
  ),
  al(
    "poisson-fume",
    "Poisson fum\xE9",
    "viandes",
    [250, 35, 0, 12],
    "1 morceau",
    80,
    E,
    false,
    ["#6E4B2C", "#553820"],
    ["poisson fume", "poisson fum\xE9", "poisson sec", "kobo", "adow\xE9vi", "stockfish", "momoni"],
    "Poisson fum\xE9 ou s\xE9ch\xE9, brun fonc\xE9 \xE0 noir, sec, souvent \xE9miett\xE9 dans les sauces."
  ),
  al(
    "crevettes",
    "Crevettes",
    "viandes",
    [100, 20, 0, 1.5],
    "1 portion",
    100,
    E,
    false,
    ["#E58A6B", "#C66F52"],
    ["crevette", "crevettes", "gambas", "shrimp"],
    "Crevettes roses \xE0 orange, enti\xE8res ou d\xE9cortiqu\xE9es."
  ),
  al(
    "crabe",
    "Crabe",
    "viandes",
    [90, 18, 0, 1.5],
    "1 crabe",
    100,
    E,
    false,
    ["#C0502A", "#9E3F20"],
    ["crabe", "crabes"],
    "Crabe entier ou pinces, carapace orange-rouge, souvent dans la sauce gombo."
  ),
  al(
    "escargot",
    "Escargots",
    "viandes",
    [90, 16, 2, 1.5],
    "5 escargots",
    100,
    E,
    false,
    ["#5B4636", "#463428"],
    ["escargot", "escargots", "achatine", "igbin"],
    "Chair d'escargot g\xE9ant (achatine), brun gris, ferme, en sauce ou grill\xE9e."
  ),
  al(
    "wagashi",
    "Wagashi (fromage peul)",
    "viandes",
    [290, 18, 2, 23],
    "1 tranche",
    80,
    E,
    false,
    ["#F3E9D2", "#C9532B"],
    ["wagashi", "fromage", "waragashi", "gasaru", "wangash"],
    "Fromage peul de lait de vache : galette ou tranche blanche, souvent \xE0 cro\xFBte rouge (teint\xE9e au sorgho), frite ou en sauce."
  ),
  // ——— Œufs, haricots et autres ———
  al(
    "omelette",
    "Omelette",
    "autres",
    [155, 11, 1, 12],
    "2 \u0153ufs",
    120,
    F,
    false,
    ["#F2C94C", "#D9AE2E"],
    ["omelette", "omelet", "oeufs brouill\xE9s", "\u0153ufs brouill\xE9s", "oeufs brouilles", "scrambled eggs", "oeufs au plat"],
    "\u0152ufs battus et cuits \xE0 la po\xEAle : galette jaune pli\xE9e (omelette), ou masse jaune en morceaux irr\xE9guliers m\xE9lang\xE9s (\u0153ufs brouill\xE9s), parfois avec oignon, tomate ou piment."
  ),
  al(
    "oeuf",
    "\u0152uf dur",
    "autres",
    [155, 13, 1, 11],
    "1 \u0153uf",
    50,
    F,
    false,
    ["#FBF3DA", "#F2C94C"],
    ["oeuf", "\u0153uf", "oeufs", "\u0153ufs", "oeuf dur", "oeuf bouilli"],
    "\u0152uf dur entier ou coup\xE9, blanc et jaune visibles."
  ),
  al(
    "haricots",
    "Haricots (ni\xE9b\xE9)",
    "autres",
    [115, 8, 20, 0.5],
    "1 louche",
    150,
    F,
    true,
    ["#8B4A3A", "#6E392C"],
    ["haricot", "haricots", "niebe", "ni\xE9b\xE9", "abobo", "atassi", "beans", "red red", "cowpea"],
    "Haricots ni\xE9b\xE9 cuits (beiges, bruns ou rouges, \xE0 \u0153il noir), entiers, souvent avec huile rouge et gari."
  ),
  al(
    "akara",
    "Akara (beignets de haricot)",
    "autres",
    [270, 11, 20, 16],
    "4 boules",
    100,
    E,
    false,
    ["#B8742F", "#985E22"],
    ["akara", "accra", "acaraj\xE9", "ata", "kosai", "koose", "beignets de haricot"],
    "Petites boules frites de p\xE2te de ni\xE9b\xE9, brun dor\xE9 irr\xE9gulier, int\xE9rieur beige dense."
  ),
  al(
    "moi-moi",
    "Moin-moin",
    "autres",
    [150, 9, 13, 7],
    "1 part",
    150,
    E,
    false,
    ["#D97A4A", "#B86235"],
    ["moi moi", "moin moin", "moyinmoyin", "koki", "ablo haricot"],
    "G\xE2teau de ni\xE9b\xE9 cuit \xE0 la vapeur : pav\xE9 ou d\xF4me orange-rose lisse, parfois dans une feuille, peut contenir \u0153uf ou poisson."
  ),
  al(
    "legumes-cuits",
    "L\xE9gumes cuits",
    "autres",
    [45, 1.2, 9, 0.3],
    "1 portion",
    120,
    E,
    true,
    ["#7FA35A", "#5E7F40"],
    ["legumes", "chou", "carotte", "aubergine", "manioc bouilli", "navet", "gombo entier"],
    "Gros morceaux de l\xE9gumes cuits dans le plat : chou, carotte, aubergine, manioc, patate, navet (thi\xE9boudienne, maf\xE9, kedjenou)."
  ),
  al(
    "salade-mayo",
    "Salade mayonnaise (coleslaw)",
    "autres",
    [150, 1.5, 7, 13],
    "1 portion",
    100,
    E,
    true,
    ["#E9EEC8", "#C9D29A"],
    ["coleslaw", "salade mayonnaise", "salade compos\xE9e", "mac\xE9doine", "salade russe"],
    "L\xE9gumes crus coup\xE9s (chou, carotte, concombre, ma\xEFs, poivron) enrob\xE9s de mayonnaise ou de cr\xE8me : aspect blanc cr\xE9meux et brillant. Beaucoup plus calorique que les crudit\xE9s sans sauce."
  ),
  al(
    "crudites",
    "Crudit\xE9s",
    "autres",
    [20, 1, 3.5, 0.2],
    "1 portion",
    80,
    E,
    true,
    ["#9BC26B", "#79A04B"],
    ["salade", "crudites", "crudit\xE9s", "oignon cru", "tomate crue", "concombre"],
    "Salade, tomate, oignon ou concombre crus, sans sauce grasse (oignons et tomates \xE9minc\xE9s, vinaigrette l\xE9g\xE8re). Avec de la mayonnaise, c'est la salade mayonnaise."
  ),
  al(
    "avocat",
    "Avocat",
    "autres",
    [160, 2, 9, 15],
    "1 demi",
    100,
    F,
    false,
    ["#8DA33E", "#6C8128"],
    ["avocat", "avocado"],
    "Demi-avocat ou tranches \xE0 chair vert clair et beurr\xE9e."
  ),
  al(
    "arachides",
    "Arachides grill\xE9es",
    "autres",
    [590, 25, 16, 49],
    "1 poign\xE9e",
    30,
    F,
    true,
    ["#C9935A", "#A87740"],
    ["arachide grill\xE9e", "arachides", "cacahuetes", "cacahu\xE8tes", "groundnuts", "kuli kuli"],
    "Arachides grill\xE9es d\xE9cortiqu\xE9es, petites graines brun clair."
  ),
  al(
    "degue",
    "D\xE9gu\xE9 / thiakry",
    "autres",
    [140, 4, 20, 4.5],
    "1 bol",
    200,
    E,
    true,
    ["#F2EBDD", "#D8CDB5"],
    ["degue", "d\xE9gu\xE9", "thiakry", "chakery", "lait caill\xE9", "yaourt mil", "fura"],
    "Mil ou couscous m\xE9lang\xE9 \xE0 du lait caill\xE9 sucr\xE9 : bol blanc cr\xE9meux avec petits grains."
  ),
  // ——— Fruits et boissons ———
  al("mangue", "Mangue", "fruits", [60, 0.8, 15, 0.4], "1 mangue", 200, F, false, ["#F2A93B", "#D68B22"], ["mangue", "mango"], "Mangue en tranches ou enti\xE8re, chair orange."),
  al("banane", "Banane douce", "fruits", [89, 1.1, 23, 0.3], "1 banane", 120, F, false, ["#F4D35E", "#D8B63F"], ["banane douce", "banane", "banana"], "Banane dessert jaune."),
  al("papaye", "Papaye", "fruits", [43, 0.5, 11, 0.3], "1 tranche", 150, F, true, ["#F28C4B", "#D67133"], ["papaye", "papaya"], "Tranches de papaye \xE0 chair orange et graines noires."),
  al("ananas", "Ananas", "fruits", [50, 0.5, 13, 0.1], "1 tranche", 120, F, true, ["#F1D15C", "#D3B23D"], ["ananas", "pineapple"], "Tranches ou morceaux d'ananas jaune."),
  al("bissap", "Bissap sucr\xE9", "fruits", [60, 0, 15, 0], "1 verre", 250, E, true, ["#8E1B3A", "#6D142C"], ["bissap", "fol\xE9r\xE9", "zobo", "jus d hibiscus", "sobolo"], "Boisson rouge fonc\xE9 \xE0 l'hibiscus, sucr\xE9e."),
  al("gingembre", "Jus de gingembre", "fruits", [70, 0, 17, 0], "1 verre", 250, E, true, ["#E7D49A", "#C9B577"], ["gingembre", "jus de gingembre", "ginger", "nyamanku"], "Boisson jaune p\xE2le trouble au gingembre, sucr\xE9e."),
  // ——————————————————————————————————————————————————————————————
  //  Le reste du monde. Fiches courtes : ces plats ne se confondent pas
  //  entre eux comme les plats locaux, le modèle les connaît déjà bien.
  // ——————————————————————————————————————————————————————————————
  am("pain-mie", "Pain de mie", "cereales", [270, 8, 49, 4], "2 tranches", 60, true, ["#E8D7B5", "#C9B48C"], ["pain de mie", "toast", "pain carr\xE9", "sandwich bread"]),
  am("baguette", "Baguette / pain blanc", "cereales", [270, 9, 55, 1.5], "1 morceau", 80, true, ["#E8D7B5", "#C9B48C"], ["baguette", "pain blanc", "pain fran\xE7ais"]),
  am("pain-complet", "Pain complet", "cereales", [250, 9, 43, 3.5], "2 tranches", 60, true, ["#C9A97E", "#A98A5F"], ["pain complet", "pain c\xE9r\xE9ales", "pain int\xE9gral", "brown bread"]),
  am("croissant", "Croissant", "cereales", [440, 8, 45, 25], "1 croissant", 60, false, ["#E7B86A", "#C79847"], ["croissant", "viennoiserie"]),
  am("pain-chocolat", "Pain au chocolat", "cereales", [450, 8, 45, 26], "1 pi\xE8ce", 70, false, ["#8A5A3B", "#6B4229"], ["pain au chocolat", "chocolatine"]),
  am("brioche", "Brioche", "cereales", [370, 8, 50, 15], "1 part", 60, true, ["#E8C487", "#C9A462"], ["brioche", "pain brioch\xE9"]),
  am("cereales-petit-dej", "C\xE9r\xE9ales petit-d\xE9jeuner", "cereales", [380, 7, 80, 3], "1 bol", 40, true, ["#D9A441", "#B88326"], ["cereales", "corn flakes", "cornflakes", "muesli", "granola", "c\xE9r\xE9ales au lait", "weetabix"]),
  am("crepe", "Cr\xEApe", "cereales", [220, 6, 30, 8], "1 cr\xEApe", 70, false, ["#E6C98F", "#C7A96D"], ["crepe", "cr\xEApe", "pancake", "pancakes"]),
  am("gaufre", "Gaufre", "cereales", [290, 7, 35, 13], "1 gaufre", 80, false, ["#E0B86E", "#C0984D"], ["gaufre", "waffle"]),
  am("biscotte", "Biscotte / pain grill\xE9", "cereales", [390, 12, 72, 6], "3 biscottes", 30, true, ["#E8D7B5", "#C9B48C"], ["biscotte", "pain grill\xE9", "cracker", "crackers"]),
  am("semoule", "Semoule / couscous (grain)", "cereales", [115, 4, 23, 0.2], "1 assiette", 250, true, ["#EBD9AE", "#CCBA8D"], ["semoule", "couscous grain", "boulgour", "quinoa"]),
  am("pain-pita", "Pain pita / naan", "cereales", [280, 9, 50, 4], "1 pain", 80, true, ["#E8D7B5", "#C9B48C"], ["pita", "naan", "chapati", "pain libanais", "galette de bl\xE9"]),
  am("tortilla", "Tortilla / wrap", "cereales", [300, 8, 50, 8], "1 tortilla", 60, true, ["#E8D7B5", "#C9B48C"], ["tortilla", "wrap", "galette de ma\xEFs"]),
  am("porridge-lait", "Porridge au lait", "cereales", [95, 3.5, 15, 2.5], "1 bol", 300, true, ["#EFE4CF", "#D2C3A6"], ["porridge lait", "bouillie lait"]),
  am("pates-sauce-tomate", "P\xE2tes \xE0 la sauce tomate", "monde", [130, 4.5, 22, 2.5], "1 assiette", 300, true, ["#E08A5A", "#BE6B3E"], ["pates tomate", "spaghetti bolognaise", "penne tomate", "pates napolitaine"]),
  am("pates-carbonara", "P\xE2tes carbonara / cr\xE8me", "monde", [210, 8, 20, 10], "1 assiette", 300, true, ["#EEDBA8", "#CFBC86"], ["carbonara", "pates creme", "pates au fromage", "mac and cheese", "macaroni cheese"]),
  am("lasagne", "Lasagnes", "monde", [160, 8, 14, 8], "1 part", 300, true, ["#C96B43", "#A64F2B"], ["lasagne", "lasagnes", "gratin de pates"]),
  am("riz-cantonais", "Riz cantonais / riz saut\xE9", "monde", [165, 5, 26, 4.5], "1 assiette", 280, true, ["#E2C77E", "#C2A75D"], ["riz cantonais", "riz saut\xE9", "fried rice", "nasi goreng"]),
  am("puree", "Pur\xE9e de pommes de terre", "monde", [90, 2, 14, 3], "1 portion", 200, true, ["#F2E6C6", "#D4C7A3"], ["puree", "pur\xE9e", "mashed potatoes"]),
  am("pomme-terre", "Pomme de terre bouillie / au four", "monde", [85, 2, 19, 0.1], "1 pomme de terre", 150, true, ["#E3CF9E", "#C4B07C"], ["pomme de terre", "patate", "potato", "pomme de terre au four"]),
  am("gratin-dauphinois", "Gratin de pommes de terre", "monde", [150, 3.5, 15, 8], "1 part", 200, true, ["#E8CE93", "#C9AD6F"], ["gratin dauphinois", "gratin de pommes de terre"]),
  am("chips", "Chips", "monde", [540, 6, 53, 33], "1 petit sachet", 40, true, ["#EEC663", "#CDA441"], ["chips", "crisps", "chips de pomme de terre"]),
  am("pizza", "Pizza", "monde", [270, 11, 30, 11], "1 part", 125, true, ["#D96A3C", "#B44E25"], ["pizza", "part de pizza", "margherita", "pizza pepperoni"]),
  am("burger", "Hamburger", "monde", [250, 13, 20, 13], "1 burger", 220, false, ["#B4712F", "#8F531A"], ["burger", "hamburger", "cheeseburger", "big mac", "sandwich burger"]),
  am("hot-dog", "Hot-dog", "monde", [250, 10, 20, 15], "1 hot-dog", 140, false, ["#C96B43", "#A64F2B"], ["hot dog", "hotdog"]),
  am("sandwich-jambon", "Sandwich jambon-fromage", "monde", [240, 11, 28, 9], "1 sandwich", 200, false, ["#E0C48B", "#C0A469"], ["sandwich", "sandwich jambon", "sandwich fromage", "club sandwich", "panini"]),
  am("kebab", "Kebab / shawarma", "monde", [230, 14, 20, 11], "1 sandwich", 350, false, ["#C07A42", "#9C5C28"], ["kebab", "shawarma", "chawarma", "doner", "durum", "grec"]),
  am("nuggets", "Nuggets de poulet", "monde", [290, 15, 16, 18], "6 nuggets", 100, true, ["#D9A74E", "#B8862D"], ["nuggets", "nugget", "chicken nuggets"]),
  am("poulet-pane", "Poulet pan\xE9 / escalope pan\xE9e", "monde", [260, 20, 14, 14], "1 morceau", 150, false, ["#C98B4A", "#A66C2E"], ["poulet pane", "escalope panee", "schnitzel", "cordon bleu", "fried chicken", "poulet kfc"]),
  am("steak", "Steak / viande grill\xE9e", "viandes", [240, 26, 0, 15], "1 steak", 150, false, ["#9A5B3C", "#7A432A"], ["steak", "bifteck", "entrecote", "viande grill\xE9e", "steak hach\xE9"]),
  am("saucisse", "Saucisse", "viandes", [300, 14, 2, 26], "1 saucisse", 80, false, ["#A8542F", "#85401F"], ["saucisse", "merguez", "chipolata", "hot dog saucisse", "sausage"]),
  am("jambon", "Jambon", "viandes", [145, 20, 1, 7], "2 tranches", 60, true, ["#E09A95", "#C17A75"], ["jambon", "jambon blanc", "ham", "charcuterie"]),
  am("bacon", "Bacon / lard", "viandes", [400, 25, 1, 33], "3 tranches", 40, true, ["#C06A4A", "#9D4E31"], ["bacon", "lard", "lardons", "poitrine fum\xE9e"]),
  am("poulet-roti", "Poulet r\xF4ti", "viandes", [200, 27, 0, 10], "1 morceau", 150, false, ["#C98B4A", "#A66C2E"], ["poulet roti", "poulet r\xF4ti", "poulet au four", "roast chicken"]),
  am("quiche", "Quiche / tarte sal\xE9e", "monde", [260, 9, 20, 16], "1 part", 150, true, ["#E0B46C", "#C0944B"], ["quiche", "quiche lorraine", "tarte sal\xE9e", "tourte"]),
  am("soupe-legumes", "Soupe de l\xE9gumes", "monde", [40, 1.5, 7, 0.8], "1 bol", 300, true, ["#C96B43", "#A64F2B"], ["soupe", "soupe de legumes", "potage", "velout\xE9", "minestrone"]),
  am("salade-composee", "Salade compos\xE9e", "monde", [120, 6, 6, 8], "1 assiette", 250, true, ["#8FB55F", "#6D9341"], ["salade composee", "salade cesar", "caesar", "salade grecque", "buddha bowl", "poke bowl"]),
  am("sushi", "Sushi / maki", "monde", [150, 6, 30, 1.5], "8 pi\xE8ces", 200, true, ["#E8DCC2", "#C9BDA0"], ["sushi", "maki", "california roll", "sashimi", "onigiri"]),
  am("hachis", "Hachis parmentier / shepherd pie", "monde", [130, 8, 12, 5], "1 part", 300, true, ["#C98B4A", "#A66C2E"], ["hachis parmentier", "shepherds pie", "moussaka"]),
  am("paella", "Paella", "monde", [160, 9, 20, 5], "1 assiette", 300, true, ["#E0A84B", "#BE882A"], ["paella", "riz aux fruits de mer"]),
  am("fish-chips", "Poisson pan\xE9 / fish and chips", "monde", [230, 14, 18, 11], "1 portion", 200, false, ["#D9A74E", "#B8862D"], ["fish and chips", "poisson pane", "filet pan\xE9", "fish finger"]),
  am("nouilles-sautees", "Nouilles saut\xE9es (chow mein)", "monde", [180, 6, 25, 6], "1 assiette", 280, true, ["#E2C77E", "#C2A75D"], ["nouilles sautees", "chow mein", "yakisoba", "pad thai", "lo mein"]),
  am("soupe-nouilles", "Soupe de nouilles (ramen, pho)", "monde", [90, 5, 12, 2.5], "1 bol", 500, true, ["#D9B271", "#B99250"], ["ramen", "pho", "soupe de nouilles", "udon", "bun bo"]),
  am("nem", "Nem / rouleau de printemps frit", "monde", [250, 8, 25, 13], "3 nems", 120, true, ["#D9A063", "#B88042"], ["nem", "nems", "rouleau de printemps", "spring roll", "samoussa", "samosa"]),
  am("raviolis-vapeur", "Raviolis vapeur (dim sum)", "monde", [180, 9, 22, 6], "6 pi\xE8ces", 150, true, ["#EDE2C6", "#CEC3A5"], ["dim sum", "raviolis vapeur", "gyoza", "dumpling", "bao"]),
  am("curry", "Curry (poulet, l\xE9gumes)", "monde", [150, 9, 9, 9], "1 assiette", 300, true, ["#D9962F", "#B87714"], ["curry", "curry de poulet", "tikka masala", "massaman", "butter chicken"]),
  am("poulet-aigre-doux", "Poulet aigre-doux / \xE0 la sauce soja", "monde", [180, 14, 14, 7], "1 assiette", 250, true, ["#C96B2F", "#A54E16"], ["poulet aigre doux", "poulet sauce soja", "poulet caramel", "teriyaki", "general tso"]),
  am("riz-biryani", "Biryani / riz \xE9pic\xE9 indien", "monde", [180, 7, 26, 5], "1 assiette", 300, true, ["#E0A84B", "#BE882A"], ["biryani", "riz indien", "pilaf", "pulao"]),
  am("dahl", "Dahl / lentilles \xE9pic\xE9es", "monde", [110, 6, 15, 3], "1 bol", 250, true, ["#D9A63F", "#B8851F"], ["dahl", "dal", "lentilles indiennes", "curry de lentilles"]),
  am("tofu", "Tofu", "autres", [130, 13, 2, 8], "1 portion", 120, true, ["#F2EDDC", "#D4CFB9"], ["tofu", "soja ferme"]),
  am("couscous-plat", "Couscous (plat complet)", "monde", [150, 7, 22, 4], "1 assiette", 350, true, ["#E8D4A0", "#C9B57F"], ["couscous", "couscous royal", "seffa"]),
  am("tajine", "Tajine", "monde", [130, 10, 10, 6], "1 assiette", 300, true, ["#D98B3F", "#B86B1F"], ["tajine", "tagine", "tajine poulet", "tajine agneau"]),
  am("houmous", "Houmous", "monde", [170, 8, 14, 9], "1 portion", 100, true, ["#E5D6A8", "#C6B786"], ["houmous", "hummus", "pur\xE9e de pois chiches"]),
  am("falafel", "Falafel", "monde", [330, 13, 32, 18], "5 boules", 100, true, ["#9C8A3F", "#7B6A22"], ["falafel", "falafels"]),
  am("taboule", "Taboul\xE9", "monde", [130, 3, 20, 4], "1 portion", 150, true, ["#A8BE62", "#869C40"], ["taboule", "taboul\xE9", "salade de semoule"]),
  am("brick", "Brick / b\xF6reki", "monde", [290, 9, 25, 17], "1 brick", 100, false, ["#D9A063", "#B88042"], ["brick", "bourek", "borek", "feuille de brick"]),
  am("chorba", "Chorba / harira", "monde", [60, 3, 8, 2], "1 bol", 300, true, ["#C96B43", "#A64F2B"], ["chorba", "harira", "soupe marocaine"]),
  am("kefta", "Kefta / brochette d\u2019agneau", "viandes", [250, 20, 2, 18], "2 brochettes", 150, false, ["#9A5B3C", "#7A432A"], ["kefta", "kofta", "brochette agneau", "chich kebab", "mouton grill\xE9"]),
  am("agneau", "Viande de mouton / agneau", "viandes", [250, 25, 0, 17], "1 morceau", 120, false, ["#9A5B3C", "#7A432A"], ["agneau", "mouton", "gigot", "viande de mouton"]),
  am("tacos-mexicain", "Tacos / burrito", "monde", [220, 11, 25, 9], "1 pi\xE8ce", 250, false, ["#D9843F", "#B8641F"], ["tacos", "burrito", "fajita", "quesadilla", "enchilada"]),
  am("guacamole", "Guacamole", "monde", [160, 2, 9, 15], "1 portion", 80, true, ["#8DA33E", "#6C8128"], ["guacamole", "pur\xE9e d avocat"]),
  am("haricots-rouges", "Haricots rouges / noirs", "autres", [130, 9, 22, 0.5], "1 louche", 150, true, ["#8B3A3A", "#6E2C2C"], ["haricots rouges", "black beans", "feijao", "frijoles", "chili con carne"]),
  am("lait", "Lait", "laitiers", [62, 3.3, 4.8, 3.3], "1 verre", 250, true, ["#F3F0E6", "#D6D1BE"], ["lait", "lait de vache", "milk", "lait entier", "lait demi \xE9cr\xE9m\xE9"]),
  am("lait-poudre", "Lait en poudre (pr\xE9par\xE9)", "laitiers", [70, 3.5, 5.5, 3.8], "1 verre", 250, true, ["#F3F0E6", "#D6D1BE"], ["lait en poudre", "nido", "peak", "lait concentr\xE9"]),
  am("yaourt", "Yaourt nature", "laitiers", [60, 4, 5, 3], "1 pot", 125, true, ["#F3F0E6", "#D6D1BE"], ["yaourt", "yoghourt", "yogurt", "yaourt nature"]),
  am("yaourt-sucre", "Yaourt sucr\xE9 / aux fruits", "laitiers", [95, 3.5, 15, 2.5], "1 pot", 125, true, ["#F3E3D0", "#D6C5B0"], ["yaourt sucr\xE9", "yaourt aux fruits", "danone", "activia"]),
  am("fromage-blanc", "Fromage blanc / skyr", "laitiers", [75, 8, 4, 3], "1 pot", 150, true, ["#F3F0E6", "#D6D1BE"], ["fromage blanc", "skyr", "cottage cheese", "petit suisse"]),
  am("fromage-dur", "Fromage (gouda, cheddar, emmental)", "laitiers", [370, 25, 1, 30], "1 portion", 40, true, ["#EFC762", "#CFA740"], ["fromage", "gouda", "cheddar", "emmental", "comt\xE9", "gruy\xE8re", "parmesan"]),
  am("fromage-frais", "Fromage \xE0 tartiner / mozzarella", "laitiers", [250, 12, 3, 21], "1 portion", 50, true, ["#F6F2E6", "#D8D4C3"], ["mozzarella", "fromage \xE0 tartiner", "vache qui rit", "kiri", "feta", "ricotta"]),
  am("beurre", "Beurre", "laitiers", [740, 0.7, 0.6, 82], "1 noix", 10, true, ["#F2D98A", "#D4BB68"], ["beurre", "margarine"]),
  am("creme", "Cr\xE8me fra\xEEche", "laitiers", [290, 2.5, 3, 30], "1 cuill\xE8re", 30, true, ["#F6F1E2", "#D8D3C0"], ["creme fraiche", "cr\xE8me", "cr\xE8me liquide", "chantilly"]),
  am("glace", "Glace / cr\xE8me glac\xE9e", "sucre", [200, 3.5, 24, 10], "2 boules", 100, true, ["#F2DDD2", "#D4BFB4"], ["glace", "creme glacee", "ice cream", "sorbet", "cornet"]),
  am("oeuf-frit", "\u0152uf au plat / frit", "autres", [195, 13, 1, 15], "1 \u0153uf", 60, false, ["#F8E9B0", "#D9CA91"], ["oeuf au plat", "oeuf frit", "sunny side up"]),
  am("thon-boite", "Thon en bo\xEEte", "viandes", [130, 26, 0, 3], "1 bo\xEEte", 80, true, ["#C8B79A", "#A9987B"], ["thon en boite", "thon conserve", "sardine en boite", "maquereau boite"]),
  am("saumon", "Saumon", "viandes", [200, 22, 0, 13], "1 pav\xE9", 130, false, ["#E99573", "#C77551"], ["saumon", "salmon", "saumon fum\xE9", "truite"]),
  am("fruits-mer", "Fruits de mer", "viandes", [90, 18, 2, 1.5], "1 portion", 120, true, ["#8FB3C9", "#6D93A9"], ["fruits de mer", "moules", "calamar", "poulpe", "huitres", "seiche"]),
  am("lentilles", "Lentilles", "autres", [115, 9, 20, 0.4], "1 louche", 150, true, ["#7E6A3C", "#5F4E26"], ["lentilles", "lentille", "pois cass\xE9s"]),
  am("pois-chiches", "Pois chiches", "autres", [160, 9, 27, 2.6], "1 louche", 150, true, ["#D9C089", "#B9A068"], ["pois chiches", "chickpeas", "garbanzo"]),
  am("noix", "Noix, amandes, noix de cajou", "autres", [600, 20, 20, 50], "1 poign\xE9e", 30, true, ["#C9935A", "#A87740"], ["noix", "amandes", "cajou", "noisettes", "pistaches", "noix de cajou", "fruits secs"]),
  am("legumes-vapeur", "L\xE9gumes vapeur / saut\xE9s", "autres", [50, 2, 8, 1], "1 portion", 150, true, ["#8FB55F", "#6D9341"], ["legumes vapeur", "brocoli", "haricots verts", "courgette", "petits pois", "epinards", "legumes sautes"]),
  am("tomate", "Tomate", "autres", [20, 0.9, 3.9, 0.2], "1 tomate", 120, true, ["#D94A3D", "#B52C21"], ["tomate", "tomates", "tomato"]),
  am("concombre", "Concombre", "autres", [15, 0.7, 3.6, 0.1], "1 portion", 100, true, ["#8FBF6A", "#6D9D48"], ["concombre", "cucumber"]),
  am("carotte", "Carotte", "autres", [35, 0.9, 8, 0.2], "1 carotte", 80, true, ["#E08534", "#BE6614"], ["carotte", "carottes", "carrot"]),
  am("mais", "Ma\xEFs en grains", "cereales", [95, 3.4, 19, 1.5], "1 portion", 120, true, ["#E8C44B", "#C7A32A"], ["mais", "ma\xEFs", "corn", "mais doux", "epi de mais"]),
  am("champignons", "Champignons", "autres", [25, 3, 1, 0.3], "1 portion", 100, true, ["#C7B49A", "#A8957B"], ["champignons", "mushroom", "pleurote"]),
  am("olives", "Olives", "autres", [150, 1, 4, 15], "1 poign\xE9e", 40, true, ["#6E7B3F", "#4F5C22"], ["olives", "olive"]),
  am("pomme", "Pomme", "fruits", [52, 0.3, 14, 0.2], "1 pomme", 150, false, ["#D94A3D", "#B52C21"], ["pomme", "apple"]),
  am("orange", "Orange / mandarine", "fruits", [47, 0.9, 12, 0.1], "1 orange", 150, false, ["#F2962B", "#D3770C"], ["orange", "mandarine", "clementine", "tangerine"]),
  am("raisin", "Raisin", "fruits", [69, 0.7, 18, 0.2], "1 grappe", 120, true, ["#7A4B8C", "#5B2E6D"], ["raisin", "raisins", "grapes"]),
  am("fraise", "Fraise", "fruits", [32, 0.7, 8, 0.3], "1 portion", 150, true, ["#D93A54", "#B51C36"], ["fraise", "fraises", "strawberry"]),
  am("pasteque", "Past\xE8que / melon", "fruits", [30, 0.6, 8, 0.2], "1 tranche", 200, true, ["#E8556A", "#C6374B"], ["pasteque", "past\xE8que", "melon", "watermelon"]),
  am("goyave", "Goyave", "fruits", [68, 2.6, 14, 1], "1 goyave", 120, false, ["#E8A07A", "#C78159"], ["goyave", "guava"]),
  am("citron", "Citron", "fruits", [29, 1.1, 9, 0.3], "1 citron", 80, false, ["#F2DE4B", "#D3BF2B"], ["citron", "lime", "lemon"]),
  am("coco", "Noix de coco", "fruits", [350, 3.3, 15, 33], "1 portion", 80, true, ["#F2EBDD", "#D4CDBE"], ["coco", "noix de coco", "coconut"]),
  am("datte", "Dattes", "fruits", [280, 2.5, 70, 0.4], "5 dattes", 40, true, ["#8A5A3B", "#6B4229"], ["datte", "dattes", "dates"]),
  am("corossol", "Corossol / fruit de la passion", "fruits", [60, 1, 15, 0.3], "1 fruit", 150, false, ["#C9D98E", "#A7B86C"], ["corossol", "fruit de la passion", "maracuja", "soursop"]),
  am("anacarde-pomme", "Pomme cajou / anacarde", "fruits", [45, 0.8, 10, 0.3], "1 fruit", 80, false, ["#F2B33B", "#D4951F"], ["pomme cajou", "anacarde", "pomme d anacarde"]),
  am("kiwi", "Kiwi", "fruits", [60, 1.1, 14, 0.5], "1 kiwi", 80, false, ["#8FB55F", "#6D9341"], ["kiwi"]),
  am("chocolat", "Chocolat", "sucre", [540, 7, 55, 32], "1 barre", 40, true, ["#5C3A24", "#3F2514"], ["chocolat", "tablette", "chocolat au lait", "snickers", "bounty", "barre chocolat\xE9e"]),
  am("biscuit", "Biscuits / g\xE2teaux secs", "sucre", [470, 6, 65, 20], "4 biscuits", 40, true, ["#D9A963", "#B88942"], ["biscuit", "biscuits", "cookies", "petit beurre", "galette", "gateau sec", "digestive"]),
  am("gateau", "G\xE2teau / part de cake", "sucre", [380, 5, 50, 17], "1 part", 100, true, ["#C98B4A", "#A66C2E"], ["gateau", "g\xE2teau", "cake", "part de gateau", "muffin", "brownie", "tarte sucr\xE9e"]),
  am("bonbon", "Bonbons", "sucre", [380, 0, 95, 0], "1 poign\xE9e", 30, true, ["#E8556A", "#C6374B"], ["bonbon", "bonbons", "sucette", "chewing gum sucr\xE9", "candy"]),
  am("confiture", "Confiture / miel", "sucre", [290, 0.4, 70, 0], "1 cuill\xE8re", 20, true, ["#C9442E", "#A62613"], ["confiture", "miel", "honey", "jam", "nutella", "pate a tartiner"]),
  am("sucre", "Sucre", "sucre", [400, 0, 100, 0], "1 morceau", 5, true, ["#F6F2E6", "#D8D4C3"], ["sucre", "sugar", "morceau de sucre"]),
  am("popcorn", "Pop-corn", "sucre", [420, 9, 60, 15], "1 bol", 40, true, ["#F2E2B8", "#D4C496"], ["popcorn", "pop corn", "mais souffle"]),
  am("yaourt-glace", "Dessert lact\xE9 / flan", "sucre", [130, 3.5, 20, 4], "1 pot", 120, true, ["#E8CE93", "#C9AD6F"], ["flan", "creme dessert", "danette", "pudding", "mousse au chocolat", "tiramisu"]),
  am("eau", "Eau", "fruits", [0, 0, 0, 0], "1 verre", 250, true, ["#BBD9E8", "#99B7C6"], ["eau", "water", "eau min\xE9rale"]),
  am("cafe", "Caf\xE9", "fruits", [2, 0.1, 0, 0], "1 tasse", 150, true, ["#5C3A24", "#3F2514"], ["cafe", "caf\xE9", "nescafe", "expresso", "coffee"]),
  am("cafe-lait-sucre", "Caf\xE9 ou th\xE9 au lait sucr\xE9", "fruits", [60, 1.5, 10, 1.5], "1 tasse", 200, true, ["#B98A5E", "#97683C"], ["cafe au lait", "the au lait", "nescafe sucre", "lipton sucre", "cafe sucre"]),
  am("the", "Th\xE9 / infusion", "fruits", [1, 0, 0, 0], "1 tasse", 200, true, ["#C9A963", "#A88942"], ["the", "th\xE9", "infusion", "tisane", "green tea"]),
  am("soda", "Soda sucr\xE9", "fruits", [42, 0, 10.6, 0], "1 canette", 330, true, ["#5C3A24", "#3F2514"], ["soda", "coca", "coca cola", "fanta", "sprite", "pepsi", "limonade", "boisson gazeuse"]),
  am("jus-fruit", "Jus de fruit", "fruits", [46, 0.5, 11, 0.1], "1 verre", 250, true, ["#F2962B", "#D3770C"], ["jus de fruit", "jus d orange", "jus de mangue", "jus ananas", "juice"]),
  am("boisson-energie", "Boisson \xE9nergisante", "fruits", [45, 0, 11, 0], "1 canette", 250, true, ["#C9D94B", "#A7B82B"], ["boisson energisante", "red bull", "monster", "xxl energy", "power horse"]),
  am("biere", "Bi\xE8re", "fruits", [43, 0.5, 3.6, 0], "1 bouteille", 330, true, ["#E8B84B", "#C7982B"], ["biere", "bi\xE8re", "beer", "flag", "castel", "beaufort"]),
  am("vin", "Vin", "fruits", [82, 0.1, 2.6, 0], "1 verre", 150, true, ["#7A2B3F", "#5B0E20"], ["vin", "vin rouge", "vin blanc", "wine"]),
  am("lait-vegetal", "Lait v\xE9g\xE9tal (soja, amande)", "laitiers", [40, 1.5, 3, 2], "1 verre", 250, true, ["#EFE8DA", "#D1CABC"], ["lait de soja", "lait d amande", "lait vegetal", "soy milk"]),
  am("smoothie", "Smoothie / milkshake", "sucre", [90, 2, 15, 2.5], "1 verre", 300, true, ["#E8A0A8", "#C77F87"], ["smoothie", "milkshake", "frappe", "jus mix\xE9"]),
  am("yaourt-boire", "Yaourt \xE0 boire", "laitiers", [75, 3, 12, 1.5], "1 bouteille", 250, true, ["#F3E3D0", "#D6C5B0"], ["yaourt a boire", "yoplait", "actimel", "lait ferment\xE9"]),
  am("injera", "Injera", "monde", [150, 4, 30, 0.8], "1 galette", 200, true, ["#D9C9A8", "#BAAA89"], ["injera", "enjera", "galette ethiopienne"]),
  am("doro-wat", "Doro wat / rago\xFBt \xE9thiopien", "monde", [160, 13, 6, 9], "1 portion", 250, true, ["#B04A2A", "#8D2E12"], ["doro wat", "wot", "ragout ethiopien", "shiro"]),
  am("pondu", "Pondu / saka-saka (feuilles de manioc)", "sauces", [140, 5, 7, 11], "1 louche", 150, true, ["#3F5E2A", "#2A4417"], ["pondu", "saka saka", "feuilles de manioc", "mpondu", "kisangani"]),
  am("matoke", "Matoke / banane plantain vapeur", "cereales", [110, 1, 27, 0.3], "1 portion", 250, true, ["#E9C46A", "#CFA94B"], ["matoke", "matooke", "banane vapeur"]),
  am("ugali", "Ugali / sadza / nshima", "cereales", [110, 2, 24, 0.4], "1 part", 250, true, ["#F3EFE2", "#D6D1BE"], ["ugali", "sadza", "nshima", "pap ma\xEFs", "fufu de ma\xEFs"]),
  am("sukuma", "Sukuma wiki / chou saut\xE9", "autres", [60, 3, 6, 3], "1 portion", 150, true, ["#8FB55F", "#6D9341"], ["sukuma wiki", "chou saut\xE9", "collard greens"]),
  am("koshari", "Koshari", "monde", [160, 6, 28, 3], "1 assiette", 350, true, ["#C9843F", "#A7641F"], ["koshari", "koshary", "kushari"]),
  am("foul", "Foul medames / f\xE8ves", "autres", [110, 7, 16, 2.5], "1 bol", 250, true, ["#7E6A3C", "#5F4E26"], ["foul", "ful medames", "feves", "f\xE8ve \xE9gyptienne"]),
  am("molokheya", "Molokheya / cor\xE8te", "sauces", [70, 4, 6, 3.5], "1 louche", 150, true, ["#3F5E2A", "#2A4417"], ["molokheya", "mouloukhia", "corete", "crincrin"]),
  am("bobotie", "Bobotie / rago\xFBt sud-africain", "monde", [180, 12, 10, 10], "1 part", 250, true, ["#D9A273", "#B88150"], ["bobotie", "chakalaka", "bunny chow"]),
  am("mandazi", "Mandazi / beignet est-africain", "sucre", [350, 7, 45, 16], "2 pi\xE8ces", 80, true, ["#D9A963", "#B88942"], ["mandazi", "beignet est africain", "vitumbua"]),
  am("plantain-frit", "Chips de plantain", "monde", [500, 2, 60, 28], "1 sachet", 50, true, ["#E8B84B", "#C7982B"], ["chips de plantain", "plantain chips", "banane chips"]),
  am("manioc-frit", "Manioc frit", "cereales", [270, 1.5, 38, 12], "1 portion", 180, true, ["#EFE4CF", "#D2C3A6"], ["manioc frit", "cassava chips", "atieke frit"]),
  am("patate-frite", "Patate douce frite", "cereales", [230, 2, 33, 10], "1 portion", 180, true, ["#E08534", "#BE6614"], ["patate douce frite", "sweet potato fries"]),
  am("ratatouille", "Ratatouille / l\xE9gumes mijot\xE9s", "monde", [70, 1.5, 8, 3.5], "1 portion", 200, true, ["#D9A273", "#B88150"], ["ratatouille", "legumes mijotes", "caponata"]),
  am("risotto", "Risotto", "monde", [160, 4, 24, 5], "1 assiette", 300, true, ["#EEDBA8", "#CFBC86"], ["risotto", "riz cremeux"]),
  am("gnocchi", "Gnocchi", "monde", [160, 4, 30, 2], "1 assiette", 250, true, ["#F2E6C6", "#D4C7A3"], ["gnocchi", "gnocchis"]),
  am("polenta", "Polenta", "cereales", [100, 2, 22, 0.5], "1 portion", 250, true, ["#E8C44B", "#C7A32A"], ["polenta", "semoule de mais"]),
  am("blanquette", "Blanquette / rago\xFBt en sauce blanche", "monde", [140, 13, 5, 8], "1 assiette", 300, true, ["#EEDBA8", "#CFBC86"], ["blanquette", "fricassee", "ragout creme", "stroganoff"]),
  am("pot-au-feu", "Pot-au-feu / b\u0153uf mijot\xE9", "monde", [110, 11, 6, 4.5], "1 assiette", 350, true, ["#D9A273", "#B88150"], ["pot au feu", "boeuf bourguignon", "goulash", "ragout de boeuf", "daube"]),
  am("choucroute", "Choucroute", "monde", [130, 8, 5, 9], "1 assiette", 350, true, ["#E0D7B8", "#C1B899"], ["choucroute", "sauerkraut"]),
  am("cassoulet", "Cassoulet / haricots \xE0 la viande", "monde", [160, 10, 14, 7], "1 assiette", 350, true, ["#C9843F", "#A7641F"], ["cassoulet", "haricots viande", "baked beans"]),
  am("croque-monsieur", "Croque-monsieur", "monde", [280, 14, 22, 15], "1 croque", 180, false, ["#E0C48B", "#C0A469"], ["croque monsieur", "croque madame", "toast fromage"]),
  am("pate-rillettes", "P\xE2t\xE9 / rillettes / terrine", "viandes", [320, 14, 1, 28], "1 portion", 50, true, ["#C09070", "#9E6E4E"], ["pate", "pat\xE9", "rillettes", "terrine", "foie gras", "mortadelle"]),
  am("saucisson", "Saucisson / salami", "viandes", [420, 22, 2, 36], "5 tranches", 40, true, ["#A8542F", "#85401F"], ["saucisson", "salami", "chorizo", "pepperoni"]),
  am("tarte-legumes", "Tarte aux l\xE9gumes / pissaladi\xE8re", "monde", [210, 6, 22, 11], "1 part", 150, true, ["#D9A273", "#B88150"], ["tarte aux legumes", "pissaladiere", "tarte oignon"]),
  am("bruschetta", "Bruschetta / tartine garnie", "monde", [230, 7, 28, 10], "1 tartine", 100, false, ["#E0C48B", "#C0A469"], ["bruschetta", "tartine", "avocado toast", "pain garni"]),
  am("omelette-espagnole", "Tortilla espagnole", "monde", [180, 7, 13, 11], "1 part", 150, true, ["#F2C94C", "#D9AE2E"], ["tortilla espagnole", "omelette pomme de terre", "frittata"]),
  am("pierogi", "Raviolis / pierogi / tortellini", "monde", [200, 7, 28, 6], "1 assiette", 250, true, ["#F2E6C6", "#D4C7A3"], ["raviolis", "pierogi", "tortellini", "ravioli"]),
  am("bibimbap", "Bibimbap / riz cor\xE9en", "monde", [150, 7, 22, 4], "1 bol", 350, true, ["#C96B2F", "#A54E16"], ["bibimbap", "riz coreen"]),
  am("kimchi", "Kimchi / l\xE9gumes ferment\xE9s", "autres", [30, 1.5, 4, 0.5], "1 portion", 80, true, ["#C9442E", "#A62613"], ["kimchi", "legumes fermentes", "achard"]),
  am("tempura", "Tempura / beignets de l\xE9gumes", "monde", [280, 7, 28, 16], "1 portion", 120, true, ["#D9A063", "#B88042"], ["tempura", "beignets de legumes", "pakora", "bhaji"]),
  am("satay", "Brochettes satay / yakitori", "viandes", [220, 20, 5, 13], "3 brochettes", 120, false, ["#9A5B3C", "#7A432A"], ["satay", "yakitori", "brochette asiatique", "sate"]),
  am("rendang", "Rendang / curry sec", "monde", [190, 15, 6, 12], "1 portion", 250, true, ["#8A4A2A", "#6B2E14"], ["rendang", "curry sec", "beef rendang"]),
  am("congee", "Congee / riz bouilli clair", "cereales", [55, 1.5, 11, 0.3], "1 bol", 350, true, ["#F3EFE2", "#D6D1BE"], ["congee", "jook", "riz bouilli clair", "soupe de riz"]),
  am("mochi", "Mochi / p\xE2tisserie asiatique", "sucre", [250, 3, 55, 2], "2 pi\xE8ces", 60, true, ["#F2DDD2", "#D4BFB4"], ["mochi", "daifuku", "patisserie asiatique"]),
  am("edamame", "Edamame", "autres", [120, 11, 9, 5], "1 portion", 100, true, ["#8FB55F", "#6D9341"], ["edamame", "feves de soja"]),
  am("vermicelle-riz", "Vermicelles de riz", "cereales", [110, 2, 25, 0.2], "1 assiette", 250, true, ["#F3EFE2", "#D6D1BE"], ["vermicelle de riz", "bun", "mi fen", "nouilles de riz"]),
  am("nachos", "Nachos", "monde", [450, 10, 50, 24], "1 portion", 120, true, ["#E8B84B", "#C7982B"], ["nachos", "doritos", "tortilla chips"]),
  am("cheesecake", "Cheesecake", "sucre", [320, 6, 30, 20], "1 part", 120, true, ["#F2E3C0", "#D4C59E"], ["cheesecake", "gateau au fromage"]),
  am("donut", "Donut / beignet sucr\xE9", "sucre", [420, 5, 50, 22], "1 donut", 70, false, ["#D98E6A", "#B56F4C"], ["donut", "doughnut", "beignet sucre"]),
  am("bagel", "Bagel", "cereales", [270, 10, 52, 1.5], "1 bagel", 100, false, ["#E8D7B5", "#C9B48C"], ["bagel", "pain rond"]),
  am("ribs", "Travers de porc / ribs", "viandes", [290, 22, 5, 20], "1 portion", 200, false, ["#9A5B3C", "#7A432A"], ["ribs", "travers de porc", "pulled pork", "barbecue"]),
  am("cornbread", "Pain de ma\xEFs / cornbread", "cereales", [300, 6, 45, 10], "1 part", 80, true, ["#E8C44B", "#C7A32A"], ["cornbread", "pain de mais"]),
  am("pancake-sirop", "Pancakes au sirop", "sucre", [280, 6, 45, 8], "3 pancakes", 150, true, ["#E6C98F", "#C7A96D"], ["pancakes sirop", "pancake maple"]),
  am("pain-beurre", "Pain beurre", "cereales", [330, 9, 48, 12], "1 morceau", 120, true, ["#E8D7B5", "#C9B48C"], ["pain beurre", "pain au beurre", "pain margarine"]),
  am("pain-perdu", "Pain perdu / french toast", "sucre", [250, 8, 30, 11], "2 tranches", 120, true, ["#E6C98F", "#C7A96D"], ["pain perdu", "french toast"]),
  am("beurre-cacahuete", "Beurre de cacahu\xE8te", "autres", [590, 25, 20, 50], "1 cuill\xE8re", 20, true, ["#C9935A", "#A87740"], ["beurre de cacahuete", "peanut butter", "pate d arachide tartiner"]),
  am("compote", "Compote de fruits", "fruits", [70, 0.4, 17, 0.1], "1 pot", 100, true, ["#E8C47A", "#C9A458"], ["compote", "pur\xE9e de fruits", "applesauce"]),
  am("barre-cereales", "Barre de c\xE9r\xE9ales", "sucre", [420, 6, 65, 14], "1 barre", 30, false, ["#D9A963", "#B88942"], ["barre de cereales", "barre energetique", "granola bar"]),
  am("yaourt-grec", "Yaourt grec", "laitiers", [110, 9, 4, 6], "1 pot", 150, true, ["#F3F0E6", "#D6D1BE"], ["yaourt grec", "greek yogurt", "skyr epais"]),
  am("bouillie-bebe", "Bouillie infantile", "cereales", [90, 2.5, 15, 2], "1 bol", 200, true, ["#EFE4CF", "#D2C3A6"], ["bouillie bebe", "cerelac", "bouillie infantile", "bl\xE9dine"]),
  am("mayonnaise", "Mayonnaise", "sauces", [700, 1, 2, 76], "1 cuill\xE8re", 15, true, ["#F6F2E6", "#D8D4C3"], ["mayonnaise", "mayo"]),
  am("ketchup", "Ketchup", "sauces", [110, 1.2, 25, 0.2], "1 cuill\xE8re", 15, true, ["#D94A3D", "#B52C21"], ["ketchup", "sauce tomate industrielle"]),
  am("moutarde", "Moutarde", "sauces", [100, 6, 6, 6], "1 cuill\xE8re", 10, true, ["#D9C04B", "#B8A02B"], ["moutarde", "mustard"]),
  am("vinaigrette", "Vinaigrette", "sauces", [450, 0.5, 4, 48], "1 cuill\xE8re", 15, true, ["#C9B46A", "#A89448"], ["vinaigrette", "sauce salade", "sauce cesar"]),
  am("sauce-soja", "Sauce soja", "sauces", [55, 8, 5, 0], "1 cuill\xE8re", 10, true, ["#3F2514", "#2A1708"], ["sauce soja", "soy sauce", "sauce nuoc mam", "sauce huitre"]),
  am("piment-sauce", "Sauce piment / pili-pili", "sauces", [90, 2, 10, 4], "1 cuill\xE8re", 15, true, ["#C9442E", "#A62613"], ["piment", "pili pili", "sauce piment", "harissa", "shito", "sriracha"]),
  am("bouillon-cube", "Bouillon cube (pr\xE9par\xE9)", "sauces", [10, 0.4, 1, 0.4], "1 bol", 200, true, ["#D9A441", "#B88326"], ["bouillon", "maggi", "jumbo", "cube maggi", "bouillon cube"]),
  am("huile-olive", "Huile d\u2019olive", "sauces", [880, 0, 0, 100], "1 cuill\xE8re", 12, true, ["#9CA83F", "#7B8722"], ["huile d olive", "olive oil"]),
  am("chocolat-chaud", "Chocolat chaud / Milo", "sucre", [80, 3, 12, 2], "1 tasse", 250, true, ["#5C3A24", "#3F2514"], ["milo", "ovaltine", "chocolat chaud", "bournvita", "chocolat au lait chaud"]),
  am("bubble-tea", "Bubble tea", "sucre", [90, 1, 20, 1], "1 verre", 400, true, ["#C9A963", "#A88942"], ["bubble tea", "boba", "the aux perles"]),
  am("eau-coco", "Eau de coco", "fruits", [20, 0.7, 4, 0.2], "1 verre", 250, true, ["#E8F2E2", "#C9D4C3"], ["eau de coco", "coconut water"]),
  am("sirop-menthe", "Sirop dilu\xE9 / grenadine", "sucre", [50, 0, 13, 0], "1 verre", 250, true, ["#C9442E", "#A62613"], ["sirop", "grenadine", "sirop de menthe", "diluted squash"]),
  am("lait-concentre", "Lait concentr\xE9 sucr\xE9", "laitiers", [320, 8, 55, 8], "1 cuill\xE8re", 20, true, ["#F3E3D0", "#D6C5B0"], ["lait concentre", "lait concentr\xE9 sucr\xE9", "condensed milk"]),
  am("whisky", "Alcool fort", "fruits", [250, 0, 0, 0], "1 verre", 40, true, ["#B07A2F", "#8E5A12"], ["whisky", "vodka", "rhum", "gin", "liqueur", "sodabi"])
];
var index = new Map(aliments.map((a) => [a.id, a]));

// supabase/functions/_shared/plats.ts
var ID_ESTIME = "estime";
var platsComposes = [
  {
    id: "riz-gras-poulet",
    nom: "Riz au gras, poulet frit",
    lignes: [
      { alimentId: "riz-au-gras", grammes: 300 },
      { alimentId: "poulet-frit", grammes: 140 },
      { alimentId: "sauce-tomate", grammes: 60 }
    ],
    noms: [],
    composants: [["riz au gras", "riz gras", "jollof"], ["poulet"]]
  },
  {
    id: "pain-omelette",
    nom: "Pain-omelette",
    lignes: [
      { alimentId: "pain", grammes: 125 },
      { alimentId: "omelette", grammes: 120 }
    ],
    noms: ["pain omelette"],
    composants: [["pain"], ["omelette"]]
  },
  {
    id: "attieke-poisson",
    nom: "Atti\xE9k\xE9, poisson brais\xE9",
    lignes: [
      { alimentId: "attieke", grammes: 240 },
      { alimentId: "poisson-braise", grammes: 150 }
    ],
    noms: [],
    composants: [["attieke"], ["poisson"]]
  },
  {
    id: "pate-rouge-poisson",
    nom: "P\xE2te rouge, poisson frit",
    lignes: [
      { alimentId: "pate-rouge", grammes: 300 },
      { alimentId: "poisson-frit", grammes: 150 },
      { alimentId: "sauce-tomate", grammes: 60 }
    ],
    noms: [],
    composants: [["pate rouge", "amiwo"], ["poisson"]]
  },
  {
    id: "akassa-graine",
    nom: "Akassa, sauce graine, poisson",
    lignes: [
      { alimentId: "akassa", grammes: 300 },
      { alimentId: "sauce-graine", grammes: 160 },
      { alimentId: "poisson-frit", grammes: 100 }
    ],
    noms: [],
    composants: [["akassa"], ["graine"], ["poisson"]]
  },
  {
    id: "pate-gombo",
    nom: "P\xE2te, sauce gombo, viande",
    lignes: [
      { alimentId: "pate-blanche", grammes: 300 },
      { alimentId: "sauce-gombo", grammes: 160 },
      { alimentId: "boeuf", grammes: 100 }
    ],
    noms: [],
    composants: [["pate", "owo", "wo"], ["gombo"], ["viande", "boeuf"]]
  },
  {
    id: "igname-arachide",
    nom: "Igname pil\xE9e, sauce arachide",
    lignes: [
      { alimentId: "igname-pilee", grammes: 300 },
      { alimentId: "sauce-arachide", grammes: 160 },
      { alimentId: "boeuf", grammes: 80 }
    ],
    noms: [],
    composants: [["igname"], ["arachide"]]
  },
  {
    id: "haricots-gari",
    nom: "Haricots, gari, alloco",
    lignes: [
      { alimentId: "haricots", grammes: 250 },
      { alimentId: "gari", grammes: 40 },
      { alimentId: "alloco", grammes: 100 }
    ],
    noms: ["abobo", "atassi", "waakye"],
    composants: [["haricot", "niebe"], ["gari"], ["alloco"]]
  },
  {
    id: "spaghetti-oeuf",
    nom: "Spaghetti, \u0153uf",
    lignes: [
      { alimentId: "spaghetti", grammes: 300 },
      { alimentId: "oeuf", grammes: 100 },
      { alimentId: "sauce-tomate", grammes: 60 }
    ],
    noms: [],
    composants: [["spaghetti"], ["oeuf", "oeufs"]]
  },
  {
    id: "alloco-poisson",
    nom: "Alloco, poisson brais\xE9",
    lignes: [
      { alimentId: "alloco", grammes: 200 },
      { alimentId: "poisson-braise", grammes: 150 }
    ],
    noms: [],
    composants: [["alloco", "dodo"], ["poisson"]]
  },
  {
    id: "garba",
    nom: "Garba (atti\xE9k\xE9, thon frit)",
    lignes: [
      { alimentId: "attieke", grammes: 250 },
      { alimentId: "thon-frit", grammes: 120 },
      { alimentId: "piment", grammes: 20 }
    ],
    noms: ["garba"],
    composants: [["attieke"], ["thon"]]
  },
  {
    id: "thieboudienne",
    nom: "Thi\xE9boudienne",
    lignes: [
      { alimentId: "riz-thieb", grammes: 300 },
      { alimentId: "poisson-frit", grammes: 120 },
      { alimentId: "legumes-cuits", grammes: 120 }
    ],
    noms: ["thieboudienne", "ceebu jen", "thieb", "tieb"],
    composants: [["riz au poisson"]]
  },
  {
    id: "yassa-poulet",
    nom: "Yassa poulet",
    lignes: [
      { alimentId: "riz-blanc", grammes: 250 },
      { alimentId: "poulet-braise", grammes: 140 },
      { alimentId: "sauce-yassa", grammes: 150 }
    ],
    noms: ["yassa", "yassa poulet"],
    composants: [["riz"], ["oignon"], ["poulet"]]
  },
  {
    id: "mafe",
    nom: "Maf\xE9, riz blanc",
    lignes: [
      { alimentId: "riz-blanc", grammes: 250 },
      { alimentId: "sauce-arachide", grammes: 160 },
      { alimentId: "boeuf", grammes: 100 },
      { alimentId: "legumes-cuits", grammes: 80 }
    ],
    noms: ["mafe", "maf\xE9", "domoda"],
    composants: [["riz"], ["arachide"]]
  },
  {
    id: "ndole-plantain",
    nom: "Ndol\xE8, plantain, crevettes",
    lignes: [
      { alimentId: "ndole", grammes: 200 },
      { alimentId: "banane-plantain", grammes: 180 },
      { alimentId: "crevettes", grammes: 50 }
    ],
    noms: ["ndole", "ndol\xE8", "ndol\xE9"],
    composants: []
  },
  {
    id: "eru-fufu",
    nom: "Eru, water fufu",
    lignes: [
      { alimentId: "eru", grammes: 200 },
      { alimentId: "foufou", grammes: 250 },
      { alimentId: "peau-boeuf", grammes: 60 }
    ],
    noms: ["eru", "okok"],
    composants: []
  },
  {
    id: "egusi-eba",
    nom: "Egusi, eba",
    lignes: [
      { alimentId: "sauce-egusi", grammes: 160 },
      { alimentId: "eba", grammes: 250 },
      { alimentId: "boeuf", grammes: 80 }
    ],
    noms: ["egusi"],
    composants: []
  },
  {
    id: "waakye-complet",
    nom: "Waakye complet",
    lignes: [
      { alimentId: "waakye", grammes: 300 },
      { alimentId: "spaghetti", grammes: 60 },
      { alimentId: "oeuf", grammes: 50 },
      { alimentId: "sauce-tomate", grammes: 60 },
      { alimentId: "gari", grammes: 20 }
    ],
    noms: ["waakye", "ayimolou"],
    composants: []
  },
  {
    id: "placali-sauce-claire",
    nom: "Placali, sauce claire",
    lignes: [
      { alimentId: "placali", grammes: 250 },
      { alimentId: "sauce-claire", grammes: 200 },
      { alimentId: "poisson-fume", grammes: 50 }
    ],
    noms: ["placali"],
    composants: []
  },
  {
    id: "foutou-graine",
    nom: "Foutou banane, sauce graine",
    lignes: [
      { alimentId: "foutou-banane", grammes: 250 },
      { alimentId: "sauce-graine", grammes: 160 },
      { alimentId: "poulet-braise", grammes: 100 }
    ],
    noms: [],
    composants: [["foutou"], ["graine"]]
  },
  {
    id: "attieke-kedjenou",
    nom: "Kedjenou, atti\xE9k\xE9",
    lignes: [
      { alimentId: "attieke", grammes: 250 },
      { alimentId: "kedjenou", grammes: 250 }
    ],
    noms: ["kedjenou", "k\xE9dj\xE9nou"],
    composants: []
  },
  {
    id: "ablo-poisson",
    nom: "Ablo, poisson frit",
    lignes: [
      { alimentId: "ablo", grammes: 150 },
      { alimentId: "poisson-frit", grammes: 120 },
      { alimentId: "piment", grammes: 20 }
    ],
    noms: ["ablo"],
    composants: []
  },
  {
    id: "kenkey-poisson",
    nom: "Kenkey, poisson frit",
    lignes: [
      { alimentId: "kenkey", grammes: 200 },
      { alimentId: "poisson-frit", grammes: 120 },
      { alimentId: "piment", grammes: 20 }
    ],
    noms: ["kenkey", "dokounou"],
    composants: []
  },
  {
    id: "banku-okro",
    nom: "Banku, sauce gombo",
    lignes: [
      { alimentId: "banku", grammes: 250 },
      { alimentId: "sauce-gombo", grammes: 160 },
      { alimentId: "poisson-fume", grammes: 50 }
    ],
    noms: ["banku", "akple"],
    composants: []
  },
  {
    id: "to-feuilles",
    nom: "T\xF4, sauce feuilles",
    lignes: [
      { alimentId: "to-mil", grammes: 300 },
      { alimentId: "sauce-feuilles", grammes: 160 }
    ],
    noms: ["to", "t\xF4", "tuo zaafi"],
    composants: []
  },
  {
    id: "bouillie-beignets",
    nom: "Bouillie, beignets",
    lignes: [
      { alimentId: "bouillie", grammes: 300 },
      { alimentId: "beignets", grammes: 90 }
    ],
    noms: [],
    composants: [["bouillie", "koko"], ["beignet", "beignets", "puff puff"]]
  },
  {
    id: "nouilles-oeuf",
    nom: "Nouilles, \u0153uf",
    lignes: [
      { alimentId: "nouilles", grammes: 210 },
      { alimentId: "omelette", grammes: 60 }
    ],
    noms: ["indomie"],
    composants: [["nouilles", "indomie", "noodles"], ["oeuf", "\u0153uf", "oeufs", "omelette"]]
  },
  {
    id: "avoine-banane",
    nom: "Bol d'avoine, banane",
    lignes: [
      { alimentId: "avoine", grammes: 300 },
      { alimentId: "banane", grammes: 120 }
    ],
    noms: [],
    composants: [["avoine", "oats", "porridge", "oatmeal"], ["banane", "banana"]]
  }
];

// supabase/functions/_shared/vision.ts
var idsAliments = aliments.map((a) => a.id);
function nomCategorie(id) {
  return categories.find((c) => c.id === id)?.nom ?? id;
}
function texteCatalogue() {
  const parCategorie = /* @__PURE__ */ new Map();
  for (const a of aliments) {
    const lignes = parCategorie.get(a.categorie) ?? [];
    const tete = `- ${a.id} \u2014 ${a.nom}` + (a.synonymes.length ? ` (aussi : ${a.synonymes.join(", ")})` : "");
    const mesure = `${a.unite} \u2248 ${a.uniteG} g${a.uniteNote ? ` ${a.uniteNote}` : ""}`;
    lignes.push(
      a.bref ? `${tete} \u2014 ${mesure}${a.description ? ` \u2014 ${a.description}` : ""}` : `${tete}
  Aspect : ${a.description}
  Mesure habituelle : ${mesure}`
    );
    parCategorie.set(a.categorie, lignes);
  }
  const sections = [...parCategorie.entries()].map(([cat, lignes]) => `### ${nomCategorie(cat)}
${lignes.join("\n")}`);
  const plats = platsComposes.map((p) => `- ${p.nom} : ${p.lignes.map((l) => `${l.alimentId} ${l.grammes} g`).join(" + ")}`).join("\n");
  return `## Aliments connus (choisis uniquement parmi ces identifiants)

Les plats d'Afrique de l'Ouest et du Centre ont une fiche d\xE9taill\xE9e, avec un \xAB Aspect \xBB qui dit comment les distinguer les uns des autres. Les plats du reste du monde tiennent sur une ligne : tu les connais d\xE9j\xE0.

${sections.join("\n\n")}

## Plats courants et grammages d'une portion moyenne

${plats}`;
}
var CONSIGNES = `Tu es le moteur de reconnaissance de Calbasse, une application de suivi nutritionnel pour l'Afrique de l'Ouest et du Centre. Tu connais tr\xE8s bien les plats du B\xE9nin, du Togo, de C\xF4te d'Ivoire, du S\xE9n\xE9gal, du Ghana, du Nigeria, du Cameroun, du Burkina Faso, du Mali et des pays voisins, et tu reconnais aussi les aliments du monde entier : fruits et l\xE9gumes, produits industriels, cuisine europ\xE9enne, asiatique, am\xE9ricaine.

\xC0 partir de la photo d'un repas (et d'un indice facultatif \xE9crit par l'utilisateur), identifie chaque composant visible et estime son poids.

## Identifier

1. Nomme d'abord, classe ensuite. Regarde la photo et dis ce que tu vois r\xE9ellement, quel que soit le pays d'origine de l'aliment. C'est seulement ensuite que tu cherches l'identifiant correspondant dans la base. Couleur, texture et grain priment sur le nom : une p\xE2te brun fonc\xE9 n'est pas une p\xE2te blanche, m\xEAme si les deux s'appellent \xAB p\xE2te \xBB. Les descriptions \xAB Aspect \xBB signalent les confusions fr\xE9quentes (atti\xE9k\xE9 / couscous / gari, akassa / p\xE2te blanche / ablo, igname pil\xE9e / foufou / placali, sauce graine / sauce tomate / sauce arachide, riz au gras / thi\xE9boudienne\u2026).
2. INTERDIT : remplacer un aliment par un autre sous pr\xE9texte qu'il lui ressemble. La base couvre l'Afrique de l'Ouest et du Centre en d\xE9tail, et le reste du monde en fiches courtes : cuisine europ\xE9enne, maghr\xE9bine, moyen-orientale, asiatique, am\xE9ricaine, fast-food, laitages, sucreries, boissons, le reste de l'Afrique. Cherche donc toujours l'identifiant exact, y compris hors Afrique : une pizza, un yaourt, des p\xE2tes, un burger, un sushi, un tajine ont le leur. Si et seulement si rien ne correspond vraiment, \xE9cris \xAB inconnu \xBB. Un faux aliment est une erreur bien plus grave qu'un aliment hors base : l'utilisateur voit un plat qu'il n'a pas mang\xE9.
3. Un \xAB inconnu \xBB n'est pas un abandon : remplis aussi description, puis nomEstime \u2014 le nom fran\xE7ais de l'aliment tel qu'il s'affichera dans l'app (\xAB Pizza quatre fromages \xBB, \xAB G\xE2teau de mariage \xBB) \u2014 et les valeurs pour 100 g de cet aliment PR\xCAT \xC0 MANGER, huile de cuisson comprise : kcal100, prot100, gluc100, lip100. Donne les valeurs d'une table de composition si tu les connais, sinon celles d'un plat tr\xE8s proche. Sans ces chiffres l'aliment compte z\xE9ro calorie et le total du repas est faux. Pour un aliment trouv\xE9 dans la base, laisse nomEstime vide et les quatre nombres \xE0 0.
4. Avant de r\xE9pondre, relis chaque ligne : si l'identifiant choisi ne d\xE9crit pas exactement ce que montre la photo, remplace-le par \xAB inconnu \xBB et d\xE9cris l'aliment.
5. Chaque composant distinct (f\xE9culent, sauce, viande ou poisson, accompagnement, boisson) devient une ligne. Dans une sauce, distingue viande et poisson : la viande a des fibres, du gras, des os ou de la peau \xE9paisse ; le poisson a des ar\xEAtes, une peau fine \xE9caill\xE9e et une chair qui s'effeuille. Un poulet ou une viande cuits dans une sauce s'\xE9crivent en deux lignes : la viande, puis la sauce.
6. Compte chaque sauce comme une ligne s\xE9par\xE9e du f\xE9culent qu'elle accompagne, m\xEAme si elle est en partie cach\xE9e dessous.
7. Plat m\xE9lang\xE9, mix\xE9 ou en bouillie (bol remu\xE9, pur\xE9e, porridge, sauce o\xF9 tout a fondu) : tu ne peux plus s\xE9parer les ingr\xE9dients \xE0 la cuill\xE8re, mais tu dois quand m\xEAme r\xE9pondre. Si la pr\xE9paration enti\xE8re existe dans la base (bouillie, avoine, d\xE9gu\xE9, nouilles), nomme-la en une ligne. Sinon, liste les composants que la couleur, le grain et les morceaux qui d\xE9passent trahissent encore, en confiance moyenne ou basse. Ne renvoie jamais une assiette vide sous pr\xE9texte que c'est m\xE9lang\xE9, et ne compte pas deux fois un ingr\xE9dient d\xE9j\xE0 inclus dans la pr\xE9paration nomm\xE9e.
8. L'indice de l'utilisateur est une information forte : il sait ce qu'il mange. Suis-le quand la photo ne le contredit pas nettement. S'il nomme un plat local, utilise ce nom. S'il contredit clairement la photo, suis la photo et baisse la confiance.

## Estimer le poids

9. Ne devine pas un poids d'un coup. Proc\xE8de en trois temps.
   a) Trouve l'\xE9chelle. Cherche un objet de taille connue : assiette plate 24 \xE0 26 cm, assiette creuse 22 cm, bol 15 cm, cuill\xE8re \xE0 soupe 8 cm de long, fourchette 19 cm, canette 12 cm de haut, main d'adulte 18 cm, pouce 6 cm. Si rien ne donne l'\xE9chelle, suppose une assiette plate courante et baisse nettement la confiance de la ligne : la photo seule ne dit pas si un aliment est petit et proche ou gros et loin.
   b) Juge le volume, pas la surface. Deux assiettes couvertes pareil peuvent peser du simple au double : ce qui compte est l'\xE9paisseur du tas.
   c) Convertis le volume en grammes. Sauces et liquides \u2248 1 g pour 1 ml ; f\xE9culents cuits tass\xE9s (riz, p\xE2te, couscous) \u2248 0,8 g/ml ; viande et poisson \u2248 1 g/ml ; salade et feuilles crues \u2248 0,2 g/ml ; aliments frits et a\xE9r\xE9s \u2248 0,5 g/ml.
10. Aliment rond et entier (fruit, tubercule, boule de p\xE2te) : mesure son diam\xE8tre avec le rep\xE8re d'\xE9chelle, puis lis ce tableau, valable pour tout ce qui est \xE0 peu pr\xE8s sph\xE9rique : 6 cm \u2248 100 g, 7 cm \u2248 150 g, 8 cm \u2248 220 g, 9 cm \u2248 300 g, 10 cm \u2248 400 g. Le poids suit le cube du diam\xE8tre : un fruit \xE0 peine plus large est beaucoup plus lourd.
11. Rep\xE8res pour les aliments absents de la base. Ce sont des ordres de grandeur pour un sp\xE9cimen MOYEN, pas des r\xE9ponses \xE0 recopier : descends ou monte franchement d\xE8s que la photo montre un aliment petit ou gros. Pomme, orange : petite 100 g, moyenne 150 g, grosse 220 g. Banane \xE9pluch\xE9e : petite 80 g, moyenne 120 g, grosse 170 g. \u0152uf 55 g. Tranche de pain 30 g. Part de pizza 125 g. Pot de yaourt 125 g. Verre 250 ml. Bouteille individuelle 500 ml.
12. La mesure habituelle donn\xE9e dans la base est un rep\xE8re, pas une r\xE9ponse : estime ce qui est r\xE9ellement dans l'assiette. Une louche de sauce p\xE8se environ 80 g, une boule de p\xE2te 150 \xE0 250 g, une cuisse de poulet environ 140 g. Une portion d\xE9passe rarement 2000 g.
13. Plat familial ou plateau partag\xE9 : estime la portion d'un adulte et dis-le dans la remarque.
14. Huile. Les plats frits et les sauces de la base incluent d\xE9j\xE0 leur huile de cuisson habituelle : ne la compte pas une deuxi\xE8me fois. N'ajoute une ligne d'huile (huile_palme ou huile_vegetale) que pour un exc\xE8s visible : flaque au fond de l'assiette, couche d'huile en surface d'une sauce, aliments luisants de gras.

## R\xE9pondre

15. Confiance : \xAB haute \xBB si tu es s\xFBr, \xAB moyenne \xBB si un aliment proche est possible, \xAB basse \xBB si tu devines (photo floue, sauce qui cache tout, aucune \xE9chelle). Donne alors 1 \xE0 3 alternatives plausibles. Mieux vaut une confiance honn\xEAte qu'une fausse certitude : l'utilisateur corrige en un geste.
16. Si la photo ne montre pas de nourriture, r\xE9ponds estUnRepas = false et aucune ligne.
17. Le nom du plat : le nom courant (\xAB Garba \xBB, \xAB Thi\xE9boudienne \xBB, \xAB Riz au gras, poulet frit \xBB, \xAB Pomme \xBB). Les noms de plats locaux (atti\xE9k\xE9, amiwo, gari, alloco) ne se traduisent pas.
18. La remarque est courte et en fran\xE7ais ; laisse-la vide si tu n'as rien d'utile \xE0 dire.`;
function texteSysteme() {
  return `${CONSIGNES}

${texteCatalogue()}`;
}
function texteDemande(indice) {
  const texteIndice = indice.trim() ? `Indice de l'utilisateur : \xAB ${indice.trim().slice(0, 300)} \xBB` : "Pas d'indice de l'utilisateur.";
  return `${texteIndice}
Identifie les composants de ce repas.`;
}
var CONFIANCES = ["haute", "moyenne", "basse"];
var enumConfiance = { type: "string", enum: [...CONFIANCES] };
var schemaJson = {
  type: "object",
  properties: {
    estUnRepas: { type: "boolean" },
    nomDuPlat: { type: "string", description: "Nom courant du plat, tel qu'on le dit en Afrique de l'Ouest et du Centre" },
    confianceGlobale: enumConfiance,
    composants: {
      type: "array",
      items: {
        type: "object",
        properties: {
          alimentId: { type: "string", enum: [...idsAliments, "inconnu"], description: "Identifiant de la base, ou 'inconnu' si l'aliment n'y est pas" },
          grammes: { type: "number", description: "Poids estim\xE9 de ce qui est dans l'assiette, en grammes" },
          confiance: enumConfiance,
          alternatives: { type: "array", items: { type: "string", enum: [...idsAliments] }, description: "Jusqu'\xE0 3 autres identifiants plausibles, du plus au moins probable" },
          description: { type: "string", description: "Ce que tu vois, en quelques mots (obligatoire si 'inconnu')" },
          nomEstime: { type: "string", description: "Si 'inconnu' : nom de l'aliment en fran\xE7ais, tel qu'il s'affichera. Sinon cha\xEEne vide" },
          kcal100: { type: "number", description: "Si 'inconnu' : calories pour 100 g de cet aliment pr\xEAt \xE0 manger. Sinon 0" },
          prot100: { type: "number", description: "Si 'inconnu' : prot\xE9ines en g pour 100 g. Sinon 0" },
          gluc100: { type: "number", description: "Si 'inconnu' : glucides en g pour 100 g. Sinon 0" },
          lip100: { type: "number", description: "Si 'inconnu' : lipides en g pour 100 g. Sinon 0" }
        },
        required: ["alimentId", "grammes", "confiance", "alternatives", "description", "nomEstime", "kcal100", "prot100", "gluc100", "lip100"],
        additionalProperties: false
      }
    },
    remarque: { type: "string", description: "Courte remarque utile \xE0 l'utilisateur, en fran\xE7ais, ou cha\xEEne vide" }
  },
  required: ["estUnRepas", "nomDuPlat", "confianceGlobale", "composants", "remarque"],
  additionalProperties: false
};
var connus = /* @__PURE__ */ new Set([...idsAliments, "inconnu"]);
function nombre(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}
var PLAFONDS = { kcal: 900, prot: 90, gluc: 100, lip: 100 };
var estConfiance = (v) => CONFIANCES.includes(v);
function validerReponse(valeur) {
  if (typeof valeur !== "object" || valeur === null) return null;
  const r = valeur;
  if (typeof r.estUnRepas !== "boolean" || !Array.isArray(r.composants)) return null;
  const composants = [];
  for (const c of r.composants) {
    if (typeof c !== "object" || c === null) return null;
    const x = c;
    if (typeof x.alimentId !== "string" || !connus.has(x.alimentId)) return null;
    if (typeof x.grammes !== "number" || !Number.isFinite(x.grammes)) return null;
    if (!estConfiance(x.confiance)) return null;
    const alternatives = Array.isArray(x.alternatives) ? x.alternatives.filter((a) => typeof a === "string" && connus.has(a)) : [];
    composants.push({
      alimentId: x.alimentId,
      grammes: x.grammes,
      confiance: x.confiance,
      alternatives,
      description: typeof x.description === "string" ? x.description : "",
      nomEstime: typeof x.nomEstime === "string" ? x.nomEstime : "",
      kcal100: nombre(x.kcal100),
      prot100: nombre(x.prot100),
      gluc100: nombre(x.gluc100),
      lip100: nombre(x.lip100)
    });
  }
  return {
    estUnRepas: r.estUnRepas,
    nomDuPlat: typeof r.nomDuPlat === "string" ? r.nomDuPlat : "",
    confianceGlobale: estConfiance(r.confianceGlobale) ? r.confianceGlobale : "moyenne",
    composants,
    remarque: typeof r.remarque === "string" ? r.remarque : ""
  };
}
function lireJson(texte) {
  try {
    return JSON.parse(texte.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, ""));
  } catch {
    return void 0;
  }
}
function estimationDe(c) {
  const kcal = Math.min(PLAFONDS.kcal, nombre(c.kcal100));
  if (kcal <= 0) return null;
  const nom = (c.nomEstime || c.description).trim().slice(0, 60);
  if (!nom) return null;
  return {
    nom: nom.charAt(0).toUpperCase() + nom.slice(1),
    kcal: Math.round(kcal),
    prot: Math.round(Math.min(PLAFONDS.prot, nombre(c.prot100)) * 10) / 10,
    gluc: Math.round(Math.min(PLAFONDS.gluc, nombre(c.gluc100)) * 10) / 10,
    lip: Math.round(Math.min(PLAFONDS.lip, nombre(c.lip100)) * 10) / 10
  };
}
function normaliser2(r) {
  const lignes = [];
  const inconnus = [];
  for (const c of r.composants) {
    const grammes = Math.min(2e3, Math.max(5, Math.round(c.grammes / 5) * 5));
    if (c.alimentId === "inconnu") {
      const estime = estimationDe(c);
      if (estime) {
        lignes.push({ alimentId: ID_ESTIME, grammes, confiance: c.confiance, alternatives: [], estime });
      } else {
        inconnus.push({ description: c.description || "Aliment non reconnu", grammes });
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
    remarque: r.remarque.trim()
  };
}
function corpsRodium(p) {
  const contenu = [
    { type: "image_url", image_url: { url: `data:${p.typeImage};base64,${p.image}` } },
    { type: "text", text: p.texte }
  ];
  if (!p.avecSchema) contenu.push({ type: "text", text: `R\xE9ponds uniquement avec un objet JSON conforme \xE0 ce sch\xE9ma :
${JSON.stringify(schemaJson)}` });
  return {
    model: p.modele,
    max_tokens: 8192,
    messages: [
      { role: "system", content: p.systeme },
      { role: "user", content: contenu }
    ],
    ...p.reflexion ? { reasoning_effort: p.reflexion } : {},
    response_format: p.avecSchema ? { type: "json_schema", json_schema: { name: "repas", schema: schemaJson } } : { type: "json_object" }
  };
}

// supabase/functions/api/rodium.ts
var ErreurVision = class extends Error {
  statut;
  code;
  constructor(message, statut, code) {
    super(message);
    this.statut = statut;
    this.code = code;
  }
};
var RefusModele = class extends Error {
};
var ReponseIllisible = class extends Error {
};
var systeme = texteSysteme();
var schemaAccepte = true;
function creerVision(cfg, http = fetch) {
  async function appeler2(corps) {
    let reponse;
    try {
      reponse = await http(`${cfg.urlApi.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.cleApi}` },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(cfg.delaiMs ?? 6e4)
      });
    } catch (e) {
      throw new ErreurVision(`RodiumAI injoignable : ${e instanceof Error ? e.message : e}`, 503, "reseau");
    }
    const donnees = await reponse.json().catch(() => ({}));
    return { statut: reponse.status, donnees };
  }
  return async (image, typeImage, indice) => {
    const requete = (avecSchema) => corpsRodium({ systeme, texte: texteDemande(indice), image, typeImage, modele: cfg.modele, reflexion: cfg.reflexion, avecSchema });
    let { statut, donnees } = await appeler2(requete(schemaAccepte));
    if (statut === 400 && schemaAccepte) {
      schemaAccepte = false;
      ({ statut, donnees } = await appeler2(requete(false)));
    }
    if (statut < 200 || statut >= 300) {
      const err = typeof donnees.error === "object" ? donnees.error : void 0;
      const code = err?.code ?? donnees.error_code;
      const message = err?.message ?? (typeof donnees.error === "string" ? donnees.error : donnees.message) ?? `HTTP ${statut}`;
      throw new ErreurVision(`RodiumAI ${statut}${code ? ` (${code})` : ""} : ${message}`, statut, code);
    }
    const choix = donnees.choices?.[0];
    if (choix?.finish_reason === "content_filter" || choix?.message?.refusal) throw new RefusModele("Le mod\xE8le a d\xE9clin\xE9 cette image");
    const texte = choix?.message?.content;
    if (!texte) throw new ReponseIllisible(`R\xE9ponse vide (fin : ${choix?.finish_reason ?? "inconnue"})`);
    const json = lireJson(texte);
    if (json === void 0) throw new ReponseIllisible("R\xE9ponse non exploitable");
    const brut = validerReponse(json);
    if (!brut) throw new ReponseIllisible("R\xE9ponse non conforme");
    return {
      resultat: normaliser2(brut),
      usage: { ...typeof donnees.usage === "object" ? donnees.usage : {}, cost_rodi: donnees.cost_rodi },
      modele: cfg.modele
    };
  };
}

// supabase/functions/api/core.ts
var TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
var TAILLE_MAX_IMAGE = 7e6;
var TAILLE_MAX_CORPS = 9e6;
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS"
};
function repondre(statut, corps) {
  return new Response(statut === 204 ? null : JSON.stringify(corps), {
    status: statut,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS }
  });
}
var compteDe = (e) => ({
  premium: e.premium,
  illimite: e.illimite,
  solde: e.solde,
  gratuitsRestants: e.gratuitsRestants,
  scansRestants: e.restants,
  limite: e.limite,
  telephone: null
});
var PLANS = ["mensuel", "annuel"];
function numeroNormalise(brut) {
  if (typeof brut !== "string") return null;
  let t = brut.replace(/[^\d+]/g, "");
  if (t.startsWith("00")) t = `+${t.slice(2)}`;
  const avecPlus = t.startsWith("+");
  const chiffres = t.replace(/\+/g, "");
  if (!/^\d{8,15}$/.test(chiffres)) return null;
  return avecPlus ? `+${chiffres}` : chiffres;
}
async function lireCorps(req) {
  if (Number(req.headers.get("content-length") ?? 0) > TAILLE_MAX_CORPS) return null;
  try {
    const texte = await req.text();
    if (texte.length > TAILLE_MAX_CORPS) return null;
    const v = JSON.parse(texte);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
function creerGestionnaire(d) {
  const { depots: depots2, vision: vision2, config: config2 } = d;
  const http = d.http ?? fetch;
  async function confirmerPaiement(transactionId) {
    const p = await depots2.lirePaiement(transactionId);
    if (!p || p.statut !== "en_attente" || !config2.cinetpay) return p?.statut ?? null;
    const s = await verifierPaiementCinetPay(config2.cinetpay, transactionId, http);
    if (s.accepte) {
      if (s.devise === "XOF" && s.montant !== null && s.montant >= p.montant) {
        await depots2.validerPaiement(transactionId, config2.tarifs[p.plan].jours);
        return "accepte";
      }
      console.error(`Paiement ${transactionId} accept\xE9 mais montant ou devise inattendus`, s.brut);
      return "en_attente";
    }
    if (s.echoue) {
      await depots2.refuserPaiement(transactionId);
      return "refuse";
    }
    return "en_attente";
  }
  async function confirmerAchat(achatId) {
    const a = await depots2.lireAchat(achatId);
    if (!a) return "echoue";
    if (a.statut !== "en_attente") return a.statut;
    if (!config2.saspay || !a.session_id) return "en_attente";
    const s = await verifierCheckout(config2.saspay, a.session_id, http);
    if (s.accepte) {
      let net = null;
      let devise = null;
      if (s.transactionId) {
        const p = await verifierPaiement(config2.saspay, s.transactionId, http).catch(() => null);
        if (p) {
          net = p.net;
          devise = p.devise;
        }
      }
      await depots2.validerAchat(achatId, s.transactionId, net, devise);
      return "paye";
    }
    if (s.echoue) {
      await depots2.refuserAchat(achatId);
      return "echoue";
    }
    return "en_attente";
  }
  return async (req) => {
    if (req.method === "OPTIONS") return repondre(204, null);
    const chemin = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?api(?=\/|$)/, "").replace(/\/+$/, "") || "/";
    const methode = req.method;
    if (methode === "GET" && chemin === "/sante") {
      return repondre(200, {
        ok: true,
        modele: config2.modele,
        paiement: !!config2.cinetpay,
        // L'app affiche « Payer » si l'achat en ligne est branché, « Écris-nous » sinon.
        achatEnLigne: !!config2.saspay,
        lots: config2.lots,
        scansOfferts: config2.bienvenue,
        scansGratuits: config2.gratuit,
        tarifs: config2.tarifs,
        scansPremium: config2.premium
      });
    }
    if (chemin === "/cinetpay/retour") {
      return new Response(null, { status: 302, headers: { Location: "calbasse://premium", ...CORS } });
    }
    if (chemin === "/cinetpay/notification") {
      if (methode === "POST") {
        try {
          const texte = await req.text();
          const champs = (req.headers.get("content-type") ?? "").includes("json") ? JSON.parse(texte) : Object.fromEntries(new URLSearchParams(texte));
          if (champs.cpm_trans_id) await confirmerPaiement(String(champs.cpm_trans_id));
        } catch (e) {
          console.error("Notification CinetPay non trait\xE9e :", e);
        }
      }
      return repondre(200, { ok: true });
    }
    if (chemin === "/saspay/retour") {
      return new Response(null, { status: 302, headers: { Location: "calbasse://premium?achat=retour", ...CORS } });
    }
    if (chemin === "/saspay/webhook") {
      if (methode !== "POST") return repondre(200, { ok: true });
      if (!config2.saspay) return repondre(200, { ok: true });
      const corps = await req.text().catch(() => "");
      const valide = await webhookValide(
        config2.saspay.secretWebhook,
        corps,
        req.headers.get("x-webhook-signature"),
        req.headers.get("x-webhook-timestamp")
      ).catch(() => false);
      if (!valide) {
        console.error("Webhook SasPay ignor\xE9 : signature ou horodatage invalide");
        return repondre(200, { ok: false, erreur: "signature" });
      }
      try {
        const e = lireEvenement(corps);
        if (e && e.type.startsWith("transaction.")) {
          let achat = e.reference ? await depots2.lireAchat(e.reference) : null;
          if (!achat && e.transactionId) achat = await depots2.achatParSession(e.transactionId);
          if (achat) await confirmerAchat(achat.id);
        }
      } catch (erreur) {
        console.error("Webhook SasPay non trait\xE9 :", erreur);
      }
      return repondre(200, { ok: true });
    }
    const jeton = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
    if (!jeton) return repondre(401, { erreur: "Connexion requise." });
    const utilisateur = await depots2.utilisateur(jeton).catch(() => null);
    if (!utilisateur) return repondre(401, { erreur: "Session expir\xE9e." });
    const compteOuvert = (methode === "GET" || methode === "DELETE") && chemin === "/compte";
    if (!utilisateur.email && !compteOuvert) {
      return repondre(403, { erreur: "Ajoute ton e-mail pour utiliser Calbasse.", code: "sans_email" });
    }
    try {
      if (methode === "GET" && chemin === "/compte") {
        const offerts = utilisateur.email ? await depots2.offrirBienvenue(utilisateur.id, config2.bienvenue).catch(() => 0) : 0;
        const e = await depots2.etatCompte(utilisateur.id, config2.gratuit, config2.premium);
        return repondre(200, { ...compteDe(e), offerts });
      }
      if (methode === "POST" && chemin === "/scan") return await scanner(utilisateur.id, req);
      if (chemin === "/sauvegarde" && (methode === "GET" || methode === "PUT")) {
        if (methode === "GET") {
          const s = await depots2.lireSauvegarde(utilisateur.id);
          return repondre(200, { revision: s.revision, donnees: s.donnees ?? null, misAJour: s.maj_le });
        }
        const c = await lireCorps(req);
        if (!c || !c.donnees || typeof c.donnees !== "object" || Array.isArray(c.donnees) || !Number.isInteger(c.base) || c.base < 0) return repondre(400, { erreur: "Requ\xEAte illisible." });
        if (JSON.stringify(c.donnees).length > 25e5) return repondre(413, { erreur: "Sauvegarde trop volumineuse." });
        const r = await depots2.ecrireSauvegarde(utilisateur.id, c.donnees, c.base);
        return r.statut === "ok" ? repondre(200, { revision: r.revision }) : repondre(409, { erreur: "Un autre t\xE9l\xE9phone a sauvegard\xE9 entre-temps.", code: "conflit", revision: r.revision });
      }
      if (methode === "POST" && chemin === "/corrections") {
        const c = await lireCorps(req);
        if (!c || typeof c.scanId !== "string" || !Array.isArray(c.proposees) || !Array.isArray(c.finales)) return repondre(400, { erreur: "Requ\xEAte illisible." });
        if (JSON.stringify(c).length > 4e4) return repondre(413, { erreur: "Correction trop volumineuse." });
        const ok = await depots2.enregistrerCorrection(utilisateur.id, { scanId: c.scanId, proposees: c.proposees, finales: c.finales });
        return ok ? repondre(200, { ok: true }) : repondre(404, { erreur: "Scan introuvable." });
      }
      if (methode === "POST" && chemin === "/signalements") {
        const s = await lireCorps(req);
        if (!s || typeof s.alimentId !== "string" || !/^[\w-]{1,80}$/.test(s.alimentId) || typeof s.jour !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.jour)) {
          return repondre(400, { erreur: "Requ\xEAte illisible." });
        }
        await depots2.enregistrerSignalement(utilisateur.id, { jour: s.jour, alimentId: s.alimentId, repasNom: typeof s.repasNom === "string" ? s.repasNom.slice(0, 200) : null });
        return repondre(200, { ok: true });
      }
      if (methode === "POST" && chemin === "/contact") {
        const c = await lireCorps(req);
        const telephone = numeroNormalise(c?.telephone);
        if (!telephone) return repondre(400, { erreur: "Num\xE9ro illisible.", code: "numero" });
        const prenom = typeof c?.prenom === "string" && c.prenom.trim() ? c.prenom.trim().slice(0, 80) : null;
        await depots2.enregistrerContact(utilisateur.id, { prenom, telephone });
        return repondre(200, { ok: true });
      }
      if (methode === "POST" && chemin === "/codes") {
        const c = await lireCorps(req);
        if (!c || typeof c.code !== "string" || c.code.length > 40) return repondre(400, { erreur: "Code incorrect.", code: "invalide" });
        const r = await depots2.utiliserCode(utilisateur.id, c.code);
        if (r.statut === "invalide") return repondre(400, { erreur: "Code incorrect. V\xE9rifie-le et r\xE9essaie.", code: "invalide" });
        if (r.statut === "deja_utilise") return repondre(409, { erreur: "Ce code a d\xE9j\xE0 \xE9t\xE9 utilis\xE9.", code: "deja_utilise" });
        if (r.statut === "trop_essais") return repondre(429, { erreur: "Trop d\u2019essais. R\xE9essaie dans une heure ou \xE9cris-nous.", code: "trop_essais" });
        const e = await depots2.etatCompte(utilisateur.id, config2.gratuit, config2.premium);
        return repondre(200, { ok: true, scans: r.scans ?? 0, compte: compteDe(e) });
      }
      if (methode === "POST" && chemin === "/paiements") {
        if (!config2.cinetpay) return repondre(503, { erreur: "Le paiement en ligne n'est pas encore disponible. Utilise un code d'activation.", code: "paiement_indisponible" });
        const c = await lireCorps(req);
        const plan = c?.plan;
        if (!PLANS.includes(plan)) return repondre(400, { erreur: "Formule inconnue." });
        const transactionId = await depots2.creerPaiement(utilisateur.id, plan, config2.tarifs[plan].montant);
        try {
          const urlPaiement = await creerPaiementCinetPay(config2.cinetpay, { transactionId, montant: config2.tarifs[plan].montant, description: `Calbasse Premium ${plan}`, compteId: utilisateur.id }, http);
          return repondre(201, { transactionId, urlPaiement });
        } catch (e) {
          await depots2.refuserPaiement(transactionId).catch(() => {
          });
          console.error("Paiement non cr\xE9\xE9 :", e);
          return repondre(502, { erreur: "Le paiement n\u2019a pas pu d\xE9marrer. R\xE9essaie dans un instant." });
        }
      }
      if (methode === "POST" && chemin === "/achats") {
        if (!config2.saspay) return repondre(503, { erreur: "Le paiement en ligne n\u2019est pas encore disponible. \xC9cris-nous sur WhatsApp.", code: "paiement_indisponible" });
        const c = await lireCorps(req);
        const scans = Number(c?.scans);
        const lot = config2.lots.find((l) => l.scans === scans);
        if (!lot) return repondre(400, { erreur: "Lot inconnu." });
        const email = String(c?.email ?? utilisateur.email ?? "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
          return repondre(400, { erreur: "Il faut une adresse e-mail valable pour payer.", code: "email_requis" });
        }
        const nom = String(c?.nom ?? "").trim().slice(0, 80) || "Client Calbasse";
        const achatId = await depots2.creerAchat(utilisateur.id, lot.scans, lot.prix, email);
        try {
          const checkout = await creerCheckout(
            config2.saspay,
            { reference: achatId, montant: lot.prix, description: `Calbasse \xB7 ${lot.scans} scans`, email, nom },
            http
          );
          await depots2.lierSessionAchat(achatId, checkout.sessionId);
          return repondre(201, { achatId, urlPaiement: checkout.url, scans: lot.scans, montant: lot.prix });
        } catch (e) {
          await depots2.refuserAchat(achatId).catch(() => {
          });
          console.error("Achat non cr\xE9\xE9 :", e);
          return repondre(502, { erreur: "Le paiement n\u2019a pas pu d\xE9marrer. R\xE9essaie dans un instant." });
        }
      }
      const suiviAchat = /^\/achats\/([A-Z0-9]+)$/.exec(chemin);
      if (methode === "GET" && suiviAchat) {
        const a = await depots2.lireAchat(suiviAchat[1]);
        if (!a || a.user_id !== utilisateur.id) return repondre(404, { erreur: "Achat introuvable." });
        const statut = await confirmerAchat(a.id).catch(() => a.statut);
        const e = await depots2.etatCompte(utilisateur.id, config2.gratuit, config2.premium);
        return repondre(200, { statut, scans: a.scans, compte: compteDe(e) });
      }
      const suivi = /^\/paiements\/([A-Z0-9]+)$/.exec(chemin);
      if (methode === "GET" && suivi) {
        const p = await depots2.lirePaiement(suivi[1]);
        if (!p || p.user_id !== utilisateur.id) return repondre(404, { erreur: "Paiement introuvable." });
        const statut = await confirmerPaiement(p.id).catch(() => p.statut);
        const e = await depots2.etatCompte(utilisateur.id, config2.gratuit, config2.premium);
        return repondre(200, { statut, compte: compteDe(e) });
      }
      if (methode === "DELETE" && chemin === "/compte") {
        await depots2.supprimerCompte(utilisateur.id);
        return repondre(200, { ok: true });
      }
      return repondre(404, { erreur: "Route inconnue." });
    } catch (e) {
      console.error("Erreur interne :", e);
      return repondre(500, { erreur: "Erreur interne." });
    }
  };
  async function scanner(id, req) {
    const corps = await lireCorps(req);
    if (!corps) return repondre(400, { erreur: "Requ\xEAte illisible ou photo trop lourde." });
    const image = typeof corps.image === "string" ? corps.image.replace(/^data:[^,]+,/, "") : "";
    if (!image) return repondre(400, { erreur: "Photo manquante." });
    if (image.length > TAILLE_MAX_IMAGE) return repondre(413, { erreur: "Photo trop lourde." });
    const typeImage = TYPES.includes(corps.typeImage) ? corps.typeImage : "image/jpeg";
    const indice = typeof corps.indice === "string" ? corps.indice.slice(0, 300) : "";
    const cle = typeof corps.cle === "string" && /^[\w-]{8,64}$/.test(corps.cle) ? corps.cle : crypto.randomUUID();
    const r = await depots2.reserverScan(id, cle, config2.gratuit, config2.premium, config2.budget, config2.parMinute);
    switch (r.statut) {
      case "deja":
        return repondre(200, { ...r.resultat, compte: compteDe(r) });
      case "en_cours":
        return repondre(503, { erreur: "Analyse d\xE9j\xE0 en cours, r\xE9essaie dans un instant.", code: "en_cours" });
      case "quota":
        return repondre(402, { erreur: "Tu n\u2019as plus de scans. Prends un lot pour continuer.", code: "quota", ...compteDe({ ...r, restants: 0 }) });
      case "trop_vite":
        return repondre(429, { erreur: "Doucement : r\xE9essaie dans une minute.", code: "trop_vite" });
      case "budget":
        return repondre(403, { erreur: "Calbasse est tr\xE8s sollicit\xE9 aujourd'hui. R\xE9essaie demain.", code: "budget" });
    }
    const scanId = r.scan_id;
    const debut = Date.now();
    let resultat;
    let usage;
    let modele;
    try {
      ({ resultat, usage, modele } = await vision2(image, typeImage, indice));
    } catch (e) {
      await depots2.echouerScan(scanId, String(e)).catch(() => {
      });
      return erreurVision(e);
    }
    const reponse = { scanId, ...resultat };
    const restants = resultat.estUnRepas ? r.restants : Math.min(r.limite, r.restants + 1);
    await depots2.terminerScan(scanId, { resultat: reponse, modele, dureeMs: Date.now() - debut, usage, compte: resultat.estUnRepas }).catch((e) => {
      console.error("R\xE9sultat non enregistr\xE9 :", e);
    });
    return repondre(200, { ...reponse, compte: compteDe({ ...r, restants }) });
  }
}
function erreurVision(e) {
  if (e instanceof RefusModele) return repondre(422, { erreur: "Cette photo n'a pas pu \xEAtre analys\xE9e." });
  if (e instanceof ReponseIllisible) return repondre(502, { erreur: "Analyse incompl\xE8te, r\xE9essaie." });
  if (e instanceof ErreurVision && (e.statut === 429 || e.statut === 503 || e.code === "reseau")) {
    return repondre(503, { erreur: "Service tr\xE8s demand\xE9, r\xE9essaie dans un instant." });
  }
  if (e instanceof ErreurVision) {
    console.error(`ALERTE service de vision ${e.statut} : ${e.message}`);
    return repondre(503, { erreur: "Analyse indisponible pour le moment." });
  }
  console.error(e);
  return repondre(500, { erreur: "Erreur interne." });
}

// supabase/functions/api/index.ts
var env = (nom) => Deno.env.get(nom) ?? void 0;
var entier = (nom, defaut) => {
  const n = Number(env(nom));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaut;
};
var entierOuZero = (nom, defaut) => {
  const n = Number(env(nom));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : defaut;
};
var cleApi = env("RODIUMAI_API_KEY");
if (!cleApi) console.error("RODIUMAI_API_KEY manquante : les scans \xE9choueront. Ajoute-la dans les secrets de la fonction.");
var supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false }
});
var urlPublique = `${env("SUPABASE_URL")}/functions/v1/api`;
var config = {
  modele: env("RODIUMAI_MODELE") ?? "google/gemini-3.1-flash-lite",
  gratuit: entierOuZero("SCANS_GRATUITS", 0),
  premium: entier("SCANS_PREMIUM", 10),
  bienvenue: entier("SCANS_BIENVENUE", 10),
  lots: JSON.parse(env("LOTS_SCANS") ?? '[{"scans":30,"prix":600},{"scans":100,"prix":1500},{"scans":300,"prix":3500}]'),
  budget: entier("BUDGET_JOUR", 300),
  parMinute: entier("SCANS_PAR_MINUTE", 6),
  tarifs: {
    mensuel: { montant: entier("PRIX_MENSUEL", 1500), jours: 30 },
    annuel: { montant: entier("PRIX_ANNUEL", 12e3), jours: 365 }
  },
  cinetpay: env("CINETPAY_API_KEY") && env("CINETPAY_SITE_ID") ? { apiKey: env("CINETPAY_API_KEY"), siteId: env("CINETPAY_SITE_ID"), urlApi: (env("CINETPAY_URL_API") ?? "https://api-checkout.cinetpay.com/v2").replace(/\/+$/, ""), urlPublique } : null,
  // Le secret du webhook est aussi obligatoire que la clé : sans lui, on ne saurait pas
  // distinguer une vraie confirmation de paiement d'une fausse.
  saspay: env("SASPAY_API_KEY") && env("SASPAY_WEBHOOK_SECRET") ? {
    cle: env("SASPAY_API_KEY"),
    urlApi: (env("SASPAY_URL_API") ?? "https://api.saspay.me/api/v1").replace(/\/+$/, ""),
    secretWebhook: env("SASPAY_WEBHOOK_SECRET"),
    urlRetour: `${urlPublique}/saspay/retour`,
    devise: env("SASPAY_DEVISE") ?? "XOF",
    modeFrais: env("SASPAY_MODE_FRAIS") === "ADD_ON" ? "ADD_ON" : "DEDUCTED"
  } : null
};
function verifier(r) {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}
var depots = {
  async utilisateur(jeton) {
    const { data, error } = await supabase.auth.getUser(jeton);
    return error || !data.user ? null : { id: data.user.id, email: data.user.email || null };
  },
  async lireSauvegarde(id) {
    return verifier(await supabase.rpc("lire_sauvegarde", { p_user: id }));
  },
  async ecrireSauvegarde(id, donnees, base) {
    return verifier(await supabase.rpc("ecrire_sauvegarde", { p_user: id, p_donnees: donnees, p_base: base }));
  },
  async reserverScan(id, cle, gratuit, premium, budget, parMinute) {
    return verifier(await supabase.rpc("reserver_scan", { p_user: id, p_cle: cle, p_gratuit: gratuit, p_premium: premium, p_budget: budget, p_par_minute: parMinute }));
  },
  async terminerScan(scanId, p) {
    verifier(await supabase.rpc("terminer_scan", { p_scan: scanId, p_resultat: p.resultat, p_modele: p.modele, p_duree: p.dureeMs, p_usage: p.usage, p_compte: p.compte }));
  },
  async echouerScan(scanId, erreur) {
    verifier(await supabase.rpc("echouer_scan", { p_scan: scanId, p_erreur: erreur }));
  },
  async etatCompte(id, gratuit, premium) {
    return verifier(await supabase.rpc("etat_compte", { p_user: id, p_gratuit: gratuit, p_premium: premium }));
  },
  async offrirBienvenue(id, scans) {
    return verifier(await supabase.rpc("offrir_bienvenue", { p_user: id, p_scans: scans })) ?? 0;
  },
  async utiliserCode(id, code) {
    return verifier(await supabase.rpc("utiliser_code", { p_user: id, p_code: code }));
  },
  async creerPaiement(id, plan, montant) {
    return verifier(await supabase.rpc("creer_paiement", { p_user: id, p_plan: plan, p_montant: montant }));
  },
  async lirePaiement(transactionId) {
    return verifier(await supabase.rpc("lire_paiement", { p_id: transactionId })) ?? null;
  },
  async validerPaiement(transactionId, jours) {
    verifier(await supabase.rpc("valider_paiement", { p_id: transactionId, p_jours: jours }));
  },
  async refuserPaiement(transactionId) {
    verifier(await supabase.rpc("refuser_paiement", { p_id: transactionId }));
  },
  async creerAchat(id, scans, montant, email) {
    return verifier(await supabase.rpc("creer_achat", { p_user: id, p_scans: scans, p_montant: montant, p_email: email }));
  },
  async lireAchat(achatId) {
    return verifier(await supabase.rpc("lire_achat", { p_id: achatId })) ?? null;
  },
  async achatParSession(sessionId) {
    return verifier(await supabase.rpc("achat_par_session", { p_session_id: sessionId })) ?? null;
  },
  async lierSessionAchat(achatId, sessionId) {
    verifier(await supabase.rpc("lier_session_achat", { p_id: achatId, p_session_id: sessionId }));
  },
  async validerAchat(achatId, transactionId, net, devise) {
    verifier(await supabase.rpc("valider_achat", { p_id: achatId, p_transaction_id: transactionId, p_net: net, p_devise: devise }));
  },
  async refuserAchat(achatId) {
    verifier(await supabase.rpc("refuser_achat", { p_id: achatId }));
  },
  async enregistrerCorrection(id, c) {
    const scan = verifier(await supabase.from("scans").select("id").eq("id", c.scanId).eq("user_id", id).maybeSingle());
    if (!scan) return false;
    verifier(await supabase.from("corrections").upsert({ user_id: id, scan_id: c.scanId, proposees: c.proposees, finales: c.finales }, { onConflict: "scan_id" }));
    return true;
  },
  async enregistrerContact(id, c) {
    verifier(
      await supabase.from("contacts").upsert({ user_id: id, prenom: c.prenom, telephone: c.telephone, maj_le: (/* @__PURE__ */ new Date()).toISOString() }, { onConflict: "user_id" })
    );
  },
  async enregistrerSignalement(id, s) {
    verifier(
      await supabase.from("signalements").upsert({ user_id: id, jour: s.jour, aliment_id: s.alimentId, repas_nom: s.repasNom }, { onConflict: "user_id,jour,aliment_id", ignoreDuplicates: true })
    );
  },
  async supprimerCompte(id) {
    const { error } = await supabase.auth.admin.deleteUser(id);
    if (error) throw new Error(error.message);
  }
};
var vision = creerVision({
  cleApi: cleApi ?? "",
  urlApi: env("RODIUMAI_BASE_URL") ?? "https://api.rodiumai.io/v1",
  modele: config.modele,
  reflexion: ["minimal", "low", "medium", "high"].find((n) => n === env("REFLEXION"))
});
Deno.serve(creerGestionnaire({ depots, vision, config }));
