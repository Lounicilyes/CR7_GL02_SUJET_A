#!/usr/bin/env node
'use strict';

// Interface en ligne de commande (S10). Lancer "node cli.js aide" pour la liste des commandes.

const fs = require('fs');
const path = require('path');
const { analyserPla } = require('./src/PlaParser');
const { charger, trouver, depotLocal } = require('./src/depot');
const { detecterConflits, formaterConflit } = require('./src/conflits');
const { calculerStatistiques, formaterStatistiques, specVegaLite, ErreurStats } = require('./src/statistiques');
const { versICalendar, depuisICalendar } = require('./src/ICalendar');
const { JOURS, Creneau } = require('./src/Creneau');

// Messages du cahier des charges, à l'identique
const MESSAGES = {
  exportImpossible: 'Impossible de télécharger le planning',  // S1
  importImpossible: 'Impossible d’importer le planning',      // S2
  aucunConflit: 'Aucun conflit',                               // S3
  planningInexistant: 'Planning inexistant',                   // S5
  ajoutImpossible: 'Impossible d’ajouter le planning',        // S6
};

const AIDE = `Planning Adom - traitement des plannings PlanInfo

Utilisation : node cli.js <commande> [arguments] [options]

Commandes
  importer <fichiers|dossiers...>   importe des plannings .pla ou .ics dans le dépôt local ./plannings (S2, S7)
  afficher <nom>                    affiche un planning importé (S5)
  conflits                          détecte les conflits entre les plannings importés (S3)
  stats <nom>                       statistiques et visualisation pour un bénéficiaire ou un employé,
                                    sur une semaine, un mois ou une année (S4)
  exporter <nom>                    exporte un planning importé au format iCalendar .ics (S1, S7)
  calendrier <nom>                  option "Ajouter à mon calendrier" pour le service choisi (S6)
  aide                              affiche cette aide

Options
  --semaine <n>          numéro de semaine (afficher, stats, exporter, calendrier, importer .ics)
  --mois <1-12>          stats : mois étudié (avec --annee)
  --annee <aaaa>         stats : année étudiée ; iCalendar : année des dates (défaut : année en cours)
  --service <nom>        calendrier : google, thunderbird, zimbra ou telephone
  --vega <fichier>       stats : enregistre la visualisation (spécification Vega-Lite, .json)
  --nom <"X. Nom">       importer .ics : nom de la personne du planning
  --info <texte>         importer .ics : adresse (domicile) ou métier (intervenant)
  --type <dom|int>       importer .ics : type de planning créé (défaut : int)

Exemples
  node cli.js importer data
  node cli.js conflits
  node cli.js afficher "M. Alberti" --semaine 20
  node cli.js stats "M. Alberti" --semaine 20
  node cli.js stats "M. Alberti" --mois 5 --annee 2027 --vega alberti.json
  node cli.js stats "C. Gross" --annee 2027
  node cli.js exporter "C. Gross" --semaine 21 --annee 2027
  node cli.js calendrier "C. Gross" --semaine 21 --annee 2027 --service thunderbird
  node cli.js importer S21_52_Int_Gross.ics --nom "C. Gross" --info "Infirmière" --semaine 21 --annee 2027
`;

// ---------- lecture des arguments ----------
const OPTIONS_AVEC_VALEUR = new Set(['semaine', 'mois', 'annee', 'service', 'vega', 'nom', 'info', 'type']);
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
  const MAX = { semaine: 53, mois: 12, annee: 9999 };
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

