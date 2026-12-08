import { useEffect, useState } from "react";
import { ApiError, getSession } from "../lib/api";
import { Avatar, remaining, STATUS_LABEL, useTick } from "../ui/common";
import { Scanner } from "../ui/Scanner";
import { StaffLogin } from "./Login";
import { sapi } from "./store";

interface Badge {
  id: string;
  icc: number;
  public_name: string;
  citizen_number: string;
  photoUrl: string | null;
  statuses: { kind: string; expires_at: string | null }[];
}

/** Vue PNJ (garde, fonctionnaire) : scanner un badge et appliquer une sanction ou une faveur. */
export function NpcApp() {
  useTick();
  const [logged, setLogged] = useState(() => !!getSession("staff"));
  const [gameId, setGameId] = useState<string | null>(null);
  const [badge, setBadge] = useState<Badge | null>(null);
  const [scanned, setScanned] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.theme = "official";
    if (!logged) return;
    sapi<{ id: string; status: string }[]>("/api/gm/games")
      .then((g) => setGameId((g.find((x) => x.status === "running") ?? g.find((x) => x.status === "ready") ?? g[0])?.id ?? null))
      .catch((e) => setMsg(e.message));
  }, [logged]);
  if (!logged) return <StaffLogin title="Accès PNJ" onLogged={() => setLogged(true)} />;
  const lookup = async (c: string) => {
    if (!gameId || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      setBadge(await sapi<Badge>(`/api/gm/games/${gameId}/badge/${encodeURIComponent(c)}`));
      setScanned(c);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
    setBusy(false);
  };
  const act = async (action: string, label: string) => {
    if (!badge) return;
    setBusy(true);
    try {
      const r = await sapi<{ warnings: string[] }>(`/api/gm/players/${badge.id}/npc-action`, { body: { action } });
      setMsg(r.warnings.length ? `${label} — ${r.warnings.join(" ; ")}` : `${label} : fait.`);
      setBadge(await sapi<Badge>(`/api/gm/games/${gameId}/badge/${encodeURIComponent(scanned)}`));
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Erreur");
    }
    setBusy(false);
  };
  return (
    <div className="main stack">
      <h1>Contrôle d'identité</h1>
      {!badge ? (
        <>
          <Scanner
            onCode={lookup}
            paused={busy}
            hint="Badge du citoyen"
          />
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              lookup(code);
            }}
          >
            <input className="input code grow" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BADGE" maxLength={12} />
            <button className="btn primary">OK</button>
          </form>
        </>
      ) : (
        <div className="card stack">
          <div className="row">
            <Avatar c={{ name: badge.public_name, photoUrl: badge.photoUrl }} size="lg" />
            <div className="grow">
              <h2 style={{ margin: 0 }}>{badge.public_name}</h2>
              <div className="mono muted">n° {badge.citizen_number}</div>
              <div style={{ fontSize: "1.4rem" }}>
                ICC <strong>{badge.icc}</strong>
              </div>
            </div>
          </div>
          <div className="row wrap">
            {badge.statuses.map((s) => (
              <span key={s.kind} className={`chip ${s.kind === "immune" ? "ok" : "danger"}`}>
                {STATUS_LABEL[s.kind]} {s.expires_at ? remaining(s.expires_at) : ""}
              </span>
            ))}
          </div>
          <div className="npc-grid">
            <button className="btn danger" disabled={busy} onClick={() => act("arrest", "Arrestation")}>Arrêter</button>
            <button className="btn" disabled={busy} onClick={() => act("release", "Libération")}>Libérer</button>
            <button className="btn danger" disabled={busy} onClick={() => act("ko", "KO")}>KO</button>
            <button className="btn" disabled={busy} onClick={() => act("wake", "Réveil")}>Réveiller</button>
            <button className="btn primary" disabled={busy} onClick={() => act("form_ok", "Formulaire conforme")}>Formulaire OK (+1)</button>
            <button className="btn" disabled={busy} onClick={() => act("icc_down", "Infraction")}>Infraction (−1)</button>
          </div>
          <button className="btn ghost block" onClick={() => { setBadge(null); setCode(""); setMsg(null); }}>
            Citoyen suivant
          </button>
        </div>
      )}
      {msg && <p className="chip accent">{msg}</p>}
    </div>
  );
}
