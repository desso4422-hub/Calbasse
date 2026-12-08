/**
 * Routes de la fonction « api » de Calbasse, sans dépendance à Supabase ni à Deno : la base de données et
 * le modèle de vision sont injectés. Cela permet de tester toute la logique (quotas, erreurs, corrections)
 * sans réseau. Le branchement réel est dans index.ts.
 *
 *   GET    /sante                 état du service, tarifs, limites (sans connexion)
 *   GET    /compte           🔒   forfait et scans restants aujourd'hui
 *   POST   /scan             🔒   { cle?, image, typeImage?, indice? } → aliments reconnus
 *   POST   /corrections      🔒   { scanId, proposees, finales }
 *   POST   /signalements     🔒   { jour, alimentId, repasNom? }
 *   POST   /codes            🔒   { code } → active le forfait avec un code d'activation
 *   POST   /paiements        🔒   { plan } → { transactionId, urlPaiement } (CinetPay)
 *   GET    /paiements/:id    🔒   statut du paiement (revérifié auprès de CinetPay)
 *   POST   /achats           🔒   { scans, email, nom? } → { achatId, urlPaiement } (lot de scans, SasPay)
 *   GET    /achats/:id       🔒   statut de l'achat (revérifié auprès de SasPay)
 *   DELETE /compte           🔒   supprime le compte et toutes ses données
 *   GET    /sauvegarde       🔒   profil et repas sauvegardés en ligne (comptes avec e-mail seulement)
 *   PUT    /sauvegarde       🔒   { donnees, base } → { revision } ; 409 si un autre téléphone est passé avant
 *   POST   /cinetpay/notification   appelée par CinetPay (notify_url), sans connexion
 *   GET    /cinetpay/retour         redirige vers l'app après le paiement (return_url)
 *   POST   /saspay/webhook          appelée par SasPay, signature vérifiée, sans connexion
 *   GET    /saspay/retour           ramène le client dans l'app après le paiement
 *
 * 🔒 = en-tête « Authorization: Bearer <jeton de connexion anonyme Supabase> »
 *
 * Les réponses gardent la forme du serveur Node d'origine (server/src/app.ts) : l'app n'a pas à savoir
 * laquelle des deux elle interroge.
 */
import type { ResultatScan, TypeImage } from '../_shared/vision.ts';
import { creerPaiementCinetPay, verifierPaiementCinetPay, type ConfigCinetPay } from './cinetpay.ts';
import { creerCheckout, lireEvenement, verifierCheckout, verifierPaiement, webhookValide, type ConfigSasPay } from './saspay.ts';
import { ErreurVision, RefusModele, ReponseIllisible, type Vision } from './rodium.ts';

// ——— Ce que la fonction attend de la base de données ———

export type Plan = 'mensuel' | 'annuel';
/** Forfait payant en cours : { plan, jusquau: 'AAAA-MM-JJ' } ; null = forfait gratuit */
export type Premium = { plan: Plan; jusquau: string } | null;

/** Scans utilisables : ceux du jour (gratuits) plus le solde acheté ou offert */
export type EtatScans = {
  premium: Premium;
  illimite: boolean;
  solde: number;
  gratuitsRestants: number;
  limite: number;
  restants: number;
};

export type Reservation = EtatScans & {
  statut: 'nouveau' | 'deja' | 'en_cours' | 'quota' | 'trop_vite' | 'budget';
  scan_id?: string;
  resultat?: Record<string, unknown>;
};

export type Paiement = { id: string; user_id: string; plan: Plan; montant: number; statut: 'en_attente' | 'accepte' | 'refuse' };

/** Achat d'un lot de scans payé en ligne. `statut` ne repasse jamais de « paye » à autre chose. */
export type Achat = {
  id: string;
  user_id: string;
  scans: number;
  montant: number;
  session_id: string | null;
  transaction_id: string | null;
  statut: 'en_attente' | 'paye' | 'echoue';
};

