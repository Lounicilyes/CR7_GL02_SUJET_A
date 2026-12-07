'use strict';

// S3 : détection des conflits entre plannings.
//
// Trois sortes de conflits sont recherchées entre plannings qui portent sur la même période
// (d'après les semaines indiquées dans le nom de fichier) :
//  1. double réservation : un même intervenant est prévu au même moment chez deux bénéficiaires ;
//  2. le planning d'un domicile prévoit un intervenant, mais le planning de cet intervenant
//     dit qu'il est ailleurs (ou libre) à ce moment-là ;
//  3. l'inverse : l'intervenant est prévu chez un bénéficiaire qui ne l'attend pas.
// Les créneaux consécutifs d'un même conflit sont regroupés.

const { normaliserNom } = require('./Planning');
const { Creneau, JOURS } = require('./Creneau');

function regrouper(conflits) {
  conflits.sort((a, b) => a.cle.localeCompare(b.cle) || a.jour - b.jour || a.indice - b.indice);
  const res = [];
  for (const c of conflits) {
    const dernier = res[res.length - 1];
    if (dernier && dernier.cle === c.cle && dernier.jour === c.jour && dernier.fin === c.indice) {
      dernier.fin = c.indice + 1;
    } else {
      res.push({ ...c, debut: c.indice, fin: c.indice + 1 });
    }
  }
  return res.map(({ cle, indice, ...reste }) => reste);
}

/**
 * @param {import('./Planning').Planning[]} plannings
 * @returns {object[]} liste des conflits {type, jour, debut, fin, message, fichiers}
 */
function detecterConflits(plannings) {
  const domiciles = plannings.filter(p => p.type === 'domicile');
  const intervenants = plannings.filter(p => p.type === 'intervenant');
  const brut = [];

  // 1. double réservation entre deux domiciles
  for (let a = 0; a < domiciles.length; a++) {
    for (let b = a + 1; b < domiciles.length; b++) {
      const da = domiciles[a], db = domiciles[b];
      if (da.cle() === db.cle() || !da.memePeriode(db)) continue;
      for (const c of da.creneauxOccupes()) {
        const autre = db.grille[c.indice][c.jour];
        if (autre === 'vide') continue;
        const pa = normaliserNom(da.personneDansCase(c.contenu));
        const pb = normaliserNom(db.personneDansCase(autre));
        if (pa === pb) {
          brut.push({
            type: 'double réservation',
            cle: ['1', pa, da.cle(), db.cle()].join('|'), jour: c.jour, indice: c.indice,
            message: da.personneDansCase(c.contenu) + ' est prévu(e) à la fois chez ' + da.nom + ' et chez ' + db.nom,
            fichiers: [da.fichier, db.fichier],
          });
        }
      }
    }
  }

  // 2 et 3. comparaison domicile <-> intervenant
  for (const d of domiciles) {
    for (const i of intervenants) {
      if (!d.memePeriode(i)) continue;
      const nomI = i.cle();
      const nomD = d.cle();
      for (let indice = 0; indice < d.grille.length; indice++) {
        for (let jour = 0; jour < 7; jour++) {
          const caseD = d.grille[indice][jour];
          const caseI = i.grille[indice][jour];
          const dAttendI = caseD !== 'vide' && normaliserNom(d.personneDansCase(caseD)) === nomI;
          const iVaChezD = caseI !== 'vide' && normaliserNom(i.personneDansCase(caseI)) === nomD;
          if (dAttendI && !iVaChezD) {
            brut.push({
              type: 'incohérence',
              cle: ['2', nomD, nomI].join('|'), jour, indice,
              message: 'le planning de ' + d.nom + ' prévoit ' + i.nom + ', mais le planning de ' + i.nom +
                (caseI === 'vide' ? ' est vide' : ' indique "' + caseI + '"'),
              fichiers: [d.fichier, i.fichier],
            });
          } else if (iVaChezD && !dAttendI) {
            brut.push({
              type: 'incohérence',
              cle: ['3', nomI, nomD].join('|'), jour, indice,
              message: i.nom + ' est prévu(e) chez ' + d.nom + ', mais le planning de ' + d.nom +
                (caseD === 'vide' ? ' est vide' : ' indique "' + caseD + '"'),
              fichiers: [i.fichier, d.fichier],
            });
          }
        }
      }
    }
  }

  return regrouper(brut);
}

function formaterConflit(c) {
  return '[' + c.type + '] ' + JOURS[c.jour] + ' ' + Creneau.heure(c.debut) + '-' + Creneau.heure(c.fin) + ' : ' + c.message;
}

module.exports = { detecterConflits, formaterConflit };
