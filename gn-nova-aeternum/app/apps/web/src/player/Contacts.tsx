import type { ContactView } from "@nova/shared";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Avatar, Empty, Section, STATUS_LABEL, TAG_LABEL } from "../ui/common";
import { Icon } from "../ui/icons";
import { DenounceSection } from "./Politics";

const LEVEL: Record<string, string> = { dossier: "Dossier complet", identified: "Identifié·e", glimpsed: "Aperçu·e", unknown: "Inconnu·e" };

export function Contacts() {
  const { me } = usePlayer();
  const [query, setQuery] = useState("");
  if (!me) return null;
  const others = me.contacts.filter((c) => !c.isMe && c.level !== "unknown");
  const q = query.trim().toLowerCase();
  const shown = others.filter(
    (c) => !q || c.name?.toLowerCase().includes(q) || c.citizenNumber?.includes(q) || c.role?.toLowerCase().includes(q),
  );
  const groups: [string, ContactView[]][] = [
    ["Dossiers", shown.filter((c) => c.level === "dossier")],
    ["Identifiés", shown.filter((c) => c.level === "identified")],
    ["Aperçus", shown.filter((c) => c.level === "glimpsed")],
  ];
  return (
    <div>
      <div className="row">
        <h1 className="grow">Contacts</h1>
        <Link to="/relations" className="icon-btn" aria-label="Relations">
          <Icon name="graph" size={20} />
        </Link>
      </div>
      <input className="input" placeholder="Nom, rôle ou n° citoyen" value={query} onChange={(e) => setQuery(e.target.value)} />
      {others.length === 0 && <Empty>Scannez le badge des invités que vous rencontrez pour les ajouter ici.</Empty>}
      {groups.map(([title, list]) =>
        list.length ? (
          <Section key={title} title={`${title} (${list.length})`}>
            <div className="list">
              {list.map((c) => (
                <Link key={c.id} to={`/contacts/${c.id}`} className="card link row">
                  <Avatar c={c} />
                  <div className="grow">
                    <strong>{c.name ?? "???"}</strong>
                    <div className="small muted">
                      {[c.role, c.citizenNumber && `n° ${c.citizenNumber}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {c.tag && <span className="chip accent">{TAG_LABEL[c.tag]}</span>}
                </Link>
              ))}
            </div>
          </Section>
        ) : null,
      )}
    </div>
  );
}

export function ContactDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { me, refresh } = usePlayer();
  const tag = useAction(async (t: string | null) => {
    await api(`/api/contacts/${id}/tag`, { method: "PUT", body: { tag: t } });
    await refresh();
  });
  const c = me?.contacts.find((x) => x.id === id);
  if (!me) return null;
  if (!c || c.level === "unknown")
    return (
      <div className="stack">
        <button className="icon-btn" onClick={() => nav(-1)} aria-label="Retour">
          <Icon name="back" />
        </button>
        <Empty>Aucune donnée sur ce citoyen. Pour l'instant.</Empty>
      </div>
    );
  const relations = me.relations.filter((r) => r.from.id === c.id || r.to.id === c.id);
  const clues = me.journal.filter((j) => j.related.some((r) => r.id === c.id));
  return (
    <div className="stack">
      <button className="icon-btn" onClick={() => nav(-1)} aria-label="Retour">
        <Icon name="back" />
      </button>
      <div className="center stack">
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Avatar c={c} size="lg" />
        </div>
        <h1>{c.name ?? "???"}</h1>
        <div className="muted">{c.role}</div>
        <div className="row wrap" style={{ justifyContent: "center" }}>
          {c.citizenNumber && <span className="chip mono">n° {c.citizenNumber}</span>}
          <span className="chip">{LEVEL[c.level]}</span>
          {c.factions.map((f) => (
            <span key={f} className="chip accent">
              {f}
            </span>
          ))}
          {c.statuses.map((s) => (
            <span key={s} className="chip danger">
              {STATUS_LABEL[s]}
            </span>
          ))}
        </div>
      </div>
      {c.description && <p>{c.description}</p>}
      {c.fields.length > 0 && (
        <div className="card">
          {c.fields.map((f) => (
            <div key={f.label} style={{ marginBottom: ".4rem" }}>
              <div className="small muted">{f.label}</div>
              <div>{f.value}</div>
            </div>
          ))}
        </div>
      )}
      {!c.isMe && (
        <Section title="Mon étiquette">
          <div className="row wrap">
            {Object.entries(TAG_LABEL).map(([k, l]) => (
              <button key={k} className={`chip ${c.tag === k ? "accent" : ""}`} disabled={tag.busy} onClick={() => tag.run(c.tag === k ? null : k)}>
                {l}
              </button>
            ))}
          </div>
          {tag.error && <p className="error">{tag.error}</p>}
        </Section>
      )}
      <DenounceSection c={c} />
      {relations.length > 0 && (
        <Section title="Relations connues">
          <div className="list">
            {relations.map((r) => (
              <div key={r.id} className="card small">
                <strong>{r.from.name ?? "???"}</strong> — {r.label} — <strong>{r.to.name ?? "???"}</strong>
              </div>
            ))}
          </div>
        </Section>
      )}
      {clues.length > 0 && (
        <Section title="Mentionné·e dans">
          <div className="list">
            {clues.map((j) => (
              <Link key={j.id} to="/dossiers" className="card link small">
                <strong>{j.title}</strong>
              </Link>
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}
