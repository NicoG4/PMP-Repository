# 05 — Modèle de données

Base cible : **PostgreSQL 16**. Toutes les tables de jeu portent un `game_id` : plusieurs parties (répétition, rejouer le scénario avec un autre groupe) coexistent sans conflit.

Distinction essentielle :
- **Définitions** (issues du scénario, immuables pendant la partie) : personnages, factions, modèles d'objets, indices, quêtes, codes, déductions, votes préparés, fins.
- **État** (évolue pendant la partie) : joueurs, inventaires, journaux, connaissances, progression, statuts, influence, drapeaux, bulletins.

La réinitialisation d'une partie (`reset`) vide l'état et le reconstruit à partir des définitions.

---

## 1. Diagramme entité-relation (simplifié)

```
 games ─┬─< chapters
        ├─< factions ──< faction_state (1:1)
        ├─< characters ──< character_dossier_fields
        │      │  └──< relationships >── characters
        │      └─< character_factions >── factions
        ├─< players ──(1:1)── characters
        │     ├─< sessions
        │     ├─< photos
        │     ├─< player_factions >── factions          (appartenance vivante)
        │     ├─< player_statuses
        │     ├─< player_clues >── clues
        │     ├─< player_knowledge >── characters        (niveau + champs révélés)
        │     ├─< player_relationship_discoveries >── relationships
        │     ├─< player_contact_tags
        │     ├─< quest_progress / step_progress
        │     ├─< ballots >── votes
        │     ├─< encounters (rencontres)
        │     └─< notifications
        ├─< item_templates ──< item_instances (détenteur : player | null)
        ├─< clues
        ├─< deductions ──< deduction_inputs >── clues
        ├─< quests ──< quest_steps
        ├─< codes  (cible : item_instance | player badge | lieu | transfert)
        │     └─< code_activations
        ├─< votes ──< vote_options
        ├─< broadcasts (+ broadcast_templates)
        ├─< world_flags
        ├─< endings / epilogues
        ├─< gm_requests
        └─< action_log
 staff_users ─< staff_sessions
```

---

## 2. Schéma SQL (DDL de référence)