export type Depots = {
  /** Le compte à qui appartient ce jeton, ou null s'il est invalide ou expiré */
  utilisateur(jeton: string): Promise<{ id: string; email?: string | null } | null>;
  lireSauvegarde(id: string): Promise<{ revision: number; donnees: unknown; maj_le: string | null }>;
  ecrireSauvegarde(id: string, donnees: unknown, base: number): Promise<{ statut: 'ok' | 'conflit'; revision: number }>;
  /** La limite du jour dépend du forfait de l'utilisateur : gratuit ou premium */
  reserverScan(id: string, cle: string, gratuit: number, premium: number, budget: number, parMinute: number): Promise<Reservation>;
  terminerScan(scanId: string, p: { resultat: unknown; modele: string; dureeMs: number; usage: unknown; compte: boolean }): Promise<void>;
  echouerScan(scanId: string, erreur: string): Promise<void>;
  etatCompte(id: string, gratuit: number, premium: number): Promise<EtatScans>;
  /** Donne une fois le lot de bienvenue si le compte a un e-mail ; renvoie les scans ajoutés */
  offrirBienvenue(id: string, scans: number): Promise<number>;
  utiliserCode(id: string, code: string): Promise<{ statut: 'ok' | 'invalide' | 'deja_utilise' | 'trop_essais'; scans?: number; solde?: number }>;
  creerPaiement(id: string, plan: Plan, montant: number): Promise<string>;
  lirePaiement(transactionId: string): Promise<Paiement | null>;
  /** Active le forfait (une seule fois, même si elle est appelée deux fois) */
  validerPaiement(transactionId: string, jours: number): Promise<void>;
  refuserPaiement(transactionId: string): Promise<void>;
  creerAchat(id: string, scans: number, montant: number, email: string | null): Promise<string>;
  lireAchat(achatId: string): Promise<Achat | null>;
  achatParSession(sessionId: string): Promise<Achat | null>;
  lierSessionAchat(achatId: string, sessionId: string): Promise<void>;
  /** Crédite les scans, une seule fois même si elle est appelée deux fois */
  validerAchat(achatId: string, transactionId: string | null, net: number | null, devise: string | null): Promise<void>;
  refuserAchat(achatId: string): Promise<void>;
  /** false si ce scan n'appartient pas à cet utilisateur */
  enregistrerCorrection(id: string, c: { scanId: string; proposees: unknown; finales: unknown }): Promise<boolean>;
  enregistrerSignalement(id: string, s: { jour: string; alimentId: string; repasNom: string | null }): Promise<void>;
  enregistrerContact(id: string, c: { prenom: string | null; telephone: string }): Promise<void>;
  supprimerCompte(id: string): Promise<void>;
};

export type Config = {
  modele: string;
  /** Scans offerts chaque jour, sans rien acheter */
  gratuit: number;
  /** Ancien forfait à durée : conservé pour les codes déjà vendus */
  premium: number;
  /** Scans offerts une fois, à la création d'un compte avec e-mail */
  bienvenue: number;
  /** Les lots en vente, du plus petit au plus grand */
  lots: { scans: number; prix: number }[];
  /** Scans par jour pour tout le monde : plafond de dépense */
  budget: number;
  /** Scans par minute et par personne */
  parMinute: number;
  tarifs: Record<Plan, { montant: number; jours: number }>;
  /** null : paiement en ligne non configuré (les codes d'activation fonctionnent quand même) */
  cinetpay: ConfigCinetPay | null;
  /** null : achat de lots en ligne non configuré ; l'achat par WhatsApp reste possible */
  saspay: ConfigSasPay | null;
};

const TYPES: TypeImage[] = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const TAILLE_MAX_IMAGE = 7_000_000;        // caractères base64 : une photo réduite à 1280 px en fait ~300 000
const TAILLE_MAX_CORPS = 9_000_000;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

function repondre(statut: number, corps: unknown): Response {
  return new Response(statut === 204 ? null : JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });
}

const compteDe = (e: EtatScans) => ({
  premium: e.premium,
  illimite: e.illimite,
  solde: e.solde,
  gratuitsRestants: e.gratuitsRestants,
  scansRestants: e.restants,
  limite: e.limite,
  telephone: null,
});
const PLANS: Plan[] = ['mensuel', 'annuel'];

