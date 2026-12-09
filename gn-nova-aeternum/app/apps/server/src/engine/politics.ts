/**
 * Mécaniques politiques (backlog 12) :
 *  - CAMP : camps, serment définitif, recrutement, jauges ;
 *  - ECO  : monnaie, paiements, registre ;
 *  - REP  : réputation ;
 *  - ACT  : tentatives au dé (persuader, intimider, soudoyer, voler) ;
 *  - JUST : dénonciation et neutralisation.
 * Toutes ces fonctions s'exécutent dans `engine.run` (une transaction par action).
 */
import { randomInt } from "node:crypto";
import { normalizeCode, type AttemptKind, type Capability } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { GameError } from "../lib/errors";
import { invalidateAll, log, notify, touch, type Ctx } from "./context";
import { changeInfluence, giveItem, setStatus } from "./effects";
import { nameOf } from "./scan";

/* ------------------------------------------------------------------ */
/* Outils communs                                                      */
/* ------------------------------------------------------------------ */

export async function chapterOrdinal(ctx: Ctx): Promise<number> {
  const r = await maybe<{ ordinal: number }>(
    ctx.tx,
    "SELECT c.ordinal FROM games g JOIN chapters c ON c.id = g.current_chapter_id WHERE g.id = $1",
    [ctx.gameId],
  );
  return r?.ordinal ?? 0;
}

export async function campOf(ctx: Ctx, playerId: string) {
  return maybe<{ id: string; key: string; name: string }>(
    ctx.tx,
    `SELECT f.id, f.key, f.name FROM player_factions pf JOIN factions f ON f.id = pf.faction_id
     WHERE pf.player_id = $1 AND f.is_camp AND pf.left_at IS NULL`,
    [playerId],
  );
}

async function playerByBadge(ctx: Ctx, raw: string) {
  const p = await maybe<{ id: string; character_id: string }>(
    ctx.tx,
    "SELECT id, character_id FROM players WHERE game_id = $1 AND badge_code = $2",
    [ctx.gameId, normalizeCode(raw)],
  );
  if (!p) throw new GameError("BADGE_INCONNU", "Ce badge n'est pas celui d'un citoyen recensé.", 404);
  return p;
}

async function hasCapability(ctx: Ctx, playerId: string, cap: Capability): Promise<boolean> {
  const r = await maybe(
    ctx.tx,
    "SELECT 1 FROM players p JOIN characters c ON c.id = p.character_id WHERE p.id = $1 AND $2 = ANY(c.capabilities)",
    [playerId, cap],
  );
  return Boolean(r);
}

/** La partie doit être en cours, et le joueur ni neutralisé ni inconscient. */
async function assertCanAct(ctx: Ctx, playerId: string) {
  const g = await one<{ status: string }>(ctx.tx, "SELECT status FROM games WHERE id = $1", [ctx.gameId]);
  if (g.status !== "running") throw new GameError("ETAT_PARTIE", "La partie n'est pas en cours.");
  const st = await q<{ kind: string }>(
    ctx.tx,
    "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL AND kind IN ('arrested','ko')",
    [playerId],
  );
  if (st.some((s) => s.kind === "arrested")) throw new GameError("NEUTRALISE", "Vous êtes neutralisé : vos actions sont bloquées pour le moment.", 423);
  if (st.some((s) => s.kind === "ko")) throw new GameError("ENTRAVE", "Vous êtes inconscient. Patientez.", 423);
  await ctx.tx.query("UPDATE players SET last_action_at = $2 WHERE id = $1", [playerId, ctx.now]);
}

function money(ctx: Ctx, n: number) {
  return `${n} ${ctx.settings.currency_symbol}`;
}

/* ------------------------------------------------------------------ */
/* REP-01 : réputation                                                 */
/* ------------------------------------------------------------------ */

export async function changeReputation(ctx: Ctx, playerId: string, delta: number, reason: string) {
  if (!delta) return;
  const r = await one<{ reputation: number }>(
    ctx.tx,
    "UPDATE players SET reputation = GREATEST(0, LEAST(100, reputation + $2)) WHERE id = $1 RETURNING reputation",
    [playerId, delta],
  );
  touch(ctx, playerId);
  await log(ctx, `${await nameOf(ctx, playerId)} : réputation ${delta > 0 ? "+" : ""}${delta} → ${r.reputation} (${reason})`);
}

