import "server-only";
import { cookies, headers } from "next/headers";
import { COOKIE, accessToken, sessionAccount, sessionDays, type Pessoa } from "@/lib/access";
import { isHttps } from "@/lib/origin";

/** Quem está usando o painel neste navegador (o proxy já barrou quem não entrou). */
export async function currentAccount(): Promise<Pessoa | null> {
  return sessionAccount((await cookies()).get(COOKIE)?.value);
}

/** Guarda a sessão da conta neste navegador. Por https (domínio ou túnel) o cookie só viaja cifrado. */
export async function startSession(id: string) {
  const secure = process.env.NODE_ENV === "production" && (isHttps(await headers()) || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https"));
  (await cookies()).set(COOKIE, accessToken(id), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * sessionDays() });
}
