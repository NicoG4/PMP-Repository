import { effectListSchema } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { idOf, log, notify, touch, type Ctx } from "./context";
import { loadPlayer, loadWorld } from "./conditions";

interface StepRow {
  id: string;
  key: string;
  ordinal: number;
  title: string;
  validation: string;
  validation_params: Record<string, any>;
  optional: boolean;
  on_done: unknown;
}

/** Crée la progression d'une quête pour un joueur ou une faction (idempotent). */
export async function addQuestFor(ctx: Ctx, questId: string, who: { playerId?: string; factionId?: string }) {
  const existing = await maybe(
    ctx.tx,
    `SELECT id FROM quest_progress WHERE quest_id = $1 AND ${who.playerId ? "player_id" : "faction_id"} = $2`,
    [questId, who.playerId ?? who.factionId],
  );
  if (existing) return false;
  const prog = await one<{ id: string }>(
    ctx.tx,
    `INSERT INTO quest_progress (quest_id, player_id, faction_id, status) VALUES ($1,$2,$3,'active') RETURNING id`,
    [questId, who.playerId ?? null, who.factionId ?? null],
  );
  const steps = await q<{ id: string; ordinal: number }>(
    ctx.tx,
    "SELECT id, ordinal FROM quest_steps WHERE quest_id = $1 ORDER BY ordinal",
    [questId],
  );
  for (const [i, s] of steps.entries()) {
    await ctx.tx.query("INSERT INTO step_progress (quest_progress_id, step_id, status) VALUES ($1,$2,$3)", [
      prog.id,
      s.id,
      i === 0 ? "active" : "locked",
    ]);
  }
  const quest = await one<{ title: string }>(ctx.tx, "SELECT title FROM quests WHERE id = $1", [questId]);
  const recipients = who.playerId ? [who.playerId] : await factionMembers(ctx, who.factionId!);
  for (const pid of recipients) {
    touch(ctx, pid);
    if (ctx.report.forPlayer === pid) ctx.report.granted.push({ type: "mission", id: questId, title: quest.title });
    else await notify(ctx, pid, { kind: "mission", title: `Nouvelle mission : ${quest.title}`, ref: questId });
  }
  return true;
}

async function factionMembers(ctx: Ctx, factionId: string): Promise<string[]> {
  return (
    await q<{ player_id: string }>(
      ctx.tx,
      "SELECT player_id FROM player_factions WHERE faction_id = $1 AND left_at IS NULL",
      [factionId],
    )
  ).map((r) => r.player_id);
}

/** Attribue les quêtes disponibles au chapitre courant (appelé au démarrage et à chaque chapitre). */
export async function assignQuests(ctx: Ctx) {
  const world = await loadWorld(ctx);
  const quests = await q<{ id: string; assign_to: any; faction_id: string | null; from_chapter: number }>(
    ctx.tx,
    "SELECT id, assign_to, faction_id, from_chapter FROM quests WHERE game_id = $1 AND from_chapter <= $2",
    [ctx.gameId, world.chapterOrdinal],
  );
  for (const quest of quests) {
    const a = quest.assign_to ?? {};
    if (a.aucun) continue;
    if (a.faction) {
      // Quête de faction : progression partagée par tous les membres.
      await addQuestFor(ctx, quest.id, { factionId: await idOf(ctx, "factions", a.faction) });
      continue;
    }
    let players: { id: string }[] = [];
    if (a.tous) players = await q(ctx.tx, "SELECT id FROM players WHERE game_id = $1", [ctx.gameId]);
    else if (a.niveau)
      players = await q(
        ctx.tx,
        "SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 AND c.tier = $2",
        [ctx.gameId, a.niveau],
      );
    else if (a.personnages)
      players = await q(
        ctx.tx,
        "SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 AND c.key = ANY($2::text[])",
        [ctx.gameId, a.personnages],
      );
    for (const p of players) await addQuestFor(ctx, quest.id, { playerId: p.id });
  }
}

