import "server-only";
import { z } from "zod";
import { all, get, json, now, run, uuid } from "@/lib/db";
import { FORMATS, FORMATS_ATIVOS, type FormatId } from "@/lib/content";
import type { ChatMsg, Modelo, ModeloChat, ModeloDraft } from "@/lib/panel-types";
import { formatBrief } from "@/lib/skills-ai";

/*
 * Modelos próprios: um formato criado pela pessoa em cima de um dos formatos prontos (que continua cuidando
 * do render). Quem escreve o modelo é a IA local, numa conversa: cada mensagem vira uma tarefa de texto para
 * o agente, que devolve a resposta e, quando já dá, o modelo preenchido.
 */

/** Um modelo novo só pode usar um visual 3D; os salvos antes com um visual 2D continuam valendo. */
const BASES = FORMATS_ATIVOS.map((f) => f.id) as [FormatId, ...FormatId[]];
const BASES_SALVAS = FORMATS.map((f) => f.id);

const Draft = z.object({
  name: z.string().describe("Nome curto do modelo, de 2 a 4 palavras, como apareceria num botão"),
  desc: z.string().describe("Uma frase que diz como é o vídeo deste modelo"),
  base: z.enum(BASES).describe("O visual pronto que mais combina (um dos ids da lista)"),
  emoji: z.string().describe("Um emoji que represente o modelo"),
  script: z.string().describe("Instruções para quem escreve o roteiro: tom de voz, pessoa (eu/você/narrador), como abrir, a ordem das partes, como fechar e a chamada final. Com uma ou duas frases de exemplo entre aspas"),
  scenes: z.string().describe("Como o roteiro se divide em cenas (uma frase)"),
  visual: z.string().describe("O que aparece na tela em cada cena, dentro do que o visual escolhido consegue fazer"),
  min_seconds: z.number().describe("Duração mínima do vídeo, em segundos (de 20 a 150)"),
  max_seconds: z.number().describe("Duração máxima do vídeo, em segundos (de 30 a 180)"),
  example_topic: z.string().describe("Um tema de exemplo que renderia um bom vídeo neste modelo"),
});

export const ModeloReply = z.object({
  reply: z.string().describe("O que você responde para a pessoa, em texto simples"),
  modelo: Draft.nullable().describe("O modelo completo assim que der para propor; null enquanto ainda falta entender o pedido"),
});

const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const firstEmoji = (s: string) => Array.from(s.trim())[0] ?? "✨";

function cleanDraft(d: z.infer<typeof Draft>): ModeloDraft | null {
  const name = clip(d.name, 40), script = clip(d.script, 2500);
  if (!name || script.length < 20) return null;
  const min = Math.max(20, Math.min(150, Math.round(d.min_seconds) || 35));
  const max = Math.max(min + 10, Math.min(180, Math.round(d.max_seconds) || 60));
  return {
    name,
    desc: clip(d.desc, 200),
    base: BASES.includes(d.base) ? d.base : "explicativo",
    emoji: firstEmoji(d.emoji),
    script,
    scenes: clip(d.scenes, 400),
    visual: clip(d.visual, 1200),
    min,
    max,
    example: clip(d.example_topic, 140),
  };
}

/* ------------------------------------------------ modelos salvos */
type ModeloRaw = { id: string; name: string; descr: string; base: string; emoji: string; brief: string };
const toModelo = (m: ModeloRaw): Modelo => {
  const b = json<Partial<ModeloDraft>>(m.brief, {});
  return {
    id: m.id,
    name: m.name,
    desc: m.descr,
    base: (BASES_SALVAS.includes(m.base as FormatId) ? m.base : "explicativo") as FormatId,
    emoji: m.emoji,
    script: b.script ?? "",
    scenes: b.scenes ?? "",
    visual: b.visual ?? "",
    min: b.min ?? 35,
    max: b.max ?? 60,
    example: b.example ?? "",
  };
};

