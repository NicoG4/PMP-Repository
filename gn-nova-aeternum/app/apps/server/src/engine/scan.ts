import { conditionSchema, effectListSchema, normalizeCode, type Effect, type ScanResult } from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { randomCode } from "../lib/crypto";
import { GameError } from "../lib/errors";
import { log, notify, touch, type Ctx } from "./context";
import { evaluate, loadPlayer, loadWorld } from "./conditions";
import { applyEffects, giveItem, grantClue, raiseKnowledge } from "./effects";
import { onCodeScanned } from "./quests";

export type ScanSource = "camera" | "manual" | "url" | "nfc";

interface CodeRow {
  id: string;
  key: string | null;
  title: string;
  code: string;
  target: "item" | "badge" | "place" | "transfer" | "system";
  item_instance_id: string | null;
  scope: "per_player" | "global";
  max_activations: number | null;
  possession: "none" | "transfer";
  active: boolean;
  usable_when_restrained: boolean;
  condition: unknown;
  effects_success: unknown;
  effects_failure: unknown;
  flavor_success: string | null;
  flavor_failure: string | null;
  variants: { when: unknown; effects: unknown; flavor?: string }[];
  expires_at: Date | null;
  payload: { clue_id: string; from_player: string } | null;
}

const UNKNOWN = () => new GameError("CODE_INCONNU", "Symbole non conforme. Vérifiez votre saisie.", 404);

/** Traitement complet d'un scan (03 § 3.2). Doit être appelé dans `engine.run`. */
export async function handleScan(ctx: Ctx, playerId: string, raw: string, source: ScanSource): Promise<ScanResult> {
  const code = normalizeCode(raw);
  const facts = await loadPlayer(ctx, playerId);
  await ctx.tx.query("UPDATE players SET last_action_at = $2 WHERE id = $1", [playerId, ctx.now]);

  if (source === "manual") {
    const recent = await one<{ n: number }>(
      ctx.tx,
      "SELECT count(*)::int AS n FROM scan_attempts WHERE player_id = $1 AND NOT ok AND at > $2",
      [playerId, new Date(ctx.now.getTime() - 60_000)],
    );
    if (recent.n >= ctx.settings.manual_code_attempts_per_min) {
      throw new GameError("TROP_D_ESSAIS", "Trop de symboles non conformes. Le Ministère vous prie de patienter une minute.", 429);
    }
  }

  // 1. Badge d'un joueur → rencontre.
  const badge = await maybe<{ id: string; character_id: string }>(
    ctx.tx,
    "SELECT id, character_id FROM players WHERE game_id = $1 AND badge_code = $2",
    [ctx.gameId, code],
  );
  if (badge) {
    await recordAttempt(ctx, playerId, true);
    return scanBadge(ctx, playerId, badge, source);
  }

  // 2. Code d'objet, de lieu, de transfert.
  const row = await maybe<CodeRow>(ctx.tx, "SELECT * FROM codes WHERE game_id = $1 AND code = $2", [ctx.gameId, code]);
  const expired = row?.expires_at && row.expires_at < ctx.now;
  if (!row || !row.active || expired) {
    // Inactif et inexistant sont indiscernables (énumération).
    await recordAttempt(ctx, playerId, false);
    throw UNKNOWN();
  }
  await recordAttempt(ctx, playerId, true);

  const restrained = facts.statuses.has("ko") || facts.statuses.has("arrested");
  if (restrained && !row.usable_when_restrained) {
    throw new GameError(
      "ENTRAVE",
      facts.statuses.has("ko") ? "Vous êtes inconscient. Patientez." : "Vous êtes en détention. Seul le mur de la cellule vous parle.",
      423,
    );
  }

  if (row.target === "transfer") return scanTransfer(ctx, playerId, row, source);

  // Les tableaux du rapport sont partagés : la cascade (déductions) qui suit la fonction les complète.
  const base: ScanResult = {
    kind: row.target === "badge" ? "item" : (row.target as ScanResult["kind"]),
    outcome: "success",
    title: row.title,
    flavor: null,
    granted: ctx.report.granted,
    progress: ctx.report.progress,
    deductions: ctx.report.deductions,
    contact: null,
  };

  // Déjà activé par ce joueur (portée par joueur).
  if (row.scope === "per_player") {
    const already = await maybe(
      ctx.tx,
      "SELECT 1 FROM code_activations WHERE code_id = $1 AND player_id = $2 AND outcome = 'success'",
      [row.id, playerId],
    );
    if (already) {
      await recordActivation(ctx, row.id, playerId, "already", source);
      // On rejoue quand même la prise en main d'un objet que l'on se passe de main en main.
      if (row.possession === "transfer" && row.item_instance_id) await giveItem(ctx, row.item_instance_id, playerId, "scan");
      return { ...base, outcome: "already", flavor: "Cette pièce figure déjà dans vos dossiers." };
    }
  } else {
    const used = await one<{ n: number }>(
      ctx.tx,
      "SELECT count(*)::int AS n FROM code_activations WHERE code_id = $1 AND outcome = 'success'",
      [row.id],
    );
    if (row.max_activations !== null && used.n >= row.max_activations) {
      await recordActivation(ctx, row.id, playerId, "exhausted", source);
      return { ...base, outcome: "exhausted", flavor: "Il n'y a plus rien ici. Quelqu'un est passé avant vous." };
    }
  }

  const world = await loadWorld(ctx);
  let effects: Effect[];
  let flavor: string | null;
  let outcome: "success" | "failure" = "success";
  const variant = (row.variants ?? []).find((v) => evaluate(conditionSchema.parse(v.when), world, facts));
  if (variant) {
    effects = effectListSchema.parse(variant.effects ?? []);
    flavor = variant.flavor ?? row.flavor_success;
  } else if (evaluate(parseCond(row.condition), world, facts)) {
    effects = effectListSchema.parse(row.effects_success ?? []);
    flavor = row.flavor_success;
  } else {
    effects = effectListSchema.parse(row.effects_failure ?? []);
    flavor = row.flavor_failure;
    outcome = "failure";
  }

  await recordActivation(ctx, row.id, playerId, outcome, source);
  if (outcome === "success" && row.possession === "transfer" && row.item_instance_id) {
    await giveItem(ctx, row.item_instance_id, playerId, "scan");
  }
  await applyEffects(ctx, effects, playerId, { reason: `scan ${row.key ?? row.code}` });
  if (outcome === "success" && row.key) await onCodeScanned(ctx, playerId, row.key);
  await log(ctx, `${await nameOf(ctx, playerId)} ▶ scan « ${row.title} » (${outcome === "success" ? "✓" : "✕"})`, {
    kind: "scan",
    code: row.code,
    playerId,
  });
  touch(ctx, playerId);
  return { ...base, outcome, flavor };
}

