import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { setJobProgress } from "@/lib/store";

/**
 * O agente conta como vai uma tarefa que está rodando: `progress` (0 a 100) e/ou `note`
 * (o que está acontecendo, em português). O painel mostra os dois enquanto espera.
 * Responde `gone: true` quando a tarefa não está mais rodando (vídeo apagado, tempo esgotado),
 * para o agente parar de gastar a máquina com ela.
 */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; progress?: unknown; note?: unknown } | null;
  if (!body || typeof body.id !== "string" || !body.id) return NextResponse.json({ error: "pedido inválido" }, { status: 400 });
  const ok = setJobProgress(body.id, {
    progress: typeof body.progress === "number" ? body.progress : null,
    note: typeof body.note === "string" ? body.note : null,
  });
  return NextResponse.json({ ok, gone: !ok });
}
