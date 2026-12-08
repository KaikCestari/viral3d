"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SKILLS, VIDEOS, aiOf, formatOf, type Skill } from "@/lib/content";
import type { AiStatus, JobProgress, VideoRow } from "@/lib/panel-types";
import { Dialog, Menu, MenuItem, MenuSeparator, SubmitButton, toast, useNewVideoRequest } from "@/components/panel/client";
import { ENGINE_ICON, Icon, SKILL_ICON, type IconName } from "@/components/panel/icons";
import { stepLabel, stepStateOf, type StepState } from "@/components/panel/steps";
import { Badge, Button, Card, LinkButton, Notice, ProgressBar, Spinner, cx } from "@/components/panel/ui";
import { deleteVideo } from "./actions";
import type { Voice } from "@/lib/voices";
import { NewVideoForm, newVideoDraft, type VideoDraft } from "./forms";
import { jobStatus, runSkillAction, type RunResult } from "./video/[id]/actions";
import type { AgentState } from "./views/pipeline";

/*
 * Tela de produção, a parte que mexe:
 * - NewVideoPanel: o "novo vídeo". Sem nenhum vídeo, fica aberto na página; depois, abre num diálogo
 *   (folha de baixo no celular) pelo botão "Novo vídeo", pelo "+" da barra, pela tecla N ou por /painel?novo=1.
 * - PipelineBoard: um vídeo por linha, com capa, etapas, o que está acontecendo agora e a próxima ação.
 *   Enquanto algo roda, atualiza sozinho (a moldura não faz isso nesta tela).
 */

/** Etapas que aparecem na barra (as que existem no painel; "Publicar" ainda não). */
const PIPE = SKILLS.filter((s) => s.ready);
const skillName = (slug: string) => SKILLS.find((s) => s.slug === slug)?.name ?? slug;
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const HELD_NOTE = "esperando o agente se atualizar";

/* ------------------------------------------------------------------ novo vídeo */

export function NewVideoPanel({
  inline,
  channels,
  defaultVoice,
  voices,
  ai,
  agent,
}: {
  inline: boolean;
  channels: { id: string; handle: string }[];
  defaultVoice?: string | null;
  voices?: Voice[];
  ai: AiStatus;
  agent: AgentState;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<VideoDraft>(() => newVideoDraft(defaultVoice));
  const topicRef = useRef<HTMLTextAreaElement>(null);

  useNewVideoRequest(() => {
    if (!inline) return setOpen(true);
    const el = topicRef.current;
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  });

  // no computador o cursor já vai para o tema; no celular não (o teclado cobriria a folha)
  useEffect(() => {
    if (open && window.matchMedia("(pointer: fine)").matches) topicRef.current?.focus();
  }, [open]);

  const onCreated = ({ review, id }: { review: boolean; id?: string }) => {
    setOpen(false);
    const waiting = agent === "offline" || agent === "none";
    toast(review ? "Vídeo criado. Rode a primeira etapa quando quiser." : waiting ? "Vídeo criado. Ele começa quando o agente ligar." : "Vídeo criado. O agente já vai começar.", {
      tone: "ok",
      action: id ? { label: "Abrir", onClick: () => router.push(`/painel/video/${id}`) } : undefined,
    });
  };

  const form = (variant: "inline" | "dialog") => (
    <NewVideoForm variant={variant} channels={channels} defaultVoice={defaultVoice} voices={voices} ai={ai} draft={draft} onDraftChange={setDraft} onCreated={onCreated} topicRef={topicRef} />
  );

  if (inline) {
    return (
      <Card as="section" aria-label="Novo vídeo" className="min-w-0">
        {form("inline")}
      </Card>
    );
  }
  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Novo vídeo" size="lg">
      {form("dialog")}
    </Dialog>
  );
}

/* ------------------------------------------------------------------ quadro */

type RowError = { text: string; skill: string; needsComputer?: boolean };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function omit<T>(obj: Record<string, T>, key: string) {
  const next = { ...obj };
  delete next[key];
  return next;
}

