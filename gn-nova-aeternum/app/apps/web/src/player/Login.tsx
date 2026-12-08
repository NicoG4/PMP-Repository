import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, setSession, type PlayerSession } from "../lib/api";
import { useAction } from "../lib/useAsync";

const device = () => (/iPhone|iPad/.test(navigator.userAgent) ? "ios" : /Android/.test(navigator.userAgent) ? "android" : "web");

/** Lien d'invitation : /j/:token. Connexion silencieuse puis redirection. */
export function InvitationLogin({ onLogged }: { onLogged: () => void }) {
  const { token } = useParams();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<PlayerSession>("/api/auth/player", { body: { invitationToken: token, device: device() } })
      .then((s) => {
        setSession("player", s);
        onLogged();
        nav(sessionStorage.getItem("civix.after") ?? "/", { replace: true });
        sessionStorage.removeItem("civix.after");
      })
      .catch((e) => setError(e.message));
  }, [token, nav, onLogged]);
  if (error)
    return (
      <div className="main stack">
        <h1>Implant non reconnu</h1>
        <p className="muted">{error}</p>
        <a className="btn block" href="/connexion">
          Saisir mon code citoyen
        </a>
      </div>
    );
  return <div className="main empty">Synchronisation de votre implant…</div>;
}

/** Connexion de secours avec le code joueur imprimé sur l'invitation. */
export function CodeLogin({ onLogged }: { onLogged: () => void }) {
  const nav = useNavigate();
  const [code, setCode] = useState("");
  const { run, busy, error } = useAction(async () => {
    const s = await api<PlayerSession>("/api/auth/player", { body: { playerCode: code, device: device() } });
    setSession("player", s);
    onLogged();
    nav(sessionStorage.getItem("civix.after") ?? "/", { replace: true });
    sessionStorage.removeItem("civix.after");
  });
  return (
    <div className="main stack" style={{ paddingTop: "15vh" }}>
      <div className="center">
        <img src="/icon.svg" alt="" width={72} height={72} />
        <h1 style={{ marginTop: "1rem" }}>CIVIX</h1>
        <p className="muted">Implant civique de Nova Aeternum</p>
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label className="field">
          <span>Code citoyen (sur votre invitation)</span>
          <input
            className="input code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={12}
            inputMode="text"
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || code.length < 4}>
          Activer mon implant
        </button>
      </form>
      <p className="small muted center">Pas d'invitation ? Adressez-vous au Bureau de l'Identité (accueil).</p>
    </div>
  );
}