```sql
-- =========================================================
-- Types énumérés
-- =========================================================
CREATE TYPE game_status        AS ENUM ('draft','ready','running','ended','archived');
CREATE TYPE player_tier        AS ENUM ('major','secondary','citizen');
CREATE TYPE membership_vis     AS ENUM ('public','secret');
CREATE TYPE knowledge_level    AS ENUM ('unknown','glimpsed','identified','dossier'); -- 0..3
CREATE TYPE clue_kind          AS ENUM ('clue','document','proof','rumor','fragment','deduction');
CREATE TYPE clue_reliability   AS ENUM ('verified','unverified','doubtful');
CREATE TYPE item_category      AS ENUM ('document','proof','badge','access','tool','data','mystery');
CREATE TYPE code_target        AS ENUM ('item','badge','place','transfer','system');
CREATE TYPE code_scope         AS ENUM ('per_player','global');
CREATE TYPE code_possession    AS ENUM ('none','transfer');
CREATE TYPE quest_kind         AS ENUM ('main','side','faction','opening','event');
CREATE TYPE step_validation    AS ENUM ('auto_code','auto_possession','auto_counter','auto_flag','declarative','gm');
CREATE TYPE progress_status    AS ENUM ('locked','active','pending_gm','done','failed','betrayed');
CREATE TYPE status_kind        AS ENUM ('ko','arrested','surveilled','vote_suspended','access_suspended','immune','paperwork');
CREATE TYPE vote_kind          AS ENUM ('referendum','council','faction','designation');
CREATE TYPE vote_state         AS ENUM ('draft','open','closed','tiebreak');
CREATE TYPE broadcast_kind     AS ENUM ('official','alert','crisis','flash','pirate','private');
CREATE TYPE photo_state        AS ENUM ('pending','approved','rejected');
CREATE TYPE staff_role         AS ENUM ('admin','gm','npc','kiosk');
CREATE TYPE request_kind       AS ENUM ('step_validation','photo','help','arbitration');
CREATE TYPE request_state      AS ENUM ('open','resolved','dismissed');
CREATE TYPE contact_tag        AS ENUM ('ally','suspect','wanted','to_recruit','distrust');

-- =========================================================
-- Partie et organisation
-- =========================================================
CREATE TABLE games (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  scenario_key     text NOT NULL,              -- ex. 'grand-bal'
  scenario_version text NOT NULL,              -- hash du paquet importé
  status           game_status NOT NULL DEFAULT 'draft',
  current_chapter_id uuid,                     -- FK ajoutée après chapters
  starts_at        timestamptz,
  started_at       timestamptz,
  ended_at         timestamptz,
  ending_id        uuid,
  settings         jsonb NOT NULL DEFAULT '{}', -- durées, seuils, options (voir §5)
  state_version    bigint NOT NULL DEFAULT 0,  -- incrémenté à chaque transaction moteur
  tv_token_hash    text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  login         text UNIQUE NOT NULL,
  display_name  text NOT NULL,
  password_hash text NOT NULL,                 -- scrypt (sel + paramètres encodés)
  role          staff_role NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE staff_sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id    uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  token_hash  text UNIQUE NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE chapters (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id      uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key          text NOT NULL,                  -- 'acte0','acte1'…
  ordinal      int  NOT NULL,
  title        text NOT NULL,
  on_enter     jsonb NOT NULL DEFAULT '[]',    -- Effect[]
  entered_at   timestamptz,
  UNIQUE (game_id, key), UNIQUE (game_id, ordinal)
);
ALTER TABLE games ADD FOREIGN KEY (current_chapter_id) REFERENCES chapters(id);

-- =========================================================
-- Factions
-- =========================================================
CREATE TABLE factions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key           text NOT NULL,                 -- 'cabinet','garde','reseau'…
  name          text NOT NULL,
  motto         text,
  emblem_media  uuid,                          -- FK media
  color         text,
  is_hidden     boolean NOT NULL DEFAULT false,-- faction inconnue du public (Émissaires)
  is_neutral    boolean NOT NULL DEFAULT false,-- 'Citoyens'
  recruit_quota_per_chapter int NOT NULL DEFAULT 2,
  thresholds    jsonb NOT NULL DEFAULT '[]',   -- [{value:20,dir:'down',effects:[…]}]
  UNIQUE (game_id, key)
);

CREATE TABLE faction_state (
  faction_id          uuid PRIMARY KEY REFERENCES factions(id) ON DELETE CASCADE,
  influence_official  int NOT NULL CHECK (influence_official BETWEEN 0 AND 100),
  influence_real      int NOT NULL CHECK (influence_real BETWEEN 0 AND 100),
  initial_influence   int NOT NULL,
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE faction_influence_history (       -- graphe de la régie et chronique
  id          bigserial PRIMARY KEY,
  faction_id  uuid NOT NULL REFERENCES factions(id) ON DELETE CASCADE,
  official    int NOT NULL,
  real        int NOT NULL,
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);

-- =========================================================
-- Personnages (définitions) et joueurs (état)
-- =========================================================
CREATE TABLE characters (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id            uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key                text NOT NULL,
  tier               player_tier NOT NULL,
  public_name        text NOT NULL,
  public_role        text NOT NULL,             -- fonction publique
  public_description text,
  citizen_number     text NOT NULL,             -- '0427' (affiché sur le badge)
  private_brief      text,                      -- background (Markdown restreint)
  secrets            jsonb NOT NULL DEFAULT '[]', -- [{chapter:'acte1', text:'…'}] débloqués par chapitre
  objectives         jsonb NOT NULL DEFAULT '[]', -- objectifs narratifs (texte) hors quêtes
  initial_icc        int NOT NULL DEFAULT 4 CHECK (initial_icc BETWEEN 1 AND 5),
  is_npc             boolean NOT NULL DEFAULT false, -- personnage tenu par un PNJ
  UNIQUE (game_id, key), UNIQUE (game_id, citizen_number)
);

CREATE TABLE character_factions (               -- appartenance initiale (définition)
  character_id uuid REFERENCES characters(id) ON DELETE CASCADE,
  faction_id   uuid REFERENCES factions(id)   ON DELETE CASCADE,
  visibility   membership_vis NOT NULL,
  is_leader    boolean NOT NULL DEFAULT false,
  PRIMARY KEY (character_id, faction_id)
);

CREATE TABLE character_dossier_fields (         -- champs révélables du dossier
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  key          text NOT NULL,                   -- 'vraie_fonction','faction_secrete','antecedents'
  label        text NOT NULL,
  value        text NOT NULL,
  ordinal      int NOT NULL DEFAULT 0,
  UNIQUE (character_id, key)
);

CREATE TABLE relationships (                    -- liens entre personnages (définition)
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key           text NOT NULL,
  from_char     uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  to_char       uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  label         text NOT NULL,                  -- 'agent de','frère de','recherché par'
  is_secret     boolean NOT NULL DEFAULT true,
  UNIQUE (game_id, key)
);

CREATE TABLE players (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id            uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  character_id       uuid NOT NULL REFERENCES characters(id),
  real_name          text NOT NULL,             -- donnée personnelle (régie uniquement)
  contact_email      text,                      -- optionnel, envoi du lien
  invitation_token_hash text UNIQUE NOT NULL,   -- QR personnel
  player_code        text NOT NULL,             -- code de secours 8 caractères
  badge_code         text NOT NULL,             -- code du badge (rencontres)
  icc                int NOT NULL CHECK (icc BETWEEN 1 AND 5),
  theme              text NOT NULL DEFAULT 'official', -- 'official' | 'network'
  consent_photo      boolean NOT NULL DEFAULT false,
  consent_album      boolean NOT NULL DEFAULT false,
  safety_notes       text,                      -- lignes rouges (régie uniquement)
  active_photo_id    uuid,
  last_seen_at       timestamptz,
  last_action_at     timestamptz,
  epilogue_id        uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id, character_id), UNIQUE (game_id, player_code), UNIQUE (game_id, badge_code)
);

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_hash  text UNIQUE NOT NULL,
  device_hint text,                              -- 'ios-safari','android-chrome','apk','kiosk'
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE media (                             -- images du scénario et photos
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid REFERENCES games(id) ON DELETE CASCADE,
  path        text NOT NULL,                     -- chemin sur /data/media
  thumb_path  text,
  mime        text NOT NULL,
  is_personal boolean NOT NULL DEFAULT false,    -- photo de joueur → purge RGPD
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE photos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  media_id    uuid NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  state       photo_state NOT NULL DEFAULT 'pending',
  source      text NOT NULL,                     -- 'player_upload','player_camera','staff'
  reviewed_by uuid REFERENCES staff_users(id),
  reject_reason text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE players ADD FOREIGN KEY (active_photo_id) REFERENCES photos(id) ON DELETE SET NULL;

CREATE TABLE player_factions (                   -- appartenance vivante (état)
  player_id   uuid REFERENCES players(id)  ON DELETE CASCADE,
  faction_id  uuid REFERENCES factions(id) ON DELETE CASCADE,
  visibility  membership_vis NOT NULL,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  recruited_by uuid REFERENCES players(id),
  chapter_id  uuid REFERENCES chapters(id),      -- pour les quotas
  left_at     timestamptz,
  PRIMARY KEY (player_id, faction_id)
);

CREATE TABLE player_statuses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind        status_kind NOT NULL,
  started_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz,                       -- null = jusqu'à levée (borné par fin de chapitre)
  until_chapter_end boolean NOT NULL DEFAULT false,
  source      jsonb NOT NULL DEFAULT '{}',        -- {by_player, by_staff, item_instance}
  ended_at    timestamptz,
  on_end      jsonb NOT NULL DEFAULT '[]'         -- Effect[] (immunité, rumeur…)
);
CREATE INDEX ON player_statuses (expires_at) WHERE ended_at IS NULL;

-- =========================================================
-- Objets
-- =========================================================
CREATE TABLE item_templates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key           text NOT NULL,
  name          text NOT NULL,
  category      item_category NOT NULL,
  description   text,
  image_media   uuid REFERENCES media(id),
  is_physical   boolean NOT NULL DEFAULT true,
  is_faction_resource boolean NOT NULL DEFAULT false,
  use_action    jsonb,                            -- {target:'badge', effects:[…], consumes:true}
  UNIQUE (game_id, key)
);

CREATE TABLE item_instances (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  template_id   uuid NOT NULL REFERENCES item_templates(id) ON DELETE CASCADE,
  key           text NOT NULL,                    -- 'rapport_dome_original'
  label         text,                             -- variante d'exemplaire
  initial_holder_char uuid REFERENCES characters(id), -- définition
  initial_location    text,                       -- 'bibliotheque, 2e étagère'
  holder_player uuid REFERENCES players(id),      -- état
  location_note text,
  consumed_at   timestamptz,
  UNIQUE (game_id, key)
);
CREATE INDEX ON item_instances (holder_player);

CREATE TABLE item_transfers (                      -- traçabilité (chronique, arbitrage)
  id           bigserial PRIMARY KEY,
  instance_id  uuid NOT NULL REFERENCES item_instances(id) ON DELETE CASCADE,
  from_player  uuid REFERENCES players(id),
  to_player    uuid REFERENCES players(id),
  reason       text NOT NULL,                     -- 'scan','gm','confiscation','use'
  at           timestamptz NOT NULL DEFAULT now()
);

-- =========================================================
-- Indices, déductions
-- =========================================================
CREATE TABLE clues (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id        uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key            text NOT NULL,
  kind           clue_kind NOT NULL,
  title          varchar(40) NOT NULL,
  body           varchar(280) NOT NULL,
  reliability    clue_reliability NOT NULL DEFAULT 'unverified',
  image_media    uuid REFERENCES media(id),
  transferable   boolean NOT NULL DEFAULT true,
  protected      boolean NOT NULL DEFAULT false,   -- non extractible par fouille
  fragment_index int,                              -- 1..7 si kind='fragment'
  related_chars  uuid[] NOT NULL DEFAULT '{}',     -- personnages cités (liens)
  reveals        jsonb NOT NULL DEFAULT '[]',      -- Effect[] appliqués à la réception
                                                   -- (connaissance, relation, champs de dossier)
  min_chapter    int,
  UNIQUE (game_id, key)
);

CREATE TABLE player_clues (
  player_id     uuid REFERENCES players(id) ON DELETE CASCADE,
  clue_id       uuid REFERENCES clues(id)   ON DELETE CASCADE,
  obtained_at   timestamptz NOT NULL DEFAULT now(),
  source_kind   text NOT NULL,                     -- 'code','transfer','deduction','gm','chapter','search'
  source_ref    text,                              -- code, id du joueur émetteur…
  reliability_override clue_reliability,           -- certifié par l'Institut (V2)
  note          text,
  seen_at       timestamptz,
  PRIMARY KEY (player_id, clue_id)
);

CREATE TABLE deductions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id        uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key            text NOT NULL,
  result_clue_id uuid NOT NULL REFERENCES clues(id) ON DELETE CASCADE,
  condition      jsonb NOT NULL DEFAULT '{}',       -- conditions additionnelles (chapitre…)
  extra_effects  jsonb NOT NULL DEFAULT '[]',
  UNIQUE (game_id, key)
);

CREATE TABLE deduction_inputs (
  deduction_id uuid REFERENCES deductions(id) ON DELETE CASCADE,
  clue_id      uuid REFERENCES clues(id)      ON DELETE CASCADE,
  PRIMARY KEY (deduction_id, clue_id)
);

-- =========================================================
-- Connaissance des personnages et relations
-- =========================================================
CREATE TABLE player_knowledge (
  player_id     uuid REFERENCES players(id)    ON DELETE CASCADE,
  character_id  uuid REFERENCES characters(id) ON DELETE CASCADE,
  level         knowledge_level NOT NULL,
  known_fields  text[] NOT NULL DEFAULT '{}',      -- clés de character_dossier_fields révélées
  known_factions uuid[] NOT NULL DEFAULT '{}',     -- factions (y c. secrètes) découvertes
  first_met_at  timestamptz,                       -- scan du badge
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, character_id)
);

CREATE TABLE player_relationship_discoveries (
  player_id       uuid REFERENCES players(id)       ON DELETE CASCADE,
  relationship_id uuid REFERENCES relationships(id) ON DELETE CASCADE,
  source          text,
  discovered_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, relationship_id)
);

CREATE TABLE player_contact_tags (
  player_id    uuid REFERENCES players(id)    ON DELETE CASCADE,
  character_id uuid REFERENCES characters(id) ON DELETE CASCADE,
  tag          contact_tag NOT NULL,
  PRIMARY KEY (player_id, character_id)
);

CREATE TABLE encounters (                          -- rencontres (scan de badge)
  id          bigserial PRIMARY KEY,
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  scanner_id  uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  scanned_id  uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  method      text NOT NULL DEFAULT 'qr',          -- 'qr','code','nfc','ble'
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON encounters (scanner_id, scanned_id);

-- =========================================================
-- Codes d'activation
-- =========================================================
CREATE TABLE codes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id          uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  code             char(6) NOT NULL,               -- alphabet sans ambiguïté
  target           code_target NOT NULL,
  item_instance_id uuid REFERENCES item_instances(id) ON DELETE CASCADE,
  player_id        uuid REFERENCES players(id) ON DELETE CASCADE,   -- badge
  place_label      text,
  scope            code_scope NOT NULL DEFAULT 'per_player',
  max_activations  int,                            -- si global
  possession       code_possession NOT NULL DEFAULT 'none',
  active           boolean NOT NULL DEFAULT true,
  condition        jsonb NOT NULL DEFAULT '{}',
  effects_success  jsonb NOT NULL DEFAULT '[]',
  effects_failure  jsonb NOT NULL DEFAULT '[]',
  flavor_success   text,
  flavor_failure   text,
  variants         jsonb NOT NULL DEFAULT '[]',     -- [{when:Condition, effects, flavor}] évaluées en premier
  expires_at       timestamptz,                    -- codes de transfert temporaires
  payload          jsonb,                          -- transfert : {clue_id, from_player}
  UNIQUE (game_id, code)
);

CREATE TABLE code_activations (
  id          bigserial PRIMARY KEY,
  code_id     uuid NOT NULL REFERENCES codes(id) ON DELETE CASCADE,
  player_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  outcome     text NOT NULL,                       -- 'success','failure','already','exhausted','blocked'
  source      text NOT NULL,                       -- 'camera','manual','url','nfc'
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON code_activations (code_id, player_id);

CREATE TABLE scan_attempts (                       -- limitation des essais manuels
  player_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  at        timestamptz NOT NULL DEFAULT now(),
  ok        boolean NOT NULL
);

-- =========================================================
-- Quêtes et missions
-- =========================================================
CREATE TABLE quests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key           text NOT NULL,
  kind          quest_kind NOT NULL,
  title         text NOT NULL,
  summary       text,
  faction_id    uuid REFERENCES factions(id),      -- quête de faction (progression partagée)
  assign_to     jsonb NOT NULL DEFAULT '{}',        -- {characters:[…]} | {tier:'citizen'} | {all:true}
  available_from_chapter int,
  on_complete   jsonb NOT NULL DEFAULT '[]',
  on_fail       jsonb NOT NULL DEFAULT '[]',
  UNIQUE (game_id, key)
);

CREATE TABLE quest_steps (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_id      uuid NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  key           text NOT NULL,
  ordinal       int NOT NULL,
  title         text NOT NULL,
  hint          text,                               -- « Cherchez quelqu'un de l'Institut »
  hidden_until_previous boolean NOT NULL DEFAULT true,
  validation    step_validation NOT NULL,
  validation_params jsonb NOT NULL DEFAULT '{}',    -- {code}|{clue|item}|{counter:'encounters',n:5}|{flag,value}
  optional      boolean NOT NULL DEFAULT false,
  on_done       jsonb NOT NULL DEFAULT '[]',
  UNIQUE (quest_id, key)
);

CREATE TABLE quest_progress (                       -- par joueur, ou par faction si quête de faction
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_id    uuid NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  player_id   uuid REFERENCES players(id)  ON DELETE CASCADE,
  faction_id  uuid REFERENCES factions(id) ON DELETE CASCADE,
  status      progress_status NOT NULL DEFAULT 'active',
  outcome     text,
  started_at  timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CHECK ((player_id IS NULL) <> (faction_id IS NULL)),
  UNIQUE (quest_id, player_id), UNIQUE (quest_id, faction_id)
);

CREATE TABLE step_progress (
  quest_progress_id uuid REFERENCES quest_progress(id) ON DELETE CASCADE,
  step_id     uuid REFERENCES quest_steps(id) ON DELETE CASCADE,
  status      progress_status NOT NULL DEFAULT 'locked',
  counter     int NOT NULL DEFAULT 0,
  done_by     uuid REFERENCES players(id),
  done_at     timestamptz,
  PRIMARY KEY (quest_progress_id, step_id)
);

-- =========================================================
-- Votes
-- =========================================================
CREATE TABLE votes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id       uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key           text,
  kind          vote_kind NOT NULL,
  question      text NOT NULL,
  description   text,
  electorate    jsonb NOT NULL DEFAULT '{"all":true}', -- {all}|{factions:[…]}|{characters:[…]}|{tiers:[…]}
  faction_id    uuid REFERENCES factions(id),
  state         vote_state NOT NULL DEFAULT 'draft',
  duration_sec  int NOT NULL DEFAULT 300,
  opened_at     timestamptz,
  closes_at     timestamptz,
  closed_at     timestamptz,
  tie_rule      text NOT NULL DEFAULT 'gm_decides', -- 'gm_decides'|'default_option'|'runoff'
  quorum        int,
  winning_option_official uuid,
  winning_option_real     uuid,
  rigging       jsonb,                              -- V2 : {by_item, forced_option}
  results_official jsonb,                           -- {option_id: count}
  results_real     jsonb
);

CREATE TABLE vote_options (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_id       uuid NOT NULL REFERENCES votes(id) ON DELETE CASCADE,
  ordinal       int NOT NULL,
  label         text NOT NULL,
  character_id  uuid REFERENCES characters(id),     -- vote de désignation
  is_default    boolean NOT NULL DEFAULT false,
  consequences  jsonb NOT NULL DEFAULT '[]'          -- Effect[] appliqués si gagnante
);

CREATE TABLE ballots (
  vote_id     uuid REFERENCES votes(id) ON DELETE CASCADE,
  player_id   uuid REFERENCES players(id) ON DELETE CASCADE,
  option_id   uuid NOT NULL REFERENCES vote_options(id) ON DELETE CASCADE,
  weight      int NOT NULL DEFAULT 1,
  cast_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vote_id, player_id)
);

-- =========================================================
-- Diffusions, notifications, état du monde
-- =========================================================
CREATE TABLE broadcast_templates (                  -- diffusions préparées du scénario
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id    uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key        text NOT NULL,
  kind       broadcast_kind NOT NULL,
  sender     text NOT NULL,                         -- 'Cabinet du Gouverneur','Le Réseau'…
  title      text NOT NULL,
  body       text NOT NULL,
  fullscreen boolean NOT NULL DEFAULT false,
  chapter_hint text,
  UNIQUE (game_id, key)
);

CREATE TABLE broadcasts (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  template_id uuid REFERENCES broadcast_templates(id),
  kind        broadcast_kind NOT NULL,
  sender      text NOT NULL,
  title       text NOT NULL,
  body        text NOT NULL,
  fullscreen  boolean NOT NULL DEFAULT false,
  audience    jsonb NOT NULL DEFAULT '{"all":true}', -- {all}|{factions}|{players}|{tiers}
  show_on_tv  boolean NOT NULL DEFAULT true,
  sent_by     uuid REFERENCES staff_users(id),
  sent_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (                         -- fil personnel (diffusions résolues + événements)
  id          bigserial PRIMARY KEY,
  player_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind        text NOT NULL,                         -- 'broadcast','clue','item','quest','deduction','status','vote'
  ref_id      text,
  title       text NOT NULL,
  body        text,
  level       text NOT NULL DEFAULT 'info',          -- 'info','strong','fullscreen'
  created_at  timestamptz NOT NULL DEFAULT now(),
  read_at     timestamptz
);
CREATE INDEX ON notifications (player_id, created_at DESC);

CREATE TABLE world_flags (
  game_id     uuid REFERENCES games(id) ON DELETE CASCADE,
  key         text NOT NULL,
  value       jsonb NOT NULL,
  initial     jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (game_id, key)
);

CREATE TABLE endings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id    uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  key        text NOT NULL,
  ordinal    int NOT NULL,                             -- ordre d'évaluation
  title      text NOT NULL,
  body       text NOT NULL,
  condition  jsonb NOT NULL DEFAULT '{}',              -- {} = fin par défaut
  UNIQUE (game_id, key)
);
ALTER TABLE games ADD FOREIGN KEY (ending_id) REFERENCES endings(id);

CREATE TABLE epilogues (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id      uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  ordinal      int NOT NULL,
  condition    jsonb NOT NULL DEFAULT '{}',
  body         text NOT NULL
);
ALTER TABLE players ADD FOREIGN KEY (epilogue_id) REFERENCES epilogues(id);

-- =========================================================
-- Régie : demandes et journal d'actions
-- =========================================================
CREATE TABLE gm_requests (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  kind        request_kind NOT NULL,
  player_id   uuid REFERENCES players(id) ON DELETE CASCADE,
  ref         jsonb NOT NULL DEFAULT '{}',             -- {quest_id, step_id} | {photo_id}
  comment     text,
  priority    int NOT NULL DEFAULT 2,                  -- 1 = urgent (hors jeu)
  state       request_state NOT NULL DEFAULT 'open',
  resolved_by uuid REFERENCES staff_users(id),
  resolution  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE TABLE action_log (                              -- source de la chronique et des stats
  id          bigserial PRIMARY KEY,
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  actor_kind  text NOT NULL,                           -- 'player','staff','system'
  actor_id    uuid,
  trigger     jsonb NOT NULL,                          -- Trigger
  effect      jsonb,                                   -- Effect appliqué
  summary     text NOT NULL,                           -- lisible par la régie
  visibility  text NOT NULL DEFAULT 'gm'               -- 'gm' | 'chronicle'
);
CREATE INDEX ON action_log (game_id, at DESC);

CREATE TABLE idempotency_keys (
  key         uuid PRIMARY KEY,
  player_id   uuid REFERENCES players(id) ON DELETE CASCADE,
  response    jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Recrutement (V2)
CREATE TABLE recruitments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  faction_id  uuid NOT NULL REFERENCES factions(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  target_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  visibility  membership_vis NOT NULL,
  state       text NOT NULL DEFAULT 'pending',          -- 'pending','accepted','refused','expired'
  chapter_id  uuid REFERENCES chapters(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz
);
```

