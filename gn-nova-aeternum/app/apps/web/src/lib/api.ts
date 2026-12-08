/**
 * Client HTTP : jeton de session, clés d'idempotence, erreurs lisibles en jeu.
 * Les mutations hors ligne passent par la file d'attente (outbox.ts).
 */
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export type SessionKind = "player" | "staff";
const KEY = { player: "civix.session", staff: "civix.staff" } as const;

export interface PlayerSession {
  sessionToken: string;
  playerId: string;
  gameId: string;
}
export interface StaffSession {
  sessionToken: string;
  role: string;
  name: string;
  gameId?: string;
}

export function getSession(kind: "player"): PlayerSession | null;
export function getSession(kind: "staff"): StaffSession | null;
export function getSession(kind: SessionKind) {
  try {
    const raw = localStorage.getItem(KEY[kind]);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function setSession(kind: SessionKind, s: PlayerSession | StaffSession | null) {
  if (s) localStorage.setItem(KEY[kind], JSON.stringify(s));
  else localStorage.removeItem(KEY[kind]);
}

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  as?: SessionKind;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const session = getSession((opts.as ?? "player") as "player");
  const headers: Record<string, string> = {};
  if (session) headers.Authorization = `Bearer ${session.sessionToken}`;
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(path, { method: opts.method ?? (body ? "POST" : "GET"), headers, body, signal: opts.signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("HORS_LIGNE", "Réseau civique indisponible.", 0);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const e = data?.error ?? { code: "ERREUR", message: `Erreur ${res.status}` };
    if (res.status === 401 && session && e.code !== "IDENTIFICATION") {
      setSession((opts.as ?? "player") as SessionKind, null);
      window.dispatchEvent(new Event("civix:logout"));
    }
    throw new ApiError(e.code, e.message, res.status);
  }
  return data as T;
}

export const isOffline = (e: unknown) => e instanceof ApiError && e.code === "HORS_LIGNE";
