import type { ClueView, ItemView } from "@nova/shared";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, uuid } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Avatar, Empty, QR, Sheet, remaining, timeAgo, useTick } from "../ui/common";
import { Scanner } from "../ui/Scanner";

const KIND: Record<string, string> = {
  clue: "Indice",
  document: "Document",
  proof: "Preuve",
  rumor: "Rumeur",
  fragment: "Fragment",
  deduction: "Déduction",
};
const RELIABILITY: Record<string, [string, string]> = {
  verified: ["Certifié", "ok"],
  unverified: ["Non vérifié", ""],
  doubtful: ["Douteux", "warn"],
};
const CATEGORY: Record<string, string> = {
  document: "Document",
  proof: "Preuve",
  badge: "Badge",
  access: "Accès",
  tool: "Outil",
  data: "Données",
  mystery: "Inconnu",
};

export function Dossiers() {
  const { me } = usePlayer();
  const [tab, setTab] = useState<"journal" | "objets">("journal");
  const [filter, setFilter] = useState<string>("all");
  const [openClue, setOpenClue] = useState<string | null>(null);
  const [openItem, setOpenItem] = useState<ItemView | null>(null);
  if (!me) return null;
  const fragments = me.journal.filter((c) => c.fragmentIndex !== null);
  const list = me.journal.filter((c) => filter === "all" || (filter === "fragment" ? c.fragmentIndex !== null : c.kind === filter));
  const clue = me.journal.find((c) => c.id === openClue) ?? null;
  return (
    <div>
      <h1>Dossiers</h1>
      <div className="tabs" role="tablist">
        <button className={tab === "journal" ? "active" : ""} onClick={() => setTab("journal")}>
          Journal ({me.journal.length})
        </button>
        <button className={tab === "objets" ? "active" : ""} onClick={() => setTab("objets")}>
          Objets ({me.inventory.length})
        </button>
      </div>
      {tab === "journal" ? (
        <>
          <div className="card row" style={{ marginBottom: "1rem" }}>
            <div className="grow">
              <div className="fragment">FRAGMENTS DE LA VÉRITÉ</div>
              <div className="small muted">Réunis, ils racontent ce qui s'est vraiment passé.</div>
            </div>
            <strong style={{ fontSize: "1.4rem" }}>
              {fragments.length}/{me.fragmentsTotal}
            </strong>
          </div>
          <div className="tabs">
            {[
              ["all", "Tout"],
              ["fragment", "Fragments"],
              ["deduction", "Déductions"],
              ["document", "Documents"],
              ["rumor", "Rumeurs"],
            ].map(([k, l]) => (
              <button key={k} className={filter === k ? "active" : ""} onClick={() => setFilter(k)}>
                {l}
              </button>
            ))}
          </div>
          {list.length === 0 ? (
            <Empty>Rien ici pour l'instant. Scannez, écoutez, échangez.</Empty>
          ) : (
            <div className="list">
              {list.map((c) => (
                <button key={c.id} className="card link" style={{ width: "100%", textAlign: "left" }} onClick={() => setOpenClue(c.id)}>
                  <div className="row small muted">
                    <span className="grow">
                      {c.fragmentIndex !== null ? <span className="fragment">FRAGMENT {c.fragmentIndex}</span> : KIND[c.kind]}
                    </span>
                    <span>{timeAgo(c.obtainedAt)}</span>
                  </div>
                  <strong>{c.title}</strong>
                  <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {c.body}
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      ) : me.inventory.length === 0 ? (
        <Empty>Votre inventaire est vide.</Empty>
      ) : (
        <div className="list">
          {me.inventory.map((i) => (
            <button key={i.id} className="card link row" style={{ width: "100%", textAlign: "left" }} onClick={() => setOpenItem(i)}>
              {i.imageUrl ? <img className="avatar" src={i.imageUrl} alt="" /> : <span className="avatar">◆</span>}
              <div className="grow">
                <strong>{i.label ?? i.name}</strong>
                <div className="small muted">
                  {CATEGORY[i.category] ?? i.category}
                  {i.physical ? " · objet physique" : ""}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      {clue && <ClueSheet c={clue} onClose={() => setOpenClue(null)} />}
      {openItem && (
        <Sheet onClose={() => setOpenItem(null)}>
          <div className="stack">
            {openItem.imageUrl && <img src={openItem.imageUrl} alt="" style={{ width: "100%", borderRadius: 12 }} />}
            <div className="small muted">{CATEGORY[openItem.category]}</div>
            <h2>{openItem.label ?? openItem.name}</h2>
            {openItem.description && <p style={{ whiteSpace: "pre-wrap" }}>{openItem.description}</p>}
            {openItem.physical && (
              <p className="small muted">C'est un objet physique : son QR code suit l'objet. Qui le scanne en prend possession.</p>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function ClueSheet({ c, onClose }: { c: ClueView; onClose: () => void }) {
  const { refresh } = usePlayer();
  const [note, setNote] = useState(c.note ?? "");
  const [mode, setMode] = useState<"view" | "qr" | "badge">("view");
  const saveNote = useAction(async () => {
    await api(`/api/clues/${c.id}/note`, { method: "PUT", body: { note } });
    await refresh();
  });
  const [rel, relClass] = RELIABILITY[c.reliability] ?? [c.reliability, ""];
  return (
    <Sheet onClose={onClose}>
      {mode === "qr" ? (
        <TransferQR clueId={c.id} onBack={() => setMode("view")} />
      ) : mode === "badge" ? (
        <TransferBadge clueId={c.id} onBack={() => setMode("view")} />
      ) : (
        <div className="stack">
          <div className="row wrap">
            {c.fragmentIndex !== null ? <span className="chip accent">Fragment {c.fragmentIndex}</span> : <span className="chip">{KIND[c.kind]}</span>}
            <span className={`chip ${relClass}`}>{rel}</span>
          </div>
          <h2>{c.title}</h2>
          {c.imageUrl && <img src={c.imageUrl} alt="" style={{ width: "100%", borderRadius: 12 }} />}
          <p style={{ whiteSpace: "pre-wrap" }}>{c.body}</p>
          <div className="small muted">
            {c.source} · {timeAgo(c.obtainedAt)}
          </div>
          {c.related.length > 0 && (
            <div className="row wrap">
              {c.related.map((r, i) =>
                r.name ? (
                  <Link key={i} to={`/contacts/${r.id}`} className="chip" onClick={onClose}>
                    <Avatar c={r} size="sm" /> {r.name}
                  </Link>
                ) : (
                  <span key={i} className="chip">
                    ???
                  </span>
                ),
              )}
            </div>
          )}
          <label className="field">
            <span>Mes notes</span>
            <textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (c.note ?? "") && saveNote.run()} />
          </label>
          {saveNote.error && <p className="error">{saveNote.error}</p>}
          {c.transferable ? (
            <div className="stack">
              <div className="small muted">Transmettre (vous le gardez aussi) :</div>
              <div className="row">
                <button className="btn grow" onClick={() => setMode("qr")}>
                  Montrer un QR
                </button>
                <button className="btn grow" onClick={() => setMode("badge")}>
                  Scanner son badge
                </button>
              </div>
            </div>
          ) : (
            <p className="small muted">Cette information ne se transmet que de vive voix.</p>
          )}
        </div>
      )}
    </Sheet>
  );
}

function TransferQR({ clueId, onBack }: { clueId: string; onBack: () => void }) {
  useTick();
  const [t, setT] = useState<{ code: string; expiresAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ code: string; expiresAt: string }>(`/api/clues/${clueId}/transfer-token`, { method: "POST" })
      .then(setT)
      .catch((e) => setError(e.message));
  }, [clueId]);
  const expired = t && new Date(t.expiresAt).getTime() < Date.now();
  return (
    <div className="stack center">
      <h2>Faites scanner ce code</h2>
      {error && <p className="error">{error}</p>}
      {t && !expired && (
        <>
          <QR value={`${location.origin}/s/${t.code}`} label={`Code de transmission ${t.code}`} />
          <div className="mono" style={{ fontSize: "1.4rem" }}>
            {t.code}
          </div>
          <div className="small muted">Expire dans {remaining(t.expiresAt)}</div>
        </>
      )}
      {expired && <p className="muted">Code expiré.</p>}
      <button className="btn block" onClick={onBack}>
        Retour
      </button>
    </div>
  );
}

function TransferBadge({ clueId, onBack }: { clueId: string; onBack: () => void }) {
  const { mutate } = usePlayer();
  const [done, setDone] = useState<string | null>(null);
  const [key] = useState(uuid);
  const { run, busy, error } = useAction(async (badgeCode: string) => {
    const r = await mutate<{ delivered: boolean }>(`/api/clues/${clueId}/transfer`, { badgeCode }, "Transmission", key);
    setDone(r === "queued" ? "Hors ligne : la transmission partira au retour du réseau." : r.delivered ? "Transmis." : "Cette personne le possédait déjà.");
  });
  return (
    <div className="stack">
      <h2>Scannez le badge du destinataire</h2>
      {!done && <Scanner onCode={(c) => run(c)} paused={busy} hint="Badge CIVIX du destinataire" />}
      {error && <p className="error">{error}</p>}
      {done && <p className="chip ok">{done}</p>}
      <button className="btn block" onClick={onBack}>
        Retour
      </button>
    </div>
  );
}
