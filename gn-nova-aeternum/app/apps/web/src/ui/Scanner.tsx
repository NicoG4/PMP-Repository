import QrScanner from "qr-scanner";
import { useEffect, useRef, useState } from "react";

/** Extrait le code d'un contenu QR : URL « …/s/CODE » ou code brut. */
export function extractCode(raw: string): string {
  const m = raw.match(/\/s\/([A-Za-z0-9-]+)/);
  return (m ? m[1] : raw).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
}

/**
 * Caméra arrière + détection QR. Ne relance pas deux fois le même code dans un court délai.
 * En cas de refus de la caméra, le parent affiche la saisie manuelle.
 */
export function Scanner({ onCode, paused, hint }: { onCode: (code: string) => void; paused?: boolean; hint?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScanner | null>(null);
  const last = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const cb = useRef(onCode);
  cb.current = onCode;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!video.current) return;
    const s = new QrScanner(
      video.current,
      (r) => {
        const code = extractCode(r.data);
        const now = Date.now();
        if (!code || (code === last.current.code && now - last.current.at < 4000)) return;
        last.current = { code, at: now };
        navigator.vibrate?.(40);
        cb.current(code);
      },
      { preferredCamera: "environment", maxScansPerSecond: 8, returnDetailedScanResult: true },
    );
    scanner.current = s;
    s.start().catch((err) => {
      const msg = String(err?.message ?? err);
      setError(
        /permission|denied|NotAllowed/i.test(msg)
          ? "L'accès à la caméra a été refusé. Autorisez-le dans les réglages du navigateur, ou saisissez le code."
          : "Aucune caméra disponible. Saisissez le code imprimé sous le QR.",
      );
    });
    return () => {
      s.destroy();
      scanner.current = null;
    };
  }, []);

  useEffect(() => {
    const s = scanner.current;
    if (!s) return;
    if (paused) s.pause();
    else s.start().catch(() => {});
  }, [paused]);

  if (error) return <div className="card muted small">{error}</div>;
  return (
    <div className="scanner">
      <video ref={video} muted playsInline />
      <div className="frame" />
      <div className="hint">{hint ?? "Visez un code CIVIX"}</div>
    </div>
  );
}
