import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { one, q, type Pool } from "../src/db/db";
import { handleScan, transferToBadge, createTransferCode } from "../src/engine/scan";
import { advanceChapter, endGame, tick } from "../src/engine/lifecycle";
import { castBallot, closeVote, openVote } from "../src/engine/votes";
import { applyEffects, setStatus } from "../src/engine/effects";
import { idOf } from "../src/engine/context";
import { GameError } from "../src/lib/errors";
import { clueKeys, codeOf, flag, freshDb, influence, setupMiniBal } from "./helpers";

let pool: Pool;
let drop: () => Promise<void>;
let g: Awaited<ReturnType<typeof setupMiniBal>>;

beforeAll(async () => {
  ({ pool, drop } = await freshDb());
  g = await setupMiniBal(pool);
});
afterAll(async () => drop());

const scan = (who: keyof typeof g.players, code: string, source: "camera" | "manual" = "camera") =>
  g.run((ctx) => handleScan(ctx, g.players[who].id, code, source), { kind: "player", id: g.players[who].id }, g.players[who].id);

describe("démarrage et chapitres", () => {
  it("démarre à l'acte 0 avec les indices et objets initiaux", async () => {
    const game = await one(pool, "SELECT g.status, c.key FROM games g JOIN chapters c ON c.id = g.current_chapter_id WHERE g.id = $1", [g.gameId]);
    expect(game).toEqual({ status: "running", key: "acte0" });
    expect(await clueKeys(pool, g.players.ingenieure.id)).toEqual(["releve_pression"]);
    expect(await clueKeys(pool, g.players.attachee.id)).toEqual(["souvenir_frere"]);
    // Le souvenir de départ de l'attachée lui révèle son lien avec Marius.
    const rel = await q(
      pool,
      `SELECT r.key FROM player_relationship_discoveries d JOIN relationships r ON r.id = d.relationship_id WHERE d.player_id = $1`,
      [g.players.attachee.id],
    );
    expect(rel.map((r: any) => r.key)).toEqual(["vask_frere"]);
    const items = await q(pool, "SELECT key FROM item_instances WHERE holder_player = $1 ORDER BY key", [g.players.capitaine.id]);
    expect(items.map((i: any) => i.key)).toEqual(["mandat_1", "mandat_2"]);
  });

  it("l'acte I distribue la mission d'ouverture à tous et diffuse l'annonce", async () => {
    await g.run(advanceChapter);
    const n = await one<{ n: number }>(
      pool,
      `SELECT count(*)::int AS n FROM quest_progress qp JOIN quests q ON q.id = qp.quest_id WHERE q.key = 'recensement'`,
    );
    expect(n.n).toBe(6);
    const notif = await q(pool, "SELECT title FROM notifications WHERE player_id = $1 AND kind = 'broadcast'", [g.players.docker.id]);
    expect(notif.map((x: any) => x.title)).toContain("Le Grand Bal de l'Unité est ouvert");
  });
});

