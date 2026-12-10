import { NextResponse, type NextRequest } from "next/server";
import { publishDue } from "@/lib/social";

export const maxDuration = 300;

/** Publica as postagens agendadas vencidas. O app já faz isso a cada minuto; aqui é para cron externo com `Authorization: Bearer CRON_SECRET`. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  const done = await publishDue();
  return NextResponse.json({ ok: true, published: done });
}
