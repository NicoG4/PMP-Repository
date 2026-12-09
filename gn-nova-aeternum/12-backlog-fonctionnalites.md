# 12 — Backlog des fonctionnalités

> Le tableau de suivi du projet. Chaque fonctionnalité a un **identifiant** (par exemple `ECO-02`) : il suffit de me le donner pour que je travaille dessus.
> Exemples : « Travaille sur ECO-01 et ECO-02 », « Spécifie ACT-01 », « Passe JUST-02 en prêt : on part sur la surveillance ».

## Comment lire ce tableau

**Identifiant** : `ÉPIQUE-numéro`. Une épique est un grand thème qui regroupe plusieurs fonctionnalités, comme dans Jira ou Linear.

**Statut**

| Pastille | Statut | Signification |
|---|---|---|
| ✅ | Livré | Présent dans l'application et testé |
| 🔨 | En cours | Quelqu'un travaille dessus |
| 📋 | Prêt | Spécifié et validé : on peut le développer |
| ❓ | Décision requise | Il manque une réponse de votre part (indiquée dans la colonne Notes) |
| 💡 | Idée | Proposé, pas encore discuté |
| 🗓️ | Plus tard | Prévu pour une version ultérieure (V2, V3) |

**Priorité** : **P0** indispensable pour la soirée · **P1** important · **P2** confort ou bonus.

