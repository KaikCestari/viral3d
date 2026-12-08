import "server-only";
import { all, get, getSetting, json, now, run, setSetting, uuid } from "@/lib/db";
import { ENGINES, SKILLS, aiOf, nextSkill, skippedSkills, type EngineId, type SkillSlug } from "@/lib/content";
import { elevenKey } from "@/lib/elevenlabs";
import { mediaUrl } from "@/lib/media";
import type { Channel, FailedStep, JobProgress, JobState, StepRow, VideoRow } from "@/lib/panel-types";
import { LEGACY_JOB_ERROR, LEGACY_SCENES_ERROR, isLegacyScenes, isLegacyScenesSchema } from "@/lib/scene-graph";

/* Acesso aos dados locais. Instalação de uma pessoa só: sem usuário, sem RLS. */

export type { Channel };
export type Video = {
  id: string;
  channel_id: string | null;
  topic: string;
  style: string;
  format: string;
  mode: "rapido" | "caprichado";
  autopilot: boolean;
  voice: string | null;
  /** IA escolhida para este vídeo ("claude:opus"…); null = automático (padrão do painel) */
  ai: string | null;
  created_at: string;
  handle: string | null;
};
export type Step = StepRow;
export type Job = {
  id: string;
  video_id: string;
  skill: string;
  kind: string;
  prompt: string;
  schema: Record<string, unknown>;
  web: boolean;
  status: string;
  error: string | null;
  /** programa que roda a tarefa: "claude" | "codex" | "piper" | "whisper" | "remotion" */
  engine: string | null;
  /** escolha de IA resolvida na hora em que o agente pegou a tarefa */
  ai: string | null;
  /** modelo passado ao programa; null = o padrão dele */
  model: string | null;
  /** esforço de raciocínio ("medium" | "high"); só nas etapas de texto */
  effort: string | null;
  /** modelo que respondeu de verdade ("claude-sonnet-5-5"), informado pelo agente ao terminar */
  model_used: string | null;
  progress: number | null;
  note: string | null;
};
export type AgentEvent = { id: number; skill: string | null; level: string; message: string; created_at: string };
export type AgentState = { last_seen_at: string | null; client: string | null; engine: string | null; engines: string[]; version: number };
export type PublishSettings = { auto_post: boolean; targets: string[]; post_time: string; use_caption: boolean };

/* ------------------------------------------------ configurações da instalação */
export const profile = () => getSetting<{ name: string | null; voice: string | null }>("profile", { name: null, voice: null });
export const setProfile = (patch: Partial<{ name: string | null; voice: string | null }>) => setSetting("profile", { ...profile(), ...patch });
export const enginePref = () => getSetting<string | null>("engine_pref", null);
/** IA padrão do painel (id de escolha, ver AI_CHOICES); null = automático. */
export const aiDefault = () => {
  const id = getSetting<string | null>("ai_default", null);
  return aiOf(id) ? id : null;
};
export const agentState = () => getSetting<AgentState>("agent_state", { last_seen_at: null, client: null, engine: null, engines: [], version: 1 });
/** Como postar: pelo navegador local (a IA clica por você) ou pelas APIs oficiais. */
export const postVia = () => getSetting<"navegador" | "api">("post_via", "navegador");
export const publishSettings = () => getSetting<PublishSettings>("publish_settings", { auto_post: false, targets: ["instagram"], post_time: "18:00", use_caption: true });

/** IA em uso: a escolhida no painel, se estiver instalada; senão a que o agente sugeriu. */
export function currentEngine(state = agentState()) {
  const chosen = aiOf(aiDefault())?.engine;
  if (chosen && state.engines.includes(chosen)) return chosen;
  const pref = enginePref();
  return pref && state.engines.includes(pref) ? pref : state.engine;
}

/** Define a IA padrão do painel (null = automático). O programa em uso acompanha a escolha. */
export function setAiDefault(id: string | null) {
  const choice = aiOf(id);
  setSetting("ai_default", choice ? choice.id : null);
  if (choice) setSetting("engine_pref", choice.engine);
}

/** Troca só o programa (Claude Code ou Codex). Se a IA padrão era do outro, passa a ser o padrão deste. */
export function setEnginePref(engine: EngineId) {
  setSetting("engine_pref", engine);
  if (aiOf(aiDefault())?.engine !== engine) setSetting("ai_default", `${engine}:default`);
}

