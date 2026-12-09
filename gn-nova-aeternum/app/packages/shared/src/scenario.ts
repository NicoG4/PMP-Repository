import { z } from "zod";
import { conditionSchema, effectListSchema, TIERS, BROADCAST_KINDS, CAPABILITIES } from "./rules";

/**
 * Format d'un scénario (« scénario en tant que code », voir 05 § 6).
 * Les fichiers YAML d'un dossier de scénario sont fusionnés en un seul objet
 * qui doit respecter ce schéma.
 */

const key = z.string().regex(/^[a-z0-9_]+$/, "clé : minuscules, chiffres et _ uniquement");

export const chapterSchema = z
  .object({
    key,
    title: z.string(),
    on_enter: effectListSchema,
  })
  .strict();

export const endingSchema = z
  .object({
    key,
    title: z.string(),
    body: z.string(),
    condition: conditionSchema.optional(),
  })
  .strict();

export const factionSchema = z
  .object({
    key,
    name: z.string(),
    motto: z.string().optional(),
    color: z.string().optional(),
    hidden: z.boolean().default(false),
    neutral: z.boolean().default(false),
    /** CAMP-01 : un des camps qui s'affrontent pour la victoire. */
    camp: z.boolean().default(false),
    /** Objectif du camp, affiché à tous. */
    objectif: z.string().optional(),
    influence: z.number().int().min(0).max(100),
    recruit_quota: z.number().int().min(0).default(2),
    thresholds: z
      .array(
        z
          .object({
            valeur: z.number().int(),
            sens: z.enum(["haut", "bas"]),
            effets: effectListSchema,
          })
          .strict(),
      )
      .default([]),
  })
  .strict();

export const characterSchema = z
  .object({
    key,
    tier: z.enum(TIERS),
    public_name: z.string(),
    public_role: z.string(),
    public_description: z.string().optional(),
    citizen_number: z.string().regex(/^\d{4}$/),
    private_brief: z.string().optional(),
    objectives: z.array(z.string()).default([]),
    secrets: z.array(z.object({ chapitre: key, texte: z.string() }).strict()).default([]),
    icc: z.number().int().min(1).max(5).default(4),
    /** REP-01 : réputation de départ (0 à 100). Absente : valeur par défaut du niveau. */
    reputation: z.number().int().min(0).max(100).optional(),
    /** ECO-01 : argent de départ. Absent : valeur par défaut du niveau. */
    argent: z.number().int().min(0).optional(),
    capacites: z.array(z.enum(CAPABILITIES)).default([]),
    npc: z.boolean().default(false),
    factions: z
      .array(
        z
          .object({
            faction: key,
            visibilite: z.enum(["public", "secret"]).default("public"),
            chef: z.boolean().default(false),
          })
          .strict(),
      )
      .default([]),
    dossier: z
      .array(z.object({ cle: key, label: z.string(), valeur: z.string() }).strict())
      .default([]),
    epilogues: z
      .array(z.object({ condition: conditionSchema.optional(), texte: z.string() }).strict())
      .default([]),
  })
  .strict();

export const relationshipSchema = z
  .object({
    key,
    de: key,
    vers: key,
    label: z.string(),
    secret: z.boolean().default(true),
  })
  .strict();

export const ITEM_CATEGORIES = ["document", "proof", "badge", "access", "tool", "data", "mystery"] as const;

export const itemSchema = z
  .object({
    key,
    name: z.string(),
    category: z.enum(ITEM_CATEGORIES),
    description: z.string().optional(),
    image: z.string().optional(),
    physical: z.boolean().default(true),
    faction_resource: z.boolean().default(false),
    /** Exemplaires physiques. Absent : un exemplaire unique portant la clé du modèle. */
    exemplaires: z
      .array(
        z
          .object({
            key,
            label: z.string().optional(),
            detenteur: key.optional(),
            lieu: z.string().optional(),
          })
          .strict(),
      )
      .optional(),
    detenteur: key.optional(),
    lieu: z.string().optional(),
  })
  .strict();

