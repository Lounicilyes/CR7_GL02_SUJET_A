'use strict';

const { NB_CRENEAUX, DUREE_CRENEAU_MIN, JOURS } = require('../src/creneaux');

describe('S11 : 48 créneaux de 30 minutes par jour, couvrant les 24 heures', () => {
  it('48 créneaux', () => expect(NB_CRENEAUX).toBe(48));
  it('de 30 minutes', () => expect(DUREE_CRENEAU_MIN).toBe(30));
  it('couvrant les 24 heures', () => expect(NB_CRENEAUX * DUREE_CRENEAU_MIN).toBe(24 * 60));
});

describe('EN_TETE du format .pla', () => {
  it('les 7 jours dans l\'ordre du cahier', () => {
    expect(JOURS.join(';')).toBe('lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche');
  });
});
