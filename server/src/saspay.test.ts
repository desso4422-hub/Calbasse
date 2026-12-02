import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { creerCheckout, ErreurSasPay, lireEvenement, montantSasPay, verifierCheckout, verifierPaiement, webhookValide, type ConfigSasPay } from './saspay.ts';

const config: ConfigSasPay = {
  cle: 'sk_test_exemple',
  urlApi: 'https://sandbox-api.saspay.me/api/v1',
  secretWebhook: 'secret-de-test',
  urlRetour: 'https://calbasse.expo.app/achat',
  devise: 'XOF',
  modeFrais: 'DEDUCTED',
};

/** Un faux SasPay : répond ce qu'on lui dit, et garde la dernière requête reçue. */
function faux(statut: number, corps: unknown) {
  const vues: { url: string; init: RequestInit }[] = [];
  const http = (async (url: string | URL | Request, init: RequestInit = {}) => {
    vues.push({ url: String(url), init });
    return new Response(JSON.stringify(corps), { status: statut, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { http, vues };
}

test('le montant part en chaîne décimale, jamais en nombre', () => {
  assert.equal(montantSasPay(600), '600.00');
  assert.equal(montantSasPay(1500), '1500.00');
});

test('créer un checkout renvoie la page à ouvrir et l’identifiant de session', async () => {
  const { http, vues } = faux(201, {
    success: true,
    data: { id: 'c9a17e2c', slug: 'kZ2v', checkout_url: 'https://pay.saspay.me/checkout/kZ2v', status: 'PENDING' },
    code: 201,
  });
  const r = await creerCheckout(config, { reference: 'ACH-1', montant: 600, description: '30 scans', email: 'a@b.com', nom: 'Awa Sossou' }, http);
  assert.deepEqual(r, { sessionId: 'c9a17e2c', url: 'https://pay.saspay.me/checkout/kZ2v' });

  const envoye = JSON.parse(String(vues[0].init.body));
  assert.equal(vues[0].url, 'https://sandbox-api.saspay.me/api/v1/checkout-sessions/');
  assert.equal(envoye.amount, '600.00', 'le montant doit être une chaîne décimale');
  assert.equal(envoye.currency, 'XOF');
  assert.equal(envoye.fee_charge_mode, 'DEDUCTED');
  assert.equal(envoye.metadata.reference, 'ACH-1', 'notre référence doit revenir dans le webhook');
  assert.match(String((vues[0].init.headers as Record<string, string>).Authorization), /^Bearer sk_test_/);
});

test('une erreur de SasPay garde son code, pour savoir s’il faut réessayer', async () => {
  const { http } = faux(422, { success: false, error: { message: 'Solde insuffisant.', code: 'insufficient_balance' }, code: 422 });
  await assert.rejects(
    () => creerCheckout(config, { reference: 'ACH-1', montant: 600, description: '30 scans', email: 'a@b.com', nom: 'Awa' }, http),
    (e: unknown) => e instanceof ErreurSasPay && e.statut === 422 && e.code === 'insufficient_balance',
  );
});

test('une réponse sans page de paiement est refusée plutôt que renvoyée vide', async () => {
  const { http } = faux(201, { success: true, data: { id: 'c9a17e2c', checkout_url: '' }, code: 201 });
  await assert.rejects(
    () => creerCheckout(config, { reference: 'ACH-1', montant: 600, description: '30 scans', email: 'a@b.com', nom: 'Awa' }, http),
    (e: unknown) => e instanceof ErreurSasPay && e.code === 'reponse_inattendue',
  );
});

test('le statut d’une session : seul SUCCESS vaut accepté', async () => {
  for (const [transaction, accepte, echoue] of [
    ['SUCCESS', true, false],
    ['PENDING', false, false],
    ['FAILED', false, true],
  ] as const) {
    const { http } = faux(200, { id: 'c9', status: 'PAID', transaction_id: 'tx-1', transaction_status: transaction });
    const r = await verifierCheckout(config, 'c9', http);
    assert.equal(r.accepte, accepte, transaction);
    assert.equal(r.echoue, echoue, transaction);
    assert.equal(r.transactionId, 'tx-1');
  }
});

test('une session expirée est un échec, même sans transaction', async () => {
  const { http } = faux(200, { id: 'c9', status: 'EXPIRED', transaction_id: null, transaction_status: null });
  const r = await verifierCheckout(config, 'c9', http);
  assert.equal(r.accepte, false);
  assert.equal(r.echoue, true);
});

test('vérifier un paiement rend le montant net, pas le montant demandé', async () => {
  const { http, vues } = faux(200, { success: true, data: { status: 'SUCCESS', net_amount: '585.00', currency: 'XOF' }, code: 200 });
  const r = await verifierPaiement(config, 'tx-1', http);
  assert.equal(r.accepte, true);
  assert.equal(r.net, 585);
  assert.equal(r.devise, 'XOF');
  assert.match(vues[0].url, /\/payments\/tx-1\/verify\/$/);
});

// ——— Webhook ———

const signer = (corps: string, horodatage: string, secret = config.secretWebhook) =>
  createHmac('sha256', secret).update(`${horodatage}.${corps}`).digest('hex');

test('un webhook correctement signé est accepté', async () => {
  const corps = '{"event":"transaction.success","data":{"id":"tx-1"}}';
  const t = '1764600000';
  assert.equal(await webhookValide(config.secretWebhook, corps, signer(corps, t), t, 1764600000_000), true);
});

test('la signature majuscule passe aussi : SasPay la donne en minuscules, on ne s’y fie pas', async () => {
  const corps = '{"event":"transaction.success"}';
  const t = '1764600000';
  assert.equal(await webhookValide(config.secretWebhook, corps, signer(corps, t).toUpperCase(), t, 1764600000_000), true);
});

test('un corps modifié d’un seul caractère est refusé', async () => {
  const corps = '{"event":"transaction.success","data":{"id":"tx-1"}}';
  const t = '1764600000';
  const signature = signer(corps, t);
  const falsifie = corps.replace('tx-1', 'tx-2');
  assert.equal(await webhookValide(config.secretWebhook, falsifie, signature, t, 1764600000_000), false);
});

test('un webhook de plus de cinq minutes est refusé, même bien signé', async () => {
  const corps = '{"event":"transaction.success"}';
  const t = '1764600000';
  const signature = signer(corps, t);
  assert.equal(await webhookValide(config.secretWebhook, corps, signature, t, (1764600000 + 301) * 1000), false);
  assert.equal(await webhookValide(config.secretWebhook, corps, signature, t, (1764600000 - 301) * 1000), false);
  assert.equal(await webhookValide(config.secretWebhook, corps, signature, t, (1764600000 + 299) * 1000), true);
});

test('rajeunir l’horodatage ne sert à rien : il est dans la signature', async () => {
  const corps = '{"event":"transaction.success"}';
  const signature = signer(corps, '1764600000');
  assert.equal(await webhookValide(config.secretWebhook, corps, signature, '1764600300', 1764600300_000), false);
});

test('une signature faite avec un autre secret est refusée', async () => {
  const corps = '{"event":"transaction.success"}';
  const t = '1764600000';
  assert.equal(await webhookValide(config.secretWebhook, corps, signer(corps, t, 'autre-secret'), t, 1764600000_000), false);
});

test('un en-tête manquant ou mal formé est refusé, sans lever d’erreur', async () => {
  const corps = '{"event":"transaction.success"}';
  const t = '1764600000';
  assert.equal(await webhookValide(config.secretWebhook, corps, null, t, 1764600000_000), false);
  assert.equal(await webhookValide(config.secretWebhook, corps, signer(corps, t), null, 1764600000_000), false);
  assert.equal(await webhookValide('', corps, signer(corps, t), t, 1764600000_000), false);
  assert.equal(await webhookValide(config.secretWebhook, corps, 'pas-de-l-hexa', t, 1764600000_000), false);
  assert.equal(await webhookValide(config.secretWebhook, corps, signer(corps, t), 'hier', 1764600000_000), false);
});

test('lire un événement : on retrouve notre référence et le montant net', () => {
  const e = lireEvenement(
    JSON.stringify({
      event: 'transaction.success',
      data: { id: 'tx-1', reference: 'TXN-2026-000456', net_amount: '585.00', currency: 'XOF', metadata: { reference: 'ACH-7' } },
    }),
  );
  assert.deepEqual(e, { type: 'transaction.success', reference: 'ACH-7', transactionId: 'tx-1', net: 585, devise: 'XOF' });
});

test('sans metadata, on retombe sur la référence de SasPay', () => {
  const e = lireEvenement(JSON.stringify({ event: 'transaction.failed', data: { id: 'tx-1', reference: 'TXN-9' } }));
  assert.equal(e?.reference, 'TXN-9');
});

test('un corps illisible ne fait pas tomber le serveur', () => {
  assert.equal(lireEvenement('pas du json'), null);
  assert.equal(lireEvenement('{}'), null);
});
