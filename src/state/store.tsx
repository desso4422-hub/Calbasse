/**
 * État de l'app, gardé sur le téléphone (AsyncStorage). Le profil et les repas peuvent aussi être sauvegardés en ligne
 * (compte avec e-mail : services/sauvegarde.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { clientsDemo, type ClientCoach } from '../lib/coach.ts';
import { envoyerContact, type EtatCompteServeur } from '../services/api';
import { ajouterJours, calculerCibles, cleJour, heure, type Cibles, type Huile, type Mesures, type Portion } from '../lib/nutrition.ts';
import { trouverPlat, type LigneRepas } from '../lib/plats.ts';

export type Creneau = 'petitDej' | 'dejeuner' | 'collation' | 'diner';

export const nomsCreneaux: Record<Creneau, string> = {
  petitDej: 'Petit-déjeuner',
  dejeuner: 'Déjeuner',
  collation: 'Collation',
  diner: 'Dîner',
};

export const ordreCreneaux: Creneau[] = ['petitDej', 'dejeuner', 'collation', 'diner'];

export function creneauPourHeure(d: Date): Creneau {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < 10.5) return 'petitDej';
  if (h < 15.5) return 'dejeuner';
  if (h < 18) return 'collation';
  return 'diner';
}

export type Repas = {
  id: string;
  jour: string; // AAAA-MM-JJ
  heure: string; // HH:MM
  creneau: Creneau;
  nom: string;
  /** Grammes réels (portion déjà appliquée) */
  lignes: LigneRepas[];
  huile: Huile;
  photoUri?: string;
};

export type Profil = {
  prenom: string;
  /** Numéro donné à l'inscription, pour qu'on puisse joindre la personne (absent des vieux profils) */
  telephone?: string;
  mesures: Mesures;
  cibles: Cibles;
};

export type Abonnement = { plan: 'mensuel' | 'annuel'; jusquau: string };

export type Signalement = { jour: string; alimentId: string; repasNom: string };

/** Un repas photographié sans réseau, analysé dès que la connexion revient */
export type ScanEnAttente = {
  cle: string;
  jour: string;
  heure: string;
  creneau: Creneau;
  indice: string;
  /** Portion et huile choisies avant le scan ; absentes des scans d'avant cette version */
  portion?: Portion;
  huile?: Huile;
  /** Photo gardée dans le dossier de l'app (null sur le web) */
  photoUri: string | null;
  /** Web uniquement : la photo elle-même */
  photoBase64?: string;
  statut: 'attente' | 'envoi' | 'pret' | 'echec';
  essais: number;
  erreur?: string;
  resultat?: {
    nom: string;
    lignes: LigneRepas[];
    reconnu: boolean;
    scanId?: string;
    inconnus?: { description: string; grammes: number }[];
    remarque?: string;
  };
};

export type Etat = {
  version: 1;
  profil: Profil | null;
  repas: Repas[];
  scans: { jour: string; nombre: number };
  abonnement: Abonnement | null;
  clients: ClientCoach[];
  signalements: Signalement[];
  /** Dernier état du compte renvoyé par le serveur (il fait foi pour Premium et les scans) */
  serveur?: { jour: string; scansRestants: number; limite: number; solde?: number; gratuitsRestants?: number; illimite?: boolean; telephone?: string | null };
  scansEnAttente?: ScanEnAttente[];
  /** Le numéro que le serveur a bien reçu. Différent de celui du profil = il reste à envoyer. */
  contactEnvoye?: string;
};

/** Scans offerts chaque jour, sans rien acheter : plus aucun depuis la fin de l'inscription anonyme */
export const SCANS_GRATUITS = 0;
/** Ancien forfait à durée : gardé pour les codes déjà vendus */
export const SCANS_PREMIUM = 10;
/** Scans offerts une fois, à l'ouverture du compte : c'est tout ce qu'on donne */
export const SCANS_BIENVENUE = 10;

const etatInitial: Etat = {
  version: 1,
  profil: null,
  repas: [],
  scans: { jour: '', nombre: 0 },
  abonnement: null,
  clients: clientsDemo,
  signalements: [],
};

