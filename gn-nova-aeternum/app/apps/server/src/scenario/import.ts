import type { Scenario } from "@nova/shared";
import { one, q, withTx, type Pool, type Tx } from "../db/db";
import { randomCode, randomToken, sha256 } from "../lib/crypto";
import { GameError } from "../lib/errors";

/**
 * Crée une partie à partir d'un scénario validé. Les codes non imposés sont générés.
 * Renvoie l'identifiant de la partie (état « draft » tant que les joueurs ne sont pas inscrits).
 */
export async function importScenario(pool: Pool, s: Scenario, gameName: string): Promise<string> {
  return withTx(pool, async (tx) => {
    const game = await one<{ id: string }>(
      tx,
      `INSERT INTO games (name, scenario_key, scenario_version, status, settings, tv_token_hash)
       VALUES ($1,$2,$3,'draft',$4,$5) RETURNING id`,
      [gameName, s.meta.key, s.meta.version, JSON.stringify(s.settings), null],
    );
    const g = game.id;
    const ids = {
      factions: new Map<string, string>(),
      characters: new Map<string, string>(),
      clues: new Map<string, string>(),
      instances: new Map<string, string>(),
    };

    for (const [i, c] of s.chapters.entries()) {
      await tx.query("INSERT INTO chapters (game_id, key, ordinal, title, on_enter) VALUES ($1,$2,$3,$4,$5)", [
        g,
        c.key,
        i,
        c.title,
        JSON.stringify(c.on_enter),
      ]);
    }
    for (const [key, value] of Object.entries(s.flags)) {
      await tx.query("INSERT INTO world_flags (game_id, key, value, initial) VALUES ($1,$2,$3,$3)", [g, key, JSON.stringify(value)]);
    }
    for (const [i, e] of s.endings.entries()) {
      await tx.query("INSERT INTO endings (game_id, key, ordinal, title, body, condition) VALUES ($1,$2,$3,$4,$5,$6)", [
        g,
        e.key,
        i,
        e.title,
        e.body,
        JSON.stringify(e.condition ?? {}),
      ]);
    }
    for (const f of s.factions) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO factions (game_id, key, name, motto, color, is_hidden, is_neutral, recruit_quota_per_chapter, thresholds,
           is_camp, objective)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [
          g,
          f.key,
          f.name,
          f.motto ?? null,
          f.color ?? null,
          f.hidden,
          f.neutral,
          f.recruit_quota,
          JSON.stringify(f.thresholds),
          f.camp,
          f.objectif ?? null,
        ],
      );
      ids.factions.set(f.key, row.id);
      await tx.query(
        "INSERT INTO faction_state (faction_id, influence_official, influence_real, initial_influence) VALUES ($1,$2,$2,$2)",
        [row.id, f.influence],
      );
    }
    for (const c of s.characters) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO characters (game_id, key, tier, public_name, public_role, public_description, citizen_number,
           private_brief, secrets, objectives, initial_icc, is_npc, initial_reputation, initial_money, capabilities)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
        [
          g,
          c.key,
          c.tier,
          c.public_name,
          c.public_role,
          c.public_description ?? null,
          c.citizen_number,
          c.private_brief ?? null,
          JSON.stringify(c.secrets),
          JSON.stringify(c.objectives),
          c.icc,
          c.npc,
          c.reputation ?? s.settings.reputation_by_tier[c.tier],
          c.argent ?? s.settings.money_by_tier[c.tier],
          c.capacites,
        ],
      );
      ids.characters.set(c.key, row.id);
      for (const f of c.factions) {
        await tx.query("INSERT INTO character_factions (character_id, faction_id, visibility, is_leader) VALUES ($1,$2,$3,$4)", [
          row.id,
          ids.factions.get(f.faction),
          f.visibilite,
          f.chef,
        ]);
      }
      for (const [i, d] of c.dossier.entries()) {
        await tx.query(
          "INSERT INTO character_dossier_fields (character_id, key, label, value, ordinal) VALUES ($1,$2,$3,$4,$5)",
          [row.id, d.cle, d.label, d.valeur, i],
        );
      }
      for (const [i, e] of c.epilogues.entries()) {
        await tx.query("INSERT INTO epilogues (game_id, character_id, ordinal, condition, body) VALUES ($1,$2,$3,$4,$5)", [
          g,
          row.id,
          i,
          JSON.stringify(e.condition ?? {}),
          e.texte,
        ]);
      }
    }
    for (const r of s.relationships) {
      await tx.query(
        "INSERT INTO relationships (game_id, key, from_char, to_char, label, is_secret) VALUES ($1,$2,$3,$4,$5,$6)",
        [g, r.key, ids.characters.get(r.de), ids.characters.get(r.vers), r.label, r.secret],
      );
    }
    for (const item of s.items) {
      const tpl = await one<{ id: string }>(
        tx,
        `INSERT INTO item_templates (game_id, key, name, category, description, is_physical, is_faction_resource)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [g, item.key, item.name, item.category, item.description ?? null, item.physical, item.faction_resource],
      );
      const exemplaires = item.exemplaires ?? [{ key: item.key, detenteur: item.detenteur, lieu: item.lieu, label: undefined }];
      for (const ex of exemplaires) {
        const inst = await one<{ id: string }>(
          tx,
          `INSERT INTO item_instances (game_id, template_id, key, label, initial_holder_char, initial_location, location_note)
           VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING id`,
          [g, tpl.id, ex.key, ex.label ?? null, ex.detenteur ? ids.characters.get(ex.detenteur) : null, ex.lieu ?? null],
        );
        ids.instances.set(ex.key, inst.id);
      }
    }
    for (const c of s.clues) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO clues (game_id, key, kind, title, body, reliability, transferable, protected, fragment_index,
           related_chars, reveals, min_chapter, initial_chars)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
        [
          g,
          c.key,
          c.kind,
          c.title,
          c.body,
          c.reliability,
          c.transferable,
          c.protected,
          c.fragment_index ?? null,
          c.related.map((k) => ids.characters.get(k)),
          JSON.stringify(c.reveals),
          c.min_chapter ?? null,
          c.initial.map((k) => ids.characters.get(k)),
        ],
      );
      ids.clues.set(c.key, row.id);
    }
    for (const d of s.deductions) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO deductions (game_id, key, result_clue_id, condition, extra_effects) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [g, d.key, ids.clues.get(d.result), JSON.stringify(d.condition ?? {}), JSON.stringify(d.extra_effects)],
      );
      for (const input of d.inputs) {
        await tx.query("INSERT INTO deduction_inputs (deduction_id, clue_id) VALUES ($1,$2)", [row.id, ids.clues.get(input)]);
      }
    }
    for (const qd of s.quests) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO quests (game_id, key, kind, title, summary, faction_id, assign_to, from_chapter, on_complete, on_fail)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          g,
          qd.key,
          qd.kind,
          qd.title,
          qd.summary ?? null,
          qd.faction ? ids.factions.get(qd.faction) : null,
          JSON.stringify(qd.assign),
          qd.from_chapter,
          JSON.stringify(qd.on_complete),
          JSON.stringify(qd.on_fail),
        ],
      );
      for (const [i, st] of qd.steps.entries()) {
        await tx.query(
          `INSERT INTO quest_steps (quest_id, key, ordinal, title, hint, hidden_until_previous, validation, validation_params,
             optional, on_done) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [row.id, st.key, i, st.title, st.hint ?? null, st.hidden, st.validation, JSON.stringify(st.params), st.optional, JSON.stringify(st.on_done)],
        );
      }
    }
    const usedCodes = new Set(s.codes.filter((c) => c.code).map((c) => c.code!));
    for (const c of s.codes) {
      let code = c.code;
      while (!code || (!c.code && usedCodes.has(code))) code = randomCode();
      usedCodes.add(code);
      await tx.query(
        `INSERT INTO codes (game_id, key, title, code, target, item_instance_id, place_label, scope, max_activations,
           possession, active, initial_active, usable_when_restrained, condition, effects_success, effects_failure,
           flavor_success, flavor_failure, variants)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [
          g,
          c.key,
          c.title,
          code,
          c.target,
          c.item ? ids.instances.get(c.item) : null,
          c.place ?? null,
          c.scope,
          c.max ?? null,
          c.possession,
          c.active,
          c.restrained_ok,
          JSON.stringify(c.condition ?? {}),
          JSON.stringify(c.effects),
          JSON.stringify(c.failure_effects),
          c.flavor ?? null,
          c.failure_flavor ?? null,
          JSON.stringify(c.variants),
        ],
      );
    }
    for (const v of s.votes) {
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO votes (game_id, key, kind, question, description, electorate, faction_id, duration_sec, tie_rule)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [
          g,
          v.key,
          v.kind,
          v.question,
          v.description ?? null,
          JSON.stringify(v.electorate),
          v.faction ? ids.factions.get(v.faction) : null,
          v.duration_sec,
          v.tie_rule,
        ],
      );
      for (const [i, o] of v.options.entries()) {
        await tx.query(
          `INSERT INTO vote_options (vote_id, ordinal, key, label, character_id, is_default, consequences)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [row.id, i, o.key, o.label, o.character ? ids.characters.get(o.character) : null, o.default, JSON.stringify(o.consequences)],
        );
      }
    }
    for (const b of s.broadcasts) {
      await tx.query(
        `INSERT INTO broadcast_templates (game_id, key, kind, sender, title, body, fullscreen) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [g, b.key, b.kind, b.sender, b.title, b.body, b.fullscreen],
      );
    }
    return g;
  });
}

export interface PlayerRegistration {
  realName: string;
  character: string;
  email?: string;
}

/** Inscrit des joueurs (un par personnage) et génère leurs codes. */
export async function registerPlayers(pool: Pool, gameId: string, regs: PlayerRegistration[]) {
  return withTx(pool, async (tx) => {
    const created: { id: string; character: string; playerCode: string; badgeCode: string }[] = [];
    for (const r of regs) {
      const ch = await q<{ id: string }>(tx, "SELECT id FROM characters WHERE game_id = $1 AND key = $2", [gameId, r.character]);
      if (!ch.length) throw new GameError("PERSONNAGE_INCONNU", `Personnage inconnu : ${r.character}`);
      const badgeCode = await uniqueCode(tx, gameId);
      const playerCode = randomCode(8);
      const row = await one<{ id: string }>(
        tx,
        `INSERT INTO players (game_id, character_id, real_name, contact_email, invitation_token_hash, player_code, badge_code, icc,
           reputation, money)
         SELECT $1, c.id, $3, $4, $5, $6, $7, c.initial_icc, c.initial_reputation, c.initial_money
         FROM characters c WHERE c.id = $2 RETURNING id`,
        // L'empreinte définitive du jeton d'invitation est calculée ensuite (elle dépend de l'identifiant).
        [gameId, ch[0].id, r.realName, r.email ?? null, sha256(randomToken()), playerCode, badgeCode],
      );
      created.push({ id: row.id, character: r.character, playerCode, badgeCode });
    }
    return created;
  });
}

/** Un code de badge ne doit entrer en collision ni avec un autre badge ni avec un code d'objet. */
async function uniqueCode(tx: Tx, gameId: string): Promise<string> {
  for (;;) {
    const code = randomCode();
    const clash = await q(
      tx,
      "SELECT 1 FROM players WHERE game_id = $1 AND badge_code = $2 UNION ALL SELECT 1 FROM codes WHERE game_id = $1 AND code = $2",
      [gameId, code],
    );
    if (!clash.length) return code;
  }
}
