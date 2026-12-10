import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { AGENT_VERSION, heartbeat } from "@/lib/store";

/** Sinal de vida do agente. `agent_version` na resposta faz o agente de outro computador se atualizar. */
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
