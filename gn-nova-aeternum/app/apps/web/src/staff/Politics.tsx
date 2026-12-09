/**
 * Régie : camps et jauges (GM-07), dénonciations (JUST), registre (ECO-04), tentatives au dé (ACT).
 */
import { useState } from "react";
import { ApiError } from "../lib/api";
import { timeAgo } from "../ui/common";
import { sapi, useStaff, useStaffData } from "./store";

interface Overview {
  factions: { id: string; key: string; name: string; color: string | null; is_camp: boolean; influence_official: number; influence_real: number; members: number }[];
}
interface Denunciation {
  id: string;
  reason: string;
  state: string;
  created_at: string;
  camp_name: string;
  accuser: string;
  accused: string;
  founded: boolean;
}
interface Ledger {
  id: number;
  at: string;
  amount: number;
  motive: string;
  kind: string;
  from_name: string | null;
  to_name: string | null;
}
interface Attempt {
  id: number;
  at: string;
  kind: string;
  demand: string;
  amount: number | null;
  chance: number;
  roll: number;
  success: boolean;
  actor: string;
  target: string;
}

const KIND: Record<string, string> = { payment: "Paiement", bribe: "Pot-de-vin", theft: "Vol", gm: "Régie", effect: "Scénario" };
const STATE: Record<string, string> = { open: "En attente", founded: "Fondée", unfounded: "Infondée", dismissed: "Classée" };

export function Politics() {
  const { gameId } = useStaff();
  const { data: o, reload: reloadO } = useStaffData<Overview>(`/api/gm/games/${gameId}/overview`);
  const { data: den, reload: reloadD } = useStaffData<Denunciation[]>(`/api/gm/games/${gameId}/denunciations`);
  const { data: ledger } = useStaffData<Ledger[]>(`/api/gm/games/${gameId}/ledger`);
  const { data: attempts } = useStaffData<Attempt[]>(`/api/gm/games/${gameId}/attempts`);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setMsg(null);
    try {
      await fn();
      reloadO();
      reloadD();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
  };
  const influence = (faction: string, delta: number, portee: "officielle" | "reelle" | "les_deux") =>
    run(() => sapi(`/api/gm/games/${gameId}/effects`, { body: { effects: [{ type: "influence", faction, delta, portee }], reason: "jauge (régie)" } }));
  const camps = o?.factions.filter((f) => f.is_camp) ?? [];
  return (
    <div className="stack">
      <h1>Politique</h1>
      {msg && <p className="error">{msg}</p>}
      <div className="grid">
        <div className="card">
          <h2>Camps et jauges</h2>
          <p className="small muted">La jauge officielle est affichée sur la TV ; la réelle décide de la victoire.</p>
          <table className="table">
            <thead>
              <tr>
                <th>Camp</th>
                <th>Membres</th>
                <th>Officielle</th>
                <th>Réelle</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {camps.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: c.color ?? "#888", marginRight: 6 }} />
                    {c.name}
                  </td>
                  <td className="mono">{c.members}</td>
                  <td className="mono">{c.influence_official}</td>
                  <td className="mono">{c.influence_real}</td>
                  <td className="row wrap">
                    <button className="btn" onClick={() => influence(c.key, 5, "les_deux")}>+5</button>
                    <button className="btn" onClick={() => influence(c.key, -5, "les_deux")}>−5</button>
                    <button className="btn" title="Propagande : jauge officielle seule" onClick={() => influence(c.key, 10, "officielle")}>
                      Propagande +10
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Dénonciations</h2>
          {den?.length === 0 && <p className="muted">Aucune.</p>}
          <div className="list">
            {den?.map((d) => (
              <div key={d.id} className="card small stack">
                <div>
                  <strong>{d.accuser}</strong> → <strong>{d.accused}</strong> · {d.camp_name}{" "}
                  <span className={`chip ${d.founded ? "ok" : "danger"}`}>{d.founded ? "vraie" : "fausse"}</span>
                  <span className="muted"> · {timeAgo(d.created_at)}</span>
                </div>
                {d.reason && <div className="muted">« {d.reason} »</div>}
                {d.state === "open" ? (
                  <div className="row">
                    <button className="btn" onClick={() => run(() => sapi(`/api/gm/games/${gameId}/denunciations/${d.id}/resolve`, { body: { decision: "classer" } }))}>
                      Classer
                    </button>
                    <button className="btn danger" onClick={() => run(() => sapi(`/api/gm/games/${gameId}/denunciations/${d.id}/resolve`, { body: { decision: "neutraliser" } }))}>
                      Neutraliser
                    </button>
                  </div>
                ) : (
                  <span className="chip">{STATE[d.state] ?? d.state}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Tentatives au dé</h2>
          <table className="table small">
            <tbody>
              {attempts?.map((a) => (
                <tr key={a.id}>
                  <td className="muted">{timeAgo(a.at)}</td>
                  <td>
                    <strong>{a.actor}</strong> → {a.target}
                    <div className="muted">
                      {a.kind}
                      {a.amount ? ` · ${a.amount} Æ` : ""}
                      {a.demand ? ` · « ${a.demand} »` : ""}
                    </div>
                  </td>
                  <td className="mono">
                    {a.roll}/{a.chance}
                  </td>
                  <td>{a.success ? <span className="chip ok">réussi</span> : <span className="chip danger">raté</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2>Registre des transactions</h2>
          <table className="table small">
            <tbody>
              {ledger?.map((t) => (
                <tr key={t.id}>
                  <td className="muted">{timeAgo(t.at)}</td>
                  <td>
                    {t.from_name ?? "Banque"} → {t.to_name ?? "Banque"}
                    {t.motive && <div className="muted">« {t.motive} »</div>}
                  </td>
                  <td className="mono">{t.amount}</td>
                  <td>
                    <span className={`chip ${t.kind === "bribe" || t.kind === "theft" ? "warn" : ""}`}>{KIND[t.kind] ?? t.kind}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