export function PipelineBoard({ videos, agent, online }: { videos: VideoRow[]; agent?: AgentState; /** compatibilidade: use `agent` */ online?: boolean }) {
  const state: AgentState = agent ?? (online ? "online" : "offline");
  const router = useRouter();
  const [pending, setPending] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, RowError>>({});
  const [confirm, setConfirm] = useState<VideoRow | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // enquanto algo roda ou está na fila, busca o estado novo a cada 4 s (só com a aba visível)
  const live = Object.keys(pending).length > 0 || videos.some((v) => v.jobs.length > 0);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [live, router]);

  /** Acompanha uma tarefa recém-criada: atualiza o quadro assim que ela termina ou falha. */
  async function watch(videoId: string, jobId: string) {
    for (let i = 0; i < 600 && alive.current; i++) {
      await sleep(3000);
      if (!alive.current) return;
      const st = await jobStatus(jobId, videoId).catch(() => undefined);
      if (st === undefined) continue;
      if (!st || st.status === "done" || st.status === "error") {
        router.refresh();
        return;
      }
    }
  }

  async function run(v: VideoRow, skill: string, opts?: { allowOffline?: boolean }) {
    setErrors((e) => omit(e, v.id));
    setPending((p) => ({ ...p, [v.id]: skill }));
    let r: RunResult;
    try {
      r = await runSkillAction(v.id, skill, opts);
    } catch {
      r = { ok: false, error: "Não consegui falar com o painel. Confira a conexão e tente de novo." };
    }
    if (!r.ok) {
      const fail = r;
      setErrors((e) => ({ ...e, [v.id]: { text: fail.error, skill, needsComputer: fail.needsComputer } }));
    } else {
      router.refresh();
      if (r.jobId) void watch(v.id, r.jobId);
      await sleep(900); // dá tempo de a linha mostrar a tarefa antes de soltar o botão
    }
    setPending((p) => omit(p, v.id));
  }

  async function remove(form: FormData) {
    setDeleteError("");
    try {
      await deleteVideo(form);
      setConfirm(null);
      toast("Vídeo apagado", { tone: "ok" });
    } catch {
      setDeleteError("Não consegui apagar o vídeo. Confira a conexão e tente de novo.");
    }
  }

  return (
    <>
      <ul className="ui-list" aria-label="Vídeos">
        {videos.map((v) => (
          <VideoLine
            key={v.id}
            v={v}
            agent={state}
            pending={pending[v.id] ?? null}
            error={errors[v.id] ?? null}
            onRun={(skill, opts) => run(v, skill, opts)}
            onDismiss={() => setErrors((e) => omit(e, v.id))}
            onDelete={() => {
              setDeleteError("");
              setConfirm(v);
            }}
          />
        ))}
      </ul>

      <Dialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title="Apagar este vídeo?"
        size="sm"
        footer={
          <form action={remove} className="flex w-full flex-wrap justify-end gap-2 max-sm:[&>*]:flex-1">
            <input type="hidden" name="id" value={confirm?.id ?? ""} />
            <Button type="button" onClick={() => setConfirm(null)}>
              Cancelar
            </Button>
            <SubmitButton variant="danger" icon="trash" pendingLabel="Apagando…">
              Apagar vídeo
            </SubmitButton>
          </form>
        }
      >
        {confirm && (
          <div className="grid gap-3">
            <p className="text-ui text-fg2">
              <span className="font-medium text-fg">{confirm.topic}</span> some deste computador, com todas as etapas e os arquivos. Isso não tem volta.
            </p>
            {confirm.jobs.some((j) => j.status === "running") && <p className="text-ui text-fg2">A etapa que está rodando agora para em alguns segundos.</p>}
            {deleteError && <Notice tone="error">{deleteError}</Notice>}
          </div>
        )}
      </Dialog>
    </>
  );
}

/* ------------------------------------------------------------------ linha de um vídeo */

type Activity =
  | { kind: "running"; job: JobProgress; more: number }
  | { kind: "queued"; job: JobProgress }
  | { kind: "failed"; skill: string; error: string }
  | { kind: "ready" }
  | { kind: "next"; skill: string }
  | { kind: "idle" };

function activityOf(v: VideoRow): Activity {
  const running = v.jobs.filter((j) => j.status === "running");
  if (running.length) {
    // a que informa porcentagem (o render) é a mais interessante de mostrar
    const job = running.find((j) => typeof j.progress === "number") ?? running[0];
    return { kind: "running", job, more: running.length - 1 };
  }
  const queued = v.jobs.find((j) => j.status === "queued");
  if (queued) return { kind: "queued", job: queued };
  if (v.failed[0]) return { kind: "failed", skill: v.failed[0].skill, error: v.failed[0].error };
  if (v.pronto) return { kind: "ready" };
  if (v.next) return { kind: "next", skill: v.next };
  return { kind: "idle" };
}

