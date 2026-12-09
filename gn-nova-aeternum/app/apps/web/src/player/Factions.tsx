import { usePlayer } from "../lib/playerStore";
import { Section } from "../ui/common";
import { CampsSection, DenunciationsSection } from "./Politics";

export function Factions() {
  const { me } = usePlayer();
  if (!me) return null;
  const mine = new Set(me.me.factions.map((f) => f.id));
  return (
    <div className="stack">
      <h1>Factions</h1>
      <CampsSection />
      <DenunciationsSection />
      <Section title="Factions de la Cité">
      <p className="small muted">Influence publique, telle que mesurée par le Ministère.</p>
      {me.factions.map((f) => (
        <div key={f.id} className={`card ${mine.has(f.id) ? "accent" : ""}`}>
          <div className="row">
            <span style={{ width: 12, height: 12, borderRadius: 3, background: f.color ?? "var(--muted)" }} />
            <strong className="grow">{f.name}</strong>
            <span className="mono">{f.influence}</span>
          </div>
          {f.motto && <div className="small muted" style={{ fontStyle: "italic" }}>« {f.motto} »</div>}
          <div className="progress" style={{ marginTop: ".5rem" }}>
            <i style={{ width: `${Math.min(100, f.influence)}%`, background: f.color ?? undefined }} />
          </div>
        </div>
      ))}
      </Section>
    </div>
  );
}
