import {
  effectListSchema,
  type Effect,
  type KnowledgeLevel,
  type StatusKind,
  type Target,
} from "@nova/shared";
import { maybe, one, q } from "../db/db";
import { GameError } from "../lib/errors";
import { allPlayerIds, idOf, invalidateAll, log, notify, touch, type Ctx } from "./context";
import { addQuestFor, completeStepForPlayer } from "./quests";
import { openVote } from "./votes";

/* ------------------------------------------------------------------ */
/* Cibles                                                              */
/* ------------------------------------------------------------------ */

export async function resolveTargets(ctx: Ctx, target: Target | undefined, trigger: string | null): Promise<string[]> {
  if (target === undefined || target === "declencheur") return trigger ? [trigger] : [];
  if (target === "tous") return allPlayerIds(ctx);
  if ("personnages" in target) {
    const rows = await q<{ id: string }>(
      ctx.tx,
      `SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id
       WHERE p.game_id = $1 AND c.key = ANY($2::text[])`,
      [ctx.gameId, target.personnages],
    );
    return rows.map((r) => r.id);
  }
  if ("faction" in target) {
    const rows = await q<{ id: string }>(
      ctx.tx,
      `SELECT pf.player_id AS id FROM player_factions pf JOIN factions f ON f.id = pf.faction_id
       WHERE f.game_id = $1 AND f.key = $2 AND pf.left_at IS NULL`,
      [ctx.gameId, target.faction],
    );
    return rows.map((r) => r.id);
  }
  if ("niveau" in target) {
    const rows = await q<{ id: string }>(
      ctx.tx,
      `SELECT p.id FROM players p JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 AND c.tier = $2`,
      [ctx.gameId, target.niveau],
    );
    return rows.map((r) => r.id);
  }
  return [];
}

/* ------------------------------------------------------------------ */
/* Primitives réutilisables                                            */
/* ------------------------------------------------------------------ */

/** Donne un indice (idempotent). Applique ses révélations. Renvoie vrai s'il était nouveau. */
export async function grantClue(
  ctx: Ctx,
  playerId: string,
  clueId: string,
  sourceKind: string,
  sourceRef: string | null,
  opts: { silent?: boolean } = {},
): Promise<boolean> {
  const inserted = await q(
    ctx.tx,
    `INSERT INTO player_clues (player_id, clue_id, source_kind, source_ref) VALUES ($1,$2,$3,$4)
     ON CONFLICT DO NOTHING RETURNING clue_id`,
    [playerId, clueId, sourceKind, sourceRef],
  );
  if (inserted.length === 0) return false;
  touch(ctx, playerId);
  const clue = await one<{ title: string; body: string; kind: string; reveals: unknown }>(
    ctx.tx,
    "SELECT title, body, kind, reveals FROM clues WHERE id = $1",
    [clueId],
  );
  if (ctx.report.forPlayer === playerId && sourceKind !== "deduction") {
    ctx.report.granted.push({ type: "clue", id: clueId, title: clue.title });
  }
  if (!opts.silent && sourceKind !== "deduction") {
    await notify(ctx, playerId, { kind: "clue", title: `Nouvel indice : ${clue.title}`, ref: clueId });
  }
  const reveals = effectListSchema.parse(clue.reveals ?? []);
  if (reveals.length) await applyEffects(ctx, reveals, playerId, { reason: `révélations de l'indice ${clue.title}` });
  return true;
}

export async function giveItem(ctx: Ctx, instanceId: string, toPlayer: string | null, reason: string) {
  const item = await one<{ holder_player: string | null; name: string; consumed_at: Date | null }>(
    ctx.tx,
    `SELECT i.holder_player, t.name, i.consumed_at FROM item_instances i JOIN item_templates t ON t.id = i.template_id
     WHERE i.id = $1`,
    [instanceId],
  );
  if (item.holder_player === toPlayer) return false;
  await ctx.tx.query("UPDATE item_instances SET holder_player = $2 WHERE id = $1", [instanceId, toPlayer]);
  await ctx.tx.query(
    "INSERT INTO item_transfers (instance_id, from_player, to_player, reason) VALUES ($1,$2,$3,$4)",
    [instanceId, item.holder_player, toPlayer, reason],
  );
  if (item.holder_player) touch(ctx, item.holder_player);
  if (toPlayer) {
    touch(ctx, toPlayer);
    if (ctx.report.forPlayer === toPlayer) ctx.report.granted.push({ type: "item", id: instanceId, title: item.name });
    else await notify(ctx, toPlayer, { kind: "item", title: `Objet reçu : ${item.name}`, ref: instanceId });
  }
  return true;
}

