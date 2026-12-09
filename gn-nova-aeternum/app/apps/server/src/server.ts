import Fastify, { type FastifyError } from "fastify";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { existsSync } from "node:fs";
import path from "node:path";
import { ZodError } from "zod";
import type { Config } from "./config";
import type { Pool } from "./db/db";
import { Engine } from "./engine/context";
import { EventBus } from "./lib/events";
import { GameError } from "./lib/errors";
import { authPlayer, authStaff, bearer } from "./api/auth";
import type { AppContext } from "./api/context";
import { publicRoutes } from "./api/public";
import { playerRoutes } from "./api/player";
import { gmRoutes } from "./api/gm";
import { printRoutes } from "./api/print";
import { politicsRoutes } from "./api/politics";
import { attachRealtime } from "./realtime/socket";

export async function buildServer(config: Config, pool: Pool, opts: { logger?: boolean } = {}) {
  const bus = new EventBus();
  const engine = new Engine(pool, bus);
  const app: AppContext = { config, pool, engine };
  const fastify = Fastify({ logger: opts.logger ?? false, trustProxy: true, bodyLimit: 1_000_000 });
  await fastify.register(multipart, { limits: { fileSize: 12 * 1024 * 1024, files: 1 } });

  // Identification : un jeton de joueur ou d'organisation, selon la route.
  fastify.addHook("onRequest", async (req) => {
    if (!req.url.startsWith("/api/")) return;
    const token = bearer(req);
    if (!token) return;
    if (req.url.startsWith("/api/gm/")) (req as any).staff = await authStaff(pool, token);
    else (req as any).player = await authPlayer(pool, token);
  });

  fastify.setErrorHandler((err: FastifyError | GameError | ZodError, req, reply) => {
    if (err instanceof GameError) return reply.status(err.status).send({ error: { code: err.code, message: err.message } });
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: { code: "REQUETE_INVALIDE", message: err.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; ") } });
    }
    const status = (err as FastifyError).statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    return reply.status(status).send({
      error: { code: status >= 500 ? "ERREUR_451" : "REQUETE_INVALIDE", message: status >= 500 ? "Erreur 451 : cette information n'existe pas. Merci de ne pas l'avoir cherchée." : err.message },
    });
  });

  publicRoutes(fastify, app);
  playerRoutes(fastify, app);
  gmRoutes(fastify, app);
  printRoutes(fastify, app);
  politicsRoutes(fastify, app);

  // En production, le serveur sert aussi le client web compilé (une seule origine).
  if (config.webDir && existsSync(config.webDir)) {
    await fastify.register(fastifyStatic, {
      root: path.resolve(config.webDir),
      wildcard: true,
      cacheControl: false,
      // Les fichiers à empreinte (assets/) sont immuables ; la coquille et le service worker jamais mis en cache.
      setHeaders: (res, file) => {
        res.setHeader("Cache-Control", file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache");
      },
    });
    fastify.setNotFoundHandler((req, reply) => {
      const url = req.url.split("?")[0];
      // Une ressource absente (ancien build, API inconnue) ne doit jamais renvoyer la page HTML.
      if (url.startsWith("/api/") || url.startsWith("/rt") || /\.(js|mjs|css|map|png|jpe?g|svg|webp|ico|json|webmanifest|txt|woff2?)$/i.test(url)) {
        return reply.status(404).send({ error: { code: "INTROUVABLE", message: "Introuvable." } });
      }
      reply.header("Cache-Control", "no-cache");
      return reply.sendFile("index.html");
    });
  }

  await fastify.ready();
  const realtime = attachRealtime(fastify.server, app);
  fastify.addHook("onClose", async () => realtime.close());
  return { fastify, app, realtime };
}
