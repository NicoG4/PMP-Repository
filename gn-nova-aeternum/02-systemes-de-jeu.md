# 02 — Systèmes de jeu (règles)

Ce document définit les **règles** que l'application implémente. Le contenu narratif (personnages, intrigues) viendra ensuite et devra s'y conformer.

Principe directeur : **le moins de compteurs possible**. Le jeu repose sur trois grandeurs seulement :

| Grandeur | Portée | Visible par | Rôle |
|----------|--------|-------------|------|
| **Influence** | Faction | Tous (valeur officielle) | Poids politique, conditions de fin |
| **Indice de Conformité Citoyenne (ICC)** | Joueur | Le joueur et le régime | Statut civique, privilèges, ressort comique |
| **Fragments de Vérité** | Collectif | Ceux qui les ont découverts | Progression de l'enquête |

Pas de monnaie en V1 : **les objets et les informations sont la monnaie** (troc, chantage, services).

---

## 1. Rôles et niveaux d'implication

### 1.1 Trois niveaux de joueurs

| Niveau | Part de l'effectif | Pour 24 joueurs | Contenu de départ | Contenu débloqué ensuite |
|--------|--------------------|-----------------|-------------------|--------------------------|
| **Majeur** | ~25 % | 6 | 2 à 3 objectifs, 3 à 4 secrets, 1 à 2 objets clés, 1 faction (+ éventuellement une faction secrète) | +2 à 4 secrets par chapitre |
| **Secondaire** | ~40 % | 10 | 1 mission principale, 1 secondaire, 2 informations importantes, 1 objet | +1 secret ou mission par chapitre |
| **Citoyen** | ~35 % | 8 | 1 micro-mission, 1 objet ou fait convoité, aucun camp | Choix de camp, missions de faction légères |

Règles de conception du contenu (contrôlées par l'outil d'import, voir 05 § 6) :
- Un citoyen n'a **jamais plus de 3 éléments** à retenir au départ.
- Chaque majeur **dépend d'au moins 2 non-majeurs** pour atteindre un objectif.
- Chaque citoyen est **convoité par au moins 2 personnages** de factions différentes.

### 1.2 Identité publique et identité secrète

Chaque personnage possède :
- une **identité publique** : nom, fonction, faction publique, description, celle que donne le scan du badge ;
- éventuellement une **identité secrète** : vraie faction, vraie fonction, liens cachés (doubles agents, émissaires des colonies).

L'application affiche toujours l'identité publique aux autres, sauf si des indices débloquent le reste.

---

## 2. Factions

### 2.1 Structure proposée (gabarit à affiner avec le contenu)

| Faction | Archétype | Rôle ludique | Objectif type |
|---------|-----------|--------------|---------------|
| **Cabinet du Gouverneur** | Pouvoir en place | Défendre le mensonge fondateur, organiser les votes | Maintenir le statu quo, rester populaire |
| **Garde Civique** | Sécurité | Arrêter, surveiller, interroger | Démasquer les « éléments subversifs » |
| **Consortium** (corporations) | Argent | Acheter, corrompre, posséder | Contrôler la ressource cachée / le contact extérieur |
| **Institut Aeternum** (scientifiques) | Savoir | Analyser les preuves, certifier ou falsifier | Prouver ou étouffer une découverte |
| **Écho Officiel** (médias) | Opinion | Diffuser, révéler, faire des scandales | Obtenir *le* scoop, faire basculer l'opinion |
| **Le Réseau** (clandestins) | Vérité | Pirater, révéler, recruter | Prouver l'existence des colonies |
| **Émissaires** (colonies extérieures, cachés) | Inconnu | Infiltration, double jeu | Variable : contact pacifique ou menace |
| **Citoyens tirés au sort** | Peuple | Voter, choisir un camp | Survivre au bal, choisir son avenir |

La faction « Citoyens » est l'état **neutre** par défaut ; un citoyen peut la quitter en rejoignant une faction (recrutement).

### 2.2 Appartenance