describe("scans, conditions et possession", () => {
  it("un code inconnu ou inactif est refusé de la même façon", async () => {
    await expect(scan("docker", "ZZZZZZ")).rejects.toMatchObject({ code: "CODE_INCONNU" });
    // Les Archives ne s'ouvrent qu'à l'acte II.
    await expect(scan("gouverneur", await codeOf(pool, g.gameId, "archives_niv2"))).rejects.toMatchObject({ code: "CODE_INCONNU" });
  });

  it("une variante de faction donne plus d'informations ; la possession suit le dernier scan", async () => {
    const code = await codeOf(pool, g.gameId, "rapport_dome");
    const r1 = await scan("gouverneur", code);
    expect(r1.outcome).toBe("success");
    expect(r1.granted.map((x) => x.title)).toContain("Registre d'entretien 2187");
    const holder1 = await one(pool, "SELECT holder_player FROM item_instances WHERE key = 'rapport_entretien' AND game_id = $1", [g.gameId]);
    expect(holder1.holder_player).toBe(g.players.gouverneur.id);

    // L'ingénieure (Institut) lit les annotations : elle a déjà les relevés → déduction immédiate du fragment 1.
    const r2 = await scan("ingenieure", code);
    expect(r2.deductions.map((d) => d.title)).toEqual(["Fragment de vérité 1/3"]);
    const holder2 = await one(pool, "SELECT holder_player FROM item_instances WHERE key = 'rapport_entretien' AND game_id = $1", [g.gameId]);
    expect(holder2.holder_player).toBe(g.players.ingenieure.id);

    const again = await scan("ingenieure", code);
    expect(again.outcome).toBe("already");
  });

  it("une condition non remplie renvoie une piste vers une personne", async () => {
    const code = await codeOf(pool, g.gameId, "caisse_quai7");
    const fail = await scan("fleuriste", code);
    expect(fail.outcome).toBe("failure");
    expect(fail.flavor).toMatch(/docker/);
    // Le docker a le pied-de-biche et le souvenir : second chemin vers le fragment 1.
    const ok = await scan("docker", code);
    expect(ok.outcome).toBe("success");
    expect(ok.deductions.map((d) => d.title)).toEqual(["Fragment de vérité 1/3"]);
  });

  it("CA-04 : une ressource à usage unique scannée simultanément n'est attribuée qu'une fois", async () => {
    const code = await codeOf(pool, g.gameId, "coffre_cabinet");
    const results = await Promise.all([scan("gouverneur", code), scan("attachee", code)]);
    const outcomes = results.map((r) => r.outcome).sort();
    expect(outcomes).toEqual(["exhausted", "success"]);
    const holders = await one<{ n: number }>(
      pool,
      `SELECT count(*)::int AS n FROM player_clues pc JOIN clues c ON c.id = pc.clue_id WHERE c.key = 'note_signee'`,
    );
    expect(holders.n).toBe(1);
  });

  it("limite les saisies manuelles erronées (le compteur est tenu par l'API)", async () => {
    // Le moteur refuse au-delà du seuil d'essais infructueux enregistrés dans la dernière minute.
    for (let i = 0; i < 10; i++) await pool.query("INSERT INTO scan_attempts (player_id, ok) VALUES ($1,false)", [g.players.fleuriste.id]);
    await expect(scan("fleuriste", "ABCDEF", "manual")).rejects.toMatchObject({ code: "TROP_D_ESSAIS" });
    await pool.query("DELETE FROM scan_attempts WHERE player_id = $1", [g.players.fleuriste.id]);
  });
});

describe("rencontres et transmission", () => {
  it("scanner 3 badges valide le Recensement et augmente la conformité", async () => {
    const before = await one<{ icc: number }>(pool, "SELECT icc FROM players WHERE id = $1", [g.players.fleuriste.id]);
    for (const who of ["docker", "capitaine", "ingenieure"] as const) {
      const r = await scan("fleuriste", g.players[who].badgeCode);
      expect(r.kind).toBe("badge");
    }
    const prog = await one(
      pool,
      `SELECT qp.status FROM quest_progress qp JOIN quests q ON q.id = qp.quest_id WHERE q.key = 'recensement' AND qp.player_id = $1`,
      [g.players.fleuriste.id],
    );
    expect(prog.status).toBe("done");
    const after = await one<{ icc: number }>(pool, "SELECT icc FROM players WHERE id = $1", [g.players.fleuriste.id]);
    expect(after.icc).toBe(before.icc + 1);
    const k = await one(
      pool,
      `SELECT level FROM player_knowledge pk JOIN characters c ON c.id = pk.character_id WHERE pk.player_id = $1 AND c.key = 'docker'`,
      [g.players.fleuriste.id],
    );
    expect(k.level).toBe("identified");
  });

  it("se scanner soi-même ne compte pas", async () => {
    const r = await scan("docker", g.players.docker.badgeCode);
    expect(r.outcome).toBe("self");
  });

  it("CA-03 : transmettre un indice déclenche la déduction chez le destinataire", async () => {
    const regId = await g.run((ctx) => idOf(ctx, "clues", "registre_2187"));
    // Le Gouverneur transmet le registre au capitaine… qui n'a pas les relevés : pas de fragment.
    await g.run((ctx) => transferToBadge(ctx, g.players.gouverneur.id, regId, g.players.capitaine.badgeCode));
    expect(await clueKeys(pool, g.players.capitaine.id)).toContain("registre_2187");
    expect(await clueKeys(pool, g.players.capitaine.id)).not.toContain("fragment_reparation");
    // L'ingénieure lui transmet ses relevés par QR temporaire → déduction.
    const relId = await g.run((ctx) => idOf(ctx, "clues", "releve_pression"));
    const { code } = await g.run((ctx) => createTransferCode(ctx, g.players.ingenieure.id, relId));
    const r = await scan("capitaine", code);
    expect(r.kind).toBe("transfer");
    expect(r.deductions.map((d) => d.title)).toEqual(["Fragment de vérité 1/3"]);
    // Usage unique.
    await expect(scan("docker", code)).rejects.toMatchObject({ code: "CODE_INCONNU" });
  });

  it("un souvenir ne se transmet pas : il faut le raconter", async () => {
    const id = await g.run((ctx) => idOf(ctx, "clues", "temoignage_quai7"));
    await expect(g.run((ctx) => transferToBadge(ctx, g.players.docker.id, id, g.players.fleuriste.badgeCode))).rejects.toMatchObject({
      code: "INTRANSMISSIBLE",
    });
  });
});

