/**
 * Outil en ligne de commande de l'organisation.
 *   nova validate <dossier>                 valide un scénario
 *   nova migrate                            applique les migrations
 *   nova import <dossier> <nom>             crée une partie à partir d'un scénario
 *   nova players <partie> <fichier.csv>     inscrit les joueurs (nom;personnage[;email]) puis réinitialise
 *   nova reset <partie>                     remet la partie à l'état initial
 *   nova staff <identifiant> <rôle> <mdp>   crée un compte d'organisation (admin|gm|npc|kiosk)
 *   nova links <partie>                     affiche les liens d'invitation des joueurs
 */
import { readFile } from "node:fs/promises";
import { loadConfig } from "./config";
import { createPool, migrate, q } from "./db/db";
import { parseScenario, readScenarioDir } from "./scenario/load";
import { validateScenario } from "./scenario/validate";
import { importScenario, registerPlayers } from "./scenario/import";
import { Engine } from "./engine/context";
import { EventBus } from "./lib/events";
import { resetGame } from "./engine/lifecycle";
import { hashPassword } from "./lib/crypto";
import { invitationToken } from "./api/auth";

const [cmd, ...args] = process.argv.slice(2);
const config = loadConfig();

async function loadAndValidate(dir: string) {
  const { scenario, issues } = parseScenario(await readScenarioDir(dir));
  const all = scenario ? [...issues, ...validateScenario(scenario)] : issues;
  for (const i of all) console.log(`${i.level === "error" ? "✖" : "⚠"} ${i.where} : ${i.message}`);
  const errors = all.filter((i) => i.level === "error").length;
  console.log(`${errors} erreur(s), ${all.length - errors} avertissement(s)`);
  return errors === 0 ? scenario : null;
}

async function main() {
  if (cmd === "validate") {
    const ok = await loadAndValidate(args[0]);
    process.exit(ok ? 0 : 1);
  }
  const pool = createPool(config.databaseUrl);
  try {
    switch (cmd) {
      case "migrate": {
        const applied = await migrate(pool);
        console.log(applied.length ? `Migrations appliquées : ${applied.join(", ")}` : "Base à jour.");
        break;
      }
      case "import": {
        const scenario = await loadAndValidate(args[0]);
        if (!scenario) process.exit(1);
        const id = await importScenario(pool, scenario, args[1] ?? scenario.meta.title);
        console.log(`Partie créée : ${id}`);
        break;
      }
      case "players": {
        const lines = (await readFile(args[1], "utf8")).split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
        const regs = lines.map((l) => {
          const [realName, character, email] = l.split(";").map((x) => x.trim());
          return { realName, character, email };
        });
        const created = await registerPlayers(pool, args[0], regs);
        await new Engine(pool, new EventBus()).run(args[0], { kind: "system" }, resetGame);
        console.log(`${created.length} joueur(s) inscrit(s) ; partie réinitialisée.`);
        break;
      }
      case "reset": {
        await new Engine(pool, new EventBus()).run(args[0], { kind: "system" }, resetGame);
        console.log("Partie réinitialisée.");
        break;
      }
      case "staff": {
        const [login, role, password] = args;
        await pool.query(
          `INSERT INTO staff_users (login, display_name, password_hash, role) VALUES ($1,$1,$2,$3)
           ON CONFLICT (login) DO UPDATE SET password_hash = $2, role = $3`,
          [login, await hashPassword(password), role],
        );
        console.log(`Compte ${login} (${role}) enregistré.`);
        break;
      }
      case "links": {
        const rows = await q<{ id: string; token_rotation: number; real_name: string; public_name: string; player_code: string }>(
          pool,
          `SELECT p.id, p.token_rotation, p.real_name, c.public_name, p.player_code FROM players p
           JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 ORDER BY c.citizen_number`,
          [args[0]],
        );
        for (const r of rows) {
          console.log(`${r.real_name} — ${r.public_name} — code ${r.player_code}\n  ${config.publicUrl}/j/${invitationToken(config.secret, r.id, r.token_rotation)}`);
        }
        break;
      }
      default:
        console.log("Commandes : validate, migrate, import, players, reset, staff, links");
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
