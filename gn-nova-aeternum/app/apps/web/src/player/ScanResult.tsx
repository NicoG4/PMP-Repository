import type { ScanResult } from "@nova/shared";
import { Link } from "react-router-dom";
import { Avatar } from "../ui/common";
import { BadgeActions } from "./Politics";

const ICON: Record<ScanResult["outcome"], string> = { success: "✓", failure: "✕", already: "↺", exhausted: "∅", self: "◉" };

export function ScanResultView({ r }: { r: ScanResult }) {
  return (
    <div className="stack">
      <div className="result-icon" aria-hidden>
        {ICON[r.outcome]}
      </div>
      <h1 className="center">{r.title}</h1>
      {r.flavor && <p className="center muted" style={{ whiteSpace: "pre-wrap" }}>{r.flavor}</p>}
      {r.contact && (
        <Link className="card link row" to={`/contacts/${r.contact.id}`}>
          <Avatar c={r.contact} />
          <div className="grow">
            <strong>{r.contact.name ?? "Citoyen·ne non identifié·e"}</strong>
            <div className="small muted">
              {[r.contact.role, r.contact.citizenNumber && `n° ${r.contact.citizenNumber}`].filter(Boolean).join(" · ")}
            </div>
          </div>
        </Link>
      )}
      {r.kind === "badge" && r.outcome === "success" && r.badgeCode && (
        <BadgeActions badge={r.badgeCode} name={r.contact?.name ?? "ce citoyen"} />
      )}
      {r.granted.length > 0 && (
        <div className="card">
          <div className="small muted">Ajouté à vos dossiers</div>
          {r.granted.map((g) => (
            <div key={g.type + g.id} className="row" style={{ marginTop: ".4rem" }}>
              <span className="chip accent">{g.type === "clue" ? "Indice" : g.type === "item" ? "Objet" : "Mission"}</span>
              <span>{g.title}</span>
            </div>
          ))}
        </div>
      )}
      {r.progress.length > 0 && (
        <div className="card">
          <div className="small muted">Mission en progrès</div>
          {r.progress.map((p, i) => (
            <div key={i} style={{ marginTop: ".3rem" }}>
              <strong>{p.mission}</strong> — {p.step}
            </div>
          ))}
        </div>
      )}
      {r.deductions.map((d) => (
        <div key={d.id} className="card accent">
          <div className="small" style={{ color: "var(--accent)" }}>
            Les pièces s'assemblent…
          </div>
          <strong>{d.title}</strong>
          <p style={{ marginTop: ".3rem" }}>{d.body}</p>
        </div>
      ))}
    </div>
  );
}
