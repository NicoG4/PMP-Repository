-- Mécaniques politiques (backlog 12) : camps, réputation, monnaie, tentatives, dénonciations.

-- CAMP-01 : un camp est une faction marquée comme telle. Un joueur appartient à au plus un camp,
-- et ne le quitte jamais (serment définitif).
ALTER TABLE factions ADD COLUMN is_camp boolean NOT NULL DEFAULT false;
ALTER TABLE factions ADD COLUMN objective text;

-- REP-01, ECO-01 : valeurs de départ (définition) et valeurs vivantes (état).
ALTER TABLE characters ADD COLUMN initial_reputation int NOT NULL DEFAULT 30 CHECK (initial_reputation BETWEEN 0 AND 100);
ALTER TABLE characters ADD COLUMN initial_money int NOT NULL DEFAULT 0 CHECK (initial_money >= 0);
-- Capacités propres à un rôle : 'confirmer_denonciations', 'lire_registre'.
ALTER TABLE characters ADD COLUMN capabilities text[] NOT NULL DEFAULT '{}';
ALTER TABLE players ADD COLUMN reputation int NOT NULL DEFAULT 30 CHECK (reputation BETWEEN 0 AND 100);
ALTER TABLE players ADD COLUMN money int NOT NULL DEFAULT 0 CHECK (money >= 0);

-- ECO-02 : registre de tous les mouvements d'argent.
CREATE TABLE transactions (
  id          bigserial PRIMARY KEY,
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  from_player uuid REFERENCES players(id) ON DELETE CASCADE,   -- null : la Banque (régie, scénario)
  to_player   uuid REFERENCES players(id) ON DELETE CASCADE,   -- null : la Banque
  amount      int NOT NULL CHECK (amount > 0),
  motive      text NOT NULL DEFAULT '',
  kind        text NOT NULL,                                   -- 'payment','bribe','theft','gm','effect'
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON transactions (game_id, at DESC);
CREATE INDEX ON transactions (from_player);
CREATE INDEX ON transactions (to_player);

-- ACT-01 : tentatives au dé. Un échec interdit de retenter la même chose sur la même personne.
CREATE TABLE attempts (
  id          bigserial PRIMARY KEY,
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  actor_id    uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  target_id   uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind        text NOT NULL,                                   -- 'persuader','intimider','soudoyer','voler'
  demand      text NOT NULL DEFAULT '',
  amount      int,
  chance      int NOT NULL,
  roll        int NOT NULL,
  success     boolean NOT NULL,
  chapter_ordinal int NOT NULL,
  detail      jsonb NOT NULL DEFAULT '{}',
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON attempts (actor_id, target_id, kind);

-- JUST-01 : dénonciations.
CREATE TABLE denunciations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id     uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  accuser_id  uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  accused_id  uuid NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  camp_id     uuid NOT NULL REFERENCES factions(id) ON DELETE CASCADE,
  reason      text NOT NULL DEFAULT '',
  state       text NOT NULL DEFAULT 'open',                    -- 'open','founded','unfounded','dismissed'
  resolved_by_player uuid REFERENCES players(id) ON DELETE SET NULL,
  resolved_by_staff  uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX ON denunciations (game_id, state);
