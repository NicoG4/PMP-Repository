import { effectListSchema, type Electorate } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { GameError } from "../lib/errors";
import { allPlayerIds, invalidateAll, log, notify, type Ctx } from "./context";
import { loadPlayer, type PlayerFacts } from "./conditions";

interface VoteRow {
  id: string;
  key: string;
  question: string;
  electorate: Electorate;
  state: string;
  duration_sec: number;
  closes_at: Date | null;
  tie_rule: string;
}

export function isInElectorate(electorate: Electorate, facts: PlayerFacts): boolean {
  if ("tous" in electorate) return true;
  if ("factions" in electorate) return electorate.factions.some((f) => facts.factions.has(f));
  if ("personnages" in electorate) return electorate.personnages.includes(facts.characterKey);
  if ("niveaux" in electorate) return electorate.niveaux.includes(facts.tier);
  return false;
}

async function eligiblePlayers(ctx: Ctx, vote: VoteRow): Promise<string[]> {
  const out: string[] = [];
  for (const pid of await allPlayerIds(ctx)) {
    if (isInElectorate(vote.electorate, await loadPlayer(ctx, pid))) out.push(pid);
  }
  return out;
}

export async function openVote(ctx: Ctx, voteId: string) {
  const vote = await one<VoteRow>(ctx.tx, "SELECT * FROM votes WHERE id = $1 AND game_id = $2", [voteId, ctx.gameId]);
  if (vote.state !== "draft") throw new GameError("VOTE_DEJA_OUVERT", "Ce vote a déjà été ouvert.");
  const closesAt = new Date(ctx.now.getTime() + vote.duration_sec * 1000);
  await ctx.tx.query("UPDATE votes SET state = 'open', opened_at = $2, closes_at = $3 WHERE id = $1", [
    voteId,
    ctx.now,
    closesAt,
  ]);
  for (const pid of await eligiblePlayers(ctx, vote)) {
    await notify(ctx, pid, { kind: "vote", title: "Vote ouvert", body: vote.question, level: "fullscreen", ref: voteId });
  }
  invalidateAll(ctx);
  ctx.events.push({ type: "tv", gameId: ctx.gameId, scene: { kind: "vote", voteId } });
  await log(ctx, `Vote ouvert : « ${vote.question} »`);
}

export async function castBallot(ctx: Ctx, playerId: string, voteId: string, optionId: string) {
  const vote = await maybe<VoteRow>(ctx.tx, "SELECT * FROM votes WHERE id = $1 AND game_id = $2", [voteId, ctx.gameId]);
  if (!vote || vote.state !== "open" || (vote.closes_at && vote.closes_at < ctx.now)) {
    throw new GameError("VOTE_CLOS", "Le bureau de vote est fermé.");
  }
  const facts = await loadPlayer(ctx, playerId);
  if (!isInElectorate(vote.electorate, facts)) throw new GameError("NON_ELECTEUR", "Vous n'êtes pas convoqué à ce scrutin.", 403);
  if (facts.statuses.has("vote_suspended")) {
    throw new GameError("VOTE_SUSPENDU", "Votre droit de vote est suspendu. Présentez-vous au Bureau des Formalités.", 403);
  }
  if (facts.statuses.has("arrested")) {
    throw new GameError("NEUTRALISE", "Vous êtes neutralisé : impossible de voter pour le moment.", 423);
  }
  const option = await maybe(ctx.tx, "SELECT id FROM vote_options WHERE id = $1 AND vote_id = $2", [optionId, voteId]);
  if (!option) throw new GameError("OPTION_INCONNUE", "Option de vote non conforme.");
  await ctx.tx.query(
    `INSERT INTO ballots (vote_id, player_id, option_id, weight, cast_at) VALUES ($1,$2,$3,1,$4)
     ON CONFLICT (vote_id, player_id) DO UPDATE SET option_id = $3, cast_at = $4`,
    [voteId, playerId, optionId, ctx.now],
  );
  if (ctx.invalidate !== "all") ctx.invalidate.add(playerId);
  ctx.events.push({ type: "gm", gameId: ctx.gameId, at: ctx.now.toISOString(), summary: `Bulletin reçu (${vote.question.slice(0, 40)}…)` });
}

export async function tally(ctx: Ctx, voteId: string) {
  return q<{ option_id: string; key: string; is_default: boolean; count: number }>(
    ctx.tx,
    `SELECT o.id AS option_id, o.key, o.is_default, COALESCE(SUM(b.weight), 0)::int AS count
     FROM vote_options o LEFT JOIN ballots b ON b.option_id = o.id
     WHERE o.vote_id = $1 GROUP BY o.id ORDER BY o.ordinal`,
    [voteId],
  );
}

/** Clôture : en cas d'égalité sans option par défaut, le vote passe en « départage » (le MJ tranche). */
export async function closeVote(ctx: Ctx, voteId: string) {
  const vote = await one<VoteRow>(ctx.tx, "SELECT * FROM votes WHERE id = $1 AND game_id = $2", [voteId, ctx.gameId]);
  if (vote.state !== "open") throw new GameError("VOTE_NON_OUVERT", "Ce vote n'est pas ouvert.");
  const results = await tally(ctx, voteId);
  const max = Math.max(...results.map((r) => r.count));
  const leaders = results.filter((r) => r.count === max);
  if (leaders.length === 1) return finalizeVote(ctx, voteId, leaders[0].option_id);
  const fallback = leaders.find((l) => l.is_default);
  if (vote.tie_rule === "default_option" && fallback) return finalizeVote(ctx, voteId, fallback.option_id);
  await ctx.tx.query("UPDATE votes SET state = 'tiebreak', closed_at = $2 WHERE id = $1", [voteId, ctx.now]);
  await log(ctx, `⚖ Égalité au vote « ${vote.question} » : le MJ doit trancher`);
}

export async function finalizeVote(ctx: Ctx, voteId: string, winningOptionId: string) {
  const vote = await one<VoteRow>(ctx.tx, "SELECT * FROM votes WHERE id = $1", [voteId]);
  if (vote.state !== "open" && vote.state !== "tiebreak") throw new GameError("VOTE_CLOS", "Ce vote est déjà clos.");
  const results = await tally(ctx, voteId);
  const asJson = Object.fromEntries(results.map((r) => [r.option_id, r.count]));
  await ctx.tx.query(
    `UPDATE votes SET state = 'closed', closed_at = COALESCE(closed_at, $2), winning_option_official = $3,
       winning_option_real = $3, results_official = $4, results_real = $4 WHERE id = $1`,
    [voteId, ctx.now, winningOptionId, JSON.stringify(asJson)],
  );
  const option = await one<{ label: string; consequences: unknown }>(
    ctx.tx,
    "SELECT label, consequences FROM vote_options WHERE id = $1",
    [winningOptionId],
  );
  for (const pid of await allPlayerIds(ctx)) {
    await notify(ctx, pid, { kind: "vote_result", title: "Résultats officiels", body: `${vote.question} → ${option.label}`, level: "strong", ref: voteId });
  }
  invalidateAll(ctx);
  ctx.events.push({ type: "tv", gameId: ctx.gameId, scene: { kind: "vote_result", voteId } });
  await log(ctx, `Vote clos : « ${vote.question} » → ${option.label}`);
  const { applyEffects } = await import("./effects");
  await applyEffects(ctx, effectListSchema.parse(option.consequences ?? []), null, { reason: `vote ${vote.key}` });
}
