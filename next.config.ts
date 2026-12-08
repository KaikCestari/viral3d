import type { NextConfig } from "next";

/**
 * Build do app desktop (`npm run desktop:stage`, que define VIRAL3D_DESKTOP_BUILD=1):
 * gera um servidor autônomo numa pasta própria, sem tocar no `.next` de quem usa `npm start`.
 */
const desktop = process.env.VIRAL3D_DESKTOP_BUILD === "1";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // O proxy (src/proxy.ts) guarda o corpo de cada pedido na memória e, por padrão, corta em 10 MB sem dar erro.
    // O agente envia o vídeo renderizado por /api/media e o painel aceita envios de até 500 MB: com o corte,
    // todo vídeo acima de 10 MB era salvo pela metade.
    proxyClientMaxBodySize: "600mb",
    // a pasta do app desktop instalado é somente leitura: o cache de páginas fica só na memória
    ...(desktop && { isrFlushToDisk: false }),
  },
  // Nenhum outro site pode abrir o Viral3D dentro de um iframe (clique enganado num painel sem senha).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
  ...(desktop && {
    output: "standalone" as const,
    distDir: ".next-desktop",
    typescript: { tsconfigPath: "tsconfig.desktop.json" },
    // a raiz é esta pasta mesmo que exista outro lockfile acima (senão o server.js sai aninhado)
    outputFileTracingRoot: process.cwd(),
    // dados/ é de quem está montando o app (banco, vídeos, perfil do navegador): nunca vai para o instalador.
    // Isto só alcança as rotas. O que vale de verdade é o `turbopackIgnore` nos caminhos de src/lib/db.ts
    // e a conferência em scripts/desktop-stage.mjs.
    // Cuidado ao acrescentar padrões: o Turbopack casa por "contém", e "desktop/**" excluiria ".next-desktop/".
    outputFileTracingExcludes: {
      "/*": ["./dados/**/*", "./public/videos/*-som.mp4"],
    },
    // o painel não usa next/image; sem isto o servidor carregaria o sharp (binário por plataforma)
    images: { unoptimized: true },
  }),
};

export default nextConfig;
