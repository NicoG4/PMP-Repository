# 04 — Cahier des charges technique

## 1. Principes d'architecture

1. **Monolithe simple, serveur faisant autorité.** 30 joueurs, c'est une charge négligeable. Un seul service applicatif, une seule base, un seul déploiement. Aucune microarchitecture.
2. **Le client ne reçoit jamais une donnée qu'il n'a pas débloquée.** Les règles de visibilité sont appliquées côté serveur (projection par joueur). Inspecter le réseau dans le navigateur ne doit rien révéler.
3. **Tout l'état est en base.** Le serveur peut redémarrer à tout moment sans perte (minuteries comprises : elles sont stockées sous forme d'échéances).
4. **Une seule base de code client** pour la PWA joueur, la régie, l'écran TV, la borne et l'APK Android (via Capacitor).
5. **Scénario en tant que code** : le contenu vit dans des fichiers versionnés, validés puis importés.
6. **Moteur de règles pur et testé** : conditions et effets sont des fonctions TypeScript sans effet de bord en dehors de la transaction fournie.

## 2. Pile technique recommandée

| Couche | Choix | Justification |
|--------|-------|---------------|
| Langage | **TypeScript** partout | Types partagés client/serveur, un seul langage pour une petite équipe |
| Front | **React 18 + Vite** | Écosystème, compatibilité Capacitor, recrutement facile |
| PWA | **vite-plugin-pwa (Workbox)** | Manifest, service worker, cache hors ligne |
| UI | **CSS natif** + composants maison | Thèmes (officiel / Réseau) par variables CSS ; aucune dépendance de style (MVP) |
| Données client | **TanStack Query** + **IndexedDB** (`idb-keyval`) | Cache, invalidation sur événement temps réel, persistance hors ligne |
| Lecture QR | **`qr-scanner`** (nimiq) avec repli `BarcodeDetector` natif | Léger, fonctionne sur iOS Safari |
| Back | **Node.js 20 + Fastify** | Rapide, simple, validation de schémas intégrée |
| Temps réel | **Socket.IO** | Reconnexion automatique, salles (rooms), repli long-polling sur réseau capricieux |
| Validation | **Zod** (schémas partagés) | Même schéma pour l'API, le scénario et le client |
| Base | **PostgreSQL 16** | Transactions, JSONB pour effets et conditions, fiabilité |
| Accès base | **`pg`** + migrations SQL versionnées | SQL explicite, verrous `FOR UPDATE` maîtrisés ; types d'API partagés via `@nova/shared` |
| Images | **sharp** | Redimensionnement, suppression des EXIF |
| Impression | Pages HTML + CSS d'impression, **qrcode** (npm) | Pas de génération PDF côté serveur en V1 |
| Mobile natif | **Capacitor 6** (Android uniquement) | Même build web, plugins BLE / NFC / notifications |
| Tests | **Vitest** (moteur, API), **Playwright** (parcours), **k6** ou script Socket.IO (charge) | |
| Déploiement | **Docker Compose** : Caddy + app + Postgres | HTTPS automatique, un seul serveur |

Alternative écartée : **Supabase / Firebase**. Gain réel sur l'authentification et le temps réel, mais le moteur de règles transactionnel (cascade d'effets, projections par joueur) serait dispersé entre fonctions serveur et règles de sécurité de lignes. Pour ce jeu, la logique métier *est* le produit : un serveur maison est plus simple à raisonner et à tester.

## 3. Vue d'ensemble

```
                    ┌─────────────────────────────────────────────┐
                    │              Serveur (1 VPS)                │
  Téléphones        │  ┌───────┐   ┌───────────────────────────┐  │
  (PWA / APK) ─────HTTPS──▶│ Caddy │──▶│ App Node.js (Fastify)     │  │
  Régie (laptop) ──WSS────▶│ TLS   │   │  ├─ API REST /api/*       │  │
  Écran TV ────────────────▶│       │   │  ├─ Socket.IO /rt         │  │
  Borne (tablette)  │  └───────┘   │  ├─ Moteur de règles      │  │
                    │              │  ├─ Planificateur (tick)  │  │
                    │              │  ├─ Projections joueur    │  │
                    │              │  └─ Fichiers statiques    │  │
                    │              └─────────┬─────────────────┘  │
                    │                        │                    │
                    │              ┌─────────▼────────┐ ┌───────┐ │
                    │              │ PostgreSQL 16    │ │/data/ │ │
                    │              │ (état complet)   │ │media  │ │
                    │              └──────────────────┘ └───────┘ │
                    └─────────────────────────────────────────────┘
```

