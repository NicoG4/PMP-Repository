import { CODE_ALPHABET, CODE_LENGTH, type Condition, type Effect, type Scenario } from "@nova/shared";
import type { ScenarioIssue } from "./load";

/** Effets qui s'appliquent à des joueurs (paramètre `a`). */
const TARGETED = new Set([
  "donner_indice",
  "donner_objet",
  "connaissance",
  "reveler_relation",
  "etape_mission",
  "ajouter_mission",
  "icc",
  "statut",
  "diffusion",
  "message_prive",
  "interface_reseau",
]);

/**
 * Validation sémantique d'un scénario (05 § 6) : références, unicité, règles de contenu,
 * accessibilité des fragments de vérité.
 */
export function validateScenario(s: Scenario): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });

  const keys = {
    chapters: new Set(s.chapters.map((c) => c.key)),
    factions: new Set(s.factions.map((f) => f.key)),
    characters: new Set(s.characters.map((c) => c.key)),
    relationships: new Set(s.relationships.map((r) => r.key)),
    items: new Set<string>(),
    clues: new Set(s.clues.map((c) => c.key)),
    quests: new Set(s.quests.map((q) => q.key)),
    codes: new Set(s.codes.map((c) => c.key)),
    votes: new Set(s.votes.map((v) => v.key)),
    broadcasts: new Set(s.broadcasts.map((b) => b.key)),
  };
  const instanceKeys: string[] = [];
  for (const item of s.items) {
    keys.items.add(item.key); // une clé de modèle est utilisable dans possede_objet
    for (const ex of item.exemplaires ?? [{ key: item.key }]) instanceKeys.push(ex.key);
  }
  const instances = new Set(instanceKeys);
  const camps = new Set(s.factions.filter((f) => f.camp).map((f) => f.key));

  // Unicité
  const dup = (section: string, list: string[]) => {
    const seen = new Set<string>();
    for (const k of list) {
      if (seen.has(k)) err(section, `clé en double : ${k}`);
      seen.add(k);
    }
  };
  dup("chapters", s.chapters.map((c) => c.key));
  dup("factions", s.factions.map((f) => f.key));
  dup("characters", s.characters.map((c) => c.key));
  dup("characters (numéros)", s.characters.map((c) => c.citizen_number));
  dup("relationships", s.relationships.map((r) => r.key));
  dup("items", [...s.items.map((i) => i.key), ...instanceKeys.filter((k) => !s.items.some((i) => i.key === k))]);
  dup("clues", s.clues.map((c) => c.key));
  dup("deductions", s.deductions.map((d) => d.key));
  dup("quests", s.quests.map((q) => q.key));
  dup("codes", s.codes.map((c) => c.key));
  dup("codes (valeurs)", s.codes.filter((c) => c.code).map((c) => c.code!));
  dup("votes", s.votes.map((v) => v.key));
  dup("broadcasts", s.broadcasts.map((b) => b.key));

  const ref = (where: string, set: Set<string>, key: string | undefined, what: string) => {
    if (key !== undefined && !set.has(key)) err(where, `${what} inconnu(e) : ${key}`);
  };

  const checkCond = (where: string, c: Condition | undefined) => {
    if (!c) return;
    if ("all" in c) return c.all.forEach((x, i) => checkCond(`${where}.all[${i}]`, x));
    if ("any" in c) return c.any.forEach((x, i) => checkCond(`${where}.any[${i}]`, x));
    if ("not" in c) return checkCond(`${where}.not`, c.not);
    if ("faction_est" in c) ref(where, keys.factions, c.faction_est, "faction");
    if ("faction_secrete_est" in c) ref(where, keys.factions, c.faction_secrete_est, "faction");
    if ("possede_indice" in c) ref(where, keys.clues, c.possede_indice, "indice");
    if ("possede_objet" in c) {
      if (!keys.items.has(c.possede_objet) && !instances.has(c.possede_objet)) err(where, `objet inconnu : ${c.possede_objet}`);
    }
    if ("est_personnage" in c) ref(where, keys.characters, c.est_personnage, "personnage");
    if ("influence_min" in c) ref(where, keys.factions, c.influence_min.faction, "faction");
    if ("camp_est" in c) ref(where, camps, c.camp_est, "camp");
    if ("camp_gagnant" in c) ref(where, camps, c.camp_gagnant, "camp");
    if ("vote_gagnant" in c) {
      const v = s.votes.find((x) => x.key === c.vote_gagnant.vote);
      if (!v) err(where, `vote inconnu : ${c.vote_gagnant.vote}`);
      else if (!v.options.some((o) => o.key === c.vote_gagnant.option)) err(where, `option inconnue : ${c.vote_gagnant.option}`);
    }
    if ("chapitre_min" in c && c.chapitre_min >= s.chapters.length) warn(where, `chapitre ${c.chapitre_min} inexistant`);
  };

  const checkTarget = (where: string, a: any) => {
    if (!a || typeof a === "string") return;
    if ("personnages" in a) a.personnages.forEach((k: string) => ref(where, keys.characters, k, "personnage"));
    if ("faction" in a) ref(where, keys.factions, a.faction, "faction");
  };

  const checkEffects = (where: string, effects: Effect[], hasTriggerPlayer: boolean) => {
    effects.forEach((e, i) => {
      const w = `${where}[${i}] ${e.type}`;
      if (TARGETED.has(e.type)) {
        const a = (e as { a?: unknown }).a;
        checkTarget(w, a);
        if (!hasTriggerPlayer && (a === undefined || a === "declencheur") && e.type !== "diffusion") {
          err(w, "aucun joueur déclencheur dans ce contexte : précisez la cible « a »");
        }
      }
      switch (e.type) {
        case "donner_indice":
          return ref(w, keys.clues, e.indice, "indice");
        case "donner_objet":
        case "retirer_objet":
          return ref(w, instances, e.objet, "exemplaire d'objet");
        case "connaissance":
          ref(w, keys.characters, e.personnage, "personnage");
          (e.factions ?? []).forEach((f) => ref(w, keys.factions, f, "faction"));
          for (const champ of e.champs ?? []) {
            const ch = s.characters.find((c) => c.key === e.personnage);
            if (ch && !ch.dossier.some((d) => d.cle === champ)) err(w, `champ de dossier inconnu : ${champ}`);
          }
          return;
        case "reveler_relation":
          return ref(w, keys.relationships, e.relation, "relation");
        case "etape_mission": {
          const q = s.quests.find((x) => x.key === e.mission);
          if (!q) return err(w, `mission inconnue : ${e.mission}`);
          if (!q.steps.some((st) => st.key === e.etape)) err(w, `étape inconnue : ${e.etape}`);
          return;
        }
        case "ajouter_mission":
          return ref(w, keys.quests, e.mission, "mission");
        case "influence":
          return ref(w, keys.factions, e.faction, "faction");
        case "diffusion":
          if (e.modele) ref(w, keys.broadcasts, e.modele, "modèle de diffusion");
          else if (!e.titre) err(w, "titre ou modèle requis");
          return;
        case "activer_code":
        case "desactiver_code":
          return ref(w, keys.codes, e.code, "code");
        case "ouvrir_vote":
          return ref(w, keys.votes, e.vote, "vote");
      }
    });
  };

  // Chapitres et fins
  s.chapters.forEach((c) => checkEffects(`chapters.${c.key}.on_enter`, c.on_enter, false));
  s.endings.forEach((e) => checkCond(`endings.${e.key}`, e.condition));
  if (!s.endings.some((e) => !e.condition)) err("endings", "aucune fin par défaut (sans condition)");

  // Factions
  s.factions.forEach((f) => f.thresholds.forEach((t, i) => checkEffects(`factions.${f.key}.thresholds[${i}]`, t.effets, false)));

  // Camps (CAMP-01)
  if (s.settings.order_camp) ref("settings.order_camp", camps, s.settings.order_camp, "camp");
  for (const c of s.characters) {
    const n = c.factions.filter((f) => camps.has(f.faction)).length;
    if (n > 1) err(`characters.${c.key}`, "un personnage appartient à un seul camp au plus");
  }

  // Personnages
  for (const c of s.characters) {
    c.factions.forEach((f) => ref(`characters.${c.key}`, keys.factions, f.faction, "faction"));
    c.secrets.forEach((sec) => ref(`characters.${c.key}.secrets`, keys.chapters, sec.chapitre, "chapitre"));
    c.epilogues.forEach((ep, i) => checkCond(`characters.${c.key}.epilogues[${i}]`, ep.condition));
    if (c.epilogues.length && c.epilogues.every((e) => e.condition)) {
      warn(`characters.${c.key}.epilogues`, "aucun épilogue par défaut");
    }
  }
  s.relationships.forEach((r) => {
    ref(`relationships.${r.key}`, keys.characters, r.de, "personnage");
    ref(`relationships.${r.key}`, keys.characters, r.vers, "personnage");
  });

  // Objets
  for (const item of s.items) {
    for (const ex of item.exemplaires ?? [{ key: item.key, detenteur: item.detenteur }]) {
      ref(`items.${item.key}`, keys.characters, ex.detenteur, "détenteur");
    }
  }

  // Indices et déductions
  for (const c of s.clues) {
    c.related.forEach((k) => ref(`clues.${c.key}.related`, keys.characters, k, "personnage"));
    c.initial.forEach((k) => ref(`clues.${c.key}.initial`, keys.characters, k, "personnage"));
    checkEffects(`clues.${c.key}.reveals`, c.reveals, true);
    if (c.kind === "fragment" && !c.fragment_index) err(`clues.${c.key}`, "un fragment doit avoir un fragment_index");
  }
  for (const d of s.deductions) {
    d.inputs.forEach((k) => ref(`deductions.${d.key}.inputs`, keys.clues, k, "indice"));
    ref(`deductions.${d.key}.result`, keys.clues, d.result, "indice");
    checkCond(`deductions.${d.key}.condition`, d.condition);
    checkEffects(`deductions.${d.key}.extra_effects`, d.extra_effects, true);
  }

  // Quêtes
  for (const q of s.quests) {
    const w = `quests.${q.key}`;
    if ("personnages" in q.assign) q.assign.personnages.forEach((k) => ref(w, keys.characters, k, "personnage"));
    if ("faction" in q.assign) ref(w, keys.factions, q.assign.faction, "faction");
    if (q.from_chapter >= s.chapters.length) err(w, `from_chapter ${q.from_chapter} inexistant`);
    dup(`${w}.steps`, q.steps.map((st) => st.key));
    checkEffects(`${w}.on_complete`, q.on_complete, true);
    checkEffects(`${w}.on_fail`, q.on_fail, true);
    for (const st of q.steps) {
      const ws = `${w}.steps.${st.key}`;
      checkEffects(`${ws}.on_done`, st.on_done, true);
      const p = st.params;
      if (st.validation === "auto_code") {
        if (!p.code) err(ws, "auto_code : params.code requis");
        else ref(ws, keys.codes, p.code, "code");
      }
      if (st.validation === "auto_possession") {
        if (!p.indice && !p.objet) err(ws, "auto_possession : params.indice ou params.objet requis");
        if (p.indice) ref(ws, keys.clues, p.indice, "indice");
        if (p.objet && !keys.items.has(p.objet) && !instances.has(p.objet)) err(ws, `objet inconnu : ${p.objet}`);
      }
      if (st.validation === "auto_counter" && !p.compteur) err(ws, "auto_counter : params.compteur requis");
      if (p.personnage) ref(ws, keys.characters, p.personnage, "personnage");
      if (st.validation === "auto_flag" && !p.cle) err(ws, "auto_flag : params.cle requis");
    }
  }

  // Codes
  const alphabet = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
  for (const c of s.codes) {
    const w = `codes.${c.key}`;
    if (c.code && !alphabet.test(c.code)) err(w, `code « ${c.code} » : 6 symboles parmi ${CODE_ALPHABET}`);
    if (c.target === "item") {
      if (!c.item) err(w, "target item : clé d'exemplaire « item » requise");
      else ref(w, instances, c.item, "exemplaire d'objet");
    }
    if (c.possession === "transfer" && c.target !== "item") err(w, "possession transfer réservée aux objets");
    if (c.scope === "global" && !c.max) warn(w, "portée globale sans max : activations illimitées");
    checkCond(`${w}.condition`, c.condition);
    checkEffects(`${w}.effects`, c.effects, true);
    checkEffects(`${w}.failure_effects`, c.failure_effects, true);
    c.variants.forEach((v, i) => {
      checkCond(`${w}.variants[${i}].when`, v.when);
      checkEffects(`${w}.variants[${i}].effects`, v.effects, true);
    });
    if (c.failure_effects.length === 0 && c.condition && !c.failure_flavor) {
      warn(w, "échec sans texte : donnez une piste vers une personne (failure_flavor)");
    }
  }

  // Votes
  for (const v of s.votes) {
    dup(`votes.${v.key}.options`, v.options.map((o) => o.key));
    if ("factions" in v.electorate) v.electorate.factions.forEach((f) => ref(`votes.${v.key}`, keys.factions, f, "faction"));
    if ("personnages" in v.electorate) v.electorate.personnages.forEach((k) => ref(`votes.${v.key}`, keys.characters, k, "personnage"));
    v.options.forEach((o) => {
      ref(`votes.${v.key}.${o.key}`, keys.characters, o.character, "personnage");
      checkEffects(`votes.${v.key}.${o.key}.consequences`, o.consequences, false);
    });
    if (v.tie_rule === "default_option" && !v.options.some((o) => o.default)) {
      err(`votes.${v.key}`, "tie_rule default_option sans option par défaut");
    }
  }

  // Fragments : au moins deux chemins d'obtention (règle de conception 02 § 6.2).
  for (const frag of s.clues.filter((c) => c.kind === "fragment")) {
    const paths = countPaths(s, frag.key);
    if (paths === 0) err(`clues.${frag.key}`, "fragment inaccessible : aucun chemin d'obtention");
    else if (paths < 2) warn(`clues.${frag.key}`, `fragment à chemin unique (${paths}) : prévoir un second chemin`);
  }

  // Règles de contenu par niveau (02 § 1.1).
  for (const c of s.characters.filter((c) => c.tier === "citizen")) {
    const start = s.clues.filter((cl) => cl.initial.includes(c.key)).length +
      s.items.flatMap((i) => i.exemplaires ?? [{ key: i.key, detenteur: i.detenteur }]).filter((ex) => ex.detenteur === c.key).length +
      c.objectives.length;
    if (start > 3) warn(`characters.${c.key}`, `citoyen avec ${start} éléments de départ (3 maximum conseillés)`);
  }

  return issues;
}

/** Nombre de façons distinctes d'obtenir un indice (déductions, codes, effets). */
function countPaths(s: Scenario, clueKey: string): number {
  let n = s.deductions.filter((d) => d.result === clueKey).length;
  const gives = (effects: Effect[]) => effects.some((e) => e.type === "donner_indice" && e.indice === clueKey);
  for (const c of s.codes) {
    if (gives(c.effects) || gives(c.failure_effects) || c.variants.some((v) => gives(v.effects))) n++;
  }
  for (const c of s.chapters) if (gives(c.on_enter)) n++;
  for (const q of s.quests) {
    if (gives(q.on_complete)) n++;
    for (const st of q.steps) if (gives(st.on_done)) n++;
  }
  for (const v of s.votes) for (const o of v.options) if (gives(o.consequences)) n++;
  for (const c of s.clues) if (gives(c.reveals)) n++;
  if (s.clues.find((c) => c.key === clueKey)?.initial.length) n++;
  return n;
}