export type ResolvedAi = { ai: string; engine: EngineId; model: string | null; warn: string | null };

/**
 * Qual IA roda uma tarefa de texto: a do vídeo; senão a padrão do painel; senão o programa em uso
 * com o modelo padrão dele. Se o programa escolhido não está instalado no computador conectado,
 * usa o que estiver, com o modelo padrão, e devolve um aviso para o registro.
 */
export function resolveAi(videoAi: string | null, state = agentState()): ResolvedAi {
  const wanted = aiOf(videoAi) ?? aiOf(aiDefault());
  const installed = state.engines.filter((e): e is EngineId => e in ENGINES);
  if (wanted && (installed.includes(wanted.engine) || !installed.length)) {
    return { ai: wanted.id, engine: wanted.engine, model: wanted.model, warn: null };
  }
  const current = currentEngine(state);
  const engine: EngineId = current && current in ENGINES && (!installed.length || installed.includes(current as EngineId)) ? (current as EngineId) : installed[0] ?? "claude";
  return {
    ai: `${engine}:default`,
    engine,
    model: null,
    warn: wanted ? `${wanted.name} foi escolhido, mas o ${ENGINES[wanted.engine].name} não está instalado neste computador. Usei o ${ENGINES[engine].name} com o modelo padrão.` : null,
  };
}

/* ------------------------------------------------ perfis das redes */
export const channels = () => all<Channel>("select id, handle, palette, style from channels order by created_at");
export const addChannel = (c: Omit<Channel, "id">) => run("insert into channels (id, handle, palette, style, created_at) values (?, ?, ?, ?, ?)", uuid(), c.handle, c.palette, c.style, now());

/* ------------------------------------------------ vídeos */
type VideoRaw = Omit<Video, "autopilot"> & { autopilot: number };
const toVideo = (v: VideoRaw): Video => ({ ...v, autopilot: Boolean(v.autopilot) });

export function getVideo(id: string): Video | null {
  const v = get<VideoRaw>("select v.*, c.handle from videos v left join channels c on c.id = v.channel_id where v.id = ?", id);
  return v ? toVideo(v) : null;
}

export function createVideo(v: { topic: string; style: string; format: string; mode: string; channel_id: string | null; voice: string | null; autopilot: boolean; ai?: string | null }) {
  const id = uuid();
  run(
    "insert into videos (id, channel_id, topic, style, format, mode, autopilot, voice, ai, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    id, v.channel_id, v.topic, v.style, v.format, v.mode, v.autopilot ? 1 : 0, v.voice, aiOf(v.ai)?.id ?? null, now(),
  );
  return id;
}

export const deleteVideo = (id: string) => run("delete from videos where id = ?", id);
export const setAutopilot = (id: string, on: boolean) => run("update videos set autopilot = ? where id = ?", on ? 1 : 0, id);
/** Troca a IA de um vídeo (null = automático). Vale para as tarefas que ainda não começaram. */
export const setVideoAi = (id: string, ai: string | null) => run("update videos set ai = ? where id = ?", aiOf(ai)?.id ?? null, id);

export function steps(videoId: string): Step[] {
  return all<{ skill: SkillSlug; output: string; approved: number; engine: string | null; ai: string | null; model_used: string | null; updated_at: string }>(
    "select skill, output, approved, engine, ai, model_used, updated_at from video_steps where video_id = ?", videoId,
  ).map((s) => ({ ...s, output: json(s.output, {}), approved: Boolean(s.approved) }));
}

/** Salva o resultado de uma etapa. `ai` é a escolha ("claude:opus") e `modelUsed` o modelo que respondeu de verdade. */
export function saveStep(videoId: string, skill: string, output: unknown, approved: boolean, engine: string | null, ai: string | null = null, modelUsed: string | null = null) {
  run(
    `insert into video_steps (video_id, skill, output, approved, engine, ai, model_used, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?)
     on conflict (video_id, skill) do update set output = excluded.output, approved = excluded.approved, engine = excluded.engine, ai = excluded.ai,
       model_used = excluded.model_used, updated_at = excluded.updated_at`,
    videoId, skill, JSON.stringify(output), approved ? 1 : 0, engine, ai, modelUsed, now(),
  );
}

