import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { all, get, run } from "@/lib/db";

/** App desktop (Electron, `desktop/`): abre este servidor como processo filho em 127.0.0.1 com VIRAL3D_DESKTOP=1. */
export const isDesktop = () => process.env.VIRAL3D_DESKTOP === "1";

export const desktopVersion = () => process.env.VIRAL3D_VERSION?.trim() || null;

const g = globalThis as unknown as { __viral3dParentWatch?: boolean };

/** O app passa um pipe no stdin e nunca escreve nele: se o app fechar ou travar, o servidor sai junto em vez de ficar órfão segurando a porta. */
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
 * Etapa interrompida ao fechar o app volta para a fila (senão ficaria "rodando" até expirar, até 90 min no render).
 * Só etapas de vídeo: repetir uma postagem poderia publicar duas vezes.
 */
function requeueInterrupted() {
  try {
    run("update skill_jobs set status = 'queued', started_at = null where status = 'running'");
  } catch (e) {
    console.error("[viral3d] não consegui devolver à fila as etapas interrompidas:", e);
  }
}

const INTERRUPTED = "O app foi fechado no meio da postagem. Confira no perfil se ela saiu antes de tentar de novo.";

/** Postagem interrompida vira erro com "tentar de novo" (que confere antes de reenviar), em vez de voltar à fila e publicar duas vezes. */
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
 * Na subida, antes do agente. No desktop o único agente acabou de fechar com o app, então o que constava como
 * rodando foi interrompido. Com VIRAL3D_AGENT=off a IA roda em outro computador; aí nada muda.
 */
export async function desktopBoot() {
  watchParent();
  if (!isDesktop() || process.env.VIRAL3D_AGENT === "off") return;
  requeueInterrupted();
  await closeInterruptedPosts();
}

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

/** O app pergunta antes de fechar, para não derrubar um render sem avisar. */
export function desktopStatus() {
  return {
    ok: true,
    jobs: count("select count(*) n from skill_jobs where status in ('queued', 'running')"),
    browser: count("select count(*) n from browser_jobs where status in ('queued', 'running')"),
    /** postagens agendadas: só saem com o app aberto */
    scheduled: count("select count(*) n from posts where status = 'queued'"),
  };
}
