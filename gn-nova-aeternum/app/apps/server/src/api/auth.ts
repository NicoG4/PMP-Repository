import type { FastifyReply, FastifyRequest } from "fastify";
import { timingSafeEqual } from "node:crypto";
import { maybe, one, type Pool } from "../db/db";
import { hmac, randomToken, sha256 } from "../lib/crypto";
import { GameError } from "../lib/errors";

const PLAYER_SESSION_HOURS = 36;
const STAFF_SESSION_HOURS = 24;

/**
 * Jeton d'invitation (contenu du QR personnel) : identifiant du joueur + HMAC(identifiant, rotation).
 * Réimprimable à tout moment, révocable en incrémentant la rotation.
 */
export function invitationToken(secret: string, playerId: string, rotation: number): string {
  return `${playerId.replace(/-/g, "")}.${hmac(secret, `inv:${playerId}:${rotation}`).slice(0, 24)}`;
}

function parseInvitation(token: string): { playerId: string; mac: string } | null {
  const m = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{24})$/.exec(token);
  if (!m) return null;
  const h = m[1];
  return { playerId: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, mac: m[2] };
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function loginPlayer(pool: Pool, secret: string, input: { invitationToken?: string; playerCode?: string }, deviceHint?: string) {
  let playerId: string | null = null;
  if (input.invitationToken) {
    const parsed = parseInvitation(input.invitationToken.trim());
    if (parsed) {
      const p = await maybe<{ id: string; token_rotation: number }>(pool, "SELECT id, token_rotation FROM players WHERE id = $1", [
        parsed.playerId,
      ]);
      if (p && safeEqual(invitationToken(secret, p.id, p.token_rotation).split(".")[1], parsed.mac)) playerId = p.id;
    }
  } else if (input.playerCode) {
    const code = input.playerCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
    // Code de secours : seule une partie non terminée l'accepte.
    const p = await maybe<{ id: string }>(
      pool,
      `SELECT p.id FROM players p JOIN games g ON g.id = p.game_id
       WHERE p.player_code = $1 AND g.status IN ('ready','running') ORDER BY g.created_at DESC LIMIT 1`,
      [code],
    );
    playerId = p?.id ?? null;
  }
  if (!playerId) throw new GameError("IDENTIFICATION", "Implant non reconnu. Vérifiez votre code ou adressez-vous au Bureau de l'Identité.", 401);
  const token = randomToken();
  await pool.query("INSERT INTO sessions (player_id, token_hash, device_hint, expires_at) VALUES ($1,$2,$3,$4)", [
    playerId,
    sha256(token),
    deviceHint ?? null,
    new Date(Date.now() + PLAYER_SESSION_HOURS * 3600_000),
  ]);
  const p = await one<{ game_id: string }>(pool, "SELECT game_id FROM players WHERE id = $1", [playerId]);
  return { sessionToken: token, playerId, gameId: p.game_id };
}

export async function loginStaff(pool: Pool, login: string, password: string) {
  const { verifyPassword } = await import("../lib/crypto");
  const s = await maybe<{ id: string; password_hash: string; role: string; display_name: string }>(
    pool,
    "SELECT id, password_hash, role, display_name FROM staff_users WHERE login = $1",
    [login],
  );
  if (!s || !(await verifyPassword(password, s.password_hash))) throw new GameError("IDENTIFICATION", "Identifiants incorrects.", 401);
  const token = randomToken();
  await pool.query("INSERT INTO staff_sessions (staff_id, token_hash, expires_at) VALUES ($1,$2,$3)", [
    s.id,
    sha256(token),
    new Date(Date.now() + STAFF_SESSION_HOURS * 3600_000),
  ]);
  return { sessionToken: token, role: s.role, name: s.display_name };
}

export interface PlayerAuth {
  playerId: string;
  gameId: string;
}
export interface StaffAuth {
  staffId: string;
  role: "admin" | "gm" | "npc" | "kiosk";
}

export function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  return h?.startsWith("Bearer ") ? h.slice(7) : null;
}

export async function authPlayer(pool: Pool, token: string | null): Promise<PlayerAuth | null> {
  if (!token) return null;
  const row = await maybe<{ player_id: string; game_id: string }>(
    pool,
    `SELECT s.player_id, p.game_id FROM sessions s JOIN players p ON p.id = s.player_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
    [sha256(token)],
  );
  return row ? { playerId: row.player_id, gameId: row.game_id } : null;
}

export async function authStaff(pool: Pool, token: string | null): Promise<StaffAuth | null> {
  if (!token) return null;
  const row = await maybe<{ staff_id: string; role: StaffAuth["role"] }>(
    pool,
    `SELECT s.staff_id, u.role FROM staff_sessions s JOIN staff_users u ON u.id = s.staff_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  return row ? { staffId: row.staff_id, role: row.role } : null;
}

export function requirePlayer(req: FastifyRequest): PlayerAuth {
  const auth = (req as any).player as PlayerAuth | undefined;
  if (!auth) throw new GameError("NON_IDENTIFIE", "Implant non activé.", 401);
  return auth;
}

export function requireStaff(req: FastifyRequest, roles: StaffAuth["role"][] = ["admin", "gm"]): StaffAuth {
  const auth = (req as any).staff as StaffAuth | undefined;
  if (!auth) throw new GameError("NON_IDENTIFIE", "Accès réservé à l'organisation.", 401);
  if (!roles.includes(auth.role) && auth.role !== "admin") throw new GameError("INTERDIT", "Droits insuffisants.", 403);
  return auth;
}

export type { FastifyReply };
