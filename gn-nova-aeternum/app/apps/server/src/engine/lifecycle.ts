import { conditionSchema, effectListSchema, type Effect } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { GameError } from "../lib/errors";
import { allPlayerIds, invalidateAll, log, notify, type Ctx } from "./context";
import { evaluate, loadPlayer, loadWorld } from "./conditions";
import { applyEffects, endStatus } from "./effects";
import { assignQuests } from "./quests";

/**
 * Remet la partie dans son état initial (répétition, rejouer), à partir des définitions
 * du scénario. Les joueurs inscrits et leurs photos sont conservés.
 */
export async function resetGame(ctx: Ctx) {
  const g = ctx.gameId;
  const tx = ctx.tx;
  const playerScoped = [
    "player_clues",
    "player_knowledge",
    "player_relationship_discoveries",
    "player_contact_tags",
    "player_statuses",
    "player_factions",
    "notifications",
    "ballots",
    "scan_attempts",
    "code_activations",
    "idempotency_keys",
  ];
  for (const t of playerScoped) {
    await tx.query(`DELETE FROM ${t} WHERE player_id IN (SELECT id FROM players WHERE game_id = $1)`, [g]);
  }
  for (const t of ["encounters", "broadcasts", "gm_requests", "action_log", "recruitments", "transactions", "attempts", "denunciations"]) {
    await tx.query(`DELETE FROM ${t} WHERE game_id = $1`, [g]);
  }
  await tx.query("DELETE FROM quest_progress WHERE quest_id IN (SELECT id FROM quests WHERE game_id = $1)", [g]);
  await tx.query("DELETE FROM item_transfers WHERE instance_id IN (SELECT id FROM item_instances WHERE game_id = $1)", [g]);
  await tx.query("DELETE FROM faction_influence_history WHERE faction_id IN (SELECT id FROM factions WHERE game_id = $1)", [g]);
  await tx.query(
    `UPDATE faction_state s SET influence_official = s.initial_influence, influence_real = s.initial_influence
     FROM factions f WHERE f.id = s.faction_id AND f.game_id = $1`,
    [g],
  );
  await tx.query("UPDATE world_flags SET value = initial WHERE game_id = $1", [g]);
  await tx.query(
    `UPDATE votes SET state = 'draft', opened_at = NULL, closes_at = NULL, closed_at = NULL,
       winning_option_official = NULL, winning_option_real = NULL, results_official = NULL, results_real = NULL, rigging = NULL
     WHERE game_id = $1`,
    [g],
  );
  await tx.query("DELETE FROM codes WHERE game_id = $1 AND target = 'transfer'", [g]);
  await tx.query("UPDATE codes SET active = initial_active WHERE game_id = $1", [g]);
  await tx.query("UPDATE chapters SET entered_at = NULL WHERE game_id = $1", [g]);
  await tx.query(
    `UPDATE item_instances i SET consumed_at = NULL, location_note = i.initial_location,
       holder_player = (SELECT p.id FROM players p WHERE p.game_id = i.game_id AND p.character_id = i.initial_holder_char)
     WHERE i.game_id = $1`,
    [g],
  );
  await tx.query(
    `UPDATE players p SET icc = c.initial_icc, theme = 'official', epilogue_id = NULL, last_action_at = NULL,
       reputation = c.initial_reputation, money = c.initial_money
     FROM characters c WHERE c.id = p.character_id AND p.game_id = $1`,
    [g],
  );
  await tx.query(
    `INSERT INTO player_factions (player_id, faction_id, visibility)
     SELECT p.id, cf.faction_id, cf.visibility FROM players p JOIN character_factions cf ON cf.character_id = p.character_id
     WHERE p.game_id = $1`,
    [g],
  );
  await tx.query(
    `INSERT INTO player_clues (player_id, clue_id, source_kind)
     SELECT p.id, c.id, 'initial' FROM clues c JOIN players p ON p.character_id = ANY(c.initial_chars)
     WHERE c.game_id = $1 ON CONFLICT DO NOTHING`,
    [g],
  );
  await tx.query(
    `UPDATE games SET status = 'ready', current_chapter_id = NULL, started_at = NULL, ended_at = NULL, ending_id = NULL
     WHERE id = $1`,
    [g],
  );
  // Statuts initiaux liés à la conformité.
  await tx.query(
    `INSERT INTO player_statuses (player_id, kind, started_at)
     SELECT id, 'vote_suspended', now() FROM players WHERE game_id = $1 AND icc <= 2`,
    [g],
  );
  // Révélations des indices de départ (ex. : un souvenir révèle un lien de parenté), appliquées en silence.
  const initialReveals = await q<{ player_id: string; reveals: unknown }>(
    tx,
    `SELECT pc.player_id, c.reveals FROM player_clues pc JOIN clues c ON c.id = pc.clue_id
     WHERE c.game_id = $1 AND pc.source_kind = 'initial' AND jsonb_array_length(c.reveals) > 0`,
    [g],
  );
  for (const r of initialReveals) {
    await applyEffects(ctx, effectListSchema.parse(r.reveals), r.player_id, { reason: "souvenirs de départ" });
  }
  await tx.query("DELETE FROM notifications WHERE player_id IN (SELECT id FROM players WHERE game_id = $1)", [g]);
  await tx.query("DELETE FROM action_log WHERE game_id = $1", [g]);
  ctx.events = ctx.events.filter((e) => e.type !== "notify" && e.type !== "gm");
  ctx.touched.clear();
  invalidateAll(ctx);
}

