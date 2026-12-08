import { NextResponse, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/origin";
import { saveSocialAccount } from "@/lib/store";
import { exchangeCode, isProvider } from "@/lib/social";

/** Volta da rede: troca o código pela conta e guarda (os tokens ficam só no servidor). */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/social/[provider]/callback">) {
  const { provider } = await params;
  const { searchParams } = request.nextUrl;
  const origin = requestOrigin(request);
  if (!isProvider(provider)) return NextResponse.redirect(`${origin}/painel/conectores`);

  const back = (q: string) => {
    const res = NextResponse.redirect(`${origin}/painel/conectores?${q}&rede=${provider}`);
    res.cookies.delete({ name: `oauth_${provider}`, path: "/api/social" });
    return res;
  };
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (searchParams.get("error")) return back("erro=negado");
  if (!code || !state || state !== request.cookies.get(`oauth_${provider}`)?.value) return back("erro=estado");

  try {
    const account = await exchangeCode(provider, origin, code);
    saveSocialAccount({ provider, ...account }); // os tokens ficam só no banco local
    return back("ok=1");
  } catch (e) {
    console.error(`[social:${provider}]`, e);
    return back("erro=rede");
  }
}
