import { useState } from "react";
import { ApiError } from "../lib/api";
import type { Catalog } from "./Players";
import { sapi, useStaff, useStaffData } from "./store";

interface Template {
  id: string;
  key: string;
  kind: string;
  sender: string;
  title: string;
  body: string;
  fullscreen: boolean;
}
const KINDS: [string, string][] = [
  ["official", "Officielle"],
  ["alert", "Alerte"],
  ["crisis", "Crise"],
  ["flash", "Flash"],
  ["pirate", "Pirate (Réseau)"],
  ["private", "Privée"],
];

export function Broadcasts() {
  const { gameId } = useStaff();
  const { data: templates } = useStaffData<Template[]>(`/api/gm/games/${gameId}/broadcast-templates`);
  const { data: catalog } = useStaffData<Catalog>(`/api/gm/games/${gameId}/catalog`);
  const [form, setForm] = useState({ kind: "official", sender: "Cabinet du Gouverneur", title: "", body: "", fullscreen: false });
  const [audience, setAudience] = useState<{ type: "tous" | "faction" | "niveau"; value: string }>({ type: "tous", value: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const aud = audience.type === "tous" ? "tous" : audience.type === "faction" ? { faction: audience.value } : { niveau: audience.value };
  const send = async (body: object, label: string) => {
    if (!confirm(`Diffuser « ${label} » ?`)) return;
    setMsg(null);
    try {
      await sapi(`/api/gm/games/${gameId}/broadcasts`, { body: { ...body, audience: aud } });
      setMsg("Diffusé.");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
  };
  return (
    <div className="stack">
      <h1>Diffusions</h1>
      {msg && <p className="chip accent">{msg}</p>}
      <div className="card row wrap">
        <strong>Destinataires :</strong>
        <select className="input" style={{ width: "auto" }} value={audience.type} onChange={(e) => setAudience({ type: e.target.value as "tous", value: "" })}>
          <option value="tous">Tout le monde</option>
          <option value="faction">Une faction</option>
          <option value="niveau">Un niveau de rôle</option>
        </select>
        {audience.type === "faction" && (
          <select className="input" style={{ width: "auto" }} value={audience.value} onChange={(e) => setAudience({ ...audience, value: e.target.value })}>
            <option value="">—</option>
            {catalog?.factions.map((f) => (
              <option key={f.key} value={f.key}>
                {f.title}
              </option>
            ))}
          </select>
        )}
        {audience.type === "niveau" && (
          <select className="input" style={{ width: "auto" }} value={audience.value} onChange={(e) => setAudience({ ...audience, value: e.target.value })}>
            <option value="">—</option>
            <option value="major">Rôles majeurs</option>
            <option value="secondary">Rôles secondaires</option>
            <option value="citizen">Citoyens</option>
          </select>
        )}
      </div>
      <div className="grid">
        <div className="card stack">
          <h2>Modèles du scénario</h2>
          {templates?.length === 0 && <p className="muted small">Aucun modèle.</p>}
          {templates?.map((t) => (
            <div key={t.id} className="row" style={{ borderTop: "1px dashed var(--line)", paddingTop: ".5rem" }}>
              <div className="grow">
                <span className="chip">{KINDS.find((k) => k[0] === t.kind)?.[1]}</span> <strong>{t.title}</strong>
                <div className="small muted">{t.body}</div>
              </div>
              <button className="btn" disabled={audience.type !== "tous" && !audience.value} onClick={() => send({ templateKey: t.key }, t.title)}>
                Diffuser
              </button>
            </div>
          ))}
        </div>
        <div className="card stack">
          <h2>Diffusion libre</h2>
          <div className="row">
            <select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {KINDS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <input className="input" value={form.sender} onChange={(e) => setForm({ ...form, sender: e.target.value })} placeholder="Émetteur" />
          </div>
          <input className="input" maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Titre" />
          <textarea className="input" rows={3} maxLength={400} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Texte" />
          <label className="row small">
            <input type="checkbox" checked={form.fullscreen} onChange={(e) => setForm({ ...form, fullscreen: e.target.checked })} /> Plein écran sur les téléphones
          </label>
          <button className="btn primary" disabled={!form.title || (audience.type !== "tous" && !audience.value)} onClick={() => send(form, form.title)}>
            Diffuser
          </button>
        </div>
      </div>
    </div>
  );
}
