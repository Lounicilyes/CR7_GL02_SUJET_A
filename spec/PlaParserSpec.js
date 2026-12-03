'use strict';

const path = require('path');
const { analyser, lireFichier } = require('../src/PlaParser');

// Fichiers fournis par le client (archive data_SujetA.zip), à placer dans data/
const DATA = path.join(__dirname, '..', 'data');
const FICHIERS_CONFORMES = [
  'planningDom/S1_19_Dom_Alberti.pla',
  'planningDom/S20_Dom_Alberti.pla',
  'planningDom/S21_52_Dom_Alberti.pla',
  'planningInterv/S1_19_Int_Gros.pla',
  'planningInterv/S21_52_Int_Gross.pla'
];

const LIGNE_VIDE = 'vide;vide;vide;vide;vide;vide;vide;';

/**
 * Fichier conforme à la grammaire du cahier v1.1.0.0, modifiable règle par règle :
 * lignes séparées par CRLF, sans CRLF après la dernière LIGNE.
 */
function fichier({
  titre = '### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint',
  enTete = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche',
  lignes = Array.from({ length: 48 }, () => LIGNE_VIDE)
} = {}) {
  return [titre, enTete, ...lignes].join('\r\n');
}

function avecLigne(index, contenu) {
  const l = Array.from({ length: 48 }, () => LIGNE_VIDE);
  l[index] = contenu;
  return l;
}

describe('Grammaire FICHIER : cas conforme', () => {
  it('accepte un fichier conforme et en restitue le titre et les 48 x 7 CONTENU', () => {
    const r = analyser(fichier({ lignes: avecLigne(13, 'Infirmière (C. Gross);vide;vide;vide;Infirmière (C. Gross);vide;vide;') }));
    expect(r).not.toBeNull();
    expect(r.titre).toBe('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint');
    expect(r.lignes.length).toBe(48);
    expect(r.lignes.every(l => l.length === 7)).toBeTrue();
    expect(r.lignes[13]).toEqual(['Infirmière (C. Gross)', 'vide', 'vide', 'vide', 'Infirmière (C. Gross)', 'vide', 'vide']);
  });
});

describe('Grammaire FICHIER = TITRE EN_TETE 47(LIGNE CRLF) LIGNE', () => {
  it('rejette 47 ou 49 LIGNE', () => {
    expect(analyser(fichier({ lignes: Array.from({ length: 47 }, () => LIGNE_VIDE) }))).toBeNull();
    expect(analyser(fichier({ lignes: Array.from({ length: 49 }, () => LIGNE_VIDE) }))).toBeNull();
  });

  it('rejette un CRLF après la dernière LIGNE', () => {
    expect(analyser(fichier() + '\r\n')).toBeNull();
  });

  it('rejette un texte vide', () => {
    expect(analyser('')).toBeNull();
  });
});

describe('Grammaire TITRE = \'### \' VCHAR \'.\' TEXTE \' -- \' TEXTE CRLF', () => {
  it('rejette l\'absence de "### "', () => {
    expect(analyser(fichier({ titre: 'M. Alberti -- 55 bis' }))).toBeNull();
  });
  it('rejette l\'absence de VCHAR \'.\' (ex. "Mme Dupont")', () => {
    expect(analyser(fichier({ titre: '### Mme Dupont -- 3, rue Y' }))).toBeNull();
  });
  it('rejette un ACCENT à la place du VCHAR (ex. "É. Dupont")', () => {
    expect(analyser(fichier({ titre: '### É. Dupont -- 3, rue Y' }))).toBeNull();
  });
  it('rejette l\'absence de " -- "', () => {
    expect(analyser(fichier({ titre: '### M. Alberti 55 bis' }))).toBeNull();
  });
  it('rejette un TEXTE vide', () => {
    expect(analyser(fichier({ titre: '### M. -- 55 bis' }))).toBeNull();
    expect(analyser(fichier({ titre: '### M. Alberti -- ' }))).toBeNull();
  });
  it('accepte un ACCENT dans les TEXTE', () => {
    expect(analyser(fichier({ titre: '### C. Gross -- Infirmière' }))).not.toBeNull();
  });
});

