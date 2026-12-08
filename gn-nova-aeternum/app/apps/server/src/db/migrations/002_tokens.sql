-- Le jeton d'invitation est dérivé (HMAC) de l'identifiant du joueur et d'un compteur de rotation :
-- il peut être réimprimé à tout moment et révoqué en incrémentant le compteur.
ALTER TABLE players ADD COLUMN token_rotation int NOT NULL DEFAULT 0;
-- Nombre de destinataires d'une diffusion (statistiques de régie).
ALTER TABLE broadcasts ADD COLUMN target_count int NOT NULL DEFAULT 0;
