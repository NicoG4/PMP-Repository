import type { Condition, StatusKind, Tier } from "@nova/shared";
import { maybe, q } from "../db/db";
import type { Ctx } from "./context";

/** Faits sur un joueur, chargés une fois puis évalués de façon pure. */
export interface PlayerFacts {
  playerId: string;
  characterId: string;
  characterKey: string;
  tier: Tier;
  icc: number;
  factions: Set<string>;
  secretFactions: Set<string>;
  clues: Set<string>;
  items: Set<string>;
  statuses: Set<StatusKind>;
  reputation: number;
  money: number;
  /** Clé du camp (CAMP-01), null si indécis. */
  camp: string | null;
}

export interface WorldFacts {
  chapterOrdinal: number;
  flags: Record<string, unknown>;
  influence: Record<string, number>;
  voteWinners: Record<string, string>;
  /** Camp en tête (jauge réelle la plus haute, sans égalité), null sinon. */
  winningCamp: string | null;
}

export function evaluate(cond: Condition | undefined | null, world: WorldFacts, player: PlayerFacts | null): boolean {
  if (!cond || Object.keys(cond).length === 0) return true;
  if ("all" in cond) return cond.all.every((c) => evaluate(c, world, player));
  if ("any" in cond) return cond.any.some((c) => evaluate(c, world, player));
  if ("not" in cond) return !evaluate(cond.not, world, player);
  if ("chapitre_min" in cond) return world.chapterOrdinal >= cond.chapitre_min;
  if ("chapitre_max" in cond) return world.chapterOrdinal <= cond.chapitre_max;
  if ("drapeau" in cond) {
    const v = world.flags[cond.drapeau.cle];
    if (cond.drapeau.min !== undefined) return typeof v === "number" && v >= cond.drapeau.min;
    if (cond.drapeau.egal !== undefined) return v === cond.drapeau.egal;
    return Boolean(v);
  }
  if ("influence_min" in cond) return (world.influence[cond.influence_min.faction] ?? 0) >= cond.influence_min.valeur;
  if ("vote_gagnant" in cond) return world.voteWinners[cond.vote_gagnant.vote] === cond.vote_gagnant.option;
  if ("camp_gagnant" in cond) return world.winningCamp === cond.camp_gagnant;
  if (!player) return false;
  if ("faction_est" in cond) return player.factions.has(cond.faction_est);
  if ("faction_secrete_est" in cond) return player.secretFactions.has(cond.faction_secrete_est);
  if ("possede_indice" in cond) return player.clues.has(cond.possede_indice);
  if ("possede_objet" in cond) return player.items.has(cond.possede_objet);
  if ("statut_est" in cond) return player.statuses.has(cond.statut_est);
  if ("icc_min" in cond) return player.icc >= cond.icc_min;
  if ("est_personnage" in cond) return player.characterKey === cond.est_personnage;
  if ("niveau_joueur" in cond) return player.tier === cond.niveau_joueur;
  if ("reputation_min" in cond) return player.reputation >= cond.reputation_min;
  if ("argent_min" in cond) return player.money >= cond.argent_min;
  if ("camp_est" in cond) return player.camp === cond.camp_est;
  if ("sans_camp" in cond) return player.camp === null;
  return false;
}

export async function loadWorld(ctx: Ctx): Promise<WorldFacts> {
  const chapter = await maybe<{ ordinal: number }>(
    ctx.tx,
    `SELECT c.ordinal FROM games g JOIN chapters c ON c.id = g.current_chapter_id WHERE g.id = $1`,
    [ctx.gameId],
  );
  const flags = await q<{ key: string; value: unknown }>(ctx.tx, "SELECT key, value FROM world_flags WHERE game_id = $1", [
    ctx.gameId,
  ]);
  const influence = await q<{ key: string; influence_real: number; is_camp: boolean }>(
    ctx.tx,
    `SELECT f.key, s.influence_real, f.is_camp FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.game_id = $1`,
    [ctx.gameId],
  );
  const winners = await q<{ vkey: string; okey: string }>(
    ctx.tx,
    `SELECT v.key AS vkey, o.key AS okey FROM votes v JOIN vote_options o ON o.id = v.winning_option_official
     WHERE v.game_id = $1`,
    [ctx.gameId],
  );
  return {
    chapterOrdinal: chapter?.ordinal ?? -1,
    flags: Object.fromEntries(flags.map((f) => [f.key, f.value])),
    influence: Object.fromEntries(influence.map((f) => [f.key, f.influence_real])),
    voteWinners: Object.fromEntries(winners.map((w) => [w.vkey, w.okey])),
    winningCamp: leader(influence.filter((f) => f.is_camp).map((f) => ({ key: f.key, value: f.influence_real }))),
  };
}

export async function loadPlayer(ctx: Ctx, playerId: string): Promise<PlayerFacts> {
  const p = await maybe<{ character_id: string; key: string; tier: Tier; icc: number; reputation: number; money: number }>(
    ctx.tx,
    `SELECT p.character_id, c.key, c.tier, p.icc, p.reputation, p.money FROM players p JOIN characters c ON c.id = p.character_id
     WHERE p.id = $1 AND p.game_id = $2`,
    [playerId, ctx.gameId],
  );
  if (!p) throw new Error(`Joueur inconnu : ${playerId}`);
  const factions = await q<{ key: string; visibility: string; is_camp: boolean }>(
    ctx.tx,
    `SELECT f.key, pf.visibility, f.is_camp FROM player_factions pf JOIN factions f ON f.id = pf.faction_id
     WHERE pf.player_id = $1 AND pf.left_at IS NULL`,
    [playerId],
  );
  const clues = await q<{ key: string }>(
    ctx.tx,
    "SELECT c.key FROM player_clues pc JOIN clues c ON c.id = pc.clue_id WHERE pc.player_id = $1",
    [playerId],
  );
  const items = await q<{ ikey: string; tkey: string }>(
    ctx.tx,
    `SELECT i.key AS ikey, t.key AS tkey FROM item_instances i JOIN item_templates t ON t.id = i.template_id
     WHERE i.holder_player = $1 AND i.consumed_at IS NULL`,
    [playerId],
  );
  const statuses = await q<{ kind: StatusKind }>(
    ctx.tx,
    "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL",
    [playerId],
  );
  return {
    playerId,
    characterId: p.character_id,
    characterKey: p.key,
    tier: p.tier,
    icc: p.icc,
    factions: new Set(factions.map((f) => f.key)),
    secretFactions: new Set(factions.filter((f) => f.visibility === "secret").map((f) => f.key)),
    clues: new Set(clues.map((c) => c.key)),
    items: new Set(items.flatMap((i) => [i.ikey, i.tkey])),
    statuses: new Set(statuses.map((s) => s.kind)),
    reputation: p.reputation,
    money: p.money,
    camp: factions.find((f) => f.is_camp)?.key ?? null,
  };
}

/** Clé de la plus haute valeur, null en cas d'égalité ou de liste vide. */
export function leader(rows: { key: string; value: number }[]): string | null {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  if (!sorted.length || (sorted.length > 1 && sorted[0].value === sorted[1].value)) return null;
  return sorted[0].key;
}

export async function check(ctx: Ctx, cond: Condition | undefined | null, playerId: string | null): Promise<boolean> {
  if (!cond || Object.keys(cond).length === 0) return true;
  const world = await loadWorld(ctx);
  const player = playerId ? await loadPlayer(ctx, playerId) : null;
  return evaluate(cond, world, player);
}
