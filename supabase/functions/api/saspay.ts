// FICHIER GÉNÉRÉ : ne pas modifier ici.
// Source : server/src/saspay.ts. Pour le mettre à jour : npm run sync:supabase

/**
 * Paiement Mobile Money et carte via SasPay (checkout hébergé).
 *
 * On ne croit jamais ce qui revient du téléphone du client. Le retour de la page de paiement,
 * comme la notification reçue, ne sont que des signaux : le serveur redemande toujours le statut
 * à SasPay avec sa clé, et ne crédite des scans que sur un `SUCCESS` confirmé.
 *
 * Deux portes mènent au même contrôle :
 *   1. le webhook `transaction.success`, signé, qui arrive en quelques secondes ;
 *   2. l'app qui redemande le statut quand le client revient — filet quand le webhook se perd.
 *
 * Référence : https://docs.saspay.me/llms.txt (la spécification OpenAPI fait foi).
 */

export type ConfigSasPay = {
  /** sk_test_… en bac à sable, sk_live_… en vrai */
  cle: string;
  /** https://sandbox-api.saspay.me/api/v1 ou https://api.saspay.me/api/v1 */
  urlApi: string;
  /** Secret de signature du webhook, montré une seule fois à sa création */
  secretWebhook: string;
  /** Où renvoyer le client après un paiement réussi */
  urlRetour: string;
  /** XOF. Les lots sont en francs CFA. */
  devise: string;
  /** DEDUCTED : le client paie le prix affiché, les frais sortent de notre marge. */
  modeFrais: 'ADD_ON' | 'DEDUCTED';
};

export type ClientHttp = typeof fetch;

export class ErreurSasPay extends Error {
  readonly statut: number;
  readonly code: string;
  constructor(message: string, statut: number, code = 'autre') {
    super(message);
    this.statut = statut;
    this.code = code;
  }
}

