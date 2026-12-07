'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { lireFichierPla } = require('../src/PlaParser');
const { versICalendar, lundiSemaineISO, semaineISO } = require('../src/ICalendar');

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

