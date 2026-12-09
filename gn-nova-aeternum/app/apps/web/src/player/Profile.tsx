import { useRef, useState } from "react";
import { api } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Avatar, QR, Section, Sheet, TIER_LABEL } from "../ui/common";
import { StatusChips, WalletSection } from "./Politics";

export function Profile() {
  const { me, refresh, logout } = usePlayer();
  const [badge, setBadge] = useState(false);
  const [help, setHelp] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const upload = useAction(async (f: File) => {
    const form = new FormData();
    form.append("photo", f);
    await api("/api/me/photo", { body: form });
    await refresh();
  });
  const consent = useAction(async (photo: boolean) => {
    await api("/api/me/consent", { body: { photo } });
    await refresh();
  });
  if (!me) return null;
  const m = me.me;
  return (
    <div className="stack">
      <div className="center stack">
        <div style={{ display: "flex", justifyContent: "center" }}>
          <Avatar c={{ name: m.name, photoUrl: m.photoUrl }} size="lg" />
        </div>
        <h1>{m.name}</h1>
        <div className="muted">{m.role}</div>
        <div className="row wrap" style={{ justifyContent: "center" }}>
          <span className="chip mono">n° {m.citizenNumber}</span>
          <span className="chip">{TIER_LABEL[m.tier]}</span>
          <span className="chip accent">ICC {m.icc}</span>
          {m.factions.map((f) => (
            <span key={f.id} className={`chip ${f.visibility === "secret" ? "warn" : "accent"}`}>
              {f.name}
              {f.visibility === "secret" ? " (secret)" : ""}
            </span>
          ))}
        </div>
        <StatusChips me={me} />
        <button className="btn primary block" onClick={() => setBadge(true)}>
          Afficher mon badge
        </button>
      </div>

      {m.description && <p>{m.description}</p>}
      {m.brief && (
        <Section title="Mon histoire">
          <div className="card" style={{ whiteSpace: "pre-wrap" }}>
            {m.brief}
          </div>
        </Section>
      )}
      {m.objectives.length > 0 && (
        <Section title="Mes objectifs">
          <ul className="card" style={{ paddingLeft: "1.6rem", margin: 0 }}>
            {m.objectives.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </Section>
      )}
      {(m.secrets.length > 0 || m.lockedSecretChapters.length > 0) && (
        <Section title="Mes secrets">
          <div className="list">
            {m.secrets.map((s, i) => (
              <div key={i} className="card" style={{ whiteSpace: "pre-wrap" }}>
                {s.text}
              </div>
            ))}
            {m.lockedSecretChapters.map((c) => (
              <div key={c} className="card dim small">
                🔒 Un souvenir refait surface plus tard ({c}).
              </div>
            ))}
          </div>
        </Section>
      )}

      <WalletSection />

      <Section title="Photo">
        <div className="card stack">
          {m.photoPending && <p className="chip warn">Photo en attente de validation.</p>}
          <label className="row">
            <input type="checkbox" checked={m.consentPhoto} disabled={consent.busy} onChange={(e) => consent.run(e.target.checked)} />
            <span className="small">J'autorise l'affichage de ma photo aux autres joueurs pendant l'événement.</span>
          </label>
          {m.consentPhoto && (
            <>
              <input
                ref={file}
                type="file"
                accept="image/*"
                capture="user"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) upload.run(f);
                  e.target.value = "";
                }}
              />
              <button className="btn block" disabled={upload.busy} onClick={() => file.current?.click()}>
                {upload.busy ? "Envoi…" : m.photoUrl ? "Changer ma photo" : "Prendre ma photo"}
              </button>
            </>
          )}
          {(upload.error || consent.error) && <p className="error">{upload.error ?? consent.error}</p>}
        </div>
      </Section>

      <Section title="Hors jeu">
        <div className="stack">
          <button className="btn danger block" onClick={() => setHelp(true)}>
            Appel hors jeu (organisateur)
          </button>
          <button
            className="btn ghost block"
            onClick={() => {
              if (confirm("Se déconnecter de cet appareil ? Vous pourrez revenir avec votre lien ou votre code.")) logout();
            }}
          >
            Se déconnecter
          </button>
        </div>
      </Section>

      {badge && (
        <Sheet onClose={() => setBadge(false)}>
          <div className="stack center">
            <h2>Badge citoyen n° {m.citizenNumber}</h2>
            <QR value={`${location.origin}/s/${m.badgeCode}`} label="Mon badge" />
            <div className="mono" style={{ fontSize: "1.4rem" }}>
              {m.badgeCode}
            </div>
            <p className="small muted">Votre interlocuteur le scanne pour vous ajouter à ses contacts. Votre nom n'y figure pas.</p>
          </div>
        </Sheet>
      )}
      {help && <HelpSheet onClose={() => setHelp(false)} />}
    </div>
  );
}

function HelpSheet({ onClose }: { onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const { run, busy, error } = useAction(async () => {
    await api("/api/me/help", { body: { reason } });
    setSent(true);
  });
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>Appel hors jeu</h2>
        {sent ? (
          <p>Un organisateur arrive. Restez où vous êtes.</p>
        ) : (
          <>
            <p className="small muted">Malaise, conflit, problème technique, besoin de pause : ce message part directement à la régie.</p>
            <textarea className="input" rows={3} maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Où êtes-vous ? Que se passe-t-il ? (facultatif)" />
            {error && <p className="error">{error} — cherchez un organisateur en gilet.</p>}
            <button className="btn danger block" disabled={busy} onClick={() => run()}>
              Envoyer
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
