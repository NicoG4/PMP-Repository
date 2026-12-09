/**
 * Mécaniques politiques côté joueur (backlog 12) :
 * camps et serment, paiement, tentatives au dé, recrutement, dénonciations, portefeuille.
 */
import {
  ATTEMPT_KINDS,
  ATTEMPT_LABEL,
  reputationLabel,
  type AttemptKind,
  type AttemptPreview,
  type AttemptResult,
  type CampView,
  type ContactView,
  type MeView,
} from "@nova/shared";
import { useEffect, useState } from "react";
import { api, uuid } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { useAction } from "../lib/useAsync";
import { Avatar, Empty, Section, timeAgo } from "../ui/common";

const fmt = (me: MeView, n: number) => `${n} ${me.currency.symbol}`;

/* ------------------------------------------------------------------ */
/* Indicateurs : réputation, argent, camp                              */
/* ------------------------------------------------------------------ */

export function StatusChips({ me }: { me: MeView }) {
  const m = me.me;
  return (
    <div className="row wrap" style={{ marginTop: ".6rem" }}>
      <span className="chip accent" title="Réputation">
        ★ {m.reputation} · {reputationLabel(m.reputation)}
      </span>
      <span className="chip accent" title={me.currency.name}>
        {fmt(me, m.money)}
      </span>
      <span className={`chip ${m.camp ? "warn" : ""}`} title="Votre camp (secret)">
        ⚑ {m.camp ? m.camp.name : "Indécis"}
      </span>
      <span className="chip" title="Tentatives restantes ce chapitre">
        🎲 {m.attemptsLeft}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CAMP : jauges, serment, propositions                                */
/* ------------------------------------------------------------------ */

export function Gauge({ c }: { c: CampView }) {
  return (
    <div>
      <div className="row small">
        <span style={{ width: 10, height: 10, borderRadius: 2, background: c.color ?? "var(--muted)" }} />
        <strong className="grow">{c.name}</strong>
        {c.mine && <span className="chip warn">Mon camp</span>}
      </div>
      <div className="gauge" aria-label={`${c.name} : palier ${c.gauge / 10} sur 10`}>
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className={i < c.gauge / 10 ? "on" : ""} style={i < c.gauge / 10 ? { background: c.color ?? undefined } : undefined} />
        ))}
      </div>
      {c.realGauge !== null && c.realGauge !== c.gauge && (
        <div className="small mono" style={{ color: "var(--accent)" }}>
          &gt; vraie jauge : {c.realGauge / 10}/10
        </div>
      )}
    </div>
  );
}

export function CampsCard({ me }: { me: MeView }) {
  if (!me.camps.length) return null;
  return (
    <div className="card stack">
      <div className="small muted">La course des camps · jauges officielles</div>
      {me.camps.map((c) => (
        <Gauge key={c.id} c={c} />
      ))}
    </div>
  );
}

