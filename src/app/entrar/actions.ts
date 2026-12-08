"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, accessToken, checkPassword, passwordRequired } from "@/lib/access";
import { isHttps } from "@/lib/origin";

/** Confere a senha de VIRAL3D_SENHA e guarda um cookie de acesso por 30 dias. */
export async function login(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  if (!passwordRequired()) redirect("/painel");
  if (!checkPassword(String(form.get("senha") ?? ""))) {
    await new Promise((r) => setTimeout(r, 800)); // freia quem tenta adivinhar
    return { error: "Senha incorreta." };
  }
  // aberto por https (domínio próprio ou túnel da Cloudflare, que avisa pelo X-Forwarded-Proto): o cookie só viaja cifrado
  const secure = process.env.NODE_ENV === "production" && (isHttps(await headers()) || (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https"));
  (await cookies()).set(COOKIE, accessToken(), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 60 * 60 * 24 * 30 });
  const next = String(form.get("next") ?? "/painel");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/painel");
}
