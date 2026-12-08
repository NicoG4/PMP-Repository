/**
 * Régie : session d'organisation, partie courante et rafraîchissement temps réel.
 * Le serveur pousse « gm:invalidate » à chaque changement d'état : les écrans se rechargent.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io } from "socket.io-client";
import { api, ApiError, getSession, type RequestOptions } from "../lib/api";

export const sapi = <T,>(path: string, opts: RequestOptions = {}) => api<T>(path, { ...opts, as: "staff" });

interface StaffCtx {
  gameId: string;
  role: string;
  name: string;
  version: number;
  connected: boolean;
  live: { at: string; summary: string }[];
}
const Ctx = createContext<StaffCtx | null>(null);
export const useStaff = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("StaffProvider manquant");
  return c;
};

export function StaffProvider({ gameId, children }: { gameId: string; children: ReactNode }) {
  const session = getSession("staff")!;
  const [version, setVersion] = useState(0);
  const [connected, setConnected] = useState(false);
  const [live, setLive] = useState<StaffCtx["live"]>([]);
  useEffect(() => {
    const socket = io({ path: "/rt", auth: { token: session.sessionToken, kind: "staff", gameId } });
    let t: number | undefined;
    const bump = () => {
      clearTimeout(t);
      t = window.setTimeout(() => setVersion((v) => v + 1), 300);
    };
    socket.on("connect", () => {
      setConnected(true);
      bump();
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("gm:invalidate", bump);
    socket.on("gm:feed", (e: { at: string; summary: string }) => {
      setLive((l) => [e, ...l].slice(0, 100));
      bump();
    });
    // Filet de sécurité si un événement est perdu.
    const poll = window.setInterval(bump, 20_000);
    return () => {
      clearInterval(poll);
      clearTimeout(t);
      socket.close();
    };
  }, [gameId, session.sessionToken]);
  return <Ctx.Provider value={{ gameId, role: session.role, name: session.name, version, connected, live }}>{children}</Ctx.Provider>;
}

/** Charge une ressource de régie et la recharge à chaque invalidation. */
export function useStaffData<T>(path: string | null) {
  const { version } = useStaff();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState(0);
  const current = useRef(path);
  current.current = path;
  useEffect(() => {
    if (!path) return;
    let alive = true;
    sapi<T>(path)
      .then((d) => {
        if (alive && current.current === path) {
          setData(d);
          setError(null);
        }
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : "Erreur"));
    return () => {
      alive = false;
    };
  }, [path, version, local]);
  const reload = useCallback(() => setLocal((n) => n + 1), []);
  return { data, error, reload };
}
