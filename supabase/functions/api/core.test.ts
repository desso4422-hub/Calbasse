/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { creerGestionnaire, numeroNormalise, type Achat, type Depots, type Paiement, type Premium, type Reservation } from './core.ts';
import { creerVision, ErreurVision, RefusModele, ReponseIllisible, type Vision } from './rodium.ts';
import type { ResultatScan } from '../_shared/vision.ts';
import type { ConfigCinetPay } from './cinetpay.ts';
import type { ConfigSasPay } from './saspay.ts';

const REPAS: ResultatScan = {
  estUnRepas: true,
  nom: 'Garba',
  confiance: 'haute',
  lignes: [{ alimentId: 'attieke', grammes: 250, confiance: 'haute', alternatives: [] }],
  inconnus: [],
  remarque: '',
};

function fauxFetch(reponses: { statut: number; corps: object }[]) {
  const appels: { url: string; headers: Record<string, string>; corps: Record<string, unknown> }[] = [];
  const http = (async (url: string | URL | Request, init?: RequestInit) => {
    appels.push({ url: String(url), headers: init?.headers as Record<string, string>, corps: JSON.parse(String(init?.body)) });
    const r = reponses[Math.min(appels.length - 1, reponses.length - 1)];
    return new Response(JSON.stringify(r.corps), { status: r.statut, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { http, appels };
}

type Appels = {
  reserver: unknown[][]; terminer: unknown[][]; echouer: unknown[][]; corrections: unknown[][]; signalements: unknown[][]; contacts: unknown[][]; supprimes: string[];
  codes: unknown[][]; paiementsCrees: unknown[][]; valides: unknown[][]; refuses: string[];
  achatsCrees: unknown[][]; achatsValides: unknown[][]; achatsRefuses: string[]; credits: number;
};
type Options = {
  limite?: number; statut?: Reservation['statut']; restants?: number; scansDe?: Record<string, string>; premium?: Premium;
  code?: 'ok' | 'invalide' | 'deja_utilise' | 'trop_essais'; paiements?: Record<string, Paiement>;
  solde?: number; achats?: Record<string, Achat>;
};

/** Une fausse base : reproduit les règles du SQL en mémoire (un compte, une limite par jour). */
function fauxDepots(opts: Options = {}) {
  const appels: Appels = { reserver: [], terminer: [], echouer: [], corrections: [], signalements: [], contacts: [], supprimes: [], codes: [], paiementsCrees: [], valides: [], refuses: [], achatsCrees: [], achatsValides: [], achatsRefuses: [], credits: 0 };
  const achats: Record<string, Achat> = { ...(opts.achats ?? {}) };
  const paiements = { ...(opts.paiements ?? {}) };
  const sauvegardes = new Map<string, { revision: number; donnees: unknown }>();
  const depots: Depots = {
    async utilisateur(jeton) {
      // Depuis la suppression de l'inscription anonyme, tout compte a un e-mail — sauf « jeton-anonyme », un ancien compte d'avant la bascule.
      return jeton === 'jeton-valide' ? { id: 'u1', email: 'u1@test.local' } : jeton === 'jeton-autre' ? { id: 'u2', email: 'u2@test.local' } : jeton === 'jeton-email' ? { id: 'u3', email: 'a@b.com' } : jeton === 'jeton-anonyme' ? { id: 'u9' } : null;
    },
    async lireSauvegarde(id) { const s = sauvegardes.get(id); return s ? { revision: s.revision, donnees: s.donnees, maj_le: '2026-11-24T10:00:00Z' } : { revision: 0, donnees: null, maj_le: null }; },
    async ecrireSauvegarde(id, donnees, base) {
      const s = sauvegardes.get(id) ?? { revision: 0, donnees: null };
      if (s.revision !== base) return { statut: 'conflit', revision: s.revision };
      sauvegardes.set(id, { revision: s.revision + 1, donnees });
      return { statut: 'ok', revision: s.revision + 1 };
    },
    async reserverScan(...a) {
      appels.reserver.push(a);
      const solde = opts.solde ?? 0;
      const limite = opts.limite ?? 1 + solde;
      const statut = opts.statut ?? 'nouveau';
      return { statut, scan_id: 'scan-1', resultat: { scanId: 'scan-1', ...REPAS }, premium: opts.premium ?? null,
               illimite: false, solde, gratuitsRestants: Math.max(0, limite - solde), limite, restants: opts.restants ?? limite - 1 };
    },
    async terminerScan(...a) { appels.terminer.push(a); },
    async echouerScan(...a) { appels.echouer.push(a); },
    async etatCompte(_id, gratuit) {
      const solde = opts.solde ?? 0;
      const limite = opts.limite ?? gratuit + solde;
      return { limite, restants: opts.restants ?? limite, premium: opts.premium ?? null, illimite: false, solde, gratuitsRestants: Math.max(0, limite - solde) };
    },
    async offrirBienvenue() { return 0; },
    async utiliserCode(...a) {
      appels.codes.push(a);
      const statut = opts.code ?? 'ok';
      if (statut === 'ok') opts.solde = (opts.solde ?? 0) + 100;
      return { statut, scans: 100, solde: opts.solde ?? 100 };
    },
    async creerPaiement(...a) { appels.paiementsCrees.push(a); const id = 'CAL0000000000000001'; paiements[id] = { id, user_id: 'u1', plan: a[1], montant: a[2], statut: 'en_attente' }; return id; },
    async lirePaiement(id) { return paiements[id] ?? null; },
    async validerPaiement(...a) { appels.valides.push(a); paiements[a[0]].statut = 'accepte'; opts.premium = { plan: paiements[a[0]].plan, jusquau: '2026-12-23' }; },
    async refuserPaiement(id) { appels.refuses.push(id); if (paiements[id]) paiements[id].statut = 'refuse'; },
    async creerAchat(...a) {
      appels.achatsCrees.push(a);
      const id = `CAL${String(Object.keys(achats).length + 1).padStart(16, '0')}`;
      achats[id] = { id, user_id: a[0], scans: a[1], montant: a[2], session_id: null, transaction_id: null, statut: 'en_attente' };
      return id;
    },
    async lireAchat(id) { return achats[id] ?? null; },
    async achatParSession(sessionId) { return Object.values(achats).find((a) => a.session_id === sessionId) ?? null; },
    async lierSessionAchat(id, sessionId) { if (achats[id]) achats[id].session_id = sessionId; },
    async validerAchat(...a) {
      // Reproduit la règle du SQL : on ne crédite qu'un achat encore en attente.
      const achat = achats[a[0]];
      if (!achat || achat.statut !== 'en_attente') return;
      achat.statut = 'paye';
      achat.transaction_id = a[1];
      appels.achatsValides.push(a);
      appels.credits += achat.scans;
      opts.solde = (opts.solde ?? 0) + achat.scans;
    },
    async refuserAchat(id) { appels.achatsRefuses.push(id); if (achats[id]?.statut === 'en_attente') achats[id].statut = 'echoue'; },
    async enregistrerCorrection(id, c) { appels.corrections.push([id, c]); return (opts.scansDe ?? { 'scan-1': 'u1' })[c.scanId] === id; },
    async enregistrerSignalement(...a) { appels.signalements.push(a); },
    async enregistrerContact(...a) { appels.contacts.push(a); },
    async supprimerCompte(id) { appels.supprimes.push(id); },
  };
  return { depots, appels };
}

const config = {
  modele: 'google/gemini-3.1-flash-lite',
  gratuit: 1,
  premium: 10,
  budget: 300,
  parMinute: 6,
  bienvenue: 20,
  lots: [{ scans: 30, prix: 600 }, { scans: 100, prix: 1500 }, { scans: 300, prix: 3500 }],
  tarifs: { mensuel: { montant: 1500, jours: 30 }, annuel: { montant: 12000, jours: 365 } },
  cinetpay: null as ConfigCinetPay | null,
  saspay: null as ConfigSasPay | null,
};
const cinetpay: ConfigCinetPay = { apiKey: 'cle-cinetpay', siteId: '123', urlApi: 'https://api-checkout.cinetpay.exemple/v2', urlPublique: 'https://x.supabase.co/functions/v1/api' };
const saspay: ConfigSasPay = {
  cle: 'sk_test_exemple',
  urlApi: 'https://sandbox-api.saspay.exemple/api/v1',
  secretWebhook: 'secret-de-test',
  urlRetour: 'https://x.supabase.co/functions/v1/api/saspay/retour',
  devise: 'XOF',
  modeFrais: 'DEDUCTED',
};
const visionOk: Vision = async () => ({ resultat: REPAS, usage: { prompt_tokens: 10400 }, modele: config.modele });
const visionQui = (e: unknown): Vision => async () => { throw e; };

function appli(opts: Options = {}, vision: Vision = visionOk, avecPaiement?: { http: typeof fetch; saspay?: boolean }) {
  const { depots, appels } = fauxDepots(opts);
  const reglages = avecPaiement ? { ...config, ...(avecPaiement.saspay ? { saspay } : { cinetpay }) } : config;
  const gerer = creerGestionnaire({ depots, vision, config: reglages, http: avecPaiement?.http });
  const appeler = (methode: string, chemin: string, corps?: unknown, jeton: string | null = 'jeton-valide', entetes: Record<string, string> = {}) =>
    gerer(new Request(`https://x.supabase.co/functions/v1/api${chemin}`, {
      method: methode,
      headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...entetes },
      body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps),
    }));
  return { appeler, appels };
}
const photo = { cle: 'photo-0001', image: 'QUJD', typeImage: 'image/jpeg', indice: 'garba' };

test('santé : joignable sans connexion', async () => {
  const r = await appli().appeler('GET', '/sante', undefined, null);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
});

test('sans jeton ou avec un jeton inconnu : 401', async () => {
  const { appeler } = appli();
  assert.equal((await appeler('GET', '/compte', undefined, null)).status, 401);
  assert.equal((await appeler('GET', '/compte', undefined, 'jeton-bidon')).status, 401);
  assert.equal((await appeler('POST', '/scan', photo, 'jeton-bidon')).status, 401);
});

test('les chemins /api/… et /functions/v1/api/… mènent aux mêmes routes', async () => {
  const { depots } = fauxDepots();
  const gerer = creerGestionnaire({ depots, vision: visionOk, config });
  for (const chemin of ['/api/compte', '/functions/v1/api/compte', '/compte']) {
    const r = await gerer(new Request(`https://x.co${chemin}`, { headers: { Authorization: 'Bearer jeton-valide' } }));
    assert.equal(r.status, 200, chemin);
  }
});

test('compte : sans rien acheter, 1 scan par jour', async () => {
  const r = await appli().appeler('GET', '/compte');
  assert.deepEqual(await r.json(), { premium: null, illimite: false, solde: 0, gratuitsRestants: 1, scansRestants: 1, limite: 1, telephone: null, offerts: 0 });
});

test('compte : avec un lot acheté, le solde s’ajoute au scan du jour', async () => {
  const r = await appli({ solde: 100 }).appeler('GET', '/compte');
  const j = await r.json();
  assert.equal(j.solde, 100);
  assert.equal(j.limite, 101);
  assert.equal(j.scansRestants, 101);
});

test('compte : le lot de bienvenue part à la première ouverture d’un compte avec e-mail', async () => {
  const { depots } = fauxDepots();
  let donnes = 0;
  const gerer = creerGestionnaire({ depots: { ...depots, offrirBienvenue: async (_id, n) => (donnes = n) }, vision: visionOk, config });
  const appeler = (jeton: string) => gerer(new Request('https://x.co/compte', { headers: { Authorization: `Bearer ${jeton}` } }));
  await appeler('jeton-anonyme');
  assert.equal(donnes, 0, 'compte anonyme : rien');
  const r = await appeler('jeton-email');
  assert.equal(donnes, 20, 'compte avec e-mail : 20 scans');
  assert.equal((await r.json()).offerts, 20);
});

test('scan : la clé de la photo, la limite et le budget sont transmis ; le résultat revient avec le compte', async () => {
  const { appeler, appels } = appli();
  const r = await appeler('POST', '/scan', photo);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.scanId, 'scan-1');
  assert.equal(j.nom, 'Garba');
  assert.deepEqual(j.compte, { premium: null, illimite: false, solde: 0, gratuitsRestants: 1, scansRestants: 0, limite: 1, telephone: null });
  assert.deepEqual(appels.reserver[0], ['u1', 'photo-0001', 1, 10, 300, 6], 'la base reçoit les limites et le plafond');
  const t = appels.terminer[0] as [string, { compte: boolean; modele: string; resultat: { scanId: string } }];
  assert.equal(t[0], 'scan-1');
  assert.equal(t[1].compte, true);
  assert.equal(t[1].resultat.scanId, 'scan-1');   // la réponse est mémorisée : un renvoi la rendra à l'identique
});

test('scan : une photo sans nourriture ne coûte pas de scan', async () => {
  const sansRepas: Vision = async () => ({ resultat: { ...REPAS, estUnRepas: false, lignes: [] }, usage: {}, modele: 'm' });
  const { appeler, appels } = appli({ limite: 10, restants: 4, premium: { plan: 'mensuel', jusquau: '2026-12-23' } }, sansRepas);
  const j = await (await appeler('POST', '/scan', photo)).json();
  assert.equal(j.compte.scansRestants, 5, 'le scan réservé est rendu');
  assert.equal((appels.terminer[0] as [string, { compte: boolean }])[1].compte, false);
});

test('scan : un renvoi de la même photo rend le même résultat, sans appeler le modèle', async () => {
  let appelsModele = 0;
  const { appeler } = appli({ statut: 'deja', limite: 10, restants: 2 }, async () => { appelsModele++; return { resultat: REPAS, usage: {}, modele: 'm' }; });
  const r = await appeler('POST', '/scan', photo);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).compte.scansRestants, 2);
  assert.equal(appelsModele, 0);
});

