'use strict';

// S11 : « Le logiciel devra prendre en compte 48 créneaux de 30 minutes par jour,
//         couvrant les 24 heures. »
const NB_CRENEAUX = 48;
const DUREE_CRENEAU_MIN = 30;

// Format .pla :
//   EN_TETE = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche' CRLF
//   LIGNE   = 7(CONTENU ';') CRLF
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

module.exports = { NB_CRENEAUX, DUREE_CRENEAU_MIN, JOURS };
