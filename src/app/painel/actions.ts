"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, MIN_PASSWORD, checkAccountPassword, createAccount, removeAccount, renameAccount, setAccountPassword } from "@/lib/access";
import { currentAccount, startSession } from "@/lib/session";
import { enqueueSkill } from "@/lib/jobs";
import { getModelo } from "@/lib/modelos";
import * as store from "@/lib/store";
import { connectEleven, disconnectEleven, elevenVoices, refreshEleven } from "@/lib/elevenlabs";
import { VOICES } from "@/lib/voices";
import { FORMATS_ATIVOS, aiOf } from "@/lib/content";

/** `id`: o que acabou de ser criado (para o recado oferecer "Abrir"). */
export type FormState = { error?: string; ok?: boolean; id?: string };

const knownVoice = (id: unknown): id is string => typeof id === "string" && (VOICES.some((v) => v.id === id) || elevenVoices().some((v) => v.id === id));

export async function createVideo(_: FormState, form: FormData): Promise<FormState> {
  const topic = String(form.get("topic") ?? "").trim();
  if (topic.length < 3) return { error: "Escreva um tema com pelo menos 3 letras." };
  const autopilot = form.get("autopilot") === "on";
  const channel = String(form.get("channel_id") ?? "");
  const modelo = getModelo(String(form.get("modelo") ?? ""));
  const id = store.createVideo({
    topic: topic.slice(0, 300),
    style: String(form.get("style") ?? "Isométrico"),
    format: modelo ? modelo.base : FORMATS_ATIVOS.some((f) => f.id === form.get("format")) ? String(form.get("format")) : "explicativo",
    modelo: modelo?.id ?? null,
    mode: form.get("mode") === "caprichado" ? "caprichado" : "rapido",
    channel_id: store.channels().some((c) => c.id === channel) ? channel : null,
    voice: knownVoice(form.get("voice")) ? String(form.get("voice")) : null,
    // "claude:<modelo>" / "codex:<modelo>" ou id do catálogo; vazio = automático
    ai: aiOf(String(form.get("ai") ?? "").trim())?.id ?? null,
    autopilot,
  });
  if (autopilot) enqueueSkill(id, "pesquisa");
  revalidatePath("/painel");
  return { ok: true, id };
}

export async function createChannel(_: FormState, form: FormData): Promise<FormState> {
  const handle = String(form.get("handle") ?? "").trim().replace(/^@/, "").slice(0, 60);
  if (handle.length < 2) return { error: "Informe o @ do perfil." };
  store.addChannel({ handle, palette: String(form.get("palette") ?? "#7cf3c5").slice(0, 20), style: String(form.get("style") ?? "Isométrico").slice(0, 40) });
  revalidatePath("/painel");
  revalidatePath("/painel/perfis");
  return { ok: true };
}

export async function deleteVideo(form: FormData) {
  store.deleteVideo(String(form.get("id")));
  revalidatePath("/painel");
}

/** Troca a senha da própria conta (Conta › Acesso). Os outros navegadores dessa conta caem no login. */
export async function savePassword(_: FormState, form: FormData): Promise<FormState> {
  const eu = await currentAccount();
  if (!eu) return { error: "Entre de novo para trocar a senha." };
  const atual = String(form.get("atual") ?? ""), nova = String(form.get("nova") ?? ""), repete = String(form.get("repete") ?? "");
  if (!checkAccountPassword(eu.id, atual)) {
    await new Promise((r) => setTimeout(r, 800));
    return { error: "A senha atual não confere." };
  }
  if (nova.length < MIN_PASSWORD) return { error: `A senha precisa de pelo menos ${MIN_PASSWORD} caracteres.` };
  if (nova !== repete) return { error: "As duas senhas não são iguais." };
  setAccountPassword(eu.id, nova);
  await startSession(eu.id); // quem trocou continua dentro
  return { ok: true };
}

/** Só o dono põe gente na equipe: nome, e-mail e uma senha para a pessoa entrar (ela troca depois). */
export async function addMember(_: FormState, form: FormData): Promise<FormState> {
  const eu = await currentAccount();
  if (eu?.papel !== "dono") return { error: "Só o dono do estúdio chama gente para a equipe." };
  const { conta, error } = createAccount({ nome: String(form.get("nome") ?? ""), email: String(form.get("email") ?? ""), senha: String(form.get("senha") ?? "") });
  if (!conta) return { error };
  revalidatePath("/painel/conta");
  return { ok: true, id: conta.id };
}

/** O dono troca a senha de alguém da equipe (quando a pessoa esquece). */
export async function resetMemberPassword(_: FormState, form: FormData): Promise<FormState> {
  const eu = await currentAccount();
  if (eu?.papel !== "dono") return { error: "Só o dono do estúdio troca a senha de outra pessoa." };
  const senha = String(form.get("senha") ?? "");
  if (senha.length < MIN_PASSWORD) return { error: `A senha precisa de pelo menos ${MIN_PASSWORD} caracteres.` };
  const id = String(form.get("id") ?? "");
  if (id === eu.id || !setAccountPassword(id, senha)) return { error: "Pessoa não encontrada." };
  return { ok: true };
}

export async function removeMember(form: FormData) {
  const eu = await currentAccount();
  if (eu?.papel !== "dono") return;
  removeAccount(String(form.get("id") ?? ""));
  revalidatePath("/painel/conta");
}

/** Sai neste navegador. */
export async function signOut() {
  (await cookies()).delete(COOKIE);
  redirect("/entrar");
}