export const approveStep = (videoId: string, skill: string) => run("update video_steps set approved = 1 where video_id = ? and skill = ?", videoId, skill);
export const approveAll = (videoId: string) => run("update video_steps set approved = 1 where video_id = ?", videoId);
export const updateStepOutput = (videoId: string, skill: string, output: unknown) =>
  run("update video_steps set output = ? where video_id = ? and skill = ?", JSON.stringify(output), videoId, skill);
/** Resultado editado à mão: troca o conteúdo e marca a hora (quem fez a etapa continua o mesmo). */
export const editStepOutput = (videoId: string, skill: string, output: unknown) =>
  run("update video_steps set output = ?, updated_at = ? where video_id = ? and skill = ?", JSON.stringify(output), now(), videoId, skill);

/* ------------------------------------------------ estado de cada vídeo para as telas */
type OpenJob = JobProgress & { video_id: string };
const toProgress = ({ id, skill, status, progress, note, ai, started_at }: OpenJob): JobProgress => ({ id, skill, status, progress, note, ai, started_at });
type LastJob = { video_id: string; skill: string; status: string; error: string | null };

const openJobs = (videoId?: string) =>
  all<OpenJob>(
    `select id, video_id, skill, status, progress, note, ai, started_at from skill_jobs
     where status in ('queued', 'running') ${videoId ? "and video_id = ?" : ""} order by created_at`,
    ...(videoId ? [videoId] : []),
  );

/** Última tentativa de cada etapa (para saber quais terminaram em erro). */
const lastJobs = (videoId?: string) =>
  all<LastJob>(
    `select video_id, skill, status, error from (
       select video_id, skill, status, error, row_number() over (partition by video_id, skill order by created_at desc, rowid desc) as n
       from skill_jobs ${videoId ? "where video_id = ?" : ""}
     ) where n = 1`,
    ...(videoId ? [videoId] : []),
  );

const mediaPathOf = (v: unknown) => (typeof v === "string" && v ? v : null);

/**
 * O que as telas precisam saber de um vídeo além dos resultados: fila, falhas, próxima etapa e se está pronto.
 * `output` só precisa vir preenchido na animação (arquivo do vídeo e capa) e na direção de cena (motor antigo ou novo).
 *
 * Direção de cena do motor antigo (isLegacyScenes) num vídeo que ainda não foi renderizado: ela não serve ao
 * renderizador novo, então para a próxima etapa conta como não feita (a próxima é refazê-la, nunca a animação).
 * Vídeo antigo já renderizado continua pronto como estava.
 */
function progressOf(done: { skill: string; output: unknown }[], open: OpenJob[], last: LastJob[]) {
  const names = done.map((s) => s.skill);
  const anim = done.find((s) => s.skill === "animacao")?.output as { video_path?: unknown; poster_path?: unknown } | undefined;
  const videoPath = mediaPathOf(anim?.video_path);
  const posterPath = videoPath ? mediaPathOf(anim?.poster_path) : null;
  const pronto = Boolean(videoPath);
  const skipped = skippedSkills(names, pronto);
  const jobs = open.map(toProgress);
  const busy = jobs.map((j) => j.skill);
  const legacy = !pronto && isLegacyScenes(done.find((s) => s.skill === "cenas")?.output);
  const ready = legacy ? names.filter((n) => n !== "cenas") : names;
  // a falha conta pelo que vale (`ready`): refazer a direção de cena antiga e falhar aparece como falha
  const failed: FailedStep[] = last
    .filter((j) => j.status === "error" && !ready.includes(j.skill) && !busy.includes(j.skill))
    .map((j) => ({ skill: j.skill, error: j.error ?? "A etapa falhou. Tente de novo." }));
  const next = nextSkill([...ready, ...skipped], busy)?.slug ?? null;
  return { pronto, skipped, jobs, busy, failed, next, videoPath, posterPath, legacy };
}