---

## 3. Couverture du périmètre demandé

| Domaine demandé | Tables |
|-----------------|--------|
| Utilisateurs | `staff_users`, `staff_sessions`, `players`, `sessions` |
| Personnages | `characters`, `character_dossier_fields`, `character_factions` |
| Factions | `factions`, `faction_state`, `faction_influence_history`, `player_factions`, `recruitments` |
| Objets / inventaire | `item_templates`, `item_instances`, `item_transfers` |
| Indices | `clues`, `player_clues`, `deductions`, `deduction_inputs` |
| Quêtes | `quests`, `quest_steps`, `quest_progress`, `step_progress` |
| Événements | `broadcast_templates`, `broadcasts`, `notifications`, `chapters` |
| Votes | `votes`, `vote_options`, `ballots` |
| États du monde | `world_flags`, `games.current_chapter_id`, `endings`, `epilogues` |
| Relations | `relationships`, `player_relationship_discoveries`, `player_knowledge`, `player_contact_tags`, `encounters` |
| Codes et activation | `codes`, `code_activations`, `scan_attempts` |
| Statuts | `player_statuses` |
| Photos | `media`, `photos` |
| Régie / traçabilité | `gm_requests`, `action_log`, `idempotency_keys` |

---

## 4. Projections (ce que voit un joueur)

