# Planning Adom : traitement des plannings PlanInfo

Projet GL02 A26, sujet A. Équipe **CR7**.
Logiciel réalisé d'après le cahier des charges de l'équipe **Command Blocks**, version 1.1.0.0, reçue le 03/12/2026 après nos questions.

L'outil s'utilise en ligne de commande, en JavaScript (Node.js). Il complète PlanInfo sans modifier les plannings. Il les **importe** (S2), les **affiche** (S5), **détecte les conflits** (S3), calcule des **statistiques avec une visualisation Vega-Lite** (S4) et les **échange au format iCalendar** RFC 5545 (S1, S6, S7).

---

## 1. Installation

Il faut **Node.js 18 ou plus récent** (`node --version`). Aucune bibliothèque externe n'est nécessaire, donc pas de `npm install` à faire.

```
cd A_CR7_l2
node cli.js aide
```

Les tests se lancent avec :

```
npm test
```

(il y a 42 tests, avec le lanceur intégré de Node `node:test`)

## 2. Utilisation

```
node cli.js <commande> [arguments] [options]
```

Les plannings importés sont copiés dans le dossier `plannings/` du répertoire courant (le dépôt local). Toutes les autres commandes travaillent sur ce dépôt.

| Commande | Exigence | Rôle |
|---|---|---|
| `importer <fichiers\|dossiers>` | S2, S7 | importe les plannings valides dans le dépôt local. Accepte aussi un `.ics`, converti en `.pla` |
| `afficher <nom>` | S5 | affiche un planning importé |
| `conflits` | S3 | détecte les conflits entre les plannings importés |
| `stats <nom>` | S4 | statistiques et visualisation pour un bénéficiaire ou un employé, sur une semaine, un mois ou une année au choix |
| `exporter <nom>` | S1, S7 | exporte un planning importé au format iCalendar (`.ics`) |
| `calendrier <nom>` | S6 | option « Ajouter à mon calendrier » : crée le `.ics` et indique comment l'ajouter au service choisi |

