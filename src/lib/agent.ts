import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { localSecret } from "@/lib/db";

export const ONLINE_WINDOW_MS = 60_000;

/** O agente local se identifica com o segredo de dados/segredo-local. */
export function isAgent(request: NextRequest) {
  const got = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
  const want = Buffer.from(localSecret());
  return got.length === want.length && timingSafeEqual(got, want);
}
