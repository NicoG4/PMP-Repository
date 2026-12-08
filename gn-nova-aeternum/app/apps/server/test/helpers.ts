import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createPool, migrate, one, q, type Pool } from "../src/db/db";
import { Engine, type Actor, type Ctx } from "../src/engine/context";
import { EventBus, type DomainEvent } from "../src/lib/events";
import { parseScenario, readScenarioDir } from "../src/scenario/load";
import { importScenario, registerPlayers } from "../src/scenario/import";
import { resetGame, startGame } from "../src/engine/lifecycle";

export const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://postgres@localhost:5499/nova_test";
export const MINI_BAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../scenarios/mini-bal");

/** Base isolée : un schéma PostgreSQL neuf par fichier de test. */
export async function freshDb(): Promise<{ pool: Pool; drop: () => Promise<void> }> {
  const schema = `t_${randomBytes(6).toString("hex")}`;
  const admin = createPool(TEST_DB);
  await admin.query(`CREATE SCHEMA ${schema}`);
  await admin.end();
  const pool = createPool(TEST_DB, schema);
  await migrate(pool);
  return {
    pool,
    drop: async () => {
      await pool.end();
      const a = createPool(TEST_DB);
      await a.query(`DROP SCHEMA ${schema} CASCADE`);
      await a.end();
    },
  };
}

export const CAST = ["gouverneur", "attachee", "ingenieure", "capitaine", "docker", "fleuriste"] as const;
export type CastKey = (typeof CAST)[number];

/** Partie « mini-bal » prête : scénario importé, 6 joueurs inscrits, partie démarrée (acte 0). */
export async function setupMiniBal(pool: Pool) {
  const { scenario } = parseScenario(await readScenarioDir(MINI_BAL));
  if (!scenario) throw new Error("scénario invalide");
  const gameId = await importScenario(pool, scenario, "Test");
  const created = await registerPlayers(
    pool,
    gameId,
    CAST.map((c) => ({ realName: `Joueur ${c}`, character: c })),
  );
  const bus = new EventBus();
  const events: DomainEvent[] = [];
  bus.subscribe((e) => events.push(e));
  const engine = new Engine(pool, bus);
  await engine.run(gameId, { kind: "system" }, resetGame);
  await engine.run(gameId, { kind: "system" }, startGame);
  const players = Object.fromEntries(created.map((p) => [p.character, p])) as Record<CastKey, (typeof created)[number]>;
  const run = <T>(fn: (ctx: Ctx) => Promise<T>, actor: Actor = { kind: "system" }, forPlayer?: string) =>
    engine.run(gameId, actor, fn, { forPlayer: forPlayer ?? null });
  return { gameId, engine, players, events, run, scenario };
}

export async function codeOf(pool: Pool, gameId: string, key: string) {
  return (await one<{ code: string }>(pool, "SELECT code FROM codes WHERE game_id = $1 AND key = $2", [gameId, key])).code;
}

export async function clueKeys(pool: Pool, playerId: string): Promise<string[]> {
  return (
    await q<{ key: string }>(pool, "SELECT c.key FROM player_clues pc JOIN clues c ON c.id = pc.clue_id WHERE pc.player_id = $1 ORDER BY c.key", [playerId])
  ).map((r) => r.key);
}

export async function flag(pool: Pool, gameId: string, key: string) {
  return (await one<{ value: unknown }>(pool, "SELECT value FROM world_flags WHERE game_id = $1 AND key = $2", [gameId, key])).value;
}

export async function influence(pool: Pool, gameId: string, key: string) {
  return one<{ official: number; real: number }>(
    pool,
    `SELECT s.influence_official AS official, s.influence_real AS real FROM factions f JOIN faction_state s ON s.faction_id = f.id
     WHERE f.game_id = $1 AND f.key = $2`,
    [gameId, key],
  );
}
