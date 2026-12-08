import { useState } from "react";
import { Link } from "react-router-dom";
import { ApiError, getSession } from "../lib/api";
import { sapi, useStaff, useStaffData } from "./store";

interface Overview {
  game: { id: string; name: string; status: string; chapter_key: string | null; chapter_title: string | null; chapter_ordinal: number | null; ending_title: string | null; state_version: number };
  chapters: { key: string; title: string; ordinal: number; entered_at: string | null }[];
  factions: { id: string; key: string; name: string; color: string | null; is_hidden: boolean; influence_official: number; influence_real: number }[];
  flags: { key: string; value: unknown }[];
  fragments: { id: string; key: string; title: string; fragment_index: number; holders: number }[];
  inactive: { id: string; public_name: string; citizen_number: string; last_action_at: string | null }[];
  unscanned: { key: string; title: string }[];
  openRequests: number;
  next: { key: string; title: string; ordinal: number; on_enter: unknown[] } | null;
  tvUrl: string;
}

const STATUS: Record<string, string> = { draft: "Brouillon", ready: "Prête", running: "En cours", ended: "Terminée", archived: "Archivée" };

export function Dashboard() {
  const { gameId } = useStaff();
  const { data: o, error, reload } = useStaffData<Overview>(`/api/gm/games/${gameId}/overview`);
  const { data: feed } = useStaffData<{ id: number; at: string; actor_kind: string; summary: string }[]>(`/api/gm/games/${gameId}/feed`);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const act = async (label: string, path: string, body?: unknown) => {
    if (!confirm(label)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await sapi<{ ending?: string }>(path, { body: body ?? {} });
      setMsg(r.ending ? `Fin retenue : ${r.ending}` : "Fait.");
      reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
    setBusy(false);
  };
  const print = async (sheet: string) => {
    const w = window.open("", "_blank");
    const res = await fetch(`/api/gm/games/${gameId}/print/${sheet}`, { headers: { Authorization: `Bearer ${getSession("staff")?.sessionToken}` } });
    const html = await res.text();
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
    }
  };
  if (error) return <p className="error">{error}</p>;
  if (!o) return <p className="muted">Chargement…</p>;
  const g = o.game;
  return (
    <div className="stack">
      <div className="row wrap">
        <div className="grow">
          <h1 style={{ margin: 0 }}>{g.name}</h1>
          <div className="muted">
            {STATUS[g.status] ?? g.status} · {g.chapter_title ?? "pas de chapitre"}
            {g.ending_title ? ` · Fin : ${g.ending_title}` : ""}
          </div>
        </div>
        {g.status === "ready" && (
          <button className="btn primary" disabled={busy} onClick={() => act("Lancer la partie ? Les joueurs entrent dans le premier chapitre.", `/api/gm/games/${gameId}/start`)}>
            Lancer la partie
          </button>
        )}
        {g.status === "running" && o.next && (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() =>
              act(
                `Passer à « ${o.next!.title} » ?\n${o.next!.on_enter.length} effet(s) d'entrée seront appliqués à tous.`,
                `/api/gm/games/${gameId}/chapters/advance`,
              )
            }
          >
            Chapitre suivant : {o.next.title}
          </button>
        )}
        {g.status === "running" && (
          <button className="btn danger" disabled={busy} onClick={() => act("Terminer la partie ? Les fins sont évaluées et les épilogues révélés.", `/api/gm/games/${gameId}/end`)}>
            Terminer
          </button>
        )}
      </div>
      {msg && <p className="chip accent">{msg}</p>}

      <div className="grid">
        <div className="card">
          <h2>Factions</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Faction</th>
                <th>Officielle</th>
                <th>Réelle</th>
              </tr>
            </thead>
            <tbody>
              {o.factions.map((f) => (
                <tr key={f.id}>
                  <td>
                    <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: f.color ?? "#888", marginRight: 6 }} />
                    {f.name}
                    {f.is_hidden ? " 🕶" : ""}
                  </td>
                  <td className="mono">{f.influence_official}</td>
                  <td className="mono">{f.influence_real}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Fragments de vérité</h2>
          <table className="table">
            <tbody>
              {o.fragments.map((f) => (
                <tr key={f.id}>
                  <td className="mono">#{f.fragment_index}</td>
                  <td>{f.title}</td>
                  <td className={f.holders ? "" : "error"}>{f.holders} détenteur(s)</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Alertes</h2>
          {o.openRequests > 0 && (
            <p>
              <Link to={`/regie/${gameId}/demandes`}>{o.openRequests} demande(s) en attente</Link>
            </p>
          )}
          {o.inactive.length > 0 && (
            <>
              <div className="small muted">Joueurs inactifs</div>
              <ul className="small">
                {o.inactive.map((p) => (
                  <li key={p.id}>
                    <Link to={`/regie/${gameId}/joueurs/${p.id}`}>
                      {p.public_name} ({p.citizen_number})
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="small muted">Codes jamais scannés ({o.unscanned.length})</div>
          <div className="small">{o.unscanned.map((c) => c.title || c.key).join(" · ") || "—"}</div>
        </div>
        <div className="card">
          <h2>Drapeaux du monde</h2>
          {o.flags.length === 0 ? (
            <p className="muted small">Aucun.</p>
          ) : (
            <table className="table">
              <tbody>
                {o.flags.map((f) => (
                  <tr key={f.key}>
                    <td className="mono">{f.key}</td>
                    <td className="mono">{JSON.stringify(f.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card">
          <h2>Outils</h2>
          <div className="stack">
            <a className="btn" href={o.tvUrl} target="_blank" rel="noreferrer">
              Ouvrir l'écran public (TV)
            </a>
            <a className="btn" href="/pnj" target="_blank" rel="noreferrer">
              Vue PNJ (mobile)
            </a>
            <div className="row wrap">
              <button className="btn grow" onClick={() => print("badges")}>
                Badges
              </button>
              <button className="btn grow" onClick={() => print("invitations")}>
                Invitations
              </button>
              <button className="btn grow" onClick={() => print("labels")}>
                Étiquettes QR
              </button>
              <button className="btn grow" onClick={() => print("gm-sheet")}>
                Fiche régie
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Fil de la partie</h2>
        <div className="feed">
          {feed?.map((f) => (
            <div key={f.id} className="feed-line">
              <span className="muted mono">{new Date(f.at).toLocaleTimeString("fr-FR")}</span> <span className="chip">{f.actor_kind}</span> {f.summary}
            </div>
          ))}
          {!feed?.length && <p className="muted small">Rien pour l'instant.</p>}
        </div>
        <p className="small muted">Version d'état : {g.state_version}</p>
      </div>
    </div>
  );
}
