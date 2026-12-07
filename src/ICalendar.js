'use strict';

// Export et import iCalendar (RFC 5545) - exigences S1, S6, S7.
//
// Export : chaque intervention (suite de créneaux identiques) devient un VEVENT.
// Si le planning couvre plusieurs semaines (ex. S21_52), l'événement est répété
// chaque semaine avec une règle RRULE:FREQ=WEEKLY;COUNT=n.
// Les heures sont écrites en heure locale avec TZID=Europe/Paris, ce que Thunderbird,
// Zimbra et Google Agenda savent lire.

const { Planning } = require('./Planning');
const { JOURS, NB_CRENEAUX } = require('./Creneau');

const ACCENTS = 'àâäéèêëîïôöùûüÿçÀÂÄÉÈÊËÎÏÔÖÙÛÜŸÇ';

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

// ---------- lecture ----------

function deplier(texte) {
  return texte.replace(/\r?\n[ \t]/g, '');
}

function desechapper(v) {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
}

// "20261207T083000" / "20261207T083000Z" / "20261207" -> {date (minuit UTC), minutes}
function lireDate(valeur, params) {
  const m = valeur.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) throw new Error('date iCalendar invalide : ' + valeur);
  let [, a, mo, j, h = '00', mi = '00', , z] = m;
  let d = new Date(Date.UTC(+a, +mo - 1, +j, +h, +mi));
  if (z) {
    // heure UTC -> heure de Paris
    const local = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const utc = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }));
    d = new Date(d.getTime() + (local - utc));
  }
  const toutLaJournee = params.includes('VALUE=DATE') || !m[4];
  return {
    date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    toutLaJournee,
  };
}

function lireEvenements(texte) {
  const lignes = deplier(texte).split(/\r?\n/);
  if (!lignes.some(l => l.trim() === 'BEGIN:VCALENDAR')) throw new Error('ce n\'est pas un fichier iCalendar (BEGIN:VCALENDAR absent)');
  const evts = [];
  let courant = null;
  for (const brut of lignes) {
    const l = brut.trimEnd();
    if (!l) continue;
    if (l === 'BEGIN:VEVENT') { courant = {}; continue; }
    if (l === 'END:VEVENT') { if (courant) evts.push(courant); courant = null; continue; }
    const deuxPoints = l.indexOf(':');
    if (deuxPoints < 0) continue;
    const [nom, ...params] = l.slice(0, deuxPoints).split(';');
    const valeur = l.slice(deuxPoints + 1);
    if (!courant) continue;
    courant[nom.toUpperCase()] = { valeur, params: params.map(p => p.toUpperCase()) };
  }
  return evts;
}

// le texte d'une case ne doit contenir que des caractères autorisés par la grammaire .pla, sans ';'
function nettoyerCase(texte) {
  let res = '';
  for (const ch of texte) {
    const c = ch.codePointAt(0);
    if (ch === ';') res += ',';
    else if (ch === ' ' || ch === '\t' || (c >= 0x21 && c <= 0x7e) || ACCENTS.includes(ch)) res += ch;
    else res += '?';
  }
  res = res.trim();
  return res === '' || res === 'vide' ? 'intervention' : res;
}

function couvreSemaine(evt, debut, annee, semaine) {
  const s = semaineISO(debut);
  if (s.annee === annee && s.semaine === semaine) return true;
  if (!evt.RRULE) return false;
  const regle = Object.fromEntries(evt.RRULE.valeur.split(';').map(p => p.split('=')));
  if (regle.FREQ !== 'WEEKLY') return false;
  const intervalle = Number(regle.INTERVAL || 1);
  const cible = lundiSemaineISO(annee, semaine);
  const lundiDebut = lundiSemaineISO(s.annee, s.semaine);
  const ecart = Math.round((cible - lundiDebut) / (7 * 86400000));
  if (ecart < 0 || ecart % intervalle) return false;
  if (regle.COUNT && ecart / intervalle >= Number(regle.COUNT)) return false;
  if (regle.UNTIL && cible > lireDate(regle.UNTIL, []).date) return false;
  return true;
}

/**
 * Construit un planning (grille 48 x 7) à partir d'un fichier iCalendar.
 * @param {string} texte
 * @param {object} options nom, info (titre du planning), semaine + annee (ne garder qu'une semaine)
 * @returns {{planning: Planning, avertissements: string[]}}
 */
function depuisICalendar(texte, options = {}) {
  const evts = lireEvenements(texte);
  const grille = Array.from({ length: NB_CRENEAUX }, () => Array(7).fill('vide'));
  const avertissements = [];
  const annee = options.annee || new Date().getFullYear();

  for (const evt of evts) {
    if (!evt.DTSTART) { avertissements.push('événement sans DTSTART ignoré'); continue; }
    const debut = lireDate(evt.DTSTART.valeur, evt.DTSTART.params);
    if (debut.toutLaJournee) { avertissements.push('événement sur toute la journée ignoré'); continue; }
    if (options.semaine && !couvreSemaine(evt, debut.date, annee, options.semaine)) continue;

    let finMinutes;
    if (evt.DTEND) {
      const fin = lireDate(evt.DTEND.valeur, evt.DTEND.params);
      finMinutes = fin.minutes + Math.round((fin.date - debut.date) / 60000);
    } else if (evt.DURATION) {
      const d = evt.DURATION.valeur.match(/PT(?:(\d+)H)?(?:(\d+)M)?/) || [];
      finMinutes = debut.minutes + Number(d[1] || 0) * 60 + Number(d[2] || 0);
    } else {
      finMinutes = debut.minutes + 30;
    }

    const jour = (debut.date.getUTCDay() + 6) % 7;
    const premier = Math.floor(debut.minutes / 30);
    const dernier = Math.min(NB_CRENEAUX, Math.ceil(finMinutes / 30)); // exclu ; on s'arrête à minuit
    const contenu = nettoyerCase(desechapper(evt.SUMMARY ? evt.SUMMARY.valeur : 'intervention'));
    for (let i = premier; i < Math.max(dernier, premier + 1); i++) {
      if (grille[i][jour] !== 'vide' && grille[i][jour] !== contenu) {
        avertissements.push(JOURS[jour] + ' ' + String(Math.floor(i / 2)).padStart(2, '0') + 'h' + (i % 2 ? '30' : '00') +
          ' : "' + contenu + '" chevauche "' + grille[i][jour] + '" (premier conservé)');
        continue;
      }
      grille[i][jour] = contenu;
    }
  }

  const nom = options.nom || 'X. Inconnu';
  const info = options.info || 'importé depuis iCalendar';
  return { planning: new Planning({ nom, info, grille, fichier: options.fichier || null }), avertissements };
}

module.exports = { versICalendar, depuisICalendar, lundiSemaineISO, semaineISO };
