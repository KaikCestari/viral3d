import { NextResponse, type NextRequest } from "next/server";
import { desktopStatus, isDesktopApp } from "@/lib/desktop";

/**
 * Só o app desktop usa: confere se o servidor já subiu e o que está em andamento (para avisar antes de fechar).
 * A chave é gerada pelo app a cada abertura e passada ao servidor pelo ambiente.
 */
export async function GET(request: NextRequest) {
  if (!isDesktopApp(request)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  return NextResponse.json(desktopStatus());
}