function VideoLine({
  v,
  agent,
  pending,
  error,
  onRun,
  onDismiss,
  onDelete,
}: {
  v: VideoRow;
  agent: AgentState;
  pending: string | null;
  error: RowError | null;
  onRun: (skill: string, opts?: { allowOffline?: boolean }) => void;
  onDismiss: () => void;
  onDelete: () => void;
}) {
  const act = activityOf(v);
  const ai = aiOf(v.ai);
  const href = `/painel/video/${v.id}`;
  const toReview = !v.autopilot ? PIPE.filter((s) => v.done.includes(s.slug) && !v.approved.includes(s.slug)).length : 0;

  return (
    <li
      className={cx(
        "relative grid grid-cols-[48px_minmax(0,1fr)_auto] gap-x-3 gap-y-3 border-t border-edge px-4 py-3.5 transition-colors duration-150 first:border-t-0 hover:bg-fg/[0.025] sm:px-5",
        "xl:grid-cols-[36px_minmax(0,1fr)_minmax(150px,190px)_minmax(270px,340px)_32px] xl:items-center xl:gap-x-5 xl:py-3",
        "has-[a[data-row]:focus-visible]:outline-2 has-[a[data-row]:focus-visible]:-outline-offset-2 has-[a[data-row]:focus-visible]:outline-fg",
      )}
    >
      <Poster v={v} act={act} className="row-span-3 self-start xl:row-span-1 xl:self-center" />

      <div className="min-w-0 self-center">
        <Link href={href} data-row className="line-clamp-2 text-body font-medium text-fg outline-none before:absolute before:inset-0 before:content-[''] sm:line-clamp-1">
          {v.topic}
        </Link>
        {/* no celular os selos descem para a linha de baixo em vez de cortar o formato */}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-cap text-fg3">
          <span className="truncate">
            {formatOf(v.format).name} · {v.style}
            {v.handle ? ` · @${v.handle}` : ""}
          </span>
          {ai && (
            <Badge icon={ENGINE_ICON[ai.engine]} title={`IA deste vídeo: ${ai.name}`} className="max-w-[120px]">
              <span className="truncate">{ai.short}</span>
            </Badge>
          )}
          {!v.autopilot && <Badge title="Sem perguntas desligado: você roda e aprova cada etapa">com revisão</Badge>}
        </div>
      </div>

      <div className="relative z-10 col-start-3 row-start-1 -mt-1 -mr-2 self-start xl:col-start-5 xl:m-0 xl:self-center">
        <Menu label={`Ações: ${v.topic}`} icon="more-v">
          <MenuItem icon="arrow-up-right" href={href}>
            Abrir no estúdio
          </MenuItem>
          {v.video_url && (
            <MenuItem icon="download" href={v.video_url} download>
              Baixar vídeo
            </MenuItem>
          )}
          <MenuSeparator />
          <MenuItem icon="trash" danger onSelect={onDelete}>
            Apagar vídeo…
          </MenuItem>
        </Menu>
      </div>

      <div className="col-span-2 col-start-2 row-start-2 xl:col-span-1 xl:col-start-3 xl:row-start-1">
        <StepsBar v={v} />
      </div>

      <div className="col-span-2 col-start-2 row-start-3 min-w-0 xl:col-span-1 xl:col-start-4 xl:row-start-1">
        <ActivityCell v={v} act={act} agent={agent} pending={pending} toReview={toReview} onRun={onRun} />
      </div>

      {error && (
        <div className="relative z-10 col-span-full">
          <Notice
            tone="error"
            action={
              <>
                {error.needsComputer && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => onRun(error.skill, { allowOffline: true })}>
                      Pôr na fila assim mesmo
                    </Button>
                    <LinkButton href="/painel/computador" size="sm">
                      Conectar
                    </LinkButton>
                  </>
                )}
                <Button size="sm" variant="ghost" onClick={onDismiss} aria-label="Fechar aviso" className="ui-btn-icon">
                  <Icon name="x" />
                </Button>
              </>
            }
          >
            {error.text}
          </Notice>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ capa */

function Poster({ v, act, className }: { v: VideoRow; act: Activity; className?: string }) {
  const example = VIDEOS.find((x) => x.style === v.style);
  const overlay: IconName | "spin" | null = v.video_url ? null : act.kind === "running" ? "spin" : act.kind === "failed" ? "x" : act.kind === "queued" ? "clock" : "film";
  return (
    <div aria-hidden className={cx("relative aspect-[9/16] w-12 overflow-hidden rounded-md bg-s2 shadow-[0_0_0_1px_var(--color-edge)] xl:w-9", className)}>
      {v.video_url && v.poster_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- capa do vídeo pronto, servida por /api/media
        <img src={v.poster_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
      ) : v.video_url ? (
        <Thumb src={v.video_url} />
      ) : example ? (
        // eslint-disable-next-line @next/next/no-img-element -- capa estática do estilo, de public/
        <img src={`/videos/${example.slug}.jpg`} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover opacity-25 grayscale" />
      ) : null}
      {overlay && (
        <span className={cx("absolute inset-0 grid place-items-center", act.kind === "running" ? "text-accent" : act.kind === "failed" ? "text-danger" : "text-fg2")}>
          {overlay === "spin" ? <Spinner size={16} /> : <Icon name={overlay} size={16} />}
        </span>
      )}
    </div>
  );
}

/** Quadro do vídeo pronto, para os vídeos sem capa (antes do agente 8). Só pede o arquivo quando a linha aparece na tela. */
function Thumb({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setShow(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <video ref={ref} src={show ? `${src}#t=0.8` : undefined} muted playsInline preload="metadata" tabIndex={-1} className="absolute inset-0 size-full object-cover" />;
}

/* ------------------------------------------------------------------ barra de etapas */

const SEGMENT: Record<StepState, string> = {
  approved: "bg-ok",
  done: "bg-fg/80",
  running: "bg-accent ui-dot-live",
  queued: "bg-fg3/70",
  failed: "bg-danger",
  ready: "shadow-[inset_0_0_0_1px_rgb(244_244_245/0.45)]",
  waiting: "bg-edge2",
  skipped: "bg-edge",
  soon: "bg-edge",
};

function StepsBar({ v }: { v: VideoRow }) {
  const states = PIPE.map((s) => [s, stepStateOf(v, s)] as [Skill, StepState]);
  const total = states.filter(([, st]) => st !== "skipped").length;
  const done = states.filter(([, st]) => st === "approved" || st === "done").length;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {/* no mouse, as fatias ficam por cima do link da linha para a dica de cada etapa aparecer */}
      <ol aria-label={`Etapas: ${done} de ${total} feitas`} className="flex h-5 min-w-0 flex-1 items-center gap-[3px] pointer-fine:relative pointer-fine:z-10">
        {states.map(([s, st]) => (
          <li key={s.slug} title={stepLabel(s, st)} className="flex h-full min-w-0 flex-1 items-center">
            <span aria-hidden className={cx("h-1.5 w-full rounded-full", SEGMENT[st])} />
            <span className="sr-only">{stepLabel(s, st)}</span>
          </li>
        ))}
      </ol>
      <span className="ui-num flex-none text-cap text-fg3" aria-hidden>
        {done}/{total}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ o que está acontecendo */

/** Relógio que só existe no navegador (no servidor não há "agora" estável). Avança a cada 15 s. */
const clock = {
  subscribe(cb: () => void) {
    const t = setInterval(cb, 15_000);
    return () => clearInterval(t);
  },
  now: () => Math.floor(Date.now() / 15_000) * 15_000,
};
function useNow() {
  return useSyncExternalStore(clock.subscribe, clock.now, () => 0);
}

function elapsed(from: string | null, now: number) {
  if (!from || !now) return null;
  const min = Math.floor((now - new Date(from).getTime()) / 60_000);
  if (!Number.isFinite(min) || min < 1) return "agora";
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

function ActivityCell({
  v,
  act,
  agent,
  pending,
  toReview,
  onRun,
}: {
  v: VideoRow;
  act: Activity;
  agent: AgentState;
  pending: string | null;
  toReview: number;
  onRun: (skill: string) => void;
}) {
  const now = useNow();
  const down = agent === "offline" || agent === "none";

  let icon: React.ReactNode;
  let title: React.ReactNode;
  let right: React.ReactNode = null;
  let sub: React.ReactNode = null;
  let subClass = "truncate";
  let progress: number | null = null;
  let progressLabel = "";
  let action: React.ReactNode = null;
  // no celular, o erro precisa de espaço: o botão desce para baixo do texto
  let stack = false;

  if (pending && act.kind !== "running" && act.kind !== "queued") {
    icon = <Spinner size={16} className="text-fg2" />;
    title = `Pondo na fila: ${skillName(pending)}`;
  } else if (act.kind === "running") {
    const { job } = act;
    const pct = typeof job.progress === "number" ? Math.round(job.progress) : null;
    const who = aiOf(job.ai)?.short;
    icon = <Spinner size={16} className="text-accent" />;
    title = job.note ? sentence(job.note) : `${skillName(job.skill)}: rodando`;
    right = pct !== null ? `${pct}%` : elapsed(job.started_at, now);
    sub = [skillName(job.skill), who, act.more ? `+${act.more} em paralelo` : null].filter(Boolean).join(" · ");
    progress = pct;
    progressLabel = `${skillName(job.skill)}: andamento`;
  } else if (act.kind === "queued") {
    const held = act.job.note === HELD_NOTE;
    icon = <Icon name="clock" className={held || down ? "text-caution" : "text-fg3"} />;
    title = `Na fila: ${skillName(act.job.skill)}`;
    sub = held ? "Esperando o agente se atualizar" : agent === "none" ? "Começa quando você conectar um agente" : down ? "Começa quando o agente ligar" : "Esperando o agente pegar";
  } else if (act.kind === "failed") {
    icon = <Icon name="x-circle" className="text-danger" />;
    title = `${skillName(act.skill)} falhou`;
    sub = <span title={act.error}>{act.error}</span>;
    subClass = "line-clamp-3 text-fg2 sm:line-clamp-2";
    stack = true;
    action = (
      <Button size="sm" icon="redo" onClick={() => onRun(act.skill)} loading={pending === act.skill}>
        Tentar de novo
      </Button>
    );
  } else if (act.kind === "ready") {
    icon = <Icon name="check-circle" className="text-ok" />;
    title = "Pronto";
    sub = toReview ? `${toReview} etapa${toReview > 1 ? "s" : ""} para revisar` : "Vídeo final renderizado";
    action = (
      <LinkButton href="/painel/fluxo" size="sm" variant="ghost" icon="send">
        Postar
      </LinkButton>
    );
  } else if (act.kind === "next") {
    icon = <Icon name={SKILL_ICON[act.skill as keyof typeof SKILL_ICON] ?? "circle"} className="text-fg2" />;
    title = `Próxima: ${skillName(act.skill)}`;
    sub = toReview ? `${toReview} etapa${toReview > 1 ? "s" : ""} para revisar` : v.autopilot ? "A sequência parou aqui" : "Pronta para rodar";
    action = (
      <Button size="sm" icon="play" onClick={() => onRun(act.skill)} loading={pending === act.skill}>
        {v.autopilot ? "Continuar" : "Rodar"}
      </Button>
    );
  } else {
    icon = <Icon name="circle" className="text-fg3" />;
    title = "Parado";
    sub = "Nada para rodar agora";
  }
  // uma etapa pode falhar enquanto outra roda: sem esta linha, a falha só aparecia como um traço vermelho
  const alsoFailed =
    act.kind !== "failed" && v.failed.length
      ? v.failed.length === 1
        ? `${skillName(v.failed[0].skill)} falhou: abra o vídeo para tentar de novo`
        : `${v.failed.length} etapas falharam: abra o vídeo para tentar de novo`
      : null;

  return (
    <div className={cx("flex min-w-0 gap-3", stack ? "flex-col items-start sm:flex-row sm:items-center" : "items-center")}>
      <div className="min-w-0 flex-1 max-sm:w-full">
        <div className="flex min-w-0 items-center gap-2">
          {icon}
          <span className="min-w-0 flex-1 truncate text-ui font-medium text-fg">{title}</span>
          {right && <span className="ui-num flex-none text-cap text-fg2">{right}</span>}
        </div>
        {sub && <div className={cx("mt-0.5 pl-6 text-cap text-fg3", subClass)}>{sub}</div>}
        {progress !== null && <ProgressBar value={progress} size="sm" label={progressLabel} className="mt-1.5 ml-6 w-[calc(100%-24px)]" />}
        {alsoFailed && <div className="mt-0.5 truncate pl-6 text-cap text-danger">{alsoFailed}</div>}
      </div>
      {action && <div className={cx("relative z-10 flex-none", stack && "max-sm:pl-6")}>{action}</div>}
    </div>
  );
}
