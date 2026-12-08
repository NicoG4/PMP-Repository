import { useState } from "react";
import { ApiError } from "../lib/api";
import { remaining, useTick } from "../ui/common";
import { sapi, useStaff, useStaffData } from "./store";

interface Vote {
  id: string;
  key: string;
  question: string;
  state: "draft" | "open" | "closed" | "tiebreak";
  closes_at: string | null;
  winning_option_official: string | null;
  voters: number;
  options: { id: string; key: string; label: string; count: number; is_default: boolean }[];
}
const STATE: Record<string, [string, string]> = {
  draft: ["En réserve", ""],
  open: ["Ouvert", "ok"],
  closed: ["Clos", ""],
  tiebreak: ["Égalité : à trancher", "danger"],
};

export function Votes() {
  useTick();
  const { gameId } = useStaff();
  const { data, error, reload } = useStaffData<Vote[]>(`/api/gm/games/${gameId}/votes`);
  const [msg, setMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState({ question: "", options: "Pour\nContre", minutes: 5 });
  const act = async (path: string, body: object = {}, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setMsg(null);
    try {
      await sapi(path, { body });
      reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
  };
  return (
    <div className="stack">
      <h1>Votes</h1>
      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}
      {data?.map((v) => {
        const total = v.options.reduce((s, o) => s + o.count, 0);
        const [label, cls] = STATE[v.state];
        return (
          <div key={v.id} className="card stack">
            <div className="row">
              <strong className="grow">{v.question}</strong>
              <span className={`chip ${cls}`}>{label}</span>
              {v.state === "open" && v.closes_at && <span className="mono">{remaining(v.closes_at)}</span>}
            </div>
            {v.options.map((o) => (
              <div key={o.id}>
                <div className="row small">
                  <span className="grow">
                    {o.label}
                    {o.is_default ? " (par défaut)" : ""}
                    {v.winning_option_official === o.id ? " ✓" : ""}
                  </span>
                  <span className="mono">{o.count}</span>
                  {v.state === "tiebreak" && (
                    <button className="btn" onClick={() => act(`/api/gm/votes/${v.id}/tiebreak`, { optionId: o.id }, `Trancher en faveur de « ${o.label} » ?`)}>
                      Trancher
                    </button>
                  )}
                </div>
                <div className="progress">
                  <i style={{ width: `${total ? (100 * o.count) / total : 0}%` }} />
                </div>
              </div>
            ))}
            <div className="row">
              <span className="small muted grow">{v.voters} bulletin(s)</span>
              {v.state === "draft" && (
                <button className="btn primary" onClick={() => act(`/api/gm/votes/${v.id}/open`, {}, "Ouvrir ce vote ? Les électeurs le reçoivent en plein écran.")}>
                  Ouvrir
                </button>
              )}
              {v.state === "open" && (
                <button className="btn" onClick={() => act(`/api/gm/votes/${v.id}/close`, {}, "Clore maintenant ?")}>
                  Clore
                </button>
              )}
            </div>
          </div>
        );
      })}
      <div className="card stack">
        <h2>Vote improvisé</h2>
        <input className="input" placeholder="Question" maxLength={200} value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} />
        <textarea className="input" rows={3} value={draft.options} onChange={(e) => setDraft({ ...draft, options: e.target.value })} />
        <div className="row">
          <span className="small muted">Une option par ligne · durée</span>
          <input className="input" type="number" min={1} max={30} style={{ width: 80 }} value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) })} />
          <span className="small muted">min</span>
        </div>
        <button
          className="btn"
          disabled={draft.question.length < 3 || draft.options.split("\n").filter((x) => x.trim()).length < 2}
          onClick={() =>
            act(`/api/gm/games/${gameId}/votes`, {
              question: draft.question,
              options: draft.options.split("\n").map((x) => x.trim()).filter(Boolean),
              durationSec: draft.minutes * 60,
            }).then(() => setDraft({ ...draft, question: "" }))
          }
        >
          Préparer (non ouvert)
        </button>
      </div>
    </div>
  );
}
