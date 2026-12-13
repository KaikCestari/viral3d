import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { localSecret } from "@/lib/db";
import { requestOrigin } from "@/lib/origin";
import { claimJob, currentEngine, takePrepRequest } from "@/lib/store";

/**
 * Entrega a próxima tarefa da fila (ou `job: null`). A IA de cada tarefa vem nela (`job.engine`,
 * `job.model`, `job.effort`) e pode diferir da do painel (`engine`).
 */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { version?: unknown; engines?: unknown } | null;
  const job = claimJob({
    version: typeof body?.version === "number" ? body.version : undefined,
    engines: Array.isArray(body?.engines) ? body.engines.filter((e): e is string => e === "claude" || e === "codex") : undefined,
  });
  const engine = currentEngine();
  const prepare = takePrepRequest(); // pedido de "Preparar de novo" na tela Instalação
  if (!job) return NextResponse.json({ job: null, engine, prepare });
  const storage = job.kind === "llm" || job.kind === "browser" ? undefined : { url: `${requestOrigin(request)}/api/media`, key: localSecret() };
  return NextResponse.json({ job, engine, storage, prepare });
}
