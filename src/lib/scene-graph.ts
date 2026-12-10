/**
 * Direção de cena do motor antigo (v1), só para reconhecer e nunca mandar ao renderizador novo (desenharia
 * cenas vazias). O formato atual está em src/lib/scene-v2.ts. Nada aqui importa do servidor.
 */

export type LegacyScene = {
  start: number;
  end: number;
  camera: string;
  headline: string;
  elements: { kind: string; emoji?: string; label?: string; x: number; y: number; z: number; size: number; color?: string; anim: string; delay: number }[];
};

export const LEGACY_SCENES_ERROR = "A direção de cena deste vídeo é do motor antigo. Refaça a Direção de cena antes de renderizar de novo.";

export const LEGACY_OUTPUT_ERROR = "A direção de cena veio no formato do motor antigo (pedida antes da atualização). Rode a etapa de novo.";

export const LEGACY_JOB_ERROR = "Esta direção de cena foi pedida antes da atualização do motor de vídeo. Rode a etapa de novo.";

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Reconhece a v1 por `headline`/`elements` no lugar de `title`/`objects`. Qualquer outra coisa devolve false. */
export function isLegacyScenes(output: unknown): boolean {
  if (!isObj(output) || !Array.isArray(output.scenes)) return false;
  const scenes = output.scenes.filter(isObj);
  if (!scenes.length) return false;
  const v2 = scenes.some((s) => "title" in s || "objects" in s || "stage" in s);
  const v1 = scenes.some((s) => "headline" in s || "elements" in s);
  return v1 && !v2;
}

/** O esquema JSON de uma tarefa "cenas" é o da v1? Serve para tirar da fila tarefas pedidas antes da atualização. */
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
