import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { io } from "socket.io-client";
import { api } from "../lib/api";
import { remaining, useTick } from "../ui/common";

interface TvState {
  game: { name: string; status: string; chapter: string | null; ending_title: string | null; ending_body: string | null };
  factions: { name: string; color: string | null; influence: number }[];
  camps: { name: string; color: string | null; gauge: number }[];
  campWinner: string | null;
  broadcasts: { id: string; kind: string; sender: string; title: string; body: string; fullscreen: boolean; sent_at: string }[];
  vote: {
    id: string;
    question: string;
    state: string;
    closes_at: string | null;
    results_official: Record<string, number> | null;
    winning_option_official: string | null;
    options: { id: string; label: string }[];
  } | null;
}
type Scene = { kind: string; title?: string; broadcast?: TvState["broadcasts"][number] };

/** Écran public (salle de bal) : informations officielles uniquement, plein écran. */
export function Tv() {
  useTick();
  const { gameId } = useParams();
  const [params] = useSearchParams();
  const k = params.get("k") ?? "";
  const [state, setState] = useState<TvState | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = "official";
    const load = () =>
      api<TvState>(`/api/tv/${gameId}?k=${encodeURIComponent(k)}`)
        .then((s) => {
          setState(s);
          setError(null);
        })
        .catch((e) => setError(e.message));
    load();
    const socket = io({ path: "/rt", auth: { kind: "tv", gameId, k } });
    let hide: number | undefined;
    socket.on("tv:scene", (s: Scene) => {
      load();
      if (s.kind === "broadcast" || s.kind === "chapter") {
        setScene(s);
        clearTimeout(hide);
        hide = window.setTimeout(() => setScene(null), 20_000);
      }
    });
    const poll = window.setInterval(load, 30_000);
    return () => {
      socket.close();
      clearInterval(poll);
      clearTimeout(hide);
    };
  }, [gameId, k]);
  if (error) return <div className="tv center"><h1>{error}</h1></div>;
  if (!state) return <div className="tv" />;
  const g = state.game;
  const max = Math.max(100, ...state.factions.map((f) => f.influence));
  const v = state.vote;
  const total = v?.results_official ? Object.values(v.results_official).reduce((a, b) => a + Number(b), 0) : 0;
  return (
    <div className="tv">
      <header className="tv-head">
        <div className="brand">NOVA AETERNUM</div>
        <div className="tv-chapter">{g.status === "ended" ? "Fin du Grand Bal" : g.chapter ?? "Le Grand Bal de l'Unité"}</div>
        <div className="mono">{new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</div>
      </header>
      {g.status === "ended" && g.ending_title ? (
        <div className="tv-hero">
          <h1>{g.ending_title}</h1>
          {state.campWinner && <h2>Victoire : {state.campWinner}</h2>}
          {g.ending_body && <p>{g.ending_body}</p>}
        </div>
      ) : (
        <div className="tv-grid">
          <section>
            {state.camps.length > 0 && (
              <div className="tv-camps" style={{ marginBottom: "2rem" }}>
                <h2>La course des camps</h2>
                {state.camps.map((c) => (
                  <div key={c.name}>
                    <div className="row">
                      <span className="grow">{c.name}</span>
                      <span className="mono">{c.gauge / 10} / 10</span>
                    </div>
                    <div className="gauge">
                      {Array.from({ length: 10 }, (_, i) => (
                        <i key={i} className={i < c.gauge / 10 ? "on" : ""} style={i < c.gauge / 10 ? { background: c.color ?? undefined } : undefined} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <h2>Influence officielle</h2>
            {state.factions.map((f) => (
              <div key={f.name} className="tv-bar">
                <div className="row">
                  <span className="grow">{f.name}</span>
                  <span className="mono">{f.influence}</span>
                </div>
                <div className="progress" style={{ height: 14 }}>
                  <i style={{ width: `${(100 * f.influence) / max}%`, background: f.color ?? undefined }} />
                </div>
              </div>
            ))}
          </section>
          <section>
            {v && (v.state === "open" || v.state === "closed") && (
              <div className="tv-vote">
                <h2>{v.state === "open" ? "Consultation en cours" : "Résultats officiels"}</h2>
                <h3>{v.question}</h3>
                {v.state === "open" ? (
                  <p className="mono" style={{ fontSize: "2.5rem" }}>{remaining(v.closes_at)}</p>
                ) : (
                  v.options.map((o) => {
                    const n = Number(v.results_official?.[o.id] ?? 0);
                    return (
                      <div key={o.id} className="tv-bar">
                        <div className="row">
                          <span className="grow">
                            {o.label} {v.winning_option_official === o.id ? "✓" : ""}
                          </span>
                          <span className="mono">{total ? Math.round((100 * n) / total) : 0}%</span>
                        </div>
                        <div className="progress" style={{ height: 14 }}>
                          <i style={{ width: `${total ? (100 * n) / total : 0}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
            <h2>Communiqués</h2>
            {state.broadcasts.map((b) => (
              <div key={b.id} className={`feed-item ${b.kind}`} style={{ marginBottom: ".8rem" }}>
                <div className="small muted">{b.sender}</div>
                <strong>{b.title}</strong>
                <div>{b.body}</div>
              </div>
            ))}
          </section>
        </div>
      )}
      {scene && (
        <div className={`overlay ${scene.broadcast?.kind ?? ""}`} onClick={() => setScene(null)}>
          <div className="content center">
            {scene.kind === "chapter" ? (
              <>
                <div className="kicker">Nouveau chapitre</div>
                <h1 className="tv-title">{scene.title}</h1>
              </>
            ) : (
              <>
                <div className="kicker">{scene.broadcast?.sender}</div>
                <h1 className="tv-title">{scene.broadcast?.title}</h1>
                <p style={{ fontSize: "2rem" }}>{scene.broadcast?.body}</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
