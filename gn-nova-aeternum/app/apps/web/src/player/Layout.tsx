import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { usePlayer } from "../lib/playerStore";
import { Avatar, STATUS_LABEL, remaining, useTick } from "../ui/common";
import { Icon } from "../ui/icons";
import { Onboarding } from "./Onboarding";
import { AlertOverlay, DeferredOverlay, VoteOverlay } from "./Overlays";

export function PlayerLayout() {
  const { me, online, stale, pending, alerts, dismissAlert, deferred, clearDeferred } = usePlayer();
  const [postponed, setPostponed] = useState<Set<string>>(new Set());
  const [tutoDone, setTutoDone] = useState(false);
  useTick(5000);

  useEffect(() => {
    document.documentElement.dataset.theme = me?.me.theme ?? "official";
  }, [me?.me.theme]);

  if (!me) return <div className="main empty">Connexion au réseau civique…</div>;

  const tutoKey = `civix.tuto.${me.me.playerId}`;
  const needTuto = !tutoDone && !localStorage.getItem(tutoKey);
  const restrained = me.me.statuses.find((s) => s.kind === "arrested" || s.kind === "ko");
  const openVote = me.votes.find((v) => v.state === "open" && v.eligible && !v.myOptionId && !postponed.has(v.id));
  // Une alerte plein écran passe avant les bandeaux (qui se ferment seuls).
  const alert = alerts.find((a) => a.level === "fullscreen") ?? alerts[0];
  const openMissions = me.missions.filter((m) => m.status === "active").length;

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">{me.me.theme === "network" ? "RÉSEAU" : "CIVIX"}</span>
        <span className="chapter grow">{me.game.status === "running" ? me.chapter?.title : me.game.status === "ended" ? "Le Bal est terminé" : "Avant le Bal"}</span>
        <Link to="/profil" aria-label="Mon profil">
          <Avatar c={{ name: me.me.name, photoUrl: me.me.photoUrl }} size="sm" />
        </Link>
      </header>
      {!online && <div className="banner">Hors ligne — vos actions seront transmises au retour du réseau{pending ? ` (${pending} en attente)` : ""}.</div>}
      {online && stale && <div className="banner info">Synchronisation…</div>}
      {restrained && (
        <div className="banner danger">
          {STATUS_LABEL[restrained.kind]}
          {restrained.expiresAt ? ` — ${remaining(restrained.expiresAt)}` : ""}. Seuls certains codes restent accessibles.
        </div>
      )}
      <main className="main">
        <Outlet />
      </main>
      <nav className="nav" aria-label="Navigation principale">
        <NavLink to="/" end>
          <Icon name="home" />
          Accueil
        </NavLink>
        <NavLink to="/missions">
          <Icon name="missions" />
          Missions
          {openMissions > 0 && <span className="badge-dot">{openMissions}</span>}
        </NavLink>
        <NavLink to="/scan" className="scan-btn" aria-label="Scanner">
          <span className="disc">
            <Icon name="scan" size={28} />
          </span>
        </NavLink>
        <NavLink to="/dossiers">
          <Icon name="dossiers" />
          Dossiers
        </NavLink>
        <NavLink to="/contacts">
          <Icon name="contacts" />
          Contacts
        </NavLink>
      </nav>

      {needTuto ? (
        <Onboarding
          onDone={() => {
            localStorage.setItem(tutoKey, "1");
            setTutoDone(true);
          }}
        />
      ) : alert ? (
        <AlertOverlay entry={alert} onClose={() => dismissAlert(alert.id)} />
      ) : deferred[0] ? (
        <DeferredOverlay item={deferred[0]} onClose={clearDeferred} />
      ) : openVote ? (
        <VoteOverlay key={openVote.id} vote={openVote} onLater={() => setPostponed((s) => new Set(s).add(openVote.id))} />
      ) : null}
    </div>
  );
}
