import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { getSession, setSession } from "../lib/api";
import { Broadcasts } from "./Broadcasts";
import { Dashboard } from "./Dashboard";
import { StaffLogin } from "./Login";
import { Players } from "./Players";
import { Politics } from "./Politics";
import { Requests } from "./Requests";
import { sapi, StaffProvider, useStaff, useStaffData } from "./store";
import { Votes } from "./Votes";

interface Game {
  id: string;
  name: string;
  status: string;
  created_at: string;
}

/** Point d'entrée /regie : connexion, choix de la partie, console. */
export function RegieApp() {
  const [logged, setLogged] = useState(() => !!getSession("staff"));
  useEffect(() => {
    document.documentElement.dataset.theme = "official";
    const out = () => setLogged(!!getSession("staff"));
    window.addEventListener("civix:logout", out);
    return () => window.removeEventListener("civix:logout", out);
  }, []);
  if (!logged) return <StaffLogin title="Régie — Nova Aeternum" onLogged={() => setLogged(true)} />;
  return (
    <Routes>
      <Route index element={<GamePicker />} />
      <Route
        path=":gameId/*"
        element={
          <GameScope>
            <RegieLayout />
          </GameScope>
        }
      />
    </Routes>
  );
}

function GameScope({ children }: { children: React.ReactNode }) {
  const { gameId } = useParams();
  return (
    <StaffProvider key={gameId} gameId={gameId!}>
      {children}
    </StaffProvider>
  );
}

function GamePicker() {
  const nav = useNavigate();
  const [games, setGames] = useState<Game[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    sapi<Game[]>("/api/gm/games")
      .then((g) => {
        setGames(g);
        const live = g.filter((x) => x.status === "running" || x.status === "ready");
        if (live.length === 1) nav(`/regie/${live[0].id}`, { replace: true });
      })
      .catch((e) => setError(e.message));
  }, [nav]);
  return (
    <div className="main stack" style={{ maxWidth: 640 }}>
      <h1>Choisir une partie</h1>
      {error && <p className="error">{error}</p>}
      {games?.length === 0 && <p className="muted">Aucune partie. Importez un scénario avec l'outil en ligne de commande (nova import).</p>}
      {games?.map((g) => (
        <button key={g.id} className="card link row" style={{ width: "100%", textAlign: "left" }} onClick={() => nav(`/regie/${g.id}`)}>
          <strong className="grow">{g.name}</strong>
          <span className="chip">{g.status}</span>
        </button>
      ))}
      <LogoutButton />
    </div>
  );
}

function LogoutButton() {
  return (
    <button
      className="btn ghost"
      onClick={() => {
        setSession("staff", null);
        window.dispatchEvent(new Event("civix:logout"));
      }}
    >
      Se déconnecter
    </button>
  );
}

function RegieLayout() {
  const { connected, name, role, gameId } = useStaff();
  const base = `/regie/${gameId}`;
  const { data } = useStaffData<{ openRequests: number; game: { name: string; status: string; chapter_title: string | null } }>(
    `/api/gm/games/${gameId}/overview`,
  );
  return (
    <div className="regie">
      <aside className="regie-nav">
        <div className="brand">RÉGIE</div>
        <div className="small muted">{data?.game.name}</div>
        <div className="small" style={{ margin: ".3rem 0 1rem" }}>
          <span className={`chip ${connected ? "ok" : "danger"}`}>{connected ? "temps réel" : "déconnecté"}</span>
        </div>
        <nav>
          <NavLink to={base} end>
            Tableau de bord
          </NavLink>
          <NavLink to={`${base}/joueurs`}>Joueurs</NavLink>
          <NavLink to={`${base}/demandes`}>
            Demandes {data?.openRequests ? <span className="chip danger">{data.openRequests}</span> : null}
          </NavLink>
          <NavLink to={`${base}/diffusions`}>Diffusions</NavLink>
          <NavLink to={`${base}/votes`}>Votes</NavLink>
          <NavLink to={`${base}/politique`}>Politique</NavLink>
        </nav>
        <div className="small muted" style={{ marginTop: "auto" }}>
          {name} ({role})
        </div>
        <LogoutButton />
      </aside>
      <main className="regie-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="joueurs" element={<Players />} />
          <Route path="joueurs/:playerId" element={<Players />} />
          <Route path="demandes" element={<Requests />} />
          <Route path="diffusions" element={<Broadcasts />} />
          <Route path="votes" element={<Votes />} />
          <Route path="politique" element={<Politics />} />
          <Route path="*" element={<Navigate to={base} replace />} />
        </Routes>
      </main>
    </div>
  );
}
