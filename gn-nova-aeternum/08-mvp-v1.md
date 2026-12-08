# 08 — MVP V1

## 1. Définition

> **Le MVP V1 est la version qui permet de jouer une vraie soirée de 24 joueurs, en entier, avec 2 MJ, sans aucune dépendance au Bluetooth, et en pouvant survivre à 30 minutes de panne réseau.**

Critère de sortie : une **répétition générale** de 2 h avec 6 à 8 testeurs s'est déroulée sans intervention technique bloquante, et un test de charge de 40 clients simulés est passé.

Arbitrage directeur : **le maximum d'immersion pour le minimum de complexité technique**. Les mécaniques à forte valeur d'immersion mais coûteuses en code (arrestations dans l'application, recrutement, trucage de votes) sont jouées **en analogique** (cartes, PNJ) en V1, avec un simple statut posé par le MJ ou le PNJ dans l'application.

## 2. Périmètre exact

### 2.1 Indispensable (MUST) — sans cela, pas de soirée

**Joueur**

| Bloc | Contenu | Réf. |
|------|---------|------|
| Connexion | QR personnel, code de secours, session 36 h, consentement | J-01 à J-03, J-06 |
| Tutoriel | 3 écrans | J-04 |
| Accueil | Identité, statut avec compte à rebours, prochaine piste, bandeau de vote, 3 dernières diffusions, bouton hors jeu | J-10, J-12 à J-15 |
| Profil | Public, fiche privée avec secrets par chapitre, badge à l'écran, proposition de photo | J-20 à J-23 |
| Missions | Liste, détail, étapes cachées, validation déclarative, demande de validation MJ | J-30 à J-34, J-36 |
| Scanner | Caméra, saisie manuelle, URL `/s/<code>`, résultat diégétique, scan de badge → contact | J-110 à J-114 |
| Journal | Liste, détail, fragments n/7, transmission face à face | J-50, J-52 à J-54 |
| Objets | Liste, détail, physique/numérique | J-40 à J-42 |
| Contacts | Carnet à 4 niveaux, fiche contact avec champs révélés | J-60 à J-62 |
| Votes | Plein écran, vote modifiable, résultats et conséquences, message de suspension | J-90 à J-94 |
| Diffusions | Fil, plein écran crise, habillage par émetteur | J-100 à J-102 |
| Hors ligne | Lecture du cache, file d'actions avec idempotence, reconnexion | 04 § 9.1 |

**Moteur**

| Bloc | Contenu |
|------|---------|
| Codes | Portées `per_player` / `global`, possession `transfer`, conditions, variantes, effets succès/échec |
| Effets | `donner_indice`, `donner_objet`, `retirer_objet`, `connaissance`, `etape_mission`, `ajouter_mission`, `influence`, `statut`, `drapeau`, `diffusion`, `message_prive`, `activer_code` / `desactiver_code` |
| Cascade | Déductions → étapes `auto_*` → seuils d'influence, profondeur 5, transaction unique |
| Planificateur | Expiration des statuts, clôture des votes, joueurs inactifs |
| Chapitres | Paquets d'effets à l'entrée, secrets par chapitre |
| Fins | Règles ordonnées, fin par défaut |

**Régie (MJ / PNJ)**

| Bloc | Contenu | Réf. |
|------|---------|------|
| Tableau de régie | Chapitre, horloge, fil en direct, file de demandes, alertes | M-01 |
| Chapitres | Passage avec aperçu | M-02 |
| Diffusions | Ad hoc et préparées, ciblage, plein écran | M-03 à M-05 |
| Votes | Créer, ouvrir, clôturer, participation en direct, égalité | M-06 |
| Effets manuels | Influence, objets, indices, statuts, ICC, drapeaux, forcer un code | M-07, M-08, M-11 à M-13 |
| Validation | Étapes, photos | M-09, M-10 |
| Joueurs | Liste, fiche complète, alerte inactif, nouveau jeton | M-20 à M-22 |
| Préparation | Créer une partie, importer et valider un scénario, inscrire les joueurs, photos, réinitialiser | M-30 à M-33, M-35 |
| Impression | Badges, invitations, étiquettes QR des objets, feuille de régie papier, bulletins papier | M-34 |
| PNJ | Vue mobile : scanner un badge, statut, poser/lever arrestation et KO, valider un formulaire (+1 ICC), photo | 03 § 5.4 |

**Écran public** : boucle de propagande, diffusions, votes et résultats (T-01 à T-03).

**Outillage** : `nova validate` (règles d'import de 05 § 6), déploiement Docker Compose, sauvegarde automatique, test de charge.

### 2.2 Souhaitable en V1 (SHOULD) — dans l'ordre, si le temps le permet

Classés par **rapport immersion / coût** décroissant :

| Rang | Fonctionnalité | Coût | Pourquoi |
|------|----------------|------|----------|
| 1 | **Habillage Réseau + animation de piratage** (J-120, J-121, T-06) | 2 j | Effet « waouh » maximal, simple changement de thème |
| 2 | **Factions** : influence officielle, ma faction (J-80, J-81, T-04) | 2 j | Rend la politique visible |
| 3 | **Fuite de fragment** (M-14) | 0,5 j | Filet de sécurité de l'enquête |
| 4 | **Avis de recherche** (J-65, T-05) | 1,5 j | Très immersif, réutilise la photo |
| 5 | **Épilogue personnel** + « qui était qui » (J-24) | 1,5 j | Fin de soirée mémorable |
| 6 | **Relations découvertes** en liste + étiquettes personnelles (J-63, J-70) | 2 j | Aide à l'enquête |
| 7 | **Statistiques et progression globale** (M-23, M-24) | 2 j | Pilotage plus fin |
| 8 | Accès pré-soirée à la fiche publique (J-07) | 1 j | Costumes et préparation |
| 9 | Simulateur « voir comme le joueur » (M-36) | 1 j | Débogage et répétition |
| 10 | Filtres du journal, recherche de contacts, notes (J-51, J-55, J-64) | 1,5 j | Confort |

### 2.3 Explicitement HORS V1 (et comment on s'en passe)

| Fonctionnalité | Remplacement en V1 |
|----------------|--------------------|
| Arrestation dans l'application (mandat + scan) | Carte « Mandat » physique ; le PNJ ou le MJ pose le statut « Arrêté » en scannant le badge |
| KO dans l'application | Carte « Neutraliseur » ; statut posé par PNJ/MJ (facultatif) |
| Surveillance automatique | Le MJ envoie à la Garde des messages privés sur les rencontres d'un suspect (lues dans le fil de régie) |
| Fouille numérique | Fouille physique ; le MJ donne un indice si nécessaire |
| Recrutement dans l'application | Recrutement oral ; le MJ ajoute la faction (effet manuel) |
| Trucage des votes, influence réelle | Le MJ peut annoncer de faux résultats par diffusion ; le Réseau reçoit les vrais par message privé |
| Publication de preuve / scandale | Le joueur apporte la preuve à l'Écho ; le MJ applique l'effet d'influence |
| Certification par l'Institut | Le PNJ ou le MJ modifie la fiabilité / donne un indice « certifié » |
| Notifications push web | Le joueur garde l'application ouverte ; diffusions importantes aussi sur la TV et annoncées par un PNJ crieur |
| NFC, Bluetooth, APK | QR et codes |
| Éditeur de scénario dans l'interface | Fichiers YAML + `nova validate` |
| Annulation (rollback) d'une action | Effet manuel inverse |

## 3. Ordre de développement

Le principe : **rendre jouable le cœur (scanner → débloquer) dès la 3e semaine**, puis élargir.

| Lot | Contenu | Résultat démontrable | Estimation |
|-----|---------|----------------------|-----------|
| **L0 — Pointes techniques** | Lecture QR sur iPhone et Android (navigateur et PWA installée), WebSocket et reconnexion au verrouillage, service worker + IndexedDB, upload photo HEIC | Risques techniques levés | 3 j |
| **L1 — Socle** | Monorepo, CI, Docker Compose + Caddy, schéma de base, authentification joueur et organisation | Déploiement sur le VPS | 4 j |
| **L2 — Scénario** | Format YAML, `nova validate`, import, réinitialisation, scénario de test (« mini-bal » : 6 personnages, 15 indices, 3 déductions) | Import d'un scénario réel | 6 j |
| **L3 — Moteur** | Conditions, effets MUST, codes, cascade, déductions, idempotence, planificateur, tests unitaires | Tests verts | 7 j |
| **L4 — Joueur cœur** | Connexion, accueil, scanner, résultat, journal, objets, transmission, projections | **Première partie jouable en équipe** | 8 j |
| **L5 — Joueur complet** | Missions, contacts (niveaux), profil, diffusions, votes, tutoriel, hors ligne | Parcours joueur complet | 7 j |
| **L6 — Régie** | Tableau, joueurs, fiche, effets manuels, diffusions, votes, chapitres, demandes, photos | Une soirée pilotable | 10 j |
| **L7 — PNJ, TV, impression** | Interface PNJ, écran TV, pages imprimables | Kit complet | 6 j |
| **L8 — Habillage** | Thème officiel abouti, glossaire, états vides et erreurs diégétiques | Immersion | 4 j |
| **L9 — Stabilisation** | Tests de bout en bout, charge, répétition générale, corrections | Critère de sortie atteint | 6 j |
| **Total MUST** | | | **≈ 61 jours-homme** |
| SHOULD (rangs 1 à 5) | | | + 7,5 j |

Ordre de grandeur calendaire : **1 développeur à temps plein ≈ 3 mois** ; 2 développeurs à mi-temps ≈ 3 mois également (avec moins de parallélisme sur le moteur). Prévoir 20 % de marge.

### Plan de coupe si le délai est plus court

Dans cet ordre, en conservant une soirée jouable :
1. Écran TV → remplacé par la régie projetée en lecture seule (−2 j).
2. Interface PNJ dédiée → les PNJ utilisent la régie sur téléphone (−2 j).
3. File d'actions hors ligne → lecture hors ligne seulement, message « réessayez » (−2 j).
4. Pages imprimables soignées → export CSV + génération des QR par un outil en ligne (−2 j).
5. Tutoriel → explication orale à l'accueil (−1 j).

**À ne jamais couper** : le moteur transactionnel, les projections côté serveur, la validation du scénario, l'effet manuel « forcer », la réinitialisation.

## 4. Travaux non logiciels du MVP (en parallèle)

| Travail | Responsable | Échéance |
|---------|-------------|----------|
| Écriture du scénario de référence (personnages, indices, déductions, quêtes) | Équipe narrative | J-30 (gel du contenu) |
| Graphisme : emblèmes de faction, badge, affiches, habillage | Graphiste / UX | J-45 |
| Accessoires : documents, objets, cartes Mandat/Neutraliseur, formulaires absurdes | Équipe d'organisation | J-7 |
| Visite technique du lieu (réseau, prises, TV) | Organisation + technique | J-14 |
| Répétition générale | Tous | J-14 |
| Envoi des liens personnels (photo, fiche publique) | MJ | J-10 |
| Impression | MJ | J-3 |

## 5. Critères d'acceptation clés (extraits)

| ID | Critère |
|----|---------|
| CA-01 | Un joueur ouvre l'application en scannant son QR personnel avec l'appareil photo natif d'un iPhone et d'un Android, sans rien installer, en moins de 30 s |
| CA-02 | Le scan d'un objet affiche son résultat en moins de 1 s sur 4G correcte |
| CA-03 | Deux joueurs qui possèdent chacun un indice d'une déduction : après transmission de l'un à l'autre, le destinataire reçoit le fragment immédiatement |
| CA-04 | Une ressource à usage unique scannée simultanément par 2 joueurs n'est attribuée qu'à un seul |
| CA-05 | Après une coupure réseau de 5 minutes, les actions effectuées hors ligne sont appliquées une seule fois à la reconnexion |
| CA-06 | Un redémarrage du serveur pendant une arrestation ne change pas l'heure de fin de l'arrestation |
| CA-07 | Aucun indice non débloqué n'apparaît dans les réponses réseau d'un joueur (test automatisé) |
| CA-08 | Une diffusion plein écran atteint 30 clients connectés en moins de 2 s |
| CA-09 | Le MJ passe d'un acte à l'autre en 2 clics avec aperçu des effets |
| CA-10 | La réinitialisation d'une partie restaure exactement l'état initial (test automatisé : comparaison d'instantanés) |