/** Vídeos com o estado de cada etapa, para o pipeline e a biblioteca. */
export function videoRows(): VideoRow[] {
  const videos = all<VideoRaw>("select v.*, c.handle from videos v left join channels c on c.id = v.channel_id order by v.created_at desc");
  const allSteps = all<{ video_id: string; skill: string; approved: number; output: string }>("select video_id, skill, approved, output from video_steps");
  const open = openJobs();
  const last = lastJobs();
  return videos.map((raw) => {
    const v = toVideo(raw);
    const mine = allSteps.filter((s) => s.video_id === v.id);
    // só a animação (arquivo do vídeo e capa) e, antes do render, a direção de cena (motor antigo?) precisam do conteúdo
    const rendered = mine.some((s) => s.skill === "animacao");
    const state = progressOf(
      mine.map((s) => ({ skill: s.skill, output: s.skill === "animacao" || (s.skill === "cenas" && !rendered) ? json(s.output, {}) : null })),
      open.filter((j) => j.video_id === v.id),
      last.filter((j) => j.video_id === v.id),
    );
    return {
      id: v.id,
      topic: v.topic,
      style: v.style,
      format: v.format,
      mode: v.mode,
      autopilot: v.autopilot,
      handle: v.handle,
      ai: aiOf(v.ai)?.id ?? null,
      created_at: v.created_at,
      video_url: state.videoPath ? mediaUrl(state.videoPath) : null,
      poster_url: state.posterPath ? mediaUrl(state.posterPath) : null,
      // direção de cena antiga num vídeo sem render não conta como feita: o quadro mostra a etapa para refazer
      done: mine.map((s) => s.skill).filter((s) => !(state.legacy && s === "cenas")),
      approved: mine.filter((s) => s.approved && !(state.legacy && s.skill === "cenas")).map((s) => s.skill),
      busy: state.busy,
      jobs: state.jobs,
      failed: state.failed,
      skipped: state.skipped,
      next: state.next,
      pronto: state.pronto,
    };
  });
}

/** Estado de um vídeo para o estúdio: resultados, fila com andamento, falhas e próxima etapa. */
export function videoState(videoId: string) {
  const list = steps(videoId);
  return { steps: list, ...progressOf(list, openJobs(videoId), lastJobs(videoId)) };
}

/* ------------------------------------------------ fila de tarefas dos agentes */
type JobRaw = Omit<Job, "schema" | "web"> & { schema: string; web: number };
const toJob = (j: JobRaw): Job => ({ ...j, schema: json(j.schema, {}), web: Boolean(j.web) });

export const busySkills = (videoId: string) => openJobs(videoId).map((j) => j.skill);
/** Tarefas na fila ou rodando de um vídeo, com o andamento informado pelo agente. */
export const videoJobs = (videoId: string): JobProgress[] => openJobs(videoId).map(toProgress);

export function pendingJob(videoId: string, skill: string) {
  return get<{ id: string }>("select id from skill_jobs where video_id = ? and skill = ? and status in ('queued', 'running') limit 1", videoId, skill);
}

export function enqueueJob(j: { video_id: string; skill: string; kind: string; prompt: string; schema: object; web: boolean }) {
  const id = uuid();
  run(
    "insert into skill_jobs (id, video_id, skill, kind, prompt, schema, web, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
    id, j.video_id, j.skill, j.kind, j.prompt, JSON.stringify(j.schema), j.web ? 1 : 0, now(),
  );
  return id;
}

export const jobState = (id: string): JobState =>
  get<NonNullable<JobState>>("select status, error, progress, note from skill_jobs where id = ?", id) ?? null;

/** Tarefa pelo id (a rota de conclusão precisa do vídeo e do texto enviado). */
export function getJob(id: string): Job | null {
  const j = get<JobRaw>("select * from skill_jobs where id = ?", id);
  return j ? toJob(j) : null;
}

/**
 * O agente informa o andamento de uma tarefa que está rodando.
 * Devolve false se ela não está mais rodando (vídeo apagado, tempo esgotado): o agente pode parar.
 */
export function setJobProgress(id: string, patch: { progress?: number | null; note?: string | null }): boolean {
  const progress = typeof patch.progress === "number" && Number.isFinite(patch.progress) ? Math.max(0, Math.min(100, Math.round(patch.progress))) : null;
  const note = typeof patch.note === "string" && patch.note.trim() ? patch.note.trim().slice(0, 200) : null;
  const r = run("update skill_jobs set progress = coalesce(?, progress), note = coalesce(?, note) where id = ? and status = 'running'", progress, note, id);
  if (Number(r.changes) > 0) return true;
  // tarefas do navegador não têm andamento, mas continuam valendo
  return Boolean(get("select id from browser_jobs where id = ? and status = 'running'", id));
}

