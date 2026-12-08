# 09 — Roadmap

Règle de priorisation appliquée partout : **immersion gagnée ÷ complexité technique**. Une fonctionnalité qui peut être jouée par un PNJ ou une carte papier attend une version ultérieure.

## 1. Vue d'ensemble

```
            V1 — « Le Premier Bal »         V2 — « Le Réseau s'éveille »       V3 — « La Cité Éternelle »
            Jouer une soirée complète       Mécaniques politiques dans         Réutilisable, éditable,
            de façon fiable                  l'application + sans contact      partageable
 ─────────────────────────────────────────────────────────────────────────────────────────────────────▶
  Cadrage ▸ Pointes ▸ Socle ▸ Moteur ▸ Joueur ▸ Régie ▸ Répétition ▸ SOIRÉE 1 ▸ Retour d'expérience ▸ V2 ▸ SOIRÉE 2 ▸ V3
```

## 2. V1 — « Le Premier Bal » (MVP)

Détail exact dans [08 — MVP V1](08-mvp-v1.md).

| Thème | Contenu |
|-------|---------|
| Socle | PWA, régie, TV, PNJ, déploiement, sauvegarde, impression |
| Jeu | Scan → déblocage, indices, déductions, fragments, missions, contacts à 4 niveaux, votes, diffusions, chapitres, fins |
| Immersion | Habillage officiel, double interface Réseau (si le temps le permet), vocabulaire diégétique |
| Proximité | Badge QR, codes, validation PNJ |
| Mécaniques analogiques | Arrestations, KO, recrutement, fouille, scandale : cartes + PNJ + statut posé par la régie |

**Jalon de sortie** : répétition générale réussie + test de charge → **Soirée 1**.

## 3. V2 — « Le Réseau s'éveille »

Objectif : faire passer dans l'application les mécaniques politiques qui ont le mieux fonctionné en analogique (on les choisit **après** le retour d'expérience de la soirée 1), et ajouter le sans contact.

