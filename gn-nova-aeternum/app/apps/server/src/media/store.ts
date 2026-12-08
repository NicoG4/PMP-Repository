import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { hmac } from "../lib/crypto";
import { one, q, type Queryable } from "../db/db";

/** Redimensionne (512 px et vignette 128 px), supprime les métadonnées EXIF, stocke sur disque. */
export async function storePhoto(db: Queryable, mediaDir: string, gameId: string, input: Buffer) {
  const id = randomUUID();
  const dir = path.join(mediaDir, gameId);
  await mkdir(dir, { recursive: true });
  const base = sharp(input, { failOn: "error" }).rotate(); // applique l'orientation EXIF puis la supprime
  const full = await base.clone().resize(512, 512, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  const thumb = await base.clone().resize(128, 128, { fit: "cover" }).jpeg({ quality: 75 }).toBuffer();
  const file = path.join(gameId, `${id}.jpg`);
  const thumbFile = path.join(gameId, `${id}_t.jpg`);
  await writeFile(path.join(mediaDir, file), full);
  await writeFile(path.join(mediaDir, thumbFile), thumb);
  return one<{ id: string }>(
    db,
    "INSERT INTO media (id, game_id, path, thumb_path, mime, is_personal) VALUES ($1,$2,$3,$4,'image/jpeg',true) RETURNING id",
    [id, gameId, file, thumbFile],
  );
}

const WINDOW = 600; // secondes

/** URL signée valable 10 à 20 minutes ; l'expiration est arrondie pour que le navigateur puisse la mettre en cache. */
export function signedMediaUrl(secret: string, mediaId: string | null, thumb = false): string | null {
  if (!mediaId) return null;
  const exp = (Math.ceil(Date.now() / 1000 / WINDOW) + 1) * WINDOW;
  const sig = hmac(secret, `media:${mediaId}:${exp}`).slice(0, 22);
  return `/api/media/${mediaId}?exp=${exp}&sig=${sig}${thumb ? "&t=1" : ""}`;
}

export function verifyMediaSig(secret: string, mediaId: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  return hmac(secret, `media:${mediaId}:${exp}`).slice(0, 22) === sig;
}

/** Purge RGPD des photos personnelles d'une partie. */
export async function purgePersonalMedia(db: Queryable, mediaDir: string, gameId: string) {
  const rows = await q<{ id: string; path: string; thumb_path: string | null }>(
    db,
    "SELECT id, path, thumb_path FROM media WHERE game_id = $1 AND is_personal",
    [gameId],
  );
  for (const r of rows) {
    for (const p of [r.path, r.thumb_path]) if (p) await unlink(path.join(mediaDir, p)).catch(() => {});
  }
  await db.query("UPDATE players SET active_photo_id = NULL WHERE game_id = $1", [gameId]);
  await db.query("DELETE FROM media WHERE game_id = $1 AND is_personal", [gameId]);
  return rows.length;
}