type Action =
  | { type: 'hydrater'; etat: Etat }
  | { type: 'definirProfil'; prenom: string; telephone?: string; mesures: Mesures }
  | { type: 'contactEnvoye'; telephone: string }
  | { type: 'enregistrerRepas'; repas: Repas }
  | { type: 'supprimerRepas'; id: string }
  | { type: 'compterScan' }
  | { type: 'activerAbonnement'; abonnement: Abonnement }
  | { type: 'majCompteServeur'; compte: EtatCompteServeur }
  | { type: 'annulerAbonnement' }
  | { type: 'corrigerClient'; id: string; portion: Portion; huile: Huile; message?: string }
  | { type: 'relancerClient'; id: string }
  | { type: 'signaler'; signalement: Signalement }
  | { type: 'ajouterScanAttente'; scan: ScanEnAttente }
  | { type: 'majScanAttente'; cle: string; maj: Partial<ScanEnAttente> }
  | { type: 'retirerScanAttente'; cle: string }
  | { type: 'restaurer'; profil: Profil | null; repas: Repas[] }
  | { type: 'chargerDemo' }
  | { type: 'reinitialiser' };

function reducteur(etat: Etat, action: Action): Etat {
  switch (action.type) {
    case 'hydrater':
      return action.etat;
    case 'definirProfil':
      return {
        ...etat,
        profil: { prenom: action.prenom, telephone: action.telephone, mesures: action.mesures, cibles: calculerCibles(action.mesures) },
      };
    case 'contactEnvoye':
      return { ...etat, contactEnvoye: action.telephone };
    case 'enregistrerRepas': {
      const autres = etat.repas.filter((r) => r.id !== action.repas.id);
      return { ...etat, repas: [...autres, action.repas] };
    }
    case 'supprimerRepas':
      return { ...etat, repas: etat.repas.filter((r) => r.id !== action.id) };
    case 'compterScan': {
      const jour = cleJour(new Date());
      const nombre = etat.scans.jour === jour ? etat.scans.nombre + 1 : 1;
      return { ...etat, scans: { jour, nombre } };
    }
    case 'activerAbonnement':
      return { ...etat, abonnement: action.abonnement };
    case 'majCompteServeur':
      return {
        ...etat,
        abonnement: action.compte.premium,
        serveur: {
          jour: cleJour(new Date()),
          scansRestants: action.compte.scansRestants,
          limite: action.compte.limite,
          solde: action.compte.solde ?? 0,
          gratuitsRestants: action.compte.gratuitsRestants ?? 0,
          illimite: action.compte.illimite ?? false,
          telephone: action.compte.telephone ?? null,
        },
      };
    case 'annulerAbonnement':
      return { ...etat, abonnement: null };
    case 'corrigerClient':
      return {
        ...etat,
        clients: etat.clients.map((c) =>
          c.id === action.id && c.repas
            ? {
                ...c,
                repas: {
                  ...c.repas,
                  statut: 'valide',
                  correction: { portion: action.portion, huile: action.huile, message: action.message },
                },
              }
            : c,
        ),
      };
    case 'relancerClient':
      return { ...etat, clients: etat.clients.map((c) => (c.id === action.id ? { ...c, joursSansRepas: 0 } : c)) };
    case 'signaler':
      return { ...etat, signalements: [...etat.signalements, action.signalement] };
    case 'ajouterScanAttente':
      return { ...etat, scansEnAttente: [...(etat.scansEnAttente ?? []).filter((x) => x.cle !== action.scan.cle), action.scan] };
    case 'majScanAttente':
      return { ...etat, scansEnAttente: (etat.scansEnAttente ?? []).map((x) => (x.cle === action.cle ? { ...x, ...action.maj } : x)) };
    case 'retirerScanAttente':
      return { ...etat, scansEnAttente: (etat.scansEnAttente ?? []).filter((x) => x.cle !== action.cle) };
    case 'restaurer': {
      // Les photos ne sont pas sauvegardées en ligne : on garde celles de ce téléphone
      const photos = new Map(etat.repas.filter((r) => r.photoUri).map((r) => [r.id, r.photoUri]));
      const demo = etat.repas.filter((r) => r.id.startsWith('demo-'));
      return {
        ...etat,
        profil: action.profil ?? etat.profil,
        repas: [...demo, ...action.repas.map((r) => (photos.has(r.id) ? { ...r, photoUri: photos.get(r.id) } : r))],
      };
    }
    case 'chargerDemo':
      return { ...etat, repas: [...etat.repas.filter((r) => !r.id.startsWith('demo-')), ...repasDemo(new Date())] };
    case 'reinitialiser':
      return { ...etatInitial };
  }
}

const CLE = 'calbasse:etat:v1';

type Valeur = {
  etat: Etat;
  pret: boolean;
  dispatch: (a: Action) => void;
};