**Taille** (estimation de l'effort, en tailles de t-shirt) : **S** quelques heures · **M** une journée · **L** plusieurs jours · **XL** une semaine ou plus.

---

## Vue d'ensemble des épiques

| Épique | Thème | Avancement |
|---|---|---|
| `CORE` | Socle technique et moteur de jeu | ✅ Livré |
| `OPS` | Déploiement, exploitation, tests | En partie |
| `PLAY` | Application joueur : accès, profil, interface | ✅ Livré (sauf push) |
| `SCAN` | Scanner, codes, badges | ✅ Livré (sauf NFC) |
| `ENQ` | Enquête : indices, objets, déductions | ✅ Livré (extensions plus tard) |
| `MIS` | Missions | ✅ Livré |
| `SOC` | Contacts et relations | ✅ Livré |
| `VOTE` | Votes et référendums | En partie |
| `DIFF` | Diffusions et médias | En partie |
| `GM` | Régie (maîtres du jeu) | En partie |
| `NPC` | Vue PNJ | ✅ Livré |
| `TV` | Écran public | ✅ Livré |
| `CAMP` | **Camps, jauges et victoire** | Nouveau, à décider |
| `ECO` | **Économie : monnaie, paiements, registre** | Nouveau, à décider |
| `REP` | **Réputation et discours** | Nouveau, à décider |
| `ACT` | **Tentatives au dé** | Nouveau, à décider |
| `JUST` | **Dénonciation et neutralisation** | Nouveau, à décider |
| `RECR` | **Recrutement et lettres d'avant-soirée** | Nouveau, à décider |
| `POW` | **Pouvoirs propres aux rôles** | Nouveau, à décider |
| `STORY` | Contenu narratif (hors application) | 🔨 En cours |
| `DEV` | Fonctions des téléphones (push, NFC, Bluetooth) | 🗓️ V2 |

---

## Fonctionnalités déjà livrées (MVP)

### CORE — Socle technique

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `CORE-01` | Moteur de jeu (effets, conditions, réactions en chaîne) | ✅ | P0 | XL | |
| `CORE-02` | Format de scénario YAML et validateur | ✅ | P0 | L | `nova validate` |
| `CORE-03` | Outil en ligne de commande `nova` | ✅ | P0 | M | import, inscription, liens, remise à zéro |
| `CORE-04` | Temps réel (mises à jour instantanées) | ✅ | P0 | M | |
| `CORE-05` | Mode hors ligne (actions rejouées au retour du réseau) | ✅ | P0 | M | |
| `CORE-06` | Mode démo en une commande | ✅ | P1 | S | |

### OPS — Déploiement et exploitation

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `OPS-01` | Image Docker et déploiement HTTPS automatique | ✅ | P0 | M | |
| `OPS-02` | Mise en ligne sur un serveur avec votre sous-domaine | ❓ | P0 | S | Il faut louer le serveur et ajouter la ligne DNS |
| `OPS-03` | Sauvegarde automatique de la base pendant la soirée | 📋 | P0 | S | Pas encore fait |
| `OPS-04` | Test de charge (40 téléphones simulés) | 📋 | P1 | M | |
| `OPS-05` | Tests automatisés de navigateur dans le dépôt | 📋 | P2 | M | |

### PLAY — Application joueur

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `PLAY-01` | Connexion par lien d'invitation ou code | ✅ | P0 | M | |
| `PLAY-02` | Tutoriel d'accueil | ✅ | P1 | S | |
| `PLAY-03` | Tableau de bord | ✅ | P0 | M | |
| `PLAY-04` | Profil et badge QR personnel | ✅ | P0 | S | |
| `PLAY-05` | Photos de profil | ✅ | P2 | S | Envoyées par la régie |
| `PLAY-06` | Double interface (officielle / Réseau) | ✅ | P1 | M | |

### SCAN — Scanner

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `SCAN-01` | Scanner QR par caméra et saisie manuelle | ✅ | P0 | M | |
| `SCAN-02` | Scan de badge (rencontre) | ✅ | P0 | S | |
| `SCAN-03` | QR lisibles avec l'appareil photo du téléphone | ✅ | P1 | S | |

### ENQ — Enquête

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `ENQ-01` | Indices et journal | ✅ | P0 | M | |
| `ENQ-02` | Transmission d'un indice à un autre joueur | ✅ | P0 | S | |
| `ENQ-03` | Déductions et fragments de vérité | ✅ | P0 | M | |
| `ENQ-04` | Objets et inventaire (prise de possession par scan) | ✅ | P0 | M | |
| `ENQ-05` | Fouille numérique (copier un indice) | 🗓️ | P2 | S | V2 |
| `ENQ-06` | Certification d'un indice | 🗓️ | P2 | S | V2 |

### MIS et SOC — Missions, contacts, relations

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `MIS-01` | Missions en plusieurs étapes | ✅ | P0 | M | |
| `SOC-01` | Carnet de contacts (4 niveaux) | ✅ | P0 | M | |
| `SOC-02` | Relations découvertes | ✅ | P1 | S | |
| `SOC-03` | Vue en graphe des relations | 🗓️ | P2 | M | V2 |

### VOTE, DIFF — Votes et diffusions

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `VOTE-01` | Votes et référendums | ✅ | P0 | M | |
| `VOTE-02` | Résultats officiels contre résultats réels (trucage) | 📋 | P1 | S | Déjà prévu dans la base |
| `DIFF-01` | Diffusions officielles et pirates | ✅ | P0 | M | |
| `DIFF-02` | Publication d'un scoop ou d'un scandale par le journaliste | 💡 | P1 | S | Lié à `REP-01` |

### GM, NPC, TV — Organisation

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `GM-01` | Régie : lancer, chapitres, fin de partie | ✅ | P0 | M | |
| `GM-02` | Régie : fiche joueur et actions du maître du jeu | ✅ | P0 | M | |
| `GM-03` | Régie : demandes de validation | ✅ | P0 | S | |
| `GM-04` | Régie : diffusions et votes | ✅ | P0 | S | |
| `GM-05` | Impression des étiquettes QR | ✅ | P0 | S | |
| `GM-06` | Inscription des joueurs depuis la régie | 📋 | P1 | M | Aujourd'hui en ligne de commande |
| `GM-07` | Réglage des jauges et des camps depuis la régie | ✅ | P1 | S | Page Politique de la régie |
| `GM-08` | Annuler une action précise | 🗓️ | P2 | M | V2 |
| `GM-09` | Chronique de la soirée exportable | 🗓️ | P2 | M | V2 |
| `GM-10` | Éditeur de scénario graphique | 🗓️ | P2 | XL | V3 |
| `NPC-01` | Vue PNJ (contrôle de badge, actions) | ✅ | P0 | M | |
| `TV-01` | Écran public | ✅ | P0 | M | |

---

## Nouvelles fonctionnalités issues du travail sur le scénario

Rien de ce qui suit n'est encore dans l'application. Source : [11 — Organigramme des personnages](11-organigramme-personnages.md).

### CAMP — Camps, jauges et victoire

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `CAMP-01` | Trois camps (Conseil, Réseau, Ombre), appartenance secrète | ✅ | P0 | M | | Livré |
| `CAMP-02` | Calcul des jauges d'avancement par camp | ✅ | P0 | L | `CAMP-01` | Défaut D1 : chaque effet du scénario, serment, recrutement, dénonciation fondée fait bouger la jauge |
| `CAMP-03` | Affichage des jauges (TV, application), jauge officielle et vraie jauge | ✅ | P0 | M | `CAMP-02` | Défaut D2 : paliers de 10 ; la régie peut gonfler la jauge officielle (propagande) |
| `CAMP-04` | Serment : choix de camp définitif, bonus aux premiers ralliés, date limite | ✅ | P0 | M | `CAMP-01` | Défaut D3 : serment possible jusqu'au chapitre 2 ; gain 4/3/2 selon le chapitre |
| `CAMP-05` | Victoire et épilogues selon le camp gagnant | ✅ | P0 | M | `CAMP-02` | Camp vainqueur affiché sur la TV et dans l'application ; épilogues à écrire (`STORY-05`) |
| `CAMP-06` | Objectifs personnels (réussir sa soirée même si son camp perd) | 💡 | P1 | M | | |

### ECO — Économie

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `ECO-01` | Monnaie et portefeuille | ✅ | P0 | M | | Défaut D4 : « æternes » (Æ) ; 500 / 200 / 80 selon le rang |
| `ECO-02` | Paiement entre joueurs par scan de badge, avec motif | ✅ | P0 | M | `ECO-01` | Livré |
| `ECO-03` | Collecte de fonds (motif annoncé de vive voix) | 📋 | P1 | M | `ECO-01` | |
| `ECO-04` | Registre des transactions et droits de lecture | 🔨 | P1 | M | `ECO-02` | Régie et capacité `lire_registre` côté serveur ; reste l'écran joueur |
| `ECO-05` | Marché noir : achats d'objets, faux papiers, cautions | 💡 | P2 | M | `ECO-01` | |

### REP — Réputation et discours

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `REP-01` | Réputation personnelle (gains et pertes) | ✅ | P0 | M | | Défaut D5 : 60 / 45 / 30 selon le rang, de 0 à 100 |
| `REP-02` | Vote de soutien après un discours (applaudimètre) | ❓ | P1 | S | `REP-01` | Vote anonyme ou non ? |

### ACT — Tentatives au dé

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `ACT-01` | Moteur de tentatives : chance de 10 à 90 %, tirage, impossible de retenter | ✅ | P0 | L | `REP-01` | Défauts D6 et D7 : 3 tentatives par chapitre, chance calculée |
| `ACT-02` | Persuader et intimider | ✅ | P0 | M | `ACT-01` | Livré |
| `ACT-03` | Soudoyer | ✅ | P1 | S | `ACT-01`, `ECO-01` | Défaut D8 : en cas d'échec, la cible garde l'argent |
| `ACT-04` | Voler un objet ou de l'argent | ✅ | P0 | M | `ACT-01` | Défaut D9 : un objet au hasard, ou 25 % de l'argent (300 Æ max) |
| `ACT-05` | Écran de dé partagé sur les deux téléphones | 🔨 | P1 | M | `ACT-01` | Le dé roule chez celui qui tente ; la cible reçoit seulement le résultat |
| `ACT-06` | Réussites et échecs critiques (1 et 100) | 💡 | P2 | S | `ACT-01` | |

### JUST — Dénonciation et neutralisation

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `JUST-01` | Dénonciation : signalement puis confirmation | ✅ | P0 | M | `CAMP-01` | Défaut D10 : confirmée par la régie ou un rôle ayant la capacité (le Capitaine dans la démo) |
| `JUST-02` | Neutralisation : actions bloquées pendant un temps | ✅ | P0 | M | `JUST-01` | Défaut D11 : actions bloquées 10 à 15 min ; la forme réelle (cellule, surveillance, escorte) reste à choisir |
| `JUST-03` | Libération : grâce, caution, évasion, fin de peine | 📋 | P1 | M | `JUST-02` | |
| `JUST-04` | Marché « donne tes complices et tu sors » | 💡 | P2 | S | `JUST-02` | |
| `JUST-05` | Pouvoirs du Renseignement (registre, identité secrète, surveillance) | ❓ | P1 | M | `ECO-04` | |

### RECR — Recrutement et lettres

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `RECR-01` | Lettres d'avant-soirée dans l'application | ❓ | P1 | M | | 2 ou 3 lettres par citoyen ? |
| `RECR-02` | Recrutement par scan de badge (déclenche le serment) | ✅ | P0 | M | `CAMP-04` | Livré |
| `RECR-03` | Promotion d'un citoyen en auxiliaire de la Garde | ❓ | P2 | S | `JUST-01` | Est-ce qu'on le garde ? |

### POW — Pouvoirs propres aux rôles

| ID | Fonctionnalité | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `POW-01` | Gouverneur : nommer ou limoger un ministre, gracier | 💡 | P1 | M | `CAMP-01` | |
| `POW-02` | Ministres : actions de secteur (coupure, rationnement, mandats, accès) | 💡 | P1 | L | | |
| `POW-03` | Capitaine : garder un poste ou un objet, fouiller | 💡 | P1 | S | `ENQ-04` | |

---

## Contenu narratif (hors application)

| ID | Livrable | Statut | Prio | Taille | Dépend de | Notes |
|---|---|---|---|---|---|---|
| `STORY-01` | Organigramme des types de personnages | 🔨 | P0 | M | | Document 11, v0.3 |
| `STORY-02` | Le grand secret et ses fragments | ❓ | P0 | L | | « Dehors » habité ou autre chose ? |
| `STORY-03` | Écriture des 24 personnages (fiches complètes) | 📋 | P0 | XL | `STORY-01`, `STORY-02` | |
| `STORY-04` | Textes des lettres d'avant-soirée | 📋 | P1 | L | `STORY-03`, `RECR-01` | |
| `STORY-05` | Fins et épilogues par camp | 📋 | P0 | M | `CAMP-05` | |
| `STORY-06` | Contraintes du lieu (pièces, PNJ disponibles) | ❓ | P0 | S | | |

## DEV — Fonctions des téléphones (V2)

| ID | Fonctionnalité | Statut | Prio | Taille | Notes |
|---|---|---|---|---|---|
| `DEV-01` | Notifications push même application fermée | 🗓️ | P2 | M | |
| `DEV-02` | Puces NFC dans les badges et objets | 🗓️ | P2 | M | |
| `DEV-03` | Application Android (APK) | 🗓️ | P2 | L | |
| `DEV-04` | Détecteur Bluetooth de proximité | 🗓️ | P2 | XL | Voir document 07 |

---

## Décisions prises par défaut (à valider)

Pour avancer, j'ai développé avec ces choix. Chacun se change en une ligne de réglage du scénario : dites simplement « D6 : 2 tentatives ».

| Réf. | Sujet | Choix par défaut |
|---|---|---|
| D1 | Ce qui fait avancer une jauge | Effets prévus par le scénario, serments, recrutements, dénonciations fondées (+4 au camp de l'ordre, −2 au camp du dénoncé) |
| D2 | Affichage des jauges | Par paliers de 10. La régie peut gonfler la jauge officielle du Conseil (propagande) |
| D3 | Serment | Possible jusqu'à la fin du chapitre 2. Rapporte 4, 3 puis 2 points selon le chapitre. Un dé ne peut jamais faire changer de camp |
| D4 | Monnaie | « æternes » (Æ). 500 pour un rôle majeur, 200 secondaire, 80 citoyen |
| D5 | Réputation | De 0 à 100. Départ 60, 45 ou 30 selon le rang |
| D6 | Tentatives | 3 par chapitre. Un échec est définitif sur la même cible et la même action |
| D7 | Calcul de la chance | Base : persuader 50 %, intimider 45 %, soudoyer et voler 40 %. Écart de réputation ÷ 2, rang de la cible (−15 majeur, −5 secondaire), relation (+10 allié, −10 méfiant), levier compromettant +20 pour intimider, +1 % par 10 Æ offerts (40 max), cible neutralisée +20 pour voler. Toujours entre 10 et 90 % |
| D8 | Échec d'un pot-de-vin | La cible garde l'argent, et le paiement reste au registre |
| D9 | Vol | Un objet au hasard, ou 25 % de l'argent (300 Æ max). La cible n'est prévenue qu'en cas d'échec |
| D10 | Dénonciation | Il faut avoir identifié la personne. Confirmée par la régie ou un rôle désigné. Fondée : dénoncé neutralisé, dénonciateur +5 réputation. Infondée : dénonciateur −10 réputation |
| D11 | Neutralisation | Ne peut plus scanner, payer, voter, tenter ni recruter pendant 10 à 15 minutes, puis immunité. La forme réelle reste à décider |

---

## Ordre conseillé pour la suite

1. **Valider ou corriger** les décisions D1 à D11 ci-dessus.
2. **Compléter les mécaniques** : `JUST-03` (libération), `ECO-03` (collectes), `ECO-04` (registre côté joueur), `REP-02` (applaudimètre).
3. **Côté narratif** : `RECR-01` (lettres), `POW` (pouvoirs par rôle), `STORY-02` puis `STORY-03`.
4. **Avant toute soirée** : `OPS-02`, `OPS-03`, `OPS-04` (hébergement, reporté pour l'instant).