const LEVEL_RANK: Record<KnowledgeLevel, number> = { unknown: 0, glimpsed: 1, identified: 2, dossier: 3 };

/** Élève (jamais n'abaisse) la connaissance d'un joueur sur un personnage. */
export async function raiseKnowledge(
  ctx: Ctx,
  playerId: string,
  characterId: string,
  level: KnowledgeLevel,
  fields: string[] = [],
  factionIds: string[] = [],
  met = false,
) {
  const current = await maybe<{ level: KnowledgeLevel; known_fields: string[]; known_factions: string[] }>(
    ctx.tx,
    "SELECT level, known_fields, known_factions FROM player_knowledge WHERE player_id = $1 AND character_id = $2",
    [playerId, characterId],
  );
  // Révéler un champ de dossier implique d'avoir ouvert le dossier.
  const wanted: KnowledgeLevel = fields.length || factionIds.length ? "dossier" : level;
  const newLevel =
    current && LEVEL_RANK[current.level] >= LEVEL_RANK[wanted] ? current.level : wanted;
  const newFields = [...new Set([...(current?.known_fields ?? []), ...fields])];
  const newFactions = [...new Set([...(current?.known_factions ?? []), ...factionIds])];
  await ctx.tx.query(
    `INSERT INTO player_knowledge (player_id, character_id, level, known_fields, known_factions, first_met_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,now())
     ON CONFLICT (player_id, character_id) DO UPDATE SET level = $3, known_fields = $4, known_factions = $5,
       first_met_at = COALESCE(player_knowledge.first_met_at, $6), updated_at = now()`,
    [playerId, characterId, newLevel, newFields, newFactions, met ? ctx.now : null],
  );
  touch(ctx, playerId);
}

