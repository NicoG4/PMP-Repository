# Nova Aeternum : application du Grand Bal (MVP)

Ce dossier contient le code du MVP décrit dans `../08-mvp.md` :

- le serveur de jeu (API, moteur de règles, temps réel) ;
- l'application joueur **CIVIX**, une PWA ;
- la **régie** ;
- la vue **PNJ** ;
- l'**écran public**.

Un scénario de démonstration complet est fourni dans `scenarios/mini-bal`.

## Essayer en 5 minutes

Il suffit d'avoir **Docker Desktop** (ou Docker + Compose) :

```bash
cd gn-nova-aeternum/app/deploy
docker compose -f docker-compose.demo.yml up --build
```

Le premier lancement prend quelques minutes. Le terminal affiche ensuite un bloc **DÉMO PRÊTE** avec :

- un **lien par personnage** (6 joueurs). Ouvrez-en un par navigateur, ou en fenêtre privée, pour jouer plusieurs rôles ;
- la **régie** : `http://localhost:3000/regie`, identifiant `regie`, mot de passe `demo` ;
- la **vue PNJ** (`/pnj`) et le lien de l'**écran TV**.

Pour réafficher ces liens plus tard : `docker compose -f docker-compose.demo.yml logs app`. Pour tout effacer : `docker compose -f docker-compose.demo.yml down -v`.

Déroulé conseillé :

1. Ouvrez la régie et cliquez sur **Lancer la partie**.
2. Dans Outils, ouvrez les **Étiquettes QR** (codes des objets et des lieux) et l'écran TV.
3. Ouvrez deux joueurs. Scannez une étiquette, ou saisissez son code à 6 caractères dans « Saisir un code ». Affichez le badge d'un joueur (Profil → Afficher mon badge) et scannez-le avec l'autre.
4. Depuis la régie, envoyez une diffusion, ouvrez un vote, passez au chapitre suivant, puis terminez la partie pour voir les épilogues.

