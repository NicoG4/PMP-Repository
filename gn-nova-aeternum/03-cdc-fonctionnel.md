# 03 — Cahier des charges fonctionnel

Conventions :
- **Priorité** : `M` = MVP V1 obligatoire, `S` = V1 si possible (should), `V2`, `V3`.
- **RG-xx** : règle de gestion, référencée dans le code et les tests.
- Les règles de jeu sous-jacentes sont dans [02 — Systèmes de jeu](02-systemes-de-jeu.md).

---

## 1. Acteurs

| Acteur | Description | Interface |
|--------|-------------|-----------|
| **Joueur** | Participant incarnant un personnage | PWA mobile (ou APK Android) |
| **MJ Régie** | Pilote la soirée | Back-office web (ordinateur ou tablette) |
| **MJ Terrain / PNJ** | Anime sur place, valide des actions | Back-office en vue mobile simplifiée |
| **Auteur** | Prépare le scénario avant la soirée | Fichiers de scénario + import (V1), éditeur (V3) |
| **Écran public** | Télévision dans la salle | Page `/tv` en lecture seule |
| **Borne citoyenne** | Tablette partagée pour joueurs sans téléphone | PWA en mode « borne » (connexion par scan de badge, déconnexion automatique) |
| **Système** | Moteur de règles, minuteries | Serveur |

---

## 2. Fonctionnalités joueur

