import "server-only";
import fs from "node:fs";
import { z } from "zod";
import { TELAS } from "../../public/agent-render/vocab.js";
import { all, get, json, now, run, uuid } from "@/lib/db";
import { mediaUrl, safeMediaPath } from "@/lib/media";
import type { Criativo, CriativoTipo } from "@/lib/panel-types";
import { ICONES_UTEIS } from "@/lib/scene-v2";

/*
 * Criativos: artes paradas (post, story, carrossel). A IA local escreve as páginas (fase "texto", uma tarefa
 * de texto do agente) e o renderizador desenha cada página com as mesmas peças 3D dos vídeos em cards (fase
 * "arte", uma tarefa de render). As duas fases andam pela fila do agente, como a conversa de "crie seu modelo".
 */

/** Versão do agente que sabe desenhar criativos (imagens em vez de vídeo). */
export const CRIATIVO_AGENT_VERSION = 11;
const SEGUNDOS_POR_PAGINA = 2;

export const CRIATIVO_TIPOS: { id: CriativoTipo; name: string; desc: string; w: number; h: number }[] = [
  { id: "post", name: "Post", desc: "Uma arte 4:5 para o feed.", w: 1080, h: 1350 },
  { id: "carrossel", name: "Carrossel", desc: "De 5 a 7 páginas 4:5 para arrastar.", w: 1080, h: 1350 },
  { id: "story", name: "Story", desc: "Uma arte 9:16 de tela cheia.", w: 1080, h: 1920 },
];
export const CRIATIVO_CORES = ["#ff2d55", "#ff7a1a", "#f5b400", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899"];

const TIPOS_DE_TELA = TELAS.map((t: { id: string }) => t.id) as [string, ...string[]];

const Pagina = z.object({
  chamada: z.string().describe("A frase grande da página, de 3 a 8 palavras"),
  destaque: z.string().describe("1 ou 2 palavras da chamada que ganham cor (copie exatamente como estão na chamada)"),
  apoio: z.string().describe("Uma frase de apoio de até 14 palavras, ou \"\""),
  rotulo: z.string().describe("Nome curto da página, de 1 a 3 palavras"),
  visual: z.enum(["icone", "tela", "numero"]).describe("O que aparece em 3D na página"),
  icone: z.string().describe("Nome de um ícone da biblioteca (sempre preencha, mesmo com tela)"),
  selo: z.string().describe("Um 2º ícone pequeno no canto, ou \"\""),
  tela: z.enum(TIPOS_DE_TELA).describe("Tipo da tela do celular (só vale com visual \"tela\")"),
  linhas: z.array(z.string()).describe("De 2 a 4 linhas da tela (só com visual \"tela\"); senão []"),
  numero: z.string().describe("O número de destaque, só algarismos (só com visual \"numero\"); senão \"\""),
  unidade: z.string().describe("Unidade curta do número (\"%\", \"x\", \"mil\"), ou \"\""),
  legenda_numero: z.string().describe("Rótulo de até 4 palavras embaixo do número, ou \"\""),
});
const Spec = z.object({
  paginas: z.array(Pagina),
  cta: z.string().describe("O pedido da última página, de 2 a 4 palavras (\"Salve este post\")"),
  legenda: z.string().describe("Legenda para publicar junto, com 3 a 5 hashtags no fim"),
});
type SpecData = z.infer<typeof Spec>;

const schemaOf = () => {
  const { $schema: _draft, ...rest } = z.toJSONSchema(Spec) as Record<string, unknown>;
  void _draft;
  return rest;
};

type Raw = Omit<Criativo, "files" | "legenda"> & { files: string; spec: string | null; job_id: string | null };
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const toCriativo = (c: Raw): Criativo => ({
  id: c.id, topic: c.topic, tipo: c.tipo, cor: c.cor, arroba: c.arroba, phase: c.phase, status: c.status, error: c.error, note: c.note,
  legenda: json<{ legenda?: string }>(c.spec, {}).legenda ?? "",
  files: json<string[]>(c.files, []).map(mediaUrl),
  created_at: c.created_at,
});

export const criativos = () => all<Raw>("select * from criativos order by created_at desc limit 60").map(toCriativo);
export const criativosAtivos = () => Number(get<{ n: number }>("select count(*) n from criativos where status in ('queued', 'running')")?.n ?? 0);

export function createCriativo(input: { topic: string; tipo: string; cor: string; arroba: string }): { id: string } | { fail: string } {
  const topic = clip(input.topic, 400);
  if (topic.length < 4) return { fail: "Conte em uma frase sobre o que é o criativo." };
  if (criativosAtivos() >= 4) return { fail: "Já há criativos sendo feitos. Espere um deles terminar." };
  const tipo = CRIATIVO_TIPOS.some((t) => t.id === input.tipo) ? input.tipo : "post";
  const cor = CRIATIVO_CORES.includes(input.cor) ? input.cor : CRIATIVO_CORES[0];
  const arroba = clip(input.arroba, 30).replace(/[^\w.@-]/g, "");
  const id = uuid();
  run("insert into criativos (id, topic, tipo, cor, arroba, job_id, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?)", id, topic, tipo, cor, arroba && !arroba.startsWith("@") ? `@${arroba}` : arroba, uuid(), now(), now());
  return { id };
}

/** Tenta de novo da fase em que parou (o texto já escrito é aproveitado). */
export function retryCriativo(id: string) {
  run("update criativos set status = 'queued', error = null, note = null, job_id = ?, updated_at = ? where id = ? and status = 'error'", uuid(), now(), id);
}

export function deleteCriativo(id: string) {
  const c = get<Raw>("select * from criativos where id = ?", id);
  if (!c) return;
  run("delete from criativos where id = ?", id);
  const dir = safeMediaPath(`criativos/${id}/x`);
  if (dir) fs.rmSync(dir.slice(0, -2), { recursive: true, force: true });
}

function promptOf(c: Raw): string {
  const tipo = CRIATIVO_TIPOS.find((t) => t.id === c.tipo) ?? CRIATIVO_TIPOS[0];
  const paginas = c.tipo === "carrossel" ? "de 5 a 7 páginas" : "1 página só";
  return `Você é diretor de arte e redator de criativos para redes sociais. Crie um ${tipo.name.toLowerCase()} (${paginas}, ${tipo.w} × ${tipo.h}) sobre o tema abaixo. Escreva no idioma do tema.

Tema: ${c.topic}

Como a arte é desenhada: fundo escuro com brilho da cor da marca; no alto, a "chamada" em letras grandes (as palavras do "destaque" ganham cor) e, embaixo dela, o "apoio"; no meio, UMA coisa em 3D, escolhida em "visual":
- "icone": uma peça 3D brilhante com o ícone em relevo ("selo" põe um 2º ícone pequeno no canto).
- "tela": um celular 3D mostrando uma interface de verdade, com as "linhas" que você escrever. Tipos de tela: ${TELAS.map((t: { id: string; desc: string }) => `"${t.id}" (${t.desc})`).join("; ")}. Com tela, o "apoio" não aparece: quem conta é a tela. Cada linha tem de 1 a 6 palavras (até 38 letras) e é o que estaria mesmo naquela tela: a mensagem, o ajuste, o passo, o resultado.
- "numero": um mostrador 3D em anel com o "numero" no meio. Só quando houver um número verdadeiro e forte; não invente estatística.

Regras:
- A chamada é o que para o dedo: concreta, sem clichê, de 3 a 8 palavras. Nada de "Descubra", "Você sabia" ou promessa vazia.
- ${c.tipo === "carrossel" ? "Carrossel: a 1ª página é o gancho (faz querer arrastar), as do meio entregam um ponto cada (uma ideia por página, em ordem), e a última fecha com o pedido. Varie o visual: pelo menos duas páginas com tela, e nunca três páginas seguidas com o mesmo visual." : "Página única: a chamada, o visual e o apoio têm de se completar; prefira a tela de celular quando o tema for algo que se faz no celular ou no computador, e o ícone quando for uma ideia."}
- "rotulo" é o nome curto da página (vira o título da tela do celular).
- Não invente fatos, números, preços nem depoimentos. Não cite marcas como se fossem parceiras.
- "icone" e "selo" usam só nomes desta biblioteca (em inglês, exatamente como estão): ${ICONES_UTEIS.join(", ")}.

Responda somente com um objeto JSON válido, sem texto antes ou depois e sem bloco de código, seguindo este JSON Schema:
${JSON.stringify(schemaOf())}`;
}

/** As páginas viram cenas do formato cards (o renderizador desenha a última imagem de cada uma). */
function propsOf(c: Raw, spec: SpecData) {
  const tipo = CRIATIVO_TIPOS.find((t) => t.id === c.tipo) ?? CRIATIVO_TIPOS[0];
  const paginas = spec.paginas.slice(0, c.tipo === "carrossel" ? 8 : 1);
  const obj = (id: string, kind: string, name: string) => ({ id, kind, name, parts: [], x: 0, y: 0, z: 0, size: 0.6, yaw: 0, color: "", enter: "surgir", at: 0, motion: "parado" });
  const scenes = paginas.map((p, k) => {
    const linhas = p.visual === "tela" ? p.linhas.map((l) => clip(l, 38)).filter(Boolean).slice(0, 4) : [];
    const tela = linhas.length >= 1;
    const numero = !tela && p.visual === "numero" ? clip(p.numero, 9) : "";
    const icone = clip(p.icone, 40) || "sparkle";
    return {
      start: k * SEGUNDOS_POR_PAGINA, end: (k + 1) * SEGUNDOS_POR_PAGINA, title: clip(p.rotulo, 28) || clip(p.chamada, 28),
      stage: "nenhum", ground: "", sky: "", camera: "fixa", focus: "",
      objects: [...(tela ? [obj("tela", "tela", p.tela)] : []), obj("icone", "icone", icone), ...(!tela && clip(p.selo, 40) ? [obj("selo", "icone", clip(p.selo, 40))] : [])],
      callouts: linhas.map((text) => ({ target: "tela", text, at: 0 })),
      stat: { value: numero, unit: numero ? clip(p.unidade, 4) : "", label: numero ? clip(p.legenda_numero, 30) : "", at: 0 },
      effects: [], transition: "corte",
    };
  });
  return {
    criativo: {
      w: tipo.w, h: tipo.h, cor: c.cor, arroba: c.arroba, cta: clip(spec.cta, 30),
      chamadas: paginas.map((p) => clip(p.chamada, 70)), destaques: paginas.map((p) => clip(p.destaque, 40)), textos: paginas.map((p) => clip(p.apoio, 110)),
    },
    graph: { scenes },
    pasta: `criativos/${c.id}`,
    seconds: SEGUNDOS_POR_PAGINA,
  };
}

export type CriativoJob = { id: string; kind: "llm" | "render"; prompt: string; schema: Record<string, unknown> };

/** Próximo criativo esperando o agente, já marcado como rodando. A arte só vai para agente que sabe desenhá-la. */
export function claimCriativo(agentVersion: number): CriativoJob | null {
  const fila = all<Raw>("select * from criativos where status = 'queued' and job_id is not null order by updated_at");
  for (const c of fila) {
    if (c.phase === "arte") {
      const spec = Spec.safeParse(json(c.spec, null));
      if (!spec.success) {
        run("update criativos set status = 'error', error = 'O texto deste criativo se perdeu. Crie de novo.', updated_at = ? where id = ?", now(), c.id);
        continue;
      }
      if (agentVersion < CRIATIVO_AGENT_VERSION) continue;
      run("update criativos set status = 'running', started_at = ?, note = 'desenhando' where id = ? and status = 'queued'", now(), c.id);
      return { id: c.job_id!, kind: "render", prompt: "", schema: propsOf(c, spec.data) };
    }
    run("update criativos set status = 'running', started_at = ?, note = 'escrevendo' where id = ? and status = 'queued'", now(), c.id);
    return { id: c.job_id!, kind: "llm", prompt: promptOf(c), schema: schemaOf() };
  }
  return null;
}

export const criativoRunning = (jobId: string) => Boolean(get("select id from criativos where job_id = ? and status = 'running'", jobId));
export function noteCriativo(jobId: string, note: string | null) {
  if (note) run("update criativos set note = ? where job_id = ? and status = 'running'", note.slice(0, 120), jobId);
}

export function finishCriativo(jobId: string, output: unknown, error: string | null) {
  const c = get<Raw>("select * from criativos where job_id = ? and status = 'running'", jobId);
  if (!c) return;
  const fail = (why: string) => run("update criativos set status = 'error', error = ?, updated_at = ? where id = ?", why.slice(0, 300), now(), c.id);
  if (error) return fail(error);
  if (c.phase === "texto") {
    const parsed = Spec.safeParse(output);
    if (!parsed.success || !parsed.data.paginas.length || !parsed.data.paginas[0].chamada.trim()) return fail("A resposta veio em um formato inesperado. Tente de novo.");
    run("update criativos set spec = ?, phase = 'arte', status = 'queued', note = null, job_id = ?, updated_at = ? where id = ?", JSON.stringify(parsed.data), uuid(), now(), c.id);
    return;
  }
  const files = (Array.isArray((output as { files?: unknown })?.files) ? (output as { files: unknown[] }).files : []).filter((f): f is string => typeof f === "string" && f.startsWith(`criativos/${c.id}/`) && Boolean(safeMediaPath(f)));
  if (!files.length) return fail("As imagens não chegaram. Tente de novo.");
  run("update criativos set files = ?, status = 'done', note = null, error = null, updated_at = ? where id = ?", JSON.stringify(files), now(), c.id);
}

/** Criativo parado há muito tempo com o agente: libera para tentar de novo. */
export function expireCriativos() {
  const ago = new Date(Date.now() - 12 * 60_000).toISOString();
  run("update criativos set status = 'error', error = 'O computador não respondeu a tempo.', updated_at = ? where status = 'running' and started_at < ?", now(), ago);
}
