import type { FastifyInstance } from "fastify";
import QRCode from "qrcode";
import { q } from "../db/db";
import { GameError } from "../lib/errors";
import { invitationToken, requireStaff } from "./auth";
import type { AppContext } from "./context";
import { tvKey } from "./public";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const qr = (text: string) => QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M" });

const page = (title: string, css: string, body: string) => `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { font-family: Georgia, serif; margin: 0; color: #111; }
  h1 { font-size: 14pt; margin: 0 0 6mm; }
  .grid { display: grid; gap: 4mm; }
  .card { border: 1px dashed #999; padding: 3mm; break-inside: avoid; }
  .code { font-family: "Courier New", monospace; font-size: 13pt; letter-spacing: 2px; font-weight: bold; }
  svg { width: 100%; height: auto; display: block; }
  small { color: #555; }
  table { border-collapse: collapse; width: 100%; font-size: 9pt; }
  td, th { border: 1px solid #aaa; padding: 2mm; vertical-align: top; text-align: left; }
  ${css}
</style></head><body>${body}</body></html>`;

/** Pages imprimables (M-34) : badges, invitations, étiquettes d'objets, feuille de régie. */
export function printRoutes(fastify: FastifyInstance, app: AppContext) {
  fastify.get<{ Params: { gameId: string; sheet: string } }>("/api/gm/games/:gameId/print/:sheet", async (req, reply) => {
    requireStaff(req);
    const { gameId, sheet } = req.params;
    const base = app.config.publicUrl;
    reply.type("text/html; charset=utf-8");

    if (sheet === "badges") {
      const rows = await q<any>(
        app.pool,
        `SELECT p.badge_code, c.citizen_number, c.tier, p.icc FROM players p JOIN characters c ON c.id = p.character_id
         WHERE p.game_id = $1 ORDER BY c.citizen_number`,
        [gameId],
      );
      const classes: Record<string, string> = { major: "A", secondary: "B", citizen: "C" };
      const cards = await Promise.all(
        rows.map(async (r) => `<div class="card badge">
          <div class="head">NOVA AETERNUM<br><small>Badge civique — à porter en permanence</small></div>
          ${await qr(`${base}/s/${r.badge_code}`)}
          <div class="num">CITOYEN N° ${esc(r.citizen_number)}</div>
          <small>Classe ${classes[r.tier] ?? "C"} · Conformité : ${"★".repeat(r.icc)}${"☆".repeat(5 - r.icc)}</small>
          <div class="code">${esc(r.badge_code)}</div></div>`),
      );
      return page("Badges", ".grid{grid-template-columns:repeat(3,1fr)} .badge{text-align:center} .num{font-size:13pt;font-weight:bold} .head{font-size:9pt;letter-spacing:2px}", `<h1>Badges citoyens (sans nom : c'est voulu)</h1><div class="grid">${cards.join("")}</div>`);
    }

    if (sheet === "invitations") {
      const rows = await q<any>(
        app.pool,
        `SELECT p.id, p.token_rotation, p.real_name, p.player_code, c.public_name, c.public_role
         FROM players p JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 ORDER BY p.real_name`,
        [gameId],
      );
      const cards = await Promise.all(
        rows.map(async (r) => `<div class="card">
          <small>Pour ${esc(r.real_name)} — confidentiel</small>
          <h2>${esc(r.public_name)}</h2><small>${esc(r.public_role)}</small>
          ${await qr(`${base}/j/${invitationToken(app.config.secret, r.id, r.token_rotation)}`)}
          <p>Scannez ce code avec l'appareil photo de votre téléphone pour activer votre implant CIVIX.</p>
          <small>Code de secours :</small> <span class="code">${esc(r.player_code)}</span></div>`),
      );
      return page("Invitations", ".grid{grid-template-columns:repeat(2,1fr)} h2{margin:2mm 0 0;font-size:14pt} svg{max-width:45mm;margin:3mm auto}", `<h1>Cartes d'invitation</h1><div class="grid">${cards.join("")}</div>`);
    }

    if (sheet === "labels") {
      const rows = await q<any>(
        app.pool,
        `SELECT c.code, c.title, c.place_label, c.target, i.key AS item_key FROM codes c LEFT JOIN item_instances i ON i.id = c.item_instance_id
         WHERE c.game_id = $1 AND c.target <> 'transfer' ORDER BY c.target, c.title`,
        [gameId],
      );
      const cards = await Promise.all(
        rows.map(async (r) => `<div class="card label">${await qr(`${base}/s/${r.code}`)}
          <div class="code">${esc(r.code)}</div><small>${esc(r.title)}${r.place_label ? ` — ${esc(r.place_label)}` : ""}</small></div>`),
      );
      return page("Étiquettes", ".grid{grid-template-columns:repeat(4,1fr)} .label{text-align:center}", `<h1>Étiquettes des objets et des lieux</h1><div class="grid">${cards.join("")}</div>`);
    }

    if (sheet === "gm-sheet") {
      const codes = await q<any>(
        app.pool,
        `SELECT code, key, title, place_label, active, condition, effects_success, effects_failure, variants FROM codes
         WHERE game_id = $1 AND target <> 'transfer' ORDER BY title`,
        [gameId],
      );
      const players = await q<any>(
        app.pool,
        `SELECT p.real_name, p.player_code, p.badge_code, c.public_name, c.citizen_number FROM players p
         JOIN characters c ON c.id = p.character_id WHERE p.game_id = $1 ORDER BY c.citizen_number`,
        [gameId],
      );
      const fx = (list: any[]) => list.map((e) => esc(Object.entries(e).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" "))).join("<br>");
      const codeRows = codes
        .map((c) => `<tr><td class="code">${esc(c.code)}</td><td>${esc(c.title)}<br><small>${esc(c.place_label ?? "")}${c.active ? "" : " (inactif au départ)"}</small></td>
          <td><small>${esc(JSON.stringify(c.condition))}</small></td><td>${fx(c.effects_success)}${c.variants?.length ? `<br><em>+ ${c.variants.length} variante(s)</em>` : ""}</td><td>${fx(c.effects_failure)}</td></tr>`)
        .join("");
      const playerRows = players.map((p) => `<tr><td>${esc(p.citizen_number)}</td><td>${esc(p.public_name)}</td><td>${esc(p.real_name)}</td><td class="code">${esc(p.badge_code)}</td><td class="code">${esc(p.player_code)}</td></tr>`).join("");
      return page(
        "Feuille de régie",
        "",
        `<h1>Feuille de régie (mode dégradé papier)</h1>
         <p><small>Écran public : ${esc(base)}/tv/${esc(gameId)}?k=${esc(tvKey(app.config.secret, gameId))}</small></p>
         <h2>Joueurs</h2><table><tr><th>N°</th><th>Personnage</th><th>Joueur</th><th>Badge</th><th>Code de secours</th></tr>${playerRows}</table>
         <h2>Codes</h2><table><tr><th>Code</th><th>Objet / lieu</th><th>Condition</th><th>Effets (succès)</th><th>Effets (échec)</th></tr>${codeRows}</table>`,
      );
    }
    throw new GameError("FEUILLE_INCONNUE", "Feuilles disponibles : badges, invitations, labels, gm-sheet.", 404);
  });
}