export function logEvent(skill: string | null, level: string, message: string) {
  run("insert into agent_events (skill, level, message, created_at) values (?, ?, ?, ?)", skill, level, message.slice(0, 2000), now());
}
export const recentEvents = (limit = 60) => all<AgentEvent>("select * from agent_events order by id desc limit ?", limit).reverse();

const ENGINE_LABEL: Record<string, string> = { codex: "ChatGPT (Codex)", claude: "Claude Code", piper: "gerador de voz", elevenlabs: "ElevenLabs", whisper: "Whisper local", remotion: "renderizador" };

/** Recado inicial de cada etapa, mostrado assim que o agente pega a tarefa (ele troca conforme avança). */
const FIRST_NOTE: Record<string, string> = {
  pesquisa: "pesquisando na web e conferindo as fontes",
  ganchos: "escrevendo os ganchos",
  roteiro: "escrevendo o roteiro",
  storyboard: "desenhando o storyboard",
  legenda: "escrevendo o texto do post",
  cenas: "pensando nas cenas",
  narracao: "gravando a narração",
  sincronia: "ouvindo a narração (Whisper)",
  animacao: "preparando o renderizador",
};

/**
 * Versão do agente que acompanha este painel (a constante VERSION de public/agent.mjs). O sinal de vida
 * devolve este número: um agente mais antigo, instalado em outro computador, se atualiza ao recebê-lo.
 * 8 = renderizador novo (direção de cena v2, public/agent-render/run.mjs) e capa do vídeo (poster_path).
 * 9 = narração pela ElevenLabs (schema.provider = "elevenlabs").
 */
export const AGENT_VERSION = 9;
/**
 * Versão mínima do agente para cada tipo de tarefa (programas antigos não sabem fazer as novas).
 * Render: só o agente 8 roda o renderizador da direção de cena v2; o 7 desenharia cenas vazias com o antigo.
 */
const MIN_VERSION: Record<string, number> = { llm: 1, tts: 2, stt: 2, render: 8 };
export const RENDER_AGENT_VERSION = MIN_VERSION.render;
const ELEVEN_AGENT_VERSION = 9;
/** A partir desta versão o agente obedece ao modelo escolhido para a tarefa; os anteriores rodavam sempre o padrão do programa. */
export const MODEL_AGENT_VERSION = 7;
let warnedOldAgent = 0;

/** Recado da tarefa que ficou na fila esperando um agente mais novo. */
const HOLD_NOTE = "esperando o agente se atualizar";

/**
 * Tarefa que o agente conectado não sabe fazer por ser antigo: fica na fila com um recado e o painel avisa
 * (no máximo a cada 10 minutos). Rodar assim mesmo trocaria, sem ninguém perceber, o modelo que a pessoa escolheu.
 */
function holdForUpdate(held: { job: { id: string; skill: string; note: string | null }; needs: number; choice: string | null }, version: number) {
  if (held.job.note !== HOLD_NOTE) run("update skill_jobs set note = ? where id = ? and status = 'queued'", HOLD_NOTE, held.job.id);
  if (Date.now() - warnedOldAgent < 600_000) return;
  warnedOldAgent = Date.now();
  const name = SKILLS.find((s) => s.slug === held.job.skill)?.name ?? held.job.skill;
  const how = "Reinicie o Viral3D para atualizar; o agente instalado em outro computador se atualiza sozinho em até 30 minutos.";
  logEvent(
    held.job.skill,
    "warn",
    held.choice
      ? `“${name}” foi pedida no ${held.choice}, mas o agente conectado é da versão ${version} e só a partir da ${held.needs} ele sabe escolher o modelo. ${how}`
      : `“${name}” está na fila, mas o agente conectado é da versão ${version} e ela precisa da ${held.needs}. ${how}`,
  );
}

/** O agente avisa que está vivo, quais IAs tem e em que versão está. */
export function heartbeat(s: { client: string; engine: string; engines: string[]; version: number }) {
  setSetting("agent_state", { last_seen_at: now(), client: s.client.slice(0, 80), engine: s.engine, engines: s.engines, version: s.version } satisfies AgentState);
  // tarefa parada há muito tempo é dada como perdida (render demora mais; a direção de cena também: o agente
  // dá até 30 minutos a ela, SCENES_TIMEOUT_MS em public/agent.mjs)
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  run(
    `update skill_jobs set status = 'error', error = 'O agente não respondeu a tempo.', finished_at = ?
     where status = 'running' and started_at < (case when kind = 'render' then ? when skill = 'cenas' then ? else ? end)`,
    now(), ago(90), ago(40), ago(20),
  );
  run("update browser_jobs set status = 'error', error = 'O agente não respondeu a tempo.', finished_at = ? where status = 'running' and started_at < ?", now(), ago(45));
  return currentEngine();
}

