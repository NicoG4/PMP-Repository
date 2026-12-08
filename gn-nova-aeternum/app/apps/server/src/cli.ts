/**
 * Outil en ligne de commande de l'organisation.
 *   nova validate <dossier>                 valide un scénario
 *   nova migrate                            applique les migrations
 *   nova import <dossier> <nom>             crée une partie à partir d'un scénario
 *   nova players <partie> <fichier.csv>     inscrit les joueurs (nom;personnage[;email]) puis réinitialise
 *   nova reset <partie>                     remet la partie à l'état initial
 *   nova staff <identifiant> <rôle> <mdp>   crée un compte d'organisation (admin|gm|npc|kiosk)
 *   nova links <partie>                     affiche les liens d'invitation des joueurs
 *   nova demo [dossier]                     prépare une partie de démonstration complète (idempotent)
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { tvKey } from "./api/public";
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
      case "demo": {
        // Tout-en-un pour essayer l'application : migration, partie, un joueur par personnage, compte régie.
        await migrate(pool);
        const name = "Démo — Mini-bal";
        let game = (await q<{ id: string }>(pool, "SELECT id FROM games WHERE name = $1 ORDER BY created_at DESC LIMIT 1", [name]))[0]?.id;
        if (!game) {
          const scenario = await loadAndValidate(args[0] ?? path.resolve("../../scenarios/mini-bal"));
          if (!scenario) process.exit(1);
          game = await importScenario(pool, scenario, name);
          const chars = await q<{ key: string }>(pool, "SELECT key FROM characters WHERE game_id = $1 ORDER BY citizen_number", [game]);
          await registerPlayers(pool, game, chars.map((c, i) => ({ realName: `Testeur ${i + 1}`, character: c.key })));
          await new Engine(pool, new EventBus()).run(game, { kind: "system" }, resetGame);
        }
        await pool.query(
          `INSERT INTO staff_users (login, display_name, password_hash, role) VALUES ('regie','Régie (démo)',$1,'admin')
           ON CONFLICT (login) DO NOTHING`,
          [await hashPassword("demo")],
        );
        const rows = await q<{ id: string; token_rotation: number; public_name: string; role: string; player_code: string }>(
          pool,
          `SELECT p.id, p.token_rotation, c.public_name, c.public_role AS role, p.player_code FROM players p
           JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 ORDER BY c.citizen_number`,
          [game],
        );
        const u = config.publicUrl;
        console.log(`\n================ DÉMO PRÊTE ================`);
        console.log(`Régie   : ${u}/regie        (identifiant regie / mot de passe demo)`);
        console.log(`PNJ     : ${u}/pnj          (mêmes identifiants)`);
        console.log(`Écran TV: ${u}/tv/${game}?k=${tvKey(config.secret, game)}`);
        console.log(`\nJoueurs (un lien par personnage, à ouvrir chacun dans un navigateur ou un téléphone différent) :`);
        for (const r of rows) {
          console.log(`- ${r.public_name} (${r.role}) — code ${r.player_code}\n  ${u}/j/${invitationToken(config.secret, r.id, r.token_rotation)}`);
        }
        console.log(`\nÉtiquettes QR des objets et lieux : Régie → Tableau de bord → Outils → Étiquettes QR.`);
        console.log(`Tout remettre à zéro : nova reset ${game}`);
        console.log(`============================================\n`);
        break;
      }
      default:
        console.log("Commandes : validate, migrate, import, players, reset, staff, links, demo");
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
