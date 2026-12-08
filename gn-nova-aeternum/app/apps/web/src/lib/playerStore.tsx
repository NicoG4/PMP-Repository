/**
 * État du joueur : une projection MeView, mise en cache (IndexedDB) pour l'ouverture hors ligne,
 * rafraîchie quand le serveur signale une invalidation (socket) ou au retour du réseau.
 */
import type { FeedEntry, MeView, ScanResult } from "@nova/shared";
import { del, get, set } from "idb-keyval";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { api, ApiError, getSession, setSession } from "./api";
import { enqueue, flush, onOutboxChange } from "./outbox";

const CACHE = "civix.me";

export interface PlayerStore {
  me: MeView | null;
  online: boolean;
  stale: boolean;
  pending: number;
  /** Notifications plein écran ou fortes en attente d'affichage. */
  alerts: FeedEntry[];
  dismissAlert: (id: number) => void;
  /** Résultats de scans rejoués depuis la file hors ligne. */
  deferred: { label: string; result: ScanResult | null; error: string | null }[];
  clearDeferred: () => void;
  refresh: () => Promise<void>;
  /** Mutation tolérante au hors-ligne : mise en file si le réseau manque. */
  mutate: <T>(path: string, body: unknown, label: string, key: string) => Promise<T | "queued">;
  logout: () => void;
}

const Ctx = createContext<PlayerStore | null>(null);
export const usePlayer = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("PlayerProvider manquant");
  return c;
};

export function PlayerProvider({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const [me, setMe] = useState<MeView | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [stale, setStale] = useState(false);
  const [pending, setPending] = useState(0);
  const [alerts, setAlerts] = useState<FeedEntry[]>([]);
  const [deferred, setDeferred] = useState<PlayerStore["deferred"]>([]);
  const version = useRef(0);
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    const run = (async () => {
      try {
        const view = await api<MeView>("/api/me/state");
        version.current = view.version;
        setMe(view);
        setStale(false);
        set(CACHE, view).catch(() => {});
      } catch (err) {
        if (err instanceof ApiError && err.code === "HORS_LIGNE") setStale(true);
        else throw err;
      }
    })();
    inflight.current = run;
    try {
      await run;
    } finally {
      inflight.current = null;
      if (again.current) {
        again.current = false;
        void refresh();
      }
    }
  }, []);

  const replay = useCallback(() => {
    void flush((item, result, error) => {
      if (item.path === "/api/scan") {
        setDeferred((d) => [...d, { label: item.label, result: (result as ScanResult) ?? null, error: error?.message ?? null }]);
      }
    }).then(refresh);
  }, [refresh]);

  // Ouverture : cache local d'abord (affichage immédiat), puis serveur.
  useEffect(() => {
    get<MeView>(CACHE).then((cached) => {
      if (cached && cached.me.playerId === getSession("player")?.playerId) {
        setMe((m) => m ?? cached);
        setStale(true);
      }
    });
    refresh().catch(() => {});
    return onOutboxChange(setPending);
  }, [refresh]);

  // Temps réel.
  useEffect(() => {
    const session = getSession("player");
    if (!session) return;
    const socket: Socket = io({ path: "/rt", auth: { token: session.sessionToken, kind: "player" }, transports: ["websocket", "polling"] });
    let timer: number | undefined;
    const debounced = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => refresh().catch(() => {}), 150);
    };
    socket.on("connect", () => {
      setOnline(true);
      replay();
    });
    socket.on("disconnect", () => setOnline(false));
    socket.on("state:invalidate", (p: { version: number }) => {
      if (p.version > version.current) debounced();
    });
    socket.on("notify", (entry: FeedEntry) => {
      // Le bulletin de vote s'affiche lui-même en plein écran : pas de double alerte.
      if (entry.level !== "info" && entry.kind !== "vote") setAlerts((a) => (a.some((x) => x.id === entry.id) ? a : [...a, entry]));
      if (navigator.vibrate && entry.level !== "info") navigator.vibrate(entry.level === "fullscreen" ? [80, 60, 80] : 60);
      debounced();
    });
    const ping = window.setInterval(() => socket.connected && socket.emit("presence:ping"), 60_000);
    const back = () => {
      if (document.visibilityState === "visible") refresh().catch(() => {});
    };
    document.addEventListener("visibilitychange", back);
    const on = () => replay();
    window.addEventListener("online", on);
    return () => {
      clearInterval(ping);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", on);
      socket.close();
    };
  }, [refresh, replay]);

  const mutate = useCallback(
    async <T,>(path: string, body: unknown, label: string, key: string): Promise<T | "queued"> => {
      try {
        const r = await api<T>(path, { body, idempotencyKey: key });
        refresh().catch(() => {});
        return r;
      } catch (err) {
        if (err instanceof ApiError && err.code === "HORS_LIGNE") {
          await enqueue(path, body, label, key);
          return "queued";
        }
        throw err;
      }
    },
    [refresh],
  );

  const logout = useCallback(() => {
    setSession("player", null);
    del(CACHE).catch(() => {});
    onLogout();
  }, [onLogout]);

  const value = useMemo<PlayerStore>(
    () => ({
      me,
      online,
      stale,
      pending,
      alerts,
      dismissAlert: (id) => setAlerts((a) => a.filter((x) => x.id !== id)),
      deferred,
      clearDeferred: () => setDeferred([]),
      refresh,
      mutate,
      logout,
    }),
    [me, online, stale, pending, alerts, deferred, refresh, mutate, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
