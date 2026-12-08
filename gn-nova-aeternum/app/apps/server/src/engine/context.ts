import type { BroadcastKind, FeedEntry, GameSettings } from "@nova/shared";
import { settingsSchema } from "@nova/shared";
import { maybe, one, q, type Pool, type Tx } from "../db/db";
import type { DomainEvent, EventBus } from "../lib/events";
import { GameError } from "../lib/errors";

export type Actor = { kind: "player"; id: string } | { kind: "staff"; id: string } | { kind: "system" };

/** Ce que le déclencheur a produit pour le joueur qui l'a initié (écran de résultat). */
export interface Report {
  forPlayer: string | null;
  granted: { type: "clue" | "item" | "mission"; id: string; title: string }[];
  progress: { mission: string; step: string }[];
  deductions: { id: string; title: string; body: string }[];
  warnings: string[];
}

export interface Ctx {
  tx: Tx;
  gameId: string;
  now: Date;
  settings: GameSettings;
  actor: Actor;
  depth: number;
  /** Joueurs dont l'état a changé : déductions et étapes automatiques à réévaluer. */
  touched: Set<string>;
  /** Joueurs dont la vue doit être rechargée ; "all" si tout le monde. */
  invalidate: Set<string> | "all";
  events: DomainEvent[];
  report: Report;
  keyCache: Map<string, string>;
}

const KEYED_TABLES = new Set([
  "factions",
  "characters",
  "clues",
  "item_instances",
  "item_templates",
  "quests",
  "codes",
  "votes",
  "relationships",
  "broadcast_templates",
  "chapters",
  "deductions",
  "endings",
]);

/** Résout une clé du scénario en identifiant (avec cache par transaction). */
export async function idOf(ctx: Ctx, table: string, key: string): Promise<string> {
  const found = await idOfMaybe(ctx, table, key);
  if (!found) throw new GameError("CLE_INCONNUE", `Clé inconnue dans ${table} : ${key}`, 500);
  return found;
}

export async function idOfMaybe(ctx: Ctx, table: string, key: string): Promise<string | null> {
  if (!KEYED_TABLES.has(table)) throw new Error(`Table non indexée par clé : ${table}`);
  const cacheKey = `${table}:${key}`;
  const cached = ctx.keyCache.get(cacheKey);
  if (cached) return cached;
  const row = await maybe<{ id: string }>(ctx.tx, `SELECT id FROM ${table} WHERE game_id = $1 AND key = $2`, [
    ctx.gameId,
    key,
  ]);
  if (row) ctx.keyCache.set(cacheKey, row.id);
  return row?.id ?? null;
}

export function touch(ctx: Ctx, playerId: string) {
  ctx.touched.add(playerId);
  if (ctx.invalidate !== "all") ctx.invalidate.add(playerId);
}

export function invalidateAll(ctx: Ctx) {
  ctx.invalidate = "all";
}

export async function log(ctx: Ctx, summary: string, trigger: unknown = null, effect: unknown = null) {
  const actorId = ctx.actor.kind === "system" ? null : ctx.actor.id;
  await ctx.tx.query(
    `INSERT INTO action_log (game_id, actor_kind, actor_id, trigger, effect, summary) VALUES ($1,$2,$3,$4,$5,$6)`,
    [ctx.gameId, ctx.actor.kind, actorId, JSON.stringify(trigger ?? {}), effect ? JSON.stringify(effect) : null, summary],
  );
  ctx.events.push({ type: "gm", gameId: ctx.gameId, at: ctx.now.toISOString(), summary });
}

export interface NotifyInput {
  kind: string;
  title: string;
  body?: string | null;
  level?: "info" | "strong" | "fullscreen";
  sender?: string | null;
  theme?: BroadcastKind | null;
  ref?: string | null;
}

/** Ajoute une entrée au fil personnel du joueur et la pousse en temps réel. */
export async function notify(ctx: Ctx, playerId: string, n: NotifyInput) {
  const level = n.level ?? "info";
  const row = await one<{ id: number; created_at: Date }>(
    ctx.tx,
    `INSERT INTO notifications (player_id, kind, ref_id, title, body, level)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at`,
    [playerId, n.kind, JSON.stringify({ ref: n.ref ?? null, sender: n.sender ?? null, theme: n.theme ?? null }), n.title, n.body ?? null, level],
  );
  const entry: FeedEntry = {
    id: row.id,
    kind: n.kind,
    title: n.title,
    body: n.body ?? null,
    level,
    sender: n.sender ?? null,
    theme: n.theme ?? null,
    createdAt: row.created_at.toISOString(),
  };
  ctx.events.push({ type: "notify", gameId: ctx.gameId, playerId, entry });
  if (ctx.invalidate !== "all") ctx.invalidate.add(playerId);
}

export interface RunOptions {
  forPlayer?: string | null;
}

/**
 * Point d'entrée unique de toute mutation de jeu.
 * Sérialise les transactions d'une même partie (verrou sur la ligne `games`), puis publie
 * les événements une fois la transaction validée (RG-50).
 */
export class Engine {
  constructor(
    public pool: Pool,
    public bus: EventBus,
  ) {}

  async run<T>(gameId: string, actor: Actor, fn: (ctx: Ctx) => Promise<T>, opts: RunOptions = {}): Promise<T> {
    const tx = await this.pool.connect();
    let ctx: Ctx | null = null;
    try {
      await tx.query("BEGIN");
      const game = await maybe<{ settings: unknown }>(tx, "SELECT settings FROM games WHERE id = $1 FOR UPDATE", [gameId]);
      if (!game) throw new GameError("PARTIE_INCONNUE", "Partie inconnue.", 404);
      ctx = {
        tx,
        gameId,
        now: new Date(),
        settings: settingsSchema.parse(game.settings ?? {}),
        actor,
        depth: 0,
        touched: new Set(),
        invalidate: new Set(),
        events: [],
        report: { forPlayer: opts.forPlayer ?? null, granted: [], progress: [], deductions: [], warnings: [] },
        keyCache: new Map(),
      };
      const result = await fn(ctx);
      const { cascade } = await import("./cascade");
      await cascade(ctx);
      const v = await one<{ state_version: number }>(
        tx,
        "UPDATE games SET state_version = state_version + 1 WHERE id = $1 RETURNING state_version",
        [gameId],
      );
      await tx.query("COMMIT");
      const inval = ctx.invalidate;
      if (inval === "all" || inval.size > 0) {
        ctx.events.push({
          type: "invalidate",
          gameId,
          playerIds: inval === "all" ? "all" : [...inval],
          version: v.state_version,
        });
      }
      this.bus.publish(ctx.events);
      return result;
    } catch (err) {
      await tx.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      tx.release();
    }
  }
}

export async function allPlayerIds(ctx: Ctx): Promise<string[]> {
  return (await q<{ id: string }>(ctx.tx, "SELECT id FROM players WHERE game_id = $1", [ctx.gameId])).map((r) => r.id);
}