const Contexte = createContext<Valeur | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [etat, dispatch] = useReducer(reducteur, etatInitial);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((brut) => {
        if (brut) {
          const lu = JSON.parse(brut) as Etat;
          if (lu.version === 1) {
            // Un envoi interrompu par la fermeture de l'app redevient « en attente »
            const scansEnAttente = (lu.scansEnAttente ?? []).map((x) => (x.statut === 'envoi' ? { ...x, statut: 'attente' as const } : x));
            dispatch({ type: 'hydrater', etat: { ...etatInitial, ...lu, scansEnAttente } });
          }
        }
      })
      .catch(() => {})
      .finally(() => setPret(true));
  }, []);

  useEffect(() => {
    if (!pret) return;
    AsyncStorage.setItem(CLE, JSON.stringify(etat)).catch(() => {});
  }, [etat, pret]);

  // Le numéro part une seule fois, et repart à chaque ouverture tant que le serveur ne l'a pas
  // confirmé : quelqu'un qui s'inscrit sans réseau n'est pas perdu pour autant.
  const telephone = etat.profil?.telephone;
  const prenom = etat.profil?.prenom;
  useEffect(() => {
    if (!pret || !telephone || etat.contactEnvoye === telephone) return;
    envoyerContact({ telephone, prenom }).then((ok) => {
      if (ok) dispatch({ type: 'contactEnvoye', telephone });
    });
  }, [pret, telephone, prenom, etat.contactEnvoye]);

  const valeur = useMemo(() => ({ etat, pret, dispatch }), [etat, pret]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useStore(): Valeur {
  const v = useContext(Contexte);
  if (!v) throw new Error('useStore doit être utilisé dans StoreProvider');
  return v;
}

// ——— Sélecteurs ———

export function estPremium(etat: Etat, maintenant = new Date()): boolean {
  return !!etat.abonnement && etat.abonnement.jusquau >= cleJour(maintenant);
}

/** Scans achetés ou offerts qu'il reste, sans date limite. Le serveur fait foi. */
export function soldeScans(etat: Etat): number {
  return etat.serveur?.solde ?? 0;
}

export function scansRestants(etat: Etat, maintenant = new Date()): number {
  // Avec un serveur, son décompte fait foi (il est mis à jour à chaque scan et à l'ouverture de l'app)
  if (etat.serveur) return etat.serveur.scansRestants;
  // Sans serveur (démonstration locale) : l'ancien forfait à durée, sinon rien de gratuit.
  const limite = estPremium(etat, maintenant) ? SCANS_PREMIUM : SCANS_GRATUITS;
  const utilises = etat.scans.jour === cleJour(maintenant) ? etat.scans.nombre : 0;
  return Math.max(0, limite - utilises);
}

export function repasDuJour(etat: Etat, jour: string): Repas[] {
  return etat.repas
    .filter((r) => r.jour === jour)
    .sort((a, b) => ordreCreneaux.indexOf(a.creneau) - ordreCreneaux.indexOf(b.creneau) || a.heure.localeCompare(b.heure));
}

export function nouvelId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ——— Données d'exemple (pour tester Bilan et Aujourd'hui) ———

function repasDemo(aujourdhui: Date): Repas[] {
  const menus: [Creneau, string, string, number][][] = [
    [['petitDej', '07:40', 'pain-omelette', 1], ['dejeuner', '13:10', 'riz-gras-poulet', 1], ['diner', '20:00', 'akassa-graine', 1]],
    [['petitDej', '08:00', 'haricots-gari', 1], ['dejeuner', '12:30', 'attieke-poisson', 1.2], ['diner', '19:45', 'igname-arachide', 1]],
    [['petitDej', '07:20', 'pain-omelette', 1], ['dejeuner', '13:00', 'pate-rouge-poisson', 1], ['diner', '20:10', 'spaghetti-oeuf', 1]],
    [['dejeuner', '12:50', 'riz-gras-poulet', 1.2], ['diner', '19:30', 'alloco-poisson', 1]],
    [['petitDej', '08:10', 'pain-omelette', 1], ['dejeuner', '13:20', 'pate-gombo', 1], ['diner', '20:30', 'attieke-poisson', 1]],
  ];
  const repas: Repas[] = [];
  // Les 13 jours précédents (aujourd'hui reste à remplir par l'utilisateur)
  for (let i = 13; i >= 1; i--) {
    const jour = cleJour(ajouterJours(aujourdhui, -i));
    const menu = menus[i % menus.length];
    for (const [creneau, h, platId, f] of menu) {
      const plat = trouverPlat(platId)!;
      repas.push({
        id: `demo-${jour}-${creneau}`,
        jour,
        heure: h,
        creneau,
        nom: plat.nom,
        lignes: plat.lignes.map((l) => ({ ...l, grammes: Math.round(l.grammes * f) })),
        huile: 'normal',
      });
    }
  }
  return repas;
}

export function maintenantHeure(): string {
  return heure(new Date());
}
