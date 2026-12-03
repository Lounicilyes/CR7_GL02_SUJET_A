'use strict';

const fs = require('fs');
const { NB_CRENEAUX, JOURS } = require('./creneaux');

// Grammaire du format .pla, recopiée du cahier des charges (version 1.1.0.0) :
//
//   FICHIER = TITRE EN_TETE 47(LIGNE CRLF) LIGNE
//   TITRE = '### ' VCHAR '.' TEXTE ' -- ' TEXTE CRLF
//   TEXTE = 1*(WSP / VCHAR / ACCENT)
//   EN_TETE = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche' CRLF
//   LIGNE = 7(CONTENU ';')
//   CONTENU = 'vide' / TEXTE_SAUF_SEPARATEUR
//   TEXTE_SAUF_SEPARATEUR = 1*(WSP / VCHAR / ACCENT) ; on considère qu'il n'y a pas le caractère ";"
//   ACCENT = 'à' / 'â' / 'ä' / 'é' / 'è' / 'ê' / 'ë' / 'î' / 'ï' / 'ô' / 'ö' / 'ù' / 'û' / 'ü' / 'ÿ' / 'ç' /
//            'À' / 'Â' / 'Ä' / 'É' / 'È' / 'Ê' / 'Ë' / 'Î' / 'Ï' / 'Ô' / 'Ö' / 'Ù' / 'Û' / 'Ü' / 'Ÿ' / 'Ç'
//
// Règles de base de l'ABNF (RFC 5234, annexe B.1) utilisées ci-dessus :
//   VCHAR = %x21-7E        WSP = SP / HTAB        CRLF = %x0D %x0A
// En ABNF, les chaînes entre guillemets sont insensibles à la casse (RFC 5234, § 2.3).
//
// Aucune règle ne peut contenir CR ou LF ailleurs que dans ses CRLF : un FICHIER est donc
// exactement 50 lignes séparées par CRLF (TITRE, EN_TETE, 48 LIGNE), sans CRLF après la
// dernière LIGNE. On vérifie chaque ligne contre sa règle.
// ('vide' est lui-même un TEXTE_SAUF_SEPARATEUR : CONTENU se réduit donc à
//  TEXTE_SAUF_SEPARATEUR, ce qui évite une alternative ambiguë dans l'expression régulière.)

const CRLF = '\r\n';
const ACCENT = 'àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇ';
const VCHAR = '[\\x21-\\x7E]';
const TEXTE = `[\\t\\x20-\\x7E${ACCENT}]+`;
const TEXTE_SAUF_SEPARATEUR = `[\\t\\x20-\\x3A\\x3C-\\x7E${ACCENT}]+`;

const REGLE_TITRE = new RegExp(`^### ${VCHAR}\\.${TEXTE} -- ${TEXTE}$`);
const REGLE_EN_TETE = new RegExp(`^${JOURS.join(';')}$`, 'i');
const REGLE_LIGNE = new RegExp(`^(?:${TEXTE_SAUF_SEPARATEUR};){${JOURS.length}}$`);

/**
 * Analyse le texte d'un fichier .pla.
 * @param {string} texte
 * @returns {{titre: string, lignes: string[][]}|null}
 *   null si le texte n'est pas conforme à la grammaire FICHIER.
 *   Sinon : titre = la ligne TITRE (sans son CRLF),
 *           lignes = les 48 LIGNE, chacune sous forme de ses 7 CONTENU.
 */
function analyser(texte) {
  if (typeof texte !== 'string') {
    return null;
  }
  const lignesTexte = texte.split(CRLF);
  if (lignesTexte.length !== 2 + NB_CRENEAUX) {
    return null;
  }
  const [titre, enTete, ...lignes] = lignesTexte;
  if (!REGLE_TITRE.test(titre) || !REGLE_EN_TETE.test(enTete) || !lignes.every(l => REGLE_LIGNE.test(l))) {
    return null;
  }
  return {
    titre,
    lignes: lignes.map(l => l.split(';').slice(0, JOURS.length))
  };
}

/**
 * Lit un fichier .pla sur le disque et l'analyse.
 * @param {string} chemin
 * @returns {{titre: string, lignes: string[][]}|null}
 */
function lireFichier(chemin) {
  return analyser(fs.readFileSync(chemin, 'utf8'));
}

module.exports = { analyser, lireFichier };