/* ------------------------------------------------ tarefas do navegador (abrir para login, postar) */
export type BrowserJob = { id: string; kind: "browser" | "post"; payload: Record<string, unknown>; status: string; error: string | null; result: Record<string, unknown> | null; created_at: string; finished_at: string | null };
type BrowserRaw = Omit<BrowserJob, "payload" | "result"> & { payload: string; result: string | null };
const toBrowser = (j: BrowserRaw): BrowserJob => ({ ...j, payload: json(j.payload, {}), result: j.result ? json(j.result, {}) : null });

export function enqueueBrowserJob(kind: BrowserJob["kind"], payload: Record<string, unknown>) {
  // não empilha dois pedidos iguais de "abrir o navegador"
  if (kind === "browser" && get("select id from browser_jobs where kind = 'browser' and status in ('queued', 'running')")) return null;
  const id = uuid();
  run("insert into browser_jobs (id, kind, payload, created_at) values (?, ?, ?, ?)", id, kind, JSON.stringify(payload), now());
  return id;
}
export const browserJobs = (limit = 10) => all<BrowserRaw>("select * from browser_jobs order by created_at desc limit ?", limit).map(toBrowser);
export function getBrowserJob(id: string) {
  const j = get<BrowserRaw>("select * from browser_jobs where id = ?", id);
  return j ? toBrowser(j) : null;
}
export function finishBrowserJob(id: string, result: Record<string, unknown> | null, error: string | null) {
  run("update browser_jobs set status = ?, result = ?, error = ?, finished_at = ? where id = ? and status = 'running'", error ? "error" : "done", result ? JSON.stringify(result) : null, error, now(), id);
}

/**
 * Entrega a próxima tarefa da fila (ou null).
 * A IA é decidida aqui, e não quando a tarefa entrou na fila: trocar a IA do vídeo ou a padrão do painel
 * vale para tudo o que ainda não começou.
 */
/** O que o agente informa junto do pedido de tarefa. Agentes antigos não informam: vale o último sinal de vida. */
export type ClaimInfo = { version?: number; engines?: string[] };