La vue `GET /api/me/state` est construite par le serveur. Règles de projection d'un **personnage** `C` pour l'observateur `P` :

| Niveau de `P → C` | Champs envoyés |
|-------------------|----------------|
| Aucune ligne / `unknown` | Rien (sauf mention « ??? » si un indice de `P` référence `C` : `{ id_opaque, label: "??? Citoyen inconnu" }`) |
| `glimpsed` | `{ id, photo_url }` |
| `identified` | + `public_name`, `citizen_number` |
| `dossier` | + `public_role`, `public_description`, statuts publics (arrêté, recherché), champs de `known_fields`, factions publiques + `known_factions` |

L'identifiant envoyé pour un personnage « ??? » est **opaque et propre à l'observateur** (HMAC de `player_id + character_id`), afin qu'on ne puisse pas recouper deux inconnus entre joueurs.

---

## 5. Paramètres de partie (`games.settings`)

```json
{
  "ko_minutes": 3,
  "arrest_minutes": 5,
  "arrest_max_minutes": 8,
  "immunity_minutes": 25,
  "transfer_token_seconds": 60,
  "inactive_alert_minutes": 25,
  "strong_notification_min_interval_sec": 600,
  "manual_code_attempts_per_min": 10,
  "influence_soft_cap": 75,
  "max_cascade_depth": 5,
  "photo_retention_days": 30,
  "features": {
    "network_theme": true,
    "app_arrests": false,
    "recruitment": false,
    "vote_rigging": false,
    "web_push": false
  }
}
```

