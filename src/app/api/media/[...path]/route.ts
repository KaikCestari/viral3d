import fs from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { isAgent } from "@/lib/agent";
import { MIME, safeMediaPath, validSignature, writeMedia } from "@/lib/media";

/**
 * Arquivos de dados/media. Leitura: pelo painel (o acesso já passou pela senha, se houver),
 * pelo agente local ou por link assinado. Escrita: só o agente local.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/media/[...path]">) {
  const rel = (await params).path.join("/");
  // quem chega com chave ou assinatura passou direto pela senha: confere aqui
  const sp = request.nextUrl.searchParams;
  if (request.headers.get("authorization") && !isAgent(request)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  if (sp.get("sig") && !validSignature(rel, sp.get("exp") ?? "", sp.get("sig") ?? "")) return NextResponse.json({ error: "link expirado" }, { status: 403 });
  const full = safeMediaPath(rel);
  if (!full || !fs.existsSync(full)) return NextResponse.json({ error: "não encontrado" }, { status: 404 });

  const size = fs.statSync(full).size;
  const type = MIME[path.extname(full).toLowerCase()] ?? "application/octet-stream";
  const range = request.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  // vídeo e áudio pedem pedaços (para avançar e voltar no player)
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1, start + 4 * 1024 * 1024 - 1);
    if (start >= size) return new NextResponse(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const fd = fs.openSync(full, "r");
    const buf = Buffer.alloc(end - start + 1);
    fs.readSync(fd, buf, 0, buf.length, start);
    fs.closeSync(fd);
    return new NextResponse(new Uint8Array(buf), {
      status: 206,
      headers: { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": String(buf.length) },
    });
  }
  return new NextResponse(new Uint8Array(fs.readFileSync(full)), {
    headers: { "content-type": type, "content-length": String(size), "accept-ranges": "bytes", "cache-control": "private, max-age=3600" },
  });
}

export async function POST(request: NextRequest, { params }: RouteContext<"/api/media/[...path]">) {
  if (!isAgent(request)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  const rel = (await params).path.join("/");
  try {
    writeMedia(rel, Buffer.from(await request.arrayBuffer()));
  } catch {
    return NextResponse.json({ error: "caminho inválido" }, { status: 400 });
  }
  return NextResponse.json({ ok: true, path: rel });
}