test('scan : limites atteintes, avec les codes que l’app comprend', async () => {
  const quota = await appli({ statut: 'quota', restants: 0 }).appeler('POST', '/scan', photo);
  assert.equal(quota.status, 402);
  const jq = await quota.json();
  assert.equal(jq.code, 'quota');
  assert.equal(jq.scansRestants, 0);
  assert.equal(jq.limite, 1);
  assert.equal(jq.premium, null, 'l’app propose alors le forfait');

  const vite = await appli({ statut: 'trop_vite' }).appeler('POST', '/scan', photo);
  assert.equal(vite.status, 429);
  const budget = await appli({ statut: 'budget' }).appeler('POST', '/scan', photo);
  assert.equal(budget.status, 403);
  assert.equal((await budget.json()).code, 'budget');
  const enCours = await appli({ statut: 'en_cours' }).appeler('POST', '/scan', photo);
  assert.equal(enCours.status, 503);
});

test('scan : le modèle n’est jamais appelé quand une limite est atteinte', async () => {
  let appelsModele = 0;
  const { appeler } = appli({ statut: 'quota' }, async () => { appelsModele++; return { resultat: REPAS, usage: {}, modele: 'm' }; });
  await appeler('POST', '/scan', photo);
  assert.equal(appelsModele, 0);
});