/* ------------------------------------------------------------------ */
/* ECO : monnaie, paiements, registre                                  */
/* ------------------------------------------------------------------ */

async function record(ctx: Ctx, from: string | null, to: string | null, amount: number, motive: string, kind: string) {
  await ctx.tx.query(
    "INSERT INTO transactions (game_id, from_player, to_player, amount, motive, kind, at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [ctx.gameId, from, to, amount, motive.slice(0, 140), kind, ctx.now],
  );
}

/** Crédit ou débit par la Banque (régie, scénario). Un débit ne descend jamais sous zéro. */
export async function changeMoney(ctx: Ctx, playerId: string, delta: number, motive: string, kind = "gm") {
  if (!delta) return;
  const before = await one<{ money: number }>(ctx.tx, "SELECT money FROM players WHERE id = $1 FOR UPDATE", [playerId]);
  const applied = delta < 0 ? -Math.min(before.money, -delta) : delta;
  if (!applied) return;
  await ctx.tx.query("UPDATE players SET money = money + $2 WHERE id = $1", [playerId, applied]);
  await record(ctx, applied < 0 ? playerId : null, applied > 0 ? playerId : null, Math.abs(applied), motive, kind);
  touch(ctx, playerId);
  await notify(ctx, playerId, {
    kind: "money",
    title: applied > 0 ? `Crédit : +${money(ctx, applied)}` : `Débit : −${money(ctx, -applied)}`,
    body: motive || null,
  });
}

/** Transfert entre joueurs ; échoue si le solde est insuffisant. */
async function moveMoney(ctx: Ctx, from: string, to: string, amount: number, motive: string, kind: string) {
  const r = await maybe(
    ctx.tx,
    "UPDATE players SET money = money - $2 WHERE id = $1 AND money >= $2 RETURNING money",
    [from, amount],
  );
  if (!r) throw new GameError("FONDS", `Fonds insuffisants pour ce montant (${money(ctx, amount)}).`);
  await ctx.tx.query("UPDATE players SET money = money + $2 WHERE id = $1", [to, amount]);
  await record(ctx, from, to, amount, motive, kind);
  touch(ctx, from);
  touch(ctx, to);
}

/** ECO-02 : paiement à un autre joueur, par scan de son badge. */
export async function pay(ctx: Ctx, playerId: string, badge: string, amount: number, motive: string) {
  await assertCanAct(ctx, playerId);
  const target = await playerByBadge(ctx, badge);
  if (target.id === playerId) throw new GameError("SOI_MEME", "Vous ne pouvez pas vous payer vous-même.");
  if (!Number.isInteger(amount) || amount <= 0) throw new GameError("MONTANT", "Montant invalide.");
  await moveMoney(ctx, playerId, target.id, amount, motive, "payment");
  const fromName = await nameOf(ctx, playerId);
  await notify(ctx, target.id, {
    kind: "money",
    title: `Vous recevez ${money(ctx, amount)}`,
    body: `De ${fromName}${motive ? ` — « ${motive} »` : ""}`,
    level: "strong",
  });
  await log(ctx, `💰 ${fromName} → ${await nameOf(ctx, target.id)} : ${money(ctx, amount)}${motive ? ` « ${motive} »` : ""}`, {
    kind: "payment",
  });
  return { ok: true, amount, to: await nameOf(ctx, target.id) };
}

/* ------------------------------------------------------------------ */
/* CAMP : serment, recrutement, jauges                                 */
/* ------------------------------------------------------------------ */

/** Points de jauge apportés par un serment au chapitre courant (les premiers ralliés comptent plus). */
export function oathGain(ctx: Ctx, ordinal: number) {
  const table = ctx.settings.oath_gain_by_chapter;
  if (!table.length) return 0;
  return table[Math.min(Math.max(0, ordinal), table.length - 1)];
}

