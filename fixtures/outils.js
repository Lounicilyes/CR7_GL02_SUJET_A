'use strict';

// Fabrique de plannings pour les tests
const { analyserPla } = require('../src/PlaParser');

function grilleVide() {
  return Array.from({ length: 48 }, () => Array(7).fill('vide'));
}

// cases : liste de [indice, jour, contenu]
function textePla(titre, cases = [], { finalCRLF = false } = {}) {
  const g = grilleVide();
  for (const [i, j, c] of cases) g[i][j] = c;
  const lignes = [titre, 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche', ...g.map(l => l.map(c => c + ';').join(''))];
  return lignes.join('\r\n') + (finalCRLF ? '\r\n' : '');
}

function planning(fichier, titre, cases) {
  return analyserPla(textePla(titre, cases), fichier);
}

module.exports = { grilleVide, textePla, planning };