test('scan : les pannes du modèle ne coûtent rien et sont traduites pour l’app', async () => {
  const cas: [string, unknown, number, RegExp][] = [
    ['refus du modèle', new RefusModele('x'), 422, /pas pu être analysée/],
    ['réponse illisible', new ReponseIllisible('x'), 502, /incomplète/],
    ['fournisseur surchargé', new ErreurVision('x', 429), 503, /très demandé/],
    ['réseau coupé', new ErreurVision('x', 503, 'reseau'), 503, /très demandé/],
    ['clé invalide ou crédit épuisé', new ErreurVision('x', 401), 503, /indisponible/],
    ['bug', new Error('boum'), 500, /interne/],
  ];
  for (const [nom, erreur, statut, message] of cas) {
    const { appeler, appels } = appli({}, visionQui(erreur));
    const r = await appeler('POST', '/scan', photo);
    assert.equal(r.status, statut, nom);
    assert.match((await r.json()).erreur, message, nom);
    assert.equal(appels.echouer.length, 1, `${nom} : le scan réservé est libéré`);
    assert.equal(appels.terminer.length, 0, nom);
  }
});

test('scan : requêtes invalides refusées avant toute réservation', async () => {
  const { appeler, appels } = appli();
  assert.equal((await appeler('POST', '/scan', { cle: 'photo-0001' })).status, 400);
  assert.equal((await appeler('POST', '/scan', { image: 'x'.repeat(7_000_001) })).status, 413);
  const r = await appeler('POST', '/scan', 'pas un objet');
  assert.equal(r.status, 400);
  assert.equal(appels.reserver.length, 0);
});

test('scan : sans clé valide, l’app peut scanner (la photo reçoit une clé)', async () => {
  const { appeler, appels } = appli();
  await appeler('POST', '/scan', { image: 'QUJD', cle: 'x' });
  const cle = appels.reserver[0][1] as string;
  assert.match(cle, /^[0-9a-f-]{36}$/);
});

test('scan : le préfixe « data:image/jpeg;base64, » est retiré et l’indice est borné', async () => {
  let vu: { image: string; indice: string } | null = null;
  const { appeler } = appli({}, async (image, _t, indice) => { vu = { image, indice }; return { resultat: REPAS, usage: {}, modele: 'm' }; });
  await appeler('POST', '/scan', { cle: 'photo-0001', image: 'data:image/jpeg;base64,QUJD', indice: 'a'.repeat(1000) });
  assert.equal(vu!.image, 'QUJD');
  assert.equal(vu!.indice.length, 300);
});

