import { NextResponse, type NextRequest } from "next/server";
import { desktopStatus, isDesktopApp } from "@/lib/desktop";

/** Só o app desktop usa (a chave é gerada pelo app a cada abertura e passada pelo ambiente). */
export async function GET(request: NextRequest) {
  if (!isDesktopApp(request)) return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  return NextResponse.json(desktopStatus());
}
