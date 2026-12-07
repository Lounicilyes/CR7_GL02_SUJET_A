'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Creneau } = require('../src/Creneau');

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

