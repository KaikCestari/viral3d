import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { AGENT_VERSION, heartbeat } from "@/lib/store";

/**
 * O agente chama a cada poucos segundos para aparecer como online no painel.
 * A resposta leva a versão do agente que acompanha este painel (`agent_version`): o agente instalado em
 * outro computador se atualiza assim que vê um número maior que o dele.
 */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { client?: string; engine?: string; engines?: string[]; version?: number };
  const engine = String(body.engine ?? "");
  const engines = (Array.isArray(body.engines) ? body.engines : [engine]).filter((e) => e === "claude" || e === "codex");
  const current = heartbeat({
    client: String(body.client ?? "terminal"),
    engine,
    engines,
    version: Number.isInteger(body.version) ? Number(body.version) : 1,
  });
  return NextResponse.json({ engine: current, name: String(body.client ?? "computador"), agent_version: AGENT_VERSION });
}
