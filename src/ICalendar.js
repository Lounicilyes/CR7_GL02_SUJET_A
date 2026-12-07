'use strict';

// Export iCalendar (RFC 5545) - exigences S1, S7.
//
// Export : chaque intervention (suite de créneaux identiques) devient un VEVENT.
// Si le planning couvre plusieurs semaines (ex. S21_52), l'événement est répété
// chaque semaine avec une règle RRULE:FREQ=WEEKLY;COUNT=n.
// Les heures sont écrites en heure locale avec TZID=Europe/Paris, ce que Thunderbird,
// Zimbra et Google Agenda savent lire.

const { Planning } = require('./Planning');
const { JOURS, NB_CRENEAUX } = require('./Creneau');

// ---------- utilitaires de dates ----------

// lundi de la semaine ISO `semaine` de l'année `annee`
function lundiSemaineISO(annee, semaine) {
  const quatreJanvier = new Date(Date.UTC(annee, 0, 4));
  const jour = (quatreJanvier.getUTCDay() + 6) % 7; // 0 = lundi
  const lundi = new Date(quatreJanvier);
  lundi.setUTCDate(quatreJanvier.getUTCDate() - jour + (semaine - 1) * 7);
  return lundi;
}

function semaineISO(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const jour = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - jour + 3); // jeudi de la même semaine
  const annee = d.getUTCFullYear();
  const premierJeudi = new Date(Date.UTC(annee, 0, 4));
  return { annee, semaine: 1 + Math.round(((d - premierJeudi) / 86400000 - 3 + ((premierJeudi.getUTCDay() + 6) % 7)) / 7) };
}

const pad = (n, l = 2) => String(n).padStart(l, '0');

function formatDateLocale(date, indice) {
  // indice de créneau -> heure ; 48 = minuit du jour suivant
  const d = new Date(date);
  if (indice === NB_CRENEAUX) { d.setUTCDate(d.getUTCDate() + 1); indice = 0; }
  return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) +
    'T' + pad(Math.floor(indice / 2)) + (indice % 2 ? '30' : '00') + '00';
}

function formatUTC(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// ---------- écriture ----------

// échappement des valeurs TEXT (RFC 5545 §3.3.11)
function echapper(texte) {
  return texte.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// pliage des lignes à 75 octets (RFC 5545 §3.1)
function plier(ligne) {
  const octets = Buffer.from(ligne, 'utf8');
  if (octets.length <= 75) return ligne;
  const morceaux = [];
  let courant = '';
  let taille = 0;
  for (const ch of ligne) {
    const t = Buffer.byteLength(ch, 'utf8');
    const max = morceaux.length === 0 ? 75 : 74; // l'espace de continuation compte
    if (taille + t > max) { morceaux.push(courant); courant = ''; taille = 0; }
    courant += ch;
    taille += t;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

/**
 * @param {Planning} planning
 * @param {object} options  annee (défaut : année courante), semaine (pour n'exporter qu'une semaine)
 * @returns {string} contenu du fichier .ics
 */
function versICalendar(planning, options = {}) {
  const annee = options.annee || new Date().getFullYear();
  let debut = planning.semaines ? planning.semaines.debut : 1;
  let nbSemaines = planning.semaines ? planning.semaines.fin - planning.semaines.debut + 1 : 1;
  if (options.semaine) {
    if (planning.semaines && (options.semaine < planning.semaines.debut || options.semaine > planning.semaines.fin)) {
      throw new Error('la semaine ' + options.semaine + ' n\'est pas couverte par ce planning (' + planning.libelleSemaines() + ')');
    }
    debut = options.semaine;
    nbSemaines = 1;
  } else if (!planning.semaines && !options.semaine) {
    // pas d'information de semaine : on part de la semaine en cours, sans répétition
    debut = semaineISO(new Date()).semaine;
  }

  const lundi = lundiSemaineISO(annee, debut);
  const maintenant = formatUTC(new Date());
  const lignes = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CR7//Planning Adom//FR',
    'CALSCALE:GREGORIAN',
    // RFC 5545 §3.6.5 : un TZID utilisé doit être décrit par un VTIMEZONE
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Paris',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'DTSTART:19700329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'DTSTART:19701025T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  planning.interventions().forEach((iv, n) => {
    const jourDate = new Date(lundi);
    jourDate.setUTCDate(lundi.getUTCDate() + iv.jour);
    const lieu = planning.type === 'domicile' ? planning.info : (iv.contenu.match(/\(([^()]*)\)\s*$/) || [])[1];
    lignes.push(
      'BEGIN:VEVENT',
      'UID:' + [planning.cle().replace(/[^a-z0-9]+/g, '-'), annee, debut, n].join('-') + '@planning-adom',
      'DTSTAMP:' + maintenant,
      'DTSTART;TZID=Europe/Paris:' + formatDateLocale(jourDate, iv.debut),
      'DTEND;TZID=Europe/Paris:' + formatDateLocale(jourDate, iv.fin),
      'SUMMARY:' + echapper(iv.contenu),
      'DESCRIPTION:' + echapper('Planning de ' + planning.nom + ' (' + planning.info + ')'),
    );
    if (lieu) lignes.push('LOCATION:' + echapper(lieu));
    if (nbSemaines > 1) lignes.push('RRULE:FREQ=WEEKLY;COUNT=' + nbSemaines);
    lignes.push('END:VEVENT');
  });

  lignes.push('END:VCALENDAR');
  return lignes.map(plier).join('\r\n') + '\r\n';
}

module.exports = { versICalendar, lundiSemaineISO, semaineISO };