export function claimJob(seen: ClaimInfo = {}): Job | null {
  const last = agentState();
  // o pedido chega antes do primeiro sinal de vida quando o agente acabou de subir: vale o que ele diz agora
  const state: AgentState = {
    ...last,
    version: typeof seen.version === "number" && Number.isInteger(seen.version) && seen.version > 0 ? seen.version : last.version,
    engines: seen.engines ?? last.engines,
  };
  const queued = all<JobRaw>("select * from skill_jobs where status = 'queued' order by created_at");
  let next: JobRaw | null = null;
  let video: Video | null = null;
  let who: ResolvedAi | null = null;
  let held: Parameters<typeof holdForUpdate>[0] | null = null;
  for (const j of queued) {
    // render pedido antes da atualização, com a direção de cena do motor antigo: o renderizador novo
    // desenharia cenas vazias. Sai da fila com o erro, e o estúdio pede para refazer a direção de cena.
    if (j.kind === "render" && isLegacyScenes(json<{ graph?: unknown }>(j.schema, {}).graph)) {
      run("update skill_jobs set status = 'error', error = ?, finished_at = ? where id = ? and status = 'queued'", LEGACY_SCENES_ERROR, now(), j.id);
      logEvent(j.skill, "error", LEGACY_SCENES_ERROR);
      continue;
    }
    // direção de cena pedida antes da atualização: o prompt e o esquema guardados são os do motor antigo, e a
    // resposta seria recusada na volta. Sai da fila já, sem gastar a IA (muitos minutos no esforço alto).
    if (j.skill === "cenas" && isLegacyScenesSchema(json<unknown>(j.schema, {}))) {
      run("update skill_jobs set status = 'error', error = ?, finished_at = ? where id = ? and status = 'queued'", LEGACY_JOB_ERROR, now(), j.id);
      logEvent(j.skill, "error", LEGACY_JOB_ERROR);
      continue;
    }
    // narração na ElevenLabs: só o agente 9 sabe gravar; um mais antigo gravaria com outra voz
    const needs = Math.max(MIN_VERSION[j.kind] ?? 1, j.kind === "tts" && json<{ provider?: string }>(j.schema, {}).provider === "elevenlabs" ? ELEVEN_AGENT_VERSION : 0);
    if (state.version < needs) {
      held ??= { job: j, needs, choice: null };
      continue;
    }
    const v = getVideo(j.video_id);
    if (j.kind === "llm") {
      const r = resolveAi(v?.ai ?? null, state);
      if (r.model && state.version < MODEL_AGENT_VERSION) {
        held ??= { job: j, needs: MODEL_AGENT_VERSION, choice: aiOf(r.ai)?.name ?? r.ai };
        continue;
      }
      who = r;
    }
    next = j;
    video = v;
    break;
  }
  if (held) holdForUpdate(held, state.version);

  if (!next) {
    if (state.version < 5) return null;
    const b = get<BrowserRaw>("select * from browser_jobs where status = 'queued' order by created_at limit 1");
    if (!b) return null;
    run("update browser_jobs set status = 'running', started_at = ? where id = ? and status = 'queued'", now(), b.id);
    logEvent("publicar", "info", b.kind === "post" ? "Postando pelo navegador" : "Abrindo o navegador para você entrar nas redes");
    // mesmo formato das outras tarefas: o agente lê kind e schema; quem clica é a IA padrão do painel
    const poster = resolveAi(null, state);
    return { id: b.id, video_id: "", skill: "publicar", kind: b.kind, prompt: "", schema: json(b.payload, {}), web: false, status: "running", error: null, engine: poster.engine, ai: poster.ai, model: poster.model, effort: null, model_used: null, progress: null, note: null };
  }

  const eleven = next.kind === "tts" && json<{ provider?: string }>(next.schema, {}).provider === "elevenlabs";
  let used = { engine: next.kind === "tts" ? (eleven ? "elevenlabs" : "piper") : next.kind === "stt" ? "whisper" : "remotion", ai: null as string | null, model: null as string | null, effort: null as string | null };
  let label = ENGINE_LABEL[used.engine] ?? used.engine;
  if (who) {
    if (who.warn) logEvent(next.skill, "warn", who.warn);
    // a direção de cena é a etapa que mais pesa no resultado: sempre no esforço alto
    used = { engine: who.engine, ai: who.ai, model: who.model, effort: next.skill === "cenas" || video?.mode === "caprichado" ? "high" : "medium" };
    label = `${aiOf(who.ai)?.name ?? ENGINE_LABEL[who.engine]} (esforço ${used.effort === "high" ? "alto" : "médio"})`;
  }
  const note = FIRST_NOTE[next.skill] ?? null;
  run(
    "update skill_jobs set status = 'running', started_at = ?, engine = ?, ai = ?, model = ?, effort = ?, model_used = null, progress = null, note = ? where id = ? and status = 'queued'",
    now(), used.engine, used.ai, used.model, used.effort, note, next.id,
  );
  logEvent(next.skill, "info", `Começou a rodar no ${label}`);
  const job = toJob({ ...next, ...used, status: "running", model_used: null, progress: null, note });
  // a chave da ElevenLabs vai só na entrega ao agente: não fica gravada na fila
  if (eleven) {
    const key = elevenKey();
    if (!key) {
      const error = "A voz escolhida é da ElevenLabs, mas a conta não está conectada. Conecte em Voz ou escolha outra voz.";
      run("update skill_jobs set status = 'error', error = ?, finished_at = ? where id = ?", error, now(), job.id);
      logEvent(job.skill, "error", error);
      return null;
    }
    job.schema = { ...job.schema, api_key: key };
  }
  return job;
}

/** Nome de modelo informado pelo agente ("claude-sonnet-5-5"): só o que tem cara de nome de modelo é guardado. */
const cleanModel = (m: string | null | undefined) => (typeof m === "string" && /^[\w.\-\[\]:@/]{1,80}$/.test(m.trim()) ? m.trim() : null);