async function scanBadge(
  ctx: Ctx,
  playerId: string,
  target: { id: string; character_id: string },
  source: ScanSource,
): Promise<ScanResult> {
  const result: ScanResult = {
    kind: "badge",
    outcome: "success",
    title: "Citoyen identifié",
    flavor: null,
    granted: ctx.report.granted,
    progress: ctx.report.progress,
    deductions: ctx.report.deductions,
    contact: null,
  };
  if (target.id === playerId) return { ...result, outcome: "self", title: "C'est vous.", flavor: "Le Ministère confirme que vous êtes bien vous-même." };
  await ctx.tx.query("INSERT INTO encounters (game_id, scanner_id, scanned_id, method) VALUES ($1,$2,$3,$4)", [
    ctx.gameId,
    playerId,
    target.id,
    source === "nfc" ? "nfc" : "qr",
  ]);
  await raiseKnowledge(ctx, playerId, target.character_id, "identified", [], [], true);
  // Surveillance : les rencontres d'un citoyen surveillé remontent à la Garde (via la régie en V1).
  const surveilled = await maybe(
    ctx.tx,
    "SELECT 1 FROM player_statuses WHERE player_id = $1 AND kind = 'surveilled' AND ended_at IS NULL",
    [playerId],
  );
  await log(
    ctx,
    `${surveilled ? "👁 " : ""}${await nameOf(ctx, playerId)} a rencontré ${await nameOf(ctx, target.id)}`,
    { kind: "encounter", playerId, scanned: target.id },
  );
  return result;
}

async function scanTransfer(ctx: Ctx, playerId: string, row: CodeRow, _source: ScanSource): Promise<ScanResult> {
  const payload = row.payload!;
  // Usage unique : le code est désactivé quoi qu'il arrive.
  await ctx.tx.query("UPDATE codes SET active = false WHERE id = $1", [row.id]);
  const result: ScanResult = {
    kind: "transfer",
    outcome: "success",
    title: row.title,
    flavor: "Transmission reçue.",
    granted: ctx.report.granted,
    progress: ctx.report.progress,
    deductions: ctx.report.deductions,
    contact: null,
  };
  if (payload.from_player === playerId) return { ...result, outcome: "self", flavor: "Vous possédez déjà cet indice." };
  const isNew = await grantClue(ctx, playerId, payload.clue_id, "transfer", payload.from_player, { silent: true });
  await log(ctx, `${await nameOf(ctx, payload.from_player)} ⇄ indice → ${await nameOf(ctx, playerId)}`, { kind: "transfer" });
  await notify(ctx, payload.from_player, { kind: "transfer", title: "Indice transmis", body: row.title });
  if (!isNew) return { ...result, outcome: "already", flavor: "Cet indice figure déjà dans vos dossiers." };
  return result;
}

