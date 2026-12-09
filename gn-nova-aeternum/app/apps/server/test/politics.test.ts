import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { one, q, type Pool } from "../src/db/db";
import { advanceChapter, endGame } from "../src/engine/lifecycle";
import { loadWorld } from "../src/engine/conditions";
import {
  answerRecruitment,
  denounce,
  dice,
  pay,
  performAttempt,
  proposeRecruitment,
  resolveDenunciation,
  swearOath,
} from "../src/engine/politics";
import { raiseKnowledge } from "../src/engine/effects";
import { freshDb, influence, setupMiniBal, type CastKey } from "./helpers";

let pool: Pool;
let drop: () => Promise<void>;
let g: Awaited<ReturnType<typeof setupMiniBal>>;

beforeAll(async () => {
  ({ pool, drop } = await freshDb());
  g = await setupMiniBal(pool);
});
afterAll(async () => drop());

const as = (who: CastKey) => ({ kind: "player" as const, id: g.players[who].id });
const id = (who: CastKey) => g.players[who].id;
const badge = (who: CastKey) => g.players[who].badgeCode;
const wallet = async (who: CastKey) =>
  one<{ money: number; reputation: number }>(pool, "SELECT money, reputation FROM players WHERE id = $1", [id(who)]);
const campId = async (key: string) =>
  (await one<{ id: string }>(pool, "SELECT id FROM factions WHERE game_id = $1 AND key = $2", [g.gameId, key])).id;
const charId = async (who: CastKey) =>
  (await one<{ character_id: string }>(pool, "SELECT character_id FROM players WHERE id = $1", [id(who)])).character_id;

describe("ECO : monnaie et paiements", () => {
  it("chaque joueur démarre avec l'argent et la réputation de son niveau", async () => {
    expect(await wallet("gouverneur")).toEqual({ money: 500, reputation: 60 });
    expect(await wallet("capitaine")).toEqual({ money: 200, reputation: 45 });
    expect(await wallet("docker")).toEqual({ money: 80, reputation: 30 });
  });

  it("un paiement par badge déplace l'argent et laisse une trace au registre", async () => {
    await g.run((ctx) => pay(ctx, id("gouverneur"), badge("capitaine"), 120, "pour la bière"), as("gouverneur"));
    expect((await wallet("gouverneur")).money).toBe(380);
    expect((await wallet("capitaine")).money).toBe(320);
    const t = await one(pool, "SELECT amount, motive, kind FROM transactions WHERE game_id = $1", [g.gameId]);
    expect(t).toEqual({ amount: 120, motive: "pour la bière", kind: "payment" });
    await expect(g.run((ctx) => pay(ctx, id("docker"), badge("capitaine"), 1000, ""), as("docker"))).rejects.toMatchObject({ code: "FONDS" });
    expect((await wallet("docker")).money).toBe(80);
  });
});

describe("CAMP : serment, recrutement, jauges", () => {
  it("un indécis prête serment : définitif, secret, et sa jauge avance davantage au début", async () => {
    const before = await influence(pool, g.gameId, "ombre");
    await g.run(async (ctx) => swearOath(ctx, id("docker"), await campId("ombre")), as("docker"));
    expect((await influence(pool, g.gameId, "ombre")).real).toBe(before.real + 4); // acte 0 : +4
    await expect(g.run(async (ctx) => swearOath(ctx, id("docker"), await campId("reseau")), as("docker"))).rejects.toMatchObject({
      code: "DEJA_ENGAGE",
    });
  });

  it("un membre recrute par badge ; accepter vaut serment", async () => {
    await g.run((ctx) => proposeRecruitment(ctx, id("attachee"), badge("ingenieure")), as("attachee"));
    const r = await one<{ id: string }>(pool, "SELECT id FROM recruitments WHERE target_id = $1 AND state = 'pending'", [id("ingenieure")]);
    const repBefore = (await wallet("attachee")).reputation;
    await g.run((ctx) => answerRecruitment(ctx, id("ingenieure"), r.id, true), as("ingenieure"));
    const camp = await one(
      pool,
      "SELECT f.key FROM player_factions pf JOIN factions f ON f.id = pf.faction_id WHERE pf.player_id = $1 AND f.is_camp",
      [id("ingenieure")],
    );
    expect(camp).toEqual({ key: "reseau" });
    expect((await wallet("attachee")).reputation).toBe(repBefore + 2);
    // On ne peut pas recruter quelqu'un qui a déjà juré (sans révéler son camp).
    await expect(g.run((ctx) => proposeRecruitment(ctx, id("attachee"), badge("docker")), as("attachee"))).rejects.toMatchObject({
      code: "DEJA_ENGAGE",
    });
  });
});

