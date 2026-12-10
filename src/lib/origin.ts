import type { NextRequest } from "next/server";

const LOCAL_HOST = /^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|localhost|\[::1\])(:\d{1,5})?$/;
const VALID_HOST = /^([a-z0-9-]+(\.[a-z0-9-]+)*|\[[0-9a-f:.]+\])(:\d{1,5})?$/;

const first = (value: string | null) => value?.split(",")[0]?.trim().toLowerCase() || "";

/**
 * Endereço do app como quem fez o pedido enxerga. `request.nextUrl` traz o endereço em que o servidor escuta
 * ("localhost" atrás de um túnel), o que quebrava os redirecionamentos vindos do celular. Vale o X-Forwarded-Host
 * ou o Host, com o protocolo do X-Forwarded-Proto; endereços locais ficam em http. O servidor só escuta em
 * 127.0.0.1 (ou na rede, com senha), então esses cabeçalhos vêm do navegador, do túnel ou do agente.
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

/** Chegou por https (direto ou por túnel/proxy que avisa)? Para marcar cookies como seguros. */
export function isHttps(headers: Headers): boolean {
  return first(headers.get("x-forwarded-proto")) === "https";
}
