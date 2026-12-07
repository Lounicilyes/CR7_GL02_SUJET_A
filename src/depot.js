'use strict';

// Chargement des plannings : le dépôt local (dossier "plannings" du répertoire courant) où la
// commande "importer" copie les plannings (S2), ou les fichiers et dossiers donnés à "importer".

const fs = require('fs');
const path = require('path');
const { lireFichierPla } = require('./PlaParser');
const { normaliserNom } = require('./Planning');

function depotLocal() {
  return path.join(process.cwd(), 'plannings');
}

function listerFichiers(chemin, extension = '.pla') {
  if (!fs.existsSync(chemin)) return [];
  const st = fs.statSync(chemin);
  if (st.isFile()) return [chemin];
  return fs.readdirSync(chemin, { withFileTypes: true }).flatMap(e => {
    const p = path.join(chemin, e.name);
    if (e.isDirectory()) return listerFichiers(p, extension);
    return e.name.toLowerCase().endsWith(extension) ? [p] : [];
  });
}

/**
 * Charge tous les plannings valides des chemins donnés (ou du dépôt local si aucun chemin) ;
 * les fichiers rejetés sont renvoyés à part.
 * @returns {{plannings: import('./Planning').Planning[], rejets: {fichier: string, raison: string}[], introuvables: string[]}}
 */
function charger(chemins = []) {
  const sources = chemins.length ? chemins : [depotLocal()];
  const plannings = [];
  const rejets = [];
  const introuvables = [];
  for (const c of sources) {
    if (!fs.existsSync(c)) { if (chemins.length) introuvables.push(c); continue; }
    for (const f of listerFichiers(c)) {
      try {
        plannings.push(lireFichierPla(f));
      } catch (e) {
        rejets.push({ fichier: f, raison: e.message });
      }
    }
  }
  return { plannings, rejets, introuvables };
}

/** Retrouve dans le dépôt local les plannings importés d'une personne (éventuellement pour une semaine). */
function trouver(nom, semaine = null) {
  const cle = normaliserNom(nom);
  return charger().plannings.filter(p => p.cle() === cle &&
    (!semaine || !p.semaines || (p.semaines.debut <= semaine && semaine <= p.semaines.fin)));
}

module.exports = { charger, trouver, listerFichiers, depotLocal };
