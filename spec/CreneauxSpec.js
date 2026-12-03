'use strict';

const { indexVersHeure, heureVersIndex, indexJour, JOURS, NB_CRENEAUX, DUREE_CRENEAU_MIN } = require('../src/model/creneaux');

describe('creneaux (S11 : 48 créneaux de 30 min couvrant les 24 h)', () => {
  it('définit 48 créneaux de 30 minutes et 7 jours', () => {
    expect(NB_CRENEAUX).toBe(48);
    expect(DUREE_CRENEAU_MIN).toBe(30);
    expect(NB_CRENEAUX * DUREE_CRENEAU_MIN).toBe(24 * 60);
    expect(JOURS).toEqual(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']);
  });

  it('convertit un index en heure', () => {
    expect(indexVersHeure(0)).toBe('00:00');
    expect(indexVersHeure(13)).toBe('06:30');
    expect(indexVersHeure(47)).toBe('23:30');
    expect(indexVersHeure(48)).toBe('24:00');
  });

  it('refuse un index hors limites', () => {
    expect(() => indexVersHeure(-1)).toThrow();
    expect(() => indexVersHeure(49)).toThrow();
    expect(() => indexVersHeure(1.5)).toThrow();
  });

  it('convertit une heure en index', () => {
    expect(heureVersIndex('00:00')).toBe(0);
    expect(heureVersIndex('06:30')).toBe(13);
    expect(heureVersIndex('8h')).toBe(16);
    expect(heureVersIndex('8h30')).toBe(17);
    expect(heureVersIndex('24:00')).toBe(48);
  });

  it('refuse une heure qui ne tombe pas sur un début de créneau', () => {
    expect(() => heureVersIndex('08:15')).toThrow();
    expect(() => heureVersIndex('25:00')).toThrow();
    expect(() => heureVersIndex('abc')).toThrow();
  });

  it('accepte un jour par nom ou par index', () => {
    expect(indexJour('lundi')).toBe(0);
    expect(indexJour('Dimanche')).toBe(6);
    expect(indexJour(3)).toBe(3);
    expect(() => indexJour('funday')).toThrow();
  });
});