describe("statuts sans élimination", () => {
  it("arrestation → cellule → libération automatique → immunité", async () => {
    const pid = g.players.docker.id;
    await g.run((ctx) => setStatus(ctx, pid, "arrested"));
    // En détention, seul le mur de la cellule répond.
    await expect(scan("docker", await codeOf(pool, g.gameId, "serre"))).rejects.toMatchObject({ code: "ENTRAVE" });
    const cell = await scan("docker", await codeOf(pool, g.gameId, "cellule"));
    expect(cell.outcome).toBe("success");
    expect(cell.granted).toEqual([]); // l'inscription n'apparaît qu'à partir de l'acte II

    await pool.query("UPDATE player_statuses SET expires_at = now() - interval '1 second' WHERE player_id = $1 AND ended_at IS NULL", [pid]);
    await g.run(tick);
    const active = await q(pool, "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL", [pid]);
    expect(active.map((s: any) => s.kind)).toEqual(["immune"]);

    let warnings: string[] = [];
    await g.run(async (ctx) => {
      await setStatus(ctx, pid, "arrested");
      warnings = ctx.report.warnings;
    });
    expect(warnings[0]).toMatch(/immunité/);
  });

  it("une conformité ≤ 2 suspend le vote ; le formulaire la rétablit", async () => {
    const pid = g.players.fleuriste.id;
    await g.run((ctx) => applyEffects(ctx, [{ type: "icc", delta: -3 }], pid, { reason: "test" }));
    let s = await q(pool, "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL", [pid]);
    expect(s.map((x: any) => x.kind)).toContain("vote_suspended");
    await g.run((ctx) => applyEffects(ctx, [{ type: "icc", delta: 1 }], pid, { reason: "formulaire" }));
    s = await q(pool, "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL", [pid]);
    expect(s.map((x: any) => x.kind)).not.toContain("vote_suspended");
  });
});

