import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, passwordRequired, validToken } from "@/lib/access";

// páginas abertas mesmo com senha (a landing e o próprio login)
const PUBLIC_PAGES = new Set(["/", "/entrar"]);

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
const isLoopbackHost = (host: string | null) => LOOPBACK.has((host ?? "").trim().toLowerCase().replace(/\.$/, "").replace(/:\d+$/, ""));

/**
 * Sem senha (app desktop ou `npm start` local) o servidor só atende este computador. Um site aberto
 * no navegador do usuário não pode usá-lo:
 * - apontando um domínio para 127.0.0.1 (DNS rebinding): pego pelo Host, pelo Origin e pelo X-Forwarded-Host;
 * - disparando pedidos daqui para lá ou abrindo o painel dentro de um iframe: pego pelo Sec-Fetch-*.
 * A volta do OAuth é uma navegação de página inteira (GET) vinda de outro site e continua passando.
 */
function blockedFromOutside(request: NextRequest) {
  const h = request.headers;
  if (!isLoopbackHost(h.get("host"))) return true;
  if (h.has("x-forwarded-host") && !isLoopbackHost(h.get("x-forwarded-host"))) return true;
  const origin = h.get("origin");
  if (origin && origin !== "null") {
    try {
      if (!isLoopbackHost(new URL(origin).host)) return true;
    } catch {
      return true;
    }
  }
  if (h.get("sec-fetch-site") !== "cross-site") return false;
  return !(request.method === "GET" && h.get("sec-fetch-mode") === "navigate" && h.get("sec-fetch-dest") === "document");
}

/**
 * Com VIRAL3D_SENHA definida, tudo pede a senha, menos a landing, o login e o que tem sua própria chave:
 * o agente (Bearer com a chave local), links de mídia assinados, a volta do OAuth e o cron.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  // site público (Vercel, VIRAL3D_SITE=landing): só a landing existe; painel, login e APIs ficam no app de cada um
  if (process.env.VIRAL3D_SITE === "landing") {
    if (pathname === "/" && !request.headers.has("next-action")) return NextResponse.next();
    if (pathname.startsWith("/api/") || request.headers.has("next-action")) return new NextResponse("Não encontrado", { status: 404 });
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (process.env.VIRAL3D_DESKTOP === "1") {
    if (blockedFromOutside(request)) return new NextResponse("Pedido recusado: o Viral3D só atende o próprio app.", { status: 403 });
    // no app desktop não há landing: a raiz abre direto o painel
    if (pathname === "/") {
      const url = request.nextUrl.clone();
      url.pathname = "/painel";
      return NextResponse.redirect(url);
    }
  }
  if (!passwordRequired()) {
    if (blockedFromOutside(request)) return new NextResponse("Pedido recusado: sem senha, o Viral3D só atende este computador.", { status: 403 });
    return NextResponse.next();
  }
  if (validToken(request.cookies.get(COOKIE)?.value)) return NextResponse.next();

  const isAction = request.headers.has("next-action");
  // o Next aceita uma action em qualquer endereço: nenhuma das rotas liberadas abaixo pode executar uma
  if (isAction && pathname !== "/entrar") return NextResponse.json({ error: "senha necessária" }, { status: 401 });
  // server actions podem ser chamadas de qualquer página: só a de login fica liberada
  if (PUBLIC_PAGES.has(pathname) && (!isAction || pathname === "/entrar")) return NextResponse.next();
  if (pathname.startsWith("/api/agent/")) return NextResponse.next();
  if (pathname.startsWith("/api/desktop/")) return NextResponse.next(); // usa a chave que o app gera ao abrir
  if (pathname.startsWith("/api/social/") && pathname.endsWith("/callback")) return NextResponse.next(); // confere o "state"
  if (pathname.startsWith("/api/cron/")) return NextResponse.next(); // usa CRON_SECRET
  if (pathname.startsWith("/api/media/") && (request.headers.get("authorization") || (searchParams.get("sig") && searchParams.get("exp")))) {
    return NextResponse.next(); // a rota confere a chave/assinatura
  }

  if (pathname.startsWith("/api/") || isAction) return NextResponse.json({ error: "senha necessária" }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = "/entrar";
  url.search = "";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // tudo, menos arquivos estáticos públicos
    "/((?!_next/static|_next/image|favicon.ico|apple-icon.png|brand/|videos/|voices/|agent-render/|agent\\.mjs|[^/]+\\.svg$).*)",
    // server actions passam sempre por aqui: o Next aceita uma action em qualquer endereço, até num
    // arquivo estático que não existe, e sem esta linha ela escaparia da senha e da proteção do desktop
    { source: "/:path*", has: [{ type: "header", key: "next-action" }] },
  ],
};
