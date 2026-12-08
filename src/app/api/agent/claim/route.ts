import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { localSecret } from "@/lib/db";
import { requestOrigin } from "@/lib/origin";
import { claimJob, currentEngine } from "@/lib/store";

/**
 * Entrega a próxima tarefa da fila (ou `job: null`).
 * `engine` é o programa em uso no painel (Claude Code ou Codex). A IA de cada tarefa vem dentro dela
 * (`job.engine`, `job.model`, `job.effort`): pode ser diferente por vídeo e não muda a do painel.
 * O agente pode mandar `version` e `engines` no pedido; sem eles vale o que informou no último sinal de vida.
 */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { version?: unknown; engines?: unknown } | null;
  const job = claimJob({
    version: typeof body?.version === "number" ? body.version : undefined,
    engines: Array.isArray(body?.engines) ? body.engines.filter((e): e is string => e === "claude" || e === "codex") : undefined,
  });
  const engine = currentEngine();
  if (!job) return NextResponse.json({ job: null, engine });
  // voz, legenda e render trocam arquivos com o painel
  const storage = job.kind === "llm" || job.kind === "browser" ? undefined : { url: `${requestOrigin(request)}/api/media`, key: localSecret() };
  return NextResponse.json({ job, engine, storage });
}
