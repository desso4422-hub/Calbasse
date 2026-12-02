/**
 * Paiement de l'abonnement Premium (Mobile Money ou carte, via CinetPay).
 *
 * Avec un serveur (EXPO_PUBLIC_API_URL) : le serveur crée la transaction CinetPay (il est seul à
 * détenir la clé), l'app ouvre la page de paiement, puis demande le statut au serveur, qui le
 * vérifie auprès de CinetPay avant d'activer Premium.
 *
 * Sans serveur, on est en mode démo : l'abonnement s'active localement, sans paiement réel.
 */
import * as WebBrowser from 'expo-web-browser';
import { ajouterJours, cleJour } from '../lib/nutrition.ts';
import type { Abonnement } from '../state/store';
import { formaterCode } from '../lib/code.ts';
import { appelApi, ErreurApi, serveurConfigure, type EtatCompteServeur } from './api';

export const tarifs = {
  mensuel: { prix: 1500, jours: 30 },
  annuel: { prix: 12000, jours: 365 },
} as const;

/** Les lots de scans vendus, si le serveur ne répond pas. Le serveur fait foi. */
export const lotsParDefaut: Lot[] = [
  { scans: 30, prix: 600 },
  { scans: 100, prix: 1500 },
  { scans: 300, prix: 3500 },
];

export type Lot = { scans: number; prix: number };

export const modePaiement: 'serveur' | 'demo' = serveurConfigure ? 'serveur' : 'demo';

export class ErreurPaiement extends Error {}

export type IssuePaiement =
  | { statut: 'active'; abonnement: Abonnement }
  /** Page de paiement ouverte : il faut ensuite suivre la transaction avec suivrePaiement() */
  | { statut: 'enAttente'; transactionId: string };

export async function demarrerPaiement(plan: Abonnement['plan']): Promise<IssuePaiement> {
  if (!serveurConfigure) {
    await new Promise((r) => setTimeout(r, 700));
    return { statut: 'active', abonnement: { plan, jusquau: cleJour(ajouterJours(new Date(), tarifs[plan].jours)) } };
  }
  let transactionId: string;
  let urlPaiement: string;
  try {
    const r = await appelApi('/paiements', { methode: 'POST', corps: { plan } });
    transactionId = r.transactionId as string;
    urlPaiement = r.urlPaiement as string;
  } catch (e) {
    throw new ErreurPaiement(e instanceof ErreurApi ? e.message : 'Le paiement n’a pas pu démarrer.');
  }
  // Page CinetPay dans un navigateur intégré : l'utilisateur y choisit Mobile Money ou carte.
  await WebBrowser.openBrowserAsync(urlPaiement).catch(() => {});
  return { statut: 'enAttente', transactionId };
}

export type SuiviPaiement = { statut: 'en_attente' | 'accepte' | 'refuse'; compte?: EtatCompteServeur };

/** Demande au serveur où en est la transaction (le serveur revérifie auprès de CinetPay). */
export async function suivrePaiement(transactionId: string): Promise<SuiviPaiement> {
  const r = await appelApi(`/paiements/${transactionId}`);
  return { statut: (r.statut as SuiviPaiement['statut']) ?? 'en_attente', compte: r.compte as EtatCompteServeur | undefined };
}

export type Offre = {
  /** Le paiement en ligne (CinetPay) est configuré côté serveur */
  paiement: boolean;
  /** L'achat d'un lot en Mobile Money depuis l'app est branché (SasPay) */
  achatEnLigne: boolean;
  tarifs: { mensuel: { prix: number; jours: number }; annuel: { prix: number; jours: number } };
  /** Les lots de scans en vente */
  lots: Lot[];
  /** Scans offerts à la création d'un compte avec e-mail */
  scansOfferts: number;
  scansGratuits: number;
  scansPremium: number;
};

/** Prix et limites tels que le serveur les applique : une seule source de vérité. Null si on ne peut pas les lire. */
export async function chargerOffre(): Promise<Offre | null> {
  if (!serveurConfigure) return null;
  try {
    const r = (await appelApi('/sante')) as {
      paiement?: boolean; achatEnLigne?: boolean; tarifs?: Record<string, { montant: number; jours: number }>;
      lots?: Lot[]; scansOfferts?: number; scansGratuits?: number; scansPremium?: number;
    };
    if (!r.tarifs?.mensuel || !r.tarifs?.annuel) return null;
    return {
      paiement: !!r.paiement,
      achatEnLigne: !!r.achatEnLigne,
      tarifs: {
        mensuel: { prix: r.tarifs.mensuel.montant, jours: r.tarifs.mensuel.jours },
        annuel: { prix: r.tarifs.annuel.montant, jours: r.tarifs.annuel.jours },
      },
      lots: Array.isArray(r.lots) && r.lots.length ? r.lots : lotsParDefaut,
      scansOfferts: r.scansOfferts ?? 20,
      scansGratuits: r.scansGratuits ?? 1,
      scansPremium: r.scansPremium ?? 10,
    };
  } catch {
    return null;
  }
}

// ——— Acheter un lot de scans depuis l'app (SasPay) ———

export type Achat = { achatId: string; urlPaiement: string; scans: number; montant: number };
export type SuiviAchat = { statut: 'en_attente' | 'paye' | 'echoue'; scans: number; compte?: EtatCompteServeur };

/**
 * Ouvre la page de paiement de SasPay pour un lot. Rien n'est débité tant que le client n'a pas
 * payé, et surtout : les scans ne sont crédités que par le serveur, après vérification.
 *
 * L'adresse sert au reçu de SasPay. Elle est obligatoire chez eux ; si le compte en a une, le
 * serveur la reprend tout seul.
 */
export async function acheterLot(scans: number, email?: string, nom?: string): Promise<Achat> {
  let achat: Achat;
  try {
    const r = await appelApi('/achats', { methode: 'POST', corps: { scans, email, nom } });
    achat = { achatId: r.achatId as string, urlPaiement: r.urlPaiement as string, scans: r.scans as number, montant: r.montant as number };
  } catch (e) {
    throw new ErreurPaiement(e instanceof ErreurApi ? e.message : 'Le paiement n’a pas pu démarrer.');
  }
  // Page SasPay dans un navigateur intégré : le client y choisit son réseau et saisit son numéro.
  await WebBrowser.openBrowserAsync(achat.urlPaiement).catch(() => {});
  return achat;
}

/**
 * Demande au serveur où en est l'achat. C'est lui qui redemande à SasPay : le retour du
 * navigateur ne prouve rien, et un client qui ferme l'onglet est traité pareil.
 */
export async function suivreAchat(achatId: string): Promise<SuiviAchat> {
  const r = await appelApi(`/achats/${achatId}`);
  return {
    statut: (r.statut as SuiviAchat['statut']) ?? 'en_attente',
    scans: (r.scans as number) ?? 0,
    compte: r.compte as EtatCompteServeur | undefined,
  };
}

/** Ajoute les scans d'un lot avec le code reçu après un paiement Mobile Money. */
export async function utiliserCode(code: string): Promise<EtatCompteServeur & { scansAjoutes: number }> {
  try {
    const r = await appelApi('/codes', { methode: 'POST', corps: { code: formaterCode(code) } });
    return { ...(r.compte as EtatCompteServeur), scansAjoutes: (r.scans as number) ?? 0 };
  } catch (e) {
    throw new ErreurPaiement(e instanceof ErreurApi ? e.message : 'Le code n’a pas pu être vérifié. Vérifie ta connexion et réessaie.');
  }
}
