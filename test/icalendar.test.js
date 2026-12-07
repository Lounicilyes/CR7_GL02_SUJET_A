'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { lireFichierPla } = require('../src/PlaParser');
const { versICalendar, depuisICalendar, lundiSemaineISO, semaineISO } = require('../src/ICalendar');

const DATA = path.join(__dirname, '..', 'data');

test('semaines ISO', () => {
  assert.strictEqual(lundiSemaineISO(2027, 21).toISOString().slice(0, 10), '2027-05-24');
  assert.strictEqual(lundiSemaineISO(2026, 1).toISOString().slice(0, 10), '2025-12-29');
  assert.deepStrictEqual(semaineISO(new Date(Date.UTC(2026, 11, 7))), { annee: 2026, semaine: 50 });
});

test('export : un VEVENT par intervention, répété chaque semaine', () => {
  const p = lireFichierPla(path.join(DATA, 'planningInterv/S21_52_Int_Gross.pla'));
  const ics = versICalendar(p, { annee: 2027 });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.strictEqual((ics.match(/BEGIN:VEVENT/g) || []).length, p.interventions().length);
  assert.match(ics, /DTSTART;TZID=Europe\/Paris:20270524T063000/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;COUNT=32/);
  assert.match(ics, /BEGIN:VTIMEZONE/);
  // aucune ligne de plus de 75 octets
  for (const l of ics.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l);
});

test('export d\'une seule semaine', () => {
  const p = lireFichierPla(path.join(DATA, 'planningDom/S1_19_Dom_Alberti.pla'));
  const ics = versICalendar(p, { annee: 2027, semaine: 3 });
  assert.doesNotMatch(ics, /RRULE:FREQ=WEEKLY/);
  assert.throws(() => versICalendar(p, { annee: 2027, semaine: 30 }), /n'est pas couverte/);
});

test('export puis import iCalendar : on retrouve la même grille', () => {
  for (const f of ['planningDom/S20_Dom_Alberti.pla', 'planningInterv/S1_19_Int_Gros.pla']) {
    const p = lireFichierPla(path.join(DATA, f));
    const { planning } = depuisICalendar(versICalendar(p, { annee: 2027 }), { nom: p.nom, info: p.info });
    assert.deepStrictEqual(planning.grille, p.grille);
  }
});

test('import d\'un agenda externe (heure UTC, ligne pliée, chevauchement)', () => {
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//FR',
    'BEGIN:VEVENT', 'UID:1', 'DTSTAMP:20270101T000000Z',
    'DTSTART:20270524T070000Z', 'DTEND:20270524T080000Z', // 9h-10h à Paris (heure d'été)
    'SUMMARY:Soins M. Dupont\\; pansement', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:2', 'DTSTAMP:20270101T000000Z',
    'DTSTART:20270524T093000', 'DTEND:20270524T101500',
    'SUMMARY:Visite Mme', ' Val', 'END:VEVENT',
    'END:VCALENDAR', '',
  ].join('\r\n');
  const { planning, avertissements } = depuisICalendar(ics, { nom: 'C. Gross', info: 'Infirmière' });
  assert.strictEqual(planning.grille[18][0], 'Soins M. Dupont, pansement'); // 9h00, ';' remplacé
  assert.strictEqual(planning.grille[19][0], 'Soins M. Dupont, pansement');
  assert.strictEqual(planning.grille[20][0], 'Visite MmeVal'); // 10h00 (déplié)
  assert.strictEqual(planning.grille[21][0], 'vide');
  assert.strictEqual(avertissements.length, 1); // 9h30 déjà occupé
});

test('un fichier qui n\'est pas un iCalendar est refusé', () => {
  assert.throws(() => depuisICalendar('bonjour'), /BEGIN:VCALENDAR/);
});