export function oathOpen(ctx: Ctx, ordinal: number) {
  const d = ctx.settings.oath_deadline_chapter;
  return d === undefined || ordinal <= d;
}

/** CAMP-04 : prêter serment à un camp. Définitif. */
export async function swearOath(ctx: Ctx, playerId: string, campId: string, recruiterId: string | null = null) {
  await assertCanAct(ctx, playerId);
  const camp = await maybe<{ id: string; key: string; name: string }>(
    ctx.tx,
    "SELECT id, key, name FROM factions WHERE id = $1 AND game_id = $2 AND is_camp",
    [campId, ctx.gameId],
  );
  if (!camp) throw new GameError("CAMP_INCONNU", "Ce camp n'existe pas.", 404);
  if (await campOf(ctx, playerId)) throw new GameError("DEJA_ENGAGE", "Vous avez déjà prêté serment. On ne revient pas sur sa parole.");
  const ordinal = await chapterOrdinal(ctx);
  if (!oathOpen(ctx, ordinal)) throw new GameError("SERMENT_CLOS", "Trop tard : les camps ne recrutent plus. Vous restez spectateur.");
  const chapter = await maybe<{ current_chapter_id: string | null }>(ctx.tx, "SELECT current_chapter_id FROM games WHERE id = $1", [ctx.gameId]);
  await ctx.tx.query(
    `INSERT INTO player_factions (player_id, faction_id, visibility, joined_at, recruited_by, chapter_id)
     VALUES ($1,$2,'secret',$3,$4,$5)`,
    [playerId, camp.id, ctx.now, recruiterId, chapter?.current_chapter_id ?? null],
  );
  const gain = oathGain(ctx, ordinal);
  if (gain) await changeInfluence(ctx, camp.id, gain, "les_deux", `serment au camp ${camp.key}`);
  touch(ctx, playerId);
  invalidateAll(ctx);
  await notify(ctx, playerId, {
    kind: "camp",
    title: `Vous avez rejoint : ${camp.name}`,
    body: "Votre serment est secret et définitif. Vos actions feront désormais avancer votre camp.",
    level: "fullscreen",
  });
  await log(ctx, `⚑ ${await nameOf(ctx, playerId)} prête serment : ${camp.name} (+${gain})`, { kind: "oath", playerId });
  return { ok: true, camp: camp.name, gain };
}

/** RECR-02 : un membre d'un camp propose à quelqu'un de le rejoindre (scan de badge). */
export async function proposeRecruitment(ctx: Ctx, recruiterId: string, badge: string) {
  await assertCanAct(ctx, recruiterId);
  const camp = await campOf(ctx, recruiterId);
  if (!camp) throw new GameError("SANS_CAMP", "Vous devez avoir prêté serment pour recruter.");
  const target = await playerByBadge(ctx, badge);
  if (target.id === recruiterId) throw new GameError("SOI_MEME", "Vous êtes déjà convaincu.");
  if (await campOf(ctx, target.id)) {
    // On ne révèle pas son camp : la proposition est simplement sans effet.
    throw new GameError("DEJA_ENGAGE", "Ce citoyen ne semble pas disposé à vous écouter.");
  }
  if (!oathOpen(ctx, await chapterOrdinal(ctx))) throw new GameError("SERMENT_CLOS", "Trop tard : les camps ne recrutent plus.");
  const pending = await maybe(
    ctx.tx,
    "SELECT 1 FROM recruitments WHERE recruiter_id = $1 AND target_id = $2 AND state = 'pending'",
    [recruiterId, target.id],
  );
  if (pending) throw new GameError("DEJA_PROPOSE", "Votre proposition attend déjà une réponse.");
  const chapter = await one<{ current_chapter_id: string | null }>(ctx.tx, "SELECT current_chapter_id FROM games WHERE id = $1", [ctx.gameId]);
  await ctx.tx.query(
    `INSERT INTO recruitments (game_id, faction_id, recruiter_id, target_id, visibility, chapter_id, created_at)
     VALUES ($1,$2,$3,$4,'secret',$5,$6)`,
    [ctx.gameId, camp.id, recruiterId, target.id, chapter.current_chapter_id, ctx.now],
  );
  await notify(ctx, target.id, {
    kind: "recruit",
    title: `${await nameOf(ctx, recruiterId)} vous propose de rejoindre : ${camp.name}`,
    body: "Répondez dans l'onglet Factions. Accepter vaut serment, et c'est définitif.",
    level: "strong",
  });
  touch(ctx, target.id);
  await log(ctx, `⚑ ${await nameOf(ctx, recruiterId)} tente de recruter ${await nameOf(ctx, target.id)} (${camp.name})`);
  return { ok: true, to: await nameOf(ctx, target.id) };
}