export async function setStatus(
  ctx: Ctx,
  playerId: string,
  kind: StatusKind,
  opts: { minutes?: number; untilChapterEnd?: boolean; source?: unknown } = {},
) {
  const active = await q<{ kind: StatusKind }>(
    ctx.tx,
    "SELECT kind FROM player_statuses WHERE player_id = $1 AND ended_at IS NULL",
    [playerId],
  );
  const kinds = new Set(active.map((s) => s.kind));
  if (kind === "arrested" && kinds.has("immune")) {
    ctx.report.warnings.push("Ce citoyen bénéficie d'une immunité post-détention.");
    return false;
  }
  if (kinds.has(kind)) await endStatus(ctx, playerId, kind, { runOnEnd: false });
  const defaults: Partial<Record<StatusKind, number>> = {
    ko: ctx.settings.ko_minutes,
    arrested: ctx.settings.arrest_minutes,
    immune: ctx.settings.immunity_minutes,
  };
  const minutes = opts.minutes ?? defaults[kind];
  const expiresAt = minutes ? new Date(ctx.now.getTime() + minutes * 60_000) : null;
  const onEnd: Effect[] =
    kind === "arrested" ? [{ type: "statut", statut: "immune", minutes: ctx.settings.immunity_minutes }] : [];
  await ctx.tx.query(
    `INSERT INTO player_statuses (player_id, kind, started_at, expires_at, until_chapter_end, source, on_end)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [playerId, kind, ctx.now, expiresAt, opts.untilChapterEnd ?? false, JSON.stringify(opts.source ?? {}), JSON.stringify(onEnd)],
  );
  const labels: Record<StatusKind, string> = {
    ko: "Vous êtes inconscient.",
    arrested: "Vous êtes placé en détention préventive.",
    surveilled: "",
    vote_suspended: "Votre droit de vote est suspendu.",
    access_suspended: "Un de vos accès est suspendu.",
    immune: "",
    paperwork: "Un formulaire vous attend au Bureau des Formalités.",
  };
  // La surveillance est secrète, l'immunité silencieuse.
  if (labels[kind]) await notify(ctx, playerId, { kind: "status", title: labels[kind], level: "fullscreen", ref: kind });
  touch(ctx, playerId);
  invalidateAll(ctx); // les statuts publics (arrêté) sont visibles dans les fiches contact
  return true;
}

export async function endStatus(ctx: Ctx, playerId: string, kind: StatusKind, opts: { runOnEnd?: boolean } = {}) {
  const ended = await q<{ on_end: unknown }>(
    ctx.tx,
    `UPDATE player_statuses SET ended_at = $3 WHERE player_id = $1 AND kind = $2 AND ended_at IS NULL RETURNING on_end`,
    [playerId, kind, ctx.now],
  );
  if (!ended.length) return;
  touch(ctx, playerId);
  invalidateAll(ctx);
  if (opts.runOnEnd !== false) {
    for (const row of ended) {
      const effects = effectListSchema.parse(row.on_end ?? []);
      if (effects.length) await applyEffects(ctx, effects, playerId, { reason: `fin du statut ${kind}` });
    }
    if (kind === "arrested") await notify(ctx, playerId, { kind: "status", title: "Vous êtes libéré. Le Ministère vous remercie de votre patience." });
    if (kind === "ko") await notify(ctx, playerId, { kind: "status", title: "Vous reprenez vos esprits." });
  }
}

export async function changeInfluence(ctx: Ctx, factionId: string, delta: number, scope: "officielle" | "reelle" | "les_deux", reason: string) {
  const f = await one<{ key: string; name: string; thresholds: any[]; influence_official: number; influence_real: number }>(
    ctx.tx,
    `SELECT f.key, f.name, f.thresholds, s.influence_official, s.influence_real
     FROM factions f JOIN faction_state s ON s.faction_id = f.id WHERE f.id = $1`,
    [factionId],
  );
  const cap = ctx.settings.influence_soft_cap;
  const adjust = (current: number) => {
    // Rendement décroissant au-delà du plafond souple (02 § 2.3).
    const d = delta > 0 && current >= cap ? Math.ceil(delta / 2) : delta;
    return Math.max(0, Math.min(100, current + d));
  };
  const official = scope === "reelle" ? f.influence_official : adjust(f.influence_official);
  const real = scope === "officielle" ? f.influence_real : adjust(f.influence_real);
  await ctx.tx.query(
    "UPDATE faction_state SET influence_official = $2, influence_real = $3, updated_at = now() WHERE faction_id = $1",
    [factionId, official, real],
  );
  await ctx.tx.query(
    "INSERT INTO faction_influence_history (faction_id, official, real, reason) VALUES ($1,$2,$3,$4)",
    [factionId, official, real, reason],
  );
  invalidateAll(ctx);
  ctx.events.push({ type: "tv", gameId: ctx.gameId, scene: { kind: "influence" } });
  // Seuils narratifs, évalués sur l'influence réelle.
  for (const t of f.thresholds ?? []) {
    const crossedUp = t.sens === "haut" && f.influence_real < t.valeur && real >= t.valeur;
    const crossedDown = t.sens === "bas" && f.influence_real > t.valeur && real <= t.valeur;
    if (crossedUp || crossedDown) {
      await log(ctx, `Seuil d'influence franchi : ${f.name} ${t.sens === "haut" ? "≥" : "≤"} ${t.valeur}`);
      await applyEffects(ctx, effectListSchema.parse(t.effets ?? []), null, { reason: `seuil ${f.key}` });
    }
  }
}

export async function changeIcc(ctx: Ctx, playerId: string, delta: number) {
  const row = await one<{ icc: number }>(
    ctx.tx,
    "UPDATE players SET icc = GREATEST(1, LEAST(5, icc + $2)) WHERE id = $1 RETURNING icc",
    [playerId, delta],
  );
  touch(ctx, playerId);
  const suspended = await maybe(
    ctx.tx,
    "SELECT 1 FROM player_statuses WHERE player_id = $1 AND kind = 'vote_suspended' AND ended_at IS NULL",
    [playerId],
  );
  // ICC ≤ 2 : droit de vote suspendu jusqu'à régularisation (02 § 3).
  if (row.icc <= 2 && !suspended) await setStatus(ctx, playerId, "vote_suspended");
  if (row.icc >= 3 && suspended) await endStatus(ctx, playerId, "vote_suspended");
}

