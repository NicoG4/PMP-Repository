import { q, type Pool } from "./db/db";
import type { Engine } from "./engine/context";
import { tick } from "./engine/lifecycle";

/**
 * Tâches périodiques (04 § 6.3). Fondé sur des échéances en base : un redémarrage ne perd rien.
 * On ne lance une transaction moteur que s'il y a réellement quelque chose à faire.
 */
export function startScheduler(pool: Pool, engine: Engine, intervalMs = 5000) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const due = await q<{ game_id: string }>(
        pool,
        `SELECT DISTINCT p.game_id FROM player_statuses s JOIN players p ON p.id = s.player_id
           WHERE s.ended_at IS NULL AND s.expires_at <= now()
         UNION SELECT game_id FROM votes WHERE state = 'open' AND closes_at <= now()`,
      );
      for (const { game_id } of due) await engine.run(game_id, { kind: "system" }, tick);
    } catch (err) {
      console.error("[planificateur]", err);
    } finally {
      running = false;
    }
  }, intervalMs);
  return () => clearInterval(timer);
}
