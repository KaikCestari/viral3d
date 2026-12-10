import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { setJobProgress } from "@/lib/store";

/** Progresso de uma tarefa (`progress` 0–100 e/ou `note`). `gone: true` avisa o agente para parar. */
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
