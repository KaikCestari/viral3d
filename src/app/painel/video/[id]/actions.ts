"use server";

import { revalidatePath } from "next/cache";
import { SKILLS, aiOf, dependents, type SkillSlug } from "@/lib/content";
import { enqueueNext, enqueueSkill, videoContext } from "@/lib/jobs";
import { onlineEngine } from "@/lib/panel-data";
import type { JobState } from "@/lib/panel-types";
import { LEGACY_SCENES_ERROR } from "@/lib/scene-graph";
import { EDITABLE, JOB_KIND, Schemas, SkillError, apiChoice, hasLegacyScenes, isAiSkill, runSkill } from "@/lib/skills-ai";
import * as store from "@/lib/store";

export type RunResult = { ok: true; jobId?: string } | { ok: false; error: string; needsComputer?: boolean };
export type EditResult = { ok: true; stale: SkillSlug[] } | { ok: false; error: string };
export type { JobState };

// Reserva: com AI_SERVER_FALLBACK=1 e ANTHROPIC_API_KEY, as etapas de texto rodam pela API (pago por você).
const SERVER_MODE = process.env.AI_SERVER_FALLBACK === "1";

/** Pede uma skill para um vídeo. A tarefa entra na fila e o agente local roda com a IA desta máquina. */
export async function runSkillAction(videoId: string, skill: string, opts: { allowOffline?: boolean } = {}): Promise<RunResult> {
  const def = SKILLS.find((s) => s.slug === skill);
  if (!def || !def.ready || !isAiSkill(skill)) return { ok: false, error: "Essa skill ainda não está disponível." };

  const ctx = videoContext(videoId);
  if (!ctx) return { ok: false, error: "Vídeo não encontrado." };
  const missing = def.needs.find((n) => !ctx.steps[n]);
  if (missing) return { ok: false, error: `Rode primeiro a etapa “${SKILLS.find((s) => s.slug === missing)?.name}”.` };
  // o renderizador novo não lê a direção de cena do motor antigo (sairia um vídeo vazio): ela precisa ser refeita antes
  if (skill === "animacao" && hasLegacyScenes(ctx)) return { ok: false, error: LEGACY_SCENES_ERROR };
  ctx.voice ??= store.profile().voice;

  // voz, legendas e render só existem no computador; o resto pode ir pela API
  if (SERVER_MODE && !JOB_KIND[skill]) {
    // o modelo é o do Claude escolhido para o vídeo (ou o padrão do painel)
    ctx.ai ??= store.aiDefault();
    const api = apiChoice(ctx.ai);
    try {
      store.saveStep(videoId, skill, await runSkill(skill, ctx), false, "api", api.ai, api.model);
    } catch (e) {
      if (e instanceof SkillError) return { ok: false, error: e.message };
      console.error("[skill]", skill, e);
      return { ok: false, error: "Algo deu errado ao rodar a skill. Tente de novo." };
    }
    revalidatePath(`/painel/video/${videoId}`);
    return { ok: true };
  }

  if (!onlineEngine() && !opts.allowOffline) {
    return { ok: false, needsComputer: true, error: "O agente não está rodando. Abra “Computador” em Conectores para ver o que falta." };
  }
  try {
    const jobId = enqueueSkill(videoId, skill);
    return jobId ? { ok: true, jobId } : { ok: false, error: "Não consegui pôr a etapa na fila." };
  } catch (e) {
    if (e instanceof SkillError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Estado de uma tarefa da fila, com o andamento (o estúdio consulta enquanto ela roda). */
export async function jobStatus(jobId: string, videoId: string): Promise<JobState> {
  const state = store.jobState(jobId);
  if (state?.status === "done") revalidatePath(`/painel/video/${videoId}`);
  return state;
}

/** Liga ou desliga o modo "sem perguntas". Ao ligar, aprova o que existe e já enfileira a próxima etapa. */
export async function setAutopilot(videoId: string, on: boolean): Promise<RunResult> {
  if (!store.getVideo(videoId)) return { ok: false, error: "Vídeo não encontrado." };
  store.setAutopilot(videoId, on);
  if (on) {
    store.approveAll(videoId);
    enqueueNext(videoId);
  }
  revalidatePath(`/painel/video/${videoId}`);
  revalidatePath("/painel");
  return { ok: true };
}

/**
 * Troca a IA de um vídeo: um id de AI_CHOICES, "claude:<modelo>" / "codex:<modelo>", ou null para o
 * automático (padrão do painel). Vale para as etapas que ainda não começaram, inclusive as da fila.
 */
export async function setVideoAi(videoId: string, ai: string | null): Promise<RunResult> {
  if (!store.getVideo(videoId)) return { ok: false, error: "Vídeo não encontrado." };
  const wanted = typeof ai === "string" ? ai.trim() : "";
  if (wanted && !aiOf(wanted)) return { ok: false, error: "Essa IA não existe. Escolha uma da lista ou digite o nome do modelo sem espaços." };
  store.setVideoAi(videoId, wanted || null);
  revalidatePath(`/painel/video/${videoId}`);
  revalidatePath("/painel");
  return { ok: true };
}

/** Marca qual dos 3 ganchos abre o roteiro. */
export async function chooseHook(videoId: string, index: number): Promise<RunResult> {
  const hooks = store.steps(videoId).find((s) => s.skill === "ganchos");
  if (!hooks) return { ok: false, error: "Rode a etapa de ganchos primeiro." };
  const count = ((hooks.output as { hooks?: unknown[] }).hooks ?? []).length;
  store.updateStepOutput(videoId, "ganchos", { ...(hooks.output as object), chosen: Math.max(0, Math.min(Math.max(0, count - 1), Math.trunc(index) || 0)) });
  revalidatePath(`/painel/video/${videoId}`);
  return { ok: true };
}

export async function approveStep(videoId: string, skill: string): Promise<RunResult> {
  store.approveStep(videoId, skill);
  revalidatePath(`/painel/video/${videoId}`);
  return { ok: true };
}

const MAX_EDIT_BYTES = 200_000;

/**
 * Salva um resultado corrigido à mão. Só para ganchos, roteiro, storyboard e texto do post.
 * `output` tem o mesmo formato que a etapa gera. Devolve em `stale` as etapas já feitas que dependem
 * desta e ficaram desatualizadas (o estúdio avisa para refazer); nada é refeito sozinho.
 */
export async function editStep(videoId: string, skill: string, output: unknown): Promise<EditResult> {
  if (!isAiSkill(skill) || !EDITABLE.includes(skill)) return { ok: false, error: "Esta etapa não pode ser editada à mão." };
  const current = store.steps(videoId).find((s) => s.skill === skill);
  if (!current) return { ok: false, error: "Rode a etapa antes de editar." };
  if (store.pendingJob(videoId, skill)) return { ok: false, error: "Esta etapa está rodando agora. Espere terminar para editar." };
  const parsed = Schemas[skill].safeParse(output);
  if (!parsed.success) return { ok: false, error: "O conteúdo não está no formato desta etapa. Confira os campos e tente de novo." };

  let next: object = parsed.data;
  if (JSON.stringify(next).length > MAX_EDIT_BYTES) return { ok: false, error: "O texto ficou grande demais." };
  if (skill === "ganchos") {
    const hooks = (next as { hooks: { text: string }[] }).hooks;
    if (!hooks.length || hooks.some((h) => !h.text.trim())) return { ok: false, error: "Cada gancho precisa de um texto." };
    // o gancho escolhido continua sendo o mesmo (ou o que veio junto na edição)
    const sent = (output as { chosen?: unknown } | null)?.chosen;
    const kept = (current.output as { chosen?: unknown }).chosen;
    const chosen = Number.isInteger(sent) ? (sent as number) : Number.isInteger(kept) ? (kept as number) : 0;
    next = { ...next, chosen: Math.max(0, Math.min(hooks.length - 1, chosen)) };
  }
  if (skill === "roteiro" && (!(next as { scenes: { narration: string }[] }).scenes.length || (next as { scenes: { narration: string }[] }).scenes.some((s) => !s.narration.trim()))) {
    return { ok: false, error: "O roteiro precisa de pelo menos uma cena, e nenhuma cena pode ficar sem fala." };
  }
  if (skill === "storyboard" && !(next as { scenes: unknown[] }).scenes.length) return { ok: false, error: "O storyboard precisa de pelo menos uma cena." };
  if (skill === "legenda" && !(next as { caption: string }).caption.trim()) return { ok: false, error: "A legenda não pode ficar vazia." };

  store.editStepOutput(videoId, skill, next);
  const done = store.steps(videoId).map((s) => s.skill);
  revalidatePath(`/painel/video/${videoId}`);
  revalidatePath("/painel");
  return { ok: true, stale: dependents(skill).filter((s) => done.includes(s)) };
}