/** L'enveloppe commune à toutes les réponses de SasPay : { success, data, code }. */
async function appeler(config: ConfigSasPay, chemin: string, init: RequestInit, http: ClientHttp): Promise<Record<string, unknown>> {
  let reponse: Response;
  try {
    reponse = await http(`${config.urlApi}${chemin}`, {
      ...init,
      headers: { Authorization: `Bearer ${config.cle}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
  } catch {
    throw new ErreurSasPay('SasPay est injoignable.', 0, 'reseau');
  }
  const brut = (await reponse.json().catch(() => ({}))) as Record<string, unknown>;
  if (reponse.status < 200 || reponse.status >= 300) {
    const e = brut.error as { message?: string; code?: string } | undefined;
    throw new ErreurSasPay(e?.message ?? `SasPay a refusé la demande (${reponse.status}).`, reponse.status, e?.code ?? 'autre');
  }
  // Certaines routes répondent directement, d'autres sous « data ».
  const d = brut.data;
  return (d && typeof d === 'object' ? d : brut) as Record<string, unknown>;
}

/**
 * Les montants partent en chaîne décimale : « 600.00 », jamais 600 ni un flottant.
 * Un lot coûte un nombre entier de francs, la conversion est donc exacte.
 */
export function montantSasPay(francs: number): string {
  return `${Math.round(francs)}.00`;
}

export type DemandeAchat = {
  /** Notre référence à nous, retrouvée telle quelle dans le webhook */
  reference: string;
  montant: number;
  description: string;
  email: string;
  nom: string;
};

export type Checkout = {
  /** L'identifiant SasPay de la session, pour redemander son statut */
  sessionId: string;
  /** La page à ouvrir pour que le client paie */
  url: string;
};

/** Crée la page de paiement. Rien n'est débité tant que le client n'a pas payé. */
export async function creerCheckout(config: ConfigSasPay, d: DemandeAchat, http: ClientHttp = fetch): Promise<Checkout> {
  const data = await appeler(
    config,
    '/checkout-sessions/',
    {
      method: 'POST',
      body: JSON.stringify({
        amount: montantSasPay(d.montant),
        currency: config.devise,
        description: d.description,
        customer_email: d.email,
        customer_name: d.nom,
        return_url: config.urlRetour,
        fee_charge_mode: config.modeFrais,
        metadata: { reference: d.reference },
      }),
    },
    http,
  );
  const url = typeof data.checkout_url === 'string' ? data.checkout_url : '';
  const sessionId = typeof data.id === 'string' ? data.id : '';
  if (!url || !sessionId) throw new ErreurSasPay('SasPay n’a pas renvoyé de page de paiement.', 502, 'reponse_inattendue');
  return { sessionId, url };
}

export type StatutAchat = {
  /** Payé et confirmé : c'est la seule porte vers le crédit des scans. */
  accepte: boolean;
  /** Terminé sans paiement : refusé, annulé, expiré. Inutile d'attendre. */
  echoue: boolean;
  /** Ce que SasPay nous reverse vraiment, frais déduits. Pour la comptabilité. */
  net: number | null;
  devise: string | null;
  transactionId: string | null;
  brut: unknown;
};

function lireStatut(valeur: unknown): string {
  return typeof valeur === 'string' ? valeur.toUpperCase() : '';
}

/**
 * Demande à SasPay où en est la session. Cette route revérifie toujours l'état réel côté
 * opérateur : elle ne se contente pas d'un statut mémorisé.
 */
export async function verifierCheckout(config: ConfigSasPay, sessionId: string, http: ClientHttp = fetch): Promise<StatutAchat> {
  const data = await appeler(config, `/checkout-sessions/${encodeURIComponent(sessionId)}/status/`, { method: 'GET' }, http);
  const session = lireStatut(data.status);
  const transaction = lireStatut(data.transaction_status);
  return {
    accepte: transaction === 'SUCCESS',
    // Une session expirée ou annulée ne mènera jamais à un paiement, même sans transaction.
    echoue: transaction === 'FAILED' || transaction === 'CANCELLED' || (!transaction && (session === 'EXPIRED' || session === 'CANCELLED')),
    net: null,
    devise: null,
    transactionId: typeof data.transaction_id === 'string' ? data.transaction_id : null,
    brut: data,
  };
}

/** Le détail d'un paiement : montant net reçu et devise, pour contrôler ce qu'on a vraiment encaissé. */
export async function verifierPaiement(config: ConfigSasPay, paiementId: string, http: ClientHttp = fetch): Promise<StatutAchat> {
  const data = await appeler(config, `/payments/${encodeURIComponent(paiementId)}/verify/`, { method: 'GET' }, http);
  const statut = lireStatut(data.status);
  const net = data.net_amount;
  return {
    accepte: statut === 'SUCCESS',
    echoue: statut === 'FAILED' || statut === 'CANCELLED',
    net: typeof net === 'string' || typeof net === 'number' ? Number(net) : null,
    devise: typeof data.currency === 'string' ? data.currency : null,
    transactionId: paiementId,
    brut: data,
  };
}

// ——— Webhook ———

/** Cinq minutes : au-delà, un webhook intercepté serait rejouable sans fin. */
export const TOLERANCE_SECONDES = 300;

function hexVersOctets(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Comparaison à temps constant : une comparaison ordinaire laisse deviner la signature attendue. */
function memeSignature(a: string, b: string): boolean {
  const x = hexVersOctets(a);
  const y = hexVersOctets(b);
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/**
 * Vérifie qu'un webhook vient bien de SasPay.
 *
 * `corps` est le texte reçu, tel quel : jamais un objet re-sérialisé. L'ordre des clés ou
 * l'écriture des nombres changeraient, et la signature ne correspondrait plus.
 */
export async function webhookValide(
  secret: string,
  corps: string,
  signature: string | null,
  horodatage: string | null,
  maintenant: number = Date.now(),
): Promise<boolean> {
  if (!secret || !signature || !horodatage) return false;
  const t = Number(horodatage);
  if (!Number.isFinite(t)) return false;
  if (Math.abs(Math.floor(maintenant / 1000) - t) > TOLERANCE_SECONDES) return false;

  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sceau = await crypto.subtle.sign('HMAC', cle, new TextEncoder().encode(`${horodatage}.${corps}`));
  const attendue = Array.from(new Uint8Array(sceau))
    .map((o) => o.toString(16).padStart(2, '0'))
    .join('');
  return memeSignature(signature.trim().toLowerCase(), attendue);
}

export type EvenementWebhook = {
  type: string;
  /** Notre référence, replacée dans metadata à la création du checkout */
  reference: string | null;
  transactionId: string | null;
  net: number | null;
  devise: string | null;
};

/** Extrait ce qui nous sert d'un corps de webhook déjà vérifié. */
export function lireEvenement(corps: string): EvenementWebhook | null {
  let brut: Record<string, unknown>;
  try {
    brut = JSON.parse(corps) as Record<string, unknown>;
  } catch {
    return null;
  }
  const type = typeof brut.event === 'string' ? brut.event : '';
  if (!type) return null;
  const d = (brut.data && typeof brut.data === 'object' ? brut.data : {}) as Record<string, unknown>;
  const meta = (d.metadata && typeof d.metadata === 'object' ? d.metadata : {}) as Record<string, unknown>;
  const net = d.net_amount;
  return {
    type,
    reference: typeof meta.reference === 'string' ? meta.reference : typeof d.reference === 'string' ? d.reference : null,
    transactionId: typeof d.id === 'string' ? d.id : null,
    net: typeof net === 'string' || typeof net === 'number' ? Number(net) : null,
    devise: typeof d.currency === 'string' ? d.currency : null,
  };
}