export async function setFlag(ctx: Ctx, key: string, value: unknown) {
  await ctx.tx.query(
    `INSERT INTO world_flags (game_id, key, value, initial) VALUES ($1,$2,$3,'null'::jsonb)
     ON CONFLICT (game_id, key) DO UPDATE SET value = $3, updated_at = now()`,
    [ctx.gameId, key, JSON.stringify(value ?? null)],
  );
  // Un drapeau peut valider des étapes de n'importe quel joueur.
  for (const id of await allPlayerIds(ctx)) ctx.touched.add(id);
}

export async function sendBroadcast(
  ctx: Ctx,
  b: { kind: string; sender: string; title: string; body: string; fullscreen: boolean; templateId?: string | null },
  recipients: string[],
  audience: unknown,
) {
  await ctx.tx.query(
    `INSERT INTO broadcasts (game_id, template_id, kind, sender, title, body, fullscreen, audience, sent_by, target_count)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      ctx.gameId,
      b.templateId ?? null,
      b.kind,
      b.sender,
      b.title,
      b.body,
      b.fullscreen,
      JSON.stringify(audience ?? "tous"),
      ctx.actor.kind === "staff" ? ctx.actor.id : null,
      recipients.length,
    ],
  );
  for (const pid of recipients) {
    await notify(ctx, pid, {
      kind: "broadcast",
      title: b.title,
      body: b.body,
      level: b.fullscreen ? "fullscreen" : "strong",
      sender: b.sender,
      theme: b.kind as any,
    });
  }
  ctx.events.push({ type: "tv", gameId: ctx.gameId, scene: { kind: "broadcast", broadcast: b } });
}

/* ------------------------------------------------------------------ */
/* Application d'une liste d'effets                                    */
/* ------------------------------------------------------------------ */

export interface ApplyOptions {
  reason: string;
}

export async function applyEffects(ctx: Ctx, effects: Effect[], trigger: string | null, opts: ApplyOptions) {
  if (ctx.depth >= ctx.settings.max_cascade_depth) {
    await log(ctx, `⚠ Profondeur de cascade maximale atteinte (${opts.reason}) : effets ignorés`);
    return;
  }
  ctx.depth++;
  try {
    for (const effect of effects) await applyEffect(ctx, effect, trigger, opts);
  } finally {
    ctx.depth--;
  }
}

async function applyEffect(ctx: Ctx, e: Effect, trigger: string | null, opts: ApplyOptions) {
  switch (e.type) {
    case "donner_indice": {
      const clueId = await idOf(ctx, "clues", e.indice);
      for (const pid of await resolveTargets(ctx, e.a, trigger)) await grantClue(ctx, pid, clueId, "effect", opts.reason);
      return;
    }
    case "donner_objet": {
      const instanceId = await idOf(ctx, "item_instances", e.objet);
      const targets = await resolveTargets(ctx, e.a, trigger);
      if (targets.length > 1) throw new GameError("OBJET_UNIQUE", "Un exemplaire d'objet n'a qu'un détenteur.", 500);
      if (targets[0]) await giveItem(ctx, instanceId, targets[0], opts.reason);
      return;
    }
    case "retirer_objet": {
      const instanceId = await idOf(ctx, "item_instances", e.objet);
      await giveItem(ctx, instanceId, null, opts.reason);
      return;
    }
    case "connaissance": {
      const charId = await idOf(ctx, "characters", e.personnage);
      const factionIds = await Promise.all((e.factions ?? []).map((k) => idOf(ctx, "factions", k)));
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        await raiseKnowledge(ctx, pid, charId, e.niveau, e.champs ?? [], factionIds);
      }
      return;
    }
    case "reveler_relation": {
      const relId = await idOf(ctx, "relationships", e.relation);
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        const ins = await q(
          ctx.tx,
          `INSERT INTO player_relationship_discoveries (player_id, relationship_id, source) VALUES ($1,$2,$3)
           ON CONFLICT DO NOTHING RETURNING player_id`,
          [pid, relId, opts.reason],
        );
        if (ins.length) {
          touch(ctx, pid);
          // Les deux extrémités d'une relation découverte sont au moins « aperçues ».
          const rel = await one<{ from_char: string; to_char: string }>(
            ctx.tx,
            "SELECT from_char, to_char FROM relationships WHERE id = $1",
            [relId],
          );
          await raiseKnowledge(ctx, pid, rel.from_char, "glimpsed");
          await raiseKnowledge(ctx, pid, rel.to_char, "glimpsed");
          await notify(ctx, pid, { kind: "relation", title: "Nouvelle connexion découverte", ref: relId });
        }
      }
      return;
    }
    case "etape_mission": {
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        await completeStepForPlayer(ctx, pid, e.mission, e.etape, e.statut);
      }
      return;
    }
    case "ajouter_mission": {
      const questId = await idOf(ctx, "quests", e.mission);
      for (const pid of await resolveTargets(ctx, e.a, trigger)) await addQuestFor(ctx, questId, { playerId: pid });
      return;
    }
    case "influence": {
      const factionId = await idOf(ctx, "factions", e.faction);
      await changeInfluence(ctx, factionId, e.delta, e.portee, opts.reason);
      return;
    }
    case "icc": {
      for (const pid of await resolveTargets(ctx, e.a, trigger)) await changeIcc(ctx, pid, e.delta);
      return;
    }
    case "statut": {
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        if (e.lever) await endStatus(ctx, pid, e.statut);
        else await setStatus(ctx, pid, e.statut, { minutes: e.minutes, untilChapterEnd: e.fin_de_chapitre });
      }
      return;
    }
    case "drapeau": {
      let value = e.valeur;
      if (e.increment !== undefined) {
        const cur = await maybe<{ value: unknown }>(ctx.tx, "SELECT value FROM world_flags WHERE game_id = $1 AND key = $2", [
          ctx.gameId,
          e.cle,
        ]);
        value = (typeof cur?.value === "number" ? cur.value : 0) + e.increment;
      }
      await setFlag(ctx, e.cle, value === undefined ? true : value);
      return;
    }
    case "diffusion": {
      let tpl: { id: string; kind: string; sender: string; title: string; body: string; fullscreen: boolean } | null = null;
      if (e.modele) {
        tpl = await one(ctx.tx, "SELECT id, kind, sender, title, body, fullscreen FROM broadcast_templates WHERE game_id = $1 AND key = $2", [
          ctx.gameId,
          e.modele,
        ]);
      }
      const b = {
        kind: e.genre ?? tpl?.kind ?? "official",
        sender: e.emetteur ?? tpl?.sender ?? "Cabinet du Gouverneur",
        title: e.titre ?? tpl?.title ?? "",
        body: e.texte ?? tpl?.body ?? "",
        fullscreen: e.plein_ecran ?? tpl?.fullscreen ?? false,
        templateId: tpl?.id ?? null,
      };
      // Par défaut, une diffusion s'adresse à toute la cité.
      const recipients = await resolveTargets(ctx, e.a ?? "tous", trigger);
      await sendBroadcast(ctx, b, recipients, e.a ?? "tous");
      return;
    }
    case "message_prive": {
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        await notify(ctx, pid, {
          kind: "message",
          title: e.titre ?? `Message de ${e.emetteur}`,
          body: e.texte,
          level: "strong",
          sender: e.emetteur,
          theme: "private",
        });
      }
      return;
    }
    case "activer_code":
    case "desactiver_code": {
      await ctx.tx.query("UPDATE codes SET active = $3 WHERE game_id = $1 AND key = $2", [
        ctx.gameId,
        e.code,
        e.type === "activer_code",
      ]);
      return;
    }
    case "interface_reseau": {
      for (const pid of await resolveTargets(ctx, e.a, trigger)) {
        await ctx.tx.query("UPDATE players SET theme = $2 WHERE id = $1", [pid, e.actif ? "network" : "official"]);
        if (e.actif) {
          await notify(ctx, pid, {
            kind: "hack",
            title: "> signal intercepté",
            body: "> connexion au RÉSEAU… bienvenue, camarade.",
            level: "fullscreen",
            sender: "Le Réseau",
            theme: "pirate",
          });
        }
        touch(ctx, pid);
      }
      return;
    }
    case "argent": {
      const { changeMoney } = await import("./politics");
      for (const pid of await resolveTargets(ctx, e.a, trigger)) await changeMoney(ctx, pid, e.delta, e.motif ?? opts.reason, "effect");
      return;
    }
    case "reputation": {
      const { changeReputation } = await import("./politics");
      for (const pid of await resolveTargets(ctx, e.a, trigger)) await changeReputation(ctx, pid, e.delta, opts.reason);
      return;
    }
    case "ouvrir_vote": {
      await openVote(ctx, await idOf(ctx, "votes", e.vote));
      return;
    }
  }
}

