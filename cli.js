#!/usr/bin/env node
'use strict';

// Interface en ligne de commande (S10). Lancer "node cli.js aide" pour la liste des commandes.

const fs = require('fs');
const path = require('path');
const { charger, depotLocal } = require('./src/depot');

// Messages du cahier des charges, à l'identique
const MESSAGES = {
  importImpossible: 'Impossible d’importer le planning',      // S2
};

const AIDE = `Planning Adom - traitement des plannings PlanInfo

Utilisation : node cli.js <commande> [arguments] [options]

Commandes
  importer <fichiers|dossiers...>   importe des plannings .pla dans le dépôt local ./plannings (S2)
  aide                              affiche cette aide

Exemples
  node cli.js importer data
`;

// ---------- lecture des arguments ----------
const OPTIONS_AVEC_VALEUR = new Set([]);
const OPTIONS_SANS_VALEUR = new Set(['help', 'h']);

function lireArguments(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('-')) {
      const nom = a.replace(/^--?/, '');
      if (OPTIONS_AVEC_VALEUR.has(nom)) {
        if (i + 1 >= argv.length) throw new Error('valeur manquante pour ' + a);
        opt[nom] = argv[++i];
      } else if (OPTIONS_SANS_VALEUR.has(nom)) {
        opt[nom] = true;
      } else {
        throw new Error('option inconnue : ' + a + ' (voir "node cli.js aide")');
      }
    } else {
      pos.push(a);
    }
  }
  const MAX = {};
  for (const n of Object.keys(MAX)) {
    if (opt[n] !== undefined) {
      const v = Number(opt[n]);
      if (!Number.isInteger(v) || v < 1 || v > MAX[n]) throw new Error('valeur incorrecte pour --' + n + ' : ' + opt[n]);
      opt[n] = v;
    }
  }
  return { commande: pos.shift(), pos, opt };
}

// ---------- commandes ----------

// S2 : importer des plannings
function cmdImporter(pos, opt) {
  if (!pos.length) throw new Error('indiquez au moins un fichier ou dossier');
  const depot = depotLocal();
  fs.mkdirSync(depot, { recursive: true });
  let erreurs = 0;
  // plusieurs plannings peuvent être importés d'un coup : le fichier refusé est indiqué sous le message
  const refuser = fichier => { console.log(MESSAGES.importImpossible); console.log('  ' + fichier); erreurs++; };

  for (const chemin of pos) {

    const { plannings, rejets, introuvables } = charger([chemin]);
    for (const p of plannings) {
      const dest = path.join(depot, path.basename(p.fichier));
      fs.copyFileSync(p.fichier, dest);
      console.log('Importé  ' + p.fichier + ' -> ' + dest);
    }
    rejets.forEach(r => refuser(r.fichier));
    introuvables.forEach(refuser);
  }
  return erreurs ? 1 : 0;
}

// ---------- programme principal ----------
function main(argv) {
  let args;
  try { args = lireArguments(argv); } catch (e) { console.error('Erreur : ' + e.message); return 1; }
  const { commande, pos, opt } = args;
  const commandes = {
    importer: cmdImporter,
  };
  if (!commande || commande === 'aide' || opt.help || opt.h) { console.log(AIDE); return 0; }
  if (!commandes[commande]) { console.error('Commande inconnue : ' + commande + '\n'); console.log(AIDE); return 1; }
  try {
    return commandes[commande](pos, opt);
  } catch (e) {
    console.error('Erreur : ' + e.message);
    return 1;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, MESSAGES };