test('corrections : enregistrées pour son propre scan seulement', async () => {
  const { appeler, appels } = appli();
  const ok = await appeler('POST', '/corrections', { scanId: 'scan-1', proposees: [{ alimentId: 'piron', grammes: 200 }], finales: [{ alimentId: 'foufou', grammes: 200 }] });
  assert.equal(ok.status, 200);
  assert.equal(appels.corrections.length, 1);
  const autre = await appeler('POST', '/corrections', { scanId: 'scan-1', proposees: [], finales: [] }, 'jeton-autre');
  assert.equal(autre.status, 404, 'le scan d’un autre n’est pas corrigeable');
  assert.equal((await appeler('POST', '/corrections', { scanId: 'scan-1' })).status, 400);
});

test('numéro : nettoyé, 00 devient +, le reste refusé', () => {
  assert.equal(numeroNormalise('+229 01 57 48 44 58'), '+2290157484458');
  assert.equal(numeroNormalise('00229-01.57.48.44.58'), '+2290157484458');
  assert.equal(numeroNormalise('(97) 12 34 56'), '97123456');
  assert.equal(numeroNormalise('97 12 34'), null);
  assert.equal(numeroNormalise('97 12 34 56 78 90 12 34 56'), null);
  assert.equal(numeroNormalise('appelle-moi'), null);
  assert.equal(numeroNormalise(42), null);
});

test('contact : le numéro est normalisé avant d’être enregistré', async () => {
  const { appeler, appels } = appli();
  const r = await appeler('POST', '/contact', { telephone: ' 00229 01 57 48 44 58 ', prenom: '  Arnaud  ' });
  assert.equal(r.status, 200);
  assert.deepEqual(appels.contacts[0], ['u1', { prenom: 'Arnaud', telephone: '+2290157484458' }]);
  assert.equal((await appeler('POST', '/contact', { telephone: '123' })).status, 400);
  assert.equal((await appeler('POST', '/contact', {})).status, 400);
  // Sans prénom, on enregistre quand même : c'est le numéro qui compte
  await appeler('POST', '/contact', { telephone: '97123456' });
  assert.deepEqual(appels.contacts[1], ['u1', { prenom: null, telephone: '97123456' }]);
});

test('signalements : validés puis enregistrés', async () => {
  const { appeler, appels } = appli();
  const ok = await appeler('POST', '/signalements', { jour: '2026-11-23', alimentId: 'piron', repasNom: 'Piron, sauce' });
  assert.equal(ok.status, 200);
  assert.deepEqual(appels.signalements[0], ['u1', { jour: '2026-11-23', alimentId: 'piron', repasNom: 'Piron, sauce' }]);
  assert.equal((await appeler('POST', '/signalements', { jour: 'hier', alimentId: 'piron' })).status, 400);
  assert.equal((await appeler('POST', '/signalements', { jour: '2026-11-23', alimentId: 'a b; drop' })).status, 400);
});

test('suppression du compte', async () => {
  const { appeler, appels } = appli();
  const r = await appeler('DELETE', '/compte');
  assert.equal(r.status, 200);
  assert.deepEqual(appels.supprimes, ['u1']);
});

test('un compte sans e-mail ne peut plus rien faire : il lui reste à ajouter son e-mail', async () => {
  const { appeler } = appli();
  const refusees: [string, string, unknown?][] = [
    ['GET', '/sauvegarde'],
    ['PUT', '/sauvegarde', { donnees: {}, base: 0 }],
    ['POST', '/scan', { image: 'x'.repeat(40), typeImage: 'image/jpeg' }],
    ['POST', '/achats', { scans: 30 }],
    ['POST', '/corrections', { scanId: 'scan-1', proposees: [], finales: [] }],
    ['POST', '/code', { code: 'ABCD-EFGH' }],
  ];
  for (const [m, chemin, corps] of refusees) {
    const r = await appeler(m, chemin, corps, 'jeton-anonyme');
    assert.equal(r.status, 403, `${m} ${chemin}`);
    assert.equal((await r.json()).code, 'sans_email', `${m} ${chemin}`);
  }
  // Il peut toujours lire son compte (pour savoir où il en est) et le supprimer
  assert.equal((await appeler('GET', '/compte', undefined, 'jeton-anonyme')).status, 200);
  assert.equal((await appeler('DELETE', '/compte', undefined, 'jeton-anonyme')).status, 200);
  assert.equal((await appeler('GET', '/sauvegarde', undefined, null)).status, 401);
});

test('sauvegarde : écriture, relecture, conflit si un autre téléphone est passé avant', async () => {
  const { appeler } = appli();
  const vide = await (await appeler('GET', '/sauvegarde', undefined, 'jeton-email')).json();
  assert.deepEqual(vide, { revision: 0, donnees: null, misAJour: null });
  const ecrit = await appeler('PUT', '/sauvegarde', { donnees: { profil: { prenom: 'Awa' }, repas: [] }, base: 0 }, 'jeton-email');
  assert.equal(ecrit.status, 200);
  assert.deepEqual(await ecrit.json(), { revision: 1 });
  const relu = await (await appeler('GET', '/sauvegarde', undefined, 'jeton-email')).json();
  assert.equal(relu.revision, 1);
  assert.equal(relu.donnees.profil.prenom, 'Awa');
  const conflit = await appeler('PUT', '/sauvegarde', { donnees: { repas: [] }, base: 0 }, 'jeton-email');
  assert.equal(conflit.status, 409);
  const c = await conflit.json();
  assert.equal(c.code, 'conflit');
  assert.equal(c.revision, 1);
});

test('sauvegarde : requêtes invalides ou trop grosses refusées', async () => {
  const { appeler } = appli();
  for (const corps of [{}, { donnees: [], base: 0 }, { donnees: {}, base: -1 }, { donnees: {}, base: 'x' }, { donnees: 'texte', base: 0 }]) {
    assert.equal((await appeler('PUT', '/sauvegarde', corps, 'jeton-email')).status, 400, JSON.stringify(corps));
  }
  const grosse = await appeler('PUT', '/sauvegarde', { donnees: { repas: 'x'.repeat(2_600_000) }, base: 0 }, 'jeton-email');
  assert.equal(grosse.status, 413);
});

