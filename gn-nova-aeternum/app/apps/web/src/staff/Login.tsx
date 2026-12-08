import { useState } from "react";
import { api, setSession, type StaffSession } from "../lib/api";
import { useAction } from "../lib/useAsync";

export function StaffLogin({ onLogged, title }: { onLogged: () => void; title: string }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const { run, busy, error } = useAction(async () => {
    const s = await api<StaffSession>("/api/auth/staff", { body: { login, password } });
    setSession("staff", s);
    onLogged();
  });
  return (
    <div className="main stack" style={{ maxWidth: 420, paddingTop: "12vh" }}>
      <h1>{title}</h1>
      <p className="muted small">Accès réservé à l'organisation.</p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <label className="field">
          <span>Identifiant</span>
          <input className="input" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn primary block" disabled={busy || !login || !password}>
          Entrer
        </button>
      </form>
    </div>
  );
}