export async function answerRecruitment(ctx: Ctx, playerId: string, recruitmentId: string, accept: boolean) {
  const r = await maybe<{ faction_id: string; recruiter_id: string; state: string }>(
    ctx.tx,
    "SELECT faction_id, recruiter_id, state FROM recruitments WHERE id = $1 AND target_id = $2 FOR UPDATE",
    [recruitmentId, playerId],
  );
  if (!r || r.state !== "pending") throw new GameError("PROPOSITION_INCONNUE", "Cette proposition n'est plus valable.", 404);
  let result: unknown = { ok: true };
  if (accept) {
    result = await swearOath(ctx, playerId, r.faction_id, r.recruiter_id);
    await changeReputation(ctx, r.recruiter_id, 2, "recrutement réussi");
  }
  await ctx.tx.query("UPDATE recruitments SET state = $2, answered_at = $3 WHERE id = $1", [
    recruitmentId,
    accept ? "accepted" : "refused",
    ctx.now,
  ]);
  // Les autres propositions en attente deviennent caduques.
  if (accept) {
    await ctx.tx.query("UPDATE recruitments SET state = 'expired', answered_at = $2 WHERE target_id = $1 AND state = 'pending'", [
      playerId,
      ctx.now,
    ]);
  }
  await notify(ctx, r.recruiter_id, {
    kind: "recruit",
    title: accept ? `${await nameOf(ctx, playerId)} a rejoint votre camp` : `${await nameOf(ctx, playerId)} a décliné votre proposition`,
    level: "strong",
  });
  touch(ctx, playerId);
  return result;
}

/* ------------------------------------------------------------------ */
/* ACT : tentatives au dé                                              */
/* ------------------------------------------------------------------ */

export interface ChanceFactor {
  label: string;
  value: number;
}

/** Dé à 100 faces ; remplaçable dans les tests. */
export const dice = { roll: (): number => randomInt(1, 101) };

const BASE: Record<AttemptKind, number> = { persuader: 50, intimider: 45, soudoyer: 40, voler: 40 };

/** ACT-01 : chance de réussite (10 à 90 %) et facteurs visibles par celui qui tente. */
export async function attemptChance(ctx: Ctx, actorId: string, targetId: string, kind: AttemptKind, amount = 0) {
  const rows = await q<{ id: string; reputation: number; tier: string; character_id: string }>(
    ctx.tx,
    "SELECT p.id, p.reputation, c.tier, p.character_id FROM players p JOIN characters c ON c.id = p.character_id WHERE p.id = ANY($1::uuid[])",
    [[actorId, targetId]],
  );
  const actor = rows.find((r) => r.id === actorId)!;
  const target = rows.find((r) => r.id === targetId)!;
  const factors: ChanceFactor[] = [{ label: "Base", value: BASE[kind] }];
  if (kind !== "voler") {
    const d = Math.round((actor.reputation - target.reputation) / 2);
    if (d) factors.push({ label: d > 0 ? "Votre réputation" : "Sa réputation", value: d });
  }
  const rank = target.tier === "major" ? -15 : target.tier === "secondary" ? -5 : 0;
  if (rank) factors.push({ label: "Son rang", value: kind === "voler" ? Math.round(rank / 2) : rank });
  if (kind === "persuader" || kind === "soudoyer") {
    // Ce que la cible pense de vous (étiquette posée dans ses contacts).
    const tag = await maybe<{ tag: string }>(
      ctx.tx,
      "SELECT tag FROM player_contact_tags WHERE player_id = $1 AND character_id = $2",
      [targetId, actor.character_id],
    );
    if (tag?.tag === "ally") factors.push({ label: "Il vous fait confiance", value: 10 });
    if (tag && ["suspect", "distrust", "wanted"].includes(tag.tag)) factors.push({ label: "Il se méfie de vous", value: -10 });
  }
  if (kind === "intimider") {
    // Levier : un indice qui le concerne.
    const leverage = await maybe(
      ctx.tx,
      `SELECT 1 FROM player_clues pc JOIN clues c ON c.id = pc.clue_id
       WHERE pc.player_id = $1 AND $2 = ANY(c.related_chars) LIMIT 1`,
      [actorId, target.character_id],
    );
    if (leverage) factors.push({ label: "Vous avez un levier sur lui", value: 20 });
  }
  if (kind === "soudoyer" && amount > 0) factors.push({ label: "Votre offre", value: Math.min(40, Math.floor(amount / 10)) });
  if (kind === "voler") {
    const neutralized = await maybe(
      ctx.tx,
      "SELECT 1 FROM player_statuses WHERE player_id = $1 AND kind = 'arrested' AND ended_at IS NULL",
      [targetId],
    );
    if (neutralized) factors.push({ label: "Il est neutralisé", value: 20 });
  }
  const raw = factors.reduce((s, f) => s + f.value, 0);
  return { chance: Math.max(10, Math.min(90, raw)), factors };
}

