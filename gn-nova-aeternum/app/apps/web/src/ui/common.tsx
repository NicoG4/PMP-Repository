import type { ContactRef } from "@nova/shared";
import QRCode from "qrcode";
import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "./icons";

export function Avatar({ c, size }: { c: Pick<ContactRef, "name" | "photoUrl"> | null; size?: "sm" | "lg" }) {
  const initials = c?.name
    ? c.name
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "?";
  return <span className={`avatar ${size ?? ""}`}>{c?.photoUrl ? <img src={c.photoUrl} alt="" loading="lazy" /> : initials}</span>;
}

export function QR({ value, label }: { value: string; label?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then(setSvg);
  }, [value]);
  return <div className="qr" role="img" aria-label={label ?? "Code QR"} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="row" style={{ justifyContent: "flex-end", marginBottom: ".4rem" }}>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function Section({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="section-title">
        <h2>{title}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function timeAgo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export function remaining(iso: string | null) {
  if (!iso) return null;
  const s = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Rafraîchit le composant à intervalle régulier (comptes à rebours). */
export function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export const STATUS_LABEL: Record<string, string> = {
  ko: "Hors de combat",
  arrested: "Arrêté·e",
  surveilled: "Sous surveillance",
  vote_suspended: "Droit de vote suspendu",
  access_suspended: "Accès suspendus",
  immune: "Immunité",
  paperwork: "Formulaire en attente",
};
export const TAG_LABEL: Record<string, string> = {
  ally: "Allié·e",
  suspect: "Suspect·e",
  wanted: "Recherché·e",
  to_recruit: "À recruter",
  distrust: "Méfiance",
};
export const TIER_LABEL: Record<string, string> = {
  major: "Rôle majeur",
  secondary: "Rôle secondaire",
  citizen: "Citoyen·ne",
};