/** Démarre la partie : entre dans le premier chapitre. */
export async function startGame(ctx: Ctx) {
  const game = await one<{ status: string }>(ctx.tx, "SELECT status FROM games WHERE id = $1", [ctx.gameId]);
  if (game.status !== "ready") throw new GameError("ETAT_PARTIE", `La partie n'est pas prête (état : ${game.status}).`);
  await ctx.tx.query("UPDATE games SET status = 'running', started_at = $2 WHERE id = $1", [ctx.gameId, ctx.now]);
  await enterChapter(ctx, 0);
  for (const pid of await allPlayerIds(ctx)) ctx.touched.add(pid);
}

export async function previewNextChapter(ctx: Ctx) {
  const next = await nextChapter(ctx);
  if (!next) return null;
  return { key: next.key, title: next.title, ordinal: next.ordinal, effects: effectListSchema.parse(next.on_enter ?? []) };
}

async function nextChapter(ctx: Ctx) {
  const world = await loadWorld(ctx);
  return maybe<{ id: string; key: string; title: string; ordinal: number; on_enter: unknown }>(
    ctx.tx,
    "SELECT id, key, title, ordinal, on_enter FROM chapters WHERE game_id = $1 AND ordinal > $2 ORDER BY ordinal LIMIT 1",
    [ctx.gameId, world.chapterOrdinal],
  );
}

export async function advanceChapter(ctx: Ctx) {
  const game = await one<{ status: string }>(ctx.tx, "SELECT status FROM games WHERE id = $1", [ctx.gameId]);
  if (game.status !== "running") throw new GameError("ETAT_PARTIE", "La partie n'est pas en cours.");
  const next = await nextChapter(ctx);
  if (!next) throw new GameError("DERNIER_CHAPITRE", "Il n'y a plus de chapitre : terminez la partie.");
  await enterChapter(ctx, next.ordinal);
}

async function enterChapter(ctx: Ctx, ordinal: number) {
  const chapter = await one<{ id: string; key: string; title: string; on_enter: unknown }>(
    ctx.tx,
    "SELECT id, key, title, on_enter FROM chapters WHERE game_id = $1 AND ordinal = $2",
    [ctx.gameId, ordinal],
  );
  // Fin des statuts « jusqu'à la fin du chapitre ».
  const until = await q<{ player_id: string; kind: any }>(
    ctx.tx,
    `SELECT s.player_id, s.kind FROM player_statuses s JOIN players p ON p.id = s.player_id
     WHERE p.game_id = $1 AND s.ended_at IS NULL AND s.until_chapter_end`,
    [ctx.gameId],
  );
  for (const s of until) await endStatus(ctx, s.player_id, s.kind);

  await ctx.tx.query("UPDATE chapters SET entered_at = $2 WHERE id = $1", [chapter.id, ctx.now]);
  await ctx.tx.query("UPDATE games SET current_chapter_id = $2 WHERE id = $1", [ctx.gameId, chapter.id]);
  await log(ctx, `▶ Chapitre : ${chapter.title}`);
  invalidateAll(ctx);
  ctx.events.push({ type: "tv", gameId: ctx.gameId, scene: { kind: "chapter", title: chapter.title } });

  // Notification des nouveaux secrets de personnage.
  const withSecrets = await q<{ id: string }>(
    ctx.tx,
    `SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id
     WHERE p.game_id = $1 AND EXISTS (SELECT 1 FROM jsonb_array_elements(c.secrets) s WHERE s->>'chapitre' = $2)`,
    [ctx.gameId, chapter.key],
  );
  for (const p of withSecrets) {
    await notify(ctx, p.id, { kind: "secret", title: "De nouveaux souvenirs vous reviennent…", body: "Consultez votre fiche.", level: "strong" });
  }
  await applyEffects(ctx, effectListSchema.parse(chapter.on_enter ?? []), null, { reason: `chapitre ${chapter.key}` });
  await assignQuests(ctx);
}

