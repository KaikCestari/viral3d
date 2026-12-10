import type { AiChoice, EngineId, SkillSlug } from "@/lib/content";

/* Tipos que o painel recebe do servidor. Não importa nada do servidor: serve em componentes de cliente. */

export type { AiChoice, EngineId, SkillSlug };

export type Channel = { id: string; handle: string; palette: string; style: string };

export type JobProgress = {
  id: string;
  skill: string;
  status: "queued" | "running";
  /** 0 a 100; null enquanto o agente não informou (ou a etapa não tem como medir) */
  progress: number | null;
  note: string | null;
  /** null na fila e nas etapas sem IA (voz, legendas, render) */
  ai: string | null;
  started_at: string | null;
};

export type FailedStep = { skill: string; error: string };

export type JobState = {
  status: "queued" | "running" | "done" | "error";
  error: string | null;
  progress: number | null;
  note: string | null;
} | null;

export type VideoRow = {
  id: string;
  topic: string;
  style: string;
  format: string;
  /** nome do modelo próprio, se o vídeo usa um */
  modelo: string | null;
  mode: string;
  autopilot: boolean;
  handle: string | null;
  /** null = automático (padrão do painel) */
  ai: string | null;
  done: string[];
  approved: string[];
  busy: string[];
  jobs: JobProgress[];
  failed: FailedStep[];
  /** vídeo antigo, renderizado antes de existir a "Direção de cena" */
  skipped: string[];
  /** null = nenhuma: tudo feito, rodando ou bloqueado */
  next: SkillSlug | null;
  pronto: boolean;
  video_url: string | null;
  /** null nos vídeos antigos: use o quadro de 2 s do vídeo (#t=2) */
  poster_url: string | null;
  created_at: string;
};

export type StepRow = {
  skill: SkillSlug;
  output: unknown;
  approved: boolean;
  updated_at: string;
  engine: string | null;
  ai: string | null;
  /** modelo que respondeu de verdade ("claude-sonnet-5-5"), mesmo quando a escolha foi "claude:default". null no Codex e sem IA. */
  model_used: string | null;
};

export type StudioData = {
  video: {
    id: string;
    topic: string;
    style: string;
    format: string;
    /** nome do modelo próprio, se o vídeo usa um */
    modelo: string | null;
    mode: "rapido" | "caprichado";
    autopilot: boolean;
    voice: string | null;
    handle: string | null;
    ai: string | null;
    created_at: string;
  };
  steps: StepRow[];
  jobs: JobProgress[];
  failed: FailedStep[];
  skipped: string[];
  next: SkillSlug | null;
  pronto: boolean;
  audio_url: string | null;
  video_url: string | null;
  /** null nos vídeos antigos: use o quadro de 2 s do vídeo (#t=2) */
  poster_url: string | null;
};

export type AiStatus = {
  online: boolean;
  engine: string | null;
  engines: EngineId[];
  /** null = automático (a IA em uso, com o modelo padrão dela) */
  ai_default: string | null;
  client: string | null;
  version: number;
  /** Agente mais antigo que o painel: etapas com modelo escolhido esperam na fila até ele se atualizar (reiniciar o Viral3D resolve). */
  outdated: boolean;
};

/* ------------------------------------------------ modelos próprios */
/** Receita de um modelo: muda o roteiro e a direção em cima do visual de um formato pronto (`base`). */
export type ModeloDraft = {
  name: string;
  desc: string;
  base: import("@/lib/content").FormatId;
  emoji: string;
  script: string;
  scenes: string;
  visual: string;
  /** duração, em segundos */
  min: number;
  max: number;
  example: string;
};
export type Modelo = ModeloDraft & { id: string };
export type CriativoTipo = "post" | "story" | "carrossel";
/** Uma arte parada (ou as páginas de um carrossel) feita pela IA e desenhada pelo renderizador. */
export type Criativo = {
  id: string;
  topic: string;
  tipo: CriativoTipo;
  cor: string;
  arroba: string;
  /** "texto": a IA está escrevendo · "arte": o renderizador está desenhando. */
  phase: "texto" | "arte";
  status: "queued" | "running" | "done" | "error";
  error: string | null;
  note: string | null;
  legenda: string;
  files: string[];
  created_at: string;
};

export type ChatMsg = { role: "user" | "ai"; text: string };
export type ModeloChat = {
  id: string;
  messages: ChatMsg[];
  draft: ModeloDraft | null;
  status: "idle" | "queued" | "running" | "error";
  error: string | null;
  /** modelo que esta conversa já salvou (salvar de novo atualiza o mesmo) */
  modelo_id: string | null;
  /** o rascunho é igual ao modelo salvo */
  saved: boolean;
};
