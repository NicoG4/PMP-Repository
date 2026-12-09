import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { io as ioClient } from "socket.io-client";
import type { MeView } from "@nova/shared";
import { q, one, type Pool } from "../src/db/db";
import { buildServer } from "../src/server";
import { invitationToken } from "../src/api/auth";
import { hashPassword } from "../src/lib/crypto";
import { codeOf, freshDb, setupMiniBal } from "./helpers";
import type { Config } from "../src/config";

let pool: Pool;
let drop: () => Promise<void>;
let g: Awaited<ReturnType<typeof setupMiniBal>>;
let server: Awaited<ReturnType<typeof buildServer>>;
const config: Config = {
  databaseUrl: "",
  secret: "secret-de-test",
  port: 0,
  host: "127.0.0.1",
  publicUrl: "http://nova.test",
  mediaDir: "/tmp/nova-test-media",
  webDir: null,
};

beforeAll(async () => {
  ({ pool, drop } = await freshDb());
  g = await setupMiniBal(pool);
  server = await buildServer(config, pool);
  await server.fastify.listen({ port: 0, host: "127.0.0.1" });
  await pool.query("INSERT INTO staff_users (login, display_name, password_hash, role) VALUES ('mj','MJ',$1,'gm')", [
    await hashPassword("motdepasse"),
  ]);
});
afterAll(async () => {
  await server.fastify.close();
  await drop();
});

async function login(character: keyof typeof g.players) {
  const p = g.players[character];
  const token = invitationToken(config.secret, p.id, 0);
  const res = await server.fastify.inject({ method: "POST", url: "/api/auth/player", payload: { invitationToken: token } });
  expect(res.statusCode).toBe(200);
  return res.json().sessionToken as string;
}

const get = (token: string, url: string) => server.fastify.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
const post = (token: string, url: string, payload: unknown, headers: Record<string, string> = {}) =>
  server.fastify.inject({ method: "POST", url, payload: payload as any, headers: { authorization: `Bearer ${token}`, ...headers } });

describe("identification", () => {
  it("refuse un jeton d'invitation falsifié et un code de secours inconnu", async () => {
    const forged = invitationToken("autre-secret", g.players.docker.id, 0);
    const r1 = await server.fastify.inject({ method: "POST", url: "/api/auth/player", payload: { invitationToken: forged } });
    expect(r1.statusCode).toBe(401);
    const r2 = await server.fastify.inject({ method: "POST", url: "/api/auth/player", payload: { playerCode: "AAAAAAAA" } });
    expect(r2.statusCode).toBe(401);
    expect(r2.json().error.message).toMatch(/Bureau de l'Identité/);
  });

  it("accepte le code de secours", async () => {
    const r = await server.fastify.inject({ method: "POST", url: "/api/auth/player", payload: { playerCode: g.players.docker.playerCode.toLowerCase() } });
    expect(r.statusCode).toBe(200);
  });

  it("la régie exige un compte d'organisation", async () => {
    const player = await login("docker");
    expect((await get(player, `/api/gm/games/${g.gameId}/overview`)).statusCode).toBe(401);
    const staff = await server.fastify.inject({ method: "POST", url: "/api/auth/staff", payload: { login: "mj", password: "motdepasse" } });
    const overview = await get(staff.json().sessionToken, `/api/gm/games/${g.gameId}/overview`);
    expect(overview.statusCode).toBe(200);
    expect(overview.json().game.chapter_key).toBe("acte0");
  });
});

describe("projection joueur", () => {
  it("CA-07 : la vue d'un joueur ne contient aucune donnée non débloquée", async () => {
    const token = await login("fleuriste");
    const res = await get(token, "/api/me/state");
    expect(res.statusCode).toBe(200);
    const raw = res.body;
    const view = res.json() as MeView;
    expect(view.me.name).toBe("Rosa Tamm");
    expect(view.journal.map((c) => c.key).sort()).toEqual(["graines_inconnues", "rumeur_ministre"]);
    // Aucun secret d'un autre personnage, aucun indice non obtenu.
    for (const leak of ["Port-Sel, une colonie", "Membre du Réseau", "Lumen a signé", "depuis dix ans", "secret_port_sel"]) {
      expect(raw).not.toContain(leak);
    }
    // Les trois camps sont publics (CAMP-01), mais l'appartenance des autres reste secrète,
    // et la vraie jauge n'est visible qu'avec l'interface du Réseau.
    expect(view.camps.every((c) => !c.mine && c.realGauge === null)).toBe(true);
    expect(view.me.camp).toBeNull();
    // Les autres personnages ne sont pas encore connus.
    expect(view.contacts.map((c) => c.isMe)).toEqual([true]);
  });

  it("un membre secret du Réseau voit sa faction, les autres non", async () => {
    const vask = (await get(await login("attachee"), "/api/me/state")).json() as MeView;
    expect(vask.me.factions.map((f) => `${f.key}:${f.visibility}`).sort()).toEqual(["cabinet:public", "reseau:secret"]);
    // Le Réseau est un camp (CAMP-01) : il figure parmi les camps, et c'est le sien.
    expect(vask.camps.map((f) => f.key).sort()).toEqual(["conseil", "ombre", "reseau"]);
    expect(vask.me.camp?.key).toBe("reseau");
    // Acte 0 : aucun secret débloqué, ceux des actes suivants sont annoncés comme verrouillés.
    expect(vask.me.secrets).toEqual([]);
    expect(vask.me.lockedSecretChapters).toEqual(["Acte I — Le Bal", "Acte II — L'Enquête"]);
  });
});

describe("scan par l'API", () => {
  it("scanner un badge renvoie la fiche contact au niveau « identifié »", async () => {
    const token = await login("fleuriste");
    const r = await post(token, "/api/scan", { code: g.players.docker.badgeCode.toLowerCase(), source: "camera" });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.kind).toBe("badge");
    expect(body.contact).toMatchObject({ name: "Marius Ostrogov", level: "identified", citizenNumber: "0112", role: null });
  });

  it("CA-05 : une requête rejouée avec la même clé d'idempotence n'est appliquée qu'une fois", async () => {
    const token = await login("docker");
    const key = randomUUID();
    const code = await codeOf(pool, g.gameId, "serre");
    const a = await post(token, "/api/scan", { code, source: "camera" }, { "idempotency-key": key });
    const b = await post(token, "/api/scan", { code, source: "camera" }, { "idempotency-key": key });
    expect(a.statusCode).toBe(200);
    expect(b.json()).toEqual(a.json());
    expect(a.json().outcome).toBe("success");
    const n = await one<{ n: number }>(
      pool,
      `SELECT count(*)::int AS n FROM code_activations a JOIN codes c ON c.id = a.code_id WHERE c.key = 'serre' AND a.player_id = $1`,
      [g.players.docker.id],
    );
    expect(n.n).toBe(1);
  });

  it("une saisie inconnue répond par un message diégétique et compte comme essai", async () => {
    const token = await login("capitaine");
    const r = await post(token, "/api/scan", { code: "ZZZ-ZZZ", source: "manual" });
    expect(r.statusCode).toBe(404);
    expect(r.json().error.message).toMatch(/non conforme/);
    const n = await one<{ n: number }>(pool, "SELECT count(*)::int AS n FROM scan_attempts WHERE player_id = $1 AND NOT ok", [g.players.capitaine.id]);
    expect(n.n).toBe(1);
  });
});

