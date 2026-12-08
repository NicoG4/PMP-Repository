import { z } from "zod";

/* ============================================================
 * Conditions (prédicats combinables) — voir 03 § 4.2
 * ============================================================ */

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { faction_est: string }
  | { faction_secrete_est: string }
  | { possede_indice: string }
  | { possede_objet: string }
  | { chapitre_min: number }
  | { chapitre_max: number }
  | { drapeau: { cle: string; egal?: unknown; min?: number } }
  | { statut_est: StatusKind }
  | { icc_min: number }
  | { est_personnage: string }
  | { niveau_joueur: Tier }
  | { influence_min: { faction: string; valeur: number } }
  | { vote_gagnant: { vote: string; option: string } };

export const TIERS = ["major", "secondary", "citizen"] as const;
export type Tier = (typeof TIERS)[number];

export const STATUS_KINDS = [
  "ko",
  "arrested",
  "surveilled",
  "vote_suspended",
  "access_suspended",
  "immune",
  "paperwork",
] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(conditionSchema) }).strict(),
    z.object({ any: z.array(conditionSchema) }).strict(),
    z.object({ not: conditionSchema }).strict(),
    z.object({ faction_est: z.string() }).strict(),
    z.object({ faction_secrete_est: z.string() }).strict(),
    z.object({ possede_indice: z.string() }).strict(),
    z.object({ possede_objet: z.string() }).strict(),
    z.object({ chapitre_min: z.number().int() }).strict(),
    z.object({ chapitre_max: z.number().int() }).strict(),
    z
      .object({
        drapeau: z
          .object({ cle: z.string(), egal: z.unknown().optional(), min: z.number().optional() })
          .strict(),
      })
      .strict(),
    z.object({ statut_est: z.enum(STATUS_KINDS) }).strict(),
    z.object({ icc_min: z.number().int() }).strict(),
    z.object({ est_personnage: z.string() }).strict(),
    z.object({ niveau_joueur: z.enum(TIERS) }).strict(),
    z
      .object({ influence_min: z.object({ faction: z.string(), valeur: z.number() }).strict() })
      .strict(),
    z
      .object({ vote_gagnant: z.object({ vote: z.string(), option: z.string() }).strict() })
      .strict(),
  ]),
) as z.ZodType<Condition>;

/* ============================================================
 * Cibles d'un effet
 * ============================================================ */

/** Absent ou "declencheur" : le joueur à l'origine du déclencheur. */
export const targetSchema = z.union([
  z.literal("declencheur"),
  z.literal("tous"),
  z.object({ personnages: z.array(z.string()).min(1) }).strict(),
  z.object({ faction: z.string() }).strict(),
  z.object({ niveau: z.enum(TIERS) }).strict(),
]);
export type Target = z.infer<typeof targetSchema>;

/* ============================================================
 * Effets (catalogue fermé) — voir 03 § 4.1
 * ============================================================ */

const a = targetSchema.optional();

export const BROADCAST_KINDS = ["official", "alert", "crisis", "flash", "pirate", "private"] as const;
export type BroadcastKind = (typeof BROADCAST_KINDS)[number];

export const KNOWLEDGE_LEVELS = ["unknown", "glimpsed", "identified", "dossier"] as const;
export type KnowledgeLevel = (typeof KNOWLEDGE_LEVELS)[number];

export const effectSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("donner_indice"), indice: z.string(), a }).strict(),
  z.object({ type: z.literal("donner_objet"), objet: z.string(), a }).strict(),
  z.object({ type: z.literal("retirer_objet"), objet: z.string() }).strict(),
  z
    .object({
      type: z.literal("connaissance"),
      personnage: z.string(),
      niveau: z.enum(KNOWLEDGE_LEVELS),
      champs: z.array(z.string()).optional(),
      factions: z.array(z.string()).optional(),
      a,
    })
    .strict(),
  z.object({ type: z.literal("reveler_relation"), relation: z.string(), a }).strict(),
  z
    .object({
      type: z.literal("etape_mission"),
      mission: z.string(),
      etape: z.string(),
      statut: z.enum(["done", "failed"]).default("done"),
      a,
    })
    .strict(),
  z.object({ type: z.literal("ajouter_mission"), mission: z.string(), a }).strict(),
  z
    .object({
      type: z.literal("influence"),
      faction: z.string(),
      delta: z.number().int(),
      portee: z.enum(["officielle", "reelle", "les_deux"]).default("les_deux"),
    })
    .strict(),
  z.object({ type: z.literal("icc"), delta: z.number().int(), a }).strict(),
  z
    .object({
      type: z.literal("statut"),
      statut: z.enum(STATUS_KINDS),
      minutes: z.number().positive().optional(),
      fin_de_chapitre: z.boolean().optional(),
      lever: z.boolean().optional(),
      a,
    })
    .strict(),
  z
    .object({
      type: z.literal("drapeau"),
      cle: z.string(),
      valeur: z.unknown().optional(),
      increment: z.number().optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("diffusion"),
      modele: z.string().optional(),
      genre: z.enum(BROADCAST_KINDS).optional(),
      emetteur: z.string().optional(),
      titre: z.string().optional(),
      texte: z.string().optional(),
      plein_ecran: z.boolean().optional(),
      a,
    })
    .strict(),
  z
    .object({
      type: z.literal("message_prive"),
      emetteur: z.string().default("Contact anonyme"),
      titre: z.string().optional(),
      texte: z.string(),
      a,
    })
    .strict(),
  z.object({ type: z.literal("activer_code"), code: z.string() }).strict(),
  z.object({ type: z.literal("desactiver_code"), code: z.string() }).strict(),
  z.object({ type: z.literal("interface_reseau"), actif: z.boolean(), a }).strict(),
  z.object({ type: z.literal("ouvrir_vote"), vote: z.string() }).strict(),
]);

export type Effect = z.infer<typeof effectSchema>;
export type EffectInput = z.input<typeof effectSchema>;
export const effectListSchema = z.array(effectSchema).default([]);

/* ============================================================
 * Codes
 * ============================================================ */

/** 31 symboles sans ambiguïté (pas de 0/O, 1/I/L). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 6;

/** Majuscules, sans espaces ni tirets (« k7m-q2p » → « K7MQ2P »). */
export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 16);
}
