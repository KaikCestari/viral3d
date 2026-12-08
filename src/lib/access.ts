import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Acesso ao painel.
 * - Sem VIRAL3D_SENHA: aberto. O app só escuta em 127.0.0.1, então só este computador acessa.
 * - Com VIRAL3D_SENHA: pede a senha (para rodar em um servidor/VPS ou na rede).
 */
export const COOKIE = "viral3d_acesso";
export const password = () => process.env.VIRAL3D_SENHA?.trim() || "";
export const passwordRequired = () => password().length > 0;

const tokenFor = (pass: string) => createHmac("sha256", pass).update("viral3d-painel-v1").digest("base64url");

export const accessToken = () => tokenFor(password());

export function validToken(value: string | undefined) {
  if (!passwordRequired()) return true;
  if (!value) return false;
  const a = Buffer.from(value), b = Buffer.from(accessToken());
  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkPassword(input: string) {
  const a = Buffer.from(tokenFor(input)), b = Buffer.from(accessToken());
  return passwordRequired() && timingSafeEqual(a, b);
}