| Priorité | Fonctionnalité | Immersion | Complexité | Notes |
|----------|----------------|-----------|------------|-------|
| 1 | **Arrestations dans l'application** : mandat (objet consommable) + scan du badge, immunité, QR de cellule | ★★★ | ★★ | Statuts déjà présents en V1 ; ajoute `use_action` des objets |
| 2 | **Résultats officiels vs réels** : trucage de vote par objet, révélation par le Réseau | ★★★ | ★ | Champs déjà prévus en base |
| 3 | **Influence réelle** visible en habillage Réseau, falsification de l'influence officielle | ★★ | ★ | |
| 4 | **NFC par URL** (autocollants dans badges et objets) + lecture Web NFC Android dans l'application | ★★ | ★ | Équitable iPhone XS+ / Android |
| 5 | **Recrutement** dans l'application avec quotas par chapitre | ★★ | ★★ | |
| 6 | **Surveillance** : rencontres d'un suspect visibles dans le fil de la Garde ; objet Brouilleur | ★★ | ★★ | S'appuie sur la table `encounters` |
| 7 | **Publication de preuve / scandale** (Écho Officiel, presse clandestine) | ★★ | ★ | Effet d'influence + diffusion automatique |
| 8 | **Fouille numérique** (copie d'un indice non protégé) | ★★ | ★ | |
| 9 | **Certification d'indice** par l'Institut | ★ | ★ | `reliability_override` déjà en base |
| 10 | **Notifications push web** (Android, iOS PWA installée) | ★ | ★★ | Bonus, jamais indispensable |
| 11 | **APK Android** (Capacitor) : haptique, keep-awake, NFC, notifications locales | ★ | ★★ | Base pour le détecteur |
| 12 | **Détecteur de signal** (APK de l'organisation + balises BLE), activé par la possession de l'objet | ★★★ | ★★★ | Voir [07](07-bluetooth-proximite.md) ; à garder pour la fin de V2 |
| 13 | **Chronique de la soirée** : frise chronologique exportable pour le debrief | ★★ | ★ | Depuis `action_log` |
| 14 | **Annulation ciblée** d'une action (rollback) | — | ★★ | Confort MJ |
| 15 | **Vue graphe** des relations | ★ | ★★ | |
| 16 | Différentiel d'état (`/api/me/state?since=`) | — | ★★ | Seulement si les mesures V1 le justifient |

**Jalon** : **Soirée 2** avec au moins les priorités 1 à 7.

## 4. V3 — « La Cité Éternelle »

Objectif : rendre le système réutilisable par d'autres organisateurs et d'autres scénarios.

| Fonctionnalité | Description |
|----------------|-------------|
| **Éditeur de scénario** dans l'interface | Création de personnages, indices, codes, déductions, quêtes, avec validation en direct et visualisation des chemins vers chaque fragment |
| **Graphe de dépendances du contenu** | Qui dépend de qui, détection des citoyens « orphelins » et des fragments à chemin unique |
| **Bibliothèque de scénarios** | Plusieurs scénarios, versions, duplication de partie, modèles |
| **Kit d'organisateur** | Assistant de préparation (checklist J-30 → J), génération des accessoires imprimables (documents vieillis, affiches, avis de recherche) |
| **Album souvenir** | Photos et chronique partageables (avec consentement) |
| **Analyse post-partie** | Courbes d'activité par joueur, indices jamais trouvés, goulots d'étranglement de l'enquête, pour améliorer le scénario |
| **Internationalisation** | Interface et scénarios multilingues |
| **Mode spectateur / régie partagée** | Plusieurs écrans TV avec scènes différentes, vue lecture seule pour des observateurs |
| **Thèmes** | Moteur de thèmes pour d'autres univers (le moteur de jeu est générique) |
| **Accessibilité avancée** | Lecture vocale des diffusions, mode gros caractères, mode daltonien |

## 5. Calendrier indicatif (V1)

Hypothèse : 1 développeur à temps plein (ou équivalent), une équipe narrative en parallèle, soirée à S+16.

| Semaine | Technique | Narratif / organisation |
|---------|-----------|-------------------------|
| S1 | Validation de ce dossier, L0 pointes techniques | Bible de l'univers, liste des factions définitive |
| S2 | L1 socle | Trame de la Grande Vérité (7 fragments), structure des actes |
| S3 | L2 format de scénario + validateur | Liste des personnages (niveaux, factions, liens) |
| S4-S5 | L3 moteur | Écriture des indices et déductions (dans le format YAML) |
| S6-S7 | L4 joueur cœur → **partie de test interne** | Écriture des quêtes |
| S8-S9 | L5 joueur complet | Diffusions, votes, fins, épilogues |
| S10-S11 | L6 régie | Accessoires, graphisme |
| S12 | L7 PNJ, TV, impression | **Gel du contenu** |
| S13 | L8 habillage + SHOULD rangs 1 à 3 | Visite du lieu |
| S14 | L9 stabilisation, **répétition générale** | Répétition, envoi des liens personnels |
| S15 | Corrections de la répétition, test de charge | Impression, préparation des accessoires |
| S16 | Gel technique (aucune mise en production les 5 derniers jours) | **SOIRÉE 1** |

## 6. Plan de validation avant la soirée

| Étape | Quand | Contenu | Critère |
|-------|-------|---------|---------|
| Partie de test interne | S7 | 3 à 4 développeurs/MJ jouent le « mini-bal » | Boucle scan → déduction ressentie comme satisfaisante |
| Test terrain réseau | J-14 | Téléphones variés dans chaque pièce du lieu | Scan < 2 s partout, sinon routeur dédié |
| Répétition générale | J-14 | 6 à 8 testeurs, 2 h, scénario réel tronqué | Aucun blocage technique ; liste de corrections |
| Test de charge | J-10 | 40 clients simulés, 10 scans/s | p95 < 500 ms, aucune erreur |
| Revue de contenu | J-10 | `nova validate` sans erreur ; relecture de chaque indice debout, sur téléphone | Lisible en 10 s |
| Test d'impression | J-5 | Scan de chaque QR imprimé (échantillon de 100 %) | Tous lisibles, y compris en lumière tamisée |
| Préparation jour J | J | Procédure 04 § 8.3 | Checklist complète |

## 7. Indicateurs à mesurer pendant la soirée 1 (pour orienter V2)

- Temps moyen par session d'application (objectif : courtes consultations).
- Nombre de scans par joueur et par acte, par niveau de joueur.
- Délai moyen entre la mise en circulation d'un indice et la déduction correspondante.
- Fragments découverts, et par combien de joueurs.
- Nombre de demandes de validation MJ et délai de traitement.
- Joueurs inactifs détectés et efficacité des relances.
- Questionnaire J+1 : moments marquants, frustrations, mécaniques analogiques préférées (→ candidates à la V2).
