import { NextResponse, type NextRequest } from "next/server";
import { publishDue } from "@/lib/social";

export const maxDuration = 300;

/**
 * Publica as postagens agendadas que já passaram do horário.
 * O app já faz isso sozinho a cada minuto; esta rota serve para quem quiser
 * disparar de fora (cron do servidor) com `Authorization: Bearer CRON_SECRET`.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "não autorizado" }, { status: 401 });
  }
  const done = await publishDue();
  return NextResponse.json({ ok: true, published: done });
}
