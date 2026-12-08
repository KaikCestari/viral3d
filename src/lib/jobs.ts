import "server-only";
import type { SkillSlug } from "@/lib/content";
import { buildJob, fitScenes, isAiSkill, narrationSeconds, spokenLines, type AiSkill, type SkillOutput, type VideoContext } from "@/lib/skills-ai";
import { finishBrowserJob, getBrowserJob, getJob, getPost, setPostStatus, createPost, enqueueJob, getVideo, logEvent, nextFor, pendingJob, posts, publishSettings, steps } from "@/lib/store";
import { alignWords } from "@/lib/timing";

/** Contexto que as etapas usam: tema, estilo e as saídas já prontas. */
export function videoContext(videoId: string): VideoContext | null {
  const v = getVideo(videoId);
  if (!v) return null;
  const outputs = Object.fromEntries(steps(videoId).map((s) => [s.skill, s.output])) as Partial<Record<SkillSlug, unknown>>;
  return {
    topic: v.topic,
    style: v.style,
    format: v.format,
    mode: v.mode,
    handle: v.handle,
    steps: outputs,
    hookChoice: (outputs.ganchos as { chosen?: number } | undefined)?.chosen ?? 0,
    voice: v.voice,
    ai: v.ai,
  };
}

/**
 * Acabamento que o servidor dá ao resultado de uma tarefa antes de salvar:
 * - narração: guarda as falas exatas que viraram áudio (o roteiro pode ser editado depois);
 * - legendas: troca o texto que o Whisper ouviu pelo do roteiro, mantendo os tempos medidos;
 * - direção de cena: encaixa as cenas na duração real da narração.
 */
export function refineOutput<S extends AiSkill>(jobId: string, skill: S, output: SkillOutput<S>): SkillOutput<S> {
  if (skill !== "narracao" && skill !== "sincronia" && skill !== "cenas") return output;
  const job = getJob(jobId);
  const ctx = job ? videoContext(job.video_id) : null;
  if (!job || !ctx) return output;
  if (skill === "narracao") {
    const script = job.prompt.split("\n").map((l) => l.trim()).filter(Boolean);
    return { ...(output as SkillOutput<"narracao">), script } as SkillOutput<S>;
  }
  if (skill === "sincronia") {
    const heard = output as SkillOutput<"sincronia">;
    const lines = spokenLines(ctx);
    const spoken = lines.join(" ").split(/\s+/).filter(Boolean).length;
    // áudio que não bate com o roteiro (ou sem roteiro): fica o que o Whisper ouviu
    if (!spoken || !heard.words.length || Math.abs(heard.words.length - spoken) > spoken * 0.4) return output;
    return { text: lines.join(" "), words: alignWords(lines, heard.words, narrationSeconds(ctx)) } as SkillOutput<S>;
  }
  return fitScenes(output as SkillOutput<"cenas">, ctx) as SkillOutput<S>;
}

/** Põe uma etapa na fila do agente. Devolve o id da tarefa (ou a que já estava na fila). */
export function enqueueSkill(videoId: string, skill: string): string | null {
  if (!isAiSkill(skill)) return null;
  const existing = pendingJob(videoId, skill);
  if (existing) return existing.id;
  const ctx = videoContext(videoId);
  if (!ctx) return null;
  const job = buildJob(skill, ctx);
  return enqueueJob({ video_id: videoId, skill, ...job });
}

/** Modo "sem perguntas": enfileira a próxima etapa que dá para rodar. */
export function enqueueNext(videoId: string) {
  const next = nextFor(videoId);
  if (next && isAiSkill(next)) enqueueSkill(videoId, next);
}

/** Próximo horário "HH:MM" de Brasília a partir de agora. */
function nextSlot(time: string) {
  const [h, m] = time.split(":").map(Number);
  const now = new Date();
  const today = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const at = new Date(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00-03:00`);
  if (at.getTime() < now.getTime()) at.setUTCDate(at.getUTCDate() + 1);
  return at;
}

/** Postagem automática: quando o vídeo fica pronto (animação + legenda), agenda no próximo horário. */
export function autoSchedule(videoId: string) {
  const rules = publishSettings();
  if (!rules.auto_post) return;
  if (posts(200).some((p) => p.video_id === videoId)) return;
  const done = Object.fromEntries(steps(videoId).map((s) => [s.skill, s.output]));
  const anim = done.animacao as { video_path?: string } | undefined;
  const post = done.legenda as { caption?: string; hashtags?: string[] } | undefined;
  if (!anim?.video_path || !post) return;
  const caption = rules.use_caption ? `${post.caption ?? ""}\n\n${(post.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`.trim() : "";
  createPost({ video_id: videoId, media_path: anim.video_path, title: getVideo(videoId)?.topic.slice(0, 100) ?? null, caption, targets: rules.targets, scheduled_at: nextSlot(rules.post_time).toISOString() });
  logEvent("publicar", "info", `Postagem agendada para ${nextSlot(rules.post_time).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`);
}

type PostResult = { ok: boolean; url?: string; error?: string; note?: string };

/** Resultado de uma tarefa do navegador. Na postagem, junta o resultado de cada rede na postagem. */
export function finishBrowserTask(id: string, output: unknown, error: string | null) {
  const job = getBrowserJob(id);
  if (!job || job.status !== "running") return;
  const results = ((output as { results?: Record<string, PostResult> } | null)?.results ?? null) as Record<string, PostResult> | null;
  finishBrowserJob(id, (output as Record<string, unknown>) ?? null, error);
  if (job.kind !== "post") {
    logEvent("publicar", error ? "error" : "ok", error ?? "Navegador aberto: entre nas suas contas por ele");
    return;
  }
  const post = getPost(String(job.payload.post_id ?? ""));
  if (!post) return;
  const merged: Record<string, PostResult> = { ...post.results };
  for (const t of (job.payload.targets as string[]) ?? []) {
    const r = results?.[t];
    merged[t] = r && typeof r.ok === "boolean" ? { ok: r.ok, url: r.url || undefined, error: r.ok ? undefined : String(r.error ?? "não publicou").slice(0, 300), note: r.ok && r.note ? String(r.note).slice(0, 300) : undefined } : { ok: false, error: error ?? "O navegador não devolveu resultado." };
  }
  const oks = post.targets.filter((t) => merged[t]?.ok).length;
  setPostStatus(post.id, oks === post.targets.length ? "published" : oks ? "partial" : "error", merged);
  logEvent("publicar", oks ? "ok" : "error", oks ? `Postado em ${oks} de ${post.targets.length} rede(s)` : "Não consegui postar pelo navegador");
}