describe("acte II : Réseau, Archives, votes, influence", () => {
  it("l'acte II pirate l'interface des membres du Réseau et ouvre les Archives", async () => {
    await g.run(advanceChapter);
    const theme = await one(pool, "SELECT theme FROM players WHERE id = $1", [g.players.attachee.id]);
    expect(theme.theme).toBe("network");
    const archives = await codeOf(pool, g.gameId, "archives_niv2");
    expect((await scan("attachee", archives)).outcome).toBe("failure");
    expect((await scan("gouverneur", archives)).outcome).toBe("success");
    // La quête de faction du Réseau est apparue.
    const fq = await q(pool, "SELECT qp.id FROM quest_progress qp JOIN quests q ON q.id = qp.quest_id WHERE q.key = 'trouver_la_carte'");
    expect(fq.length).toBe(1);
  });

  it("la cellule révèle l'inscription à partir de l'acte II (contrepartie de l'arrestation)", async () => {
    const pid = g.players.fleuriste.id;
    await g.run((ctx) => setStatus(ctx, pid, "arrested"));
    const r = await scan("fleuriste", await codeOf(pool, g.gameId, "cellule"));
    expect(r.granted.map((x) => x.title)).toEqual(["Inscription dans la cellule"]);
  });

  it("vote : bulletin modifiable, suspendus refusés, conséquences appliquées", async () => {
    const voteId = await g.run((ctx) => idOf(ctx, "votes", "etat_urgence"));
    await g.run((ctx) => openVote(ctx, voteId));
    const opts = await q<{ id: string; key: string }>(pool, "SELECT id, key FROM vote_options WHERE vote_id = $1", [voteId]);
    const opt = (k: string) => opts.find((o) => o.key === k)!.id;
    const cast = (who: keyof typeof g.players, k: string) =>
      g.run((ctx) => castBallot(ctx, g.players[who].id, voteId, opt(k)), { kind: "player", id: g.players[who].id });
    await cast("gouverneur", "oui");
    await cast("capitaine", "oui");
    await cast("attachee", "oui");
    await cast("attachee", "non"); // changement d'avis
    await cast("ingenieure", "non");
    await cast("docker", "non");
    await g.run((ctx) => applyEffects(ctx, [{ type: "icc", delta: -5 }], g.players.fleuriste.id, { reason: "test" }));
    await expect(cast("fleuriste", "oui")).rejects.toMatchObject({ code: "VOTE_SUSPENDU" });

    const garde = await influence(pool, g.gameId, "garde");
    const reseau = await influence(pool, g.gameId, "reseau");
    await g.run((ctx) => closeVote(ctx, voteId));
    expect(await flag(pool, g.gameId, "etat_urgence")).toBe(false);
    expect((await influence(pool, g.gameId, "reseau")).real).toBe(reseau.real + 5);
    expect((await influence(pool, g.gameId, "garde")).real).toBe(garde.real);
  });

  it("franchir un seuil d'influence déclenche une transmission pirate pour tous", async () => {
    await g.run((ctx) => applyEffects(ctx, [{ type: "influence", faction: "reseau", delta: 15, portee: "les_deux" }], null, { reason: "test" }));
    const n = await one<{ n: number }>(
      pool,
      "SELECT count(*)::int AS n FROM notifications n JOIN players p ON p.id = n.player_id WHERE p.game_id = $1 AND n.title = '▒▒ TRANSMISSION ▒▒'",
      [g.gameId],
    );
    expect(n.n).toBe(6);
  });

  it("rendement décroissant au-delà de 75", async () => {
    await g.run((ctx) => applyEffects(ctx, [{ type: "influence", faction: "cabinet", delta: 20, portee: "les_deux" }], null, { reason: "test" }));
    const before = await influence(pool, g.gameId, "cabinet");
    expect(before.real).toBe(80);
    await g.run((ctx) => applyEffects(ctx, [{ type: "influence", faction: "cabinet", delta: 9, portee: "les_deux" }], null, { reason: "test" }));
    expect((await influence(pool, g.gameId, "cabinet")).real).toBe(85);
  });
});

describe("fin de partie", () => {
  it("acte III : référendum, égalité → option par défaut, fin et épilogues", async () => {
    await g.run(advanceChapter); // ouvre le référendum
    const voteId = await g.run((ctx) => idOf(ctx, "votes", "referendum_portes"));
    const state = await one(pool, "SELECT state FROM votes WHERE id = $1", [voteId]);
    expect(state.state).toBe("open");
    const opts = await q<{ id: string; key: string }>(pool, "SELECT id, key FROM vote_options WHERE vote_id = $1", [voteId]);
    await g.run((ctx) => castBallot(ctx, g.players.attachee.id, voteId, opts.find((o) => o.key === "ouvrir")!.id));
    await g.run((ctx) => castBallot(ctx, g.players.gouverneur.id, voteId, opts.find((o) => o.key === "fermer")!.id));
    await pool.query("UPDATE votes SET closes_at = now() - interval '1 second' WHERE id = $1", [voteId]);
    await g.run(tick); // clôture automatique ; égalité → « fermer » (option par défaut)
    const ending = await g.run(endGame);
    expect(ending.title).toBe("Le Dôme Éternel");
    const epi = await one(
      pool,
      "SELECT e.body FROM players p JOIN epilogues e ON e.id = p.epilogue_id WHERE p.id = $1",
      [g.players.gouverneur.id],
    );
    expect(epi.body).toMatch(/104 %/);
  });
});

describe("robustesse", () => {
  it("une erreur au milieu d'une transaction n'applique aucun effet (RG-50)", async () => {
    const before = await clueKeys(pool, g.players.fleuriste.id);
    await expect(
      g.run((ctx) =>
        applyEffects(
          ctx,
          [
            { type: "donner_indice", indice: "carte_port_sel" },
            { type: "donner_indice", indice: "indice_qui_n_existe_pas" },
          ],
          g.players.fleuriste.id,
          { reason: "test" },
        ),
      ),
    ).rejects.toBeInstanceOf(GameError);
    expect(await clueKeys(pool, g.players.fleuriste.id)).toEqual(before);
  });
});
