import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { all, get, run } from "@/lib/db";

/**
 * App desktop (Electron, pasta `desktop/`): o app abre este servidor como processo filho, em 127.0.0.1,
 * e avisa pelo ambiente (VIRAL3D_DESKTOP=1). Aqui fica o pouco que o servidor faz de diferente nesse modo.
 */
export const isDesktop = () => process.env.VIRAL3D_DESKTOP === "1";

/** Versão do app instalado (só existe no modo desktop). */
export const desktopVersion = () => process.env.VIRAL3D_VERSION?.trim() || null;

const g = globalThis as unknown as { __viral3dParentWatch?: boolean };

/**
 * O app abre o servidor com um pipe no stdin e nunca escreve nele. Se o app fechar ou travar, o pipe
 * fecha e o servidor sai junto (levando o agente), em vez de ficar órfão segurando a porta.
 */
function watchParent() {
  if (process.env.VIRAL3D_PARENT_WATCH !== "1" || g.__viral3dParentWatch) return;
  g.__viral3dParentWatch = true;
  const bye = () => process.exit(0);
  process.stdin.on("end", bye);
  process.stdin.on("close", bye);
  process.stdin.on("error", bye);
  process.stdin.resume();
}

/**
 * Fechar o app interrompe a etapa que estava rodando. Na abertura seguinte ela volta para a fila,
 * senão ficaria "rodando" no painel até o prazo de expiração (que chega a 90 minutos no render).
 * Só as etapas dos vídeos: repetir uma postagem interrompida poderia publicar duas vezes.
 */
function requeueInterrupted() {
  try {
    run("update skill_jobs set status = 'queued', started_at = null where status = 'running'");
  } catch (e) {
    console.error("[viral3d] não consegui devolver à fila as etapas interrompidas:", e);
  }
}

const INTERRUPTED = "O app foi fechado no meio da postagem. Confira no perfil se ela saiu antes de tentar de novo.";

/**
 * Postagem (ou login no navegador) interrompida ao fechar o app: não volta para a fila sozinha, porque
 * poderia publicar duas vezes. Vira erro, com o botão de tentar de novo (que confere antes de reenviar),
 * em vez de ficar "publicando…" para sempre e travar o navegador do Viral3D por 45 minutos.
 */
async function closeInterruptedPosts() {
  try {
    const { finishBrowserTask } = await import("@/lib/jobs");
    for (const { id } of all<{ id: string }>("select id from browser_jobs where status = 'running'")) finishBrowserTask(id, null, INTERRUPTED);

    // pela API, ou sem tarefa do navegador esperando na fila: ninguém mais vai terminar esta postagem
    const { getPost, setPostStatus } = await import("@/lib/store");
    const stuck = all<{ id: string }>(
      `select id from posts where status = 'publishing' and id not in (
         select json_extract(payload, '$.post_id') from browser_jobs where kind = 'post' and status in ('queued', 'running'))`,
    );
    for (const { id } of stuck) {
      const post = getPost(id);
      if (!post) continue;
      const results = { ...post.results };
      for (const t of post.targets) if (!results[t]?.ok) results[t] = { ok: false, error: INTERRUPTED };
      const oks = post.targets.filter((t) => results[t]?.ok).length;
      setPostStatus(id, oks === post.targets.length ? "published" : oks ? "partial" : "error", results);
    }
  } catch (e) {
    console.error("[viral3d] não consegui encerrar as postagens interrompidas:", e);
  }
}

/**
 * Chamado uma vez na subida do servidor, antes do agente. No app desktop o único agente é o deste
 * computador, que acabou de ser fechado junto com o app: o que constava como rodando foi interrompido.
 * Com VIRAL3D_AGENT=off a IA roda em outro computador e pode estar trabalhando agora; aí nada muda.
 */
export async function desktopBoot() {
  watchParent();
  if (!isDesktop() || process.env.VIRAL3D_AGENT === "off") return;
  requeueInterrupted();
  await closeInterruptedPosts();
}

/** O app se identifica nas rotas /api/desktop com a chave que ele mesmo gerou ao abrir o servidor. */
export function isDesktopApp(request: NextRequest) {
  const want = Buffer.from(process.env.VIRAL3D_DESKTOP_TOKEN ?? "");
  const got = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  return want.length >= 16 && got.length === want.length && timingSafeEqual(got, want);
}

const count = (sql: string) => {
  try {
    return Number(get<{ n: number }>(sql)?.n ?? 0);
  } catch {
    return 0;
  }
};

/** O que está em andamento: o app pergunta antes de fechar, para não derrubar um render sem avisar. */
export function desktopStatus() {
  return {
    ok: true,
    /** etapas de vídeo na fila ou rodando */
    jobs: count("select count(*) n from skill_jobs where status in ('queued', 'running')"),
    /** tarefas do navegador (login e postagem) na fila ou rodando */
    browser: count("select count(*) n from browser_jobs where status in ('queued', 'running')"),
    /** postagens agendadas: só saem com o app aberto */
    scheduled: count("select count(*) n from posts where status = 'queued'"),
  };
}
