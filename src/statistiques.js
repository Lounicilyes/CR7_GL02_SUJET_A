'use strict';

// S4 : générer des visualisations intégrables : interventions par semaine, par jour et par domicile.
// L'utilisateur choisit un bénéficiaire ou un employé et une semaine, un mois ou une année.
// Le logiciel compte le nombre d'interventions prévues sur la période et le nombre d'intervenants
// différents (planning de domicile) ou de bénéficiaires différents (planning d'intervenant)
// présents chaque jour, puis affiche les résultats.
//
// Décisions de l'équipe CR7 (le cahier ne le précise pas) :
//  - les numéros de semaine des plannings sont des semaines ISO 8601 ;
//  - "chaque jour" désigne chaque date de la période. Une date est rattachée au planning qui couvre
//    sa semaine ISO. Pour une semaine choisie sans année, les jours sont lundi ... dimanche ;
//  - "domicile" : pour un planning de domicile, le domicile du bénéficiaire ; pour un planning
//    d'intervenant, le bénéficiaire chez qui a lieu l'intervention.

const { normaliserNom } = require('./Planning');
const { JOURS } = require('./Creneau');
const { semaineISO } = require('./ICalendar');

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

class ErreurStats extends Error {}

/**
 * Jours de la période choisie.
 * @param {object} periode {semaine} ou {mois, annee} ou {annee}
 * @returns {{jours: {semaine: number, jourSemaine: number, date: string|null, libelle: string}[], libelle: string}}
 */
function joursDeLaPeriode({ semaine, mois, annee } = {}) {
  if (semaine) {
    return {
      jours: JOURS.map((nom, j) => ({ semaine, jourSemaine: j, date: null, libelle: nom })),
      libelle: 'semaine ' + semaine,
    };
  }
  if (!annee) throw new Error('choisissez une semaine, un mois ou une année');
  const debut = new Date(Date.UTC(annee, mois ? mois - 1 : 0, 1));
  const fin = mois ? new Date(Date.UTC(annee, mois, 1)) : new Date(Date.UTC(annee + 1, 0, 1));
  const jours = [];
  for (const d = new Date(debut); d < fin; d.setUTCDate(d.getUTCDate() + 1)) {
    const j = (d.getUTCDay() + 6) % 7;
    const date = d.toISOString().slice(0, 10);
    jours.push({ semaine: semaineISO(d).semaine, jourSemaine: j, date, libelle: date + ' ' + JOURS[j] });
  }
  return { jours, libelle: mois ? MOIS[mois - 1] + ' ' + annee : 'année ' + annee };
}

/**
 * @param {import('./Planning').Planning[]} plannings tous les plannings importés
 * @param {string} personne nom du bénéficiaire ou de l'employé ("M. Alberti", "C. Gross")
 * @param {object} periode {semaine} ou {mois, annee} ou {annee}
 */
function calculerStatistiques(plannings, personne, periode = {}) {
  if (plannings.length === 0) throw new ErreurStats('Aucun planning importé');
  const cle = normaliserNom(personne);
  const siens = plannings.filter(p => p.cle() === cle);
  if (siens.length === 0) throw new ErreurStats('Bénéficiaire ou employé inexistant');

  const { jours, libelle } = joursDeLaPeriode(periode);
  const parJour = [];
  const domiciles = new Map(); // nom normalisé -> {domicile, interventions}
  let joursSansPlanning = 0;

  for (const jour of jours) {
    const p = siens.find(pl => !pl.semaines || (pl.semaines.debut <= jour.semaine && jour.semaine <= pl.semaines.fin));
    if (!p) { joursSansPlanning++; continue; }
    const ivs = p.interventions().filter(iv => iv.jour === jour.jourSemaine);
    const personnes = new Set(ivs.map(iv => normaliserNom(p.personneDansCase(iv.contenu))));
    parJour.push({ ...jour, interventions: ivs.length, personnes: personnes.size });

    for (const iv of ivs) {
      const domicile = p.type === 'domicile' ? p.nom : p.personneDansCase(iv.contenu);
      const k = normaliserNom(domicile);
      if (!domiciles.has(k)) domiciles.set(k, { domicile, interventions: 0 });
      domiciles.get(k).interventions++;
    }
  }
  if (parJour.length === 0) {
    throw new ErreurStats('Aucun planning de ' + siens[0].nom + ' pour la période : ' + libelle);
  }

  const parSemaine = [];
  for (const j of parJour) {
    const derniere = parSemaine[parSemaine.length - 1];
    if (derniere && derniere.semaine === j.semaine) derniere.interventions += j.interventions;
    else parSemaine.push({ semaine: j.semaine, interventions: j.interventions });
  }

  return {
    personne: siens[0].nom,
    type: siens[0].type,
    periode: libelle,
    total: parJour.reduce((s, j) => s + j.interventions, 0),
    parSemaine,
    parJour,
    parDomicile: [...domiciles.values()],
    joursSansPlanning,
  };
}