/** Fin de partie : choix de la fin (règles ordonnées) et des épilogues personnels. */
export async function endGame(ctx: Ctx) {
  const world = await loadWorld(ctx);
  const endings = await q<{ id: string; title: string; condition: unknown }>(
    ctx.tx,
    "SELECT id, title, condition FROM endings WHERE game_id = $1 ORDER BY ordinal",
    [ctx.gameId],
  );
  const ending = endings.find((e) => evaluate(parseCond(e.condition), world, null));
  if (!ending) throw new GameError("AUCUNE_FIN", "Aucune fin ne correspond : ajoutez une fin sans condition.", 500);
  await ctx.tx.query("UPDATE games SET status = 'ended', ended_at = $2, ending_id = $3 WHERE id = $1", [
    ctx.gameId,
    ctx.now,
    ending.id,
  ]);
  for (const pid of await allPlayerIds(ctx)) {
    const facts = await loadPlayer(ctx, pid);
    const epilogues = await q<{ id: string; condition: unknown }>(
      ctx.tx,
      "SELECT id, condition FROM epilogues WHERE character_id = $1 ORDER BY ordinal",
      [facts.characterId],
    );
    const chosen = epilogues.find((e) => evaluate(parseCond(e.condition), world, facts));
    await ctx.tx.query("UPDATE players SET epilogue_id = $2 WHERE id = $1", [pid, chosen?.id ?? null]);
    await notify(ctx, pid, { kind: "ending", title: `Fin : ${ending.title}`, level: "fullscreen" });
  }
  invalidateAll(ctx);
  await log(ctx, `■ Fin de partie : ${ending.title}`);
  return ending;
}

function parseCond(c: unknown) {
  return c && Object.keys(c as object).length ? conditionSchema.parse(c) : null;
}

/** Point d'entrée des effets manuels de la régie. */
export async function applyManualEffects(ctx: Ctx, effects: Effect[], playerId: string | null, reason: string) {
  await log(ctx, `MJ : ${reason || effects.map((e) => e.type).join(", ")}`, { kind: "manual" }, effects);
  await applyEffects(ctx, effects, playerId, { reason: reason || "action MJ" });
}

/** Tâches périodiques : expiration des statuts, clôture des votes. */
export async function tick(ctx: Ctx) {
  const { closeVote } = await import("./votes");
  const expired = await q<{ player_id: string; kind: any }>(
    ctx.tx,
    `SELECT s.player_id, s.kind FROM player_statuses s JOIN players p ON p.id = s.player_id
     WHERE p.game_id = $1 AND s.ended_at IS NULL AND s.expires_at IS NOT NULL AND s.expires_at <= $2`,
    [ctx.gameId, ctx.now],
  );
  for (const s of expired) await endStatus(ctx, s.player_id, s.kind);
  const votes = await q<{ id: string }>(
    ctx.tx,
    "SELECT id FROM votes WHERE game_id = $1 AND state = 'open' AND closes_at <= $2",
    [ctx.gameId, ctx.now],
  );
  for (const v of votes) await closeVote(ctx, v.id);
  await ctx.tx.query("UPDATE codes SET active = false WHERE game_id = $1 AND target = 'transfer' AND expires_at < $2 AND active", [
    ctx.gameId,
    ctx.now,
  ]);
  return expired.length + votes.length;
}

