import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, validToken } from "@/lib/access";
import { uuid } from "@/lib/db";
import { writeMedia } from "@/lib/media";

const MAX = 500 * 1024 * 1024;
const TETO = MAX + 1024 * 1024;

/** Lê o corpo sem Content-Length parando no teto; null = grande demais. */
async function corpoLimitado(request: NextRequest): Promise<Uint8Array<ArrayBuffer> | null> {
  const leitor = request.body?.getReader();
  if (!leitor) return new Uint8Array(0);
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > TETO) {
      await leitor.cancel().catch(() => undefined);
      return null;
    }
    partes.push(value);
  }
  const tudo = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { tudo.set(p, i); i += p.byteLength; }
  return tudo;
}

/**
 * Envio de vídeo pelo painel. O proxy deixa passar /api/media/ com cabeçalho Authorization, então a senha é
 * conferida aqui de novo. O tamanho é recusado pelo cabeçalho antes de o corpo ir para a memória.
 */
export async function POST(request: NextRequest) {
  if (!validToken(request.cookies.get(COOKIE)?.value)) return NextResponse.json({ error: "senha necessária" }, { status: 401 });
  const grande = () => NextResponse.json({ error: "Arquivo grande demais (máximo 500 MB)." }, { status: 413 });
  const declarado = request.headers.get("content-length");
  let form: FormData | null;
  if (declarado !== null) {
    const n = Number(declarado);
    if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: "Envie um arquivo de vídeo." }, { status: 400 });
    if (n > TETO) return grande();
    form = await request.formData().catch(() => null);
  } else {
    const corpo = await corpoLimitado(request);
    if (!corpo) return grande();
    const tipo = request.headers.get("content-type") ?? "";
    form = await new Response(corpo, { headers: { "content-type": tipo } }).formData().catch(() => null);
  }
  const file = form?.get("file");
  if (!(file instanceof File) || !file.type.startsWith("video/")) return NextResponse.json({ error: "Envie um arquivo de vídeo." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "Arquivo grande demais (máximo 500 MB)." }, { status: 400 });
  const ext = (file.name.match(/\.(mp4|mov|webm)$/i)?.[1] ?? "mp4").toLowerCase();
  const rel = `uploads/${uuid()}.${ext}`;
  writeMedia(rel, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ path: rel, name: file.name });
}
