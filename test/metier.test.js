'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Creneau } = require('../src/Creneau');
const { lireFichierPla } = require('../src/PlaParser');
const { detecterConflits } = require('../src/conflits');
const { calculerStatistiques, specVegaLite, joursDeLaPeriode } = require('../src/statistiques');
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

// ---------- statistiques ----------
test('statistiques d\'un domicile sur une semaine', () => {
  const { plannings } = charger([DATA]);
  const st = calculerStatistiques(plannings, 'M. Alberti', { semaine: 20 });
  assert.strictEqual(st.total, 19);
  assert.deepStrictEqual(st.parSemaine, [{ semaine: 20, interventions: 19 }]);
  const lundi = st.parJour.find(d => d.libelle === 'lundi');
  assert.strictEqual(lundi.personnes, 4); // C. Gross, M. Champs, Sodoxa, J. Derenne
  assert.strictEqual(lundi.interventions, 5);
  assert.deepStrictEqual(st.parDomicile, [{ domicile: 'M. Alberti', interventions: 19 }]);
});

test('statistiques : messages d\'erreur du cahier des charges', () => {
  const { plannings } = charger([DATA]);
  assert.throws(() => calculerStatistiques([], 'M. Alberti', { semaine: 20 }), /Aucun planning importé/);
  assert.throws(() => calculerStatistiques(plannings, 'M. Personne', { semaine: 20 }), /Bénéficiaire ou employé inexistant/);
});

test('S4 : statistiques d\'un employé, interventions par domicile', () => {
  const { plannings } = charger([DATA]);
  const st = calculerStatistiques(plannings, 'C. Gross', { semaine: 21 });
  assert.strictEqual(st.total, 8);
  assert.strictEqual(st.parDomicile.reduce((s, d) => s + d.interventions, 0), 8);
  assert.ok(st.parDomicile.length > 1);
});

test('S4 : la visualisation Vega-Lite contient les interventions par semaine, par jour et par domicile', () => {
  const { plannings } = charger([DATA]);
  const spec = specVegaLite(calculerStatistiques(plannings, 'C. Gross', { annee: 2027 }));
  assert.deepStrictEqual(spec.vconcat.map(v => v.title), ['Interventions par semaine', 'Interventions par jour', 'Interventions par domicile']);
  assert.ok(spec.vconcat.every(v => v.encoding.y.field === 'interventions'));
});

test('S4 : semaine, mois ou année (chaque date de la période)', () => {
  assert.deepStrictEqual(joursDeLaPeriode({ semaine: 20 }).jours.map(j => j.libelle), ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']);
  const mai = joursDeLaPeriode({ mois: 5, annee: 2027 }).jours;
  assert.strictEqual(mai.length, 31);
  assert.deepStrictEqual([mai[0].date, mai[0].semaine, mai[30].date, mai[30].semaine], ['2027-05-01', 17, '2027-05-31', 22]);
  assert.strictEqual(joursDeLaPeriode({ annee: 2027 }).jours.length, 365);
  assert.strictEqual(joursDeLaPeriode({ annee: 2028 }).jours.length, 366);
});

test('S4 : statistiques d\'un mois, totalisées jour par jour', () => {
  const { plannings } = charger([DATA]);
  const st = calculerStatistiques(plannings, 'M. Alberti', { mois: 5, annee: 2027 });
  assert.strictEqual(st.periode, 'mai 2027');
  assert.strictEqual(st.parJour.length, 31);
  assert.deepStrictEqual(st.parSemaine.map(s => s.semaine), [17, 18, 19, 20, 21, 22]);
  assert.strictEqual(st.total, st.parJour.reduce((s, j) => s + j.interventions, 0));
  assert.strictEqual(st.total, st.parSemaine.reduce((s, x) => s + x.interventions, 0));
});

test('S4 : les jours sans planning importé sont comptés à part', () => {
  const { plannings } = charger([DATA]); // S20_Int_Gross.pla est rejeté
  const st = calculerStatistiques(plannings, 'C. Gross', { mois: 5, annee: 2027 });
  assert.strictEqual(st.joursSansPlanning, 7); // semaine 20 : 17 au 23 mai 2027
});
