'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { analyserPla, lireFichierPla, ErreurPla } = require('../src/PlaParser');
const { textePla } = require('../fixtures/outils');

const DATA = path.join(__dirname, '..', 'data');

test('les fichiers PlanInfo fournis par Adom sont acceptés (sauf S20_Int_Gross)', () => {
  for (const f of ['planningDom/S1_19_Dom_Alberti.pla', 'planningDom/S20_Dom_Alberti.pla', 'planningDom/S21_52_Dom_Alberti.pla',
    'planningInterv/S1_19_Int_Gros.pla', 'planningInterv/S21_52_Int_Gross.pla']) {
    const p = lireFichierPla(path.join(DATA, f));
    assert.strictEqual(p.grille.length, 48);
  }
});

test('S20_Int_Gross.pla est rejeté (texte "8h" après le 7e ";", ligne 18)', () => {
  assert.throws(() => lireFichierPla(path.join(DATA, 'planningInterv/S20_Int_Gross.pla')),
    e => e instanceof ErreurPla && e.ligne === 18);
});

test('titre, type et semaines sont reconnus', () => {
  const p = lireFichierPla(path.join(DATA, 'planningDom/S21_52_Dom_Alberti.pla'));
  assert.strictEqual(p.nom, 'M. Alberti');
  assert.strictEqual(p.info, '55 bis, rue Pinel, 99117 Tiloint');
  assert.strictEqual(p.type, 'domicile');
  assert.deepStrictEqual(p.semaines, { debut: 21, fin: 52 });
});

test('les accents de la règle ACCENT sont acceptés', () => {
  assert.ok(analyserPla(textePla('### C. Gross -- Infirmière', [[0, 0, 'Ménage (A. Marie)']])));
  assert.ok(analyserPla(textePla('### C. Gross -- àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇ')));
});

test('FICHIER = TITRE EN_TETE 47(LIGNE CRLF) LIGNE : un CRLF après la dernière ligne est refusé', () => {
  assert.throws(() => analyserPla(textePla('### C. Gross -- Infirmière', [], { finalCRLF: true })), /CRLF après la dernière ligne/);
});

test('CRLF : les fins de ligne LF seules et le BOM sont refusés', () => {
  const texte = textePla('### C. Gross -- Infirmière');
  assert.throws(() => analyserPla(texte.replace(/\r\n/g, '\n')), /LF seule/);
  assert.throws(() => analyserPla('\uFEFF' + texte), /### /);
});

test('TITRE : un seul VCHAR avant le point ("Mme. Val" et "É. Val" sont refusés)', () => {
  assert.throws(() => analyserPla(textePla('### Mme. Val -- 32, rue Bel, 99120 Yers')), /un seul caractère suivi d'un point/);
  assert.throws(() => analyserPla(textePla('### É. Val -- 32, rue Bel, 99120 Yers')), /un seul caractère suivi d'un point/);
});

test('l\'en-tête et "vide" sont insensibles à la casse (RFC 5234)', () => {
  const lignes = textePla('### C. Gross -- Infirmière').split('\r\n');
  lignes[1] = 'LUNDI;Mardi;mercredi;jeudi;vendredi;samedi;dimanche';
  lignes[2] = 'VIDE;Vide;vide;vide;vide;vide;vide;';
  const p = analyserPla(lignes.join('\r\n'));
  assert.deepStrictEqual(p.grille[0], Array(7).fill('vide'));
});

test('un planning incomplet (moins de 48 créneaux) est refusé', () => {
  const texte = textePla('### C. Gross -- Infirmière').split('\r\n').slice(0, 40).join('\r\n');
  assert.throws(() => analyserPla(texte), /lignes au lieu de 50/);
});

test('une ligne avec 6 cases est refusée', () => {
  const lignes = textePla('### C. Gross -- Infirmière').split('\r\n');
  lignes[5] = 'vide;vide;vide;vide;vide;vide;';
  assert.throws(() => analyserPla(lignes.join('\r\n')), /6 cases au lieu de 7/);
});

test('en-tête et titre incorrects sont refusés', () => {
  const lignes = textePla('### C. Gross -- Infirmière').split('\r\n');
  assert.throws(() => analyserPla(['## C. Gross -- Infirmière', ...lignes.slice(1)].join('\r\n')), /### /);
  assert.throws(() => analyserPla(['### C. Gross Infirmière', ...lignes.slice(1)].join('\r\n')), / -- /);
  assert.throws(() => analyserPla([lignes[0], 'lundi;mardi', ...lignes.slice(2)].join('\r\n')), /en-tête/);
});

test('une case vide ou un caractère non autorisé sont refusés', () => {
  const lignes = textePla('### C. Gross -- Infirmière').split('\r\n');
  const l1 = [...lignes]; l1[2] = ';vide;vide;vide;vide;vide;vide;';
  assert.throws(() => analyserPla(l1.join('\r\n')), /vide/);
  const l2 = [...lignes]; l2[2] = 'Repas ☕;vide;vide;vide;vide;vide;vide;';
  assert.throws(() => analyserPla(l2.join('\r\n')), /caractère non autorisé/);
});

test('versPla redonne un fichier identique à l\'original', () => {
  const fs = require('fs');
  const f = path.join(DATA, 'planningDom/S20_Dom_Alberti.pla');
  assert.strictEqual(lireFichierPla(f).versPla(), fs.readFileSync(f, 'utf8'));
});
