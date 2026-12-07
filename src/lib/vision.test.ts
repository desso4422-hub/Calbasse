/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corpsRodium, lireJson, normaliser, texteSysteme, validerReponse, type ReponseModele } from './vision.ts';
import { alimentDeLigne, ID_ESTIME } from './plats.ts';
import { arrondirNutriments, nutrimentsLigne } from './nutrition.ts';

const repas: ReponseModele = {
  estUnRepas: true,
  nomDuPlat: 'Attiéké poisson',
  confianceGlobale: 'haute',
  composants: [
    { alimentId: 'attieke', grammes: 212, confiance: 'haute', alternatives: ['attieke', 'couscous-mil'], description: '' },
    { alimentId: 'poisson-braise', grammes: 98, confiance: 'moyenne', alternatives: [], description: '' },
  ],
  remarque: ' Bien équilibré. ',
};

test('la réponse est nettoyée : grammes arrondis, alternatives sans doublon ni soi-même', () => {
  const r = normaliser(repas);
  assert.equal(r.nom, 'Attiéké poisson');
  assert.equal(r.remarque, 'Bien équilibré.');
  assert.deepEqual(r.lignes[0], { alimentId: 'attieke', grammes: 210, confiance: 'haute', alternatives: ['couscous-mil'] });
  assert.equal(r.lignes[1].grammes, 100);
});

test('les lignes répétées sont fusionnées et les inconnus mis à part', () => {
  const r = normaliser({
    ...repas,
    composants: [
      { alimentId: 'riz-blanc', grammes: 100, confiance: 'haute', alternatives: [], description: '' },
      { alimentId: 'riz-blanc', grammes: 50, confiance: 'haute', alternatives: [], description: '' },
      { alimentId: 'inconnu', grammes: 40, confiance: 'basse', alternatives: [], description: 'Beignet rond' },
    ],
  });
  assert.equal(r.lignes.length, 1);
  assert.equal(r.lignes[0].grammes, 150);
  assert.deepEqual(r.inconnus, [{ description: 'Beignet rond', grammes: 40 }]);
});

test('un aliment inventé par le modèle est refusé', () => {
  assert.equal(validerReponse({ ...repas, composants: [{ ...repas.composants[0], alimentId: 'pizza-4-fromages' }] }), null);
  assert.equal(validerReponse('bonjour'), null);
  assert.equal(validerReponse({ estUnRepas: true }), null);
});

test('une alternative inconnue est écartée sans jeter la réponse', () => {
  const r = validerReponse({ ...repas, composants: [{ ...repas.composants[0], alternatives: ['couscous-mil', 'aliment-qui-nexiste-pas'] }] });
  assert.deepEqual(r?.composants[0].alternatives, ['couscous-mil']);
});

test('le JSON entouré de ``` est lu quand même', () => {
  assert.deepEqual(lireJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(lireJson('pas du json'), undefined);
});

test('la requête RodiumAI porte la photo, les consignes et le format attendu', () => {
  const corps = corpsRodium({ systeme: texteSysteme(), texte: 'Indice', image: 'QUJD', typeImage: 'image/jpeg', modele: 'google/gemini-3.1-flash-lite', avecSchema: true }) as any;
  assert.equal(corps.model, 'google/gemini-3.1-flash-lite');
  assert.match(corps.messages[0].content, /Calbasse/);
  assert.match(corps.messages[0].content, /attieke/);
  assert.equal(corps.messages[1].content[0].image_url.url, 'data:image/jpeg;base64,QUJD');
  assert.equal(corps.response_format.type, 'json_schema');

  const sans = corpsRodium({ systeme: 's', texte: 'Indice', image: 'QUJD', typeImage: 'image/jpeg', modele: 'm', avecSchema: false }) as any;
  assert.equal(sans.response_format.type, 'json_object');
  assert.match(sans.messages[1].content[2].text, /schéma/);
});

test('un aliment hors base devient une ligne estimée, chiffrée et marquée', () => {
  const r = normaliser(
    validerReponse({
      ...repas,
      composants: [
        { alimentId: 'inconnu', grammes: 123, confiance: 'moyenne', alternatives: [], description: 'part de pizza', nomEstime: 'pizza quatre fromages', kcal100: 280, prot100: 12.34, gluc100: 30, lip100: 12 },
        { alimentId: 'inconnu', grammes: 40, confiance: 'basse', alternatives: [], description: 'sauce inconnue', nomEstime: '', kcal100: 0, prot100: 0, gluc100: 0, lip100: 0 },
      ],
    })!,
  );
  assert.deepEqual(r.lignes, [
    { alimentId: 'estime', grammes: 125, confiance: 'moyenne', alternatives: [], estime: { nom: 'Pizza quatre fromages', kcal: 280, prot: 12.3, gluc: 30, lip: 12 } },
  ]);
  // Sans calories, pas d'estimation : l'utilisateur choisit lui-même.
  assert.deepEqual(r.inconnus, [{ description: 'sauce inconnue', grammes: 40 }]);
});

test('les valeurs aberrantes du modèle sont bornées', () => {
  const r = normaliser(
    validerReponse({
      ...repas,
      composants: [{ alimentId: 'inconnu', grammes: 100, confiance: 'basse', alternatives: [], description: 'x', nomEstime: 'truc', kcal100: 99999, prot100: -5, gluc100: 'oui', lip100: null }],
    })!,
  );
  assert.deepEqual(r.lignes[0].estime, { nom: 'Truc', kcal: 900, prot: 0, gluc: 0, lip: 0 });
});

test('une ligne estimée porte ses propres calories', () => {
  const ligne = { alimentId: ID_ESTIME, grammes: 200, estime: { nom: 'Pizza', kcal: 280, prot: 12, gluc: 30, lip: 12 } };
  assert.deepEqual(arrondirNutriments(nutrimentsLigne(ligne)), { kcal: 560, prot: 24, gluc: 60, lip: 24 });
  assert.equal(alimentDeLigne(ligne).nom, 'Pizza');
});
