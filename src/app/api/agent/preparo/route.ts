import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { notePrep } from "@/lib/store";

/** O agente conta como vai cada peça da instalação básica (voz, Whisper, renderizador…). */
export async function POST(request: NextRequest) {
  if (!isAgent(request)) return NextResponse.json({ error: "chave inválida" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { etapa?: unknown; estado?: unknown; erro?: unknown } | null;
  const ok = notePrep(String(body?.etapa ?? ""), String(body?.estado ?? ""), typeof body?.erro === "string" ? body.erro : undefined);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "etapa inválida" }, { status: 400 });
}
