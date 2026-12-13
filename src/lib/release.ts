import { cacheLife } from "next/cache";

/**
 * A versão da última Release publicada no GitHub (ex.: "0.4.1"), para a landing apontar só para
 * instaladores que existem. O package.json pode estar à frente: a tag sobe antes de os instaladores
 * ficarem prontos, e uma Release pode ser cancelada. null = não deu para descobrir.
 * O endereço /releases/latest redireciona para a tag e não tem o limite de consultas da API.
 */
export async function latestReleaseVersion(repoUrl: string): Promise<string | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 86400 });
  try {
    const res = await fetch(`${repoUrl}/releases/latest`, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
    const tag = res.headers.get("location")?.match(/\/releases\/tag\/v?([\w.-]+)$/)?.[1];
    return tag ? decodeURIComponent(tag) : null;
  } catch {
    return null;
  }
}
