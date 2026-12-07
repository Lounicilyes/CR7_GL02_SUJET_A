'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Creneau } = require('../src/Creneau');
const { lireFichierPla } = require('../src/PlaParser');
const { detecterConflits } = require('../src/conflits');
const { charger } = require('../src/depot');
const { planning } = require('../fixtures/outils');

const DATA = path.join(__dirname, '..', 'data');
const DOM = '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint';
const DOM2 = '### V. Val -- 32, rue Bel, 99120 Yers';
const INT = '### C. Gross -- Infirmière';
const ALBERTI = 'M. Alberti (55 bis, rue Pinel, 99117 Tiloint)';

// ---------- Créneau ----------
test('S11 : 48 créneaux de 30 minutes par jour, couvrant les 24 heures', () => {
  assert.strictEqual(Creneau.heure(0), '00h00');
  assert.strictEqual(Creneau.heure(13), '06h30');
  assert.strictEqual(Creneau.heure(47), '23h30');
  assert.ok(new Creneau(0, 13, 'vide').estVide());
  assert.throws(() => new Creneau(7, 0, 'x'), RangeError);
  assert.throws(() => new Creneau(0, 48, 'x'), RangeError);
  assert.strictEqual(Creneau.heure(48), '24h00');
});

// ---------- interventions ----------
test('des créneaux consécutifs identiques forment une seule intervention', () => {
  const p = lireFichierPla(path.join(DATA, 'planningDom/S20_Dom_Alberti.pla'));
  const menage = p.interventions().filter(iv => iv.contenu === 'Ménage (A. Marie)');
  assert.deepStrictEqual(menage.map(iv => [iv.jour, iv.debut, iv.fin]), [[4, 17, 21], [6, 25, 27]]);
});

// ---------- conflits ----------
test('aucun conflit dans le jeu de données Adom', () => {
  const { plannings } = charger([DATA]);
  assert.deepStrictEqual(detecterConflits(plannings), []);
});

test('double réservation d\'un intervenant chez deux bénéficiaires', () => {
  const d1 = planning('S20_Dom_Alberti.pla', DOM, [[13, 0, 'Infirmière (C. Gross)'], [14, 0, 'Infirmière (C. Gross)']]);
  const d2 = planning('S20_Dom_Val.pla', DOM2, [[14, 0, 'Infirmière (C. Gross)']]);
  const conflits = detecterConflits([d1, d2]);
  assert.strictEqual(conflits.length, 1);
  assert.strictEqual(conflits[0].type, 'double réservation');
  assert.deepStrictEqual([conflits[0].jour, conflits[0].debut, conflits[0].fin], [0, 14, 15]);
});

test('pas de conflit entre plannings de semaines différentes', () => {
  const d1 = planning('S20_Dom_Alberti.pla', DOM, [[14, 0, 'Infirmière (C. Gross)']]);
  const d2 = planning('S21_52_Dom_Val.pla', DOM2, [[14, 0, 'Infirmière (C. Gross)']]);
  assert.deepStrictEqual(detecterConflits([d1, d2]), []);
});

test('incohérence entre planning du domicile et planning de l\'intervenant (regroupée)', () => {
  const d = planning('S20_Dom_Alberti.pla', DOM, [[13, 0, 'Infirmière (C. Gross)'], [14, 0, 'Infirmière (C. Gross)']]);
  const i = planning('S20_Int_Gross.pla', INT, [[20, 2, ALBERTI]]);
  const conflits = detecterConflits([d, i]);
  assert.strictEqual(conflits.length, 2);
  const [premier, second] = conflits;
  assert.deepStrictEqual([premier.jour, premier.debut, premier.fin], [0, 13, 15]); // 06h30-07h30 regroupé
  assert.match(premier.message, /planning de C\. Gross est vide/);
  assert.deepStrictEqual([second.jour, second.debut], [2, 20]);
  assert.match(second.message, /prévu\(e\) chez M\. Alberti/);
});

test('les noms sont comparés sans tenir compte des points ni des accents', () => {
  const d = planning('S20_Dom_Val.pla', DOM2, [[10, 1, 'Infirmière (C Gross)']]);
  const i = planning('S20_Int_Gross.pla', INT, [[10, 1, 'V Val (32, rue Bel, 99120 Yers)']]);
  assert.deepStrictEqual(detecterConflits([d, i]), []);
});