export const modelos = () => all<ModeloRaw>("select * from modelos order by created_at desc").map(toModelo);
export function getModelo(id: string | null | undefined): Modelo | null {
  if (!id) return null;
  const m = get<ModeloRaw>("select * from modelos where id = ?", id);
  return m ? toModelo(m) : null;
}
export const deleteModelo = (id: string) => {
  run("delete from modelos where id = ?", id);
  run("delete from modelo_chats where modelo_id = ?", id);
};

function writeModelo(id: string | null, d: ModeloDraft): string {
  const brief = JSON.stringify({ script: d.script, scenes: d.scenes, visual: d.visual, min: d.min, max: d.max, example: d.example });
  if (id && get("select id from modelos where id = ?", id)) {
    run("update modelos set name = ?, descr = ?, base = ?, emoji = ?, brief = ? where id = ?", d.name, d.desc, d.base, d.emoji, brief, id);
    return id;
  }
  const fresh = uuid();
  run("insert into modelos (id, name, descr, base, emoji, brief, created_at) values (?, ?, ?, ?, ?, ?, ?)", fresh, d.name, d.desc, d.base, d.emoji, brief, now());
  return fresh;
}

/* ------------------------------------------------ conversa */
type ChatRaw = { id: string; messages: string; draft: string | null; status: string; error: string | null; job_id: string | null; modelo_id: string | null };
const sameDraft = (a: ModeloDraft, b: ModeloDraft) => (Object.keys(a) as (keyof ModeloDraft)[]).every((k) => a[k] === b[k]);

const toChat = (c: ChatRaw): ModeloChat => {
  const draft = c.draft ? json<ModeloDraft | null>(c.draft, null) : null;
  const stored = draft && c.modelo_id ? getModelo(c.modelo_id) : null;
  return {
    id: c.id,
    messages: json<ChatMsg[]>(c.messages, []),
    draft,
    saved: Boolean(draft && stored && sameDraft(draft, stored)),
    status: (["idle", "queued", "running", "error"].includes(c.status) ? c.status : "idle") as ModeloChat["status"],
    error: c.error,
    modelo_id: c.modelo_id,
  };
};

export function getChat(id: string | null | undefined): ModeloChat | null {
  if (!id) return null;
  const c = get<ChatRaw>("select * from modelo_chats where id = ?", id);
  return c ? toChat(c) : null;
}

export const MAX_MESSAGE = 2000;
const MAX_TURNS = 60;

/** Guarda a mensagem e põe a conversa na fila do agente. Sem `chatId`, começa uma conversa. */
export function sendToChat(chatId: string | null, text: string): ModeloChat | { fail: string } {
  const body = text.trim().slice(0, MAX_MESSAGE);
  if (!body) return { fail: "Escreva uma mensagem." };
  let chat = getChat(chatId);
  if (!chat) {
    const id = uuid();
    run("insert into modelo_chats (id, created_at, updated_at) values (?, ?, ?)", id, now(), now());
    chat = getChat(id)!;
  }
  if (chat.status === "queued" || chat.status === "running") return { fail: "Espere a resposta chegar antes de mandar outra mensagem." };
  if (chat.messages.length >= MAX_TURNS) return { fail: "Esta conversa ficou longa demais. Salve o modelo ou comece outra." };
  const messages = [...chat.messages, { role: "user", text: body } satisfies ChatMsg];
  run("update modelo_chats set messages = ?, status = 'queued', error = null, job_id = ?, started_at = null, updated_at = ? where id = ?", JSON.stringify(messages), uuid(), now(), chat.id);
  return getChat(chat.id)!;
}

/** Tenta de novo a última mensagem (depois de um erro). */
export function retryChat(chatId: string): ModeloChat | null {
  const chat = getChat(chatId);
  if (!chat) return null;
  if (chat.status === "error" && chat.messages.at(-1)?.role === "user") {
    run("update modelo_chats set status = 'queued', error = null, job_id = ?, started_at = null, updated_at = ? where id = ?", uuid(), now(), chatId);
  }
  return getChat(chatId);
}

