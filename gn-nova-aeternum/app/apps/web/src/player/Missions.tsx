import type { MissionView } from "@nova/shared";
import { useState } from "react";
import { uuid } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Empty, Section, Sheet } from "../ui/common";

const KIND: Record<string, string> = { main: "Principale", faction: "Faction", event: "Événement", side: "Secondaire", opening: "Ouverture" };
const MARK: Record<string, string> = { done: "✓", active: "→", pending_gm: "⧗", failed: "✕", betrayed: "✕", locked: "·" };

export function Missions() {
  const { me } = usePlayer();
  const [declare, setDeclare] = useState<{ mission: MissionView; step: MissionView["steps"][number] } | null>(null);
  if (!me) return null;
  const active = me.missions.filter((m) => m.status === "active" || m.status === "pending_gm");
  const closed = me.missions.filter((m) => !active.includes(m));
  return (
    <div>
      <h1>Missions</h1>
      {active.length === 0 && <Empty>Aucune mission en cours. Elles arrivent avec les chapitres… ou les rencontres.</Empty>}
      <div className="list">
        {active.map((m) => (
          <MissionCard key={m.id} m={m} onStep={(step) => setDeclare({ mission: m, step })} />
        ))}
      </div>
      {closed.length > 0 && (
        <Section title="Terminées">
          <div className="list">
            {closed.map((m) => (
              <div key={m.id} className="card dim">
                <div className="row">
                  <strong className="grow">{m.title}</strong>
                  <span className={`chip ${m.status === "done" ? "ok" : "danger"}`}>{m.status === "done" ? "Accomplie" : "Échouée"}</span>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}
      {declare && <StepSheet {...declare} onClose={() => setDeclare(null)} />}
    </div>
  );
}

function MissionCard({ m, onStep }: { m: MissionView; onStep: (s: MissionView["steps"][number]) => void }) {
  return (
    <div className="card">
      <div className="row">
        <span className="chip">{m.factionName ?? KIND[m.kind] ?? m.kind}</span>
      </div>
      <h2 style={{ marginTop: ".5rem" }}>{m.title}</h2>
      {m.summary && <p className="small muted">{m.summary}</p>}
      <ul className="steps">
        {m.steps.map((s) => (
          <li key={s.id} className={s.hidden ? "hidden" : s.status === "done" ? "done" : ""}>
            <span className="mark">{MARK[s.status] ?? "·"}</span>
            <div className="grow">
              <div>
                {s.title}
                {s.target !== null && s.status !== "done" && (
                  <span className="small muted">
                    {" "}
                    ({s.counter}/{s.target})
                  </span>
                )}
              </div>
              {s.hint && <div className="small muted">{s.hint}</div>}
              {s.status === "pending_gm" && <div className="small" style={{ color: "var(--warn)" }}>En attente de validation par le Ministère.</div>}
              {s.status === "active" && (s.validation === "declarative" || s.validation === "gm") && (
                <button className="btn" style={{ marginTop: ".4rem", minHeight: 38 }} onClick={() => onStep(s)}>
                  {s.validation === "declarative" ? "C'est fait" : "Demander validation"}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepSheet({ mission, step, onClose }: { mission: MissionView; step: MissionView["steps"][number]; onClose: () => void }) {
  const { mutate } = usePlayer();
  const [comment, setComment] = useState("");
  const [key] = useState(uuid);
  const [queued, setQueued] = useState(false);
  const gm = step.validation === "gm";
  const { run, busy, error } = useAction(async () => {
    const path = `/api/missions/${mission.id}/steps/${step.id}/${gm ? "request" : "declare"}`;
    const r = await mutate(path, gm ? { comment } : {}, step.title, key);
    if (r === "queued") setQueued(true);
    else onClose();
  });
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="small muted">{mission.title}</div>
        <h2>{step.title}</h2>
        {gm ? (
          <>
            <p className="small muted">Un organisateur vérifiera. Décrivez brièvement ce que vous avez fait.</p>
            <textarea className="input" rows={3} maxLength={280} value={comment} onChange={(e) => setComment(e.target.value)} />
          </>
        ) : (
          <p className="small muted">Vous déclarez sur l'honneur avoir accompli cette étape.</p>
        )}
        {error && <p className="error">{error}</p>}
        {queued ? (
          <p className="chip warn">Hors ligne : transmis dès le retour du réseau.</p>
        ) : (
          <button className="btn primary block" disabled={busy} onClick={() => run()}>
            {gm ? "Envoyer la demande" : "Je confirme"}
          </button>
        )}
      </div>
    </Sheet>
  );
}