## 4. Organisation du code (monorepo pnpm)

```
nova-aeternum/
├─ apps/
│  ├─ web/                      # Client unique (React + Vite)
│  │  ├─ src/
│  │  │  ├─ player/             # PWA joueur (routes /, /missions, /dossiers, /contacts…)
│  │  │  ├─ gm/                 # Régie (routes /regie/*)
│  │  │  ├─ tv/                 # Écran public (/tv)
│  │  │  ├─ kiosk/              # Borne citoyenne (/borne)
│  │  │  ├─ native/             # Ponts Capacitor (BLE, NFC) — chargés si Capacitor présent
│  │  │  ├─ ui/                 # Composants + thèmes (officiel, réseau)
│  │  │  └─ lib/                # Client API, socket, file hors ligne
│  │  └─ capacitor.config.ts
│  └─ server/
│     ├─ src/
│     │  ├─ api/                # Routes Fastify (player, gm, public, tv)
│     │  ├─ realtime/           # Socket.IO : authentification, salles, émission
│     │  ├─ engine/             # Moteur : conditions, effets, déductions, cascade
│     │  ├─ projections/        # Vues filtrées par joueur (ce qu'il a le droit de voir)
│     │  ├─ scheduler/          # Tick : expirations de statuts, clôture des votes
│     │  ├─ scenario/           # Import, validation, réinitialisation
│     │  ├─ media/              # Upload, sharp, URL signées
│     │  └─ db/                 # Migrations SQL, accès pg
│     └─ test/
├─ packages/
│  ├─ shared/                   # Types, schémas Zod, catalogue d'effets et de conditions
│  └─ scenario-cli/             # `nova validate scenario/` et `nova pack`
├─ scenarios/
│  └─ grand-bal/                # Scénario de référence (YAML + images)
└─ deploy/
   ├─ docker-compose.yml
   └─ Caddyfile
```

## 5. Architecture API

### 5.1 Authentification

| Profil | Mécanisme |
|--------|-----------|
| Joueur | URL `https://<domaine>/j/<jeton_invitation>` (dans le QR personnel) → échange contre un **jeton de session** opaque (256 bits, stocké haché en base), conservé en `localStorage` et envoyé en `Authorization: Bearer` (API) et dans `auth` (Socket.IO). Durée : 36 h |
| Organisation | Identifiant + mot de passe (scrypt, sans dépendance native) → jeton de session ; rôle `admin` / `mj` / `pnj` |
| Écran TV | Jeton de lecture dédié par partie, dans l'URL `/tv?k=…` |
| Borne | Session organisation `borne` ; le joueur s'y identifie par scan de son badge, déconnexion après 90 s d'inactivité |

Le jeton porté par l'en-tête (et non un cookie) évite les difficultés de cookies entre l'APK Capacitor et le domaine.

### 5.2 Format des réponses

- JSON, dates ISO 8601 UTC.
- Erreurs : `{ "error": { "code": "CODE_INACTIF", "message": "…texte diégétique…", "hint": "…" } }`.
- Toutes les mutations joueur acceptent un en-tête **`Idempotency-Key`** (UUID généré par le client) : indispensable pour rejouer la file hors ligne sans double effet.

### 5.3 Endpoints publics et de connexion

| Méthode | Chemin | Description |
|---------|--------|-------------|
| GET | `/j/:jeton` | Page d'entrée (SPA) ; le client appelle ensuite `POST /api/auth/player` |
| POST | `/api/auth/player` | `{ invitationToken }` ou `{ playerCode }` → `{ sessionToken, player }` |
| POST | `/api/auth/staff` | `{ login, password }` → `{ sessionToken, role }` |
| POST | `/api/auth/logout` | Révoque la session courante |
| GET | `/s/:code` | Page d'entrée de scan (SPA) ; si non connecté → écran « Identifiez-vous » puis reprise du scan |
| GET | `/api/health` | Supervision |