/** Conversa para ajustar um modelo que já existe: salvar atualiza o mesmo modelo. */
export function chatForModelo(modeloId: string): string | null {
  const m = getModelo(modeloId);
  if (!m) return null;
  const open = get<{ id: string }>("select id from modelo_chats where modelo_id = ? order by updated_at desc limit 1", modeloId);
  if (open) return open.id;
  const id = uuid();
  const { id: _id, ...draft } = m;
  void _id;
  const hello: ChatMsg = { role: "ai", text: `Este é o seu modelo “${m.name}”. Me diz o que você quer mudar nele.` };
  run("insert into modelo_chats (id, messages, draft, modelo_id, created_at, updated_at) values (?, ?, ?, ?, ?, ?)", id, JSON.stringify([hello]), JSON.stringify(draft), modeloId, now(), now());
  return id;
}

export const deleteChat = (id: string) => run("delete from modelo_chats where id = ? and status != 'running'", id);

/** Salva o rascunho da conversa como modelo (ou atualiza o modelo que a conversa já criou). */
export function saveChatModelo(chatId: string): Modelo | null {
  const chat = getChat(chatId);
  if (!chat?.draft) return null;
  const id = writeModelo(chat.modelo_id, chat.draft);
  run("update modelo_chats set modelo_id = ?, updated_at = ? where id = ?", id, now(), chatId);
  return getModelo(id);
}

/* ------------------------------------------------ tarefa para o agente */
const schemaOf = () => {
  const { $schema: _draft, ...rest } = z.toJSONSchema(ModeloReply) as Record<string, unknown>;
  void _draft;
  return rest;
};

function promptOf(chat: ModeloChat): string {
  const bases = FORMATS_ATIVOS.map((f) => `- "${f.id}" · ${f.name}: ${formatBrief(f.id).visual}`).join("\n");
  const talk = chat.messages.slice(-30).map((m) => `${m.role === "user" ? "PESSOA" : "VOCÊ"}: ${m.text}`).join("\n\n");
  return `Você é o assistente do Viral3D que ajuda a pessoa a criar o próprio modelo de vídeo. O Viral3D é um estúdio que transforma um tema em um vídeo vertical curto (Reels, TikTok, Shorts), narrado e todo animado. Um "modelo" é a receita que a pessoa escolhe antes de escrever o tema: ele define o jeito do roteiro (tom, estrutura, abertura, fecho), o tamanho e o que aparece na tela. Depois de salvo, o modelo aparece ao lado dos modelos prontos e serve para qualquer tema.

O que o estúdio consegue fazer (seja honesto sobre isso):
- Todo vídeo é animação com narração por voz neural e a legenda da fala. Não há filmagem, foto real, rosto de pessoa real nem imagem gerada por IA.
- O visual sai de um destes visuais prontos. O modelo novo escolhe UM como base e muda o roteiro e a direção do que aparece:
${bases}
- Se a pessoa pedir algo que nenhum visual faz (vídeo realista, gameplay, tela de celular gravada, pessoa de verdade), diga em uma frase que isso ainda não dá e ofereça o mais parecido.

Como conversar:
- Fale como um colega criativo: português simples, mensagens curtas (até 4 linhas), sem listas longas. Responda no idioma em que a pessoa escrever.
- Nunca use termos técnicos nem cite como você funciona por dentro: nada de "JSON", "prompt", "skill", "renderizador", "campo" ou os ids dos visuais. Chame os visuais pelo nome.
- Faça no máximo uma pergunta por mensagem, e só quando a resposta mudar o modelo de verdade (nicho ou público, tom, tamanho, como termina). Se a pessoa já descreveu bem o que quer, não pergunte: proponha.
- Em geral, depois de uma ou duas respostas da pessoa você já consegue propor. Quando propuser, preencha "modelo" e, na resposta, resuma em duas ou três linhas como o vídeo vai ser e pergunte se ela quer ajustar algo. Ela vê um cartão com o modelo e um botão para salvar: não repita todos os detalhes.
- Depois de propor, mande "modelo" completo em TODAS as respostas seguintes, já com os ajustes pedidos. Se nada mudou, repita o mesmo.
- Se a pessoa mandar um link, você não consegue abrir: peça para ela contar em uma frase como é o vídeo de referência (o que aparece, como fala, quanto dura).

Como escrever o modelo:
- "script" é o mais importante: são as instruções que o roteirista vai seguir em todo vídeo deste modelo. Escreva de forma concreta e reutilizável para qualquer tema: quem fala e com quem, o tom, como é a primeira frase, a ordem das partes, o ritmo das frases, como termina e qual é a chamada final. Inclua uma ou duas frases de exemplo entre aspas. Não cite um tema específico como regra.
- "visual" descreve o que aparece na tela usando só o que o visual escolhido faz.
- Vídeo curto prende mais: prefira de 35 a 60 segundos, a não ser que a pessoa peça outro tamanho.
- Tudo o que o modelo descreve tem de continuar verdadeiro: nada de inventar fatos, prometer resultado ou imitar uma pessoa ou marca real.

${chat.draft ? `Modelo proposto até agora:\n${JSON.stringify({ name: chat.draft.name, desc: chat.draft.desc, base: chat.draft.base, emoji: chat.draft.emoji, script: chat.draft.script, scenes: chat.draft.scenes, visual: chat.draft.visual, min_seconds: chat.draft.min, max_seconds: chat.draft.max, example_topic: chat.draft.example }, null, 2)}\n\n` : ""}Conversa até aqui:

${talk}

Escreva a sua próxima resposta. Responda somente com um objeto JSON válido, sem texto antes ou depois e sem bloco de código, seguindo este JSON Schema:
${JSON.stringify(schemaOf())}`;
}

