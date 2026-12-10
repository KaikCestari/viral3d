"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { chatForModelo, deleteChat, deleteModelo, getChat, retryChat, saveChatModelo, sendToChat } from "@/lib/modelos";
import type { ModeloChat } from "@/lib/panel-types";

const ID = /^[0-9a-f-]{36}$/;
const idOf = (v: unknown) => (typeof v === "string" && ID.test(v) ? v : null);

/** Manda a mensagem para a IA local (a resposta chega pela fila do agente). Sem `chatId`, começa uma conversa. */
export async function sendModeloMessage(chatId: string | null, text: string): Promise<{ chat?: ModeloChat; error?: string }> {
  const r = sendToChat(idOf(chatId), String(text ?? ""));
  return "fail" in r ? { error: r.fail } : { chat: r };
}

export async function modeloChatState(chatId: string): Promise<ModeloChat | null> {
  return getChat(idOf(chatId));
}

export async function retryModeloChat(chatId: string): Promise<ModeloChat | null> {
  const id = idOf(chatId);
  return id ? retryChat(id) : null;
}

export async function saveModelo(chatId: string): Promise<{ ok: boolean; id?: string; name?: string; error?: string }> {
  const id = idOf(chatId);
  const m = id ? saveChatModelo(id) : null;
  if (!m) return { ok: false, error: "Ainda não há um modelo para salvar nesta conversa." };
  revalidatePath("/painel", "layout");
  return { ok: true, id: m.id, name: m.name };
}

export async function removeModelo(form: FormData) {
  const id = idOf(form.get("id"));
  if (id) deleteModelo(id);
  revalidatePath("/painel", "layout");
}

/** Abre a conversa para ajustar um modelo salvo. */
export async function adjustModelo(form: FormData) {
  const id = idOf(form.get("id"));
  const chat = id ? chatForModelo(id) : null;
  redirect(chat ? `/painel/modelos/criar?c=${chat}` : "/painel/modelos");
}

export async function discardModeloChat(chatId: string) {
  const id = idOf(chatId);
  if (id) deleteChat(id);
}