### 2.1 Connexion et accueil

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-01 | Connexion par scan du **QR personnel** (carte d'invitation ou badge) : aucune saisie de mot de passe | M |
| J-02 | Connexion de secours par code de joueur à 8 caractères | M |
| J-03 | Session persistante sur l'appareil pendant toute la partie (36 h) | M |
| J-04 | Tutoriel diégétique de 3 écrans (« Bienvenue dans CIVIX ») : Scanner, Missions, Dossiers | M |
| J-05 | Invitation à installer la PWA sur l'écran d'accueil (facultatif, jamais bloquant) | S |
| J-06 | Consentement photo et données (case à cocher) au premier lancement | M |
| J-07 | Pré-soirée : accès à la fiche publique du personnage quelques jours avant (costume, présentation) | S |

**RG-01** : un jeton de connexion est lié à un joueur et à une partie. Le MJ peut le révoquer et le régénérer (téléphone perdu).
**RG-02** : un joueur peut être connecté sur 2 appareils au maximum (téléphone + borne).

### 2.2 Tableau de bord

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-10 | Afficher : photo, nom, faction publique (et secrète si applicable, discrètement), statut, ICC | M |
| J-11 | Afficher l'influence de sa ou ses factions (jauge) | S |
| J-12 | Afficher les 3 dernières notifications (annonces, nouveaux indices, étapes) | M |
| J-13 | Bandeau d'action en cours : vote ouvert, statut temporaire avec compte à rebours, crise | M |
| J-14 | Raccourci vers la « prochaine piste » : la mission active la plus récente et son étape courante | M |
| J-15 | Bouton discret « Hors jeu / Appeler un MJ » | M |

### 2.3 Profil

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-20 | Photo, nom, rôle public, description publique, statut actuel | M |
| J-21 | Fiche privée : background, objectifs, secrets (débloqués par chapitre) | M |
| J-22 | Affichage de son badge QR à l'écran (si le badge physique est perdu) | M |
| J-23 | Proposer une nouvelle photo (capture ou import) → en attente de validation MJ | M |
| J-24 | Épilogue personnel à la fin de la partie | S |

### 2.4 Missions

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-30 | Liste groupée : principales, secondaires, faction, événementielles | M |
| J-31 | Détail : description, étapes visibles, étape courante, indication (« Cherchez quelqu'un de l'Institut ») | M |
| J-32 | Progression (étapes validées / total visible) | M |
| J-33 | Validation déclarative (case « Fait ») | M |
| J-34 | Demande de validation MJ (avec commentaire court) | M |
| J-35 | Missions de faction à progression partagée | S |
| J-36 | Étapes cachées révélées progressivement | M |
| J-37 | Issues multiples (réussie / échouée / trahie) | S |

### 2.5 Inventaire (« Dossiers › Objets »)

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-40 | Liste des objets détenus : documents, preuves, badges, accès, outils | M |
| J-41 | Détail : image, description, effets connus, « utiliser » si l'objet a une action | M |
| J-42 | Indication « objet physique » (vous l'avez en main) vs « objet numérique » | M |
| J-43 | Utiliser un objet sur un joueur (mandat, ordre de surveillance) : nécessite le scan de son badge | V2 |
| J-44 | Accès spéciaux (zones physiques autorisées) | S |

**RG-40** : la détention d'un objet physique dans l'application est mise à jour par le scan de son code (si possession `transfert`). En cas de désaccord, **l'objet physique fait foi** ; le MJ corrige.

### 2.6 Journal d'indices (« Dossiers › Journal »)

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-50 | Liste chronologique des indices, documents, preuves, rumeurs, fragments | M |
| J-51 | Filtres : type, fiabilité, chapitre, personnage concerné | S |
| J-52 | Détail : texte, provenance (« trouvé sur… », « transmis par… »), fiabilité, personnages liés (liens vers les contacts) | M |
| J-53 | Transmettre un indice en face à face (QR temporaire ou scan du badge du destinataire) | M |
| J-54 | Section « Fragments de vérité » : n/7 avec emplacements vides | M |
| J-55 | Notes personnelles sur un indice | S |
| J-56 | Publier une preuve (scandale) : réservé à l'Écho Officiel ou à un objet « Presse clandestine » | V2 |

### 2.7 Carnet de contacts

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-60 | Grille des personnages connus avec photo selon le niveau (Inconnu, Aperçu, Identifié, Dossier) | M |
| J-61 | Les inconnus ne sont pas listés, sauf s'ils sont référencés par un indice (« ??? ») | M |
| J-62 | Fiche contact : photo, nom, rôle public, statut connu, faction connue, champs de dossier révélés, indices liés | M |
| J-63 | Étiquettes personnelles (Allié, Suspect, Recherché, À recruter, Méfiance) | S |
| J-64 | Recherche par nom ou par numéro de citoyen | S |
| J-65 | Avis de recherche en cours (bandeau) | S |

### 2.8 Relations découvertes

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-70 | Liste des relations découvertes : « A — agent de — B », avec la source | S |
| J-71 | Vue graphe simplifiée centrée sur un personnage (V2, la liste suffit en V1) | V2 |

### 2.9 Factions

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-80 | Liste des factions : emblème, devise, influence officielle (jauge), popularité | S |
| J-81 | Ma faction : objectifs de faction et progression, membres connus | S |
| J-82 | Recrutement : proposer l'adhésion à un joueur (scan de son badge) | V2 |
| J-83 | Accepter ou refuser une proposition d'adhésion | V2 |
| J-84 | Influence réelle visible pour le Réseau | V2 |

### 2.10 Votes

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-90 | Notification plein écran à l'ouverture d'un vote | M |
| J-91 | Écran de vote : question, options (texte ou photo de personnage), compte à rebours | M |
| J-92 | Modifier son vote jusqu'à la clôture | M |
| J-93 | Affichage des résultats officiels et des conséquences annoncées | M |
| J-94 | Message si droit de vote suspendu, avec la marche à suivre (Bureau des Formalités) | M |
| J-95 | Historique des votes | S |

### 2.11 Événements et diffusions

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-100 | Fil des diffusions (annonces, alertes, flashs, transmissions pirates, messages privés) | M |
| J-101 | Affichage forcé plein écran pour les crises | M |
| J-102 | Habillage différent selon l'émetteur (officiel, Garde, Écho, Réseau) | M |
| J-103 | Notifications push web quand l'application est en arrière-plan (Android ; iOS si installée) | V2 |

### 2.12 Scanner

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-110 | Bouton central permanent « Scanner » : caméra avec lecture QR | M |
| J-111 | Saisie manuelle de code (6 caractères) | M |
| J-112 | Ouverture directe via l'URL `/s/<CODE>` (appareil photo natif) | M |
| J-113 | Écran de résultat diégétique (ce qui a été débloqué, ou pourquoi rien) | M |
| J-114 | Scan d'un badge joueur → fiche contact (rencontre) | M |
| J-115 | Lecture NFC (Android Chrome via Web NFC ; iOS via URL NFC native) | V2 |

### 2.13 Interface du Réseau (double interface)

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| J-120 | Un drapeau joueur `interface_reseau` bascule l'habillage vers le thème « terminal pirate » | S |
| J-121 | Animation de « piratage » lors de la bascule (glitch 2 s) | S |
| J-122 | Onglet supplémentaire « Réseau » : messages du Réseau, influence réelle | V2 |

---

## 3. Workflows joueur

### 3.1 Arrivée et première connexion (Acte 0)

```
[Accueil physique : Bureau de l'Identité]
 1. Le PNJ remet l'enveloppe (carte d'invitation avec QR personnel + badge citoyen)
 2. Le joueur scanne son QR personnel avec l'appareil photo de son téléphone
 3. Le navigateur ouvre https://<domaine>/j/<jeton> → session créée
 4. Consentement (photo, données)
 5. Photo d'identité : prise sur place par le PNJ (appareil de l'orga) OU par le joueur
      → statut photo « en attente » → validation MJ (file de régie)
 6. Tutoriel 3 écrans
 7. Tableau de bord ; mission d'ouverture « Recensement » active
```

Durée cible : **moins de 3 minutes par joueur**. Prévoir 2 postes d'accueil pour 30 joueurs.

### 3.2 Scan d'un code (cœur du système)

```
Joueur scanne QR ──▶ GET /s/<CODE> (ou POST /api/scan)
                         │
             ┌───────────┴────────────┐
             ▼                        ▼
     Code de badge joueur ?     Code d'objet / lieu / document ?
             │                        │
             ▼                        ▼
   Rencontre enregistrée        Code actif ? partie en cours ? chapitre ok ?
   Connaissance ≥ Identifié          │ non → message « Code inactif / illisible »
   Compteurs de mission              ▼
   Surveillance éventuelle     Déjà activé par ce joueur (portée par_joueur) ?
   → Fiche contact                   │ oui → « Déjà dans votre journal » + lien
                                     ▼
                              Activations globales épuisées ? → message « Vide »
                                     ▼
                              Conditions remplies ?
                               ├─ oui → effets « succès »
                               └─ non → effets « échec » (piste vers une personne)
                                     ▼
                              Possession transfert ? → nouveau détenteur
                                     ▼
                              Moteur : déductions, étapes de mission, seuils
                                     ▼
                              Écran de résultat + notifications + journal d'action
```

**RG-10** : un même code saisi manuellement est limité à 10 tentatives erronées par joueur et par minute.
**RG-11** : un joueur KO ou arrêté (hors QR de cellule) ne peut pas scanner : message « Vous êtes inconscient » / « Vous êtes en cellule ».
**RG-12** : tout scan est journalisé (joueur, code, résultat, horodatage) pour la régie et la chronique.

### 3.3 Rencontre (scan de badge)

1. A scanne le badge de B.
2. La connaissance A→B passe au moins au niveau **Identifié** (photo + nom public).
3. Les compteurs « rencontres » des missions de A progressent (une seule fois par personne).
4. Si A est sous surveillance, l'événement « A a rencontré B » est ajouté au fil de la Garde.
5. Si une mission de A cible B (« Approchez la personne recherchée »), l'étape est validée.
6. **Option** : la rencontre est **réciproque** si B scanne aussi A. Par défaut, non : chacun doit scanner. C'est volontaire, cela double les interactions.

### 3.4 Transmission d'un indice

```
A : Journal › Indice › « Transmettre »
   ├─ Option 1 : A scanne le badge de B
   └─ Option 2 : A affiche un QR temporaire (60 s), B le scanne
Serveur : indice transmissible ? B ne l'a pas déjà ? → copie chez B (source = A)
B : notification « Nouvel indice transmis par <nom tel que connu de B> »
Moteur : déductions chez B
```

**RG-20** : un indice `intransmissible` ne propose pas l'action.
**RG-21** : un QR de transfert est à usage unique et expire après 60 s.

### 3.5 Vote

```
MJ crée le vote (ou le vote est préparé dans le chapitre) → statut « brouillon »
MJ ouvre le vote → notification plein écran chez les électeurs éligibles + écran TV
Joueurs votent (modifiable) → compteur de participation visible par le MJ uniquement
Clôture (minuterie ou MJ)
  → calcul des résultats (pondérations d'objets)
  → [V2] application d'un trucage éventuel → résultats officiels ≠ réels
  → application des conséquences de l'option gagnante
  → diffusion des résultats (joueurs + TV)
```

**RG-30** : éligibilité = (liste d'électeurs du vote) ∩ (joueurs sans suspension du droit de vote).
**RG-31** : un vote non exprimé n'est pas compté ; aucun vote par défaut.
**RG-32** : en cas d'égalité, la règle du vote s'applique (`mj_tranche` par défaut : le MJ choisit dans la régie).

### 3.6 Recrutement (V2)

```
Recruteur (membre de F) : Factions › Recruter → scanne le badge de C
Vérifications : quota de F non atteint pour le chapitre, C non membre de F
C reçoit la proposition (plein écran) : faction, devise, avantages annoncés
C accepte → appartenance (publique ou secrète, au choix de F) ; influence F +2
C refuse → rien (le recruteur est notifié)
```

### 3.7 Arrestation (V2 ; en V1 : cartes physiques + statut posé par le MJ)

```
Garde : Inventaire › Mandat › « Utiliser » → scanne le badge du suspect S
Vérifications : S non immunisé, S non déjà arrêté, mandat valide
Mandat consommé ; S passe « Arrêté » (5 min) ; S notifié plein écran
S se rend en cellule ; le QR de la cellule lui donne l'indice du chapitre
Interrogatoire (scène) ; option fouille numérique : copie d'un indice non protégé
Fin du minuteur → S libre + « Immunisé » 25 min
```

---

## 4. Moteur d'effets (règles métier transverses)

Tous les déclencheurs (codes, étapes, votes, chapitres, seuils, actions MJ) produisent des **effets** pris dans un catalogue fermé. C'est ce catalogue qui rend le contenu scénarisable sans code.

### 4.1 Catalogue d'effets

| Effet | Paramètres | Prio |
|-------|-----------|------|
| `donner_indice` | indice, destinataire (déclencheur / joueur / faction / tous) | M |
| `donner_objet` | modèle ou exemplaire, destinataire | M |
| `retirer_objet` | exemplaire ou modèle, cible | M |
| `connaissance` | observateur(s), personnage, niveau minimal, champs de dossier | M |
| `reveler_relation` | relation, observateur(s) | S |
| `etape_mission` | mission, étape, statut (validée / échouée) | M |
| `ajouter_mission` | mission, destinataire | M |
| `influence` | faction, delta, officielle/réelle | M |
| `icc` | joueur, delta | S |
| `statut` | joueur, statut, durée | M |
| `drapeau` | clé, valeur ou opération (+1) | M |
| `diffusion` | type, émetteur, titre, texte, ciblage, plein écran | M |
| `message_prive` | destinataire, émetteur affiché, texte | M |
| `ouvrir_vote` | vote | S |
| `activer_code` / `desactiver_code` | code | M |
| `interface_reseau` | joueur, actif | S |
| `fin_partie` | — (déclenche le calcul de la fin) | S |

### 4.2 Conditions

Prédicats combinables (ET / OU / NON) : `faction_est`, `faction_secrete_est`, `possede_indice`, `possede_objet`, `chapitre_min`, `chapitre_max`, `drapeau`, `statut_est`, `icc_min`, `est_personnage`, `niveau_joueur` (majeur, secondaire, citoyen).

### 4.3 Règles d'exécution

**RG-50** : les effets d'un déclencheur s'exécutent dans **une seule transaction**. Si un effet échoue, aucun n'est appliqué et l'erreur remonte en régie.
**RG-51** : après chaque transaction, le moteur réévalue, dans cet ordre : déductions → étapes `auto_*` → seuils d'influence. Profondeur de cascade limitée à 5 (protection contre les boucles).
**RG-52** : chaque effet appliqué est inscrit dans le **journal d'actions** (qui, quoi, pourquoi, déclencheur).
**RG-53** : les effets sont **idempotents** quand c'est possible (donner un indice déjà possédé ne fait rien).

---

## 5. Fonctionnalités MJ (back-office « Régie »)

### 5.1 Pilotage en direct

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| M-01 | **Tableau de régie** : chapitre courant, horloge, fil des actions en direct, file de demandes, alertes (joueurs inactifs, erreurs) | M |
| M-02 | Passer au chapitre suivant (avec aperçu des effets avant confirmation) | M |
| M-03 | Créer et envoyer une diffusion (type, émetteur, ciblage : tous, faction, joueur, niveau ; plein écran oui/non) | M |
| M-04 | Diffusions préparées (bibliothèque du scénario) envoyables en un clic | M |
| M-05 | Message privé ciblé (émetteur affiché au choix : anonyme, Réseau, Cabinet…) | M |
| M-06 | Créer, ouvrir, clôturer un vote ; voir la participation en direct | M |
| M-07 | Modifier l'influence d'une faction (officielle et/ou réelle) | M |
| M-08 | Attribuer ou retirer un objet, un indice ; poser un statut ; modifier l'ICC | M |
| M-09 | Valider ou refuser une demande de validation d'étape | M |
| M-10 | Valider ou refuser une photo | M |
| M-11 | Déclencher manuellement n'importe quel code pour un joueur (« forcer ») | M |
| M-12 | Modifier un drapeau du monde | M |
| M-13 | Lever un statut, annuler une arrestation | M |
| M-14 | Fuite de fragment (filet de sécurité) | S |
| M-15 | Annuler la dernière action d'un joueur (rollback ciblé via le journal) | V2 |

### 5.2 Suivi

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| M-20 | Liste des joueurs : photo, personnage, faction, statut, dernière activité, connecté oui/non | M |
| M-21 | Fiche joueur complète (vue « dieu ») : inventaire, journal, missions, connaissances, historique | M |
| M-22 | Alerte « joueur inactif » (aucune action depuis N minutes, paramétrable) | M |
| M-23 | Progression globale : fragments découverts (par qui), missions par statut, influence dans le temps | S |
| M-24 | Statistiques : scans par minute, codes jamais scannés, indices les plus partagés, participation aux votes | S |
| M-25 | Carte des objets : qui détient quoi | S |
| M-26 | Chronique de la soirée exportable (timeline) pour le debrief | V2 |

### 5.3 Préparation

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| M-30 | Créer une partie, importer un scénario (fichier ZIP : YAML/JSON + images) | M |
| M-31 | Validation du scénario à l'import (références cassées, règles de contenu de 02 § 1.1) | M |
| M-32 | Inscrire les joueurs, attribuer les personnages, générer les jetons | M |
| M-33 | Import de photos avant la soirée (par le joueur via son lien, ou par le MJ) | M |
| M-34 | **Impression** : badges citoyens, cartes d'invitation, planche d'étiquettes QR des objets, feuille de régie papier (HTML imprimable) | M |
| M-35 | Mode répétition : réinitialiser la partie (état initial) | M |
| M-36 | Simulateur : jouer en tant que tel joueur (impersonation en lecture seule) | S |
| M-37 | Éditeur de contenu dans l'interface (CRUD complet) | V3 |

### 5.4 Rôles côté organisation

| Rôle | Droits |
|------|--------|
| `admin` | Tout, y compris l'import et la réinitialisation |
| `mj` | Pilotage complet de la partie en cours |
| `pnj` | Interface terrain : valider les formulaires (ICC), poser/lever les statuts arrestation et KO, scanner un badge pour voir le statut d'un joueur, voir la file de demandes |

---

## 6. Écran public (TV)

| ID | Fonctionnalité | Prio |
|----|----------------|------|
| T-01 | Boucle de propagande (slogans, annonces) quand rien ne se passe | M |
| T-02 | Diffusions plein écran (annonces, crises, transmissions pirates) | M |
| T-03 | Votes : question, compte à rebours, puis résultats | M |
| T-04 | Influence officielle des factions | S |
| T-05 | Avis de recherche avec photo | S |
| T-06 | « Piratage » de l'écran par le Réseau (effet glitch) | S |

---

## 7. Photos de profil

### 7.1 Workflow

```
Avant la soirée (recommandé) :
  Joueur ouvre son lien personnel → « Votre photo d'identité citoyenne »
  Import depuis la galerie ou capture → recadrage carré → envoi
  → statut « en attente » → MJ valide / refuse (motif)

Le soir même :
  Photo prise au Bureau de l'Identité (en costume : fortement recommandé)
  par le PNJ depuis l'interface PNJ (scan du badge → appareil photo → envoi)
  → validation automatique si prise par un PNJ

Sans photo validée :
  avatar silhouette générique « Citoyen en cours de recensement »
```

### 7.2 Règles

**RG-60** : formats acceptés JPEG/PNG/HEIC ; redimensionnement serveur à 512×512 et 128×128 (vignette) ; suppression des métadonnées EXIF (localisation).
**RG-61** : une seule photo active par joueur ; l'historique des photos refusées est supprimé.
**RG-62** : les photos sont supprimées 30 jours après la partie (configurable), sauf consentement explicite pour l'album souvenir.
**RG-63** : la photo est affichée selon le niveau de connaissance (02 § 5.1) dans le profil, les contacts, les avis de recherche, les votes de désignation, l'écran TV et la régie.

---

## 8. Exigences non fonctionnelles

| Domaine | Exigence |
|---------|----------|
| Performance | Résultat d'un scan affiché en moins de 1 s (réseau correct) ; diffusion reçue par tous en moins de 2 s |
| Charge | 30 joueurs + 5 organisateurs + 1 TV, pic de 10 scans/s (début de soirée) |
| Disponibilité | Aucun redémarrage serveur nécessaire pendant 6 h ; reprise de l'état en moins de 1 min après un crash (état intégralement en base) |
| Résilience client | Lecture hors ligne de tout le contenu déjà débloqué ; reconnexion automatique ; resynchronisation au retour du réseau |
| Compatibilité | iOS Safari 16.4+, Chrome Android 100+, Samsung Internet récent ; écrans de 360 à 430 px de large |
| Batterie | Pas de géolocalisation, pas de Bluetooth (PWA), pas de sondage réseau agressif ; mode sombre par défaut ; WebSocket unique |
| Accessibilité | Contraste AA, taille de texte minimale 16 px, cibles tactiles ≥ 44 px, aucune information portée uniquement par la couleur, animations désactivables |
| Langue | Français (V1), architecture i18n prête (V3) |
| Confidentialité | RGPD : consentement, minimisation, aucun traceur tiers, suppression à J+30 |
| Sécurité | Voir 04 § 7 |