Les indicateurs `features` permettent de livrer V2 progressivement sans divergence de base de code, et de **désactiver** une mécanique si l'équipe MJ est réduite.

---

## 6. Format du scénario (« scénario en tant que code »)

Arborescence d'un paquet :

```
scenarios/grand-bal/
├─ scenario.yaml          # métadonnées, paramètres, chapitres, drapeaux initiaux, fins
├─ factions.yaml
├─ characters/            # un fichier par personnage (facilite l'écriture à plusieurs)
│  ├─ gouverneur.yaml
│  └─ …
├─ items.yaml
├─ clues.yaml
├─ deductions.yaml
├─ quests.yaml
├─ codes.yaml             # codes d'objets et de lieux (les codes de badge sont générés)
├─ votes.yaml
├─ broadcasts.yaml
└─ media/                 # emblèmes, images d'objets
```

Extraits (gabarits, pas du contenu final) :

```yaml
# clues.yaml
- key: dome_repare_2187
  kind: clue
  title: "Réparation extérieure"
  body: "Le registre indique une réparation du dôme en 2187… depuis l'extérieur. Un ingénieur de l'Institut saurait ce que cela implique."
  reliability: verified
  related_chars: [ingenieure_chef]
  reveals:
    - { type: connaissance, character: ingenieure_chef, level: glimpsed }

- key: fragment_3
  kind: fragment
  fragment_index: 3
  title: "Fragment 3/7"
  body: "Quelqu'un vit dehors. Et ce quelqu'un sait réparer un dôme."
  protected: true
  transferable: false
```

