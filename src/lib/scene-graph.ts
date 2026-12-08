/**
 * Direção de cena do motor antigo (versão 1): o formato que os vídeos feitos antes do renderizador novo guardaram.
 * O formato atual mora em src/lib/scene-v2.ts. Este arquivo só reconhece o antigo, para que ele nunca
 * chegue ao renderizador novo (que desenharia cenas vazias): nada aqui importa do servidor, então serve
 * também ao estúdio, no navegador.
 *
 * Versão 1: { scenes: [{ start, end, camera: "orbit" | "push" | "pan" | "static", headline, elements: [...] }] }
 * Versão 2: { scenes: [{ start, end, title, stage, camera, objects: [...], callouts, stat, effects, transition, ... }] }
 */

/** Uma cena da versão 1, do jeito que ficou salva (só para leitura). */
export type LegacyScene = {
  start: number;
  end: number;
  camera: string;
  headline: string;
  elements: { kind: string; emoji?: string; label?: string; x: number; y: number; z: number; size: number; color?: string; anim: string; delay: number }[];
};

/** O que a tentativa de renderizar de novo responde quando a direção de cena é do motor antigo. */
export const LEGACY_SCENES_ERROR = "A direção de cena deste vídeo é do motor antigo. Refaça a Direção de cena antes de renderizar de novo.";

/** O que o servidor responde quando a IA devolve a direção de cena no formato antigo (tarefa pedida antes da atualização). */
export const LEGACY_OUTPUT_ERROR = "A direção de cena veio no formato do motor antigo (pedida antes da atualização). Rode a etapa de novo.";

/** O que a fila responde a uma direção de cena pedida antes da atualização (prompt e esquema do motor antigo). */
export const LEGACY_JOB_ERROR = "Esta direção de cena foi pedida antes da atualização do motor de vídeo. Rode a etapa de novo.";

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/**
 * A direção de cena é da versão 1? Reconhece pelo formato das cenas: `headline` e `elements` no lugar de
 * `title` e `objects`. Qualquer outra coisa (versão 2, vazio, lixo) devolve false: quem decide o que fazer
 * com ela é a normalização da versão 2.
 */
export function isLegacyScenes(output: unknown): boolean {
  if (!isObj(output) || !Array.isArray(output.scenes)) return false;
  const scenes = output.scenes.filter(isObj);
  if (!scenes.length) return false;
  const v2 = scenes.some((s) => "title" in s || "objects" in s || "stage" in s);
  const v1 = scenes.some((s) => "headline" in s || "elements" in s);
  return v1 && !v2;
}

/**
 * O esquema JSON guardado numa tarefa da etapa "cenas" é o da versão 1? (as propriedades `headline` ou `elements`
 * sem `objects`). Serve para tirar da fila as tarefas pedidas antes da atualização.
 */
export function isLegacyScenesSchema(schema: unknown): boolean {
  if (!isObj(schema)) return false;
  let txt = "";
  try {
    txt = JSON.stringify(schema);
  } catch {
    return false;
  }
  return /"(headline|elements)"\s*:/.test(txt) && !/"objects"\s*:/.test(txt);
}
