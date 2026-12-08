import { effectListSchema, conditionSchema } from "@nova/shared";
import { q } from "../db/db";
import { log, notify, type Ctx } from "./context";
import { evaluate, loadPlayer, loadWorld } from "./conditions";
import { applyEffects, grantClue } from "./effects";
import { evaluateAutoSteps } from "./quests";

/**
 * Réévaluation après chaque transaction (RG-51) : déductions puis étapes automatiques,
 * pour chaque joueur touché, jusqu'à stabilisation (bornée).
 */
export async function cascade(ctx: Ctx) {
  for (let round = 0; round < ctx.settings.max_cascade_depth * 4 && ctx.touched.size > 0; round++) {
    const players = [...ctx.touched];
    ctx.touched.clear();
    for (const pid of players) {
      await evaluateDeductions(ctx, pid);
      await evaluateAutoSteps(ctx, pid);
    }
  }
  if (ctx.touched.size > 0) await log(ctx, "⚠ Cascade interrompue : boucle d'effets probable dans le scénario");
}

export async function evaluateDeductions(ctx: Ctx, playerId: string) {
  // Déductions dont le joueur possède toutes les entrées, mais pas encore le résultat.
  const candidates = await q<{ id: string; key: string; result_clue_id: string; condition: unknown; extra_effects: unknown }>(
    ctx.tx,
    `SELECT d.id, d.key, d.result_clue_id, d.condition, d.extra_effects FROM deductions d
     WHERE d.game_id = $1
       AND NOT EXISTS (SELECT 1 FROM player_clues pc WHERE pc.player_id = $2 AND pc.clue_id = d.result_clue_id)
       AND NOT EXISTS (
         SELECT 1 FROM deduction_inputs di WHERE di.deduction_id = d.id
           AND NOT EXISTS (SELECT 1 FROM player_clues pc WHERE pc.player_id = $2 AND pc.clue_id = di.clue_id))`,
    [ctx.gameId, playerId],
  );
  if (!candidates.length) return;
  const world = await loadWorld(ctx);
  const facts = await loadPlayer(ctx, playerId);
  for (const d of candidates) {
    const cond = d.condition && Object.keys(d.condition as object).length ? conditionSchema.parse(d.condition) : null;
    if (!evaluate(cond, world, facts)) continue;
    const isNew = await grantClue(ctx, playerId, d.result_clue_id, "deduction", d.key);
    if (!isNew) continue;
    const clue = (await q<{ title: string; body: string }>(ctx.tx, "SELECT title, body FROM clues WHERE id = $1", [d.result_clue_id]))[0];
    if (ctx.report.forPlayer === playerId) ctx.report.deductions.push({ id: d.result_clue_id, title: clue.title, body: clue.body });
    await notify(ctx, playerId, {
      kind: "deduction",
      title: "Les pièces s'assemblent…",
      body: `${clue.title} — ${clue.body}`,
      level: "fullscreen",
      ref: d.result_clue_id,
    });
    await log(ctx, `Déduction « ${d.key} » obtenue`, { kind: "deduction", playerId });
    const extra = effectListSchema.parse(d.extra_effects ?? []);
    if (extra.length) await applyEffects(ctx, extra, playerId, { reason: `déduction ${d.key}` });
  }
}