export async function savePublishSettings(_: FormState, form: FormData): Promise<FormState> {
  const targets = TARGET_IDS.filter((t) => form.get(`target_${t}`) === "on");
  const time = String(form.get("post_time") ?? "18:00");
  if (!/^[0-2][0-9]:[0-5][0-9]$/.test(time)) return { error: "Horário inválido." };
  if (!targets.length) return { error: "Escolha pelo menos um destino." };
  const { setSetting } = await import("@/lib/db");
  setSetting("publish_settings", { auto_post: form.get("auto_post") === "on", targets, post_time: time, use_caption: form.get("use_caption") === "on" });
  revalidatePath("/painel/fluxo");
  return { ok: true };
}

/** Programa do agente (Claude Code ou Codex); vale a partir da próxima tarefa. */
export async function setEngine(form: FormData) {
  const engine = String(form.get("engine"));
  if (engine !== "claude" && engine !== "codex") return;
  // se a IA padrão era do outro programa, passa a ser o modelo padrão deste
  store.setEnginePref(engine);
  revalidatePath("/painel", "layout");
}

/** IA padrão do painel ("automático"). Vale também para as tarefas que já estão na fila. */
export async function setDefaultAi(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const raw = String(form.get("ai") ?? "").trim();
  if (raw && !aiOf(raw)) return { ok: false, error: "Essa IA não existe. Escolha uma da lista ou digite o nome do modelo sem espaços." };
  store.setAiDefault(raw || null);
  revalidatePath("/painel", "layout");
  return { ok: true };
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const nome = String(form.get("full_name") ?? "").trim().slice(0, 80);
  const eu = await currentAccount();
  if (eu) {
    if (!nome) return { error: "Escreva um nome." };
    renameAccount(eu.id, nome);
  }
  // o nome do dono também é o do estúdio (saudação, agente)
  if (!eu || eu.papel === "dono") store.setProfile({ name: nome || null });
  revalidatePath("/painel", "layout");
  return { ok: true };
}

export async function setDefaultVoice(voice: string): Promise<FormState> {
  if (!knownVoice(voice)) return { error: "Voz inválida." };
  store.setProfile({ voice });
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/* ------------------------------------------------------------------ ElevenLabs (narração com a conta da pessoa) */

export async function connectElevenLabs(_: FormState, form: FormData): Promise<FormState> {
  const key = String(form.get("api_key") ?? "").trim();
  if (!/^[\w-]{20,200}$/.test(key)) return { error: "Cole a chave da API da ElevenLabs (começa com sk_)." };
  try {
    await connectEleven(key);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não consegui conectar." };
  }
  revalidatePath("/painel", "layout");
  return { ok: true };
}

export async function refreshElevenLabs(): Promise<FormState> {
  try {
    await refreshEleven();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não consegui atualizar." };
  }
  revalidatePath("/painel", "layout");
  return { ok: true };
}

export async function disconnectElevenLabs(): Promise<FormState> {
  disconnectEleven();
  // a voz padrão era da ElevenLabs: volta para a padrão do catálogo
  if (store.profile().voice?.startsWith("elevenlabs:")) store.setProfile({ voice: null });
  revalidatePath("/painel", "layout");
  return { ok: true };
}

/* ------------------------------------------------------------------ redes e postagens */

export async function disconnectSocial(form: FormData) {
  store.deleteSocialAccount(String(form.get("provider")));
  revalidatePath("/painel", "layout");
}

const TARGET_IDS = ["instagram", "facebook", "tiktok", "youtube"];

export async function createPost(_: FormState, form: FormData): Promise<FormState> {
  const media_path = String(form.get("media_path") ?? "");
  const targets = TARGET_IDS.filter((t) => form.get(`target_${t}`) === "on");
  const when = String(form.get("when") ?? "now");
  const at = String(form.get("scheduled_at") ?? "");
  const { safeMediaPath } = await import("@/lib/media");
  if (!media_path || !safeMediaPath(media_path)) return { error: "Escolha um vídeo da biblioteca ou envie um arquivo." };
  if (!targets.length) return { error: "Escolha pelo menos uma rede." };

  let scheduled_at = new Date();
  if (when === "later") {
    // o campo vem no horário de Brasília, sem fuso
    scheduled_at = new Date(`${at}:00-03:00`);
    if (Number.isNaN(scheduled_at.getTime())) return { error: "Data e hora inválidas." };
    if (scheduled_at.getTime() < Date.now() - 60_000) return { error: "Escolha um horário no futuro." };
  }
  const video = String(form.get("video_id") ?? "");
  const id = store.createPost({
    video_id: video && store.getVideo(video) ? video : null,
    media_path,
    title: String(form.get("title") ?? "").slice(0, 100) || null,
    caption: String(form.get("caption") ?? "").slice(0, 2200),
    targets,
    scheduled_at: scheduled_at.toISOString(),
  });
  if (when === "now") {
    const { publishPost } = await import("@/lib/social");
    await publishPost(id);
  }
  revalidatePath("/painel/fluxo");
  return { ok: true };
}

export async function cancelPost(form: FormData) {
  const post = store.getPost(String(form.get("id")));
  if (post?.status === "queued") store.setPostStatus(post.id, "canceled");
  revalidatePath("/painel/fluxo");
}

export async function retryPost(form: FormData) {
  const id = String(form.get("id"));
  if (!store.getPost(id)) return;
  const { publishPost } = await import("@/lib/social");
  await publishPost(id);
  revalidatePath("/painel/fluxo");
}

/* ------------------------------------------------------------------ navegador local */

export async function openBrowser() {
  store.enqueueBrowserJob("browser", {});
  revalidatePath("/painel/navegador");
}

export async function setPostVia(form: FormData) {
  const via = form.get("via") === "api" ? "api" : "navegador";
  const { setSetting } = await import("@/lib/db");
  setSetting("post_via", via);
  revalidatePath("/painel", "layout");
}
