import { describe, expect, it } from "vitest";
import { parseScenario, readScenarioDir } from "../src/scenario/load";
import { validateScenario } from "../src/scenario/validate";
import { MINI_BAL } from "./helpers";

describe("validation du scénario", () => {
  it("le mini-bal est valide, sans avertissement", async () => {
    const { scenario, issues } = parseScenario(await readScenarioDir(MINI_BAL));
    expect(issues).toEqual([]);
    expect(validateScenario(scenario!)).toEqual([]);
  });

  it("détecte références cassées, fin manquante, fragment à chemin unique et textes trop longs", async () => {
    const raw: any = await readScenarioDir(MINI_BAL);
    raw.endings = raw.endings.filter((e: any) => e.condition); // plus de fin par défaut
    raw.deductions = raw.deductions.filter((d: any) => d.key !== "ded_reparation_b"); // fragment 1 : un seul chemin
    raw.codes[0].effects.push({ type: "donner_indice", indice: "indice_fantome" });
    const { scenario } = parseScenario(raw);
    const issues = validateScenario(scenario!);
    const text = issues.map((i) => `${i.level} ${i.where} ${i.message}`).join("\n");
    expect(text).toMatch(/error endings aucune fin par défaut/);
    expect(text).toMatch(/warning clues.fragment_reparation fragment à chemin unique/);
    expect(text).toMatch(/indice inconnu\(e\) : indice_fantome/);

    raw.clues[0].body = "x".repeat(300);
    expect(parseScenario(raw).issues.map((i) => i.message).join()).toMatch(/280 caractères/);
  });

  it("refuse un effet sans joueur déclencheur dans un chapitre", async () => {
    const raw: any = await readScenarioDir(MINI_BAL);
    raw.chapters[1].on_enter.push({ type: "donner_indice", indice: "registre_2187" });
    const issues = validateScenario(parseScenario(raw).scenario!);
    expect(issues.some((i) => i.level === "error" && /aucun joueur déclencheur/.test(i.message))).toBe(true);
  });
});