describe("temps réel", () => {
  it("CA-08 : une diffusion de la régie atteint les joueurs connectés", async () => {
    const port = (server.fastify.server.address() as AddressInfo).port;
    const tokens = await Promise.all((["docker", "fleuriste", "ingenieure"] as const).map(login));
    const sockets = tokens.map((token) => ioClient(`http://127.0.0.1:${port}`, { path: "/rt", auth: { token }, transports: ["websocket"] }));
    await Promise.all(sockets.map((s) => new Promise<void>((resolve, reject) => { s.on("connect", () => resolve()); s.on("connect_error", reject); })));
    const received = Promise.all(sockets.map((s) => new Promise<any>((resolve) => s.on("notify", (e) => e.kind === "broadcast" && resolve(e)))));
    const staff = await server.fastify.inject({ method: "POST", url: "/api/auth/staff", payload: { login: "mj", password: "motdepasse" } });
    const t0 = Date.now();
    const res = await post(staff.json().sessionToken, `/api/gm/games/${g.gameId}/broadcasts`, { templateKey: "rappel_tristesse" });
    expect(res.statusCode).toBe(200);
    const entries = await received;
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(entries.every((e) => e.title === "Rappel" && e.sender === "Garde Civique")).toBe(true);
    sockets.forEach((s) => s.close());
  });
});

describe("réinitialisation", () => {
  it("CA-10 : la réinitialisation restaure exactement l'état initial", async () => {
    const snapshot = async () => ({
      clues: await q(pool, "SELECT pc.player_id, pc.clue_id FROM player_clues pc JOIN players p ON p.id = pc.player_id WHERE p.game_id = $1 ORDER BY 1,2", [g.gameId]),
      items: await q(pool, "SELECT key, holder_player FROM item_instances WHERE game_id = $1 ORDER BY key", [g.gameId]),
      influence: await q(pool, "SELECT f.key, s.influence_real FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.game_id = $1 ORDER BY f.key", [g.gameId]),
      flags: await q(pool, "SELECT key, value FROM world_flags WHERE game_id = $1 ORDER BY key", [g.gameId]),
      factions: await q(pool, "SELECT pf.player_id, pf.faction_id, pf.visibility FROM player_factions pf JOIN players p ON p.id = pf.player_id WHERE p.game_id = $1 ORDER BY 1,2", [g.gameId]),
      icc: await q(pool, "SELECT id, icc, theme FROM players WHERE game_id = $1 ORDER BY id", [g.gameId]),
      codes: await q(pool, "SELECT key, active FROM codes WHERE game_id = $1 AND key IS NOT NULL ORDER BY key", [g.gameId]),
    });
    const { resetGame } = await import("../src/engine/lifecycle");
    await g.run(resetGame);
    const initial = await snapshot();
    // On joue un peu…
    await post(await login("docker"), "/api/scan", { code: await codeOf(pool, g.gameId, "caisse_quai7"), source: "camera" });
    await post(await login("gouverneur"), "/api/scan", { code: await codeOf(pool, g.gameId, "rapport_dome"), source: "camera" });
    expect(await snapshot()).not.toEqual(initial);
    await g.run(resetGame);
    expect(await snapshot()).toEqual(initial);
  });
});
