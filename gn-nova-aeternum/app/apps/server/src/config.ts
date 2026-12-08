import path from "node:path";

export interface Config {
  databaseUrl: string;
  /** Secret HMAC : jetons d'invitation, URL signées des médias. */
  secret: string;
  port: number;
  host: string;
  publicUrl: string;
  mediaDir: string;
  webDir: string | null;
}

export function loadConfig(env = process.env): Config {
  const secret = env.NOVA_SECRET ?? (env.NODE_ENV === "production" ? "" : "dev-secret-ne-pas-utiliser-en-production");
  if (!secret) throw new Error("NOVA_SECRET est obligatoire en production");
  return {
    databaseUrl: env.DATABASE_URL ?? "postgres://postgres@localhost:5432/nova",
    secret,
    port: Number(env.PORT ?? 3000),
    host: env.HOST ?? "0.0.0.0",
    publicUrl: (env.PUBLIC_URL ?? "http://localhost:5173").replace(/\/$/, ""),
    mediaDir: env.MEDIA_DIR ?? path.resolve("data/media"),
    webDir: env.WEB_DIR ?? null,
  };
}
