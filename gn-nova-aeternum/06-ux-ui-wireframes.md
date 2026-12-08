# 06 — UX/UI et wireframes textuels

## 1. Principes UX

1. **Un seul geste à retenir : scanner.** Tout le reste se découvre.
2. **Consultation courte** : chaque écran se lit en moins de 10 secondes, debout, un verre à la main. Titres ≤ 40 caractères, textes ≤ 280.
3. **Chaque écran pointe vers le monde réel** : un indice affiche « Qui pourrait en savoir plus ? », une étape affiche une piste vers une personne ou un lieu.
4. **Le téléphone est un objet du monde** : l'application s'appelle **CIVIX**, l'implant civique officiel. Tout le vocabulaire est diégétique (voir le glossaire § 6).
5. **Deux habillages** : *Officiel* (propagande rétro-futuriste, joyeuse, crème et or, typographie administrative) et *Réseau* (terminal vert-ambre sur noir, glitch, typographie à chasse fixe).
6. **Pas de culpabilisation** : aucun compteur « vous êtes en retard », aucun classement.
7. **Accessibilité** : texte de 16 px minimum, contraste AA, cibles de 44 px, compte à rebours également lisible en texte, animations désactivables.

## 2. Identité visuelle (direction)

| Élément | Habillage Officiel | Habillage Réseau |
|---------|--------------------|------------------|
| Fond | Bleu nuit profond (#0F1A2E) avec motifs Art déco | Noir (#050805) avec lignes de balayage |
| Accent | Or (#D4AF37) | Vert phosphore (#39FF88) / ambre |
| Titres | Capitales à empattements géométriques (style affiche) | Police à chasse fixe |
| Icônes | Pictogrammes administratifs (tampons, sceaux) | ASCII / filaire |
| Ton | « Citoyen, réjouissez-vous. » | « > ils mentent. » |
| Sons (optionnels) | Carillon officiel | Bip de modem |

Le thème est porté par des variables CSS ; basculer = changer une classe sur la racine.

## 3. Navigation joueur

Barre inférieure fixe à 5 positions, le Scanner au centre et surélevé :

```
┌─────────────────────────────────────────────┐
│                                             │
│               (contenu de l'onglet)         │
│                                             │
├─────────┬─────────┬─────────┬───────┬───────┤
│   ⌂     │   ☰     │  ◉      │  ▤    │  ☺    │
│ Accueil │Missions │SCANNER  │Dossiers│Contacts│
└─────────┴─────────┴─────────┴───────┴───────┘
```

- **Accueil** : tableau de bord + fil de diffusions + accès Factions, Votes, Profil.
- **Missions** : quêtes.
- **Scanner** : caméra + saisie manuelle.
- **Dossiers** : sous-onglets *Journal* (indices, fragments) et *Objets* (inventaire).
- **Contacts** : carnet + relations.

Les Votes n'ont pas d'onglet : ils **viennent au joueur** (plein écran à l'ouverture, bandeau tant qu'ils sont ouverts).

## 4. Wireframes joueur

### 4.1 Connexion (premier lancement)

```
┌─────────────────────────────────────┐
│          ✦ C I V I X ✦              │
│   Implant civique de Nova Aeternum  │
│                                     │
│   ┌─────────────────────────────┐   │
│   │   [ animation : sceau ]     │   │
│   └─────────────────────────────┘   │
│                                     │
│   Identification en cours…          │
│   Citoyen n° 0427 reconnu.          │
│                                     │
│   ☐ J'accepte que ma photo soit     │
│     utilisée pendant la soirée      │
│     (supprimée sous 30 jours)       │
│                                     │
│   [   ACTIVER MON IMPLANT   ]       │
│                                     │
│   Pas de QR ? Saisir mon code ›     │
└─────────────────────────────────────┘
```

### 4.2 Tutoriel (3 écrans, glissables, « Passer » toujours visible)

```
 Écran 1/3                    Écran 2/3                    Écran 3/3
┌───────────────────────┐   ┌───────────────────────┐   ┌───────────────────────┐
│       ◉               │   │       ☰               │   │       ▤               │
│  SCANNEZ TOUT         │   │  VOS MISSIONS         │   │  VOS DOSSIERS         │
│  Badges, documents,   │   │  Le Ministère vous    │   │  Tout ce que vous     │
│  objets étranges.     │   │  confie des tâches.   │   │  apprenez est classé  │
│  Scanner un badge =   │   │  Certaines viennent   │   │  ici. Combinez les    │
│  rencontrer quelqu'un.│   │  d'ailleurs…          │   │  indices : la vérité  │
│                       │   │                       │   │  est en morceaux.     │
│        ● ○ ○          │   │        ○ ● ○          │   │        ○ ○ ●          │
│              Suivant ›│   │              Suivant ›│   │   [ COMMENCER ]       │
└───────────────────────┘   └───────────────────────┘   └───────────────────────┘
```

### 4.3 Accueil (tableau de bord)

```
┌─────────────────────────────────────┐
│ CIVIX            Acte I · Le Bal  ⚙ │
├─────────────────────────────────────┤
│ ┌──────┐  ÉLÉONORE VASK             │
│ │photo │  Attachée culturelle       │
│ │      │  ◆ Cabinet du Gouverneur   │
│ └──────┘  Conformité : ★★★★☆        │
│           Statut : Libre            │
├─────────────────────────────────────┤
│ ▶ PROCHAINE PISTE                   │
│ « Le discours du Gouverneur »       │
│ Trouvez qui a rédigé la page 3.     │
│                          Voir ›     │
├─────────────────────────────────────┤
│ ⚑ VOTE EN COURS · 03:12  [VOTER ›]  │  ← n'apparaît que si actif
├─────────────────────────────────────┤
│ DIFFUSIONS                          │
│ ◆ Cabinet · il y a 2 min            │
│   « Le bal est un succès.           │
│     Applaudissez. »                 │
│ ▣ Nouvel indice · il y a 6 min      │
│   « Réparation extérieure »         │
│ ✓ Étape validée · il y a 11 min     │
│                     Tout le fil ›   │
├─────────────────────────────────────┤
│ Factions ›   Votes ›   Mon profil › │
│                     (?) Hors jeu    │
├─────────┬─────────┬─────┬──────┬────┤
│ Accueil │Missions │ ◉   │Dossiers│Contacts│
└─────────┴─────────┴─────┴──────┴────┘
```

Variante **statut temporaire** (remplace le bloc « Prochaine piste ») :

```
├─────────────────────────────────────┤
│ ⛓  EN DÉTENTION · 04:21             │
│ Rendez-vous en cellule (salon bleu).│
│ Scannez le mur de la cellule.       │
│ Vous pouvez toujours parler.        │
├─────────────────────────────────────┤
```

### 4.4 Profil

```
┌─────────────────────────────────────┐
│ ‹ Retour            MON PROFIL      │
├─────────────────────────────────────┤
│         ┌──────────────┐            │
│         │    photo     │            │
│         └──────────────┘            │
│      [Changer ma photo] (en attente)│
│  ÉLÉONORE VASK — Citoyenne n° 0427  │
│  Attachée culturelle                │
│  Faction publique : Cabinet         │
│  ░ Faction secrète : Le Réseau ░    │ ← masqué, appui long pour révéler
├─────────────────────────────────────┤
│ [ Public ] [ Ma fiche ] [ Badge ]   │
├─────────────────────────────────────┤
│ MA FICHE (privée)                   │
│ Qui je suis : …                     │
│ Mes objectifs :                     │
│  • Faire lire le discours modifié   │
│  • Protéger mon frère               │
│ Mes secrets (Acte I) :              │
│  • …                                │
│ 🔒 Secrets de l'Acte II : bientôt   │
└─────────────────────────────────────┘
```

L'onglet **Badge** affiche le QR du badge en grand (si le badge physique est perdu).
La faction secrète est **masquée par défaut** et révélée par appui long : protection contre les regards par-dessus l'épaule… et petit frisson de jeu.

### 4.5 Missions (liste)

```
┌─────────────────────────────────────┐
│ MISSIONS                            │
├─────────────────────────────────────┤
│ PRINCIPALES                         │
│ ▸ Le discours truqué       ██░░ 2/4 │
│ SECONDAIRES                         │
│ ▸ Un verre pour l'Institut ░░░░ 0/2 │
│ FACTION · Le Réseau ⌁               │
│ ▸ Trouver la carte         █░░░ 1/4 │
│ OUVERTURE                           │
│ ✓ Recensement (5/5)                 │
│ ÉVÉNEMENT                           │
│ ▸ Qui a coupé le courant ? NOUVEAU  │
└─────────────────────────────────────┘
```

### 4.6 Mission (détail)

```
┌─────────────────────────────────────┐
│ ‹ Missions                          │
│ LE DISCOURS TRUQUÉ                  │
│ Principale · 2/4                    │
├─────────────────────────────────────┤
│ La page 3 du discours du Gouverneur │
│ a été remplacée. Par qui ?          │
├─────────────────────────────────────┤
│ ✓ 1. Obtenir une copie du discours  │
│ ✓ 2. Identifier la machine à écrire │
│ ● 3. Trouver la personne qui l'a    │
│      utilisée ce soir               │
│      Piste : l'Écho Officiel tient  │
│      un registre des accréditations.│
│      [ J'ai trouvé (déclarer) ]     │
│ ? 4. ???                            │
├─────────────────────────────────────┤
│ [ Demander l'avis du Ministère ]    │ ← validation MJ (si l'étape l'exige)
└─────────────────────────────────────┘
```

### 4.7 Scanner

```
┌─────────────────────────────────────┐
│ ✕                 SCANNER           │
├─────────────────────────────────────┤
│ ┌─────────────────────────────────┐ │
│ │                                 │ │
│ │      ┌───────────────┐          │ │
│ │      │   [caméra]    │          │ │
│ │      └───────────────┘          │ │
│ │                                 │ │
│ └─────────────────────────────────┘ │
│  Visez un badge, un document,       │
│  un objet ou un symbole CIVIX.      │
│                                     │
│  ⌨ Saisir un code : [ _ _ _ _ _ _ ] │
│                                     │
│  ⟲ Montrer mon badge                │
└─────────────────────────────────────┘
```

Si l'autorisation caméra est refusée : la saisie manuelle prend toute la place, et un rappel explique que l'appareil photo du téléphone fonctionne aussi.

### 4.8 Résultat de scan

```
 Succès (objet)                        Échec conditionnel
┌───────────────────────────────┐    ┌───────────────────────────────┐
│     ✦ TRANSMISSION REÇUE ✦    │    │     ✕ DOCUMENT ILLISIBLE      │
│ ┌───────┐                     │    │                               │
│ │ image │ Rapport d'entretien │    │ Les annotations sont codées.  │
│ └───────┘ du dôme             │    │ Un membre de l'Institut       │
│ « Le document porte le tampon │    │ pourrait les lire.            │
│ NE PAS LIRE. Vous le lisez. » │    │                               │
│                               │    │ [ OK ]                        │
│ + Indice : Réparation ext.    │    └───────────────────────────────┘
│ + Objet : Rapport (original)  │
│ ✓ Mission : étape 2 validée   │     Déduction (moment fort)
│                               │    ┌───────────────────────────────┐
│ [Voir l'indice] [Continuer]   │    │ ⧉ LES PIÈCES S'ASSEMBLENT…    │
└───────────────────────────────┘    │ FRAGMENT DE VÉRITÉ 3/7        │
                                     │ « Quelqu'un vit dehors. Et ce │
 Rencontre (badge)                   │ quelqu'un sait réparer un     │
┌───────────────────────────────┐    │ dôme. »                       │
│ ┌──────┐ CITOYEN IDENTIFIÉ    │    │ [ Ouvrir le journal ]         │
│ │photo │ Marius Ostrogov      │    └───────────────────────────────┘
│ └──────┘ n° 0112              │
│ Recensement : 3/5             │
│ [ Ouvrir sa fiche ] [ OK ]    │
└───────────────────────────────┘
```

### 4.9 Dossiers › Journal

```
┌─────────────────────────────────────┐
│ DOSSIERS     [ Journal ] [ Objets ] │
├─────────────────────────────────────┤
│ FRAGMENTS DE VÉRITÉ                 │
│ [■][■][■][ ][ ][ ][ ]   3/7         │
├─────────────────────────────────────┤
│ Filtrer : Tous ▾   Acte : Tous ▾    │
├─────────────────────────────────────┤
│ ▣ Réparation extérieure   ✔ vérifié │
│   Trouvé : rapport d'entretien      │
│ ▣ Combinaisons extérieures  ? n.v.  │
│   Transmis par : Marius O.          │
│ ≈ « Le Ministre ne dort jamais »    │
│   Rumeur · douteux                  │
│ ◆ Fragment 3/7                      │
│   Déduction                         │
└─────────────────────────────────────┘
```

### 4.10 Indice (détail)

```
┌─────────────────────────────────────┐
│ ‹ Journal                           │
│ RÉPARATION EXTÉRIEURE    ✔ Vérifié  │
├─────────────────────────────────────┤
│ Le registre indique une réparation  │
│ du dôme en 2187… depuis l'extérieur.│
│ Un ingénieur de l'Institut saurait  │
│ ce que cela implique.               │
├─────────────────────────────────────┤
│ Provenance : Rapport d'entretien    │
│ Obtenu : Acte I, 19:42              │
│ Personnes liées :                   │
│  [photo] ??? Individu non identifié │
├─────────────────────────────────────┤
│ ✎ Ma note : …                       │
├─────────────────────────────────────┤
│ [ ⇄ TRANSMETTRE EN FACE À FACE ]    │
└─────────────────────────────────────┘
```

**Transmettre** ouvre un choix : « Scanner le badge du destinataire » ou « Afficher un code à scanner (60 s) ».

```
┌─────────────────────────────────────┐
│ TRANSMETTRE « Réparation ext. »     │
│                                     │
│   ┌─────────────────┐               │
│   │    [ QR ]       │   0:47        │
│   └─────────────────┘               │
│   ou code : K7M-Q2P                 │
│                                     │
│ Le destinataire doit le scanner.    │
│ Vous gardez votre copie.            │
│ [ Annuler ]                         │
└─────────────────────────────────────┘
```

### 4.11 Dossiers › Objets (inventaire)

```
┌─────────────────────────────────────┐
│ DOSSIERS     [ Journal ] [ Objets ] │
├─────────────────────────────────────┤
│ DOCUMENTS & PREUVES                 │
│ ┌────┐ Rapport d'entretien (orig.)  │
│ └────┘ ✋ Physique — vous l'avez     │
│ ┌────┐ Photo du quai 7     PREUVE   │
│ └────┘ ✋ Physique                   │
│ ACCÈS & BADGES                      │
│ ┌────┐ Carte d'accès niveau 2       │
│ └────┘ Ouvre : Archives             │
│ OUTILS                              │
│ ┌────┐ Mandat d'arrêt (×1) [Utiliser]│
│ └────┘                              │
└─────────────────────────────────────┘
```

### 4.12 Contacts (carnet)

```
┌─────────────────────────────────────┐
│ CONTACTS  [ Carnet ] [ Relations ]  │
│ 🔍 Nom ou n° de citoyen             │
├─────────────────────────────────────┤
│ ⚠ AVIS DE RECHERCHE : [photo] ???   │
├─────────────────────────────────────┤
│ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐     │
│ │photo│ │photo│ │photo│ │ ░░░ │     │
│ │     │ │     │ │     │ │ ??? │     │
│ └─────┘ └─────┘ └─────┘ └─────┘     │
│ Marius  L. Vask Dr Hale  Inconnu    │
│ ◈Dossier ●Ident. ●Ident. ◌Aperçu    │
│ 🏷Allié          🏷Suspect          │
│ ┌─────┐ ┌─────┐                     │
│ │photo│ │ ??? │ …                   │
│ └─────┘ └─────┘                     │
└─────────────────────────────────────┘
```

### 4.13 Fiche contact

```
┌─────────────────────────────────────┐
│ ‹ Contacts                          │
│ ┌──────┐  MARIUS OSTROGOV           │
│ │photo │  Citoyen n° 0112           │
│ └──────┘  ◈ Dossier complet         │
│           Statut connu : Libre      │
├─────────────────────────────────────┤
│ Fonction publique : Docker, quai 7  │
│ Faction : Citoyens                  │
│ ░ Faction secrète : Le Réseau ░     │ ← révélée par un indice
│ Vraie fonction : ??? (non révélé)   │
│ Antécédents : a travaillé au dôme   │
├─────────────────────────────────────┤
│ Mon étiquette : [Allié ▾]           │
├─────────────────────────────────────┤
│ INDICES LIÉS (2)                    │
│ ▣ Combinaisons extérieures          │
│ ▣ Témoignage d'ouvrier              │
│ RELATIONS CONNUES                   │
│ ↔ frère de : L. Vask                │
└─────────────────────────────────────┘
```

Niveau **Aperçu** : seule la photo + « Individu non identifié ». Niveau **Inconnu** : silhouette + « ??? Citoyen inconnu ».

### 4.14 Contacts › Relations

```
┌─────────────────────────────────────┐
│ CONTACTS  [ Carnet ] [ Relations ]  │
├─────────────────────────────────────┤
│ [ph] Marius O. ── frère de ──▶ [ph] L. Vask │
│      source : lettre froissée       │
│ [ph] Dr Hale ── agent de ──▶ [░] ???│
│      source : déduction             │
│ [ph] Gouverneur ── recherche ──▶ [ph] Marius │
│      source : avis de recherche     │
└─────────────────────────────────────┘
```

(Vue graphe en V2.)

### 4.15 Factions

```
┌─────────────────────────────────────┐
│ ‹ Accueil         FACTIONS          │
├─────────────────────────────────────┤
│ Influence officielle                │
│ ◆ Cabinet        ███████░░░  68     │
│ ⛨ Garde Civique  █████░░░░░  47     │
│ ◎ Consortium     █████░░░░░  52     │
│ ⚗ Institut       ███░░░░░░░  31     │
│ ✎ Écho Officiel  ███░░░░░░░  29     │
│ ⌁ Le Réseau      ▓ données censurées│
├─────────────────────────────────────┤
│ MA FACTION : Cabinet du Gouverneur  │
│ « L'Unité, c'est vous. Surtout vous.»│
│ Objectifs : ██░░  Membres connus : 4│
│                         Détails ›   │
└─────────────────────────────────────┘
```

En habillage Réseau, la même vue affiche **influence officielle | réelle** côte à côte (V2).

### 4.16 Vote (plein écran à l'ouverture)

```
┌─────────────────────────────────────┐
│ ⚑ RÉFÉRENDUM CITOYEN                │
│ Clôture dans 04:37                  │
├─────────────────────────────────────┤
│ Faut-il prolonger l'état d'urgence  │
│ jusqu'à nouvel ordre ?              │
├─────────────────────────────────────┤
│ ( ) Oui, pour notre sécurité        │
│ (•) Non, la peur n'est pas une      │
│     politique                       │
├─────────────────────────────────────┤
│ [ CONFIRMER MON VOTE ]              │
│ Modifiable jusqu'à la clôture.      │
│ Vote secret. (Officiellement.)      │
└─────────────────────────────────────┘
```

Vote de désignation : options sous forme de grille de photos (avec le niveau de connaissance de l'électeur : un inconnu reste « ??? »… mais sa photo est affichée, c'est le principe d'une désignation).

Droit de vote suspendu :

```
│ ✕ VOTE SUSPENDU                     │
│ Votre conformité est Préoccupante.  │
│ Présentez-vous au Bureau des        │
│ Formalités (vestiaire) muni du      │
│ formulaire V-0TE.                   │
```

Résultats :

```
│ RÉSULTATS OFFICIELS                 │
│ Oui  ███████████░░░  58 %           │
│ Non  ████████░░░░░░  42 %           │
│ Conséquence : l'état d'urgence est  │
│ prolongé. La Garde gagne en         │
│ influence.                          │
```

### 4.17 Fil des diffusions et crise

```
 Fil                                   Crise (plein écran, vibration)
┌───────────────────────────────┐    ┌───────────────────────────────┐
│ DIFFUSIONS                    │    │ ███ ALERTE DE NIVEAU ROUGE ███│
│ ◆ Cabinet · 20:14             │    │                               │
│   Le bal est un succès.       │    │ RUPTURE D'ALIMENTATION        │
│ ⛨ Garde · 20:09               │    │ DU DÔME — SECTEUR 4           │
│   Un citoyen a été vu en      │    │                               │
│   train de réfléchir.         │    │ Restez calmes. Restez         │
│ ⌁ ▒▒ TRANSMISSION ▒▒ · 19:58  │    │ conformes. Ne regardez pas    │
│   Ils vous ont dit que dehors…│    │ par les fenêtres.             │
│ ✉ Contact anonyme · 19:40     │    │                               │
│   Le buffet. 20 h 30. Seul.   │    │ [ J'AI COMPRIS ]              │
└───────────────────────────────┘    └───────────────────────────────┘
```

### 4.18 Piratage (bascule vers l'interface du Réseau)

```
┌─────────────────────────────────────┐
│ ▒▓░ C I V ▒ X ░▓▒   ERR 451         │
│ ░░▒▒▓▓ signal intercepté ▓▓▒▒░░     │
│                                     │
│ > connexion au RÉSEAU…              │
│ > identité confirmée : 0427         │
│ > bienvenue, camarade.              │
│ > ils vous mentent depuis 4 généra- │
│   tions. aidez-nous à le prouver._  │
│                                     │
│ [ > continuer ]                     │
└─────────────────────────────────────┘
```

### 4.19 Épilogue

```
┌─────────────────────────────────────┐
│ CHRONIQUE DE NOVA AETERNUM          │
│ Fin : « L'AUBE EXTÉRIEURE »         │
├─────────────────────────────────────┤
│ Les portes se sont ouvertes à 22:41.│
│ …                                   │
├─────────────────────────────────────┤
│ VOTRE HISTOIRE                      │
│ Éléonore Vask a lu le vrai discours │
│ devant la foule. Elle dirige        │
│ aujourd'hui…                        │
├─────────────────────────────────────┤
│ Fragments découverts : 6/7          │
│ Rencontres : 17 · Indices : 23      │
│ [ Voir qui était qui ]              │  ← révélation post-jeu de toutes les identités
└─────────────────────────────────────┘
```

## 5. Wireframes régie (MJ)

### 5.1 Tableau de régie (ordinateur, 3 colonnes)

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ RÉGIE · Grand Bal (partie #3)   ⏱ 20:47 · Acte II · L'Enquête   [▶ Acte III…]   │
├────────────────────────┬─────────────────────────────────┬───────────────────────┤
│ FILE DE DEMANDES (4)   │ FIL EN DIRECT                   │ ÉTAT DU MONDE         │
│ 🔴 Hors jeu : J. (0331)│ 20:47 Marius ▶ scan Coffre (✓)  │ Fragments : ■■■■□□□   │
│    [Prendre]           │ 20:46 Vask ⇄ indice → Hale      │  F1 ✓ 9 joueurs       │
│ ● Étape « Convaincre » │ 20:46 ⧉ Hale : Fragment 4 !     │  F2 ✓ 4 joueurs       │
│   Vask [✓][✕]          │ 20:45 Garde : arrestation 0112  │  F3 ✓ 2 joueurs       │
│ ● Photo 0219 [✓][✕]    │ 20:44 Vote « urgence » : 18/24  │  F4 ✓ 1 joueur        │
│ ● Étape « Le pacte »   │ …                               │ Influence             │
│   Ostrogov [✓][✕]      │                                 │  Cabinet  68 ▼        │
├────────────────────────┤ Filtres : [tout][scans][votes]  │  Garde    57 ▲        │
│ ALERTES                │          [déductions][MJ]       │  Réseau   22 ▲        │
│ ⚠ Inactif 27 min : 0408│                                 │ Drapeaux              │
│ ⚠ Code jamais scanné : │                                 │  etat_urgence = vrai  │
│   « Coffre bleu »      │                                 │  porte_nord = faux    │
├────────────────────────┴─────────────────────────────────┴───────────────────────┤
│ ACTIONS RAPIDES : [📢 Diffuser] [⚑ Vote] [🎁 Donner] [✉ Message] [⚡ Effet] [💧 Fuite]│
└──────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Liste des joueurs

```
┌────────────────────────────────────────────────────────────────────────────┐
│ JOUEURS (24)   Filtre : [tous ▾] [faction ▾] [statut ▾]   🔍               │
├──────┬────────────────┬──────────┬────────────┬────────┬────────┬─────────┤
│Photo │Personnage      │Joueur    │Faction(s)  │Statut  │Dernière│ En ligne│
├──────┼────────────────┼──────────┼────────────┼────────┼────────┼─────────┤
│ [ ]  │É. Vask (M)     │Camille D.│Cab. / ⌁Rés.│Libre   │ 1 min  │   ●     │
│ [ ]  │M. Ostrogov (S) │Hugo L.   │Cit. / ⌁Rés.│⛓ 03:10 │ 2 min  │   ●     │
│ [?]  │Dr Hale (M)     │Inès R.   │Institut    │Libre   │ 27 min⚠│   ○     │
└──────┴────────────────┴──────────┴────────────┴────────┴────────┴─────────┘
```

### 5.3 Fiche joueur (vue « dieu »)

```
┌──────────────────────────────────────────────────────────────────┐
│ ‹ Joueurs   É. VASK (Camille D.) · n° 0427 · Majeur               │
│ [Voir comme le joueur] [Nouveau jeton] [Message] [Effet…]         │
├───────────────┬──────────────────────────────────────────────────┤
│ Photo  ✓      │ Onglets : Missions | Journal | Objets | Connaissances│
│ ICC ★★★★☆ ±   │           | Statuts | Historique | Notes sécurité  │
│ Statut: Libre │                                                  │
│ [Poser statut]│ MISSIONS                                         │
│ Factions :    │  Le discours truqué   2/4  [valider étape 3]     │
│  Cabinet (pub)│  Trouver la carte     1/4                        │
│  Réseau (sec.)│ JOURNAL (14 indices)       [+ Donner un indice]  │
│ Thème : Réseau│  …                                               │
└───────────────┴──────────────────────────────────────────────────┘
```

### 5.4 Diffusion

```
┌──────────────────────────────────────────────────────────┐
│ NOUVELLE DIFFUSION                                       │
│ Modèle : [ Préparées ▾ : « Coupure secteur 4 » ]         │
│ Type : (•)Officielle ( )Alerte ( )Crise ( )Flash ( )Pirate│
│ Émetteur affiché : [ Cabinet du Gouverneur ]             │
│ Titre : [_____________________________]                  │
│ Texte : [_____________________________]   180/280        │
│ Audience : (•)Tous ( )Faction[▾] ( )Joueurs[…] ( )Niveau │
│ ☑ Plein écran   ☑ Afficher sur la TV                     │
│ Aperçu : [ rendu téléphone ]                             │
│                                [ Annuler ] [ ENVOYER ]   │
└──────────────────────────────────────────────────────────┘
```

### 5.5 Vote

```
┌──────────────────────────────────────────────────────────┐
│ VOTE « État d'urgence »   OUVERT · 02:41   [Clôturer]    │
├──────────────────────────────────────────────────────────┤
│ Participation : 18/24 (2 suspendus)                      │
│ Oui ██████████ 10                                        │
│ Non ████████   8                                         │
│ N'ont pas voté : 0408, 0219, 0331, 0115, …               │
│ Conséquences si « Oui » : etat_urgence=vrai, Garde +10   │
│ Conséquences si « Non » : etat_urgence=faux, Réseau +8   │
└──────────────────────────────────────────────────────────┘
```

### 5.6 Passage de chapitre (confirmation avec aperçu)

```
┌──────────────────────────────────────────────────────────┐
│ PASSER À L'ACTE III · LA RÉVÉLATION                      │
├──────────────────────────────────────────────────────────┤
│ Effets qui vont s'appliquer :                            │
│  • Diffusion plein écran « Le Gouverneur va parler »     │
│  • 24 joueurs : secrets de l'Acte III débloqués          │
│  • Codes activés : Coffre bleu, Archives niv. 3          │
│  • Déductions des fragments 6 et 7 désormais possibles   │
│  • Mission événementielle « Le Référendum » pour tous    │
│ ⚠ 2 demandes encore ouvertes dans la file                │
│                         [ Annuler ] [ LANCER L'ACTE III ]│
└──────────────────────────────────────────────────────────┘
```

### 5.7 Interface PNJ (mobile)

```
┌─────────────────────────────────────┐
│ PNJ · Bureau des Formalités         │
├─────────────────────────────────────┤
│ [ ◉ SCANNER UN BADGE ]              │
├─────────────────────────────────────┤
│ Citoyen 0219 — L. Ferro             │
│ Conformité : ★★☆☆☆ (vote suspendu)  │
│ Statut : Libre                      │
│ [ ✓ Formulaire validé (+1 ICC) ]    │
│ [ ⛓ Arrêter (5 min) ] [ 💤 KO ]     │
│ [ 📷 Prendre la photo d'identité ]  │
├─────────────────────────────────────┤
│ Demandes en attente (2) ›           │
└─────────────────────────────────────┘
```

## 6. Écran public (TV, 16:9)

```
┌───────────────────────────────────────────────────────────────────────┐
│ ✦ NOVA AETERNUM · CHAÎNE CIVIQUE ✦                         20:51     │
├───────────────────────────────────────────────────────────────────────┤
│                                                                       │
│              « L'UNITÉ, C'EST VOUS. SURTOUT VOUS. »                   │
│                                                                       │
├───────────────────────────────────┬───────────────────────────────────┤
│ INFLUENCE OFFICIELLE              │ ⚠ AVIS DE RECHERCHE               │
│ Cabinet ███████ 68                │   [ photo ]                       │
│ Garde   █████   57                │   Citoyen n° 0112                 │
│ …                                 │   Récompense : conformité +1      │
├───────────────────────────────────┴───────────────────────────────────┤
│ ▶ Rappel : la tristesse est autorisée entre 14 h et 14 h 15.          │ ← bandeau défilant
└───────────────────────────────────────────────────────────────────────┘
```

Modes : *boucle de propagande*, *diffusion*, *vote en cours / résultats*, *piratage* (glitch + message du Réseau).

## 7. Glossaire diégétique (texte de l'interface)

| Terme technique | Terme affiché |
|-----------------|---------------|
| Application | CIVIX, l'implant civique |
| Connexion | Activer mon implant |
| Hors ligne | Transmission au Ministère en attente… |
| Erreur serveur | « Erreur 451 : cette information n'existe pas. Merci de ne pas l'avoir cherchée. » |
| Code invalide | « Symbole non conforme. » |
| Notification | Transmission |
| Indice | Indice / Pièce au dossier |
| Inventaire | Objets personnels déclarés |
| Contacts | Registre des rencontres |
| Influence | Indice de faveur publique |
| Statut KO | Inconscient |
| Arrestation | Détention préventive (préventive de quoi ? on ne sait pas) |
| Appel MJ | « Hors jeu / Besoin d'un organisateur » (toujours en clair, jamais diégétique) |

## 8. États transverses à prévoir pour chaque écran

| État | Comportement |
|------|--------------|
| Chargement | Squelette + sceau animé (moins de 300 ms visible) |
| Hors ligne | Bandeau discret ambre « Transmission en attente » ; contenu en cache lisible |
| Vide | Texte d'humeur (« Aucun indice. Le Ministère vous félicite de votre ignorance. ») + piste d'action |
| Bloqué (statut) | Bandeau avec compte à rebours ; actions interdites grisées avec raison |
| Erreur | Message diégétique + bouton Réessayer ; erreur technique détaillée uniquement côté régie |