- **Publique** (visible par tous après identification) ou **secrète** (visible seulement par le joueur et par ceux qui l'ont découverte).
- Un joueur peut avoir **une faction publique et une faction secrète** (double agent).
- **Recrutement** : un membre d'une faction peut proposer l'adhésion à un citoyen ou un secondaire. Workflow dans 03 § 3.6. Chaque faction a un **quota de recrutements par chapitre** (2 par défaut) pour éviter l'aspiration de tous les citoyens dans la première heure.

### 2.3 Influence de faction

- Échelle de 0 à 100, valeur de départ définie par le scénario (par exemple Cabinet 60, Garde 45, Consortium 50, Institut 35, Écho 30, Réseau 15).
- **Valeur officielle et valeur réelle** : l'application affiche l'influence officielle. Les factions qui contrôlent l'information (Cabinet, Écho) peuvent la *falsifier* (V2). Le Réseau voit la valeur réelle.
- **Sources de variation** :

| Source | Variation type |
|--------|----------------|
| Objectif de faction atteint | +5 à +15 |
| Recrutement | +2 |
| Vote remporté | +5 à +10 selon le vote |
| Scandale révélé (preuve publiée) | -5 à -15 |
| Ajustement MJ | Libre |

- **Rendement décroissant** : au-dessus de 75, chaque gain est divisé par deux (arrondi supérieur). Cela empêche la spirale de domination.
- **Seuils narratifs** : passer sous 20 déclenche un événement de crise de faction ; dépasser 80 déclenche un événement « Excès de pouvoir » (scandale potentiel). Ces seuils sont paramétrables par le scénario.

### 2.4 Popularité et ressources

Le brief demande « influence, popularité, ressources ». Pour rester simple :
- **Popularité** = part des citoyens (non majeurs) qui ont rejoint la faction ou déclaré la soutenir. C'est une valeur **calculée**, pas un compteur de plus.
- **Ressources** = objets détenus par les membres de la faction marqués « ressource de faction » (mandats, fonds, accès). Valeur **calculée** également.

---

## 3. Indice de Conformité Citoyenne (ICC)

Statut personnel, à vocation principalement **comique et sociale**.

| Niveau | Valeur | Effets |
|--------|--------|--------|
| Exemplaire | 5 | Accès au Salon d'Honneur (zone physique), 1 voix bonus à un vote au choix (une fois par soirée) |
| Satisfaisant | 4 | Aucun |
| À surveiller | 3 | Les scans du joueur sont visibles par la Garde (surveillance) |
| Préoccupant | 2 | Droit de vote **suspendu** jusqu'à régularisation |
| Formulaire en cours | 1 | Le joueur doit passer au Bureau des Formalités (scène PNJ) ; il reste libre de tout le reste |

- Départ à 4 (Satisfaisant) pour tous, sauf exceptions scénarisées.
- **Ne descend jamais sous 1 et ne bloque jamais le jeu** : la suspension du vote se lève en remplissant un formulaire absurde (physique) au Bureau des Formalités, qui le valide dans l'application (+1 ICC, jusqu'à 3).
- Variations : décisions de la Garde ou du Cabinet (objets « Rapport de conduite »), comportements scénarisés (scan d'un code interdit), MJ.

---

## 4. Statuts temporaires (sans élimination)

Tous les statuts ont une **durée plafonnée**, s'affichent avec un compte à rebours, et **ouvrent du contenu**.

| Statut | Déclencheur | Durée | Contraintes | Contrepartie (contenu ouvert) |
|--------|-------------|-------|-------------|--------------------------------|
| **KO** | Remise d'une carte « Neutraliseur » (objet) | 3 min | Assis, silencieux, ne peut ni scanner ni être interrogé | À la fin : « Pendant votre inconscience, vous avez entendu… » (une rumeur aléatoire du chapitre) |
| **Arrêté** | Garde Civique : scan du badge + mandat (objet consommé) | 5 min (8 max sur décision MJ) | Se rend en cellule (zone physique), ne peut pas scanner hors de la cellule | QR de la cellule (indice gravé sur le mur, différent par chapitre) + interrogatoire |
| **Interrogé** | Pendant l'arrestation | Durée de la scène | Le suspect doit répondre **sincèrement à une** des 3 questions posées, de son choix | L'interrogateur obtient une info ; le suspect peut mentir sur les deux autres |
| **Sous surveillance** | Garde, ICC ≤ 3, objet « Ordre de surveillance » | Jusqu'à la fin du chapitre | Les rencontres (scans de badges) du joueur apparaissent dans le fil de la Garde | Le joueur surveillé peut l'exploiter (désinformation volontaire) ; un objet « Brouilleur » l'annule |
| **Privilège suspendu** | ICC 2, sanction | Jusqu'à régularisation ou fin du chapitre | Vote suspendu ou accès à une zone retiré | Scène au Bureau des Formalités |
| **Immunisé** | Automatique après une arrestation | 25 min | Ne peut pas être arrêté | — |
| **Objet confisqué** | Fouille pendant une arrestation ou un KO | Permanente pour l'objet | L'objet change de détenteur | Il peut être récupéré, volé, racheté |

### Fouille

- **Physique** : la personne fouillée remet elle-même un objet physique demandé (« Avez-vous un objet de type document ? »). Les objets cachés dans les poches restent cachés si la personne ne les mentionne pas… sauf si la question est précise. Règle simple : *on remet ce qui est explicitement nommé*.
- **Numérique** (dans l'application, V2) : l'agent qui fouille reçoit une **copie d'un indice** du suspect, tiré au hasard parmi les indices **non protégés**. Les secrets critiques d'intrigue sont marqués « protégés » par le scénario et ne peuvent pas fuiter ainsi.

---

## 5. Rencontres et connaissance des personnages

### 5.1 Niveaux de connaissance (par paire observateur → personnage)

| Niveau | Nom | Affichage | Comment l'atteindre |
|--------|-----|-----------|----------------------|
| 0 | **Inconnu** | Silhouette + « ??? Citoyen inconnu » | Par défaut |
| 1 | **Aperçu** | Photo seule (« Individu non identifié ») | Indice contenant une photo (avis de recherche, photo floue, caméra de surveillance), annonce officielle |
| 2 | **Identifié** | Photo + nom public | Scan du badge (rencontre), présentation par un tiers (indice), annonce |
| 3 | **Dossier complet** | Photo + nom + fonction + informations débloquées | Indices de type « dossier » ciblant ce personnage, interrogatoire, déduction |

- Le niveau ne **descend jamais** (sauf effet scénarisé exceptionnel, par exemple « effacement de mémoire »).
- Le **dossier** est composé de **champs révélés individuellement** (fonction réelle, faction secrète, liens, antécédents). Atteindre le niveau 3 ne révèle pas tout : il ouvre le dossier, que les indices remplissent ensuite champ par champ.

### 5.2 Relations découvertes

Le scénario définit des **relations** entre personnages (allié, rival, famille, agent de, recherché par, amant, ancien collègue…) avec un indicateur public ou secret.

Le joueur voit, dans sa vue Relations, uniquement les relations qu'il a **découvertes** (via indices ou déductions), et leur **qualification personnelle** qu'il gère lui-même :
- Étiquettes personnelles posées par le joueur : **Allié**, **Suspect**, **Recherché**, **À recruter**, **Ne pas faire confiance**. Ce sont des notes privées, jamais partagées.

### 5.3 Avis de recherche

Le Cabinet ou la Garde peuvent publier un avis de recherche (objet « Formulaire d'avis de recherche » ou action MJ) : la photo du personnage est diffusée à tous (niveau minimal « Aperçu » pour tous), avec une récompense éventuelle (objet, ICC +1). Celui qui scanne le badge de la cible et l'amène à la Garde déclenche l'arrestation.

---

## 6. Indices, documents et déductions

### 6.1 Types d'éléments d'information

| Type | Support | Exemple |
|------|---------|---------|
| **Indice** | Numérique (journal) | « Le dôme a été réparé de l'extérieur en 2187. » |
| **Document** | Physique + QR (le scan l'enregistre dans le journal) | Lettre, rapport, carte, extrait de registre |
| **Preuve** | Indice ou document marqué « preuve » : peut être *publié* (scandale) | Enregistrement compromettant |
| **Rumeur** | Indice de fiabilité incertaine (peut être fausse) | « On dit que le Ministre ne dort jamais. » |
| **Fragment de vérité** | Indice spécial issu d'une déduction | « Fragment 3/7 : la colonie de Port-Sel est habitée. » |

Chaque indice a une **fiabilité affichée** : *Vérifié*, *Non vérifié*, *Douteux*. Un indice peut être **certifié** par l'Institut (V2), ce qui change sa fiabilité pour son détenteur.

### 6.2 Déductions (cœur de la vérité fragmentée)

Une **déduction** est une recette côté serveur :

```
SI le joueur possède {Indice A, Indice B} (et éventuellement C)
ET le chapitre courant ≥ N
ALORS débloquer « Déduction X » (souvent un Fragment de vérité)
```

- Évaluée automatiquement **à chaque fois qu'un indice entre dans le journal** d'un joueur.
- Les indices A et B sont **distribués à des joueurs différents**, idéalement de factions différentes : l'échange est obligatoire.
- La notification de déduction est un moment fort (« Les pièces s'assemblent… »).
- **Chemins multiples** : chaque fragment critique a au moins 2 recettes alternatives.

### 6.3 Transfert d'indice entre joueurs

Parce qu'il n'y a pas de messagerie, transmettre un indice numérique demande d'être **face à face** :
1. Le joueur A ouvre l'indice et choisit « Transmettre ».
2. L'application de A affiche un QR temporaire (valable 60 s) **ou** A scanne le badge de B.
3. B reçoit une **copie** de l'indice (A le conserve). La provenance (« transmis par… ») est notée.
4. Les indices marqués **« intransmissible »** (souvenirs, intuitions personnelles) ne peuvent pas être transférés : il faut les *raconter*.

Le transfert déclenche l'évaluation des déductions chez B.

### 6.4 La Grande Vérité

- Découpée en **5 à 9 fragments** (7 recommandé).
- Chaque fragment est rattaché à un chapitre minimal (ex. : fragments 1 et 2 en acte I, 3 à 5 en acte II, 6 et 7 en acte III).
- La régie affiche en direct quels fragments ont été découverts, et par combien de joueurs.
- **Filet de sécurité** : le MJ peut déclencher une « fuite » qui donne un fragment à un joueur choisi (ou une diffusion publique).

---

## 7. Objets physiques et codes

### 7.1 Objets

- Chaque objet physique a un **modèle** (ex. : « Carte d'accès niveau 2 ») et des **exemplaires** (l'objet réel, avec son code unique).
- L'exemplaire a un **détenteur** connu de l'application (ou « non attribué / caché dans le décor »).
- Catégories : *document, preuve, badge, accès, outil (mandat, neutraliseur, brouilleur), support de données, objet mystérieux*.

### 7.2 Codes d'activation

Un code est imprimé sur l'objet sous trois formes : **QR** (contenant une URL `https://<domaine>/s/<CODE>`), **code texte** à 6 caractères (alphabet sans ambiguïté : pas de 0/O, 1/I/L) et éventuellement **puce NFC** (V2).

Comportements d'un code (paramétrables) :

| Paramètre | Valeurs | Usage |
|-----------|---------|-------|
| Portée | `par_joueur` (chaque joueur peut l'activer une fois) / `global` (N activations au total) | Un document lisible par tous ses lecteurs, une ressource à usage unique |
| Possession | `aucune` / `transfert` (le scan rend le joueur détenteur) | Objets que l'on se passe de main en main |
| Conditions | faction, chapitre, indice possédé, objet possédé, statut, ICC | « Seul un scientifique comprend ce rapport » |
| Effets si conditions remplies | liste d'effets (voir 03 § 4) | Débloquer, attribuer, avancer… |
| Effets si conditions non remplies | liste d'effets alternative | « Le document est codé. Un membre de l'Institut pourrait le lire. » (piste vers une personne) |

### 7.3 Lieux

Des QR peuvent être placés **dans le décor** (cellule, coffre, bibliothèque, salle des archives). Ils fonctionnent comme des codes, avec des effets dépendant du chapitre (le mur de la cellule ne dit pas la même chose à l'acte I et à l'acte III).

---

## 8. Missions et quêtes

| Type | Attribuée à | Exemple de structure |
|------|-------------|----------------------|
| **Principale** | Un personnage | 3 à 5 étapes, liées à l'intrigue majeure |
| **Secondaire** | Un personnage | 1 à 3 étapes, optionnelle |
| **De faction** | Tous les membres d'une faction | Objectif commun, progression partagée |
| **Ouverture** | Tous | « Recensement : rencontrez 5 citoyens » |
| **Événementielle** | Ciblée par le MJ ou un déclencheur | « Retrouvez l'auteur du message pirate » |

### Validation des étapes

| Mode | Fonctionnement | Exemple |
|------|----------------|---------|
| `auto_code` | Le scan d'un code précis valide | Scanner le coffre |
| `auto_possession` | Posséder un objet ou un indice | Détenir la Preuve n° 4 |
| `auto_compteur` | Atteindre un nombre (rencontres, recrutements) | Rencontrer 5 citoyens |
| `auto_drapeau` | Un drapeau du monde devient vrai | `porte_nord_ouverte = vrai` |
| `declaratif` | Le joueur coche, sans contrôle | « Avez-vous convaincu X ? » (honneur) |
| `validation_mj` | Le joueur demande, le MJ valide | Actions narratives non vérifiables |

Recommandation : privilégier `auto_*` et `declaratif` ; réserver `validation_mj` à moins de 10 % des étapes pour ne pas saturer la régie.

Les missions peuvent avoir des **étapes cachées** (le titre apparaît quand l'étape précédente est validée) et des **issues multiples** (réussie, échouée, trahie).

---

## 9. Votes

### 9.1 Types

| Type | Électeurs | Exemple |
|------|-----------|---------|
| **Référendum** | Tous les joueurs avec droit de vote actif | « Faut-il ouvrir les portes du dôme ? » |
| **Conseil** | Liste restreinte (majeurs, chefs de faction) | « Qui sera nommé Ministre par intérim ? » |
| **Interne de faction** | Membres d'une faction | « Faut-il trahir l'alliance avec le Consortium ? » |
| **Désignation** | Tous, le choix porte sur un personnage (avec photos) | « Qui est le traître ? » |

### 9.2 Règles

- Vote **secret** par défaut, modifiable jusqu'à la clôture.
- **Une personne, une voix**, avec exceptions d'objets (« Voix supplémentaire », ICC Exemplaire).
- Durée : 3 à 10 minutes, compte à rebours visible ; clôture automatique ou manuelle.
- Quorum optionnel.
- **Résultats officiels vs réels** (V2) : si le Cabinet a utilisé un objet « Algorithme de décompte », les résultats officiels peuvent être truqués ; le Réseau peut révéler le vrai résultat (avec preuve). Ressort comique et politique fort, à coût technique faible.
- Chaque option porte des **conséquences** : effets appliqués automatiquement à la clôture (influence, drapeaux du monde, événements).

### 9.3 Égalité

Règle par défaut : le Gouverneur tranche (scène jouée). Paramétrable : option par défaut, ou nouveau tour de 2 minutes.

---

## 10. État du monde, chapitres et fins

### 10.1 Drapeaux du monde

Paires clé → valeur (booléen, nombre, texte) : `etat_urgence`, `porte_nord_ouverte`, `colonie_contactee`, `gouverneur_destitue`, `verite_publique` (nombre de fragments rendus publics)…

Ils servent de conditions aux codes, aux déductions, aux étapes et aux fins.

### 10.2 Chapitres

Le scénario définit les chapitres (Acte 0, I, II, III, Épilogue). Le passage au chapitre suivant :
- est **déclenché par le MJ** (jamais automatique : le rythme se ressent dans la salle) ;
- exécute un **paquet d'effets** préparé : annonce, crise, secrets distribués, codes activés, missions ajoutées.

### 10.3 Fins

Une fin est sélectionnée par **règles ordonnées** évaluées à la clôture du Référendum :

```
1. SI colonie_contactee ET verite_publique ≥ 5 ET vote_final = "ouvrir"  → « L'Aube Extérieure »
2. SI gouverneur_destitue ET influence(Réseau) ≥ 50                       → « La Révolution des Formulaires »
3. SI vote_final = "fermer" ET verite_publique ≤ 2                        → « Le Dôme Éternel »
4. SI influence(Consortium) ≥ 70                                          → « Nova Aeternum SA »
5. sinon                                                                  → « L'Unité Fragile »
```

Et pour chaque joueur, un **épilogue personnel** choisi selon ses objectifs atteints et sa faction finale (texte court, 2 ou 3 phrases), affiché dans l'application à la fin.

---

## 11. Diffusions et événements

| Type | Émetteur affiché | Ton | Exemple |
|------|------------------|-----|---------|
| **Annonce officielle** | Cabinet du Gouverneur | Propagande joyeuse | « Le bal est un succès. Applaudissez. » |
| **Alerte** | Garde Civique | Sécuritaire, absurde | « Un citoyen a été vu en train de réfléchir. Restez calmes. » |
| **Crise** | Système | Urgent, plein écran | « Rupture d'alimentation du dôme secteur 4 » |
| **Flash** | Écho Officiel | Médiatique | « EXCLUSIF : le Ministre porte une perruque » |
| **Transmission pirate** | Le Réseau | Glitch, terminal | « Ils vous mentent. Cherchez la carte. » |
| **Message privé** | MJ / un « contact anonyme » | Variable | Relance d'un joueur |

Les crises peuvent **forcer l'affichage** (plein écran avec vibration) sur tous les téléphones et sur l'écran public (télévision).