export function CampsSection() {
  const { me, refresh } = usePlayer();
  const [confirm, setConfirm] = useState<CampView | null>(null);
  const oath = useAction(async (campId: string) => {
    await api(`/api/camps/${campId}/oath`, { body: {}, idempotencyKey: uuid() });
    setConfirm(null);
    await refresh();
  });
  const answer = useAction(async (id: string, accept: boolean) => {
    await api(`/api/recruitments/${id}/answer`, { body: { accept }, idempotencyKey: uuid() });
    await refresh();
  });
  if (!me || !me.camps.length) return null;
  const m = me.me;
  return (
    <Section title="Les camps">
      <div className="stack">
        <p className="small muted">
          Le camp le plus avancé à la fin de la soirée gagne. Votre appartenance est secrète, et le serment est définitif.
        </p>
        {me.camps.map((c) => (
          <div key={c.id} className={`card ${c.mine ? "accent" : ""}`}>
            <Gauge c={c} />
            {c.objective && <div className="small" style={{ marginTop: ".4rem" }}>Objectif : {c.objective}</div>}
            {c.motto && <div className="small muted" style={{ fontStyle: "italic" }}>« {c.motto} »</div>}
            {!m.camp && me.oath.open && me.game.status === "running" && (
              <button className="btn block" style={{ marginTop: ".6rem" }} onClick={() => setConfirm(c)}>
                Prêter serment
              </button>
            )}
          </div>
        ))}
        {!m.camp && (
          <div className="card">
            {me.oath.open ? (
              <div className="small">
                Vous êtes <strong>indécis</strong>. Un serment maintenant rapporte <strong>+{me.oath.gain}</strong> à la jauge du camp
                choisi ; plus tard, il rapportera moins.
                {me.oath.deadline && <> Dernière limite : {me.oath.deadline}.</>}
              </div>
            ) : (
              <div className="small">Les camps ne recrutent plus : vous restez spectateur, avec vos objectifs personnels.</div>
            )}
          </div>
        )}
        {me.proposals.map((p) => (
          <div key={p.id} className="card accent stack">
            <div className="row">
              <Avatar c={p.from} />
              <div className="grow">
                <strong>{p.from.name ?? "Quelqu'un"}</strong> vous propose de rejoindre <strong>{p.campName}</strong>
                <div className="small muted">{timeAgo(p.createdAt)}</div>
              </div>
            </div>
            <div className="row">
              <button className="btn grow" disabled={answer.busy} onClick={() => answer.run(p.id, false)}>
                Décliner
              </button>
              <button className="btn primary grow" disabled={answer.busy} onClick={() => answer.run(p.id, true)}>
                Accepter (serment)
              </button>
            </div>
          </div>
        ))}
        {answer.error && <p className="error">{answer.error}</p>}
      </div>
      {confirm && (
        <div className="overlay" role="alertdialog" aria-modal="true">
          <div className="content stack center">
            <div className="kicker">Serment</div>
            <h1>Rejoindre {confirm.name} ?</h1>
            <p>C'est définitif : vous ne pourrez plus changer de camp. Personne ne le saura, sauf si vous le dites.</p>
            <p className="small muted">Votre serment rapporte +{me.oath.gain} à sa jauge.</p>
            {oath.error && <p className="error">{oath.error}</p>}
          </div>
          <div className="stack">
            <button className="btn primary block" disabled={oath.busy} onClick={() => oath.run(confirm.id)}>
              Je le jure
            </button>
            <button className="btn block" onClick={() => setConfirm(null)}>
              Réfléchir encore
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/* Actions sur un badge scanné : payer, tenter, recruter               */
/* ------------------------------------------------------------------ */

type Panel = null | "payer" | "tenter" | "recruter";

export function BadgeActions({ badge, name }: { badge: string; name: string }) {
  const { me } = usePlayer();
  const [panel, setPanel] = useState<Panel>(null);
  if (!me || me.game.status !== "running") return null;
  return (
    <div className="card stack">
      <div className="small muted">Agir avec {name}</div>
      {panel === null && (
        <div className="row wrap">
          <button className="btn grow" onClick={() => setPanel("payer")}>
            Payer
          </button>
          <button className="btn grow" onClick={() => setPanel("tenter")}>
            Tenter… 🎲
          </button>
          {me.me.camp && (
            <button className="btn grow" onClick={() => setPanel("recruter")}>
              Recruter
            </button>
          )}
        </div>
      )}
      {panel === "payer" && <PayForm badge={badge} name={name} onDone={() => setPanel(null)} />}
      {panel === "tenter" && <AttemptForm badge={badge} name={name} onDone={() => setPanel(null)} />}
      {panel === "recruter" && <RecruitForm badge={badge} name={name} onDone={() => setPanel(null)} />}
    </div>
  );
}

function PayForm({ badge, name, onDone }: { badge: string; name: string; onDone: () => void }) {
  const { me, refresh } = usePlayer();
  const [amount, setAmount] = useState("");
  const [motive, setMotive] = useState("");
  const [done, setDone] = useState(false);
  const pay = useAction(async () => {
    await api("/api/pay", { body: { badgeCode: badge, amount: Number(amount), motive }, idempotencyKey: uuid() });
    setDone(true);
    await refresh();
  });
  if (!me) return null;
  if (done)
    return (
      <div className="stack center">
        <strong>
          {fmt(me, Number(amount))} versés à {name}.
        </strong>
        <button className="btn block" onClick={onDone}>
          OK
        </button>
      </div>
    );
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        pay.run();
      }}
    >
      <div className="small muted">Solde : {fmt(me, me.me.money)}</div>
      <input className="input" inputMode="numeric" placeholder={`Montant (${me.currency.symbol})`} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      <input className="input" placeholder="Motif (visible au registre)" maxLength={140} value={motive} onChange={(e) => setMotive(e.target.value)} />
      {pay.error && <p className="error">{pay.error}</p>}
      <div className="row">
        <button type="button" className="btn grow" onClick={onDone}>
          Annuler
        </button>
        <button className="btn primary grow" disabled={pay.busy || !Number(amount)}>
          Payer
        </button>
      </div>
    </form>
  );
}

const KIND_HELP: Record<AttemptKind, string> = {
  persuader: "S'il cède, il doit faire ce que vous demandez.",
  intimider: "Plus efficace si vous avez un indice sur lui. Raté, vous perdez de la réputation.",
  soudoyer: "Votre argent part dans tous les cas : refusé, il le garde.",
  voler: "Réussi, l'objet ou l'argent est à vous. Raté, il vous a vu.",
};

function AttemptForm({ badge, name, onDone }: { badge: string; name: string; onDone: () => void }) {
  const { me, refresh } = usePlayer();
  const [kind, setKind] = useState<AttemptKind>("persuader");
  const [demand, setDemand] = useState("");
  const [amount, setAmount] = useState("");
  const [steal, setSteal] = useState<"objet" | "argent">("objet");
  const [preview, setPreview] = useState<AttemptPreview | null>(null);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const body = () => ({
    badgeCode: badge,
    kind,
    demand,
    amount: kind === "soudoyer" ? Number(amount) || undefined : undefined,
    steal: kind === "voler" ? steal : undefined,
  });
  const check = useAction(async () => setPreview(await api<AttemptPreview>("/api/attempts/preview", { body: body() })));
  const roll = useAction(async () => {
    const r = await api<AttemptResult>("/api/attempts", { body: body(), idempotencyKey: uuid() });
    setResult(r);
    refresh().catch(() => {});
  });
  useEffect(() => setPreview(null), [kind, amount, steal]);
  if (!me) return null;
  if (result) return <DiceResult r={result} onDone={onDone} />;
  const needsDemand = kind !== "voler";
  return (
    <div className="stack">
      <div className="tabs" role="tablist">
        {ATTEMPT_KINDS.map((k) => (
          <button key={k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>
            {ATTEMPT_LABEL[k]}
          </button>
        ))}
      </div>
      <div className="small muted">{KIND_HELP[kind]}</div>
      {needsDemand && (
        <input
          className="input"
          placeholder={`Ce que vous exigez de ${name}`}
          maxLength={200}
          value={demand}
          onChange={(e) => setDemand(e.target.value)}
        />
      )}
      {kind === "soudoyer" && (
        <input
          className="input"
          inputMode="numeric"
          placeholder={`Somme offerte (${me.currency.symbol}, solde ${me.me.money})`}
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
        />
      )}
      {kind === "voler" && (
        <div className="row">
          <button className={`btn grow ${steal === "objet" ? "primary" : ""}`} onClick={() => setSteal("objet")}>
            Un objet
          </button>
          <button className={`btn grow ${steal === "argent" ? "primary" : ""}`} onClick={() => setSteal("argent")}>
            De l'argent
          </button>
        </div>
      )}
      {preview && (
        <div className="card center">
          <div className="small muted">Chance de réussite</div>
          <div className="dice-chance">{preview.chance} %</div>
          <div className="small" style={{ textAlign: "left" }}>
            {preview.factors.map((f) => (
              <div key={f.label} className="row">
                <span className="grow">{f.label}</span>
                <span className="mono">{f.label === "Base" ? f.value : `${f.value > 0 ? "+" : ""}${f.value}`}</span>
              </div>
            ))}
          </div>
          <div className="small muted" style={{ marginTop: ".4rem" }}>
            Un échec est définitif : vous ne pourrez plus retenter cela sur {name}. Tentatives restantes : {preview.attemptsLeft}.
          </div>
        </div>
      )}
      {(check.error || roll.error) && <p className="error">{check.error ?? roll.error}</p>}
      <div className="row">
        <button className="btn grow" onClick={onDone}>
          Annuler
        </button>
        {!preview ? (
          <button className="btn primary grow" disabled={check.busy || (kind === "soudoyer" && !Number(amount))} onClick={() => check.run()}>
            Voir ma chance
          </button>
        ) : (
          <button className="btn primary grow" disabled={roll.busy} onClick={() => roll.run()}>
            Lancer le dé
          </button>
        )}
      </div>
    </div>
  );
}

/** Animation du d100, puis verdict. */
export function DiceResult({ r, onDone }: { r: AttemptResult; onDone: () => void }) {
  const [shown, setShown] = useState(1);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      n++;
      setShown(1 + Math.floor(Math.random() * 100));
      if (n >= 14) {
        clearInterval(t);
        setShown(r.roll);
        setSettled(true);
        if (navigator.vibrate) navigator.vibrate(r.success ? [60, 40, 60] : 200);
      }
    }, 70);
    return () => clearInterval(t);
  }, [r]);
  return (
    <div className="stack center">
      <div className="small muted">
        {ATTEMPT_LABEL[r.kind as AttemptKind] ?? r.kind} · {r.target}
      </div>
      <div className={`dice ${settled ? (r.success ? "ok" : "ko") : "rolling"}`}>{shown}</div>
      <div className="small muted">
        Il fallait {r.chance} ou moins
      </div>
      {settled && (
        <>
          <h2 style={{ color: r.success ? "var(--ok)" : "var(--danger)" }}>{r.success ? "Réussite" : "Échec"}</h2>
          <p>{r.outcome}</p>
          <div className="small muted">Tentatives restantes ce chapitre : {r.attemptsLeft}</div>
          <button className="btn block" onClick={onDone}>
            OK
          </button>
        </>
      )}
    </div>
  );
}