test('CORS et routes inconnues', async () => {
  const { appeler } = appli();
  const o = await appeler('OPTIONS', '/scan', undefined, null);
  assert.equal(o.status, 204);
  assert.ok(o.headers.get('access-control-allow-headers')?.includes('authorization'));
  assert.equal((await appeler('GET', '/nimporte')).status, 404);
});


test('santé : l’app y lit les tarifs et les limites, et si le paiement en ligne existe', async () => {
  const sans = await (await appli().appeler('GET', '/sante', undefined, null)).json();
  assert.deepEqual(sans.tarifs, config.tarifs);
  assert.equal(sans.scansGratuits, 1);
  assert.equal(sans.scansPremium, 10);
  assert.equal(sans.paiement, false);
  const avec = await (await appli({}, visionOk, { http: fauxFetch([]).http }).appeler('GET', '/sante', undefined, null)).json();
  assert.equal(avec.paiement, true);
});

test('code d’activation : les scans du lot arrivent sur le solde', async () => {
  const { appeler, appels } = appli();
  const r = await appeler('POST', '/codes', { code: 'CAL-1A2B-3C4D-5E6F' });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.scans, 100, 'le lot acheté');
  assert.equal(j.compte.solde, 100);
  assert.equal(j.compte.scansRestants, 101, 'le scan du jour s’ajoute au solde');
  assert.deepEqual(appels.codes[0], ['u1', 'CAL-1A2B-3C4D-5E6F']);
});

test('code d’activation : refus clairs, avec les codes que l’app comprend', async () => {
  const cas: [NonNullable<Options['code']>, number, RegExp][] = [
    ['invalide', 400, /Code incorrect/],
    ['deja_utilise', 409, /déjà été utilisé/],
    ['trop_essais', 429, /Trop d’essais/],
  ];
  for (const [statut, http, message] of cas) {
    const r = await appli({ code: statut }).appeler('POST', '/codes', { code: 'CAL-0000-0000-0000' });
    assert.equal(r.status, http, statut);
    const j = await r.json();
    assert.equal(j.code, statut);
    assert.match(j.erreur, message);
  }
  assert.equal((await appli().appeler('POST', '/codes', {})).status, 400);
  assert.equal((await appli().appeler('POST', '/codes', { code: 'x'.repeat(41) })).status, 400);
  assert.equal((await appli().appeler('POST', '/codes', { code: 'CAL-1A2B-3C4D-5E6F' }, null)).status, 401);
});

// ——— Paiement en ligne (CinetPay) ———

const cinetpayRepond = (...reponses: { statut: number; corps: object }[]) => fauxFetch(reponses);
const creation = { statut: 200, corps: { code: '201', data: { payment_url: 'https://checkout.cinetpay.exemple/pay/abc' } } };
const verif = (statut: string, montant: number, devise = 'XOF') => ({ statut: 200, corps: { code: '00', data: { status: statut, amount: montant, currency: devise } } });

test('paiement : la transaction est créée au prix du forfait et l’adresse de paiement renvoyée', async () => {
  const f = cinetpayRepond(creation);
  const { appeler, appels } = appli({}, visionOk, { http: f.http });
  const r = await appeler('POST', '/paiements', { plan: 'annuel' });
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { transactionId: 'CAL0000000000000001', urlPaiement: 'https://checkout.cinetpay.exemple/pay/abc' });
  assert.deepEqual(appels.paiementsCrees[0], ['u1', 'annuel', 12000]);
  assert.equal(f.appels[0].corps.amount, 12000);
  assert.equal(f.appels[0].corps.notify_url, 'https://x.supabase.co/functions/v1/api/cinetpay/notification');
  assert.equal(f.appels[0].corps.metadata, 'u1');
});

test('paiement : indisponible sans CinetPay, formule inconnue, ou refus de CinetPay', async () => {
  const sans = await appli().appeler('POST', '/paiements', { plan: 'mensuel' });
  assert.equal(sans.status, 503);
  assert.equal((await sans.json()).code, 'paiement_indisponible');

  assert.equal((await appli({}, visionOk, { http: cinetpayRepond().http }).appeler('POST', '/paiements', { plan: 'gratuit' })).status, 400);

  const refus = appli({}, visionOk, { http: cinetpayRepond({ statut: 200, corps: { code: '608', message: 'MINIMUM_REQUIRED_FIELDS' } }).http });
  const r = await refus.appeler('POST', '/paiements', { plan: 'mensuel' });
  assert.equal(r.status, 502);
  assert.deepEqual(refus.appels.refuses, ['CAL0000000000000001'], 'la transaction est annulée, pas laissée en attente');
});

const enAttente = (extra: Partial<Paiement> = {}): Options => ({ paiements: { CAL0000000000000001: { id: 'CAL0000000000000001', user_id: 'u1', plan: 'mensuel', montant: 1500, statut: 'en_attente', ...extra } } });

test('paiement : accepté chez CinetPay, le forfait est activé et le compte renvoyé', async () => {
  const { appeler, appels } = appli(enAttente(), visionOk, { http: cinetpayRepond(verif('ACCEPTED', 1500)).http });
  const r = await appeler('GET', '/paiements/CAL0000000000000001');
  const j = await r.json();
  assert.equal(j.statut, 'accepte');
  assert.equal(j.compte.premium.plan, 'mensuel');
  assert.deepEqual(appels.valides[0], ['CAL0000000000000001', 30]);
});

test('paiement : on ne croit pas le montant ni la devise annoncés par erreur', async () => {
  for (const [montant, devise] of [[500, 'XOF'], [1500, 'USD']] as const) {
    const { appeler, appels } = appli(enAttente(), visionOk, { http: cinetpayRepond(verif('ACCEPTED', montant, devise)).http });
    const j = await (await appeler('GET', '/paiements/CAL0000000000000001')).json();
    assert.equal(j.statut, 'en_attente', `${montant} ${devise}`);
    assert.equal(appels.valides.length, 0);
  }
});

