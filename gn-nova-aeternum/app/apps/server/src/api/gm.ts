import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { BROADCAST_KINDS, effectListSchema, normalizeCode, targetSchema, TIERS } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { GameError } from "../lib/errors";
import { invalidateAll, log, notify } from "../engine/context";
import { resolveTargets, sendBroadcast, setStatus, endStatus, changeIcc } from "../engine/effects";
import { advanceChapter, applyManualEffects, endGame, resetGame, startGame } from "../engine/lifecycle";
import { closeVote, finalizeVote, openVote, tally } from "../engine/votes";
import { completeStep } from "../engine/quests";
import { handleScan } from "../engine/scan";
import { purgePersonalMedia, storePhoto } from "../media/store";
import { buildMeView } from "./projection";
import { invitationToken, requireStaff } from "./auth";
import { mediaUrlFor, type AppContext } from "./context";
import { tvKey } from "./public";

export function gmRoutes(fastify: FastifyInstance, app: AppContext) {
  const mediaUrl = mediaUrlFor(app);
  const staffActor = (staffId: string) => ({ kind: "staff" as const, id: staffId });

  async function gameOfPlayer(playerId: string) {
    const p = await maybe<{ game_id: string }>(app.pool, "SELECT game_id FROM players WHERE id = $1", [playerId]);
    if (!p) throw new GameError("JOUEUR_INCONNU", "Joueur inconnu.", 404);
    return p.game_id;
  }

  fastify.get("/api/gm/games", async (req) => {
    requireStaff(req, ["gm", "npc", "kiosk"]);
    return q(app.pool, "SELECT id, name, status, scenario_key, created_at FROM games ORDER BY created_at DESC");
  });

  /* ---------------------------------------------------------------- Vue d'ensemble */

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/overview", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    const g = req.params.gameId;
    const game = await one<any>(
      app.pool,
      `SELECT g.id, g.name, g.status, g.started_at, g.state_version, c.key AS chapter_key, c.title AS chapter_title,
              c.ordinal AS chapter_ordinal, e.title AS ending_title
       FROM games g LEFT JOIN chapters c ON c.id = g.current_chapter_id LEFT JOIN endings e ON e.id = g.ending_id
       WHERE g.id = $1`,
      [g],
    );
    const chapters = await q(app.pool, "SELECT key, title, ordinal, entered_at FROM chapters WHERE game_id = $1 ORDER BY ordinal", [g]);
    const factions = await q(
      app.pool,
      `SELECT f.id, f.key, f.name, f.color, f.is_hidden, f.is_camp, s.influence_official, s.influence_real,
              (SELECT count(*)::int FROM player_factions pf WHERE pf.faction_id = f.id AND pf.left_at IS NULL) AS members
       FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.game_id = $1 ORDER BY f.is_camp DESC, f.name`,
      [g],
    );
    const flags = await q(app.pool, "SELECT key, value FROM world_flags WHERE game_id = $1 ORDER BY key", [g]);
    const fragments = await q(
      app.pool,
      `SELECT c.id, c.key, c.title, c.fragment_index, count(pc.player_id)::int AS holders
       FROM clues c LEFT JOIN player_clues pc ON pc.clue_id = c.id
       WHERE c.game_id = $1 AND c.kind = 'fragment' GROUP BY c.id ORDER BY c.fragment_index`,
      [g],
    );
    const settings = (await one<{ settings: any }>(app.pool, "SELECT settings FROM games WHERE id = $1", [g])).settings ?? {};
    const inactiveMinutes = settings.inactive_alert_minutes ?? 25;
    const inactive = game.status === "running"
      ? await q(
          app.pool,
          `SELECT p.id, c.public_name, c.citizen_number, p.last_action_at FROM players p JOIN characters c ON c.id = p.character_id
           WHERE p.game_id = $1 AND COALESCE(p.last_action_at, (SELECT started_at FROM games WHERE id = $1)) < now() - make_interval(mins => $2)`,
          [g, inactiveMinutes],
        )
      : [];
    const unscanned = await q(
      app.pool,
      `SELECT c.key, c.title FROM codes c WHERE c.game_id = $1 AND c.target <> 'transfer' AND c.active
       AND NOT EXISTS (SELECT 1 FROM code_activations a WHERE a.code_id = c.id)`,
      [g],
    );
    const openRequests = (await one<{ n: number }>(app.pool, "SELECT count(*)::int AS n FROM gm_requests WHERE game_id = $1 AND state = 'open'", [g])).n;
    const tvUrl = `${app.config.publicUrl}/tv/${g}?k=${tvKey(app.config.secret, g)}`;
    return { game, chapters, factions, flags, fragments, inactive, unscanned, openRequests, next: await peekNext(g), tvUrl };
  });

  async function peekNext(gameId: string) {
    const client = await app.pool.connect();
    try {
      // Aperçu sans effet : transaction en lecture annulée.
      await client.query("BEGIN READ ONLY");
      const { loadWorld } = await import("../engine/conditions");
      const fakeCtx: any = { tx: client, gameId };
      const world = await loadWorld(fakeCtx);
      return await maybe(
        client,
        "SELECT key, title, ordinal, on_enter FROM chapters WHERE game_id = $1 AND ordinal > $2 ORDER BY ordinal LIMIT 1",
        [gameId, world.chapterOrdinal],
      );
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  }

  /** Catalogue du scénario, pour les menus de la régie (clés lisibles, jamais de secrets joueurs). */
  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/catalog", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    const g = req.params.gameId;
    const [clues, items, quests, codes, characters, factions] = await Promise.all([
      q(app.pool, "SELECT key, title, kind FROM clues WHERE game_id = $1 ORDER BY key", [g]),
      q(app.pool, "SELECT key, name AS title FROM item_templates WHERE game_id = $1 ORDER BY key", [g]),
      q(app.pool, "SELECT key, title FROM quests WHERE game_id = $1 ORDER BY key", [g]),
      q(app.pool, "SELECT key, title, code, active FROM codes WHERE game_id = $1 AND key IS NOT NULL ORDER BY key", [g]),
      q(app.pool, "SELECT key, public_name AS title FROM characters WHERE game_id = $1 ORDER BY key", [g]),
      q(app.pool, "SELECT key, name AS title FROM factions WHERE game_id = $1 ORDER BY key", [g]),
    ]);
    return { clues, items, quests, codes, characters, factions };
  });

  fastify.get<{ Params: { gameId: string }; Querystring: { after?: string } }>("/api/gm/games/:gameId/feed", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    return q(
      app.pool,
      `SELECT id, at, actor_kind, summary FROM action_log WHERE game_id = $1 AND id > $2 ORDER BY id DESC LIMIT 200`,
      [req.params.gameId, Number(req.query.after ?? 0)],
    );
  });

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/players", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    return q(
      app.pool,
      `SELECT p.id, p.real_name, p.icc, p.reputation, p.money, p.theme, p.last_seen_at,
              (SELECT f.name FROM player_factions pf JOIN factions f ON f.id = pf.faction_id
                 WHERE pf.player_id = p.id AND f.is_camp AND pf.left_at IS NULL) AS camp, p.last_action_at, p.badge_code, p.player_code,
              c.key AS character_key, c.public_name, c.citizen_number, c.tier, ph.media_id AS photo_media,
              (SELECT array_agg(f.name || CASE WHEN pf.visibility = 'secret' THEN ' (secret)' ELSE '' END)
                 FROM player_factions pf JOIN factions f ON f.id = pf.faction_id WHERE pf.player_id = p.id AND pf.left_at IS NULL) AS factions,
              (SELECT json_agg(json_build_object('kind', s.kind, 'expiresAt', s.expires_at))
                 FROM player_statuses s WHERE s.player_id = p.id AND s.ended_at IS NULL) AS statuses
       FROM players p JOIN characters c ON c.id = p.character_id
       LEFT JOIN photos ph ON ph.id = p.active_photo_id
       WHERE p.game_id = $1 ORDER BY c.citizen_number`,
      [req.params.gameId],
    ).then((rows) => rows.map((r: any) => ({ ...r, photoUrl: mediaUrl(r.photo_media) })));
  });

  /** Vue « dieu » : la projection du joueur telle qu'il la voit, plus ses données brutes. */
  fastify.get<{ Params: { playerId: string } }>("/api/gm/players/:playerId", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    const view = await buildMeView(app.pool, req.params.playerId, mediaUrl);
    const raw = await one<any>(
      app.pool,
      `SELECT p.id, p.real_name, p.safety_notes, p.player_code, p.badge_code, p.token_rotation, c.key AS character_key
       FROM players p JOIN characters c ON c.id = p.character_id WHERE p.id = $1`,
      [req.params.playerId],
    );
    const link = `${app.config.publicUrl}/j/${invitationToken(app.config.secret, raw.id, raw.token_rotation)}`;
    return { view, raw: { ...raw, invitationLink: link } };
  });

  /* ---------------------------------------------------------------- Actions */

  const effectsBody = z.object({
    effects: effectListSchema,
    playerId: z.string().uuid().nullable().default(null),
    reason: z.string().max(200).default(""),
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/effects", async (req) => {
    const staff = requireStaff(req, ["gm", "npc"]);
    const body = effectsBody.parse(req.body);
    // Les PNJ n'ont accès qu'aux statuts et à la conformité (03 § 5.4).
    if (staff.role === "npc" && body.effects.some((e) => e.type !== "statut" && e.type !== "icc")) {
      throw new GameError("INTERDIT", "Un PNJ ne peut poser que des statuts et modifier la conformité.", 403);
    }
    let warnings: string[] = [];
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), async (ctx) => {
      await applyManualEffects(ctx, body.effects, body.playerId, body.reason);
      warnings = ctx.report.warnings;
    });
    return { ok: true, warnings };
  });

  /* ---------------------------------------------------------------- Politique (backlog 12) */

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/denunciations", async (req) => {
    requireStaff(req, ["gm"]);
    return q(
      app.pool,
      `SELECT d.id, d.reason, d.state, d.created_at, d.resolved_at, f.name AS camp_name,
              ca.public_name AS accuser, cb.public_name AS accused,
              EXISTS (SELECT 1 FROM player_factions pf WHERE pf.player_id = d.accused_id AND pf.faction_id = d.camp_id
                      AND pf.left_at IS NULL) AS founded
       FROM denunciations d JOIN factions f ON f.id = d.camp_id
       JOIN players pa ON pa.id = d.accuser_id JOIN characters ca ON ca.id = pa.character_id
       JOIN players pb ON pb.id = d.accused_id JOIN characters cb ON cb.id = pb.character_id
       WHERE d.game_id = $1 ORDER BY (d.state = 'open') DESC, d.created_at DESC LIMIT 100`,
      [req.params.gameId],
    );
  });

  fastify.post<{ Params: { gameId: string; id: string } }>("/api/gm/games/:gameId/denunciations/:id/resolve", async (req) => {
    const staff = requireStaff(req, ["gm"]);
    const body = z.object({ decision: z.enum(["neutraliser", "classer"]) }).parse(req.body);
    const { resolveDenunciation } = await import("../engine/politics");
    return app.engine.run(req.params.gameId, staffActor(staff.staffId), (ctx) =>
      resolveDenunciation(ctx, req.params.id, body.decision, { staffId: staff.staffId }),
    );
  });

  /** Registre complet des transactions (ECO-04, vue régie). */
  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/ledger", async (req) => {
    requireStaff(req, ["gm"]);
    return q(
      app.pool,
      `SELECT t.id, t.at, t.amount, t.motive, t.kind, ca.public_name AS from_name, cb.public_name AS to_name
       FROM transactions t
       LEFT JOIN players pa ON pa.id = t.from_player LEFT JOIN characters ca ON ca.id = pa.character_id
       LEFT JOIN players pb ON pb.id = t.to_player LEFT JOIN characters cb ON cb.id = pb.character_id
       WHERE t.game_id = $1 ORDER BY t.id DESC LIMIT 300`,
      [req.params.gameId],
    );
  });

  /** Tentatives au dé (ACT), vue régie. */
  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/attempts", async (req) => {
    requireStaff(req, ["gm"]);
    return q(
      app.pool,
      `SELECT a.id, a.at, a.kind, a.demand, a.amount, a.chance, a.roll, a.success, ca.public_name AS actor, cb.public_name AS target
       FROM attempts a JOIN players pa ON pa.id = a.actor_id JOIN characters ca ON ca.id = pa.character_id
       JOIN players pb ON pb.id = a.target_id JOIN characters cb ON cb.id = pb.character_id
       WHERE a.game_id = $1 ORDER BY a.id DESC LIMIT 200`,
      [req.params.gameId],
    );
  });

  fastify.post<{ Params: { gameId: string; code: string } }>("/api/gm/games/:gameId/codes/:code/force", async (req) => {
    const staff = requireStaff(req);
    const body = z.object({ playerId: z.string().uuid() }).parse(req.body);
    const code = await maybe<{ code: string }>(
      app.pool,
      "SELECT code FROM codes WHERE game_id = $1 AND (key = $2 OR code = $3)",
      [req.params.gameId, req.params.code, normalizeCode(req.params.code)],
    );
    if (!code) throw new GameError("CODE_INCONNU", "Code inconnu.", 404);
    return app.engine.run(req.params.gameId, staffActor(staff.staffId), async (ctx) => {
      await log(ctx, `MJ force le code ${req.params.code}`);
      // Le code est rejoué comme si le joueur l'avait scanné (mêmes règles, mêmes effets).
      return handleScan(ctx, body.playerId, code.code, "url");
    }, { forPlayer: body.playerId });
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/chapters/advance", async (req) => {
    const staff = requireStaff(req);
    const body = z.object({ dryRun: z.boolean().default(false) }).parse(req.body ?? {});
    if (body.dryRun) return { preview: await peekNext(req.params.gameId) };
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), advanceChapter);
    return { ok: true };
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/start", async (req) => {
    const staff = requireStaff(req);
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), startGame);
    return { ok: true };
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/end", async (req) => {
    const staff = requireStaff(req);
    const ending = await app.engine.run(req.params.gameId, staffActor(staff.staffId), endGame);
    return { ok: true, ending: ending.title };
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/reset", async (req) => {
    const staff = requireStaff(req, ["admin"]);
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), resetGame);
    return { ok: true };
  });

  fastify.delete<{ Params: { gameId: string } }>("/api/gm/games/:gameId/media", async (req) => {
    requireStaff(req, ["admin"]);
    return { deleted: await purgePersonalMedia(app.pool, app.config.mediaDir, req.params.gameId) };
  });

  /* ---------------------------------------------------------------- Diffusions */

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/broadcast-templates", async (req) => {
    requireStaff(req);
    return q(app.pool, "SELECT id, key, kind, sender, title, body, fullscreen FROM broadcast_templates WHERE game_id = $1 ORDER BY key", [
      req.params.gameId,
    ]);
  });

  const broadcastBody = z.object({
    templateKey: z.string().optional(),
    kind: z.enum(BROADCAST_KINDS).optional(),
    sender: z.string().max(80).optional(),
    title: z.string().max(80).optional(),
    body: z.string().max(400).optional(),
    fullscreen: z.boolean().optional(),
    audience: targetSchema.default("tous"),
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/broadcasts", async (req) => {
    const staff = requireStaff(req);
    const b = broadcastBody.parse(req.body);
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), async (ctx) => {
      const tpl = b.templateKey
        ? await one<any>(ctx.tx, "SELECT * FROM broadcast_templates WHERE game_id = $1 AND key = $2", [ctx.gameId, b.templateKey])
        : null;
      const merged = {
        kind: b.kind ?? tpl?.kind ?? "official",
        sender: b.sender ?? tpl?.sender ?? "Cabinet du Gouverneur",
        title: b.title ?? tpl?.title ?? "",
        body: b.body ?? tpl?.body ?? "",
        fullscreen: b.fullscreen ?? tpl?.fullscreen ?? false,
        templateId: tpl?.id ?? null,
      };
      if (!merged.title) throw new GameError("TITRE", "Une diffusion a besoin d'un titre.");
      const recipients = await resolveTargets(ctx, b.audience, null);
      await sendBroadcast(ctx, merged, recipients, b.audience);
      await log(ctx, `📢 Diffusion « ${merged.title} » (${recipients.length} destinataires)`);
    });
    return { ok: true };
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/messages", async (req) => {
    const staff = requireStaff(req, ["gm", "npc"]);
    const b = z.object({ playerIds: z.array(z.string().uuid()).min(1), sender: z.string().default("Contact anonyme"), text: z.string().min(1).max(400) }).parse(req.body);
    await app.engine.run(req.params.gameId, staffActor(staff.staffId), async (ctx) => {
      for (const pid of b.playerIds) {
        await notify(ctx, pid, { kind: "message", title: `Message de ${b.sender}`, body: b.text, level: "strong", sender: b.sender, theme: "private" });
      }
      await log(ctx, `✉ Message (${b.sender}) à ${b.playerIds.length} joueur(s)`);
    });
    return { ok: true };
  });

  /* ---------------------------------------------------------------- Votes */

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/votes", async (req) => {
    requireStaff(req);
    const votes = await q<any>(app.pool, "SELECT * FROM votes WHERE game_id = $1 ORDER BY key", [req.params.gameId]);
    const out = [];
    for (const v of votes) {
      const client = await app.pool.connect();
      try {
        const counts = await tally({ tx: client } as any, v.id);
        const options = await q(client, "SELECT id, key, label, consequences, is_default FROM vote_options WHERE vote_id = $1 ORDER BY ordinal", [v.id]);
        const voters = (await one<{ n: number }>(client, "SELECT count(*)::int AS n FROM ballots WHERE vote_id = $1", [v.id])).n;
        out.push({ ...v, options: options.map((o: any) => ({ ...o, count: counts.find((c) => c.option_id === o.id)?.count ?? 0 })), voters });
      } finally {
        client.release();
      }
    }
    return out;
  });

  fastify.post<{ Params: { gameId: string } }>("/api/gm/games/:gameId/votes", async (req) => {
    requireStaff(req);
    const b = z
      .object({
        question: z.string().min(3).max(200),
        options: z.array(z.string().min(1).max(80)).min(2).max(8),
        durationSec: z.number().int().min(30).max(1800).default(300),
        tiers: z.array(z.enum(TIERS)).optional(),
      })
      .parse(req.body);
    const key = `adhoc_${Date.now()}`;
    const vote = await one<{ id: string }>(
      app.pool,
      `INSERT INTO votes (game_id, key, kind, question, electorate, duration_sec) VALUES ($1,$2,'referendum',$3,$4,$5) RETURNING id`,
      [req.params.gameId, key, b.question, JSON.stringify(b.tiers ? { niveaux: b.tiers } : { tous: true }), b.durationSec],
    );
    for (const [i, label] of b.options.entries()) {
      await app.pool.query("INSERT INTO vote_options (vote_id, ordinal, key, label) VALUES ($1,$2,$3,$4)", [vote.id, i, `o${i}`, label]);
    }
    // La création n'a aucun effet de jeu tant que le vote n'est pas ouvert.
    return { id: vote.id };
  });

  fastify.post<{ Params: { voteId: string; action: string } }>("/api/gm/votes/:voteId/:action", async (req) => {
    const staff = requireStaff(req);
    const v = await maybe<{ game_id: string }>(app.pool, "SELECT game_id FROM votes WHERE id = $1", [req.params.voteId]);
    if (!v) throw new GameError("VOTE_INCONNU", "Vote inconnu.", 404);
    const actor = staffActor(staff.staffId);
    switch (req.params.action) {
      case "open":
        await app.engine.run(v.game_id, actor, (ctx) => openVote(ctx, req.params.voteId));
        break;
      case "close":
        await app.engine.run(v.game_id, actor, (ctx) => closeVote(ctx, req.params.voteId));
        break;
      case "tiebreak": {
        const { optionId } = z.object({ optionId: z.string().uuid() }).parse(req.body);
        await app.engine.run(v.game_id, actor, (ctx) => finalizeVote(ctx, req.params.voteId, optionId));
        break;
      }
      default:
        throw new GameError("ACTION", "Action inconnue.", 404);
    }
    return { ok: true };
  });

  /* ---------------------------------------------------------------- File de demandes */

  fastify.get<{ Params: { gameId: string } }>("/api/gm/games/:gameId/requests", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    const rows = await q<any>(
      app.pool,
      `SELECT r.*, c.public_name, c.citizen_number, p.real_name,
              s.title AS step_title, qu.title AS quest_title, m.id AS media_id
       FROM gm_requests r LEFT JOIN players p ON p.id = r.player_id LEFT JOIN characters c ON c.id = p.character_id
       LEFT JOIN quest_steps s ON s.id = (r.ref->>'step_id')::uuid LEFT JOIN quests qu ON qu.id = s.quest_id
       LEFT JOIN photos ph ON ph.id = (r.ref->>'photo_id')::uuid LEFT JOIN media m ON m.id = ph.media_id
       WHERE r.game_id = $1 AND r.state = 'open' ORDER BY r.priority, r.created_at`,
      [req.params.gameId],
    );
    return rows.map((r) => ({ ...r, photoUrl: mediaUrl(r.media_id) }));
  });

  fastify.post<{ Params: { requestId: string } }>("/api/gm/requests/:requestId/resolve", async (req) => {
    const staff = requireStaff(req, ["gm", "npc"]);
    const b = z.object({ approve: z.boolean(), comment: z.string().max(280).default("") }).parse(req.body);
    const r = await maybe<any>(app.pool, "SELECT * FROM gm_requests WHERE id = $1 AND state = 'open'", [req.params.requestId]);
    if (!r) throw new GameError("DEMANDE_INCONNUE", "Demande déjà traitée ou inconnue.", 404);
    await app.engine.run(r.game_id, staffActor(staff.staffId), async (ctx) => {
      await ctx.tx.query("UPDATE gm_requests SET state = 'resolved', resolved_by = $2, resolution = $3, resolved_at = now() WHERE id = $1", [
        r.id,
        staff.staffId,
        b.approve ? "approved" : "rejected",
      ]);
      if (r.kind === "step_validation") {
        if (b.approve) {
          await ctx.tx.query("UPDATE step_progress SET status = 'active' WHERE quest_progress_id = $1 AND step_id = $2", [r.ref.progress_id, r.ref.step_id]);
          await completeStep(ctx, r.ref.progress_id, r.ref.step_id, "done", r.player_id);
        } else {
          await ctx.tx.query("UPDATE step_progress SET status = 'active' WHERE quest_progress_id = $1 AND step_id = $2", [r.ref.progress_id, r.ref.step_id]);
          await notify(ctx, r.player_id, { kind: "mission", title: "Le Ministère n'est pas convaincu", body: b.comment || "Continuez vos efforts.", level: "strong" });
        }
      }
      if (r.kind === "photo") await reviewPhoto(ctx, r.ref.photo_id, b.approve, b.comment);
      invalidateAll(ctx);
      await log(ctx, `Demande ${r.kind} ${b.approve ? "acceptée" : "refusée"}`);
    });
    return { ok: true };
  });

  async function reviewPhoto(ctx: any, photoId: string, approve: boolean, reason: string) {
    const photo = await one<{ player_id: string }>(ctx.tx, "SELECT player_id FROM photos WHERE id = $1", [photoId]);
    await ctx.tx.query("UPDATE photos SET state = $2, reject_reason = $3 WHERE id = $1", [photoId, approve ? "approved" : "rejected", reason || null]);
    if (approve) await ctx.tx.query("UPDATE players SET active_photo_id = $2 WHERE id = $1", [photo.player_id, photoId]);
    await notify(ctx, photo.player_id, {
      kind: "photo",
      title: approve ? "Photo d'identité validée" : "Photo d'identité refusée",
      body: approve ? "Vous êtes désormais reconnaissable." : reason || "Merci d'en proposer une autre.",
    });
  }

  /** Photo prise par l'organisation (Bureau de l'Identité) : validée d'office. */
  fastify.post<{ Params: { playerId: string } }>("/api/gm/players/:playerId/photo", async (req) => {
    const staff = requireStaff(req, ["gm", "npc"]);
    const gameId = await gameOfPlayer(req.params.playerId);
    const file = await (req as any).file();
    if (!file) throw new GameError("FICHIER", "Aucune image reçue.");
    const media = await storePhoto(app.pool, app.config.mediaDir, gameId, await file.toBuffer());
    await app.engine.run(gameId, staffActor(staff.staffId), async (ctx) => {
      const photo = await one<{ id: string }>(
        ctx.tx,
        "INSERT INTO photos (player_id, media_id, state, source, reviewed_by) VALUES ($1,$2,'approved','staff',$3) RETURNING id",
        [req.params.playerId, media.id, staff.staffId],
      );
      await ctx.tx.query("UPDATE players SET active_photo_id = $2, consent_photo = true WHERE id = $1", [req.params.playerId, photo.id]);
      invalidateAll(ctx);
      await log(ctx, "📷 Photo d'identité enregistrée");
    });
    return { ok: true };
  });

  fastify.post<{ Params: { playerId: string } }>("/api/gm/players/:playerId/rotate-token", async (req) => {
    requireStaff(req);
    const row = await one<{ id: string; token_rotation: number }>(
      app.pool,
      "UPDATE players SET token_rotation = token_rotation + 1 WHERE id = $1 RETURNING id, token_rotation",
      [req.params.playerId],
    );
    await app.pool.query("UPDATE sessions SET revoked_at = now() WHERE player_id = $1 AND revoked_at IS NULL", [row.id]);
    return { invitationLink: `${app.config.publicUrl}/j/${invitationToken(app.config.secret, row.id, row.token_rotation)}` };
  });

  /* ---------------------------------------------------------------- Interface PNJ */

  fastify.get<{ Params: { gameId: string; code: string } }>("/api/gm/games/:gameId/badge/:code", async (req) => {
    requireStaff(req, ["gm", "npc"]);
    const p = await maybe<any>(
      app.pool,
      `SELECT p.id, p.icc, p.real_name, c.public_name, c.citizen_number, ph.media_id
       FROM players p JOIN characters c ON c.id = p.character_id LEFT JOIN photos ph ON ph.id = p.active_photo_id
       WHERE p.game_id = $1 AND p.badge_code = $2`,
      [req.params.gameId, normalizeCode(req.params.code)],
    );
    if (!p) throw new GameError("BADGE_INCONNU", "Badge inconnu.", 404);
    const statuses = await q(app.pool, "SELECT kind, expires_at FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL", [p.id]);
    return { ...p, photoUrl: mediaUrl(p.media_id), statuses };
  });

  /** Raccourcis PNJ : arrestation, KO, levée, formulaire validé (+1 conformité). */
  fastify.post<{ Params: { playerId: string } }>("/api/gm/players/:playerId/npc-action", async (req) => {
    const staff = requireStaff(req, ["gm", "npc"]);
    const b = z.object({ action: z.enum(["arrest", "ko", "release", "wake", "form_ok", "icc_down"]) }).parse(req.body);
    const gameId = await gameOfPlayer(req.params.playerId);
    let warnings: string[] = [];
    await app.engine.run(gameId, staffActor(staff.staffId), async (ctx) => {
      const pid = req.params.playerId;
      if (b.action === "arrest") await setStatus(ctx, pid, "arrested", { source: { by_staff: staff.staffId } });
      if (b.action === "ko") await setStatus(ctx, pid, "ko", { source: { by_staff: staff.staffId } });
      if (b.action === "release") await endStatus(ctx, pid, "arrested");
      if (b.action === "wake") await endStatus(ctx, pid, "ko");
      if (b.action === "form_ok") await changeIcc(ctx, pid, 1);
      if (b.action === "icc_down") await changeIcc(ctx, pid, -1);
      await log(ctx, `PNJ : ${b.action}`);
      warnings = ctx.report.warnings;
    });
    return { ok: true, warnings };
  });
}
