import { EventEmitter } from "node:events";
import type { FeedEntry } from "@nova/shared";

/** Événements publiés APRÈS le commit d'une transaction du moteur. */
export type DomainEvent =
  | { type: "invalidate"; gameId: string; playerIds: string[] | "all"; version: number }
  | { type: "notify"; gameId: string; playerId: string; entry: FeedEntry }
  | { type: "gm"; gameId: string; at: string; summary: string }
  | { type: "tv"; gameId: string; scene: unknown };

export class EventBus {
  private emitter = new EventEmitter();
  constructor() {
    this.emitter.setMaxListeners(100);
  }
  publish(events: DomainEvent[]) {
    for (const e of events) this.emitter.emit("event", e);
  }
  subscribe(fn: (e: DomainEvent) => void): () => void {
    this.emitter.on("event", fn);
    return () => this.emitter.off("event", fn);
  }
}
