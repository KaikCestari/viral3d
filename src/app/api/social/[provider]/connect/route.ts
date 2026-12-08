import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/origin";
import { authorizeUrl, isProvider, providerConfigured } from "@/lib/social";

/** Começa a conexão: leva o usuário para a tela de permissão da rede. */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/social/[provider]/connect">) {
  const { provider } = await params;
  const origin = requestOrigin(request);
  if (!isProvider(provider)) return NextResponse.redirect(`${origin}/painel/conectores`);

  if (!providerConfigured[provider]) return NextResponse.redirect(`${origin}/painel/conectores?erro=config&rede=${provider}`);

  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(provider, origin, state));
  // confere na volta que a resposta é deste pedido (proteção contra CSRF)
  res.cookies.set(`oauth_${provider}`, state, { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), maxAge: 600, path: "/api/social" });
  return res;
}