### 5.4 Endpoints joueur (`/api/me/*`, rôle joueur)

| Méthode | Chemin | Description |
|---------|--------|-------------|
| GET | `/api/me/state` | **Instantané complet** de la vue du joueur (profil, statuts, factions visibles, missions, inventaire, journal, contacts, relations, votes ouverts, dernières diffusions, chapitre). Utilisé au démarrage et en cache hors ligne |
| GET | `/api/me/state?since=<version>` | Différentiel depuis une version (optimisation V2 ; en V1 l'instantané complet suffit : < 100 Ko) |
| POST | `/api/me/consent` | Consentements |
| POST | `/api/me/photo` | Upload multipart → photo en attente |
| POST | `/api/scan` | `{ code, source: "camera" \| "manual" \| "url" \| "nfc" }` → `ScanResult` |
| POST | `/api/clues/:clueId/transfer` | `{ targetBadgeCode }` → transfert par scan du badge du destinataire |
| POST | `/api/clues/:clueId/transfer-token` | → `{ code, expiresAt }` : QR temporaire à faire scanner |
| PUT | `/api/clues/:clueId/note` | Note personnelle |
| POST | `/api/quests/:questId/steps/:stepId/declare` | Validation déclarative |
| POST | `/api/quests/:questId/steps/:stepId/request` | `{ comment }` → demande de validation MJ |
| PUT | `/api/contacts/:characterId/tag` | `{ tag }` étiquette personnelle |
| POST | `/api/votes/:voteId/ballot` | `{ optionId }` |
| POST | `/api/items/:instanceId/use` | `{ targetBadgeCode? }` (V2 : mandat, surveillance…) |
| POST | `/api/factions/:factionId/recruit` | `{ targetBadgeCode, secret }` (V2) |
| POST | `/api/recruitments/:id/answer` | `{ accept }` (V2) |
| POST | `/api/me/help` | Appel MJ / hors jeu `{ reason? }` |
| GET | `/api/media/:id?sig=…&exp=…` | Image (URL signée HMAC, 10 min) |

Exemple de `ScanResult` :

```json
{
  "kind": "item",
  "outcome": "success",
  "title": "Rapport d'entretien du dôme",
  "flavor": "Le document porte le tampon « NE PAS LIRE ». Vous le lisez.",
  "granted": [
    { "type": "clue", "id": "c_dome_2187", "title": "Réparation extérieure" },
    { "type": "item", "id": "ii_rapport_04", "title": "Rapport d'entretien (original)" }
  ],
  "progress": [ { "questId": "q_ingenieur", "stepId": "s2", "status": "done" } ],
  "deductions": [],
  "hint": null
}
```

### 5.5 Endpoints régie (`/api/gm/*`, rôles `mj` / `admin`, sauf mention `pnj`)

| Méthode | Chemin | Description |
|---------|--------|-------------|
| GET | `/api/gm/games/:gameId/overview` | Chapitre, horloge, compteurs, alertes |
| GET | `/api/gm/games/:gameId/feed?after=` | Journal d'actions en direct |
| GET | `/api/gm/games/:gameId/requests` | File de demandes (validations, photos, appels) — **pnj** |
| POST | `/api/gm/requests/:id/resolve` | `{ decision, comment }` — **pnj** |
| GET | `/api/gm/games/:gameId/players` | Liste des joueurs avec état |
| GET | `/api/gm/players/:playerId` | Vue complète (« dieu ») |
| GET | `/api/gm/players/:playerId/as-player` | Projection telle que la voit le joueur (simulateur) |
| POST | `/api/gm/games/:gameId/effects` | `{ effects: Effect[], reason }` : **point d'entrée unique** des actions manuelles (donner objet ou indice, statut, ICC, influence, drapeau…) — **pnj** pour un sous-ensemble (statut, ICC) |
| POST | `/api/gm/games/:gameId/codes/:code/force` | `{ playerId }` déclencher un code pour un joueur |
| POST | `/api/gm/games/:gameId/chapters/advance` | `{ dryRun }` → aperçu puis exécution |
| POST | `/api/gm/games/:gameId/broadcasts` | Diffusion ad hoc ou préparée `{ templateId? , … }` |
| POST | `/api/gm/games/:gameId/votes` | Créer un vote |
| POST | `/api/gm/votes/:voteId/open` · `/close` · `/tiebreak` | Cycle de vie |
| GET | `/api/gm/votes/:voteId/live` | Participation et décompte en direct |
| POST | `/api/gm/photos/:photoId/review` | `{ approved, reason }` — **pnj** |
| POST | `/api/gm/players/:playerId/photo` | Photo prise par l'organisation — **pnj** |
| GET | `/api/gm/games/:gameId/stats` | Statistiques |
| POST | `/api/gm/players/:playerId/rotate-token` | Nouveau jeton (téléphone perdu) |
| GET | `/api/gm/badge/:badgeCode` | Statut d'un joueur par scan de badge — **pnj** |

### 5.6 Endpoints d'administration (`/api/admin/*`)

| Méthode | Chemin | Description |
|---------|--------|-------------|
| POST | `/api/admin/games` | Créer une partie |
| POST | `/api/admin/games/:gameId/scenario` | Import du paquet de scénario (ZIP) → rapport de validation |
| POST | `/api/admin/games/:gameId/reset` | Réinitialisation à l'état initial (répétition) |
| POST | `/api/admin/games/:gameId/players` | Inscription en masse (CSV) et attribution des personnages |
| GET | `/api/admin/games/:gameId/print/:sheet` | Pages imprimables : `badges`, `invitations`, `item-labels`, `gm-sheet`, `paper-ballots` |
| POST | `/api/admin/games/:gameId/start` · `/end` | Démarrage, fin (calcul de la fin et des épilogues) |
| DELETE | `/api/admin/games/:gameId/media` | Purge RGPD |

### 5.7 Temps réel (Socket.IO, espace `/rt`)

**Salles** : `game:{id}`, `player:{id}`, `faction:{id}`, `gm:{gameId}`, `tv:{gameId}`.
Un joueur rejoint `game`, `player` et ses factions (y compris secrètes). L'appartenance aux salles est recalculée quand ses factions changent.

**Serveur → client :**

| Événement | Charge utile | Destinataires |
|-----------|--------------|---------------|
| `state:invalidate` | `{ scopes: ["inventory","journal",…], version }` | joueur concerné → le client recharge `GET /api/me/state` |
| `notify` | `{ id, kind, title, body, level: "info"\|"strong"\|"fullscreen", theme }` | joueur, faction ou partie |
| `broadcast` | Diffusion complète | partie / faction / joueur / tv |
| `vote:opened` · `vote:closed` | Vote et résultats officiels | électeurs éligibles + tv |
| `status:changed` | `{ status, expiresAt }` | joueur |
| `chapter:changed` | `{ chapter }` | partie + tv |
| `theme:changed` | `{ theme: "official" \| "network" }` | joueur |
| `gm:feed` | Entrée du journal d'actions | régie |
| `gm:request` | Nouvelle demande | régie |
| `gm:alert` | Joueur inactif, erreur moteur, appel hors jeu | régie |
| `tv:scene` | Scène à afficher | tv |

**Client → serveur :** uniquement `presence:ping` (toutes les 30 s). **Toutes les mutations passent par l'API REST** (idempotence, codes HTTP, journalisation simples). Le socket ne sert qu'à pousser.

Choix « invalider puis recharger » plutôt que « pousser des diffs » : plus simple, toujours cohérent, coût négligeable (≤ 30 joueurs, instantané < 100 Ko compressé).

## 6. Moteur de règles

### 6.1 Contrat

```ts
type Trigger =
  | { kind: "scan"; code: string; playerId: string }
  | { kind: "clue_received"; playerId: string; clueId: string }
  | { kind: "quest_step_done"; playerId: string; questId: string; stepId: string }
  | { kind: "vote_closed"; voteId: string; winningOptionId: string }
  | { kind: "chapter_entered"; chapterId: string }
  | { kind: "influence_threshold"; factionId: string; threshold: number; direction: "up" | "down" }
  | { kind: "manual"; staffId: string };

interface EngineContext {
  tx: DbTransaction;          // une transaction PostgreSQL
  gameId: string;
  now: Date;
  depth: number;              // profondeur de cascade (max 5)
  emitted: DomainEvent[];     // événements à publier APRÈS commit
}

type Effect = { type: EffectType; params: Record<string, unknown>; when?: Condition };
type Condition = { all?: Condition[]; any?: Condition[]; not?: Condition } | Predicate;
```

### 6.2 Exécution

```
handle(trigger):
  BEGIN
    resolve rules for trigger (code → effets succès/échec selon conditions)
    for effect in effects: apply(effect, ctx)   // chaque handler écrit en base + pousse des DomainEvents
    cascade(ctx):                              // RG-51
      evaluate deductions for players touched
      evaluate auto quest steps for players touched
      evaluate influence thresholds for factions touched
      (récursif, depth ≤ 5)
    write action_log rows
  COMMIT
  publish ctx.emitted via Socket.IO (invalidate, notify, broadcast…)
```

- **Verrouillage** : `SELECT … FOR UPDATE` sur la ligne `game` pour sérialiser les transactions du moteur d'une même partie. Avec 10 scans/s au maximum et des transactions de quelques millisecondes, la sérialisation est sans effet perceptible et supprime toute une classe de bugs de concurrence (deux joueurs scannant la même ressource à usage unique).
- **Idempotence** : la clé `Idempotency-Key` est stockée (table `idempotency_keys`) avec la réponse ; une requête rejouée renvoie la même réponse.

### 6.3 Planificateur

Une boucle `setInterval` toutes les 5 s :
- expire les statuts (`player_statuses.expires_at < now`) → effets de fin (immunité, rumeur de KO) ;
- clôture les votes dont `closes_at < now` ;
- détecte les joueurs inactifs (régie) ;
- purge les jetons de transfert expirés.

Tout est fondé sur des échéances en base : un redémarrage du serveur ne perd aucune minuterie.

## 7. Sécurité

| Menace | Mesure |
|--------|--------|
| Lecture des secrets via le réseau | Projections côté serveur ; aucune donnée non débloquée n'est envoyée |
| Énumération des codes | Codes de 6 caractères sur un alphabet de 31 symboles (~887 M combinaisons), limitation 10 essais/min/joueur, codes inactifs indiscernables des codes inexistants |
| Vol de session | Jetons opaques hachés (SHA-256) en base, révocables, liés à la partie |
| Accès aux photos | URL signées HMAC à durée courte, pas d'index public |
| Élévation de privilèges | Contrôle de rôle sur chaque route `/api/gm` et `/api/admin` ; journalisation des actions MJ |
| Injection / XSS | Requêtes paramétrées (ORM) ; contenu du scénario en Markdown restreint rendu sans HTML brut |
| Brute force organisation | scrypt, limitation 10 essais/min par IP |
| Données personnelles | Hébergement UE, pas de traceurs, EXIF supprimés, purge automatique J+30 |

## 8. Hébergement et exploitation

### 8.1 Cible : un VPS dans l'UE

- 2 vCPU, 4 Go de RAM (environ 5 €/mois), Docker Compose : `caddy`, `app`, `postgres`.
- Nom de domaine (environ 10 €/an) ; Caddy obtient le certificat TLS automatiquement (indispensable : caméra et service worker exigent HTTPS).
- Sauvegarde : `pg_dump` toutes les 10 minutes pendant la partie vers le volume local + copie distante.
- Supervision minimale : `/api/health` + journaux structurés (pino).

### 8.2 Plan B : serveur local (aucune connexion Internet sur le lieu)

- Le même `docker-compose.yml` tourne sur un ordinateur portable relié à un routeur Wi-Fi de voyage.
- **Difficulté** : HTTPS est obligatoire pour la caméra. Solution : un sous-domaine (`local.<domaine>`) dont l'enregistrement DNS pointe vers l'IP locale (ex. `192.168.8.10`), et un certificat obtenu **à l'avance** par défi DNS-01 (Caddy + module DNS du registrar), copié sur le portable. Le routeur peut aussi résoudre ce nom localement (DNS statique).
- À préparer et tester seulement si la visite technique révèle une absence de réseau exploitable.

### 8.3 Procédure jour J (résumé)

1. J-1 : réinitialisation de la partie, vérification de l'import, impression, test de 3 téléphones (iOS, Android, ancien modèle).
2. H-2 : routeur et TV en place, test de débit dans chaque pièce, sauvegarde initiale.
3. H-1 : régie ouverte, écran TV ouvert, PNJ connectés.
4. Pendant : surveiller la file de demandes et les alertes.
5. Après : export de la chronique, sauvegarde finale, purge planifiée.

## 9. Client PWA : points techniques

### 9.1 Cache et hors ligne

| Ressource | Stratégie |
|-----------|-----------|
| Coquille de l'application (JS, CSS, polices, icônes) | Pré-cache (Workbox) |
| Images du scénario (objets, emblèmes) | Cache-first, préchargées après connexion |
| Photos des joueurs | Stale-while-revalidate (URL signées : la clé de cache ignore la signature) |
| `GET /api/me/state` | Réseau d'abord, repli sur la dernière copie en IndexedDB |
| Mutations | File d'attente en IndexedDB (`outbox`) avec `Idempotency-Key`, rejouée à la reconnexion ; interface : « Transmission au Ministère en attente… » |

Le scan hors ligne est mis en file ; le résultat s'affiche à la reconnexion (notification). Les indices ne sont **pas** pré-téléchargés en clair (aucune fuite par le cache).

### 9.2 Contraintes iOS

- Caméra dans le navigateur : fonctionne (HTTPS, geste utilisateur). En **PWA installée**, iOS peut redemander l'autorisation caméra à chaque lancement : l'appareil photo natif + URL `/s/<code>` reste le chemin de repli toujours valable.
- Notifications push web : seulement si la PWA est **installée** (iOS 16.4+) et autorisée. Elles ne sont donc **jamais** indispensables (V2, bonus).
- Pas de Web Bluetooth, pas de Web NFC, pas d'exécution en arrière-plan.
- Le WebSocket est coupé quand l'écran se verrouille : au retour, le client se reconnecte et recharge l'instantané (`visibilitychange`).

### 9.3 Économie de batterie

- Aucune géolocalisation, aucun sondage périodique hors `presence:ping` (30 s).
- Caméra libérée dès la sortie de l'écran Scanner.
- Thème sombre par défaut (écrans OLED).
- Animations courtes et désactivables.

## 10. APK Android (Capacitor)

| Aspect | Choix |
|--------|-------|
| Base de code | `apps/web` compilé, embarqué dans l'APK (fonctionne même si le site est lent) ; l'API pointe vers le serveur de la partie |
| Plugins | `@capacitor-community/bluetooth-le` (balises), NFC (plugin communautaire), `@capacitor/local-notifications`, `@capacitor/haptics`, `@capacitor-community/keep-awake` |
| Détection | `Capacitor.isNativePlatform()` active les modules `native/*` ; sinon ils n'existent pas dans l'interface |
| Distribution | APK signé téléchargeable (lien de l'organisation) ; installation « sources inconnues » ; usage principal : **appareils de l'organisation** (« Détecteurs ») |
| Permissions | `BLUETOOTH_SCAN` + `ACCESS_FINE_LOCATION` (nécessaire pour détecter des balises ; le marqueur `neverForLocation` en filtrerait une partie), `BLUETOOTH_CONNECT`, `POST_NOTIFICATIONS`, `NFC`. Les permissions BLE ne sont demandées qu'à l'activation du mode détecteur |

Détails de la proximité dans [07 — Bluetooth](07-bluetooth-proximite.md).

## 11. Qualité et tests

| Niveau | Outil | Contenu minimal |
|--------|-------|-----------------|
| Unitaires | Vitest | Chaque effet, chaque prédicat, cascade, déductions, idempotence, calcul des votes et des fins |
| Scénario | `nova validate` | Références, règles de contenu, codes uniques, accessibilité de chaque fragment (au moins 2 chemins), simulation « tous les codes scannés » sans erreur |
| API | Vitest + base PostgreSQL de test | Projections : un joueur ne voit jamais un indice non débloqué |
| Bout en bout | Playwright (profil mobile) | Connexion, scan, transfert, vote, passage de chapitre |
| Charge | Script de 40 clients Socket.IO + scans aléatoires | 10 scans/s pendant 5 min, latence p95 < 500 ms |
| Répétition | Humain | Soirée test avec 5 à 8 personnes à J-14 |

## 12. Estimation d'ordre de grandeur

Voir [08 — MVP](08-mvp-v1.md) et [09 — Roadmap](09-roadmap.md).