/**
 * Le numéro tel qu'il est stocké : un « + » facultatif, puis 8 à 15 chiffres. Les espaces, points,
 * tirets et parenthèses de la saisie sautent, et « 00229… » devient « +229… ». null si ce n'est pas
 * un numéro — la contrainte de la table dit exactement la même chose, en dernier rempart.
 */
export function numeroNormalise(brut: unknown): string | null {
  if (typeof brut !== 'string') return null;
  let t = brut.replace(/[^\d+]/g, '');
  if (t.startsWith('00')) t = `+${t.slice(2)}`;
  const avecPlus = t.startsWith('+');
  const chiffres = t.replace(/\+/g, '');
  if (!/^\d{8,15}$/.test(chiffres)) return null;
  return avecPlus ? `+${chiffres}` : chiffres;
}

async function lireCorps(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('content-length') ?? 0) > TAILLE_MAX_CORPS) return null;
  try {
    const texte = await req.text();
    if (texte.length > TAILLE_MAX_CORPS) return null;
    const v = JSON.parse(texte);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function creerGestionnaire(d: { depots: Depots; vision: Vision; config: Config; http?: typeof fetch }) {
  const { depots, vision, config } = d;
  const http = d.http ?? fetch;

  /** Redemande le statut à CinetPay et applique le résultat : on ne croit jamais la notification reçue. */
  async function confirmerPaiement(transactionId: string): Promise<string | null> {
    const p = await depots.lirePaiement(transactionId);
    if (!p || p.statut !== 'en_attente' || !config.cinetpay) return p?.statut ?? null;
    const s = await verifierPaiementCinetPay(config.cinetpay, transactionId, http);
    if (s.accepte) {
      if (s.devise === 'XOF' && s.montant !== null && s.montant >= p.montant) {
        await depots.validerPaiement(transactionId, config.tarifs[p.plan].jours);
        return 'accepte';
      }
      console.error(`Paiement ${transactionId} accepté mais montant ou devise inattendus`, s.brut);
      return 'en_attente';
    }
    if (s.echoue) {
      await depots.refuserPaiement(transactionId);
      return 'refuse';
    }
    return 'en_attente';
  }

  /**
   * Redemande à SasPay où en est l'achat et en tire les conséquences. C'est le SEUL chemin vers
   * le crédit des scans : ni le retour du client, ni le webhook ne créditent par eux-mêmes.
   * Appelée deux fois, elle ne crédite qu'une fois — la base ferme la porte.
   */
  async function confirmerAchat(achatId: string): Promise<'en_attente' | 'paye' | 'echoue'> {
    const a = await depots.lireAchat(achatId);
    if (!a) return 'echoue';
    if (a.statut !== 'en_attente') return a.statut;
    if (!config.saspay || !a.session_id) return 'en_attente';

    const s = await verifierCheckout(config.saspay, a.session_id, http);
    if (s.accepte) {
      // Le montant net n'est pas donné par le statut de session : on le demande en plus, pour la
      // comptabilité. S'il manque, on crédite quand même — le paiement, lui, est confirmé.
      let net: number | null = null;
      let devise: string | null = null;
      if (s.transactionId) {
        const p = await verifierPaiement(config.saspay, s.transactionId, http).catch(() => null);
        if (p) {
          net = p.net;
          devise = p.devise;
        }
      }
      await depots.validerAchat(achatId, s.transactionId, net, devise);
      return 'paye';
    }
    if (s.echoue) {
      await depots.refuserAchat(achatId);
      return 'echoue';
    }
    return 'en_attente';
  }

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return repondre(204, null);
    // Le chemin vu par la fonction peut être /api/scan ou /functions/v1/api/scan
    const chemin = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?api(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    const methode = req.method;

    if (methode === 'GET' && chemin === '/sante') {
      return repondre(200, {
        ok: true,
        modele: config.modele,
        paiement: !!config.cinetpay,
        // L'app affiche « Payer » si l'achat en ligne est branché, « Écris-nous » sinon.
        achatEnLigne: !!config.saspay,
        lots: config.lots,
        scansOfferts: config.bienvenue,
        scansGratuits: config.gratuit,
        tarifs: config.tarifs,
        scansPremium: config.premium,
      });
    }

    // Appelés par CinetPay, sans connexion
    if (chemin === '/cinetpay/retour') {
      return new Response(null, { status: 302, headers: { Location: 'calbasse://premium', ...CORS } });
    }
    if (chemin === '/cinetpay/notification') {
      if (methode === 'POST') {
        try {
          const texte = await req.text();
          const champs = (req.headers.get('content-type') ?? '').includes('json') ? (JSON.parse(texte) as Record<string, string>) : Object.fromEntries(new URLSearchParams(texte));
          if (champs.cpm_trans_id) await confirmerPaiement(String(champs.cpm_trans_id));
        } catch (e) {
          console.error('Notification CinetPay non traitée :', e);
        }
      }
      return repondre(200, { ok: true });     // CinetPay teste aussi l'adresse en GET
    }

    // Ramène le client dans l'app après la page de paiement. L'app redemandera le statut elle-même.
    if (chemin === '/saspay/retour') {
      return new Response(null, { status: 302, headers: { Location: 'calbasse://premium?achat=retour', ...CORS } });
    }

    // Appelée par SasPay. On répond toujours 200 à une requête authentique, même si l'achat est
    // déjà traité : sinon SasPay rejoue la livraison cinq fois pour rien.
    if (chemin === '/saspay/webhook') {
      if (methode !== 'POST') return repondre(200, { ok: true });
      if (!config.saspay) return repondre(200, { ok: true });
      // Le corps BRUT, jamais re-sérialisé : la signature porte sur ces octets exacts.
      const corps = await req.text().catch(() => '');
      const valide = await webhookValide(
        config.saspay.secretWebhook,
        corps,
        req.headers.get('x-webhook-signature'),
        req.headers.get('x-webhook-timestamp'),
      ).catch(() => false);
      // On répond toujours oui, même à une signature fausse. Ce n'est pas un relâchement : la
      // sécurité ne tient pas au code HTTP mais au fait qu'on ne crédite rien sans signature
      // valable, vérifiée ensuite auprès de SasPay. En revanche, SasPay exige une réponse 2xx
      // pour accepter l'adresse à la création du webhook, et sa requête de contrôle n'est pas
      // signée avec le secret qu'on possède — un refus empêchait purement et simplement de
      // brancher les paiements.
      if (!valide) {
        console.error('Webhook SasPay ignoré : signature ou horodatage invalide');
        return repondre(200, { ok: false, erreur: 'signature' });
      }
      try {
        const e = lireEvenement(corps);
        if (e && e.type.startsWith('transaction.')) {
          // La référence est la nôtre (metadata) ; sinon on retrouve l'achat par sa session.
          let achat = e.reference ? await depots.lireAchat(e.reference) : null;
          if (!achat && e.transactionId) achat = await depots.achatParSession(e.transactionId);
          if (achat) await confirmerAchat(achat.id);
        }
      } catch (erreur) {
        console.error('Webhook SasPay non traité :', erreur);
      }
      return repondre(200, { ok: true });
    }

    const jeton = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!jeton) return repondre(401, { erreur: 'Connexion requise.' });
    const utilisateur = await depots.utilisateur(jeton).catch(() => null);
    if (!utilisateur) return repondre(401, { erreur: 'Session expirée.' });

    // Depuis la suppression de l'inscription anonyme, un compte sans e-mail confirmé ne peut plus rien faire :
    // ni scanner, ni acheter, ni sauvegarder. Il lui reste à ajouter son e-mail (ou à se supprimer).
    const compteOuvert = (methode === 'GET' || methode === 'DELETE') && chemin === '/compte';
    if (!utilisateur.email && !compteOuvert) {
      return repondre(403, { erreur: 'Ajoute ton e-mail pour utiliser Calbasse.', code: 'sans_email' });
    }

    try {
      if (methode === 'GET' && chemin === '/compte') {
        // Le lot de bienvenue part à la première ouverture qui suit la confirmation de l'e-mail
        const offerts = utilisateur.email ? await depots.offrirBienvenue(utilisateur.id, config.bienvenue).catch(() => 0) : 0;
        const e = await depots.etatCompte(utilisateur.id, config.gratuit, config.premium);
        return repondre(200, { ...compteDe(e), offerts });
      }

      if (methode === 'POST' && chemin === '/scan') return await scanner(utilisateur.id, req);

      if (chemin === '/sauvegarde' && (methode === 'GET' || methode === 'PUT')) {
        if (methode === 'GET') {
          const s = await depots.lireSauvegarde(utilisateur.id);
          return repondre(200, { revision: s.revision, donnees: s.donnees ?? null, misAJour: s.maj_le });
        }
        const c = await lireCorps(req);
        if (!c || !c.donnees || typeof c.donnees !== 'object' || Array.isArray(c.donnees) || !Number.isInteger(c.base) || (c.base as number) < 0) return repondre(400, { erreur: 'Requête illisible.' });
        if (JSON.stringify(c.donnees).length > 2_500_000) return repondre(413, { erreur: 'Sauvegarde trop volumineuse.' });
        const r = await depots.ecrireSauvegarde(utilisateur.id, c.donnees, c.base as number);
        return r.statut === 'ok' ? repondre(200, { revision: r.revision }) : repondre(409, { erreur: 'Un autre téléphone a sauvegardé entre-temps.', code: 'conflit', revision: r.revision });
      }

      if (methode === 'POST' && chemin === '/corrections') {
        const c = await lireCorps(req);
        if (!c || typeof c.scanId !== 'string' || !Array.isArray(c.proposees) || !Array.isArray(c.finales)) return repondre(400, { erreur: 'Requête illisible.' });
        if (JSON.stringify(c).length > 40_000) return repondre(413, { erreur: 'Correction trop volumineuse.' });
        const ok = await depots.enregistrerCorrection(utilisateur.id, { scanId: c.scanId, proposees: c.proposees, finales: c.finales });
        return ok ? repondre(200, { ok: true }) : repondre(404, { erreur: 'Scan introuvable.' });
      }

      if (methode === 'POST' && chemin === '/signalements') {
        const s = await lireCorps(req);
        if (!s || typeof s.alimentId !== 'string' || !/^[\w-]{1,80}$/.test(s.alimentId) || typeof s.jour !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.jour)) {
          return repondre(400, { erreur: 'Requête illisible.' });
        }
        await depots.enregistrerSignalement(utilisateur.id, { jour: s.jour, alimentId: s.alimentId, repasNom: typeof s.repasNom === 'string' ? s.repasNom.slice(0, 200) : null });
        return repondre(200, { ok: true });
      }

      if (methode === 'POST' && chemin === '/contact') {
        const c = await lireCorps(req);
        const telephone = numeroNormalise(c?.telephone);
        if (!telephone) return repondre(400, { erreur: 'Numéro illisible.', code: 'numero' });
        const prenom = typeof c?.prenom === 'string' && c.prenom.trim() ? c.prenom.trim().slice(0, 80) : null;
        await depots.enregistrerContact(utilisateur.id, { prenom, telephone });
        return repondre(200, { ok: true });
      }

      if (methode === 'POST' && chemin === '/codes') {
        const c = await lireCorps(req);
        if (!c || typeof c.code !== 'string' || c.code.length > 40) return repondre(400, { erreur: 'Code incorrect.', code: 'invalide' });
        const r = await depots.utiliserCode(utilisateur.id, c.code);
        if (r.statut === 'invalide') return repondre(400, { erreur: 'Code incorrect. Vérifie-le et réessaie.', code: 'invalide' });
        if (r.statut === 'deja_utilise') return repondre(409, { erreur: 'Ce code a déjà été utilisé.', code: 'deja_utilise' });
        if (r.statut === 'trop_essais') return repondre(429, { erreur: 'Trop d’essais. Réessaie dans une heure ou écris-nous.', code: 'trop_essais' });
        const e = await depots.etatCompte(utilisateur.id, config.gratuit, config.premium);
        return repondre(200, { ok: true, scans: r.scans ?? 0, compte: compteDe(e) });
      }

      if (methode === 'POST' && chemin === '/paiements') {
        if (!config.cinetpay) return repondre(503, { erreur: "Le paiement en ligne n'est pas encore disponible. Utilise un code d'activation.", code: 'paiement_indisponible' });
        const c = await lireCorps(req);
        const plan = c?.plan as Plan;
        if (!PLANS.includes(plan)) return repondre(400, { erreur: 'Formule inconnue.' });
        const transactionId = await depots.creerPaiement(utilisateur.id, plan, config.tarifs[plan].montant);
        try {
          const urlPaiement = await creerPaiementCinetPay(config.cinetpay, { transactionId, montant: config.tarifs[plan].montant, description: `Calbasse Premium ${plan}`, compteId: utilisateur.id }, http);
          return repondre(201, { transactionId, urlPaiement });
        } catch (e) {
          await depots.refuserPaiement(transactionId).catch(() => {});
          console.error('Paiement non créé :', e);
          return repondre(502, { erreur: 'Le paiement n’a pas pu démarrer. Réessaie dans un instant.' });
        }
      }

      if (methode === 'POST' && chemin === '/achats') {
        if (!config.saspay) return repondre(503, { erreur: 'Le paiement en ligne n’est pas encore disponible. Écris-nous sur WhatsApp.', code: 'paiement_indisponible' });
        const c = await lireCorps(req);
        const scans = Number(c?.scans);
        const lot = config.lots.find((l) => l.scans === scans);
        if (!lot) return repondre(400, { erreur: 'Lot inconnu.' });
        // SasPay exige une adresse et un nom. L'adresse du compte sert par défaut ; sinon on la demande.
        const email = String(c?.email ?? utilisateur.email ?? '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) {
          return repondre(400, { erreur: 'Il faut une adresse e-mail valable pour payer.', code: 'email_requis' });
        }
        const nom = String(c?.nom ?? '').trim().slice(0, 80) || 'Client Calbasse';
        const achatId = await depots.creerAchat(utilisateur.id, lot.scans, lot.prix, email);
        try {
          const checkout = await creerCheckout(
            config.saspay,
            { reference: achatId, montant: lot.prix, description: `Calbasse · ${lot.scans} scans`, email, nom },
            http,
          );
          await depots.lierSessionAchat(achatId, checkout.sessionId);
          return repondre(201, { achatId, urlPaiement: checkout.url, scans: lot.scans, montant: lot.prix });
        } catch (e) {
          await depots.refuserAchat(achatId).catch(() => {});
          console.error('Achat non créé :', e);
          return repondre(502, { erreur: 'Le paiement n’a pas pu démarrer. Réessaie dans un instant.' });
        }
      }

      const suiviAchat = /^\/achats\/([A-Z0-9]+)$/.exec(chemin);
      if (methode === 'GET' && suiviAchat) {
        const a = await depots.lireAchat(suiviAchat[1]);
        if (!a || a.user_id !== utilisateur.id) return repondre(404, { erreur: 'Achat introuvable.' });
        const statut = await confirmerAchat(a.id).catch(() => a.statut);
        const e = await depots.etatCompte(utilisateur.id, config.gratuit, config.premium);
        return repondre(200, { statut, scans: a.scans, compte: compteDe(e) });
      }

      const suivi = /^\/paiements\/([A-Z0-9]+)$/.exec(chemin);
      if (methode === 'GET' && suivi) {
        const p = await depots.lirePaiement(suivi[1]);
        if (!p || p.user_id !== utilisateur.id) return repondre(404, { erreur: 'Paiement introuvable.' });
        const statut = await confirmerPaiement(p.id).catch(() => p.statut);
        const e = await depots.etatCompte(utilisateur.id, config.gratuit, config.premium);
        return repondre(200, { statut, compte: compteDe(e) });
      }

      if (methode === 'DELETE' && chemin === '/compte') {
        await depots.supprimerCompte(utilisateur.id);
        return repondre(200, { ok: true });
      }

      return repondre(404, { erreur: 'Route inconnue.' });
    } catch (e) {
      console.error('Erreur interne :', e);
      return repondre(500, { erreur: 'Erreur interne.' });
    }
  };

  async function scanner(id: string, req: Request): Promise<Response> {
    const corps = await lireCorps(req);
    if (!corps) return repondre(400, { erreur: 'Requête illisible ou photo trop lourde.' });
    const image = typeof corps.image === 'string' ? corps.image.replace(/^data:[^,]+,/, '') : '';
    if (!image) return repondre(400, { erreur: 'Photo manquante.' });
    if (image.length > TAILLE_MAX_IMAGE) return repondre(413, { erreur: 'Photo trop lourde.' });
    const typeImage = (TYPES.includes(corps.typeImage as TypeImage) ? corps.typeImage : 'image/jpeg') as TypeImage;
    const indice = typeof corps.indice === 'string' ? corps.indice.slice(0, 300) : '';
    // La clé identifie la photo : renvoyée après une coupure, elle rend le même résultat sans nouveau décompte
    const cle = typeof corps.cle === 'string' && /^[\w-]{8,64}$/.test(corps.cle) ? corps.cle : crypto.randomUUID();

    const r = await depots.reserverScan(id, cle, config.gratuit, config.premium, config.budget, config.parMinute);
    switch (r.statut) {
      case 'deja':
        return repondre(200, { ...r.resultat, compte: compteDe(r) });
      case 'en_cours':
        return repondre(503, { erreur: 'Analyse déjà en cours, réessaie dans un instant.', code: 'en_cours' });
      case 'quota':
        return repondre(402, { erreur: 'Tu n’as plus de scans. Prends un lot pour continuer.', code: 'quota', ...compteDe({ ...r, restants: 0 }) });
      case 'trop_vite':
        return repondre(429, { erreur: 'Doucement : réessaie dans une minute.', code: 'trop_vite' });
      case 'budget':
        return repondre(403, { erreur: "Calbasse est très sollicité aujourd'hui. Réessaie demain.", code: 'budget' });
    }

    const scanId = r.scan_id!;
    const debut = Date.now();
    let resultat: ResultatScan;
    let usage: unknown;
    let modele: string;
    try {
      ({ resultat, usage, modele } = await vision(image, typeImage, indice));
    } catch (e) {
      await depots.echouerScan(scanId, String(e)).catch(() => {});          // un échec ne coûte rien à l'utilisateur
      return erreurVision(e);
    }

    const reponse = { scanId, ...resultat };
    // Une photo qui ne montre pas de nourriture ne coûte pas de scan
    const restants = resultat.estUnRepas ? r.restants : Math.min(r.limite, r.restants + 1);
    await depots.terminerScan(scanId, { resultat: reponse, modele, dureeMs: Date.now() - debut, usage, compte: resultat.estUnRepas }).catch((e) => {
      console.error('Résultat non enregistré :', e);
    });
    return repondre(200, { ...reponse, compte: compteDe({ ...r, restants }) });
  }
}

function erreurVision(e: unknown): Response {
  if (e instanceof RefusModele) return repondre(422, { erreur: "Cette photo n'a pas pu être analysée." });
  if (e instanceof ReponseIllisible) return repondre(502, { erreur: 'Analyse incomplète, réessaie.' });
  if (e instanceof ErreurVision && (e.statut === 429 || e.statut === 503 || e.code === 'reseau')) {
    return repondre(503, { erreur: 'Service très demandé, réessaie dans un instant.' });
  }
  if (e instanceof ErreurVision) {
    // 401 : clé invalide ; 402 : crédit épuisé chez le fournisseur. À surveiller de près dans les logs.
    console.error(`ALERTE service de vision ${e.statut} : ${e.message}`);
    return repondre(503, { erreur: 'Analyse indisponible pour le moment.' });
  }
  console.error(e);
  return repondre(500, { erreur: 'Erreur interne.' });
}