/** Crée un QR de transfert temporaire (60 s par défaut) pour un indice possédé. */
export async function createTransferCode(ctx: Ctx, playerId: string, clueId: string) {
  const clue = await assertTransferable(ctx, playerId, clueId);
  // Un seul code de transfert actif par joueur et par indice.
  await ctx.tx.query(
    "UPDATE codes SET active = false WHERE game_id = $1 AND target = 'transfer' AND payload->>'from_player' = $2 AND payload->>'clue_id' = $3",
    [ctx.gameId, playerId, clueId],
  );
  const expiresAt = new Date(ctx.now.getTime() + ctx.settings.transfer_token_seconds * 1000);
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const inserted = await q(
      ctx.tx,
      `INSERT INTO codes (game_id, title, code, target, scope, active, initial_active, expires_at, payload)
       VALUES ($1,$2,$3,'transfer','global',true,false,$4,$5) ON CONFLICT (game_id, code) DO NOTHING RETURNING id`,
      [ctx.gameId, clue.title, code, expiresAt, JSON.stringify({ clue_id: clueId, from_player: playerId })],
    );
    if (inserted.length) return { code, expiresAt };
  }
  throw new GameError("CODE_INDISPONIBLE", "Le Ministère n'a pas pu générer de code. Réessayez.", 500);
}

/** Transfert direct : le joueur qui donne scanne le badge du destinataire. */
export async function transferToBadge(ctx: Ctx, playerId: string, clueId: string, badgeRaw: string) {
  const clue = await assertTransferable(ctx, playerId, clueId);
  const target = await maybe<{ id: string }>(ctx.tx, "SELECT id FROM players WHERE game_id = $1 AND badge_code = $2", [
    ctx.gameId,
    normalizeCode(badgeRaw),
  ]);
  if (!target) throw new GameError("BADGE_INCONNU", "Ce badge n'est pas celui d'un citoyen recensé.", 404);
  if (target.id === playerId) throw new GameError("SOI_MEME", "Vous ne pouvez pas vous transmettre un indice à vous-même.");
  const isNew = await grantClue(ctx, target.id, clueId, "transfer", playerId, { silent: true });
  if (isNew) await notify(ctx, target.id, { kind: "clue", title: `Indice transmis : ${clue.title}`, ref: clueId, level: "strong" });
  await log(ctx, `${await nameOf(ctx, playerId)} ⇄ indice « ${clue.title} » → ${await nameOf(ctx, target.id)}`, { kind: "transfer" });
  return { delivered: isNew };
}

async function assertTransferable(ctx: Ctx, playerId: string, clueId: string) {
  const clue = await maybe<{ title: string; transferable: boolean }>(
    ctx.tx,
    `SELECT c.title, c.transferable FROM player_clues pc JOIN clues c ON c.id = pc.clue_id
     WHERE pc.player_id = $1 AND pc.clue_id = $2`,
    [playerId, clueId],
  );
  if (!clue) throw new GameError("INDICE_ABSENT", "Cet indice ne figure pas dans vos dossiers.", 404);
  if (!clue.transferable) throw new GameError("INTRANSMISSIBLE", "Cela ne se transmet pas : il faudra le raconter.");
  return clue;
}

async function recordAttempt(ctx: Ctx, playerId: string, ok: boolean) {
  await ctx.tx.query("INSERT INTO scan_attempts (player_id, at, ok) VALUES ($1,$2,$3)", [playerId, ctx.now, ok]);
}

async function recordActivation(ctx: Ctx, codeId: string, playerId: string, outcome: string, source: string) {
  await ctx.tx.query("INSERT INTO code_activations (code_id, player_id, outcome, source, at) VALUES ($1,$2,$3,$4,$5)", [
    codeId,
    playerId,
    outcome,
    source,
    ctx.now,
  ]);
}

export async function nameOf(ctx: Ctx, playerId: string): Promise<string> {
  const r = await maybe<{ public_name: string; citizen_number: string }>(
    ctx.tx,
    "SELECT c.public_name, c.citizen_number FROM players p JOIN characters c ON c.id = p.character_id WHERE p.id = $1",
    [playerId],
  );
  return r ? `${r.public_name} (${r.citizen_number})` : "?";
}

function parseCond(c: unknown) {
  return c && Object.keys(c as object).length ? conditionSchema.parse(c) : null;
}