test('paiement : refusé ou en attente chez CinetPay', async () => {
  const refuse = appli(enAttente(), visionOk, { http: cinetpayRepond(verif('REFUSED', 0)).http });
  assert.equal((await (await refuse.appeler('GET', '/paiements/CAL0000000000000001')).json()).statut, 'refuse');
  assert.equal(refuse.appels.refuses.length, 1);
  const attente = appli(enAttente(), visionOk, { http: cinetpayRepond(verif('WAITING_FOR_CUSTOMER', 0)).http });
  assert.equal((await (await attente.appeler('GET', '/paiements/CAL0000000000000001')).json()).statut, 'en_attente');
});

test('paiement : on ne voit que ses propres paiements', async () => {
  const { appeler } = appli(enAttente({ user_id: 'u2' }), visionOk, { http: cinetpayRepond().http });
  assert.equal((await appeler('GET', '/paiements/CAL0000000000000001')).status, 404);
  assert.equal((await appeler('GET', '/paiements/CAL9999999999999999')).status, 404);
});

test('notification de CinetPay : sert de signal, le statut est revérifié ; JSON ou formulaire', async () => {
  const f = cinetpayRepond(verif('ACCEPTED', 1500));
  const { depots, appels } = fauxDepots(enAttente());
  const gerer = creerGestionnaire({ depots, vision: visionOk, config: { ...config, cinetpay }, http: f.http });
  const r = await gerer(new Request('https://x.co/functions/v1/api/cinetpay/notification', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'cpm_trans_id=CAL0000000000000001&cpm_site_id=123' }));
  assert.equal(r.status, 200);
  assert.equal(f.appels.length, 1, 'le statut est redemandé à CinetPay');
  assert.equal(appels.valides.length, 1);

  // Une fausse notification pour une transaction inconnue ne fait rien
  const f2 = cinetpayRepond(verif('ACCEPTED', 1500));
  const g2 = creerGestionnaire({ depots: fauxDepots().depots, vision: visionOk, config: { ...config, cinetpay }, http: f2.http });
  const r2 = await g2(new Request('https://x.co/api/cinetpay/notification', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cpm_trans_id: 'CAL1111111111111111' }) }));
  assert.equal(r2.status, 200);
  assert.equal(f2.appels.length, 0, 'transaction inconnue : aucun appel');

  // CinetPay teste aussi l'adresse en GET
  assert.equal((await gerer(new Request('https://x.co/api/cinetpay/notification'))).status, 200);
});

test('retour de paiement : redirige vers l’app', async () => {
  const gerer = creerGestionnaire({ depots: fauxDepots().depots, vision: visionOk, config });
  const r = await gerer(new Request('https://x.co/functions/v1/api/cinetpay/retour?x=1'));
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'calbasse://premium');
});

// ——— Appel à RodiumAI ———

