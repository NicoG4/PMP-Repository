import type { FastifyInstance } from "fastify";
import { createReadStream } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { maybe, one, q } from "../db/db";
import { hmac } from "../lib/crypto";
import { GameError } from "../lib/errors";
import { verifyMediaSig } from "../media/store";
import { loginPlayer, loginStaff } from "./auth";
import type { AppContext } from "./context";
import { gaugeStep } from "@nova/shared";
import { leader } from "../engine/conditions";

/** Jeton de l'écran public (TV), dérivé de la partie. */
export function tvKey(secret: string, gameId: string) {
  return hmac(secret, `tv:${gameId}`).slice(0, 20);
}

const loginAttempts = new Map<string, { n: number; until: number }>();
function throttle(key: string, max: number) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (entry && entry.until > now && entry.n >= max) {
    throw new GameError("TROP_D_ESSAIS", "Trop de tentatives. Patientez une minute.", 429);
  }
  if (!entry || entry.until <= now) loginAttempts.set(key, { n: 1, until: now + 60_000 });
  else entry.n++;
}

export function publicRoutes(fastify: FastifyInstance, app: AppContext) {
  fastify.get("/api/health", async () => {
    await app.pool.query("SELECT 1");
    return { ok: true };
  });

  fastify.post("/api/auth/player", async (req) => {
    throttle(`player:${req.ip}`, 30);
    const body = z
      .object({ invitationToken: z.string().max(80).optional(), playerCode: z.string().max(20).optional(), device: z.string().max(40).optional() })
      .parse(req.body);
    return loginPlayer(app.pool, app.config.secret, body, body.device);
  });

  fastify.post("/api/auth/staff", async (req) => {
    throttle(`staff:${req.ip}`, 10);
    const body = z.object({ login: z.string().max(60), password: z.string().max(200) }).parse(req.body);
    return loginStaff(app.pool, body.login, body.password);
  });

  fastify.get<{ Params: { id: string }; Querystring: { exp?: string; sig?: string; t?: string } }>("/api/media/:id", async (req, reply) => {
    const { id } = req.params;
    if (!verifyMediaSig(app.config.secret, id, Number(req.query.exp), req.query.sig ?? "")) {
      throw new GameError("LIEN_EXPIRE", "Lien expiré.", 403);
    }
    const m = await maybe<{ path: string; thumb_path: string | null; mime: string }>(app.pool, "SELECT path, thumb_path, mime FROM media WHERE id = $1", [id]);
    if (!m) throw new GameError("MEDIA_INCONNU", "Image introuvable.", 404);
    const file = req.query.t && m.thumb_path ? m.thumb_path : m.path;
    reply.header("Cache-Control", "private, max-age=600");
    reply.type(m.mime);
    return reply.send(createReadStream(path.join(app.config.mediaDir, file)));
  });

  /** Écran public : uniquement des informations officielles. */
  fastify.get<{ Params: { gameId: string }; Querystring: { k?: string } }>("/api/tv/:gameId", async (req) => {
    const { gameId } = req.params;
    if (req.query.k !== tvKey(app.config.secret, gameId)) throw new GameError("INTERDIT", "Écran non autorisé.", 403);
    const game = await one<any>(
      app.pool,
      `SELECT g.name, g.status, c.title AS chapter, e.title AS ending_title, e.body AS ending_body
       FROM games g LEFT JOIN chapters c ON c.id = g.current_chapter_id LEFT JOIN endings e ON e.id = g.ending_id WHERE g.id = $1`,
      [gameId],
    );
    const factions = await q(
      app.pool,
      `SELECT f.name, f.color, s.influence_official AS influence FROM factions f JOIN faction_state s ON s.faction_id = f.id
       WHERE f.game_id = $1 AND NOT f.is_hidden AND NOT f.is_camp ORDER BY s.influence_official DESC`,
      [gameId],
    );
    // CAMP-03 : jauges officielles des camps, par paliers ; vainqueur une fois la partie finie (jauge réelle).
    const campRows = await q<{ name: string; color: string | null; official: number; real: number }>(
      app.pool,
      `SELECT f.name, f.color, s.influence_official AS official, s.influence_real AS real
       FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.game_id = $1 AND f.is_camp ORDER BY f.name`,
      [gameId],
    );
    const camps = campRows.map((c) => ({ name: c.name, color: c.color, gauge: gaugeStep(c.official) }));
    const campWinner = game.status === "ended" ? leader(campRows.map((c) => ({ key: c.name, value: c.real }))) : null;
    const broadcasts = await q(
      app.pool,
      `SELECT id, kind, sender, title, body, fullscreen, sent_at FROM broadcasts
       WHERE game_id = $1 AND (audience = '"tous"'::jsonb) ORDER BY sent_at DESC LIMIT 5`,
      [gameId],
    );
    const vote = await maybe<any>(
      app.pool,
      `SELECT id, question, state, closes_at, results_official, winning_option_official FROM votes
       WHERE game_id = $1 AND state <> 'draft' ORDER BY opened_at DESC LIMIT 1`,
      [gameId],
    );
    const options = vote ? await q(app.pool, "SELECT id, label FROM vote_options WHERE vote_id = $1 ORDER BY ordinal", [vote.id]) : [];
    return { game, factions, camps, campWinner, broadcasts, vote: vote ? { ...vote, options } : null };
  });
}
