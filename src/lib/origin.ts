import type { NextRequest } from "next/server";

const LOCAL_HOST = /^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost|\[::1\])(:\d{1,5})?$/;
// nome de host comum (domínio ou IP, com porta opcional) ou IPv6 entre colchetes
const VALID_HOST = /^([a-z0-9-]+(\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(:\d{1,5})?$/;

const first = (value: string | null) => value?.split(",")[0]?.trim().toLowerCase() || "";

/**
 * Endereço do app do jeito que quem fez o pedido enxerga.
 *
 * O Next monta `request.nextUrl` com o endereço em que o servidor escuta (`next start --hostname 127.0.0.1`
 * vira "https://localhost:3000" atrás de um túnel). Usar isso nos redirecionamentos mandava o celular,
 * aberto pelo túnel da Cloudflare ou por um domínio, para o "localhost" dele, que não existe lá: o
 * "Conectar" das redes, a volta do OAuth e o endereço de envio de arquivos de um agente remoto quebravam.
 *
 * Por isso vale o host do pedido: o X-Forwarded-Host (proxy que o informe) ou o Host (o túnel da Cloudflare
 * repassa o Host público), com o protocolo do X-Forwarded-Proto. Endereços locais continuam em http, como
 * o app desktop e o `npm start` usam. O servidor só escuta em 127.0.0.1 (ou na rede, com senha), então quem
 * manda esses cabeçalhos é o próprio navegador do usuário, o túnel ou o agente.
 */
export function requestOrigin(request: NextRequest): string {
  const h = request.headers;
  const host = first(h.get("x-forwarded-host")) || first(h.get("host"));
  if (host && LOCAL_HOST.test(host)) return `http://${host}`;
  if (host && VALID_HOST.test(host)) {
    const forwarded = first(h.get("x-forwarded-proto"));
    const proto = forwarded === "https" || forwarded === "http" ? forwarded : request.nextUrl.protocol === "https:" ? "https" : "http";
    return `${proto}://${host}`;
  }
  return request.nextUrl.origin;
}

/** O pedido chegou por https (direto ou por um túnel/proxy que avisa)? Serve para marcar cookies como seguros. */
export function isHttps(headers: Headers): boolean {
  return first(headers.get("x-forwarded-proto")) === "https";
}
