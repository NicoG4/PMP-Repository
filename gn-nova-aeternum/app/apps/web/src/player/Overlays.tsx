import type { FeedEntry, ScanResult, VoteView } from "@nova/shared";
import { useEffect, useState } from "react";
import { uuid } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Avatar, remaining, useTick } from "../ui/common";
import { ScanResultView } from "./ScanResult";

/** Notification forte ou plein écran (diffusion, déduction, statut…). */
export function AlertOverlay({ entry, onClose }: { entry: FeedEntry; onClose: () => void }) {
  const theme = entry.theme ?? (entry.kind === "deduction" ? "official" : "");
  useEffect(() => {
    if (entry.level !== "strong") return;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [entry.id, entry.level, onClose]);
  if (entry.level === "strong")
    return (
      <div className="toast" role="status" onClick={onClose}>
        <strong>{entry.title}</strong>
        {entry.body && <div className="small muted">{entry.body}</div>}
      </div>
    );
  return (
    <div className={`overlay ${theme}`} role="alertdialog" aria-modal="true">
      <div className="content stack">
        <div className="kicker">{entry.sender ?? (entry.kind === "deduction" ? "Analyse" : "Ministère de l'Harmonie")}</div>
        <h1>{entry.title}</h1>
        {entry.body && <p style={{ whiteSpace: "pre-wrap", fontSize: "1.1rem" }}>{entry.body}</p>}
      </div>
      <button className="btn primary block" onClick={onClose}>
        {theme === "pirate" ? "Effacer la trace" : "J'ai compris"}
      </button>
    </div>
  );
}

/** Vote ouvert auquel le joueur peut participer : plein écran jusqu'au choix (ou report). */
export function VoteOverlay({ vote, onLater }: { vote: VoteView; onLater: () => void }) {
  useTick();
  const { mutate } = usePlayer();
  const [choice, setChoice] = useState<string | null>(null);
  const [key] = useState(uuid);
  const [queued, setQueued] = useState(false);
  const { run, busy, error } = useAction(async () => {
    const r = await mutate(`/api/votes/${vote.id}/ballot`, { optionId: choice }, `Vote : ${vote.question}`, key);
    if (r === "queued") setQueued(true);
  });
  const left = remaining(vote.closesAt);
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="content">
        <div className="kicker">Consultation citoyenne{left ? ` · clôture dans ${left}` : ""}</div>
        <h1>{vote.question}</h1>
        {vote.description && <p className="muted">{vote.description}</p>}
        {vote.suspended ? (
          <p className="error">Votre droit de vote est suspendu (Indice de Conformité Civique insuffisant).</p>
        ) : queued ? (
          <p className="chip warn">Bulletin enregistré hors ligne : il sera transmis au retour du réseau.</p>
        ) : (
          vote.options.map((o) => (
            <button key={o.id} className={`vote-option ${choice === o.id ? "selected" : ""}`} onClick={() => setChoice(o.id)}>
              {o.character && <Avatar c={o.character} size="sm" />}
              <span className="grow">{o.label}</span>
              <span>{choice === o.id ? "●" : "○"}</span>
            </button>
          ))
        )}
        {error && <p className="error">{error}</p>}
      </div>
      <div className="stack">
        {!vote.suspended && !queued && (
          <button className="btn primary block" disabled={!choice || busy} onClick={() => run()}>
            Voter — mon choix est définitif
          </button>
        )}
        <button className="btn ghost block" onClick={onLater}>
          {vote.suspended || queued ? "Fermer" : "Plus tard"}
        </button>
      </div>
    </div>
  );
}

/** Résultat d'un scan rejoué depuis la file hors ligne. */
export function DeferredOverlay({ item, onClose }: { item: { label: string; result: ScanResult | null; error: string | null }; onClose: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="content">
        <div className="kicker">Transmission différée · {item.label}</div>
        {item.result ? <ScanResultView r={item.result} /> : <p className="error">{item.error}</p>}
      </div>
      <button className="btn primary block" onClick={onClose}>
        Continuer
      </button>
    </div>
  );
}