describe("ACT : tentatives au dé", () => {
  it("un échec est définitif sur la même personne et pour la même tentative", async () => {
    dice.roll = () => 100;
    const r = await g.run(
      (ctx) => performAttempt(ctx, id("fleuriste"), badge("gouverneur"), { kind: "persuader", demand: "dites-moi où est le coffre" }),
      as("fleuriste"),
    );
    expect(r.success).toBe(false);
    expect(r.chance).toBeGreaterThanOrEqual(10);
    await expect(
      g.run((ctx) => performAttempt(ctx, id("fleuriste"), badge("gouverneur"), { kind: "persuader", demand: "" }), as("fleuriste")),
    ).rejects.toMatchObject({ code: "DEJA_ECHOUE" });
  });

  it("soudoyer : l'argent change de main même en cas d'échec", async () => {
    dice.roll = () => 100;
    const before = { a: (await wallet("gouverneur")).money, b: (await wallet("capitaine")).money };
    await g.run(
      (ctx) => performAttempt(ctx, id("gouverneur"), badge("capitaine"), { kind: "soudoyer", demand: "quittez votre poste", amount: 50 }),
      as("gouverneur"),
    );
    expect((await wallet("gouverneur")).money).toBe(before.a - 50);
    expect((await wallet("capitaine")).money).toBe(before.b + 50);
  });

  it("voler un objet réussi le transfère au voleur", async () => {
    dice.roll = () => 1;
    const count = async (who: CastKey) =>
      (await q(pool, "SELECT key FROM item_instances WHERE holder_player = $1 AND consumed_at IS NULL", [id(who)])).length;
    const before = { thief: await count("docker"), victim: await count("capitaine") };
    const r = await g.run((ctx) => performAttempt(ctx, id("docker"), badge("capitaine"), { kind: "voler", demand: "", steal: "objet" }), as("docker"));
    expect(r.success).toBe(true);
    expect(await count("docker")).toBe(before.thief + 1);
    expect(await count("capitaine")).toBe(before.victim - 1);
  });

  it("les tentatives sont limitées par chapitre", async () => {
    dice.roll = () => 1;
    // Le docker en a utilisé 1 ; il lui en reste 2.
    await g.run((ctx) => performAttempt(ctx, id("docker"), badge("fleuriste"), { kind: "persuader", demand: "" }), as("docker"));
    await g.run((ctx) => performAttempt(ctx, id("docker"), badge("attachee"), { kind: "persuader", demand: "" }), as("docker"));
    await expect(
      g.run((ctx) => performAttempt(ctx, id("docker"), badge("ingenieure"), { kind: "persuader", demand: "" }), as("docker")),
    ).rejects.toMatchObject({ code: "PLUS_DE_TENTATIVES" });
  });
});

describe("JUST : dénonciation et neutralisation", () => {
  it("seuls les joueurs habilités tranchent ; une dénonciation fondée neutralise et fait avancer le camp de l'ordre", async () => {
    await g.run(async (ctx) => raiseKnowledge(ctx, id("fleuriste"), await charId("attachee"), "identified"));
    await g.run(async (ctx) => denounce(ctx, id("fleuriste"), await charId("attachee"), await campId("reseau"), "Elle a tapé le discours"), as("fleuriste"));
    const d = await one<{ id: string }>(pool, "SELECT id FROM denunciations WHERE accused_id = $1", [id("attachee")]);
    await expect(
      g.run((ctx) => resolveDenunciation(ctx, d.id, "neutraliser", { playerId: id("docker") }), as("docker")),
    ).rejects.toMatchObject({ code: "NON_HABILITE" });

    const conseil = await influence(pool, g.gameId, "conseil");
    const rep = (await wallet("fleuriste")).reputation;
    const res = await g.run((ctx) => resolveDenunciation(ctx, d.id, "neutraliser", { playerId: id("capitaine") }), as("capitaine"));
    expect(res).toEqual({ state: "founded", neutralized: true });
    expect((await influence(pool, g.gameId, "conseil")).real).toBe(conseil.real + 4);
    expect((await wallet("fleuriste")).reputation).toBe(rep + 5);
    // Neutralisée : elle ne peut plus payer.
    await expect(g.run((ctx) => pay(ctx, id("attachee"), badge("docker"), 5, ""), as("attachee"))).rejects.toMatchObject({ code: "NEUTRALISE" });
  });

  it("une dénonciation infondée coûte de la réputation au dénonciateur", async () => {
    await g.run(async (ctx) => raiseKnowledge(ctx, id("fleuriste"), await charId("gouverneur"), "identified"));
    await g.run(async (ctx) => denounce(ctx, id("fleuriste"), await charId("gouverneur"), await campId("reseau"), ""), as("fleuriste"));
    const d = await one<{ id: string }>(pool, "SELECT id FROM denunciations WHERE accused_id = $1", [id("gouverneur")]);
    const rep = (await wallet("fleuriste")).reputation;
    const res = await g.run((ctx) => resolveDenunciation(ctx, d.id, "neutraliser", { playerId: id("capitaine") }), as("capitaine"));
    expect(res.state).toBe("unfounded");
    expect((await wallet("fleuriste")).reputation).toBe(rep - 10);
  });
});

describe("CAMP-04 et CAMP-05 : date limite et victoire", () => {
  it("après la date limite, on ne peut plus prêter serment ; le camp en tête gagne", async () => {
    await g.run(advanceChapter); // acte I
    await g.run(advanceChapter); // acte II
    await g.run(advanceChapter); // acte III : après la date limite (acte II)
    await expect(g.run(async (ctx) => swearOath(ctx, id("fleuriste"), await campId("conseil")), as("fleuriste"))).rejects.toMatchObject({
      code: "SERMENT_CLOS",
    });
    const world = await g.run((ctx) => loadWorld(ctx));
    expect(world.winningCamp).toBe("conseil");
    await g.run(endGame);
  });
});