/** Progressions visibles par un joueur : les siennes et celles de ses factions. */
async function progressOf(ctx: Ctx, playerId: string, questId?: string) {
  return q<{ id: string; quest_id: string; status: string; faction_id: string | null }>(
    ctx.tx,
    `SELECT qp.id, qp.quest_id, qp.status, qp.faction_id FROM quest_progress qp
     WHERE (qp.player_id = $1 OR qp.faction_id IN (
       SELECT faction_id FROM player_factions WHERE player_id = $1 AND left_at IS NULL))
     ${questId ? "AND qp.quest_id = $2" : ""}`,
    questId ? [playerId, questId] : [playerId],
  );
}

/** Valide (ou fait échouer) une étape. `byPlayer` est le joueur à l'origine. */
export async function completeStep(
  ctx: Ctx,
  progressId: string,
  stepId: string,
  status: "done" | "failed",
  byPlayer: string | null,
): Promise<boolean> {
  const sp = await maybe<{ status: string }>(
    ctx.tx,
    "SELECT status FROM step_progress WHERE quest_progress_id = $1 AND step_id = $2",
    [progressId, stepId],
  );
  if (!sp || sp.status === "done" || sp.status === "failed") return false;
  const prog = await one<{ quest_id: string; status: string; player_id: string | null; faction_id: string | null }>(
    ctx.tx,
    "SELECT quest_id, status, player_id, faction_id FROM quest_progress WHERE id = $1",
    [progressId],
  );
  if (prog.status !== "active") return false;
  await ctx.tx.query(
    "UPDATE step_progress SET status = $3, done_by = $4, done_at = $5 WHERE quest_progress_id = $1 AND step_id = $2",
    [progressId, stepId, status, byPlayer, ctx.now],
  );
  const step = await one<StepRow>(ctx.tx, "SELECT * FROM quest_steps WHERE id = $1", [stepId]);
  const quest = await one<{ key: string; title: string; on_complete: unknown; on_fail: unknown }>(
    ctx.tx,
    "SELECT key, title, on_complete, on_fail FROM quests WHERE id = $1",
    [prog.quest_id],
  );
  const members = prog.player_id ? [prog.player_id] : await factionMembers(ctx, prog.faction_id!);
  members.forEach((m) => touch(ctx, m));
  await log(ctx, `Mission « ${quest.title} » : étape « ${step.title} » ${status === "done" ? "validée" : "échouée"}`);
  if (byPlayer && ctx.report.forPlayer === byPlayer) ctx.report.progress.push({ mission: quest.title, step: step.title });

  const { applyEffects } = await import("./effects");
  if (status === "failed") {
    await ctx.tx.query("UPDATE quest_progress SET status = 'failed', finished_at = $2 WHERE id = $1", [progressId, ctx.now]);
    for (const m of members) await notify(ctx, m, { kind: "mission", title: `Mission échouée : ${quest.title}` });
    await applyEffects(ctx, effectListSchema.parse(quest.on_fail ?? []), byPlayer, { reason: `échec ${quest.key}` });
    return true;
  }
  for (const m of members) {
    if (m !== ctx.report.forPlayer) await notify(ctx, m, { kind: "mission", title: `Étape validée : ${step.title}`, body: quest.title });
  }
  await applyEffects(ctx, effectListSchema.parse(step.on_done ?? []), byPlayer, { reason: `étape ${quest.key}/${step.key}` });

  // Débloque l'étape suivante.
  await ctx.tx.query(
    `UPDATE step_progress SET status = 'active' WHERE quest_progress_id = $1 AND step_id = (
       SELECT s.id FROM quest_steps s JOIN step_progress p ON p.step_id = s.id AND p.quest_progress_id = $1
       WHERE s.quest_id = $2 AND p.status = 'locked' ORDER BY s.ordinal LIMIT 1)`,
    [progressId, prog.quest_id],
  );
  const remaining = await q(
    ctx.tx,
    `SELECT 1 FROM step_progress p JOIN quest_steps s ON s.id = p.step_id
     WHERE p.quest_progress_id = $1 AND NOT s.optional AND p.status NOT IN ('done')`,
    [progressId],
  );
  if (remaining.length === 0) {
    await ctx.tx.query("UPDATE quest_progress SET status = 'done', finished_at = $2 WHERE id = $1", [progressId, ctx.now]);
    for (const m of members) await notify(ctx, m, { kind: "mission", title: `Mission accomplie : ${quest.title}`, level: "strong" });
    await applyEffects(ctx, effectListSchema.parse(quest.on_complete ?? []), byPlayer, { reason: `mission ${quest.key}` });
  }
  return true;
}