**Avec de vrais téléphones** (même Wi-Fi que l'ordinateur), relancez avec l'adresse IP de l'ordinateur :
`DEMO_URL=http://192.168.1.20:3000 docker compose -f docker-compose.demo.yml up`. Faites d'abord un `down -v` pour régénérer les liens.

Sur cette adresse en HTTP simple, la caméra intégrée à l'application est bloquée par les navigateurs : il faudrait HTTPS. Deux solutions restent possibles : scanner les QR avec l'appareil photo du téléphone, qui ouvre directement le bon écran, ou saisir les codes à la main.

Sans Docker, avec Node 22, pnpm et PostgreSQL : `pnpm install`, puis `DATABASE_URL=… pnpm demo`, puis `pnpm dev:server` et `pnpm dev:web`. Les liens affichés pointent alors vers `localhost:5173`.

## Contenu

| Dossier | Rôle |
|---|---|
| `packages/shared` | Schémas du scénario (zod), catalogue fermé des effets et conditions, contrats d'API |
| `apps/server` | Fastify 5, PostgreSQL (`pg`), Socket.IO. Contient le moteur transactionnel (`src/engine`), l'API (`src/api`), l'outil `nova` (`src/cli.ts`) et les tests |
| `apps/web` | React 19 + Vite, PWA, avec quatre interfaces : joueur, `/regie`, `/pnj`, `/tv/:partie` |
| `scenarios/mini-bal` | Scénario de démonstration : 6 personnages, 3 fragments, 9 codes, 2 votes, 3 fins |
| `deploy/` | Docker Compose (PostgreSQL + serveur + Caddy en HTTPS) |

### Adresses

| Adresse | Qui | Usage |
|---|---|---|
| `/j/<jeton>` | Joueur | Lien d'invitation, qui connecte en un geste. Il est imprimé en QR sur l'invitation. |
| `/connexion` | Joueur | Connexion de secours avec le code joueur à 8 caractères |
| `/s/<CODE>` | Joueur | Un QR scanné avec l'appareil photo du téléphone ouvre directement le résultat |
| `/regie` | Organisation | Console MJ : chapitres, joueurs, demandes, diffusions, votes, impressions |
| `/pnj` | PNJ | Contrôle de badge et sanctions, sur téléphone |
| `/tv/<partie>?k=…` | Écran de salle | Influence officielle, votes et communiqués. Le lien se trouve dans le tableau de bord de la régie. |

## Développer en local

Il faut Node 22, pnpm 10 et PostgreSQL 14 ou plus.

```bash
pnpm install
export DATABASE_URL=postgres://postgres@localhost:5432/nova

pnpm nova migrate
pnpm nova validate ../../scenarios/mini-bal
pnpm nova import ../../scenarios/mini-bal "Bal de test"   # affiche l'identifiant de la partie
pnpm nova players <partie> joueurs.csv                     # nom;personnage[;email], une ligne par joueur
pnpm nova staff regie gm 'un-mot-de-passe'                 # rôles : admin | gm | npc | kiosk
pnpm nova links <partie>                                   # liens d'invitation et codes joueurs

pnpm dev:server   # API sur :3000
pnpm dev:web      # application sur :5173 (proxy /api et /rt vers :3000)
```

Le CSV des joueurs contient une ligne par joueur, par exemple `Alice;attachee;` ou `Bob;docker;bob@example.org`. Le personnage est désigné par sa clé dans le scénario.

Les chemins passés à `pnpm nova` sont relatifs à `apps/server`.

Pour tester sur un téléphone du réseau local, ouvrez `http://<ip-du-poste>:5173`. La caméra exige HTTPS, sauf sur `localhost`. Sur téléphone, passez donc par Caddy (voir plus bas) ou utilisez la saisie manuelle des codes.

### Tests

```bash
export TEST_DATABASE_URL=postgres://postgres@localhost:5432/nova_test   # base dédiée ; chaque fichier crée son schéma
pnpm test        # 33 tests : scénario, moteur (déductions, votes, statuts, fins), API
pnpm typecheck
```

Les parcours navigateur suivants ont été vérifiés avec Playwright pendant le développement :

- connexion par invitation, tutoriel, démarrage de la partie en temps réel ;
- scan manuel, code inconnu, badge, fiche contact ;
- vote en plein écran, diffusion pirate ;
- scan hors ligne mis en file d'attente puis rejoué ;
- régie (actions sur un joueur, diffusion reçue par la TV), vue PNJ.

## Déployer pour une soirée

```bash
cd deploy
cp .env.example .env        # DOMAIN, NOVA_SECRET (openssl rand -base64 36), POSTGRES_PASSWORD
docker compose up -d --build
```

Une fois le service lancé, on prépare la partie à l'intérieur du conteneur. Les scénarios de `../scenarios` y sont montés sous `/app/scenarios`.

```bash
docker compose exec app node --import tsx src/cli.ts import /app/scenarios/mini-bal "Grand Bal"
docker compose exec app node --import tsx src/cli.ts staff regie gm '…'
# Pour le CSV : le copier dans ../scenarios/ (monté en lecture), puis :
docker compose exec app node --import tsx src/cli.ts players <partie> /app/scenarios/joueurs.csv
```

**Sans Internet sur place.** Caddy peut servir en `tls internal` ou en HTTP simple sur le réseau local. Dans ce cas, `PUBLIC_URL`, et donc l'adresse contenue dans les QR codes, doit correspondre à l'adresse que les téléphones atteignent. Les détails sont dans le `Caddyfile`.

**Ne changez jamais `NOVA_SECRET` après l'impression.** Les liens d'invitation et le lien TV en dépendent.

### Avant la soirée

1. Lancer `nova validate` sur le scénario final : il doit afficher 0 erreur. Relire les avertissements, notamment les fragments qui n'ont qu'un seul chemin.
2. Importer la partie, inscrire les joueurs, créer les comptes MJ et PNJ.
3. Imprimer depuis la régie (Tableau de bord, puis Outils) : badges, invitations, étiquettes QR des objets et lieux, fiche régie.
4. Faire une répétition : lancer, avancer d'un chapitre, terminer. Ensuite, réinitialiser la partie avec `nova reset <partie>` (ou par l'API avec un compte admin).
5. Le jour J, ouvrir la TV, la vue PNJ sur les téléphones des gardes, et garder la régie sur un ordinateur.

### Après la soirée

Les photos et données personnelles se purgent avec `DELETE /api/gm/games/:id/media` (rôle admin). Supprimez ensuite les volumes si la partie n'a plus d'usage.

## Architecture en bref

- **Toute mutation passe par `Engine.run`.** Chaque appel s'exécute dans une transaction qui verrouille la partie (`FOR UPDATE`). Le moteur applique ensuite une cascade bornée : déductions, puis étapes automatiques. Les événements ne sont publiés qu'après le commit.
- **Le serveur projette la vue de chaque joueur** (`api/projection.ts`). Le client ne reçoit jamais ce qu'il n'a pas débloqué.
- **REST pour agir, socket pour être prévenu.** Les mutations passent par REST (avec une clé d'idempotence). Le socket se contente de pousser `state:invalidate`, `notify`, `gm:*` et `tv:scene`.
- **Le hors-ligne** repose sur deux mécanismes : la dernière vue est mise en cache dans IndexedDB, et une file d'actions est rejouée au retour du réseau.
- **Écarts avec le cahier des charges technique** : `pg` au lieu de Drizzle, scrypt au lieu d'argon2, CSS natif au lieu de Tailwind. Ils sont tracés dans `../04-cdc-technique.md` et `../05-modele-de-donnees.md`.

## Limites connues du MVP

- Les **notifications push** quand l'application est fermée ne sont pas gérées. Les joueurs gardent l'application ouverte, et la TV ainsi que les PNJ relaient l'information.
- Le **Bluetooth** n'est pas utilisé : il est prévu en V2 dans l'APK Android, voir `../07-etude-bluetooth.md`.
- Il n'y a ni éditeur de scénario graphique, ni import de joueurs depuis la régie. Ces opérations passent par l'outil `nova`.
- La régie se recharge à chaque invalidation. C'est confortable jusqu'à environ 30 joueurs, ce qui couvre la cible de l'événement.