async function attemptsLeft(ctx: Ctx, playerId: string, ordinal: number) {
  const used = await one<{ n: number }>(
    ctx.tx,
    "SELECT count(*)::int AS n FROM attempts WHERE actor_id = $1 AND chapter_ordinal = $2",
    [playerId, ordinal],
  );
  return Math.max(0, ctx.settings.attempts_per_chapter - used.n);
}

export interface AttemptInput {
  kind: AttemptKind;
  demand: string;
  amount?: number;
  steal?: "objet" | "argent";
}

async function prepareAttempt(ctx: Ctx, actorId: string, badge: string, input: AttemptInput) {
  await assertCanAct(ctx, actorId);
  const target = await playerByBadge(ctx, badge);
  if (target.id === actorId) throw new GameError("SOI_MEME", "Vous ne pouvez rien tenter sur vous-même.");
  const ordinal = await chapterOrdinal(ctx);
  const failed = await maybe(
    ctx.tx,
    "SELECT 1 FROM attempts WHERE actor_id = $1 AND target_id = $2 AND kind = $3 AND NOT success",
    [actorId, target.id, input.kind],
  );
  if (failed) throw new GameError("DEJA_ECHOUE", "Vous avez déjà échoué avec cette personne : impossible de retenter.");
  const left = await attemptsLeft(ctx, actorId, ordinal);
  if (left <= 0) throw new GameError("PLUS_DE_TENTATIVES", "Plus de tentatives pour ce chapitre. Attendez le suivant.");
  const amount = input.kind === "soudoyer" ? Math.floor(input.amount ?? 0) : 0;
  if (input.kind === "soudoyer") {
    if (amount <= 0) throw new GameError("MONTANT", "Indiquez la somme proposée.");
    const m = await one<{ money: number }>(ctx.tx, "SELECT money FROM players WHERE id = $1", [actorId]);
    if (m.money < amount) throw new GameError("FONDS", `Fonds insuffisants (${money(ctx, m.money)}).`);
  }
  if (input.kind === "voler") {
    if (input.steal === "argent") {
      const m = await one<{ money: number }>(ctx.tx, "SELECT money FROM players WHERE id = $1", [target.id]);
      if (m.money <= 0) throw new GameError("POCHES_VIDES", "Ses poches sont vides : rien à prendre.");
    } else {
      const n = await one<{ n: number }>(
        ctx.tx,
        "SELECT count(*)::int AS n FROM item_instances WHERE holder_player = $1 AND consumed_at IS NULL",
        [target.id],
      );
      if (!n.n) throw new GameError("POCHES_VIDES", "Il ne porte aucun objet : rien à prendre.");
    }
  }
  const { chance, factors } = await attemptChance(ctx, actorId, target.id, input.kind, amount);
  return { target, ordinal, left, amount, chance, factors };
}

