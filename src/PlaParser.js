'use strict';

// Analyseur des fichiers PlanInfo (.pla), écrit d'après la grammaire ABNF du cahier
// des charges de Command Blocks (version 1.1.0.0) :
//
//   FICHIER  = TITRE EN_TETE 47(LIGNE CRLF) LIGNE
//   TITRE    = '### ' VCHAR '.' TEXTE ' -- ' TEXTE CRLF
//   TEXTE    = 1*(WSP / VCHAR / ACCENT)
//   EN_TETE  = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche' CRLF
//   LIGNE    = 7(CONTENU ';')
//   CONTENU  = 'vide' / TEXTE_SAUF_SEPARATEUR
//   TEXTE_SAUF_SEPARATEUR = 1*(WSP / VCHAR / ACCENT)   ; sans ';'
//   ACCENT   = 'à' / 'â' / 'ä' / 'é' / 'è' / 'ê' / 'ë' / 'î' / 'ï' / 'ô' / 'ö' / 'ù' / 'û' / 'ü' / 'ÿ' / 'ç' /
//              'À' / 'Â' / 'Ä' / 'É' / 'È' / 'Ê' / 'Ë' / 'Î' / 'Ï' / 'Ô' / 'Ö' / 'Ù' / 'Û' / 'Ü' / 'Ÿ' / 'Ç'
//
// Règles de base de l'ABNF (RFC 5234, annexe B.1) : VCHAR = %x21-7E, WSP = espace / tabulation,
// CRLF = %x0D %x0A. Les chaînes entre guillemets sont insensibles à la casse (RFC 5234, § 2.3).
//
// Conséquences de la grammaire appliquée à la lettre :
//  - les lignes sont séparées par CRLF (pas de LF seul) et il n'y a pas de CRLF après la dernière ;
//  - le titre commence par un seul caractère VCHAR suivi d'un point ("M. Alberti", pas "Mme. Val") ;
//  - un fichier qui ne respecte pas la grammaire est rejeté (mail du client du 03/12 :
//    "8h" après le 7e ';' dans S20_Int_Gross.pla, nombre de lignes différent de 48...).

const fs = require('fs');
const { Planning } = require('./Planning');
const { JOURS, NB_CRENEAUX } = require('./Creneau');

const ACCENTS = 'àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇ';
const EN_TETE = JOURS.join(';');
const CRLF = '\r\n';

class ErreurPla extends Error {
  constructor(message, ligne) {
    super(ligne ? 'ligne ' + ligne + ' : ' + message : message);
    this.ligne = ligne;
  }
}

// VCHAR = %x21-7E
function estVchar(ch) {
  const c = ch.codePointAt(0);
  return c >= 0x21 && c <= 0x7e;
}

// WSP / VCHAR / ACCENT
function estCaractereTexte(ch) {
  return ch === ' ' || ch === '\t' || estVchar(ch) || ACCENTS.includes(ch);
}

function verifierTexte(texte, nLigne, quoi, sansSeparateur = false) {
  if (texte.length === 0) throw new ErreurPla(quoi + ' vide', nLigne);
  for (const ch of texte) {
    if (sansSeparateur && ch === ';') throw new ErreurPla('";" interdit dans ' + quoi, nLigne);
    if (!estCaractereTexte(ch)) throw new ErreurPla('caractère non autorisé "' + ch + '" dans ' + quoi, nLigne);
  }
}

// TITRE = '### ' VCHAR '.' TEXTE ' -- ' TEXTE
function analyserTitre(ligne, nLigne) {
  if (!ligne.startsWith('### ')) throw new ErreurPla('le titre doit commencer par "### "', nLigne);
  const reste = ligne.slice(4);
  if (reste.length < 2 || !estVchar(reste[0]) || reste[1] !== '.') {
    throw new ErreurPla('après "### ", le titre doit commencer par un seul caractère suivi d\'un point (ex. "M. Alberti")', nLigne);
  }
  const sep = reste.indexOf(' -- ', 2);
  if (sep < 0) throw new ErreurPla('séparateur " -- " absent du titre', nLigne);
  verifierTexte(reste.slice(2, sep), nLigne, 'le nom');
  verifierTexte(reste.slice(sep + 4), nLigne, 'le titre');
  return { nom: reste.slice(0, sep).trim(), info: reste.slice(sep + 4).trim() };
}

// LIGNE = 7(CONTENU ';')
function analyserLigne(ligne, nLigne) {
  if (!ligne.endsWith(';')) {
    throw new ErreurPla('une ligne doit contenir 7 cases terminées par ";" (texte en trop après le dernier ";" ?)', nLigne);
  }
  const cases = ligne.slice(0, -1).split(';');
  if (cases.length !== 7) throw new ErreurPla(cases.length + ' cases au lieu de 7', nLigne);
  cases.forEach((c, j) => verifierTexte(c, nLigne, 'la case du ' + JOURS[j], true));
  // 'vide' est insensible à la casse (RFC 5234) : "Vide" ou "VIDE" désignent une case vide
  return cases.map(c => (c.toLowerCase() === 'vide' ? 'vide' : c));
}

/**
 * Analyse le texte d'un fichier .pla.
 * @returns {Planning}
 * @throws {ErreurPla} si le texte ne respecte pas la grammaire
 */
function analyserPla(texte, fichier = null) {
  // CR ou LF isolés : la grammaire n'autorise que CRLF entre les lignes
  const isole = /\r(?!\n)|(?<!\r)\n/.exec(texte);
  if (isole) {
    const nLigne = texte.slice(0, isole.index).split(CRLF).length;
    throw new ErreurPla('fin de ligne ' + (isole[0] === '\n' ? 'LF' : 'CR') + ' seule (la grammaire impose CRLF)', nLigne);
  }
  if (texte.endsWith(CRLF)) {
    throw new ErreurPla('CRLF après la dernière ligne (la grammaire impose 47(LIGNE CRLF) LIGNE)', texte.split(CRLF).length - 1);
  }

  const lignes = texte.split(CRLF);
  const attendu = 2 + NB_CRENEAUX;
  if (lignes.length !== attendu) {
    throw new ErreurPla(lignes.length + ' lignes au lieu de ' + attendu + ' (titre + en-tête + 48 créneaux)');
  }
  const { nom, info } = analyserTitre(lignes[0], 1);
  if (lignes[1].toLowerCase() !== EN_TETE) throw new ErreurPla('en-tête attendu : "' + EN_TETE + '"', 2);

  const grille = [];
  for (let i = 0; i < NB_CRENEAUX; i++) grille.push(analyserLigne(lignes[i + 2], i + 3));

  return new Planning({ nom, info, grille, fichier });
}

function lireFichierPla(fichier) {
  let texte;
  try {
    texte = fs.readFileSync(fichier, 'utf8');
  } catch (e) {
    throw new ErreurPla('fichier illisible (' + e.code + ')');
  }
  return analyserPla(texte, fichier);
}

module.exports = { analyserPla, lireFichierPla, ErreurPla };
