import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Acesso ao painel.
 * Sem senha: aberto, e o app só escuta em 127.0.0.1 (só este computador acessa).
 * Com senha: a de VIRAL3D_SENHA (servidor/VPS) ou a definida no painel, em Conta › Acesso.
 * A senha do painel fica em `dados/acesso.json` só como hash (scrypt); a sessão é um token assinado com validade.
 */
export const COOKIE = "viral3d_acesso";
export const SESSION_DAYS = 30;

const FILE = path.join(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ process.env.VIRAL3D_DATA ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "dados")), "acesso.json");

type Saved = { salt: string; hash: string; secret: string };
let cache: { mtime: number; saved: Saved | null } | null = null;

function saved(): Saved | null {
  let mtime = -1;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    cache = { mtime: -1, saved: null };
    return null;
  }
  if (cache && cache.mtime === mtime) return cache.saved;
  try {
    const j = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<Saved>;
    cache = { mtime, saved: j.salt && j.hash && j.secret ? { salt: j.salt, hash: j.hash, secret: j.secret } : null };
  } catch {
    cache = { mtime, saved: null };
  }
  return cache.saved;
}

const envPassword = () => process.env.VIRAL3D_SENHA?.trim() || "";
/** A senha vem do ambiente (não dá para trocar pelo painel)? */
export const passwordFromEnv = () => envPassword().length > 0;
export const passwordRequired = () => passwordFromEnv() || saved() !== null;

const hmac = (key: string, text: string) => createHmac("sha256", key).update(text).digest("base64url");
const equal = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const scrypt = (pass: string, salt: string) => scryptSync(pass, salt, 32).toString("base64url");

/** Chave que assina as sessões: muda quando a senha muda, então trocar a senha derruba todo mundo. */
function sessionKey(): string | null {
  const env = envPassword();
  if (env) return hmac(env, "viral3d-painel-v2");
  const s = saved();
  return s ? hmac(s.secret, s.hash) : null;
}

/** Token de sessão: "v2.<validade em segundos>.<assinatura>". */
export function accessToken() {
  const key = sessionKey();
  if (!key) return "";
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  return `v2.${exp}.${hmac(key, `sessao|${exp}`)}`;
}

export function validToken(value: string | undefined) {
  const key = sessionKey();
  if (!key) return true;
  const m = /^v2\.(\d{1,12})\.([\w-]{20,})$/.exec(value ?? "");
  if (!m || Number(m[1]) * 1000 < Date.now()) return false;
  return equal(m[2], hmac(key, `sessao|${m[1]}`));
}

export function checkPassword(input: string) {
  const env = envPassword();
  if (env) return equal(hmac("viral3d-compara", input), hmac("viral3d-compara", env));
  const s = saved();
  return s !== null && equal(scrypt(input, s.salt), s.hash);
}

export const MIN_PASSWORD = 8;

/** Define (ou, com null, remove) a senha do painel. Não vale quando a senha vem de VIRAL3D_SENHA. */
export function setPanelPassword(pass: string | null) {
  if (pass === null) {
    fs.rmSync(FILE, { force: true });
  } else {
    const salt = randomBytes(16).toString("base64url");
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ salt, hash: scrypt(pass, salt), secret: randomBytes(32).toString("base64url") }), { mode: 0o600 });
    fs.chmodSync(FILE, 0o600);
  }
  cache = null;
}
