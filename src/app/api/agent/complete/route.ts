import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { autoSchedule, enqueueNext, finishBrowserTask, refineOutput, videoContext } from "@/lib/jobs";
import { completeJob, getJob } from "@/lib/store";
import { Schemas, acceptScenes, isAiSkill } from "@/lib/skills-ai";

/**
 * Recebe o resultado de uma tarefa. O formato é conferido aqui antes de salvar.
 * `model_used` (opcional) é o modelo que respondeu de verdade, quando o programa da IA informa.
 * A direção de cena passa antes pela normalização da v2 (src/lib/scene-v2.ts): o que a IA errou de leve
 * (sinônimo, campo faltando, número fora do limite) é corrigido em vez de derrubar a etapa; o formato do
 * motor antigo e a resposta sem cenas são recusados.
 * Na animação, o agente 8 manda também `poster_path` (a capa em JPG, enviada junto do vídeo).
 */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: string; skill?: string; output?: unknown; error?: string; model_used?: unknown } | null;
  // tarefas do navegador (abrir para login, postar)
  if (body?.id && body.skill === "publicar") {
    await finishBrowserTask(body.id, body.output, body.error ? String(body.error).slice(0, 500) : null);
    return NextResponse.json({ ok: true });
  }
  if (!body?.id || !body.skill || !isAiSkill(body.skill)) return NextResponse.json({ error: "pedido inválido" }, { status: 400 });

  let output: unknown = null;
  let failure = body.error ? String(body.error).slice(0, 500) : null;
  let raw: unknown = body.output;
  if (!failure && body.skill === "cenas") {
    const job = getJob(body.id);
    const ctx = job ? videoContext(job.video_id) : null;
    if (ctx) {
      const accepted = acceptScenes(raw, ctx);
      if (accepted.ok) raw = accepted.graph;
      else failure = accepted.error;
    }
  }
  if (!failure) {
    const parsed = Schemas[body.skill].safeParse(raw);
    if (parsed.success) {
      try {
        // acabamento do servidor: falas gravadas, legendas com o texto do roteiro, cenas no tempo da narração
        output = refineOutput(body.id, body.skill, parsed.data);
      } catch (e) {
        console.error("[viral3d] acabamento da etapa", body.skill, e);
        failure = "Não consegui preparar o resultado desta etapa. Tente rodar de novo.";
      }
    } else failure = "A resposta veio em um formato inesperado. Tente rodar de novo.";
  }

  const done = completeJob(body.id, body.skill, output, failure, typeof body.model_used === "string" ? body.model_used : null);
  // modo "sem perguntas": terminou uma etapa, já enfileira a próxima (o resultado já está salvo: uma falha aqui não volta ao agente)
  try {
    if (done?.saved && done.video.autopilot) enqueueNext(done.video.id);
    if (done?.saved) autoSchedule(done.video.id);
  } catch (e) {
    console.error("[viral3d] próxima etapa depois de", body.skill, e);
  }
  return NextResponse.json({ ok: true });
}
