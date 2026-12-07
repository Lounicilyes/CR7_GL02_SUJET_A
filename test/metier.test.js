'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Creneau } = require('../src/Creneau');
const { lireFichierPla } = require('../src/PlaParser');

const DATA = path.join(__dirname, '..', 'data');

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

