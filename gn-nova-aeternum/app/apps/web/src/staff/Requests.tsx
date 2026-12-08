import { useState } from "react";
import { ApiError } from "../lib/api";
import { timeAgo } from "../ui/common";
import { sapi, useStaff, useStaffData } from "./store";

interface Req {
  id: string;
  kind: "step_validation" | "photo" | "help" | "arbitration";
  comment: string | null;
  priority: number;
  created_at: string;
  public_name: string | null;
  citizen_number: string | null;
  real_name: string | null;
  step_title: string | null;
  quest_title: string | null;
  photoUrl: string | null;
}
const KIND: Record<string, string> = { help: "🔴 Appel hors jeu", step_validation: "Validation d'étape", photo: "Photo", arbitration: "Arbitrage" };

export function Requests() {
  const { gameId } = useStaff();
  const { data, error, reload } = useStaffData<Req[]>(`/api/gm/games/${gameId}/requests`);
  const [comment, setComment] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const resolve = async (r: Req, approve: boolean) => {
    try {
      await sapi(`/api/gm/requests/${r.id}/resolve`, { body: { approve, comment: comment[r.id] ?? "" } });
      reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
  };
  return (
    <div className="stack">
      <h1>Demandes</h1>
      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}
      {data?.length === 0 && <p className="muted">File vide.</p>}
      {data?.map((r) => (
        <div key={r.id} className={`card stack ${r.kind === "help" ? "accent" : ""}`} style={r.kind === "help" ? { borderColor: "var(--danger)" } : undefined}>
          <div className="row">
            <strong className="grow">{KIND[r.kind]}</strong>
            <span className="small muted">{timeAgo(r.created_at)}</span>
          </div>
          <div>
            {r.public_name} <span className="muted small">({r.citizen_number} · {r.real_name})</span>
          </div>
          {r.kind === "step_validation" && (
            <div>
              {r.quest_title} → <strong>{r.step_title}</strong>
            </div>
          )}
          {r.photoUrl && <img src={r.photoUrl} alt="" style={{ maxWidth: 200, borderRadius: 12 }} />}
          {r.comment && <p className="card small">« {r.comment} »</p>}
          {r.kind !== "help" && (
            <input
              className="input"
              placeholder="Commentaire pour le joueur (facultatif)"
              value={comment[r.id] ?? ""}
              onChange={(e) => setComment({ ...comment, [r.id]: e.target.value })}
            />
          )}
          <div className="row">
            {r.kind === "help" ? (
              <button className="btn primary" onClick={() => resolve(r, true)}>
                Pris en charge
              </button>
            ) : (
              <>
                <button className="btn primary" onClick={() => resolve(r, true)}>
                  Accepter
                </button>
                <button className="btn" onClick={() => resolve(r, false)}>
                  Refuser
                </button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