describe('Grammaire EN_TETE', () => {
  it('rejette un en-tête différent', () => {
    expect(analyser(fichier({ enTete: 'lun;mar;mer;jeu;ven;sam;dim' }))).toBeNull();
    expect(analyser(fichier({ enTete: 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche;' }))).toBeNull();
  });
  it('est insensible à la casse (RFC 5234, § 2.3)', () => {
    expect(analyser(fichier({ enTete: 'LUNDI;Mardi;mercredi;jeudi;vendredi;samedi;dimanche' }))).not.toBeNull();
  });
});

describe('Grammaire LIGNE = 7(CONTENU \';\')', () => {
  it('rejette 6 ou 8 CONTENU', () => {
    expect(analyser(fichier({ lignes: avecLigne(0, 'vide;vide;vide;vide;vide;vide;') }))).toBeNull();
    expect(analyser(fichier({ lignes: avecLigne(0, 'vide;vide;vide;vide;vide;vide;vide;vide;') }))).toBeNull();
  });
  it('rejette l\'absence du \';\' final', () => {
    expect(analyser(fichier({ lignes: avecLigne(0, 'vide;vide;vide;vide;vide;vide;vide') }))).toBeNull();
  });
  it('rejette du texte après le 7e \';\'', () => {
    expect(analyser(fichier({ lignes: avecLigne(0, 'vide;vide;vide;vide;vide;vide;vide;8h') }))).toBeNull();
  });
  it('rejette un CONTENU vide (TEXTE_SAUF_SEPARATEUR = 1*(...))', () => {
    expect(analyser(fichier({ lignes: avecLigne(0, ';vide;vide;vide;vide;vide;vide;') }))).toBeNull();
  });
});

describe('Grammaire ACCENT', () => {
  it('accepte les 32 caractères de la liste', () => {
    const accents = 'àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇ';
    expect(accents.length).toBe(32);
    expect(analyser(fichier({ lignes: avecLigne(0, `${accents};vide;vide;vide;vide;vide;vide;`) }))).not.toBeNull();
  });
  it('rejette un caractère non ASCII absent de la liste', () => {
    ['œ', 'ñ', '€', 'á'].forEach(c => {
      expect(analyser(fichier({ lignes: avecLigne(0, `S${c};vide;vide;vide;vide;vide;vide;`) }))).toBeNull();
    });
  });
});

describe('Règles de base ABNF (RFC 5234)', () => {
  it('CRLF : rejette les fins de ligne LF', () => {
    expect(analyser(fichier().replace(/\r\n/g, '\n'))).toBeNull();
  });
});

describe('Fichiers fournis par le client', () => {
  FICHIERS_CONFORMES.forEach(f => {
    it(`accepte ${f}`, () => {
      const r = lireFichier(path.join(DATA, f));
      expect(r).not.toBeNull();
      expect(r.lignes.length).toBe(48);
    });
  });

  it('rejette S20_Int_Gross.pla (ligne 18 : "8h" après le 7e \';\'), comme confirmé par Command Blocks', () => {
    expect(lireFichier(path.join(DATA, 'planningInterv/S20_Int_Gross.pla'))).toBeNull();
  });

  it('restitue le contenu de S20_Dom_Alberti.pla', () => {
    const r = lireFichier(path.join(DATA, 'planningDom/S20_Dom_Alberti.pla'));
    expect(r.titre).toBe('### M. Alberti -- 55 bis, rue Pinel, 99117 Tiloint');
    expect(r.lignes[13]).toEqual(['Infirmière (C. Gross)', 'vide', 'vide', 'vide', 'Infirmière (C. Gross)', 'vide', 'vide']);
  });
});