/** Aperçu : chance et facteurs, sans rien consommer. */
export async function previewAttempt(ctx: Ctx, actorId: string, badge: string, input: AttemptInput) {
  const p = await prepareAttempt(ctx, actorId, badge, input);
  return { chance: p.chance, factors: p.factors, attemptsLeft: p.left, target: await nameOf(ctx, p.target.id) };
}

/** ACT-01 à ACT-04 : lance le dé. */
export async function performAttempt(ctx: Ctx, actorId: string, badge: string, input: AttemptInput) {
  const p = await prepareAttempt(ctx, actorId, badge, input);
  const roll = dice.roll();
  const success = roll <= p.chance;
  const actorName = await nameOf(ctx, actorId);
  const targetName = await nameOf(ctx, p.target.id);
  const demand = input.demand.trim().slice(0, 200);
  let outcome = "";
  const detail: Record<string, unknown> = {};

  switch (input.kind) {
    case "persuader":
    case "intimider": {
      const verb = input.kind === "persuader" ? "vous a convaincu" : "vous a fait céder";
      if (success) {
        outcome = `${targetName} doit s'exécuter.`;
        await notify(ctx, p.target.id, {
          kind: "attempt",
          title: `${actorName} ${verb}`,
          body: `Vous devez jouer le jeu : ${demand || "accédez à sa demande"}.`,
          level: "fullscreen",
        });
      } else {
        outcome = `${targetName} résiste.`;
        if (input.kind === "intimider") await changeReputation(ctx, actorId, -5, "intimidation ratée");
        await notify(ctx, p.target.id, {
          kind: "attempt",
          title: input.kind === "persuader" ? `${actorName} n'a pas su vous convaincre` : `${actorName} a tenté de vous intimider`,
          body: "Vous n'êtes pas obligé de céder. Il ne pourra plus retenter.",
          level: "strong",
        });
      }
      break;
    }
    case "soudoyer": {
      // L'argent change de main dans tous les cas : refusé, il est perdu pour celui qui l'offre.
      await moveMoney(ctx, actorId, p.target.id, p.amount, demand || "pot-de-vin", "bribe");
      detail.amount = p.amount;
      if (success) {
        outcome = `${targetName} accepte ${money(ctx, p.amount)} et doit s'exécuter.`;
        await notify(ctx, p.target.id, {
          kind: "attempt",
          title: `${actorName} vous a acheté (${money(ctx, p.amount)})`,
          body: `Vous devez jouer le jeu : ${demand || "accédez à sa demande"}.`,
          level: "fullscreen",
        });
      } else {
        outcome = `${targetName} empoche ${money(ctx, p.amount)} mais refuse.`;
        await notify(ctx, p.target.id, {
          kind: "attempt",
          title: `${actorName} a tenté de vous soudoyer`,
          body: `Vous gardez les ${money(ctx, p.amount)}, sans rien devoir. La transaction figure au registre.`,
          level: "strong",
        });
      }
      break;
    }
    case "voler": {
      if (success) {
        if (input.steal === "argent") {
          const m = await one<{ money: number }>(ctx.tx, "SELECT money FROM players WHERE id = $1", [p.target.id]);
          const taken = Math.max(1, Math.min(300, Math.ceil(m.money / 4)));
          await moveMoney(ctx, p.target.id, actorId, taken, "vol", "theft");
          detail.amount = taken;
          outcome = `Vous dérobez ${money(ctx, taken)}.`;
          await notify(ctx, p.target.id, { kind: "attempt", title: `On vous a volé ${money(ctx, taken)}`, body: "Vous n'avez rien vu.", level: "strong" });
        } else {
          const items = await q<{ id: string; name: string }>(
            ctx.tx,
            `SELECT i.id, t.name FROM item_instances i JOIN item_templates t ON t.id = i.template_id
             WHERE i.holder_player = $1 AND i.consumed_at IS NULL`,
            [p.target.id],
          );
          const item = items[randomInt(0, items.length)];
          await giveItem(ctx, item.id, actorId, "theft");
          detail.item = item.name;
          outcome = `Vous dérobez : ${item.name}. Prenez aussi l'objet physique.`;
          await notify(ctx, p.target.id, { kind: "attempt", title: `Un objet a disparu : ${item.name}`, body: "Vous n'avez rien vu.", level: "strong" });
        }
      } else {
        outcome = `${targetName} vous a surpris la main dans le sac.`;
        await notify(ctx, p.target.id, {
          kind: "attempt",
          title: `${actorName} a tenté de vous voler`,
          body: "Vous l'avez surpris. Vous pouvez le dénoncer.",
          level: "fullscreen",
        });
      }
      break;
    }
  }

  await ctx.tx.query(
    `INSERT INTO attempts (game_id, actor_id, target_id, kind, demand, amount, chance, roll, success, chapter_ordinal, detail, at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [ctx.gameId, actorId, p.target.id, input.kind, demand, p.amount || null, p.chance, roll, success, p.ordinal, JSON.stringify(detail), ctx.now],
  );
  touch(ctx, actorId);
  touch(ctx, p.target.id);
  await log(
    ctx,
    `🎲 ${actorName} → ${targetName} : ${input.kind} ${roll}/${p.chance} ${success ? "✓" : "✕"}${demand ? ` « ${demand} »` : ""}`,
    { kind: "attempt" },
  );
  return { kind: input.kind, roll, chance: p.chance, success, outcome, target: targetName, attemptsLeft: p.left - 1 };
}

/* ------------------------------------------------------------------ */
/* JUST : dénonciation et neutralisation                               */
/* ------------------------------------------------------------------ */

/** JUST-01 : dénoncer un contact identifié comme membre d'un camp. */
export async function denounce(ctx: Ctx, accuserId: string, characterId: string, campId: string, reason: string) {
  await assertCanAct(ctx, accuserId);
  const accused = await maybe<{ id: string }>(
    ctx.tx,
    "SELECT id FROM players WHERE game_id = $1 AND character_id = $2",
    [ctx.gameId, characterId],
  );
  if (!accused) throw new GameError("INCONNU", "Ce citoyen n'est pas recensé.", 404);
  if (accused.id === accuserId) throw new GameError("SOI_MEME", "L'autocritique se pratique au Bureau des Formalités.");
  const known = await maybe(
    ctx.tx,
    "SELECT 1 FROM player_knowledge WHERE player_id = $1 AND character_id = $2 AND level IN ('identified','dossier')",
    [accuserId, characterId],
  );
  if (!known) throw new GameError("NON_IDENTIFIE", "Vous devez d'abord avoir identifié cette personne.");
  const camp = await maybe<{ id: string; name: string }>(
    ctx.tx,
    "SELECT id, name FROM factions WHERE id = $1 AND game_id = $2 AND is_camp",
    [campId, ctx.gameId],
  );
  if (!camp) throw new GameError("CAMP_INCONNU", "Ce camp n'existe pas.", 404);
  const open = await maybe(ctx.tx, "SELECT 1 FROM denunciations WHERE accuser_id = $1 AND accused_id = $2 AND state = 'open'", [
    accuserId,
    accused.id,
  ]);
  if (open) throw new GameError("DEJA_DENONCE", "Votre dénonciation est déjà entre les mains de la Garde.");
  await ctx.tx.query(
    "INSERT INTO denunciations (game_id, accuser_id, accused_id, camp_id, reason, created_at) VALUES ($1,$2,$3,$4,$5,$6)",
    [ctx.gameId, accuserId, accused.id, camp.id, reason.trim().slice(0, 280), ctx.now],
  );
  // Les joueurs habilités (Garde, Renseignement) reçoivent la dénonciation à examiner.
  const reviewers = await q<{ id: string }>(
    ctx.tx,
    `SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id
     WHERE p.game_id = $1 AND 'confirmer_denonciations' = ANY(c.capabilities) AND p.id <> $2`,
    [ctx.gameId, accused.id],
  );
  for (const r of reviewers) {
    await notify(ctx, r.id, { kind: "denunciation", title: "Nouvelle dénonciation à examiner", body: "Onglet Factions.", level: "strong" });
  }
  await log(ctx, `⚠ ${await nameOf(ctx, accuserId)} dénonce ${await nameOf(ctx, accused.id)} (${camp.name})`, { kind: "denunciation" });
  return { ok: true };
}

/**
 * JUST-01 et JUST-02 : décision sur une dénonciation, par un joueur habilité ou la régie.
 * « Neutraliser » : si l'accusé appartient bien au camp désigné, il est neutralisé ;
 * sinon, l'accusation est infondée et coûte de la réputation au dénonciateur.
 */
export async function resolveDenunciation(
  ctx: Ctx,
  denunciationId: string,
  decision: "neutraliser" | "classer",
  by: { playerId?: string; staffId?: string },
) {
  const d = await maybe<{ accuser_id: string; accused_id: string; camp_id: string; state: string }>(
    ctx.tx,
    "SELECT accuser_id, accused_id, camp_id, state FROM denunciations WHERE id = $1 AND game_id = $2 FOR UPDATE",
    [denunciationId, ctx.gameId],
  );
  if (!d || d.state !== "open") throw new GameError("DENONCIATION_INCONNUE", "Cette dénonciation a déjà été traitée.", 404);
  if (by.playerId) {
    await assertCanAct(ctx, by.playerId);
    if (!(await hasCapability(ctx, by.playerId, "confirmer_denonciations"))) {
      throw new GameError("NON_HABILITE", "Vous n'êtes pas habilité à traiter les dénonciations.", 403);
    }
    if (by.playerId === d.accused_id) throw new GameError("CONFLIT", "Vous ne pouvez pas juger votre propre dossier.");
  }
  const accusedName = await nameOf(ctx, d.accused_id);
  let state: "founded" | "unfounded" | "dismissed" = "dismissed";
  let neutralized = false;
  if (decision === "neutraliser") {
    const member = await maybe(
      ctx.tx,
      "SELECT 1 FROM player_factions WHERE player_id = $1 AND faction_id = $2 AND left_at IS NULL",
      [d.accused_id, d.camp_id],
    );
    if (member) {
      state = "founded";
      neutralized = await setStatus(ctx, d.accused_id, "arrested", {
        minutes: ctx.settings.neutralization_minutes,
        source: { denunciation: denunciationId },
      });
      await changeReputation(ctx, d.accuser_id, 5, "dénonciation fondée");
      if (ctx.settings.order_camp) {
        const order = await maybe<{ id: string }>(ctx.tx, "SELECT id FROM factions WHERE game_id = $1 AND key = $2 AND is_camp", [
          ctx.gameId,
          ctx.settings.order_camp,
        ]);
        if (order && order.id !== d.camp_id) {
          await changeInfluence(ctx, order.id, ctx.settings.denunciation_gain, "les_deux", "dénonciation fondée");
        }
      }
      await changeInfluence(ctx, d.camp_id, -2, "les_deux", "membre neutralisé");
      await notify(ctx, d.accuser_id, { kind: "denunciation", title: `Votre dénonciation a porté : ${accusedName} est neutralisé`, level: "strong" });
    } else {
      state = "unfounded";
      await changeReputation(ctx, d.accuser_id, -10, "dénonciation infondée");
      await notify(ctx, d.accuser_id, {
        kind: "denunciation",
        title: "Votre dénonciation était infondée",
        body: "Votre réputation en pâtit.",
        level: "strong",
      });
      await notify(ctx, d.accused_id, {
        kind: "denunciation",
        title: "Vous avez été dénoncé, à tort",
        body: "La Garde a classé l'affaire. Quelqu'un vous en veut.",
        level: "strong",
      });
    }
  }
  await ctx.tx.query(
    "UPDATE denunciations SET state = $2, resolved_at = $3, resolved_by_player = $4, resolved_by_staff = $5 WHERE id = $1",
    [denunciationId, state, ctx.now, by.playerId ?? null, by.staffId ?? null],
  );
  invalidateAll(ctx);
  await log(ctx, `⚖ Dénonciation de ${accusedName} : ${state === "founded" ? "fondée" : state === "unfounded" ? "infondée" : "classée"}`, {
    kind: "denunciation",
  });
  return { state, neutralized };
}