/** Effet `etape_mission` : cible une quête par sa clé, pour un joueur. */
export async function completeStepForPlayer(ctx: Ctx, playerId: string, questKey: string, stepKey: string, status: "done" | "failed") {
  const questId = await idOf(ctx, "quests", questKey);
  const step = await one<{ id: string }>(ctx.tx, "SELECT id FROM quest_steps WHERE quest_id = $1 AND key = $2", [questId, stepKey]);
  for (const prog of await progressOf(ctx, playerId, questId)) await completeStep(ctx, prog.id, step.id, status, playerId);
}

/** Étapes `auto_code` : appelé après un scan réussi. */
export async function onCodeScanned(ctx: Ctx, playerId: string, codeKey: string) {
  for (const s of await activeSteps(ctx, playerId)) {
    if (s.validation === "auto_code" && s.validation_params.code === codeKey) {
      await completeStep(ctx, s.progress_id, s.id, "done", playerId);
    }
  }
}

async function activeSteps(ctx: Ctx, playerId: string) {
  return q<StepRow & { progress_id: string; counter: number }>(
    ctx.tx,
    `SELECT s.*, sp.quest_progress_id AS progress_id, sp.counter FROM step_progress sp
     JOIN quest_steps s ON s.id = sp.step_id
     JOIN quest_progress qp ON qp.id = sp.quest_progress_id AND qp.status = 'active'
     WHERE sp.status = 'active' AND (qp.player_id = $1 OR qp.faction_id IN (
       SELECT faction_id FROM player_factions WHERE player_id = $1 AND left_at IS NULL))`,
    [playerId],
  );
}

/** Étapes automatiques fondées sur l'état (possession, compteur, drapeau). */
export async function evaluateAutoSteps(ctx: Ctx, playerId: string) {
  const steps = await activeSteps(ctx, playerId);
  if (!steps.length) return;
  const facts = await loadPlayer(ctx, playerId);
  const world = await loadWorld(ctx);
  for (const s of steps) {
    const p = s.validation_params ?? {};
    let done = false;
    if (s.validation === "auto_possession") {
      done = (!p.indice || facts.clues.has(p.indice)) && (!p.objet || facts.items.has(p.objet));
    } else if (s.validation === "auto_flag") {
      const v = world.flags[p.cle];
      if (p.min !== undefined) done = typeof v === "number" && v >= p.min;
      else done = p.egal === undefined ? Boolean(v) : v === p.egal;
    } else if (s.validation === "auto_counter" && p.compteur === "rencontres") {
      const row = await one<{ n: number }>(
        ctx.tx,
        `SELECT count(DISTINCT e.scanned_id)::int AS n FROM encounters e
         ${p.personnage ? "JOIN players sp ON sp.id = e.scanned_id JOIN characters c ON c.id = sp.character_id AND c.key = $2" : ""}
         WHERE e.scanner_id = $1`,
        p.personnage ? [playerId, p.personnage] : [playerId],
      );
      const target = p.n ?? 1;
      if (row.n !== s.counter) {
        await ctx.tx.query("UPDATE step_progress SET counter = $3 WHERE quest_progress_id = $1 AND step_id = $2", [
          s.progress_id,
          s.id,
          Math.min(row.n, target),
        ]);
        touch(ctx, playerId);
      }
      done = row.n >= target;
    }
    if (done) await completeStep(ctx, s.progress_id, s.id, "done", playerId);
  }
}
