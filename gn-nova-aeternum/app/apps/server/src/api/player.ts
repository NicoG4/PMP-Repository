import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { maybe, one } from "../db/db";
import { GameError } from "../lib/errors";
import { handleScan, createTransferCode, transferToBadge } from "../engine/scan";
import { castBallot } from "../engine/votes";
import { completeStep } from "../engine/quests";
import { log, notify } from "../engine/context";
import { storePhoto } from "../media/store";
import { buildContact, buildMeView } from "./projection";
import { requirePlayer } from "./auth";
import { idempotent, mediaUrlFor, type AppContext } from "./context";

const scanBody = z.object({ code: z.string().min(1).max(64), source: z.enum(["camera", "manual", "url", "nfc"]).default("manual") });

export function playerRoutes(fastify: FastifyInstance, app: AppContext) {
  const mediaUrl = mediaUrlFor(app);

  fastify.get("/api/me/state", async (req) => {
    const { playerId } = requirePlayer(req);
    await app.pool.query("UPDATE players SET last_seen_at = now() WHERE id = $1", [playerId]);
    return buildMeView(app.pool, playerId, mediaUrl);
  });

  fastify.post("/api/me/consent", async (req) => {
    const { playerId } = requirePlayer(req);
    const body = z.object({ photo: z.boolean(), album: z.boolean().default(false) }).parse(req.body);
    await app.pool.query("UPDATE players SET consent_photo = $2, consent_album = $3 WHERE id = $1", [playerId, body.photo, body.album]);
    return { ok: true };
  });

  fastify.post("/api/me/photo", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const consent = await one<{ consent_photo: boolean }>(app.pool, "SELECT consent_photo FROM players WHERE id = $1", [playerId]);
    if (!consent.consent_photo) throw new GameError("CONSENTEMENT", "Merci d'accepter l'utilisation de votre photo d'abord.");
    const file = await (req as any).file();
    if (!file) throw new GameError("FICHIER", "Aucune image reçue.");
    let media;
    try {
      media = await storePhoto(app.pool, app.config.mediaDir, gameId, await file.toBuffer());
    } catch {
      throw new GameError("IMAGE_ILLISIBLE", "Image illisible. Essayez une photo JPEG ou PNG.");
    }
    // Une seule photo en attente à la fois.
    await app.pool.query("DELETE FROM photos WHERE player_id = $1 AND state = 'pending'", [playerId]);
    const photo = await one<{ id: string }>(
      app.pool,
      "INSERT INTO photos (player_id, media_id, state, source) VALUES ($1,$2,'pending','player_upload') RETURNING id",
      [playerId, media.id],
    );
    await app.pool.query(
      "INSERT INTO gm_requests (game_id, kind, player_id, ref, priority) VALUES ($1,'photo',$2,$3,3)",
      [gameId, playerId, JSON.stringify({ photo_id: photo.id })],
    );
    app.engine.bus.publish([{ type: "gm", gameId, at: new Date().toISOString(), summary: "Nouvelle photo à valider" }]);
    return { ok: true, pending: true };
  });

  fastify.post("/api/scan", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = scanBody.parse(req.body);
    return idempotent(app, req, playerId, async () => {
      try {
        const result = await app.engine.run(gameId, { kind: "player", id: playerId }, (ctx) => handleScan(ctx, playerId, body.code, body.source), {
          forPlayer: playerId,
        });
        return result;
      } catch (err) {
        // Les essais infructueux sont comptés hors transaction (limitation de la saisie manuelle).
        if (err instanceof GameError && err.code === "CODE_INCONNU" && body.source === "manual") {
          await app.pool.query("INSERT INTO scan_attempts (player_id, ok) VALUES ($1,false)", [playerId]);
        }
        throw err;
      }
    }).then(async (result: any) => {
      if (result.kind === "badge" && result.outcome === "success") {
        const scanned = await maybe<{ character_id: string }>(
          app.pool,
          "SELECT p.character_id FROM players p WHERE p.game_id = $1 AND p.badge_code = upper($2)",
          [gameId, body.code.replace(/[^A-Za-z0-9]/g, "")],
        );
        if (scanned) {
          result.contact = await buildContact(app.pool, playerId, scanned.character_id, mediaUrl);
          result.badgeCode = body.code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
        }
      }
      return result;
    });
  });

  fastify.post<{ Params: { clueId: string } }>("/api/clues/:clueId/transfer-token", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    return app.engine.run(gameId, { kind: "player", id: playerId }, (ctx) => createTransferCode(ctx, playerId, req.params.clueId));
  });

  fastify.post<{ Params: { clueId: string } }>("/api/clues/:clueId/transfer", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ badgeCode: z.string().min(1) }).parse(req.body);
    return idempotent(app, req, playerId, () =>
      app.engine.run(gameId, { kind: "player", id: playerId }, (ctx) => transferToBadge(ctx, playerId, req.params.clueId, body.badgeCode)),
    );
  });

  fastify.put<{ Params: { clueId: string } }>("/api/clues/:clueId/note", async (req) => {
    const { playerId } = requirePlayer(req);
    const body = z.object({ note: z.string().max(500) }).parse(req.body);
    await app.pool.query("UPDATE player_clues SET note = $3 WHERE player_id = $1 AND clue_id = $2", [playerId, req.params.clueId, body.note || null]);
    return { ok: true };
  });

  fastify.put<{ Params: { characterId: string } }>("/api/contacts/:characterId/tag", async (req) => {
    const { playerId } = requirePlayer(req);
    const body = z.object({ tag: z.enum(["ally", "suspect", "wanted", "to_recruit", "distrust"]).nullable() }).parse(req.body);
    if (body.tag === null) {
      await app.pool.query("DELETE FROM player_contact_tags WHERE player_id = $1 AND character_id = $2", [playerId, req.params.characterId]);
    } else {
      await app.pool.query(
        `INSERT INTO player_contact_tags (player_id, character_id, tag) VALUES ($1,$2,$3)
         ON CONFLICT (player_id, character_id) DO UPDATE SET tag = $3`,
        [playerId, req.params.characterId, body.tag],
      );
    }
    return { ok: true };
  });

  /** Vérifie que l'étape appartient à une progression visible du joueur et qu'elle est active. */
  async function ownedActiveStep(playerId: string, progressId: string, stepId: string) {
    const row = await maybe<{ validation: string; status: string }>(
      app.pool,
      `SELECT s.validation, sp.status FROM step_progress sp JOIN quest_steps s ON s.id = sp.step_id
       JOIN quest_progress qp ON qp.id = sp.quest_progress_id
       WHERE sp.quest_progress_id = $2 AND sp.step_id = $3 AND (qp.player_id = $1 OR qp.faction_id IN (
         SELECT faction_id FROM player_factions WHERE player_id = $1 AND left_at IS NULL))`,
      [playerId, progressId, stepId],
    );
    if (!row) throw new GameError("ETAPE_INCONNUE", "Étape inconnue.", 404);
    if (row.status !== "active") throw new GameError("ETAPE_INACTIVE", "Cette étape n'est pas en cours.");
    return row;
  }

  fastify.post<{ Params: { progressId: string; stepId: string } }>("/api/missions/:progressId/steps/:stepId/declare", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const step = await ownedActiveStep(playerId, req.params.progressId, req.params.stepId);
    if (step.validation !== "declarative") throw new GameError("VALIDATION", "Cette étape ne se valide pas sur l'honneur.");
    return idempotent(app, req, playerId, async () => {
      await app.engine.run(gameId, { kind: "player", id: playerId }, (ctx) =>
        completeStep(ctx, req.params.progressId, req.params.stepId, "done", playerId),
      );
      return { ok: true };
    });
  });

  fastify.post<{ Params: { progressId: string; stepId: string } }>("/api/missions/:progressId/steps/:stepId/request", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ comment: z.string().max(280).default("") }).parse(req.body ?? {});
    const step = await ownedActiveStep(playerId, req.params.progressId, req.params.stepId);
    if (step.validation !== "gm") throw new GameError("VALIDATION", "Cette étape se valide automatiquement.");
    return idempotent(app, req, playerId, async () => {
      await app.engine.run(gameId, { kind: "player", id: playerId }, async (ctx) => {
        await ctx.tx.query("UPDATE step_progress SET status = 'pending_gm' WHERE quest_progress_id = $1 AND step_id = $2", [
          req.params.progressId,
          req.params.stepId,
        ]);
        await ctx.tx.query(
          "INSERT INTO gm_requests (game_id, kind, player_id, ref, comment, priority) VALUES ($1,'step_validation',$2,$3,$4,2)",
          [gameId, playerId, JSON.stringify({ progress_id: req.params.progressId, step_id: req.params.stepId }), body.comment || null],
        );
        ctx.invalidate !== "all" && ctx.invalidate.add(playerId);
        await log(ctx, "Demande de validation d'étape");
      });
      return { ok: true };
    });
  });

  fastify.post<{ Params: { voteId: string } }>("/api/votes/:voteId/ballot", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ optionId: z.string().uuid() }).parse(req.body);
    return idempotent(app, req, playerId, async () => {
      await app.engine.run(gameId, { kind: "player", id: playerId }, (ctx) => castBallot(ctx, playerId, req.params.voteId, body.optionId));
      return { ok: true };
    });
  });

  fastify.post("/api/me/help", async (req) => {
    const { playerId, gameId } = requirePlayer(req);
    const body = z.object({ reason: z.string().max(280).default("") }).parse(req.body ?? {});
    await app.engine.run(gameId, { kind: "player", id: playerId }, async (ctx) => {
      await ctx.tx.query("INSERT INTO gm_requests (game_id, kind, player_id, comment, priority) VALUES ($1,'help',$2,$3,1)", [
        gameId,
        playerId,
        body.reason || null,
      ]);
      await log(ctx, "🔴 Appel hors jeu");
      await notify(ctx, playerId, { kind: "help", title: "Un organisateur arrive.", body: "Restez où vous êtes." });
    });
    return { ok: true };
  });
}
