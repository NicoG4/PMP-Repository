import { useState } from "react";
import { api } from "../lib/api";
import { usePlayer } from "../lib/playerStore";

/** Tutoriel en 3 écrans, puis consentement photo (facultatif, révocable dans le profil). */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const { me, refresh } = usePlayer();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const consent = async (photo: boolean) => {
    setBusy(true);
    try {
      await api("/api/me/consent", { body: { photo } });
      await refresh();
    } catch {
      /* le joueur pourra recommencer depuis son profil */
    }
    setBusy(false);
    onDone();
  };
  const screens = [
    <>
      <div className="kicker">Bienvenue, citoyen·ne n° {me.me.citizenNumber}</div>
      <h1>Votre implant CIVIX est actif.</h1>
      <p>Ce soir, vous êtes <strong>{me.me.name}</strong>, {me.me.role}.</p>
      <p className="muted">L'application ne remplace pas le jeu : elle garde vos secrets, vos indices et vos missions. Le reste se passe entre vous.</p>
    </>,
    <>
      <div className="kicker">Scanner</div>
      <h1>Les codes CIVIX sont partout.</h1>
      <p>Objets, lieux, documents, badges des autres invités : visez-les avec le bouton central.</p>
      <p className="muted">Pas de caméra ? Chaque code est aussi imprimé en clair (6 caractères) : saisissez-le à la main.</p>
    </>,
    <>
      <div className="kicker">Vérité fragmentée</div>
      <h1>Personne ne sait tout.</h1>
      <p>Vos indices sont des morceaux. Échangez-les, croisez-les : certaines combinaisons révèlent bien plus.</p>
      <p className="muted">Un souci hors jeu ? Profil → « Appel hors jeu ». Un organisateur viendra.</p>
    </>,
    <>
      <div className="kicker">Votre image</div>
      <h1>Autorisez-vous l'usage de votre photo ?</h1>
      <p>Elle sert uniquement à ce que les autres joueurs vous reconnaissent dans leurs contacts. Elle est supprimée après l'événement.</p>
      <p className="muted small">Vous pouvez changer d'avis à tout moment depuis votre profil.</p>
    </>,
  ];
  const last = step === screens.length - 1;
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="content stack">{screens[step]}</div>
      <div className="stack">
        <div className="center small muted">
          {screens.map((_, i) => (i === step ? "●" : "○")).join(" ")}
        </div>
        {last ? (
          <>
            <button className="btn primary block" disabled={busy} onClick={() => consent(true)}>
              J'accepte
            </button>
            <button className="btn ghost block" disabled={busy} onClick={() => consent(false)}>
              Je refuse
            </button>
          </>
        ) : (
          <button className="btn primary block" onClick={() => setStep(step + 1)}>
            Suivant
          </button>
        )}
      </div>
    </div>
  );
}