const cfgVision = { cleApi: 'rd_sk_secrete', urlApi: 'https://api.rodiumai.exemple/v1/', modele: 'google/gemini-3.1-flash-lite' };
const reponseModele = (c: unknown) => ({
  statut: 200,
  corps: { choices: [{ message: { content: JSON.stringify(c) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1200 }, cost_rodi: 0.4 },
});
const cible = { estUnRepas: true, nomDuPlat: 'Garba', confianceGlobale: 'haute', remarque: '', composants: [{ alimentId: 'attieke', grammes: 253, confiance: 'haute', alternatives: [], description: '' }] };

test('RodiumAI : requête compatible OpenAI avec la clé en Bearer, résultat vérifié et nettoyé', async () => {
  const { http, appels } = fauxFetch([reponseModele(cible)]);
  const a = await creerVision(cfgVision, http)('QUJD', 'image/jpeg', 'garba');
  assert.equal(appels[0].url, 'https://api.rodiumai.exemple/v1/chat/completions');
  assert.equal(appels[0].headers.Authorization, 'Bearer rd_sk_secrete');
  assert.equal(a.resultat.nom, 'Garba');
  assert.equal(a.resultat.lignes[0].grammes, 255);       // arrondi à 5 g
  assert.equal((a.usage as { cost_rodi: number }).cost_rodi, 0.4);
});

test('RodiumAI : un aliment inventé par le modèle est refusé', async () => {
  const { http } = fauxFetch([reponseModele({ ...cible, composants: [{ ...cible.composants[0], alimentId: 'pizza-4-fromages' }] })]);
  await assert.rejects(creerVision(cfgVision, http)('QUJD', 'image/jpeg', ''), ReponseIllisible);
});

test('RodiumAI : erreurs du fournisseur remontées avec leur statut', async () => {
  const { http } = fauxFetch([{ statut: 402, corps: { error: { message: 'Insufficient credit', code: 'insufficient_credit' } } }]);
  await assert.rejects(creerVision(cfgVision, http)('QUJD', 'image/jpeg', ''), (e: ErreurVision) => e instanceof ErreurVision && e.statut === 402 && e.code === 'insufficient_credit');
  const refus = fauxFetch([{ statut: 200, corps: { choices: [{ message: { content: null }, finish_reason: 'content_filter' }] } }]);
  await assert.rejects(creerVision(cfgVision, refus.http)('QUJD', 'image/jpeg', ''), RefusModele);
});

test('RodiumAI : si le format JSON strict est refusé, on réessaie sans lui', async () => {
  const { http, appels } = fauxFetch([{ statut: 400, corps: { error: 'response_format non supporté' } }, reponseModele(cible)]);
  const a = await creerVision(cfgVision, http)('QUJD', 'image/jpeg', '');
  assert.equal(a.resultat.nom, 'Garba');
  assert.equal(appels.length, 2);
  assert.equal((appels[0].corps.response_format as { type: string }).type, 'json_schema');
  assert.equal((appels[1].corps.response_format as { type: string }).type, 'json_object');
});

// ——— Garde-fou : le cerveau partagé ne doit pas prendre de retard sur l’app ———

test('les copies de code partagé dans la fonction sont à jour', () => {
  const copies: [string, string][] = [
    ['src/lib/aliments.ts', 'supabase/functions/_shared/aliments.ts'],
    ['src/lib/plats.ts', 'supabase/functions/_shared/plats.ts'],
    ['src/lib/vision.ts', 'supabase/functions/_shared/vision.ts'],
    ['server/src/cinetpay.ts', 'supabase/functions/api/cinetpay.ts'],
  ];
  for (const [source, copie] of copies) {
    const a = readFileSync(new URL(`../../../${source}`, import.meta.url), 'utf8');
    const b = readFileSync(new URL(`../../../${copie}`, import.meta.url), 'utf8');
    assert.ok(b.endsWith(a), `${copie} : lance « npm run sync:supabase »`);
  }
});

// ——— Achat d'un lot de scans en ligne (SasPay) ———

/** Les réponses de SasPay dans l'ordre : création du checkout, statut de session, détail du paiement. */
function sasFetch(etapes: { statut: number; corps: object }[]) {
  const appels: { url: string; methode: string; headers: Record<string, string>; corps: unknown }[] = [];
  const http = (async (url: string | URL | Request, init?: RequestInit) => {
    appels.push({
      url: String(url),
      methode: init?.method ?? 'GET',
      headers: (init?.headers ?? {}) as Record<string, string>,
      corps: init?.body ? JSON.parse(String(init.body)) : null,
    });
    const r = etapes[Math.min(appels.length - 1, etapes.length - 1)];
    return new Response(JSON.stringify(r.corps), { status: r.statut, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { http, appels };
}

const checkoutCree = { statut: 201, corps: { success: true, data: { id: 'sess-1', checkout_url: 'https://pay.saspay.exemple/c/abc' }, code: 201 } };
const sessionPayee = { statut: 200, corps: { id: 'sess-1', status: 'PAID', transaction_id: 'tx-1', transaction_status: 'SUCCESS' } };
const sessionEnAttente = { statut: 200, corps: { id: 'sess-1', status: 'PENDING', transaction_id: null, transaction_status: 'PENDING' } };
const sessionEchouee = { statut: 200, corps: { id: 'sess-1', status: 'PAID', transaction_id: 'tx-1', transaction_status: 'FAILED' } };
const paiementVerifie = { statut: 200, corps: { success: true, data: { status: 'SUCCESS', net_amount: '585.00', currency: 'XOF' }, code: 200 } };

async function signer(corps: string, horodatage: string, secret = saspay.secretWebhook) {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sceau = await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(`${horodatage}.${corps}`));
  return Array.from(new Uint8Array(sceau)).map((o) => o.toString(16).padStart(2, '0')).join('');
}

test('santé : dit si l’achat en ligne est branché', async () => {
  assert.equal((await (await appli().appeler('GET', '/sante', undefined, null)).json()).achatEnLigne, false);
  const avec = appli({}, visionOk, { http: sasFetch([checkoutCree]).http, saspay: true });
  assert.equal((await (await avec.appeler('GET', '/sante', undefined, null)).json()).achatEnLigne, true);
});

test('sans SasPay configuré : l’achat renvoie vers WhatsApp plutôt que d’échouer', async () => {
  const r = await appli().appeler('POST', '/achats', { scans: 30, email: 'a@b.com' });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, 'paiement_indisponible');
});

test('acheter un lot : on envoie le bon montant et notre référence à SasPay', async () => {
  const { http, appels } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  const r = await appeler('POST', '/achats', { scans: 100, email: 'Awa@Exemple.com ', nom: 'Awa Sossou' });
  assert.equal(r.status, 201);
  const corps = await r.json();
  assert.equal(corps.urlPaiement, 'https://pay.saspay.exemple/c/abc');
  assert.equal(corps.scans, 100);
  assert.equal(corps.montant, 1500);

  const envoye = appels[0].corps as Record<string, unknown>;
  assert.equal(appels[0].url, 'https://sandbox-api.saspay.exemple/api/v1/checkout-sessions/');
  assert.equal(envoye.amount, '1500.00', 'le prix du lot, en chaîne décimale');
  assert.equal(envoye.customer_email, 'awa@exemple.com', 'l’adresse est normalisée');
  assert.equal(envoye.fee_charge_mode, 'DEDUCTED');
  assert.equal((envoye.metadata as Record<string, string>).reference, corps.achatId);
});

test('un lot qui n’est pas en vente est refusé', async () => {
  const { http } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  assert.equal((await appeler('POST', '/achats', { scans: 7, email: 'a@b.com' })).status, 400);
  assert.equal((await appeler('POST', '/achats', { scans: 300, email: 'a@b.com' })).status, 201);
});

test('sans adresse valable, pas de paiement : SasPay l’exige', async () => {
  const { http, appels } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  for (const email of ['', 'pas-une-adresse', 'a@b']) {
    const r = await appeler('POST', '/achats', { scans: 30, email });
    assert.equal(r.status, 400, String(email));
    assert.equal((await r.json()).code, 'email_requis');
  }
  assert.equal(appels.length, 0, 'aucun appel à SasPay ne doit partir');
  // Sans adresse dans la demande, c'est celle du compte qui sert : depuis la fin de l'inscription
  // anonyme, elle existe toujours, et l'app n'a plus besoin de la redemander.
  assert.equal((await appeler('POST', '/achats', { scans: 30 })).status, 201);
  assert.equal(appels.length, 1);
});

test('l’adresse du compte sert par défaut, sans la redemander', async () => {
  const { http, appels } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  const r = await appeler('POST', '/achats', { scans: 30 }, 'jeton-email');
  assert.equal(r.status, 201);
  assert.equal((appels[0].corps as Record<string, unknown>).customer_email, 'a@b.com');
});

test('si SasPay refuse la création, l’achat est marqué échoué et rien n’est crédité', async () => {
  const { http } = sasFetch([{ statut: 422, corps: { success: false, error: { message: 'Compte suspendu.', code: 'merchant_suspended' }, code: 422 } }]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const r = await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' });
  assert.equal(r.status, 502);
  assert.equal(appels.achatsRefuses.length, 1);
  assert.equal(appels.credits, 0);
});

test('le statut d’un achat payé crédite les scans, une seule fois', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();

  const r = await appeler('GET', `/achats/${achatId}`);
  assert.equal(r.status, 200);
  const corps = await r.json();
  assert.equal(corps.statut, 'paye');
  assert.equal(corps.compte.solde, 30, 'les scans doivent être arrivés');
  assert.equal(appels.credits, 30);
  // Le montant net est gardé, pas le montant affiché : les frais sortent de notre marge.
  assert.equal(appels.achatsValides[0][2], 585);

  // On redemande : rien ne doit s'ajouter.
  assert.equal((await (await appeler('GET', `/achats/${achatId}`)).json()).statut, 'paye');
  assert.equal(appels.credits, 30, 'un achat ne se crédite pas deux fois');
});

test('un paiement en attente ne crédite rien', async () => {
  const { http } = sasFetch([checkoutCree, sessionEnAttente]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();
  assert.equal((await (await appeler('GET', `/achats/${achatId}`)).json()).statut, 'en_attente');
  assert.equal(appels.credits, 0);
});

test('un paiement échoué est clos, sans crédit', async () => {
  const { http } = sasFetch([checkoutCree, sessionEchouee]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();
  assert.equal((await (await appeler('GET', `/achats/${achatId}`)).json()).statut, 'echoue');
  assert.equal(appels.credits, 0);
});

test('l’achat d’un autre compte est introuvable', async () => {
  const { http } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();
  assert.equal((await appeler('GET', `/achats/${achatId}`, undefined, 'jeton-autre')).status, 404);
});

test('webhook signé : les scans arrivent sans que le client revienne dans l’app', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 300, email: 'a@b.com' })).json();

  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1', metadata: { reference: achatId } } });
  const t = String(Math.floor(Date.now() / 1000));
  const r = await appeler('POST', '/saspay/webhook', corps, null, { 'x-webhook-signature': await signer(corps, t), 'x-webhook-timestamp': t });
  assert.equal(r.status, 200);
  assert.equal(appels.credits, 300);
});

test('webhook mal signé : rien de crédité (on répond oui, mais on n’agit pas)', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 300, email: 'a@b.com' })).json();

  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1', metadata: { reference: achatId } } });
  const t = String(Math.floor(Date.now() / 1000));
  const faux = await signer(corps, t, 'le-mauvais-secret');
  const r = await appeler('POST', '/saspay/webhook', corps, null, { 'x-webhook-signature': faux, 'x-webhook-timestamp': t });
  assert.equal((await r.json()).ok, false, 'la réponse doit dire que la signature n’allait pas');
  assert.equal(appels.credits, 0, 'un webhook forgé ne doit jamais créditer');
});

