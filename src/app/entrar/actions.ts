"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, accessToken, checkPassword, passwordRequired } from "@/lib/access";
import { isHttps } from "@/lib/origin";

// tentativas erradas de todo mundo juntas: depois de 5, cada nova espera o dobro (até 15 min)
const falhas = { n: 0, ate: 0 };
const LIVRES = 5;

/** Confere a senha de VIRAL3D_SENHA e guarda um cookie de acesso por 30 dias. */
export async function login(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  if (!passwordRequired()) redirect("/painel");
  if (Date.now() < falhas.ate) return { error: "Muitas tentativas erradas. Espere um pouco e tente de novo." };
  if (!checkPassword(String(form.get("senha") ?? ""))) {
    falhas.n += 1;
    if (falhas.n > LIVRES) falhas.ate = Date.now() + Math.min(15 * 60_000, 1000 * 2 ** (falhas.n - LIVRES));
    await new Promise((r) => setTimeout(r, 800));
    return { error: "Senha incorreta." };
  }
  falhas.n = 0;
  // aberto por https (domínio próprio ou túnel da Cloudflare, que avisa pelo X-Forwarded-Proto): o cookie só viaja cifrado
  const secure = process.env.NODE_ENV === "production" && (isHttps(await headers()) || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https"));
  (await cookies()).set(COOKIE, accessToken(), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30 });
  const next = String(form.get("next") ?? "/painel");
  // só caminhos deste site: "//x" e "/\\x" levariam para outro domínio
  redirect(/^\/(?![/\\])/.test(next) ? next : "/painel");
}
