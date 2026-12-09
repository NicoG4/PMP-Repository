import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { ATTEMPT_KINDS } from "@nova/shared";
import {
  answerRecruitment,
  denounce,
  pay,
  performAttempt,
  previewAttempt,
  proposeRecruitment,
  resolveDenunciation,
  swearOath,
} from "../engine/politics";
import { requirePlayer } from "./auth";
import { idempotent, type AppContext } from "./context";

const badge = z.string().min(1).max(32);
const attemptBody = z.object({
  badgeCode: badge,
  kind: z.enum(ATTEMPT_KINDS),
  demand: z.string().max(200).default(""),
  amount: z.number().int().positive().max(100000).optional(),
  steal: z.enum(["objet", "argent"]).optional(),
});

/** Actions politiques des joueurs (backlog 12 : ECO, CAMP, ACT, JUST). */
export function politicsRoutes(fastify: FastifyInstance, app: AppContext) {
  const asPlayer = (playerId: string) => ({ kind: "player" as const, id: playerId });

  // ECO-02 : payer quelqu'un en scannant son badge.
  fastify.post("/api/pay", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z
      .object({ badgeCode: badge, amount: z.number().int().positive().max(100000), motive: z.string().max(140).default("") })
      .parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => pay(ctx, playerId, body.badgeCode, body.amount, body.motive)),
    );
  });

  // CAMP-04 : prêter serment.
  fastify.post<{ Params: { campId: string } }>("/api/camps/:campId/oath", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => swearOath(ctx, playerId, req.params.campId)),
    );
  });

  // RECR-02 : proposer à quelqu'un de rejoindre son camp, et répondre à une proposition.
  fastify.post("/api/recruit", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ badgeCode: badge }).parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => proposeRecruitment(ctx, playerId, body.badgeCode)),
    );
  });

  fastify.post<{ Params: { id: string } }>("/api/recruitments/:id/answer", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ accept: z.boolean() }).parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => answerRecruitment(ctx, playerId, req.params.id, body.accept)),
    );
  });

  // ACT : aperçu de la chance (sans rien consommer), puis lancer le dé.
  fastify.post("/api/attempts/preview", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = attemptBody.parse(req.body);
    const client = await app.pool.connect();
    try {
      // Calcul dans une transaction toujours annulée : aucun effet durable.
      await client.query("BEGIN");
      const { settingsSchema } = await import("@nova/shared");
      const g = await client.query("SELECT settings FROM games WHERE id = $1", [gameId]);
      const ctx: any = {
        tx: client,
        gameId,
        now: new Date(),
        settings: settingsSchema.parse(g.rows[0]?.settings ?? {}),
        actor: asPlayer(playerId),
        report: { warnings: [] },
        touched: new Set(),
        invalidate: new Set(),
        events: [],
        keyCache: new Map(),
      };
      return await previewAttempt(ctx, playerId, body.badgeCode, body);
    } finally {
      await client.query("ROLLBACK").catch(() => {});
      client.release();
    }
  });

  fastify.post("/api/attempts", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = attemptBody.parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => performAttempt(ctx, playerId, body.badgeCode, body)),
    );
  });

  // JUST : dénoncer, et traiter une dénonciation (joueurs habilités).
  fastify.post("/api/denunciations", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z
      .object({ characterId: z.string().uuid(), campId: z.string().uuid(), reason: z.string().max(280).default("") })
      .parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => denounce(ctx, playerId, body.characterId, body.campId, body.reason)),
    );
  });

  fastify.post<{ Params: { id: string } }>("/api/denunciations/:id/resolve", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ decision: z.enum(["neutraliser", "classer"]) }).parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, asPlayer(playerId), (ctx) => resolveDenunciation(ctx, req.params.id, body.decision, { playerId })),
    );
  });
}
