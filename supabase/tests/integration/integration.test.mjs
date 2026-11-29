/**
 * Test d'intégration : la VRAIE fonction « api » (Deno) contre une VRAIE base PostgreSQL (la vraie migration),
 * avec un faux Supabase pour l'authentification et un faux RodiumAI. Il rejoue le parcours complet d'un client :
 * 1 scan gratuit, quota, code d'activation, 10 scans, correction, signalement, suppression du compte.
 *
 * Il faut : PostgreSQL local accessible à l'utilisateur « postgres » en confiance (voir scripts/tester-base.sh),
 * et Deno (variable DENO_BIN, ou « deno » dans le PATH). Sans Deno, le test est ignoré.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { demarrerFauxSupabase } from './mock-supabase.mjs';

const DENO = process.env.DENO_BIN ?? 'deno';
const RACINE = new URL('../../../', import.meta.url).pathname;
const aDeno = (() => { try { execFileSync(DENO, ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } })();
const psql = (base, ...args) => execFileSync('psql', ['-U', 'postgres', '-h', '/var/run/postgresql', '-X', '-q', '-v', 'ON_ERROR_STOP=1', ...(base ? ['-d', base] : []), ...args], { encoding: 'utf8' });

const REPAS = {
  estUnRepas: true,
  nomDuPlat: 'Garba',
  confianceGlobale: 'haute',
  remarque: '',
  composants: [
    { alimentId: 'attieke', grammes: 250, confiance: 'haute', alternatives: [], description: '' },
    { alimentId: 'thon-frit', grammes: 120, confiance: 'moyenne', alternatives: ['poisson-frit'], description: '' },
  ],
};
const PORT_API = 18787;

test('parcours complet d’un client : gratuit, quota, code, forfait, correction, suppression', { skip: !aDeno && 'Deno absent', timeout: 180_000 }, async (t) => {
  const base = `calbasse_integration_${process.pid}`;
  psql(null, '-c', `create database ${base}`);
  const dossier = `${RACINE}supabase/`;
  psql(base, '-f', `${dossier}tests/stub_supabase.sql`);
  for (const f of readdirSync(`${dossier}migrations`).sort()) psql(base, '-f', `${dossier}migrations/${f}`);

  const faux = await demarrerFauxSupabase({ base, reponseModele: REPAS });
  // FONCTION_FICHIER permet de rejouer le même parcours avec le fichier unique de supabase/installation/
  const api = spawn(DENO, ['run', '-A', '--no-lock', '--node-modules-dir=none', process.env.FONCTION_FICHIER ?? `${dossier}functions/api/index.ts`], {
    env: {
      ...process.env,
      DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${PORT_API}`,
      SUPABASE_URL: `http://127.0.0.1:${faux.port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'cle-de-service-de-test',
      RODIUMAI_API_KEY: 'rd_sk_test',
      RODIUMAI_BASE_URL: `http://127.0.0.1:${faux.port}/rodium/v1`,
      SCANS_GRATUITS: '1',
      SCANS_PREMIUM: '10',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let journal = '';
  api.stdout.on('data', (d) => (journal += d));
  api.stderr.on('data', (d) => (journal += d));
  t.after(() => {
    api.kill();
    faux.fermer();
    try { psql(null, '-c', `drop database ${base} with (force)`); } catch { /* ignoré */ }
  });

  // Attend que la fonction réponde
  const url = `http://127.0.0.1:${PORT_API}`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${url}/sante`)).ok) break; } catch { /* pas encore prête */ }
    await new Promise((r) => setTimeout(r, 300));
    if (i === 99) assert.fail(`la fonction ne démarre pas :\n${journal}`);
  }

  const appel = async (methode, chemin, jeton, corps) => {
    const r = await fetch(`${url}${chemin}`, { method: methode, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: corps === undefined ? undefined : JSON.stringify(corps) });
    return { statut: r.status, corps: await r.json().catch(() => null) };
  };
  const photo = (cle) => ({ cle, image: 'QUJD', typeImage: 'image/jpeg', indice: 'garba' });

  const sante = await appel('GET', '/sante');
  assert.equal(sante.corps.scansGratuits, 1);
  assert.equal(sante.corps.scansOfferts, 20);
  assert.deepEqual(sante.corps.lots, [{ scans: 30, prix: 600 }, { scans: 100, prix: 1500 }, { scans: 300, prix: 3500 }]);
  assert.equal(sante.corps.paiement, false);

  // Connexion anonyme (faux Supabase), puis on utilise la fonction comme le ferait l'app
  const inscription = await (await fetch(`http://127.0.0.1:${faux.port}/auth/v1/signup`, { method: 'POST', body: '{}' })).json();
  const jeton = inscription.access_token;
  const id = inscription.user.id;

  assert.equal((await appel('GET', '/compte')).statut, 401, 'sans jeton');
  assert.equal((await appel('GET', '/compte', 'tok-inconnu')).statut, 401, 'jeton inconnu');
  const compte0 = (await appel('GET', '/compte', jeton)).corps;
  assert.equal(compte0.scansRestants, 1, 'un scan gratuit par jour');
  assert.equal(compte0.solde, 0, 'rien d’acheté');
  assert.equal(compte0.offerts, 0, 'pas de lot sans e-mail');

  await t.test('1 scan gratuit : reconnu, enregistré, puis quota', async () => {
    const r = await appel('POST', '/scan', jeton, photo('essai-photo-0001'));
    assert.equal(r.statut, 200, JSON.stringify(r.corps) + journal);
    assert.equal(r.corps.nom, 'Garba');
    assert.deepEqual(r.corps.lignes.map((l) => l.alimentId), ['attieke', 'thon-frit']);
    assert.equal(r.corps.compte.scansRestants, 0);
    assert.equal(r.corps.compte.solde, 0);
    assert.equal(faux.sql(`select statut from public.scans where user_id = '${id}'`), 'ok');
    assert.equal(JSON.parse(faux.sql(`select usage from public.scans where user_id = '${id}'`)).cost_rodi, 2.4, 'le coût est gardé');

    const renvoi = await appel('POST', '/scan', jeton, photo('essai-photo-0001'));
    assert.equal(renvoi.statut, 200);
    assert.equal(renvoi.corps.scanId, r.corps.scanId, 'même photo : même résultat, sans recompte');
    assert.equal(faux.sql(`select count(*) from public.scans where user_id = '${id}'`), '1');

    const quota = await appel('POST', '/scan', jeton, photo('essai-photo-0002'));
    assert.equal(quota.statut, 402);
    assert.equal(quota.corps.code, 'quota');
    assert.equal(quota.corps.limite, 1);
  });

  await t.test('un lot acheté redonne des scans, sans date limite', async () => {
    const code = faux.sql(`select creer_codes_scans(5, 1, 'test intégration')`);
    assert.match(code, /^CAL-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    assert.equal((await appel('POST', '/codes', jeton, { code: 'CAL-0000-0000-0000' })).corps.code, 'invalide');
    const ok = await appel('POST', '/codes', jeton, { code: code.toLowerCase() });
    assert.equal(ok.statut, 200, JSON.stringify(ok.corps));
    assert.equal(ok.corps.scans, 5, 'le lot acheté');
    assert.equal(ok.corps.compte.solde, 5);
    assert.equal(ok.corps.compte.scansRestants, 5, 'le gratuit du jour est déjà consommé');
    const autre = await (await fetch(`http://127.0.0.1:${faux.port}/auth/v1/signup`, { method: 'POST', body: '{}' })).json();
    assert.equal((await appel('POST', '/codes', autre.access_token, { code })).statut, 409, 'un code ne sert qu’une fois');
  });

  await t.test('les scans du lot se consomment un par un, puis c’est fini', async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await appel('POST', '/scan', jeton, photo(`lot-photo-${String(i).padStart(4, '0')}`));
      assert.equal(r.statut, 200, `scan ${i} : ${JSON.stringify(r.corps)}`);
      faux.sql(`update public.scans set cree_le = cree_le - interval '2 minutes' where user_id = '${id}'`);
    }
    assert.equal(faux.sql(`select solde from public.credits where user_id = '${id}'`), '0', 'solde épuisé');
    const fini = await appel('POST', '/scan', jeton, photo('lot-photo-0006'));
    assert.equal(fini.statut, 402);
    assert.equal(fini.corps.code, 'quota');
    assert.equal(fini.corps.solde, 0);
  });

  await t.test('le lot de bienvenue arrive une fois, quand le compte a un e-mail', async () => {
    faux.emails.set(id, 'awa@example.com');
    faux.sql(`update auth.users set email = 'awa@example.com' where id = '${id}'`);
    const r = await appel('GET', '/compte', jeton);
    assert.equal(r.corps.offerts, 20, 'vingt scans offerts');
    assert.equal(r.corps.solde, 20);
    assert.equal((await appel('GET', '/compte', jeton)).corps.offerts, 0, 'une seule fois');
    assert.equal(faux.sql(`select count(*) from public.bienvenues`), '1', 'l’empreinte de l’adresse est gardée');
  });

  await t.test('correction et signalement enregistrés ; pas ceux des autres', async () => {
    const scanId = faux.sql(`select id from public.scans where user_id = '${id}' and cle = 'essai-photo-0001'`);
    const c = await appel('POST', '/corrections', jeton, { scanId, proposees: [{ alimentId: 'thon-frit', grammes: 120 }], finales: [{ alimentId: 'poisson-frit', grammes: 120 }] });
    assert.equal(c.statut, 200, JSON.stringify(c.corps) + '\n' + journal);
    assert.equal(JSON.parse(faux.sql(`select finales from public.corrections where scan_id = '${scanId}'`))[0].alimentId, 'poisson-frit');
    // Une 2e correction du même scan remplace la première
    await appel('POST', '/corrections', jeton, { scanId, proposees: [], finales: [{ alimentId: 'foufou', grammes: 100 }] });
    assert.equal(faux.sql(`select count(*) from public.corrections where scan_id = '${scanId}'`), '1');
    const intrus = await (await fetch(`http://127.0.0.1:${faux.port}/auth/v1/signup`, { method: 'POST', body: '{}' })).json();
    assert.equal((await appel('POST', '/corrections', intrus.access_token, { scanId, proposees: [], finales: [] })).statut, 404, 'le scan d’un autre');

    const s = await appel('POST', '/signalements', jeton, { jour: '2026-11-24', alimentId: 'thon-frit', repasNom: 'Garba' });
    assert.equal(s.statut, 200, JSON.stringify(s.corps) + '\n' + journal);
    await appel('POST', '/signalements', jeton, { jour: '2026-11-24', alimentId: 'thon-frit', repasNom: 'Garba' });
    assert.equal(faux.sql(`select count(*) from public.signalements where user_id = '${id}'`), '1', 'même signalement le même jour : une seule fois');
  });

  await t.test('sauvegarde en ligne : écriture, relecture, conflit', async () => {
    assert.deepEqual((await appel('GET', '/sauvegarde', jeton)).corps, { revision: 0, donnees: null, misAJour: null });
    const w1 = await appel('PUT', '/sauvegarde', jeton, { donnees: { profil: { prenom: 'Awa' }, repas: [{ id: 'r1' }] }, base: 0 });
    assert.equal(w1.statut, 200, JSON.stringify(w1.corps) + journal);
    assert.deepEqual(w1.corps, { revision: 1 });
    const relu = (await appel('GET', '/sauvegarde', jeton)).corps;
    assert.equal(relu.revision, 1);
    assert.equal(relu.donnees.profil.prenom, 'Awa');
    assert.ok(relu.misAJour);
    const conflit = await appel('PUT', '/sauvegarde', jeton, { donnees: { repas: [] }, base: 0 });
    assert.equal(conflit.statut, 409);
    assert.equal(conflit.corps.revision, 1);
    assert.equal((await appel('PUT', '/sauvegarde', jeton, { donnees: { repas: [] }, base: 1 })).corps.revision, 2);
  });

  await t.test('suppression du compte : tout part avec lui, y compris le forfait', async () => {
    assert.equal(faux.sql(`select count(*) from public.credits where user_id = '${id}'`), '1');
    const r = await appel('DELETE', '/compte', jeton);
    assert.equal(r.statut, 200, JSON.stringify(r.corps) + '\n' + journal);
    for (const table of ['scans', 'corrections', 'signalements', 'abonnements', 'sauvegardes', 'credits', 'credits_mouvements']) {
      assert.equal(faux.sql(`select count(*) from public.${table} where user_id = '${id}'`), '0', table);
    }
    assert.equal((await appel('GET', '/compte', jeton)).statut, 401, 'le jeton ne marche plus');
  });
});