```yaml
# deductions.yaml
- key: ded_fragment_3_a
  inputs: [dome_repare_2187, combinaisons_exterieures]
  condition: { chapitre_min: 2 }
  result: fragment_3
- key: ded_fragment_3_b            # chemin alternatif (règle des 2 chemins)
  inputs: [temoignage_ouvrier, facture_scaphandres]
  condition: { chapitre_min: 2 }
  result: fragment_3
```

```yaml
# codes.yaml
- code: auto              # généré à l'import, imprimé sur l'étiquette
  target: item
  item: rapport_dome_original
  scope: per_player
  possession: transfer
  variants:
    - when: { faction_est: institut }
      flavor: "Vous comprenez les annotations techniques."
      effects:
        - { type: donner_indice, clue: dome_repare_2187 }
        - { type: donner_indice, clue: alliage_inconnu }
  effects_success:
    - { type: donner_indice, clue: dome_repare_2187 }
  flavor_success: "Le document porte le tampon « NE PAS LIRE ». Vous le lisez."
```

```yaml
# votes.yaml
- key: etat_urgence
  kind: referendum
  question: "Faut-il prolonger l'état d'urgence jusqu'à nouvel ordre ?"
  duration_sec: 300
  options:
    - label: "Oui, pour notre sécurité"
      consequences:
        - { type: drapeau, key: etat_urgence, value: true }
        - { type: influence, faction: garde, delta: 10 }
    - label: "Non, la peur n'est pas une politique"
      consequences:
        - { type: drapeau, key: etat_urgence, value: false }
        - { type: influence, faction: reseau, delta: 8 }
```

