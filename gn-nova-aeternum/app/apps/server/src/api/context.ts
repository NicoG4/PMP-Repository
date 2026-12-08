import type { FastifyRequest } from "fastify";
import type { Config } from "../config";
import type { Pool } from "../db/db";
import type { Engine } from "../engine/context";
import { maybe } from "../db/db";
import { signedMediaUrl } from "../media/store";

export interface AppContext {
  config: Config;
  pool: Pool;
  engine: Engine;
}

export function mediaUrlFor(app: AppContext) {
  return (id: string | null) => signedMediaUrl(app.config.secret, id);
}

/**
 * Idempotence des mutations joueur (en-tête `Idempotency-Key`) : une requête rejouée
 * (file d'attente hors ligne) renvoie la réponse déjà calculée sans rejouer les effets.
 */
export async function idempotent<T>(app: AppContext, req: FastifyRequest, playerId: string, fn: () => Promise<T>): Promise<T> {
  const key = req.headers["idempotency-key"];
  if (typeof key !== "string" || !/^[0-9a-f-]{36}$/i.test(key)) return fn();
  const prior = await maybe<{ response: T }>(app.pool, "SELECT response FROM idempotency_keys WHERE key = $1 AND player_id = $2", [
    key,
    playerId,
  ]);
  if (prior) return prior.response;
  const result = await fn();
  await app.pool.query("INSERT INTO idempotency_keys (key, player_id, response) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [
    key,
    playerId,
    JSON.stringify(result ?? null),
  ]);
  return result;
}
