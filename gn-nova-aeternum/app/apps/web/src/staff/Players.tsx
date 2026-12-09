import type { MeView } from "@nova/shared";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../lib/api";
import { Avatar, remaining, STATUS_LABEL, timeAgo, TIER_LABEL } from "../ui/common";
import { sapi, useStaff, useStaffData } from "./store";

interface PlayerRow {
  id: string;
  real_name: string;
  icc: number;
  reputation: number;
  money: number;
  camp: string | null;
  theme: string;
  last_seen_at: string | null;
  last_action_at: string | null;
  badge_code: string;
  player_code: string;
  character_key: string;
  public_name: string;
  citizen_number: string;
  tier: string;
  photoUrl: string | null;
  factions: string[] | null;
  statuses: { kind: string; expiresAt: string | null }[] | null;
}
export interface Catalog {
  clues: { key: string; title: string; kind: string }[];
  items: { key: string; title: string }[];
  quests: { key: string; title: string }[];
  codes: { key: string; title: string; code: string; active: boolean }[];
  characters: { key: string; title: string }[];
  factions: { key: string; title: string }[];
}

export function Players() {
  const { gameId } = useStaff();
  const { playerId } = useParams();
  const nav = useNavigate();
  const { data, error } = useStaffData<PlayerRow[]>(`/api/gm/games/${gameId}/players`);
  const [q, setQ] = useState("");
  const rows = (data ?? []).filter((p) => !q || `${p.real_name} ${p.public_name} ${p.citizen_number} ${p.character_key}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className={`split ${playerId ? "with-panel" : ""}`}>
      <div className="stack">
        <div className="row">
          <h1 className="grow" style={{ margin: 0 }}>
            Joueurs ({data?.length ?? "…"})
          </h1>
          <input className="input" style={{ maxWidth: 260 }} placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {error && <p className="error">{error}</p>}
        <table className="table hover">
          <thead>
            <tr>
              <th />
              <th>Personnage</th>
              <th>Joueur</th>
              <th>ICC</th>
              <th>Camp</th>
              <th>Æ</th>
              <th>Rép.</th>
              <th>Factions</th>
              <th>Statuts</th>
              <th>Vu</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={p.id === playerId ? "selected" : ""} onClick={() => nav(`/regie/${gameId}/joueurs/${p.id}`)}>
                <td>
                  <Avatar c={{ name: p.public_name, photoUrl: p.photoUrl }} size="sm" />
                </td>
                <td>
                  <strong>{p.public_name}</strong>
                  <div className="small muted mono">
                    {p.citizen_number} · {TIER_LABEL[p.tier]}
                  </div>
                </td>
                <td>{p.real_name}</td>
                <td className={`mono ${p.icc <= 2 ? "error" : ""}`}>{p.icc}</td>
                <td className="small">{p.camp ?? <span className="muted">indécis</span>}</td>
                <td className="mono">{p.money}</td>
                <td className="mono">{p.reputation}</td>
                <td className="small">{(p.factions ?? []).join(", ")}</td>
                <td className="small">
                  {(p.statuses ?? []).map((s) => (
                    <span key={s.kind} className="chip danger">
                      {STATUS_LABEL[s.kind]}
                      {s.expiresAt ? ` ${remaining(s.expiresAt)}` : ""}
                    </span>
                  ))}
                </td>
                <td className="small muted">{p.last_seen_at ? timeAgo(p.last_seen_at) : "jamais"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {playerId && <PlayerPanel key={playerId} playerId={playerId} />}
    </div>
  );
}

function PlayerPanel({ playerId }: { playerId: string }) {
  const { gameId, role } = useStaff();
  const { data, error, reload } = useStaffData<{ view: MeView; raw: { real_name: string; safety_notes: string | null; player_code: string; badge_code: string; invitationLink: string } }>(
    `/api/gm/players/${playerId}`,
  );
  const { data: catalog } = useStaffData<Catalog>(`/api/gm/games/${gameId}/catalog`);
  const [msg, setMsg] = useState<string | null>(null);
  const [message, setMessage] = useState({ sender: "Contact anonyme", text: "" });
  const [give, setGive] = useState({ kind: "donner_indice", key: "" });
  const [force, setForce] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, ok = "Fait.") => {
    setMsg(null);
    try {
      const r = (await fn()) as { warnings?: string[] } | undefined;
      setMsg(r?.warnings?.length ? `${ok} (${r.warnings.join(" ; ")})` : ok);
      reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
  };
  if (error) return <aside className="panel error">{error}</aside>;
  if (!data) return <aside className="panel muted">Chargement…</aside>;
  const v = data.view;
  const m = v.me;
  const npc = (action: string) => run(() => sapi(`/api/gm/players/${playerId}/npc-action`, { body: { action } }));
  const giveOptions = give.kind === "donner_indice" ? catalog?.clues : give.kind === "donner_objet" ? catalog?.items : catalog?.quests;
  const field = give.kind === "donner_indice" ? "indice" : give.kind === "donner_objet" ? "objet" : "mission";
  return (
    <aside className="panel stack">
      <div className="row">
        <Avatar c={{ name: m.name, photoUrl: m.photoUrl }} size="lg" />
        <div className="grow">
          <h2 style={{ margin: 0 }}>{m.name}</h2>
          <div className="muted small">
            {m.role} · n° {m.citizenNumber} · {data.raw.real_name}
          </div>
          <div className="row wrap" style={{ marginTop: ".3rem" }}>
            <span className="chip accent">ICC {m.icc}</span>
            <span className="chip accent">★ {m.reputation}</span>
            <span className="chip accent">
              {m.money} {v.currency.symbol}
            </span>
            <span className="chip">thème {m.theme}</span>
            {m.factions.map((f) => (
              <span key={f.id} className={`chip ${f.visibility === "secret" ? "warn" : ""}`}>
                {f.name}
              </span>
            ))}
            {m.statuses.map((s) => (
              <span key={s.kind} className="chip danger">
                {STATUS_LABEL[s.kind]}
              </span>
            ))}
          </div>
        </div>
        <Link to={`/regie/${gameId}/joueurs`} className="icon-btn" aria-label="Fermer">
          ✕
        </Link>
      </div>
      {data.raw.safety_notes && <p className="chip warn">Sécurité : {data.raw.safety_notes}</p>}
      {msg && <p className="chip accent">{msg}</p>}

      <div className="card stack">
        <h3>Actions rapides</h3>
        <div className="row wrap">
          <button className="btn" onClick={() => npc("arrest")}>Arrêter</button>
          <button className="btn" onClick={() => npc("release")}>Libérer</button>
          <button className="btn" onClick={() => npc("ko")}>KO</button>
          <button className="btn" onClick={() => npc("wake")}>Réveiller</button>
          <button className="btn" onClick={() => npc("form_ok")}>ICC +1</button>
          <button className="btn" onClick={() => npc("icc_down")}>ICC −1</button>
        </div>
        {role !== "npc" && (
          <div className="row wrap">
            {[
              ["argent", 50, `+50 ${v.currency.symbol}`],
              ["argent", -50, `−50 ${v.currency.symbol}`],
              ["reputation", 5, "Réputation +5"],
              ["reputation", -5, "Réputation −5"],
            ].map(([type, delta, label]) => (
              <button
                key={String(label)}
                className="btn"
                onClick={() => run(() => sapi(`/api/gm/games/${gameId}/effects`, { body: { playerId, effects: [{ type, delta }], reason: "régie" } }))}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {role !== "npc" && (
        <div className="card stack">
          <h3>Donner</h3>
          <div className="row wrap">
            <select className="input" style={{ width: "auto" }} value={give.kind} onChange={(e) => setGive({ kind: e.target.value, key: "" })}>
              <option value="donner_indice">Indice</option>
              <option value="donner_objet">Objet</option>
              <option value="ajouter_mission">Mission</option>
            </select>
            <select className="input grow" value={give.key} onChange={(e) => setGive({ ...give, key: e.target.value })}>
              <option value="">—</option>
              {giveOptions?.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.title} ({o.key})
                </option>
              ))}
            </select>
            <button
              className="btn primary"
              disabled={!give.key}
              onClick={() => run(() => sapi(`/api/gm/games/${gameId}/effects`, { body: { playerId, effects: [{ type: give.kind, [field]: give.key }], reason: "régie" } }))}
            >
              Donner
            </button>
          </div>
          <h3>Forcer un code</h3>
          <div className="row">
            <select className="input grow" value={force} onChange={(e) => setForce(e.target.value)}>
              <option value="">—</option>
              {catalog?.codes.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.title || c.key} ({c.code}){c.active ? "" : " — inactif"}
                </option>
              ))}
            </select>
            <button className="btn" disabled={!force} onClick={() => run(() => sapi(`/api/gm/games/${gameId}/codes/${force}/force`, { body: { playerId } }))}>
              Rejouer
            </button>
          </div>
        </div>
      )}

      <div className="card stack">
        <h3>Message privé</h3>
        <input className="input" value={message.sender} onChange={(e) => setMessage({ ...message, sender: e.target.value })} placeholder="Expéditeur" />
        <textarea className="input" rows={2} maxLength={400} value={message.text} onChange={(e) => setMessage({ ...message, text: e.target.value })} placeholder="Texte" />
        <button
          className="btn"
          disabled={!message.text}
          onClick={() =>
            run(async () => {
              await sapi(`/api/gm/games/${gameId}/messages`, { body: { playerIds: [playerId], ...message } });
              setMessage({ ...message, text: "" });
            }, "Message envoyé.")
          }
        >
          Envoyer
        </button>
      </div>

      <details className="card">
        <summary>
          <strong>Ce que voit le joueur</strong> — {v.missions.length} missions, {v.journal.length} indices, {v.inventory.length} objets,{" "}
          {v.contacts.filter((c) => !c.isMe && c.level !== "unknown").length} contacts
        </summary>
        <div className="stack small" style={{ marginTop: ".6rem" }}>
          <div>
            <strong>Missions</strong>
            <ul>
              {v.missions.map((x) => (
                <li key={x.id}>
                  {x.title} — {x.status} ({x.steps.filter((s) => s.status === "done").length}/{x.steps.length})
                </li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Journal</strong>
            <ul>
              {v.journal.map((c) => (
                <li key={c.id}>
                  {c.fragmentIndex !== null ? `[F${c.fragmentIndex}] ` : ""}
                  {c.title} <span className="muted">({c.source})</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Objets</strong>
            <ul>
              {v.inventory.map((i) => (
                <li key={i.id}>{i.label ?? i.name}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>

      <details className="card">
        <summary>
          <strong>Accès</strong>
        </summary>
        <div className="stack small" style={{ marginTop: ".6rem" }}>
          <div>
            Code joueur : <span className="mono">{data.raw.player_code}</span> · Badge : <span className="mono">{data.raw.badge_code}</span>
          </div>
          <div style={{ wordBreak: "break-all" }}>
            Lien d'invitation : <span className="mono">{link ?? data.raw.invitationLink}</span>
          </div>
          {role !== "npc" && (
            <button
              className="btn"
              onClick={() => {
                if (!confirm("Révoquer le lien actuel et déconnecter ses appareils ? Un nouveau lien sera généré.")) return;
                run(async () => {
                  const r = await sapi<{ invitationLink: string }>(`/api/gm/players/${playerId}/rotate-token`, { body: {} });
                  setLink(r.invitationLink);
                }, "Nouveau lien généré.");
              }}
            >
              Révoquer et régénérer le lien
            </button>
          )}
          <PhotoUpload playerId={playerId} onDone={() => run(async () => undefined, "Photo enregistrée.")} />
        </div>
      </details>
    </aside>
  );
}

function PhotoUpload({ playerId, onDone }: { playerId: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <label className="btn">
      {busy ? "Envoi…" : "Photo d'identité (Bureau de l'Identité)"}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          setError(null);
          const form = new FormData();
          form.append("photo", f);
          try {
            await sapi(`/api/gm/players/${playerId}/photo`, { body: form });
            onDone();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : "Erreur");
          }
          setBusy(false);
          e.target.value = "";
        }}
      />
      {error && <span className="error">{error}</span>}
    </label>
  );
}
