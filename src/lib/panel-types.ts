import type { AiChoice, EngineId, SkillSlug } from "@/lib/content";

/*
 * Tipos das linhas que o painel recebe do servidor. Este arquivo não importa nada do servidor:
 * pode ser usado em componentes de cliente.
 */

export type { AiChoice, EngineId, SkillSlug };

export type Channel = { id: string; handle: string; palette: string; style: string };

/** Tarefa na fila ou rodando agora, com o andamento que o agente informa. */
export type JobProgress = {
  id: string;
  skill: string;
  status: "queued" | "running";
  /** 0 a 100; null enquanto o agente não informou (ou a etapa não tem como medir) */
  progress: number | null;
  /** o que está acontecendo agora, em português ("gravando a narração", "renderizando…") */
  note: string | null;
  /** IA que está rodando a tarefa ("claude:sonnet"); null na fila e nas etapas sem IA (voz, legendas, render) */
  ai: string | null;
  started_at: string | null;
};

/** Etapa cuja última tentativa terminou em erro e que não tem resultado salvo. */
export type FailedStep = { skill: string; error: string };

/** Estado de uma tarefa consultada pelo id (o que `jobStatus` devolve). */
export type JobState = {
  status: "queued" | "running" | "done" | "error";
  error: string | null;
  progress: number | null;
  note: string | null;
} | null;

/** Vídeo com o estado de cada etapa, para o pipeline e a biblioteca. */
export type VideoRow = {
  id: string;
  topic: string;
  style: string;
  format: string;
  mode: string;
  /** modo "sem perguntas": as etapas se encadeiam sozinhas */
  autopilot: boolean;
  handle: string | null;
  /** IA escolhida para este vídeo (id de AI_CHOICES ou "claude:<modelo>"); null = automático (padrão do painel) */
  ai: string | null;
  /** skills com resultado salvo */
  done: string[];
  /** skills já aprovadas */
  approved: string[];
  /** skills na fila ou rodando agora */
  busy: string[];
  /** as mesmas de `busy`, com andamento e recado */
  jobs: JobProgress[];
  /** etapas que falharam na última tentativa e seguem sem resultado */
  failed: FailedStep[];
  /** etapas que este vídeo não precisa (vídeo antigo, renderizado antes de existir a "Direção de cena") */
  skipped: string[];
  /** próxima etapa que dá para rodar agora (null = nenhuma: tudo feito, rodando ou bloqueado) */
  next: SkillSlug | null;
  /** o vídeo final existe (a etapa "animacao" tem um arquivo) */
  pronto: boolean;
  video_url: string | null;
  /** capa do vídeo final (JPG, agente 8 em diante); null nos vídeos antigos: use o quadro de 2 s do vídeo (#t=2) */
  poster_url: string | null;
  created_at: string;
};

/** Resultado salvo de uma etapa, como o estúdio recebe. */
export type StepRow = {
  skill: SkillSlug;
  output: unknown;
  approved: boolean;
  updated_at: string;
  /** programa que rodou: "claude" | "codex" | "api" | "piper" | "whisper" | "remotion" */
  engine: string | null;
  /** IA e modelo que escreveram a etapa ("claude:opus"); null nas etapas sem IA e nas antigas */
  ai: string | null;
  /**
   * Modelo que respondeu de verdade ("claude-sonnet-5-5"), quando o programa informa. Serve para mostrar o
   * modelo mesmo quando a escolha foi "o padrão do programa" ("claude:default"). null no Codex, nas etapas sem IA e nas antigas.
   */
  model_used: string | null;
};

/** Tudo o que o estúdio de um vídeo precisa, numa leitura só. */
export type StudioData = {
  video: {
    id: string;
    topic: string;
    style: string;
    format: string;
    mode: "rapido" | "caprichado";
    autopilot: boolean;
    voice: string | null;
    handle: string | null;
    /** IA escolhida para este vídeo; null = automático */
    ai: string | null;
    created_at: string;
  };
  steps: StepRow[];
  /** tarefas na fila ou rodando, com andamento */
  jobs: JobProgress[];
  failed: FailedStep[];
  skipped: string[];
  next: SkillSlug | null;
  pronto: boolean;
  audio_url: string | null;
  video_url: string | null;
  /** capa do vídeo final (JPG, agente 8 em diante); null nos vídeos antigos: use o quadro de 2 s do vídeo (#t=2) */
  poster_url: string | null;
};

/** O que o painel sabe sobre o agente e as IAs instaladas (para o seletor de IA). */
export type AiStatus = {
  /** o agente deu sinal no último minuto */
  online: boolean;
  /** programa em uso no painel ("claude" | "codex"), ou null se o agente nunca conectou */
  engine: string | null;
  /** programas instalados no computador do agente (do último sinal dele) */
  engines: EngineId[];
  /** IA padrão do painel (setting "ai_default"); null = automático (a IA em uso, com o modelo padrão dela) */
  ai_default: string | null;
  /** nome do computador conectado */
  client: string | null;
  /** versão do agente conectado */
  version: number;
  /**
   * O agente conectado é mais antigo que o deste painel. Enquanto estiver assim, etapas com modelo escolhido
   * (e a animação, se for muito antigo) esperam na fila com o recado "esperando o agente se atualizar".
   * Resolve reiniciando o Viral3D; o agente instalado em outro computador se atualiza sozinho.
   */
  outdated: boolean;
};