function formaterStatistiques(st) {
  const qui = st.type === 'domicile' ? 'intervenants' : 'bénéficiaires';
  const largeur = Math.max(...st.parJour.map(j => j.libelle.length), 4) + 2;
  const lignes = [
    'Statistiques pour ' + st.personne + ' (' + st.type + ')',
    'Période : ' + st.periode,
    '',
    'Interventions prévues sur la période : ' + st.total,
  ];
  if (st.joursSansPlanning) lignes.push('Jours sans planning importé : ' + st.joursSansPlanning);
  lignes.push('', 'Par semaine :');
  for (const s of st.parSemaine) lignes.push('  semaine ' + String(s.semaine).padStart(2) + ' : ' + s.interventions);
  lignes.push('', 'Par jour :', '  ' + 'jour'.padEnd(largeur) + qui.padEnd(15) + 'interventions');
  for (const j of st.parJour) lignes.push('  ' + j.libelle.padEnd(largeur) + String(j.personnes).padEnd(15) + j.interventions);
  lignes.push('', 'Par domicile :');
  for (const d of st.parDomicile) lignes.push('  ' + d.domicile + ' : ' + d.interventions);
  return lignes.join('\n');
}

// Spécification Vega-Lite (v5) : interventions par semaine, par jour et par domicile
function specVegaLite(st) {
  const qui = st.type === 'domicile' ? 'Intervenants différents' : 'Bénéficiaires différents';
  const avecDates = st.parJour.some(j => j.date);
  return {
    $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
    title: 'Interventions - ' + st.personne + ' - ' + st.periode,
    vconcat: [
      {
        title: 'Interventions par semaine',
        width: 600,
        data: { values: st.parSemaine },
        mark: 'bar',
        encoding: {
          x: { field: 'semaine', type: 'ordinal', title: 'Semaine', axis: { labelAngle: 0 } },
          y: { field: 'interventions', type: 'quantitative', title: 'Interventions', axis: { tickMinStep: 1 } },
          tooltip: [{ field: 'semaine' }, { field: 'interventions' }],
        },
      },
      {
        title: 'Interventions par jour',
        width: 600,
        data: { values: st.parJour.map(j => ({ jour: avecDates ? j.date : j.libelle, interventions: j.interventions, personnes: j.personnes })) },
        mark: 'bar',
        encoding: {
          x: avecDates
            ? { field: 'jour', type: 'temporal', title: 'Jour' }
            : { field: 'jour', type: 'nominal', sort: JOURS, title: 'Jour', axis: { labelAngle: 0 } },
          y: { field: 'interventions', type: 'quantitative', title: 'Interventions', axis: { tickMinStep: 1 } },
          tooltip: [{ field: 'jour' }, { field: 'interventions' }, { field: 'personnes', title: qui }],
        },
      },
      {
        title: 'Interventions par domicile',
        width: 600,
        data: { values: st.parDomicile },
        mark: 'bar',
        encoding: {
          x: { field: 'domicile', type: 'nominal', title: 'Domicile', axis: { labelAngle: 0 } },
          y: { field: 'interventions', type: 'quantitative', title: 'Interventions', axis: { tickMinStep: 1 } },
          tooltip: [{ field: 'domicile' }, { field: 'interventions' }],
        },
      },
    ],
  };
}

module.exports = { calculerStatistiques, formaterStatistiques, specVegaLite, joursDeLaPeriode, ErreurStats };