function RecruitForm({ badge, name, onDone }: { badge: string; name: string; onDone: () => void }) {
  const { me } = usePlayer();
  const [sent, setSent] = useState(false);
  const send = useAction(async () => {
    await api("/api/recruit", { body: { badgeCode: badge }, idempotencyKey: uuid() });
    setSent(true);
  });
  if (!me?.me.camp) return null;
  return sent ? (
    <div className="stack center">
      <strong>Proposition envoyée à {name}.</strong>
      <div className="small muted">Vous serez prévenu de sa réponse.</div>
      <button className="btn block" onClick={onDone}>
        OK
      </button>
    </div>
  ) : (
    <div className="stack">
      <div className="small">
        Proposer à {name} de rejoindre <strong>{me.me.camp.name}</strong>. Attention : vous lui révélez votre camp.
      </div>
      {send.error && <p className="error">{send.error}</p>}
      <div className="row">
        <button className="btn grow" onClick={onDone}>
          Annuler
        </button>
        <button className="btn primary grow" disabled={send.busy} onClick={() => send.run()}>
          Proposer
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* JUST : dénoncer, examiner                                           */
/* ------------------------------------------------------------------ */

export function DenounceSection({ c }: { c: ContactView }) {
  const { me, refresh } = usePlayer();
  const [open, setOpen] = useState(false);
  const [camp, setCamp] = useState("");
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const send = useAction(async () => {
    await api("/api/denunciations", { body: { characterId: c.id, campId: camp, reason }, idempotencyKey: uuid() });
    setSent(true);
    await refresh();
  });
  if (!me || c.isMe || !me.camps.length || me.game.status !== "running") return null;
  if (c.level !== "identified" && c.level !== "dossier") return null;
  return (
    <Section title="Dénoncer">
      {sent ? (
        <div className="card small">Votre dénonciation est entre les mains de la Garde. Si elle est infondée, votre réputation en pâtira.</div>
      ) : !open ? (
        <button className="btn block" onClick={() => setOpen(true)}>
          Signaler {c.name ?? "ce citoyen"} à la Garde
        </button>
      ) : (
        <div className="card stack">
          <div className="small muted">Accusé d'appartenir à :</div>
          <div className="row wrap">
            {me.camps.map((k) => (
              <button key={k.id} className={`chip ${camp === k.id ? "accent" : ""}`} onClick={() => setCamp(k.id)}>
                {k.name}
              </button>
            ))}
          </div>
          <input className="input" placeholder="Votre preuve, votre soupçon" maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="small muted">Fondée : il est neutralisé et vous gagnez en réputation. Infondée : vous en perdez.</div>
          {send.error && <p className="error">{send.error}</p>}
          <div className="row">
            <button className="btn grow" onClick={() => setOpen(false)}>
              Annuler
            </button>
            <button className="btn danger grow" disabled={send.busy || !camp} onClick={() => send.run()}>
              Dénoncer
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}

const DENUNCIATION_STATE: Record<string, string> = {
  open: "En attente",
  founded: "Fondée",
  unfounded: "Infondée",
  dismissed: "Classée",
};

export function DenunciationsSection() {
  const { me, refresh } = usePlayer();
  const [verdict, setVerdict] = useState<Record<string, string>>({});
  const resolve = useAction(async (id: string, decision: "neutraliser" | "classer") => {
    const r = await api<{ state: string }>(`/api/denunciations/${id}/resolve`, { body: { decision }, idempotencyKey: uuid() });
    setVerdict((v) => ({ ...v, [id]: r.state }));
    await refresh();
  });
  if (!me) return null;
  const review = me.denunciationsToReview;
  const mine = me.myDenunciations;
  if (!review.length && !mine.length && !me.me.capabilities.includes("confirmer_denonciations")) return null;
  return (
    <>
      {me.me.capabilities.includes("confirmer_denonciations") && (
        <Section title="Dénonciations à examiner">
          {review.length === 0 && Object.keys(verdict).length === 0 ? (
            <Empty>Aucune dénonciation en attente.</Empty>
          ) : (
            <div className="list">
              {Object.entries(verdict).map(([id, st]) => (
                <div key={id} className={`card small ${st === "founded" ? "accent" : ""}`}>
                  Verdict : <strong>{DENUNCIATION_STATE[st]}</strong>
                  {st === "unfounded" && " — l'accusé n'était pas de ce camp."}
                </div>
              ))}
              {review.map((d) => (
                <div key={d.id} className="card stack">
                  <div>
                    <strong>{d.accuser}</strong> accuse <strong>{d.accused}</strong> d'appartenir à <strong>{d.campName}</strong>.
                  </div>
                  {d.reason && <div className="small muted">« {d.reason} »</div>}
                  <div className="small muted">Neutraliser à tort coûtera de la réputation au dénonciateur.</div>
                  <div className="row">
                    <button className="btn grow" disabled={resolve.busy} onClick={() => resolve.run(d.id, "classer")}>
                      Classer
                    </button>
                    <button className="btn danger grow" disabled={resolve.busy} onClick={() => resolve.run(d.id, "neutraliser")}>
                      Neutraliser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {resolve.error && <p className="error">{resolve.error}</p>}
        </Section>
      )}
      {mine.length > 0 && (
        <Section title="Mes dénonciations">
          <div className="list">
            {mine.map((d) => (
              <div key={d.id} className="card small row">
                <span className="grow">
                  {d.accused} · {d.campName}
                </span>
                <span className={`chip ${d.state === "founded" ? "ok" : d.state === "unfounded" ? "danger" : ""}`}>
                  {DENUNCIATION_STATE[d.state] ?? d.state}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* ECO : portefeuille                                                  */
/* ------------------------------------------------------------------ */

export function WalletSection() {
  const { me } = usePlayer();
  if (!me) return null;
  return (
    <Section title={`Portefeuille · ${fmt(me, me.me.money)}`}>
      {me.wallet.length === 0 ? (
        <Empty>Aucun mouvement. Payez quelqu'un en scannant son badge.</Empty>
      ) : (
        <div className="list">
          {me.wallet.map((t) => (
            <div key={t.id} className="card small row">
              <div className="grow">
                <strong>{t.amount > 0 ? `De ${t.other ?? "inconnu"}` : `À ${t.other ?? "inconnu"}`}</strong>
                {t.motive && <div className="muted">« {t.motive} »</div>}
              </div>
              <span className="mono" style={{ color: t.amount > 0 ? "var(--ok)" : "var(--danger)" }}>
                {t.amount > 0 ? "+" : "−"}
                {Math.abs(t.amount)} {me.currency.symbol}
              </span>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
