import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getSession } from "./lib/api";
import { PlayerProvider } from "./lib/playerStore";
import { ContactDetail, Contacts } from "./player/Contacts";
import { Dossiers } from "./player/Dossiers";
import { Factions } from "./player/Factions";
import { Home } from "./player/Home";
import { PlayerLayout } from "./player/Layout";
import { CodeLogin, InvitationLogin } from "./player/Login";
import { Missions } from "./player/Missions";
import { Profile } from "./player/Profile";
import { Relations } from "./player/Relations";
import { Scan, ScanFromUrl } from "./player/Scan";
import { NpcApp } from "./staff/Npc";
import { RegieApp } from "./staff/Regie";
import { Tv } from "./tv/Tv";

/** Sans session joueur : mémorise la destination (ex. un QR /s/CODE) puis envoie vers la connexion. */
function RequireLogin() {
  const loc = useLocation();
  useEffect(() => {
    if (loc.pathname !== "/") sessionStorage.setItem("civix.after", loc.pathname);
  }, [loc.pathname]);
  return <Navigate to="/connexion" replace />;
}

function PlayerApp() {
  const [logged, setLogged] = useState(() => !!getSession("player"));
  const onLogged = useCallback(() => setLogged(true), []);
  const onLogout = useCallback(() => setLogged(false), []);
  useEffect(() => {
    const out = () => setLogged(!!getSession("player"));
    window.addEventListener("civix:logout", out);
    return () => window.removeEventListener("civix:logout", out);
  }, []);
  return (
    <Routes>
      <Route path="/j/:token" element={<InvitationLogin onLogged={onLogged} />} />
      <Route path="/connexion" element={logged ? <Navigate to="/" replace /> : <CodeLogin onLogged={onLogged} />} />
      {logged ? (
        <Route
          element={
            <PlayerProvider onLogout={onLogout}>
              <PlayerLayout />
            </PlayerProvider>
          }
        >
          <Route index element={<Home />} />
          <Route path="missions" element={<Missions />} />
          <Route path="scan" element={<Scan />} />
          <Route path="s/:code" element={<ScanFromUrl />} />
          <Route path="dossiers" element={<Dossiers />} />
          <Route path="contacts" element={<Contacts />} />
          <Route path="contacts/:id" element={<ContactDetail />} />
          <Route path="relations" element={<Relations />} />
          <Route path="factions" element={<Factions />} />
          <Route path="profil" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      ) : (
        <Route path="*" element={<RequireLogin />} />
      )}
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/regie/*" element={<RegieApp />} />
        <Route path="/pnj" element={<NpcApp />} />
        <Route path="/tv/:gameId" element={<Tv />} />
        <Route path="/*" element={<PlayerApp />} />
      </Routes>
    </BrowserRouter>
  );
}
