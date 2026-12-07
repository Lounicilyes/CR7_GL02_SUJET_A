'use strict';

// Un créneau = une demi-heure d'un jour de la semaine (S11 : 48 créneaux de 30 minutes par jour,
// couvrant les 24 heures).
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const NB_CRENEAUX = 48;

class Creneau {
  /**
   * @param {number} jour    0 = lundi ... 6 = dimanche
   * @param {number} indice  0 = 00h00, 1 = 00h30 ... 47 = 23h30
   * @param {string} contenu texte de la case, 'vide' si rien
   */
  constructor(jour, indice, contenu) {
    if (!Number.isInteger(jour) || jour < 0 || jour > 6) throw new RangeError('jour invalide : ' + jour);
    if (!Number.isInteger(indice) || indice < 0 || indice >= NB_CRENEAUX) throw new RangeError('créneau invalide : ' + indice);
    this.jour = jour;
    this.indice = indice;
    this.contenu = contenu;
  }

  estVide() {
    return this.contenu === 'vide';
  }

  // heure de début du créneau d'indice donné, "HHhMM" ; 48 = fin de journée (24h00)
  static heure(indice) {
    if (indice === NB_CRENEAUX) return '24h00';
    const h = Math.floor(indice / 2);
    return String(h).padStart(2, '0') + 'h' + (indice % 2 ? '30' : '00');
  }
}

module.exports = { Creneau, JOURS, NB_CRENEAUX };