export const CLUE_KINDS = ["clue", "document", "proof", "rumor", "fragment", "deduction"] as const;
export const RELIABILITIES = ["verified", "unverified", "doubtful"] as const;

export const clueSchema = z
  .object({
    key,
    kind: z.enum(CLUE_KINDS).default("clue"),
    title: z.string().max(40, "titre d'indice : 40 caractères maximum"),
    body: z.string().max(280, "texte d'indice : 280 caractères maximum"),
    reliability: z.enum(RELIABILITIES).default("unverified"),
    image: z.string().optional(),
    transferable: z.boolean().default(true),
    protected: z.boolean().default(false),
    fragment_index: z.number().int().min(1).optional(),
    related: z.array(key).default([]),
    reveals: effectListSchema,
    min_chapter: z.number().int().optional(),
    /** Distribué au départ à ces personnages. */
    initial: z.array(key).default([]),
  })
  .strict();

export const deductionSchema = z
  .object({
    key,
    inputs: z.array(key).min(2),
    result: key,
    condition: conditionSchema.optional(),
    extra_effects: effectListSchema,
  })
  .strict();

export const STEP_VALIDATIONS = [
  "auto_code",
  "auto_possession",
  "auto_counter",
  "auto_flag",
  "declarative",
  "gm",
] as const;

export const questStepSchema = z
  .object({
    key,
    title: z.string(),
    hint: z.string().optional(),
    hidden: z.boolean().default(true),
    validation: z.enum(STEP_VALIDATIONS),
    params: z
      .object({
        code: key.optional(),
        indice: key.optional(),
        objet: key.optional(),
        compteur: z.enum(["rencontres"]).optional(),
        n: z.number().int().positive().optional(),
        personnage: key.optional(),
        cle: z.string().optional(),
        egal: z.unknown().optional(),
        min: z.number().optional(),
      })
      .strict()
      .default({}),
    optional: z.boolean().default(false),
    on_done: effectListSchema,
  })
  .strict();

export const QUEST_KINDS = ["main", "side", "faction", "opening", "event"] as const;

export const questAssignSchema = z.union([
  z.object({ personnages: z.array(key).min(1) }).strict(),
  z.object({ niveau: z.enum(TIERS) }).strict(),
  z.object({ tous: z.literal(true) }).strict(),
  z.object({ faction: key }).strict(),
  z.object({ aucun: z.literal(true) }).strict(),
]);

export const questSchema = z
  .object({
    key,
    kind: z.enum(QUEST_KINDS),
    title: z.string(),
    summary: z.string().optional(),
    faction: key.optional(),
    assign: questAssignSchema,
    from_chapter: z.number().int().default(0),
    on_complete: effectListSchema,
    on_fail: effectListSchema,
    steps: z.array(questStepSchema).min(1),
  })
  .strict();

export const variantSchema = z
  .object({
    when: conditionSchema,
    effects: effectListSchema,
    flavor: z.string().optional(),
  })
  .strict();

export const codeSchema = z
  .object({
    key,
    /** Code imposé (6 symboles de l'alphabet) ; absent : généré à l'import. */
    code: z.string().optional(),
    title: z.string(),
    target: z.enum(["item", "place", "system"]),
    item: key.optional(),
    place: z.string().optional(),
    scope: z.enum(["per_player", "global"]).default("per_player"),
    max: z.number().int().positive().optional(),
    possession: z.enum(["none", "transfer"]).default("none"),
    active: z.boolean().default(true),
    restrained_ok: z.boolean().default(false),
    condition: conditionSchema.optional(),
    effects: effectListSchema,
    failure_effects: effectListSchema,
    flavor: z.string().optional(),
    failure_flavor: z.string().optional(),
    variants: z.array(variantSchema).default([]),
  })
  .strict();

export const VOTE_KINDS = ["referendum", "council", "faction", "designation"] as const;

export const electorateSchema = z.union([
  z.object({ tous: z.literal(true) }).strict(),
  z.object({ factions: z.array(key).min(1) }).strict(),
  z.object({ personnages: z.array(key).min(1) }).strict(),
  z.object({ niveaux: z.array(z.enum(TIERS)).min(1) }).strict(),
]);
export type Electorate = z.infer<typeof electorateSchema>;