| Option | Utilisée par | Rôle |
|---|---|---|
| `--semaine n` | `afficher`, `exporter`, `calendrier`, `stats`, import `.ics` | semaine voulue (sert aussi à choisir parmi plusieurs plannings d'une même personne) |
| `--mois m --annee aaaa` | `stats` | mois étudié |
| `--annee aaaa` | `stats` | année étudiée |
| `--annee aaaa` | `exporter`, `calendrier`, import `.ics` | année des dates iCalendar (défaut : année en cours) |
| `--service nom` | `calendrier` | service choisi : `google`, `thunderbird`, `zimbra` ou `telephone` |
| `--vega fichier.json` | `stats` | enregistre la visualisation intégrable (spécification Vega-Lite) |
| `--nom`, `--info`, `--type dom\|int` | import `.ics` | titre et type du planning créé |

Une option inconnue est signalée par un message d'erreur.

### Exemple de session avec les données fournies

```
node cli.js importer data                 # importe les 5 fichiers valides, S20_Int_Gross.pla est refusé
node cli.js conflits                      # "Aucun conflit" sur les données d'Adom
node cli.js afficher "M. Alberti" --semaine 20
node cli.js stats "M. Alberti" --semaine 20
node cli.js stats "M. Alberti" --mois 5 --annee 2027 --vega alberti.json
node cli.js stats "C. Gross" --annee 2027
node cli.js exporter "C. Gross" --semaine 21 --annee 2027
node cli.js calendrier "C. Gross" --semaine 21 --annee 2027 --service thunderbird
node cli.js importer S21_52_Int_Gross.ics --nom "C. Gross" --info "Infirmière" --semaine 21 --annee 2027
```

### Codes de retour

| Code | Signification |
|---|---|
| 0 | succès |
| 1 | erreur, ou fichier refusé |

## 3. Ce que fait chaque fonctionnalité

**Messages du cahier** : ils sont affichés mot pour mot.
- « Impossible de télécharger le planning » (S1)
- « Impossible d’importer le planning » (S2)
- « Aucun conflit » (S3)
- « Aucun planning importé » et « Bénéficiaire ou employé inexistant » (S4)
- « Planning inexistant » (S5)
- « Impossible d’ajouter le planning » (S6)

**Lecture des `.pla` (S8, S11)** : `src/PlaParser.js` applique à la lettre la grammaire ABNF du cahier des charges v1.1.0.0 :
- un titre `### X. Nom -- info`, avec **un seul** caractère avant le point ;
- l'en-tête des 7 jours, insensible à la casse comme toute chaîne ABNF ;
- 48 lignes de 7 cases terminées par `;` ;
- des lignes séparées par CRLF, **sans** CRLF après la dernière (`47(LIGNE CRLF) LIGNE`) ;
- seuls les caractères `WSP`, `VCHAR` (ASCII visible) et ceux de la règle `ACCENT` sont autorisés.

Tout fichier non conforme est refusé avec « Impossible d’importer le planning ».

**Affichage (S5)** : le planning importé est affiché jour par jour, une intervention par ligne avec ses heures de début et de fin.

**Conflits (S3)** : l'analyse porte sur les plannings importés (précondition de S3). On ne compare que des plannings qui portent sur des semaines communes. Trois cas sont signalés :
1. **double réservation** : un intervenant est prévu au même moment dans deux domiciles ;
2. **incohérence domicile → intervenant** : le domicile attend un intervenant, mais le planning de l'intervenant dit qu'il est ailleurs ou libre ;
3. **incohérence intervenant → domicile** : le cas inverse.

Les créneaux consécutifs d'un même conflit sont regroupés en une plage horaire.

**Statistiques et visualisations (S4)** : elles portent sur les plannings importés. Pour la personne et la période choisies, le logiciel affiche :
- le nombre d'interventions prévues sur la période ;
- les interventions **par semaine** ;
- **par jour** : le nombre d'interventions et le nombre d'intervenants différents (planning de domicile) ou de bénéficiaires différents (planning d'intervenant) ;
- les interventions **par domicile**.

`--vega` enregistre la visualisation intégrable : une spécification Vega-Lite avec trois graphiques (interventions par semaine, par jour et par domicile). On peut l'intégrer à une page web avec vega-embed, ou l'ouvrir dans https://vega.github.io/editor/.

**iCalendar (S1, S6, S7)** :
- **À l'export**, chaque intervention devient un `VEVENT`. Les heures sont données dans le fuseau `Europe/Paris`, décrit par un `VTIMEZONE`. Si le planning couvre plusieurs semaines, l'événement est répété avec `RRULE:FREQ=WEEKLY;COUNT=n`. Les lignes sont pliées à 75 octets et les textes échappés. Le fichier `<nom du planning>.ics` est créé dans le répertoire courant.
- **À l'import**, les événements sont replacés dans la grille de 48 créneaux, arrondis à la demi-heure. Cela fonctionne avec les heures UTC, les lignes pliées, `DTEND` ou `DURATION`, et les règles hebdomadaires si l'on filtre une semaine avec `--semaine`.
- Un aller-retour `.pla` → `.ics` → `.pla` redonne la même grille (vérifié par les tests). Le `.ics` produit a aussi été relu sans erreur par une bibliothèque iCalendar indépendante (Python `icalendar`).

## 4. Données de test

- `data/` contient le jeu de données de référence fourni par Adom (6 fichiers).
- `S20_Int_Gross.pla` sert à vérifier le refus d'un fichier invalide.
- Les tests de `test/` construisent aussi des plannings qui contiennent volontairement des conflits (`fixtures/outils.js`).

## 5. Précisions par rapport au cahier des charges

### Points tranchés par Command Blocks (mail du 03/12/2026, cahier v1.1.0.0)

| Point | Décision |
|---|---|
| CRLF après la dernière ligne, accents | Grammaire corrigée : pas de CRLF après la dernière ligne, accents de la règle `ACCENT` autorisés. |
| `S20_Int_Gross.pla` (texte « 8h » après le 7e `;`, ligne 18) | **Refusé** avec « Impossible d’importer le planning ». |
| S4 « Planning incomplet » | Un planning qui n'a pas 48 lignes de 7 cases ne respecte pas la grammaire : il est refusé **dès l'import** et ne peut pas arriver jusqu'aux statistiques. |

### Éléments d'interface graphique

« Cliquer sur le bouton… », « Aller dans la rubrique… » et « Être connecté » (S1 à S6) décrivent une interface graphique. Conformément à S10 et à la remarque de S6, ils sont remplacés par des commandes : `exporter`, `importer`, `conflits`, `stats`, `afficher` et `calendrier`. La connexion et les rôles ne sont pas gérés : ils relèvent du futur portail web.

### Décisions prises par l'équipe CR7

Le cahier des charges ne précise pas les points ci-dessous, alors que S1 à S7 ne peuvent pas être réalisés sans eux. **L'équipe CR7 les a tranchés seule, sans consulter Command Blocks.**

| Point | Décision de l'équipe CR7 |
|---|---|
| Où sont gardés les plannings importés (S2 : « un fichier contenant le planning est créé et peut être récupéré ») | Ils sont copiés dans le dossier `plannings/` du répertoire courant. `afficher`, `conflits`, `stats`, `exporter` et `calendrier` ne travaillent que sur ce dossier. |
| Import de plusieurs plannings en une commande (S2) | Sous chaque « Impossible d’importer le planning », le chemin du fichier refusé est indiqué. |
| Type de planning (domicile ou intervenant) et semaines couvertes | Déduits du nom du fichier : `_Dom_` ou `_Int_`, et le préfixe `S20_` ou `S21_52_`. Si le nom ne contient ni `_Dom_` ni `_Int_`, le type est deviné d'après le contenu des cases. |
| Plusieurs plannings pour une même personne (S1, S5, S6) | `--semaine` désigne celui qui couvre la semaine voulue. Si plusieurs plannings correspondent, ils sont listés. |
| Numéros de semaine et année | Ce sont des semaines ISO 8601. Les fichiers PlanInfo ne donnent pas d'année : elle est choisie par l'utilisateur avec `--annee`. |
| Personne présente dans une case | Planning de domicile : texte entre parenthèses (`Infirmière (C. Gross)` → `C. Gross`). Planning d'intervenant : texte avant la parenthèse. Les noms sont comparés sans tenir compte des points, des accents ni des majuscules. |
| Définition d'une intervention (S4, S5, S7) | Une suite de créneaux consécutifs identiques d'un même jour. Par exemple, 1h30 de ménage fait 3 créneaux mais compte pour **une** intervention. |
| Définition d'un conflit (S3) | Les trois cas décrits en section 3. |
| S4 « semaine / mois / année » et « chaque jour » | « Chaque jour » désigne chaque date de la période. Chaque date est rattachée au planning qui couvre sa semaine ISO. Une semaine choisie seule (sans année) se lit du lundi au dimanche. |
| S4 « par domicile » | Pour un bénéficiaire, son propre domicile. Pour un employé, le bénéficiaire chez qui a lieu chaque intervention. |
| S4 : jours sans planning | Une date que ne couvre aucun planning importé de la personne n'est pas comptée. Leur nombre est affiché (« Jours sans planning importé »). Par exemple, en 2027, les 1er, 2 et 3 janvier sont en semaine ISO 53, qu'aucun planning ne couvre. Si aucune date de la période n'est couverte, le message est « Aucun planning de … pour la période : … ». |
| S6 « ajouté au service de calendrier choisi » | L'utilisateur choisit le service avec `--service`. L'outil produit un fichier `.ics` standard (RFC 5545) et indique comment l'ajouter à ce service. Il n'y a pas d'envoi automatique, qui demanderait des comptes et des autorisations sur chaque service. |
| Import `.ics` (S7) | Les heures sont arrondies à la demi-heure (début vers le bas, fin vers le haut). Un événement sans fin occupe un créneau. Si deux événements se chevauchent sur un créneau, on garde le premier et on affiche un avertissement. Un `;` dans un titre d'événement est remplacé par `,`, un caractère non autorisé par `?`, et un titre absent ou égal à « vide » par « intervention ». Les événements sur toute la journée sont ignorés. Sans `--nom`, `--info` ou `--type`, le planning créé s'appelle `X. Inconnu`, a pour info « importé depuis iCalendar » et est de type intervenant. |

## 6. Organisation du code

```
cli.js                 interface en ligne de commande (S10)
src/Creneau.js         type Créneau : jour, demi-heure, contenu (S11)
src/Planning.js        type Planning (grille 48 x 7), interventions, sérialisation .pla
src/PlaParser.js       analyse des fichiers .pla selon la grammaire ABNF (S8)
src/depot.js           dépôt local des plannings importés (S2)
src/conflits.js        détection des conflits (S3)
src/statistiques.js    statistiques et spécification Vega-Lite (S4)
src/ICalendar.js       export et import RFC 5545 (S1, S6, S7)
test/                  tests unitaires (node --test)
fixtures/              fonctions d'aide pour construire des plannings de test
data/                  jeu de données fourni par Adom
```
