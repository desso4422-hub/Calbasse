#!/usr/bin/env node
/**
 * Contrôle un projet Supabase en ligne, avec les seules informations PUBLIQUES (adresse et clé « publishable »).
 * Aucun jeton d'accès n'est nécessaire.
 *
 *   node scripts/verifier-projet.mjs https://abcdefgh.supabase.co sb_publishable_xxx
 *
 * Depuis la fin de l'inscription anonyme, il ne peut plus ouvrir de compte de test (il faudrait relever une
 * boîte aux lettres) : le vrai scan se contrôle depuis l'app.
 */

const [url, cle, photo] = process.argv.slice(2);
if (!url || !cle) {
  console.error('Usage : node scripts/verifier-projet.mjs <adresse du projet> <clé publishable> [photo.jpg]');
  process.exit(2);
}
const base = url.replace(/\/+$/, '');
const api = `${base}/functions/v1/api`;
let echecs = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const ko = (m, aide) => { echecs++; console.log(`  ✗ ${m}${aide ? `\n      → ${aide}` : ''}`); };
const appel = async (methode, chemin, jeton, corps) => {
  try {
    const r = await fetch(`${api}${chemin}`, { method: methode, headers: { 'Content-Type': 'application/json', apikey: cle, ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: corps === undefined ? undefined : JSON.stringify(corps) });
    return { statut: r.status, corps: await r.json().catch(() => null) };
  } catch (e) {
    return { statut: 0, corps: { erreur: String(e.message ?? e) } };
  }
};

console.log(`\nContrôle de ${base}\n`);

// 1. La fonction répond
const sante = await appel('GET', '/sante');
if (sante.statut === 200 && sante.corps?.ok) {
  ok('La fonction « api » répond');
  const t = sante.corps.tarifs;
  sante.corps.scansGratuits === 0 ? ok('Aucun scan gratuit par jour (c’est voulu)') : ko(`SCANS_GRATUITS vaut ${sante.corps.scansGratuits}, 0 attendu`, 'Mets le secret SCANS_GRATUITS à 0 (ou supprime-le), puis redéploie la fonction');
  sante.corps.scansOfferts > 0 ? ok(`${sante.corps.scansOfferts} scans offerts à l’ouverture du compte`) : ko('Aucun scan offert à l’ouverture du compte', 'Vérifie le secret SCANS_BIENVENUE (ou supprime-le pour la valeur par défaut)');
  t?.mensuel?.montant === 1500 && t?.annuel?.montant === 12000 ? ok('Prix : 1 500 FCFA par mois, 12 000 par an') : ko(`Prix inattendus : ${t?.mensuel?.montant} / ${t?.annuel?.montant}`, 'Vérifie les secrets PRIX_MENSUEL et PRIX_ANNUEL');
  console.log(`  · Paiement en ligne (CinetPay) : ${sante.corps.paiement ? 'configuré' : 'non configuré (les codes d’activation fonctionnent)'}`);
} else {
  ko(`La fonction « api » ne répond pas (statut ${sante.statut}) : ${JSON.stringify(sante.corps)}`, sante.statut === 404 ? 'La fonction n’existe pas, ou elle ne s’appelle pas exactement « api »' : sante.statut === 401 ? 'Désactive « Verify JWT » dans les réglages de la fonction' : 'Regarde les journaux : Edge Functions → api → Logs');
  console.log(`\n${echecs} problème(s). Les autres contrôles sont impossibles tant que la fonction ne répond pas.\n`);
  process.exit(1);
}

// 2. Un compte de contrôle
// L'inscription se fait par e-mail : impossible à automatiser ici (il faudrait relever une boîte aux lettres).
// Si les comptes anonymes sont encore ouverts, on s'en sert pour contrôler la base ; sinon on le dit et on
// passe aux contrôles qui n'ont pas besoin de compte.
let jeton = null;
let anonymesOuverts = false;
try {
  const r = await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cle }, body: JSON.stringify({ data: {} }) });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.access_token) {
    jeton = j.access_token;
    anonymesOuverts = true;
    ko('« Allow anonymous sign-ins » est encore activé', 'Désactive-le dans Authentication → Sign In / Providers : l’inscription doit passer par l’e-mail');
  } else if (r.status === 401 || r.status === 403) {
    ko(`Clé publique refusée (${r.status})`, 'Reprends la clé dans Project Settings → API Keys');
  } else {
    ok('Les comptes anonymes sont bien fermés');
  }
} catch (e) { ko(`Connexion impossible : ${e.message}`); }
if (!jeton && !anonymesOuverts) {
  (await appel('GET', '/compte')).statut === 401 ? ok('Sans connexion, l’accès est refusé') : ko('Un accès sans connexion n’est pas refusé');
  console.log('  · Les contrôles qui demandent un compte sont sautés : l’inscription passe par un code reçu par e-mail.');
}

if (jeton) {
  // 3. Compte, accès protégé, base de données
  const compte = await appel('GET', '/compte', jeton);
  compte.statut === 200 && compte.corps?.limite === 0 && compte.corps?.scansRestants === 0
    ? ok('La base de données répond : compte sans e-mail, aucun scan')
    : ko(`Lecture du compte : statut ${compte.statut} ${JSON.stringify(compte.corps)}`, compte.statut === 500 ? 'La base n’est probablement pas installée : colle le fichier 1-base-de-donnees.sql dans SQL Editor' : undefined);
  (await appel('GET', '/compte')).statut === 401 ? ok('Sans connexion, l’accès est refusé') : ko('Un accès sans connexion n’est pas refusé');
  // Tout est refusé tant que le compte n'a pas d'e-mail
  const sauv = await appel('GET', '/sauvegarde', jeton);
  sauv.statut === 403 && sauv.corps?.code === 'sans_email'
    ? ok('Un compte sans e-mail ne peut rien faire')
    : ko(`Sauvegarde : statut ${sauv.statut} ${JSON.stringify(sauv.corps)}`, sauv.statut === 404 || sauv.statut === 400 || sauv.statut === 500 ? 'Colle le fichier 2-sauvegarde-des-donnees.sql dans SQL Editor, puis redéploie la fonction avec le fichier N-fonction-api.ts (le dernier numéro)' : undefined);

  // 4. Le scan ne se contrôle plus ici : il demande un compte avec e-mail, donc un code reçu par e-mail.
  if (photo) console.log('  · Le scan réel ne peut plus être contrôlé ici : il faut un compte ouvert avec un e-mail. Fais-le depuis l’app.');

  // 5. Nettoyage
  const suppr = await appel('DELETE', '/compte', jeton);
  suppr.statut === 200 ? ok('Compte de test supprimé (la suppression de compte fonctionne)') : ko(`Suppression du compte de test : statut ${suppr.statut} ${JSON.stringify(suppr.corps)}`);
}

console.log(echecs ? `\n✗ ${echecs} problème(s) à corriger.\n` : '\n✓ Tout est en ordre : ton projet est prêt.\n');
process.exit(echecs ? 1 : 0);