/**
 * Resultado de uma tarefa. No modo "sem perguntas" a etapa entra aprovada. Devolve o vídeo, se salvou.
 * `modelUsed` é o modelo que respondeu de verdade, quando o programa da IA informa (só nas etapas de texto).
 */
export function completeJob(id: string, skill: string, output: unknown | null, error: string | null, modelUsed: string | null = null): { video: Video; saved: boolean } | null {
  const job = get<JobRaw>("select * from skill_jobs where id = ? and skill = ? and status = 'running'", id, skill);
  if (!job) return null;
  const video = getVideo(job.video_id);
  if (!video) return null;
  if (error || !output) {
    run("update skill_jobs set status = 'error', error = ?, finished_at = ? where id = ?", (error ?? "Resposta inválida.").slice(0, 500), now(), id);
    logEvent(skill, "error", error ?? "Resposta inválida.");
    return { video, saved: false };
  }
  const used = job.kind === "llm" ? cleanModel(modelUsed) : null;
  saveStep(job.video_id, skill, output, video.autopilot, job.engine, job.ai, used);
  run("update skill_jobs set status = 'done', progress = 100, model_used = ?, finished_at = ? where id = ?", used, now(), id);
  logEvent(skill, "ok", used ? `Concluída (modelo ${used})` : "Concluída");
  return { video, saved: true };
}

/** Próxima etapa que dá para rodar num vídeo (para o modo "sem perguntas"). */
export const nextFor = (videoId: string): SkillSlug | null => videoState(videoId).next;

/* ------------------------------------------------ redes sociais e postagens */
export type SocialAccount = {
  provider: "meta" | "tiktok" | "youtube";
  account_id: string | null;
  account_name: string | null;
  avatar_url: string | null;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  extra: Record<string, unknown>;
};

export function socialAccounts(): SocialAccount[] {
  return all<Omit<SocialAccount, "extra"> & { extra: string }>("select * from social_accounts").map((a) => ({ ...a, extra: json(a.extra, {}) }));
}
export function saveSocialAccount(a: SocialAccount) {
  run(
    `insert into social_accounts (provider, account_id, account_name, avatar_url, access_token, refresh_token, expires_at, extra, created_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?)
     on conflict (provider) do update set account_id = excluded.account_id, account_name = excluded.account_name, avatar_url = excluded.avatar_url,
       access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, extra = excluded.extra`,
    a.provider, a.account_id, a.account_name, a.avatar_url, a.access_token, a.refresh_token, a.expires_at, JSON.stringify(a.extra), now(),
  );
}
export const updateSocialTokens = (provider: string, access: string, refresh: string | null, expires: string | null) =>
  run("update social_accounts set access_token = ?, refresh_token = ?, expires_at = ? where provider = ?", access, refresh, expires, provider);
export const deleteSocialAccount = (provider: string) => run("delete from social_accounts where provider = ?", provider);

export type Post = { id: string; video_id: string | null; media_path: string; title: string | null; caption: string; targets: string[]; scheduled_at: string; status: string; results: Record<string, { ok: boolean; url?: string; error?: string; note?: string }> };
type PostRaw = Omit<Post, "targets" | "results"> & { targets: string; results: string };
const toPost = (p: PostRaw): Post => ({ ...p, targets: json(p.targets, []), results: json(p.results, {}) });

export const posts = (limit = 30) => all<PostRaw>("select * from posts order by scheduled_at desc limit ?", limit).map(toPost);
export const getPost = (id: string) => {
  const p = get<PostRaw>("select * from posts where id = ?", id);
  return p ? toPost(p) : null;
};
export function createPost(p: { video_id: string | null; media_path: string; title: string | null; caption: string; targets: string[]; scheduled_at: string }) {
  const id = uuid();
  run(
    "insert into posts (id, video_id, media_path, title, caption, targets, scheduled_at, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)",
    id, p.video_id, p.media_path, p.title, p.caption, JSON.stringify(p.targets), p.scheduled_at, now(),
  );
  return id;
}
export const setPostStatus = (id: string, status: string, results?: Post["results"]) =>
  results ? run("update posts set status = ?, results = ? where id = ?", status, JSON.stringify(results), id) : run("update posts set status = ? where id = ?", status, id);
export const duePosts = (limit = 5) =>
  all<{ id: string }>("select id from posts where status = 'queued' and scheduled_at <= ? order by scheduled_at limit ?", now(), limit).map((p) => p.id);
