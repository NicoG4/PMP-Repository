/**
 * File d'attente des actions faites hors ligne (scans, votes, validations).
 * Chaque action porte une clé d'idempotence : la rejouer deux fois n'a aucun effet de bord.
 */
import { get, set } from "idb-keyval";
import { api, ApiError, uuid } from "./api";

export interface Pending {
  key: string;
  path: string;
  body: unknown;
  label: string;
  at: number;
}

const STORE = "civix.outbox";
let flushing = false;
const listeners = new Set<(n: number) => void>();

async function read(): Promise<Pending[]> {
  return (await get<Pending[]>(STORE)) ?? [];
}
async function write(items: Pending[]) {
  await set(STORE, items);
  listeners.forEach((l) => l(items.length));
}

export function onOutboxChange(l: (n: number) => void) {
  listeners.add(l);
  read().then((i) => l(i.length));
  return () => {
    listeners.delete(l);
  };
}

export async function enqueue(path: string, body: unknown, label: string, key = uuid()) {
  const items = await read();
  if (!items.some((i) => i.key === key)) items.push({ key, path, body, label, at: Date.now() });
  await write(items);
}

/** Rejoue la file. Retourne les résultats des actions passées (pour les afficher). */
export async function flush(onResult?: (p: Pending, result: unknown, error?: ApiError) => void) {
  if (flushing) return;
  flushing = true;
  try {
    let items = await read();
    for (const item of [...items]) {
      try {
        const r = await api(item.path, { body: item.body, idempotencyKey: item.key });
        onResult?.(item, r);
      } catch (err) {
        if (err instanceof ApiError && err.code === "HORS_LIGNE") break;
        // Refus définitif (code inconnu, vote clos…) : on l'annonce et on l'abandonne.
        onResult?.(item, null, err as ApiError);
      }
      items = items.filter((i) => i.key !== item.key);
      await write(items);
    }
  } finally {
    flushing = false;
  }
}
