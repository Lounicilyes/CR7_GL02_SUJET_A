'use strict';

/**
 * Règle de gestion S11 : une journée = 48 créneaux de 30 minutes (00:00 → 24:00).
 * Le créneau d'index i couvre [i*30 min ; (i+1)*30 min[.
 */

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const NB_JOURS = JOURS.length;
const NB_CRENEAUX = 48;
const DUREE_CRENEAU_MIN = 30;

/**
 * Convertit un index de créneau (0..48) en heure "HH:MM".
 * L'index 48 est accepté pour représenter la fin de journée ("24:00").
 */
function indexVersHeure(index) {
  if (!Number.isInteger(index) || index < 0 || index > NB_CRENEAUX) {
    throw new RangeError(`Index de créneau invalide : ${index} (attendu entre 0 et ${NB_CRENEAUX})`);
  }
  const minutes = index * DUREE_CRENEAU_MIN;
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/**
 * Convertit une heure "HH:MM" (ou "HHhMM", "HHh") en index de créneau.
 * L'heure doit tomber exactement sur un début de créneau (multiple de 30 min).
 */
function heureVersIndex(heure) {
  const m = /^(\d{1,2})[:hH](\d{2})?$/.exec(String(heure).trim());
  if (!m) {
    throw new Error(`Format d'heure invalide : "${heure}" (attendu HH:MM)`);
  }
  const h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  if (h > 24 || min > 59 || (h === 24 && min !== 0)) {
    throw new Error(`Heure hors limites : "${heure}"`);
  }
  const total = h * 60 + min;
  if (total % DUREE_CRENEAU_MIN !== 0) {
    throw new Error(`L'heure "${heure}" ne correspond pas à un début de créneau de ${DUREE_CRENEAU_MIN} min`);
  }
  return total / DUREE_CRENEAU_MIN;
}

/**
 * Accepte un index de jour (0..6) ou un nom de jour ("lundi"...) et renvoie l'index.
 */
function indexJour(jour) {
  if (Number.isInteger(jour) && jour >= 0 && jour < NB_JOURS) return jour;
  const i = JOURS.indexOf(String(jour).trim().toLowerCase());
  if (i === -1) throw new Error(`Jour inconnu : "${jour}"`);
  return i;
}

module.exports = {
  JOURS,
  NB_JOURS,
  NB_CRENEAUX,
  DUREE_CRENEAU_MIN,
  indexVersHeure,
  heureVersIndex,
  indexJour
};