test('sans en-tête de signature : c’est le test d’adresse de SasPay, on répond oui sans rien créditer', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();
  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1', metadata: { reference: achatId } } });
  // SasPay refuse de créer un webhook dont l'adresse ne répond pas 2xx à sa vérification.
  assert.equal((await appeler('POST', '/saspay/webhook', corps, null)).status, 200);
  assert.equal(appels.credits, 0, 'répondre oui ne doit surtout rien créditer');
});

test('toute requête de contrôle reçoit 2xx : sans ça, SasPay refuse de créer le webhook', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 30, email: 'a@b.com' })).json();
  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1', metadata: { reference: achatId } } });
  const t = String(Math.floor(Date.now() / 1000));
  for (const entetes of [{}, { 'x-webhook-signature': 'deadbeef', 'x-webhook-timestamp': t }, { 'x-webhook-signature': 'pas-hexa' }]) {
    const r = await appeler('POST', '/saspay/webhook', corps, null, entetes);
    assert.equal(r.status, 200, JSON.stringify(entetes));
  }
  assert.equal(appels.credits, 0, 'aucune de ces requêtes ne doit créditer');
});

test('webhook livré deux fois : les scans n’arrivent qu’une fois', async () => {
  const { http } = sasFetch([checkoutCree, sessionPayee, paiementVerifie, sessionPayee, paiementVerifie]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const { achatId } = await (await appeler('POST', '/achats', { scans: 100, email: 'a@b.com' })).json();
  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-1', metadata: { reference: achatId } } });
  const t = String(Math.floor(Date.now() / 1000));
  const signature = await signer(corps, t);
  const entetes = { 'x-webhook-signature': signature, 'x-webhook-timestamp': t };
  await appeler('POST', '/saspay/webhook', corps, null, entetes);
  await appeler('POST', '/saspay/webhook', corps, null, entetes);
  assert.equal(appels.credits, 100);
});

test('webhook pour un achat inconnu : on répond 200, sans rien faire', async () => {
  const { http } = sasFetch([checkoutCree]);
  const { appeler, appels } = appli({}, visionOk, { http, saspay: true });
  const corps = JSON.stringify({ event: 'transaction.success', data: { id: 'tx-inconnue', metadata: { reference: 'CAL0000000000009999' } } });
  const t = String(Math.floor(Date.now() / 1000));
  const r = await appeler('POST', '/saspay/webhook', corps, null, { 'x-webhook-signature': await signer(corps, t), 'x-webhook-timestamp': t });
  assert.equal(r.status, 200, 'un 4xx ferait rejouer la livraison cinq fois pour rien');
  assert.equal(appels.credits, 0);
});

test('l’événement de test de SasPay ne casse rien', async () => {
  const { http } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  const corps = JSON.stringify({ event: 'webhook.test', data: {} });
  const t = String(Math.floor(Date.now() / 1000));
  const r = await appeler('POST', '/saspay/webhook', corps, null, { 'x-webhook-signature': await signer(corps, t), 'x-webhook-timestamp': t });
  assert.equal(r.status, 200);
});

test('le retour de la page de paiement ramène dans l’app', async () => {
  const { http } = sasFetch([checkoutCree]);
  const { appeler } = appli({}, visionOk, { http, saspay: true });
  const r = await appeler('GET', '/saspay/retour', undefined, null);
  assert.equal(r.status, 302);
  assert.match(r.headers.get('Location') ?? '', /^calbasse:\/\/premium/);
});
