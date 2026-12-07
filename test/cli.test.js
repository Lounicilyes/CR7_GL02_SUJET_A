'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { main } = require('../cli');

const DATA = path.join(__dirname, '..', 'data');

// lance la CLI dans le dossier donné (le dépôt local est ./plannings) et récupère ce qu'elle affiche
function lancer(args, dossier) {
  const sorties = [];
  const log = console.log, err = console.error, cwd = process.cwd();
  console.log = (...a) => sorties.push(a.join(' '));
  console.error = (...a) => sorties.push(a.join(' '));
  process.chdir(dossier);
  try {
    const code = main(args);
    return { code, texte: sorties.join('\n') };
  } finally {
    process.chdir(cwd);
    console.log = log;
    console.error = err;
  }
}

const dossierVide = () => fs.mkdtempSync(path.join(os.tmpdir(), 'adom-'));

function dossierAvecImport() {
  const d = dossierVide();
  lancer(['importer', DATA], d);
  return d;
}

test('S2 : import des 5 fichiers valides, message exact du cahier pour S20_Int_Gross.pla', () => {
  const d = dossierVide();
  const r = lancer(['importer', DATA], d);
  assert.strictEqual(r.code, 1);
  assert.strictEqual(fs.readdirSync(path.join(d, 'plannings')).length, 5);
  assert.match(r.texte, /^Impossible d’importer le planning$/m);
  assert.match(r.texte, /S20_Int_Gross\.pla$/m);
});

test('S3 : les conflits portent sur les plannings importés uniquement', () => {
  const vide = dossierVide();
  assert.match(lancer(['conflits'], vide).texte, /^Aucun planning importé$/m);
  assert.strictEqual(lancer(['conflits', DATA], vide).code, 1);
  assert.strictEqual(lancer(['conflits'], dossierAvecImport()).texte, 'Aucun conflit');
});

test('S4 : messages du cahier, sur les plannings importés uniquement', () => {
  const vide = dossierVide();
  assert.strictEqual(lancer(['stats', 'M. Alberti', '--semaine', '20'], vide).texte, 'Aucun planning importé');
  assert.strictEqual(lancer(['stats', 'M. Alberti', DATA, '--semaine', '20'], vide).code, 1);
  assert.strictEqual(lancer(['stats', 'M. Personne', '--semaine', '20'], dossierAvecImport()).texte, 'Bénéficiaire ou employé inexistant');
});

test('S4 : la période (semaine, mois ou année) est obligatoire', () => {
  const d = dossierAvecImport();
  assert.match(lancer(['stats', 'M. Alberti'], d).texte, /choisissez une période/);
  assert.match(lancer(['stats', 'M. Alberti', '--mois', '5'], d).texte, /--mois s'utilise avec --annee/);
  assert.match(lancer(['stats', 'M. Alberti', '--semaine', '20', '--annee', '2027'], d).texte, /choisissez soit/);
  const r = lancer(['stats', 'M. Alberti', '--mois', '5', '--annee', '2027', '--vega', 'v.json'], d);
  assert.strictEqual(r.code, 0);
  assert.match(r.texte, /^Période : mai 2027$/m);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(d, 'v.json'), 'utf8')).vconcat.length, 3);
});

test('S5 : "Planning inexistant" pour une personne sans planning importé', () => {
  assert.strictEqual(lancer(['afficher', 'M. Alberti'], dossierVide()).texte, 'Planning inexistant');
  const r = lancer(['afficher', 'M. Alberti', '--semaine', '20'], dossierAvecImport());
  assert.strictEqual(r.code, 0);
  assert.match(r.texte, /06h30 - 07h00  Infirmière \(C\. Gross\)/);
});

test('S1 : export iCalendar, message exact si le planning n\'existe pas', () => {
  assert.strictEqual(lancer(['exporter', 'C. Gross'], dossierVide()).texte, 'Impossible de télécharger le planning');
  const d = dossierAvecImport();
  const r = lancer(['exporter', 'C. Gross', '--semaine', '21', '--annee', '2027'], d);
  assert.strictEqual(r.code, 0);
  assert.match(fs.readFileSync(path.join(d, 'S21_52_Int_Gross.ics'), 'utf8'), /^BEGIN:VCALENDAR/);
});

test('S6 : service de calendrier choisi, message exact si le planning n\'existe pas', () => {
  assert.strictEqual(lancer(['calendrier', 'C. Gross', '--service', 'google'], dossierVide()).texte, 'Impossible d’ajouter le planning');
  const d = dossierAvecImport();
  assert.match(lancer(['calendrier', 'C. Gross', '--semaine', '21'], d).texte, /--service/);
  const r = lancer(['calendrier', 'C. Gross', '--semaine', '21', '--service', 'thunderbird'], d);
  assert.strictEqual(r.code, 0);
  assert.match(r.texte, /Thunderbird/);
  assert.doesNotMatch(r.texte, /Google|Zimbra|Téléphone/);
});

test('S7 : un planning exporté puis réimporté depuis le .ics donne la même grille', () => {
  const d = dossierAvecImport();
  lancer(['exporter', 'C. Gross', '--semaine', '21', '--annee', '2027'], d);
  const d2 = dossierVide();
  const r = lancer(['importer', path.join(d, 'S21_52_Int_Gross.ics'), '--nom', 'C. Gross', '--info', 'Infirmière', '--semaine', '21', '--annee', '2027'], d2);
  assert.strictEqual(r.code, 0);
  const lignes = f => fs.readFileSync(f, 'utf8').split('\r\n');
  assert.deepStrictEqual(lignes(path.join(d2, 'plannings', 'S21_Int_Gross.pla')), lignes(path.join(d, 'plannings', 'S21_52_Int_Gross.pla')));
});

test('S10 : les options retirées ou inconnues sont signalées', () => {
  for (const option of ['--debut', '--grille', '--html', '--depot', '--format', '-o']) {
    const r = lancer(['stats', 'M. Alberti', option, 'x'], dossierVide());
    assert.strictEqual(r.code, 1);
    assert.match(r.texte, /option inconnue/);
  }
  assert.strictEqual(lancer(['verifier', DATA], dossierVide()).code, 1);
  assert.strictEqual(lancer(['liste'], dossierVide()).code, 1);
});
