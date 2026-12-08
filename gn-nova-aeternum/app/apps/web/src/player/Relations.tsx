import type { ContactRef } from "@nova/shared";
import { Link } from "react-router-dom";
import { usePlayer } from "../lib/playerStore";
import { Empty } from "../ui/common";

/** Toile des relations connues : graphe circulaire simple + liste lisible. */
export function Relations() {
  const { me } = usePlayer();
  if (!me) return null;
  const nodes = new Map<string, ContactRef>();
  me.relations.forEach((r) => {
    nodes.set(r.from.id || `?${r.id}a`, r.from);
    nodes.set(r.to.id || `?${r.id}b`, r.to);
  });
  const ids = [...nodes.keys()];
  const R = 130;
  const pos = new Map(ids.map((id, i) => [id, { x: 170 + R * Math.cos((2 * Math.PI * i) / ids.length - Math.PI / 2), y: 170 + R * Math.sin((2 * Math.PI * i) / ids.length - Math.PI / 2) }]));
  const short = (c: ContactRef) => (c.name ? c.name.split(" ")[0] : "???");
  return (
    <div className="stack">
      <h1>Relations</h1>
      {me.relations.length === 0 ? (
        <Empty>Vous ne connaissez encore aucun lien entre les invités.</Empty>
      ) : (
        <>
          <div className="card">
            <svg className="relation-graph" viewBox="0 0 340 340" role="img" aria-label="Graphe des relations">
              {me.relations.map((r) => {
                const a = pos.get(r.from.id || `?${r.id}a`)!;
                const b = pos.get(r.to.id || `?${r.id}b`)!;
                return <line key={r.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--line)" strokeWidth="2" />;
              })}
              {ids.map((id) => {
                const p = pos.get(id)!;
                const c = nodes.get(id)!;
                return (
                  <g key={id}>
                    <circle cx={p.x} cy={p.y} r="16" fill="var(--card)" stroke="var(--accent)" />
                    <text x={p.x} y={p.y + 30} textAnchor="middle">
                      {short(c)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="list">
            {me.relations.map((r) => (
              <div key={r.id} className="card small">
                {r.from.name ? <Link to={`/contacts/${r.from.id}`}>{r.from.name}</Link> : "???"} <span className="muted">— {r.label} —</span>{" "}
                {r.to.name ? <Link to={`/contacts/${r.to.id}`}>{r.to.name}</Link> : "???"}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
