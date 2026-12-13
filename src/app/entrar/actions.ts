"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  MIN_PASSWORD,
  canResetHere,
  checkLogin,
  checkServerPassword,
  createAccount,
  findByEmail,
  needsSetup,
  setAccountPassword,
  setupNeedsServerPassword,
} from "@/lib/access";
import { startSession } from "@/lib/session";
import { setProfile, profile } from "@/lib/store";

export type EntrarState = { error?: string; campo?: string };

// tentativas erradas de todo mundo juntas: depois de 5, cada nova espera o dobro (até 15 min)
const falhas = { n: 0, ate: 0 };
const LIVRES = 5;
const bloqueado = () => Date.now() < falhas.ate;
async function errou(): Promise<void> {
  falhas.n += 1;
  if (falhas.n > LIVRES) falhas.ate = Date.now() + Math.min(15 * 60_000, 1000 * 2 ** (falhas.n - LIVRES));
  await new Promise((r) => setTimeout(r, 800));
}
const ESPERE: EntrarState = { error: "Muitas tentativas erradas. Espere um pouco e tente de novo." };

// só caminhos deste site: "//x" e "/\\x" levariam para outro domínio
const destino = (form: FormData) => {
  const next = String(form.get("next") ?? "/painel");
  return /^\/(?![/\\])/.test(next) ? next : "/painel";
};
const txt = (form: FormData, k: string) => String(form.get(k) ?? "");

async function login(_: EntrarState, form: FormData): Promise<EntrarState> {
  if (needsSetup()) redirect("/entrar");
  if (bloqueado()) return ESPERE;
  const conta = checkLogin(txt(form, "email"), txt(form, "senha"));
  if (!conta) {
    await errou();
    return { error: "E-mail ou senha não conferem.", campo: "senha" };
  }
  falhas.n = 0;
  await startSession(conta.id);
  redirect(destino(form));
}

/** A primeira conta, criada na tela de entrar. Se o painel já tinha senha (VIRAL3D_SENHA ou a antiga), ela é pedida. */
async function createFirstAccount(_: EntrarState, form: FormData): Promise<EntrarState> {
  if (!needsSetup()) redirect("/entrar");
  if (setupNeedsServerPassword()) {
    if (bloqueado()) return ESPERE;
    if (!checkServerPassword(txt(form, "servidor"))) {
      await errou();
      return { error: "Essa senha não confere.", campo: "servidor" };
    }
    falhas.n = 0;
  }
  const senha = txt(form, "senha");
  if (senha.length < MIN_PASSWORD) return { error: `Use pelo menos ${MIN_PASSWORD} caracteres.`, campo: "senha" };
  const { conta, error } = createAccount({ nome: txt(form, "nome"), email: txt(form, "email"), senha });
  if (!conta) return { error, campo: /e-mail/i.test(error ?? "") ? "email" : "nome" };
  if (!profile().name?.trim()) setProfile({ name: conta.nome });
  await startSession(conta.id);
  // primeira vez: mostra a instalação básica (voz, legendas, renderizador) sendo preparada
  const next = destino(form);
  redirect(next === "/painel" ? "/painel/instalacao" : next);
}

/** "Esqueci a senha": só no próprio computador (veja canResetHere). */
async function resetPassword(_: EntrarState, form: FormData): Promise<EntrarState> {
  if (!canResetHere(await headers())) return { error: "Por aqui não dá: peça para o dono da conta trocar a senha." };
  if (bloqueado()) return ESPERE;
  const conta = findByEmail(txt(form, "email"));
  if (!conta) {
    await errou();
    return { error: "Não achei uma conta com esse e-mail.", campo: "email" };
  }
  const senha = txt(form, "senha");
  if (senha.length < MIN_PASSWORD) return { error: `Use pelo menos ${MIN_PASSWORD} caracteres.`, campo: "senha" };
  setAccountPassword(conta.id, senha);
  falhas.n = 0;
  await startSession(conta.id);
  redirect(destino(form));
}

/** A tela de entrar manda tudo para cá; o campo "modo" diz o que fazer. */
export async function entrar(state: EntrarState, form: FormData): Promise<EntrarState> {
  const modo = form.get("modo");
  if (modo === "criar") return createFirstAccount(state, form);
  if (modo === "nova") return resetPassword(state, form);
  return login(state, form);
}
