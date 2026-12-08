import type { ScanResult } from "@nova/shared";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, uuid } from "../lib/api";
import { usePlayer } from "../lib/playerStore";
import { Icon } from "../ui/icons";
import { Scanner } from "../ui/Scanner";
import { ScanResultView } from "./ScanResult";

type Outcome = { result: ScanResult } | { queued: string } | { error: string };

function useScan() {
  const { mutate } = usePlayer();
  return async (code: string, source: "camera" | "manual" | "url"): Promise<Outcome> => {
    try {
      const r = await mutate<ScanResult>("/api/scan", { code, source }, `Code ${code}`, uuid());
      return r === "queued" ? { queued: code } : { result: r };
    } catch (err) {
      return { error: err instanceof ApiError ? err.message : "Lecture impossible." };
    }
  };
}

function OutcomeOverlay({ o, onClose }: { o: Outcome; onClose: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true">
      <div className="content">
        {"result" in o ? (
          <ScanResultView r={o.result} />
        ) : "queued" in o ? (
          <div className="stack center">
            <div className="result-icon">⧗</div>
            <h1>Code {o.queued} mémorisé</h1>
            <p className="muted">Pas de réseau. Il sera analysé automatiquement dès le retour de la connexion.</p>
          </div>
        ) : (
          <div className="stack center">
            <div className="result-icon">✕</div>
            <h1>Lecture refusée</h1>
            <p className="muted">{o.error}</p>
          </div>
        )}
      </div>
      <button className="btn primary block" onClick={onClose}>
        Continuer
      </button>
    </div>
  );
}

export function Scan() {
  const scan = useScan();
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const go = async (c: string, source: "camera" | "manual") => {
    if (busy) return;
    setBusy(true);
    setOutcome(await scan(c, source));
    setBusy(false);
  };
  return (
    <div className="stack">
      <h1>Scanner</h1>
      {!manual && <Scanner onCode={(c) => go(c, "camera")} paused={busy || !!outcome} />}
      <button className="btn block" onClick={() => setManual((m) => !m)}>
        <Icon name={manual ? "camera" : "keyboard"} size={20} />
        {manual ? "Revenir à la caméra" : "Saisir un code"}
      </button>
      {manual && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            go(code, "manual").then(() => setCode(""));
          }}
        >
          <input
            className="input code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            placeholder="ABC123"
            autoCapitalize="characters"
            autoComplete="off"
            autoFocus
            maxLength={12}
          />
          <button className="btn primary block" disabled={busy || code.length < 4}>
            Analyser
          </button>
        </form>
      )}
      {outcome && <OutcomeOverlay o={outcome} onClose={() => setOutcome(null)} />}
    </div>
  );
}

/** QR scanné avec l'appareil photo du téléphone : /s/:code ouvre directement l'application. */
export function ScanFromUrl() {
  const { code } = useParams();
  const nav = useNavigate();
  const scan = useScan();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !code) return;
    done.current = true;
    scan(code, "url").then(setOutcome);
  }, [code, scan]);
  if (!outcome) return <div className="empty">Analyse du code {code}…</div>;
  return <OutcomeOverlay o={outcome} onClose={() => nav("/", { replace: true })} />;
}
