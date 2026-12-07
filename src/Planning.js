'use strict';

const path = require('path');
const { Creneau, JOURS, NB_CRENEAUX } = require('./Creneau');

// Normalise un nom pour pouvoir comparer "Mme. Val" et "Mme Val", "C. Gross" et "c gross"
function normaliserNom(nom) {
  return nom
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// "S20_Dom_Alberti.pla" -> {debut: 20, fin: 20} ; "S21_52_..." -> {debut: 21, fin: 52}
function semainesDepuisNom(fichier) {
  const m = path.basename(fichier).match(/^S(\d{1,2})(?:_(\d{1,2}))?_/i);
  if (!m) return null;
  const debut = Number(m[1]);
  const fin = m[2] ? Number(m[2]) : debut;
  return { debut, fin };
}

class Planning {
  /**
   * @param {object} p
   * @param {string} p.nom      nom de la personne (avant " -- " dans le titre)
   * @param {string} p.info     adresse (domicile) ou métier (intervenant)
   * @param {string[][]} p.grille 48 lignes x 7 jours
   * @param {string} [p.fichier]
   */
  constructor({ nom, info, grille, fichier = null }) {
    this.nom = nom;
    this.info = info;
    this.grille = grille;
    this.fichier = fichier;
    this.semaines = fichier ? semainesDepuisNom(fichier) : null;
    this.type = Planning.deviner(fichier, grille);
  }

  // domicile ou intervenant : d'après le nom de fichier (_Dom_ / _Int_), sinon d'après le contenu
  static deviner(fichier, grille) {
    if (fichier && /_Dom_/i.test(path.basename(fichier))) return 'domicile';
    if (fichier && /_Int_/i.test(path.basename(fichier))) return 'intervenant';
    // dans un planning d'intervenant, les cases contiennent une adresse "Nom (n, rue ..., CP Ville)"
    const cases = grille.flat().filter(c => c !== 'vide');
    if (cases.length && cases.every(c => /\(.*\d{5}.*\)/.test(c))) return 'intervenant';
    return 'domicile';
  }

  cle() {
    return normaliserNom(this.nom);
  }

  creneaux() {
    const liste = [];
    for (let i = 0; i < NB_CRENEAUX; i++) {
      for (let j = 0; j < 7; j++) liste.push(new Creneau(j, i, this.grille[i][j]));
    }
    return liste;
  }

  creneauxOccupes() {
    return this.creneaux().filter(c => !c.estVide());
  }

  // Une intervention = suite de créneaux consécutifs d'un même jour avec le même contenu
  // (1h30 de ménage = 3 créneaux mais une seule intervention)
  interventions() {
    const res = [];
    for (let j = 0; j < 7; j++) {
      let courante = null;
      for (let i = 0; i < NB_CRENEAUX; i++) {
        const c = this.grille[i][j];
        if (c !== 'vide' && courante && courante.contenu === c) {
          courante.fin = i + 1;
        } else {
          if (courante) res.push(courante);
          courante = c === 'vide' ? null : { jour: j, debut: i, fin: i + 1, contenu: c };
        }
      }
      if (courante) res.push(courante);
    }
    return res;
  }

  // Personne présente dans une case : dans un planning de domicile "Infirmière (C. Gross)" -> "C. Gross",
  // dans un planning d'intervenant "M. Alberti (55 bis, rue ...)" -> "M. Alberti"
  personneDansCase(contenu) {
    if (contenu === 'vide') return null;
    if (this.type === 'domicile') {
      const m = contenu.match(/\(([^()]*)\)\s*$/);
      return (m ? m[1] : contenu).trim();
    }
    const m = contenu.match(/^([^()]*)\(/);
    return (m ? m[1] : contenu).trim();
  }

  // les semaines de deux plannings se chevauchent-elles ? (inconnu = on suppose que oui)
  memePeriode(autre) {
    if (!this.semaines || !autre.semaines) return true;
    return this.semaines.debut <= autre.semaines.fin && autre.semaines.debut <= this.semaines.fin;
  }

  libelleSemaines() {
    if (!this.semaines) return 'semaines non précisées';
    const { debut, fin } = this.semaines;
    return debut === fin ? 'semaine ' + debut : 'semaines ' + debut + ' à ' + fin;
  }

  // Sérialisation au format PlanInfo (.pla), CRLF entre les lignes, pas après la dernière
  versPla() {
    const lignes = ['### ' + this.nom + ' -- ' + this.info, JOURS.join(';')];
    for (const ligne of this.grille) lignes.push(ligne.map(c => c + ';').join(''));
    return lignes.join('\r\n');
  }
}

module.exports = { Planning, normaliserNom, semainesDepuisNom };
