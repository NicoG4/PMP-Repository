import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";
import { scenarioSchema, type Scenario } from "@nova/shared";
import { z } from "zod";

const ARRAY_SECTIONS = [
  "chapters",
  "endings",
  "factions",
  "characters",
  "relationships",
  "items",
  "clues",
  "deductions",
  "quests",
  "codes",
  "votes",
  "broadcasts",
] as const;

async function listYaml(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of (await readdir(dir)).sort()) {
    const full = path.join(dir, entry);
    if ((await stat(full)).isDirectory()) out.push(...(await listYaml(full)));
    else if (/\.ya?ml$/.test(entry)) out.push(full);
  }
  return out;
}

/**
 * Fusionne les fichiers YAML d'un dossier de scénario.
 * - Un fichier contient des sections (`clues: [...]`, `meta: {...}`…) ; les listes sont concaténées.
 * - Un fichier placé dans `characters/` peut contenir un personnage unique (objet à plat).
 */
export async function readScenarioDir(dir: string): Promise<unknown> {
  const merged: Record<string, any> = {};
  for (const file of await listYaml(dir)) {
    const doc = YAML.parse(await readFile(file, "utf8"));
    if (doc === null || doc === undefined) continue;
    const rel = path.relative(dir, file);
    if (rel.startsWith(`characters${path.sep}`) && !("characters" in doc)) {
      (merged.characters ??= []).push(doc);
      continue;
    }
    for (const [section, value] of Object.entries(doc)) {
      if ((ARRAY_SECTIONS as readonly string[]).includes(section)) {
        if (!Array.isArray(value)) throw new Error(`${rel} : la section « ${section} » doit être une liste`);
        (merged[section] ??= []).push(...value);
      } else if (section in merged) {
        throw new Error(`${rel} : section « ${section} » définie deux fois`);
      } else {
        merged[section] = value;
      }
    }
  }
  return merged;
}

export interface ScenarioIssue {
  level: "error" | "warning";
  where: string;
  message: string;
}

export function parseScenario(raw: unknown): { scenario: Scenario | null; issues: ScenarioIssue[] } {
  const res = scenarioSchema.safeParse(raw);
  if (!res.success) {
    return {
      scenario: null,
      issues: res.error.issues.map((i) => ({ level: "error" as const, where: i.path.join("."), message: i.message })),
    };
  }
  return { scenario: res.data, issues: [] };
}

export type { z };