// S2 : importer des plannings (S7 : y compris au format iCalendar)
function cmdImporter(pos, opt) {
  if (!pos.length) throw new Error('indiquez au moins un fichier ou dossier');
  const depot = depotLocal();
  fs.mkdirSync(depot, { recursive: true });
  let erreurs = 0;
  // plusieurs plannings peuvent être importés d'un coup : le fichier refusé est indiqué sous le message
  const refuser = fichier => { console.log(MESSAGES.importImpossible); console.log('  ' + fichier); erreurs++; };

  for (const chemin of pos) {
    if (chemin.toLowerCase().endsWith('.ics')) {
      // import iCalendar -> création d'un fichier .pla dans le dépôt
      try {
        const sem = opt.semaine ? 'S' + opt.semaine : 'S1_53';
        const type = opt.type === 'dom' ? 'Dom' : 'Int';
        const nomBase = (opt.nom || path.basename(chemin, '.ics')).split(/[\s.]+/).pop().replace(/[^A-Za-z0-9-]/g, '');
        const sortie = path.join(depot, sem + '_' + type + '_' + (nomBase || 'Import') + '.pla');
        const { planning, avertissements } = depuisICalendar(fs.readFileSync(chemin, 'utf8'), {
          nom: opt.nom, info: opt.info, semaine: opt.semaine, annee: opt.annee, fichier: sortie,
        });
        avertissements.forEach(a => console.log('  attention : ' + a));
        const texte = planning.versPla();
        analyserPla(texte); // le fichier produit doit respecter la grammaire .pla
        fs.writeFileSync(sortie, texte, 'utf8');
        console.log('Importé  ' + chemin + ' -> ' + sortie);
      } catch (e) {
        refuser(chemin);
      }
      continue;
    }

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

// planning importé d'une personne ; --semaine départage plusieurs plannings (S1_19, S20, S21_52...)
function choisirUn(nom, opt) {
  const trouves = trouver(nom, opt.semaine);
  if (trouves.length > 1) {
    console.log('Plusieurs plannings correspondent, précisez --semaine :');
    trouves.forEach(p => console.log('  ' + path.basename(p.fichier) + ' (' + p.libelleSemaines() + ')'));
    return undefined;
  }
  return trouves[0] || null;
}

// S5 : afficher un planning importé
function cmdAfficher(pos, opt) {
  if (pos.length !== 1) throw new Error('indiquez le nom de la personne dont le planning a été importé');
  const p = choisirUn(pos[0], opt);
  if (p === undefined) return 1;
  if (!p) { console.log(MESSAGES.planningInexistant); return 1; }

  console.log((p.type === 'domicile' ? 'Planning du domicile de ' : 'Planning de l\'intervenant ') + p.nom + ' - ' + p.info);
  console.log(p.libelleSemaines() + '\n');
  const ivs = p.interventions();
  if (!ivs.length) { console.log('Aucune intervention.'); return 0; }
  JOURS.forEach((jour, j) => {
    const duJour = ivs.filter(iv => iv.jour === j);
    if (!duJour.length) return;
    console.log(jour);
    for (const iv of duJour) console.log('  ' + Creneau.heure(iv.debut) + ' - ' + Creneau.heure(iv.fin) + '  ' + iv.contenu);
  });
  return 0;
}

// S3 : conflits entre les plannings importés
function cmdConflits(pos) {
  if (pos.length) throw new Error('la commande conflits ne prend pas d\'argument : elle analyse les plannings importés');
  const { plannings } = charger();
  if (!plannings.length) { console.log('Aucun planning importé'); return 1; }
  const conflits = detecterConflits(plannings);
  if (!conflits.length) { console.log(MESSAGES.aucunConflit); return 0; }
  conflits.forEach(c => console.log(formaterConflit(c)));
  return 0;
}

// S4 : statistiques et visualisation sur les plannings importés
function cmdStats(pos, opt) {
  if (pos.length !== 1) throw new Error('indiquez le nom du bénéficiaire ou de l\'employé (un seul argument)');
  // "une semaine/mois/année au choix"
  if (opt.semaine && (opt.mois || opt.annee)) throw new Error('choisissez soit --semaine, soit --mois avec --annee, soit --annee');
  if (opt.mois && !opt.annee) throw new Error('--mois s\'utilise avec --annee (ex. --mois 5 --annee 2027)');
  if (!opt.semaine && !opt.annee) throw new Error('choisissez une période : --semaine <n>, --mois <1-12> --annee <aaaa> ou --annee <aaaa>');
  let st;
  try {
    st = calculerStatistiques(charger().plannings, pos[0], { semaine: opt.semaine, mois: opt.mois, annee: opt.annee });
  } catch (e) {
    if (e instanceof ErreurStats) { console.log(e.message); return 1; }
    throw e;
  }
  console.log(formaterStatistiques(st));
  if (opt.vega) {
    fs.writeFileSync(opt.vega, JSON.stringify(specVegaLite(st), null, 2));
    console.log('\nVisualisation (Vega-Lite) : ' + opt.vega);
  }
  return 0;
}

// S6 : services de calendrier proposés (exemples du cahier : Thunderbird, Zimbra, Google Calendar,
// et les agendas des téléphones mobiles)
const SERVICES = {
  google: 'Google Agenda : Paramètres > Importer et exporter > Importer, puis choisir le fichier',
  thunderbird: 'Thunderbird : Fichier > Ouvrir > Fichier d\'agenda (ou glisser le fichier dans l\'agenda)',
  zimbra: 'Zimbra : Agenda > clic droit sur un agenda > Importer, puis choisir le fichier',
  telephone: 'Téléphone : envoyer le fichier par mail et l\'ouvrir, il est proposé dans l\'agenda',
};

// S1 (exporter) et S6 (ajouter à mon calendrier) : export iCalendar (S7)
function cmdExporter(pos, opt, pourCalendrier = false) {
  const msgErreur = pourCalendrier ? MESSAGES.ajoutImpossible : MESSAGES.exportImpossible;
  if (pos.length !== 1) throw new Error('indiquez le nom de la personne dont le planning a été importé');
  if (pourCalendrier && !SERVICES[opt.service]) {
    throw new Error('choisissez le service de calendrier avec --service : ' + Object.keys(SERVICES).join(', '));
  }
  const p = choisirUn(pos[0], opt);
  if (p === undefined) return 1;
  if (!p) { console.log(msgErreur); return 1; }

  try {
    const sortie = path.basename(p.fichier, '.pla') + '.ics';
    fs.writeFileSync(sortie, versICalendar(p, { annee: opt.annee, semaine: opt.semaine }), 'utf8');
    console.log('Planning exporté : ' + sortie);
    if (pourCalendrier) {
      console.log('\nPour ajouter ' + sortie + ' à votre agenda :');
      console.log('  ' + SERVICES[opt.service]);
    }
    return 0;
  } catch (e) {
    console.log(msgErreur);
    return 1;
  }
}

// ---------- programme principal ----------
function main(argv) {
  let args;
  try { args = lireArguments(argv); } catch (e) { console.error('Erreur : ' + e.message); return 1; }
  const { commande, pos, opt } = args;
  const commandes = {
    importer: cmdImporter,
    afficher: cmdAfficher,
    conflits: cmdConflits,
    stats: cmdStats,
    exporter: (p, o) => cmdExporter(p, o, false),
    calendrier: (p, o) => cmdExporter(p, o, true),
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
