import { Link } from "react-router-dom";
import { usePlayer } from "../lib/playerStore";
import { Empty, Section, STATUS_LABEL, remaining, timeAgo } from "../ui/common";
import { Icon } from "../ui/icons";
import { CampsCard, StatusChips } from "./Politics";

export function Home() {
  const { me } = usePlayer();
  if (!me) return null;
  const m = me.me;
  const active = me.missions.filter((x) => x.status === "active").slice(0, 3);
  const fragments = me.journal.filter((c) => c.fragmentIndex !== null).length;
  const pendingVotes = me.votes.filter((v) => v.state === "open" && v.eligible && !v.myOptionId);

  if (me.game.status === "ended")
    return (
      <div className="stack">
        <div className="card accent">
          <div className="small muted">Fin du Grand Bal</div>
          <h1>{me.game.endingTitle ?? "Le rideau tombe."}</h1>
          {me.campWinner && (
            <p>
              <strong>Victoire : {me.campWinner}.</strong>{" "}
              {m.camp ? (m.camp.name === me.campWinner ? "Votre camp l'emporte." : "Votre camp a perdu.") : "Vous étiez resté indécis."}
            </p>
          )}
          {me.game.endingBody && <p style={{ whiteSpace: "pre-wrap" }}>{me.game.endingBody}</p>}
        </div>
        {m.epilogue && (
          <div className="card">
            <div className="small muted">Votre épilogue — {m.name}</div>
            <p style={{ whiteSpace: "pre-wrap" }}>{m.epilogue}</p>
          </div>
        )}
        <p className="small muted center">Merci d'avoir joué. Vos données personnelles seront supprimées sous 30 jours.</p>
      </div>
    );

  return (
    <div>
      <div className="card">
        <div className="row">
          <div className="grow">
            <div className="small muted">{me.chapter ? "Chapitre en cours" : "Prélude"}</div>
            <h1 style={{ margin: 0 }}>{me.chapter?.title ?? "Les portes vont s'ouvrir"}</h1>
          </div>
          <div className="center">
            <div className="small muted">ICC</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800, color: m.icc <= 2 ? "var(--danger)" : "var(--accent)" }}>{m.icc}</div>
          </div>
        </div>
        <StatusChips me={me} />
        {m.statuses.length > 0 && (
          <div className="row wrap" style={{ marginTop: ".6rem" }}>
            {m.statuses.map((s) => (
              <span key={s.kind} className={`chip ${s.kind === "immune" ? "ok" : "danger"}`}>
                {STATUS_LABEL[s.kind]}
                {s.expiresAt ? ` · ${remaining(s.expiresAt)}` : ""}
              </span>
            ))}
          </div>
        )}
      </div>

      {me.camps.length > 0 && (
        <Link to="/factions" className="link" style={{ display: "block", marginTop: "1rem", color: "inherit" }}>
          <CampsCard me={me} />
        </Link>
      )}

      {pendingVotes.length > 0 && (
        <div className="card accent" style={{ marginTop: "1rem" }}>
          <strong>Consultation en cours</strong>
          <p className="small muted">{pendingVotes[0].question}</p>
          <p className="small">Le bulletin s'ouvre automatiquement ; il reviendra au prochain lancement si vous l'avez reporté.</p>
        </div>
      )}

      <Section title="Missions en cours" extra={<Link to="/missions" className="small">Tout voir</Link>}>
        {active.length === 0 ? (
          <Empty>Aucune mission active.</Empty>
        ) : (
          <div className="list">
            {active.map((x) => {
              const done = x.steps.filter((s) => s.status === "done").length;
              const next = x.steps.find((s) => s.status === "active" || s.status === "pending_gm");
              return (
                <Link key={x.id} to="/missions" className="card link">
                  <strong>{x.title}</strong>
                  {next && <div className="small muted">→ {next.title}</div>}
                  <div className="progress" style={{ marginTop: ".5rem" }}>
                    <i style={{ width: `${(100 * done) / Math.max(1, x.steps.length)}%` }} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Section>

      <div className="row" style={{ marginTop: "1rem" }}>
        <Link to="/dossiers" className="card link grow center">
          <div className="fragment">FRAGMENTS</div>
          <strong style={{ fontSize: "1.3rem" }}>
            {fragments} / {me.fragmentsTotal}
          </strong>
        </Link>
        <Link to="/factions" className="card link grow center">
          <Icon name="flag" />
          <div className="small">Factions</div>
        </Link>
        <Link to="/relations" className="card link grow center">
          <Icon name="graph" />
          <div className="small">Relations</div>
        </Link>
      </div>

      <Section title="Fil civique">
        {me.feed.length === 0 ? (
          <Empty>Le Ministère n'a rien à vous communiquer.</Empty>
        ) : (
          <div className="list">
            {me.feed.slice(0, 15).map((f) => (
              <div key={f.id} className={`feed-item ${f.theme ?? ""}`}>
                <div className="row small muted">
                  <span className="grow">{f.sender ?? "CIVIX"}</span>
                  <span>{timeAgo(f.createdAt)}</span>
                </div>
                <strong>{f.title}</strong>
                {f.body && <div className="small">{f.body}</div>}
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