export const voteSchema = z
  .object({
    key,
    kind: z.enum(VOTE_KINDS).default("referendum"),
    question: z.string(),
    description: z.string().optional(),
    electorate: electorateSchema.default({ tous: true }),
    faction: key.optional(),
    duration_sec: z.number().int().positive().default(300),
    tie_rule: z.enum(["gm_decides", "default_option"]).default("gm_decides"),
    options: z
      .array(
        z
          .object({
            key,
            label: z.string(),
            character: key.optional(),
            default: z.boolean().default(false),
            consequences: effectListSchema,
          })
          .strict(),
      )
      .min(2),
  })
  .strict();

export const broadcastTemplateSchema = z
  .object({
    key,
    kind: z.enum(BROADCAST_KINDS),
    sender: z.string(),
    title: z.string(),
    body: z.string(),
    fullscreen: z.boolean().default(false),
  })
  .strict();

export const settingsSchema = z
  .object({
    ko_minutes: z.number().default(3),
    arrest_minutes: z.number().default(5),
    immunity_minutes: z.number().default(25),
    transfer_token_seconds: z.number().default(60),
    inactive_alert_minutes: z.number().default(25),
    manual_code_attempts_per_min: z.number().default(10),
    influence_soft_cap: z.number().default(75),
    max_cascade_depth: z.number().default(5),
    photo_retention_days: z.number().default(30),
    // --- Mécaniques politiques ---
    currency_name: z.string().default("æternes"),
    currency_symbol: z.string().default("Æ"),
    money_by_tier: z
      .object({ major: z.number().int(), secondary: z.number().int(), citizen: z.number().int() })
      .default({ major: 500, secondary: 200, citizen: 80 }),
    reputation_by_tier: z
      .object({ major: z.number().int(), secondary: z.number().int(), citizen: z.number().int() })
      .default({ major: 60, secondary: 45, citizen: 30 }),
    /** ACT-01 : tentatives par joueur et par chapitre. */
    attempts_per_chapter: z.number().int().default(3),
    /** JUST-02 : durée de neutralisation après une dénonciation fondée. */
    neutralization_minutes: z.number().default(15),
    /** CAMP-04 : dernier chapitre (ordinal) où l'on peut encore prêter serment ; absent = toute la partie. */
    oath_deadline_chapter: z.number().int().optional(),
    /** CAMP-04 : points de jauge apportés par un serment, selon le chapitre (le dernier se répète). */
    oath_gain_by_chapter: z.array(z.number().int()).default([4, 3, 2, 1]),
    /** JUST-01 : camp de l'ordre, qui gagne des points à chaque dénonciation fondée. */
    order_camp: z.string().optional(),
    denunciation_gain: z.number().int().default(4),
  })
  .strict();
export type GameSettings = z.infer<typeof settingsSchema>;

export const scenarioSchema = z
  .object({
    meta: z.object({ key, title: z.string(), version: z.string().default("0") }).strict(),
    settings: settingsSchema.default(settingsSchema.parse({})),
    chapters: z.array(chapterSchema).min(1),
    flags: z.record(z.string(), z.unknown()).default({}),
    endings: z.array(endingSchema).min(1),
    factions: z.array(factionSchema).default([]),
    characters: z.array(characterSchema).default([]),
    relationships: z.array(relationshipSchema).default([]),
    items: z.array(itemSchema).default([]),
    clues: z.array(clueSchema).default([]),
    deductions: z.array(deductionSchema).default([]),
    quests: z.array(questSchema).default([]),
    codes: z.array(codeSchema).default([]),
    votes: z.array(voteSchema).default([]),
    broadcasts: z.array(broadcastTemplateSchema).default([]),
  })
  .strict();

export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioInput = z.input<typeof scenarioSchema>;
export type QuestDef = z.infer<typeof questSchema>;
export type CodeDef = z.infer<typeof codeSchema>;
export type VoteDef = z.infer<typeof voteSchema>;