### Validations à l'import (`nova validate`)

1. Toutes les références (`key`) existent ; aucune clé en double.
2. Titres ≤ 40 caractères, corps d'indice ≤ 280 caractères.
3. Chaque fragment de vérité possède **au moins 2 chemins** d'obtention (déductions, codes ou effets de chapitre distincts).
4. Chaque indice d'entrée d'une déduction est obtenable avant le `chapitre_min` de la déduction.
5. Règles de contenu par niveau : un citoyen a ≤ 3 éléments de départ ; chaque majeur dépend d'au moins 2 non-majeurs (dépendances déclarées dans les quêtes) ; chaque citoyen est référencé par ≥ 2 quêtes ou indices de factions différentes (avertissement, non bloquant).
6. Simulation : application de tous les effets de chapitres et de tous les codes avec un joueur fictif de chaque faction → aucune erreur moteur.
7. Les fins couvrent tous les cas (présence d'une fin sans condition).

Le rapport de validation est affiché dans la régie à l'import.


---

## Annexe — écarts de l'implémentation MVP

Le schéma de référence est `app/apps/server/src/db/migrations/`. Par rapport à ce document :

| Table | Ajout | Raison |
|---|---|---|
| `codes` | `key`, `title` | Clé du scénario (rejouer, forcer, catalogue régie) et libellé lisible |
| `codes` | `usable_when_restrained` | Codes accessibles en cellule ou KO (graffitis, appel à l'aide) |
| `codes` | `initial_active` | État d'activation restauré à la réinitialisation |
| `clues` | `initial_chars` | Personnages qui possèdent l'indice au départ |
| `vote_options` | `key` | Référence stable depuis le scénario (`vote_gagnant`) |
| `players` | `token_rotation` | Révocation du lien d'invitation sans changer le secret |
| `idempotency_keys` | (table) | Rejeu sans effet de bord des actions faites hors ligne |
