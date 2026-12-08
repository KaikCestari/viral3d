import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR, localSecret } from "@/lib/db";

/** Caminho relativo seguro dentro de dados/media (sem "..", sem barra inicial). */
export function safeMediaPath(rel: string): string | null {
  if (!/^[\w-]+(\/[\w.-]+)+$/.test(rel) || rel.split("/").some((p) => p === ".." || p.startsWith("."))) return null;
  const full = path.resolve(/*turbopackIgnore: true*/ MEDIA_DIR, rel);
  return full.startsWith(MEDIA_DIR + path.sep) ? full : null;
}

export const mediaUrl = (rel: string) => `/api/media/${rel}`;

/**
 * Link assinado e temporário: serve para serviços de fora (ex.: a Meta baixar o vídeo para publicar)
 * acessarem um arquivo sem a senha do painel. Só funciona se o site tiver endereço público.
 */
export function signedMediaUrl(rel: string, origin: string, seconds = 7200) {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  const sig = createHmac("sha256", localSecret()).update(`${rel}:${exp}`).digest("base64url");
  return `${origin}/api/media/${rel}?exp=${exp}&sig=${sig}`;
}

export function validSignature(rel: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const want = createHmac("sha256", localSecret()).update(`${rel}:${exp}`).digest();
  const got = Buffer.from(sig, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

export function readMedia(rel: string): Buffer | null {
  const full = safeMediaPath(rel);
  return full && fs.existsSync(/*turbopackIgnore: true*/ full) ? fs.readFileSync(/*turbopackIgnore: true*/ full) : null;
}

export function writeMedia(rel: string, data: Buffer) {
  const full = safeMediaPath(rel);
  if (!full) throw new Error("caminho inválido");
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, data);
}

export const MIME: Record<string, string> = { ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".jpg": "image/jpeg", ".png": "image/png", ".webm": "video/webm", ".mov": "video/quicktime" };