/** Próxima conversa esperando resposta, já marcada como rodando. */
export function claimChatTurn(): { id: string; prompt: string; schema: Record<string, unknown> } | null {
  const c = get<ChatRaw>("select * from modelo_chats where status = 'queued' and job_id is not null order by updated_at limit 1");
  if (!c) return null;
  run("update modelo_chats set status = 'running', started_at = ? where id = ? and status = 'queued'", now(), c.id);
  return { id: c.job_id!, prompt: promptOf(toChat(c)), schema: schemaOf() };
}

export const chatTurnRunning = (jobId: string) => Boolean(get("select id from modelo_chats where job_id = ? and status = 'running'", jobId));

export function finishChatTurn(jobId: string, output: unknown, error: string | null) {
  const c = get<ChatRaw>("select * from modelo_chats where job_id = ? and status = 'running'", jobId);
  if (!c) return;
  const parsed = error ? null : ModeloReply.safeParse(output);
  if (!parsed?.success || !parsed.data.reply.trim()) {
    run("update modelo_chats set status = 'error', error = ?, updated_at = ? where id = ?", (error ?? "A resposta veio em um formato inesperado.").slice(0, 300), now(), c.id);
    return;
  }
  const chat = toChat(c);
  const draft = parsed.data.modelo ? (cleanDraft(parsed.data.modelo) ?? chat.draft) : chat.draft;
  const messages = [...chat.messages, { role: "ai", text: parsed.data.reply.trim().slice(0, 4000) } satisfies ChatMsg];
  run("update modelo_chats set messages = ?, draft = ?, status = 'idle', error = null, updated_at = ? where id = ?", JSON.stringify(messages), draft ? JSON.stringify(draft) : null, now(), c.id);
}

/** Conversa parada há muito tempo com o agente: libera para tentar de novo. */
export function expireChatTurns() {
  const ago = new Date(Date.now() - 8 * 60_000).toISOString();
  run("update modelo_chats set status = 'error', error = 'A IA não respondeu a tempo.', updated_at = ? where status = 'running' and started_at < ?", now(), ago);
}
