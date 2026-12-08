import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { q } from "../db/db";
import { authPlayer, authStaff } from "../api/auth";
import { tvKey } from "../api/public";
import type { AppContext } from "../api/context";

/**
 * Temps réel : le serveur POUSSE seulement (invalidations, notifications, fil de régie).
 * Toutes les mutations passent par l'API REST (04 § 5.7).
 */
export function attachRealtime(httpServer: HttpServer, app: AppContext) {
  const io = new Server(httpServer, { path: "/rt", cors: { origin: true } });

  io.use(async (socket, next) => {
    try {
      const { token, kind, gameId, k } = socket.handshake.auth as Record<string, string>;
      if (kind === "tv") {
        if (!gameId || k !== tvKey(app.config.secret, gameId)) return next(new Error("unauthorized"));
        socket.data = { kind: "tv", gameId };
        return next();
      }
      if (kind === "staff") {
        const staff = await authStaff(app.pool, token ?? null);
        if (!staff || !gameId) return next(new Error("unauthorized"));
        socket.data = { kind: "staff", gameId, staffId: staff.staffId };
        return next();
      }
      const player = await authPlayer(app.pool, token ?? null);
      if (!player) return next(new Error("unauthorized"));
      socket.data = { kind: "player", gameId: player.gameId, playerId: player.playerId };
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on("connection", (socket) => {
    const d = socket.data as { kind: string; gameId: string; playerId?: string };
    if (d.kind === "player") {
      socket.join([`game:${d.gameId}`, `player:${d.playerId}`]);
      socket.on("presence:ping", () => {
        q(app.pool, "UPDATE players SET last_seen_at = now() WHERE id = $1", [d.playerId]).catch(() => {});
      });
    }
    if (d.kind === "staff") socket.join(`gm:${d.gameId}`);
    if (d.kind === "tv") socket.join(`tv:${d.gameId}`);
  });

  const unsubscribe = app.engine.bus.subscribe((e) => {
    switch (e.type) {
      case "invalidate":
        if (e.playerIds === "all") io.to(`game:${e.gameId}`).emit("state:invalidate", { version: e.version });
        else for (const id of e.playerIds) io.to(`player:${id}`).emit("state:invalidate", { version: e.version });
        io.to(`gm:${e.gameId}`).emit("gm:invalidate", { version: e.version });
        break;
      case "notify":
        io.to(`player:${e.playerId}`).emit("notify", e.entry);
        break;
      case "gm":
        io.to(`gm:${e.gameId}`).emit("gm:feed", { at: e.at, summary: e.summary });
        break;
      case "tv":
        io.to(`tv:${e.gameId}`).emit("tv:scene", e.scene);
        break;
    }
  });

  return { io, close: () => { unsubscribe(); io.close(); } };
}
