import type { ReactNode } from "react";
import { SKILLS, type Skill, type SkillSlug } from "@/lib/content";
import type { FailedStep, JobProgress } from "@/lib/panel-types";
import { Icon, SKILL_ICON } from "./icons";
import { Spinner, StatusPill, cx, type Tone } from "./ui";

/*
 * Estado de cada etapa do pipeline, igual em toda tela (quadro de produção, biblioteca, estúdio).
 * Sem estado próprio: serve em componente de servidor e de cliente.
 *
 *   const st = stepStateOf(video, skill);        // video: VideoRow, ou { done, approved, busy, jobs, failed, skipped } do estúdio
 *   <StepMark state={st} />                      // marca de 20 px (24 no celular): o "ponto" do quadro
 *   <StepMark state={st} skill="roteiro" />      // com o ícone da etapa no lugar do símbolo quando ela ainda não rodou
 *   <StepPill state={st} />                      // pílula com o nome do estado ("Rodando", "Falhou"…)
 *   STEP_STATE[st].label                         // texto do estado, para title/aria-label
 *   stepLabel(skill, st)                         // "Roteiro: rodando" (para o title de uma marca)
 *
 * Cores: verde = aprovada; marfim = feita (falta revisar); laranja = rodando agora (a única etapa laranja);
 * vermelho = falhou; o resto em cinza. Não pinte etapas prontas de laranja.
 */

export type StepState = "approved" | "done" | "running" | "queued" | "failed" | "ready" | "waiting" | "skipped" | "soon";

export const STEP_STATE: Record<StepState, { label: string; tone: Tone }> = {
  approved: { label: "Aprovada", tone: "ok" },
  done: { label: "Feita, falta revisar", tone: "neutral" },
  running: { label: "Rodando", tone: "running" },
  queued: { label: "Na fila", tone: "neutral" },
  failed: { label: "Falhou", tone: "error" },
  ready: { label: "Pronta para rodar", tone: "neutral" },
  waiting: { label: "Esperando a etapa anterior", tone: "neutral" },
  skipped: { label: "Não se aplica", tone: "neutral" },
  soon: { label: "Em breve", tone: "neutral" },
};

type StepSource = {
  done: string[];
  approved: string[];
  busy?: string[];
  jobs?: Pick<JobProgress, "skill" | "status">[];
  failed?: Pick<FailedStep, "skill">[];
  skipped?: string[];
};

/** Estado de uma etapa de um vídeo, a partir do que o banco devolve (VideoRow ou os campos do estúdio). */
export function stepStateOf(v: StepSource, skill: Skill | SkillSlug): StepState {
  const s = typeof skill === "string" ? SKILLS.find((k) => k.slug === skill) : skill;
  if (!s) return "waiting";
  const job = v.jobs?.find((j) => j.skill === s.slug);
  if (job?.status === "running") return "running";
  if (job?.status === "queued") return "queued";
  if (v.busy?.includes(s.slug)) return "running";
  if (v.approved.includes(s.slug)) return "approved";
  if (v.done.includes(s.slug)) return "done";
  if (v.failed?.some((f) => f.skill === s.slug)) return "failed";
  if (v.skipped?.includes(s.slug)) return "skipped";
  if (!s.ready) return "soon";
  const met = s.needs.every((n) => v.done.includes(n) || v.skipped?.includes(n));
  return met ? "ready" : "waiting";
}

export const stepLabel = (skill: Skill | SkillSlug, state: StepState) => {
  const s = typeof skill === "string" ? SKILLS.find((k) => k.slug === skill) : skill;
  return `${s?.name ?? skill}: ${STEP_STATE[state].label.toLowerCase()}`;
};

const MARK_CLASS: Record<StepState, string> = {
  approved: "ui-mark ui-mark-ok",
  done: "ui-mark ui-mark-done",
  running: "ui-mark ui-mark-running",
  queued: "ui-mark ui-mark-queued",
  failed: "ui-mark ui-mark-error",
  ready: "ui-mark ui-mark-ready",
  waiting: "ui-mark ui-mark-waiting",
  skipped: "ui-mark ui-mark-skipped",
  soon: "ui-mark ui-mark-soon",
};

/**
 * Marca quadrada de uma etapa (20 px no computador, 24 no celular). `skill` liga o ícone da etapa nas que
 * ainda não rodaram (pronta, esperando). `title` padrão: "Roteiro: rodando".
 */
export function StepMark({ state, skill, className, title }: { state: StepState; skill?: SkillSlug; className?: string; title?: string }) {
  const glyph =
    state === "running" ? (
      <Spinner size={12} />
    ) : state === "approved" || state === "done" ? (
      <Icon name="check" size={12} />
    ) : state === "failed" ? (
      <Icon name="x" size={12} />
    ) : state === "queued" ? (
      <Icon name="clock" size={12} />
    ) : state === "skipped" ? (
      <Icon name="minus" size={12} />
    ) : skill && (state === "ready" || state === "waiting") ? (
      <Icon name={SKILL_ICON[skill]} size={12} />
    ) : state === "ready" ? (
      <Icon name="play" size={10} />
    ) : null;
  const label = title ?? (skill ? stepLabel(skill, state) : STEP_STATE[state].label);
  return (
    <span className={cx(MARK_CLASS[state], className)} title={label} role="img" aria-label={label}>
      {glyph}
    </span>
  );
}

/** Pílula com o estado da etapa. `children` troca o texto ("Renderizando 42%"). */
export function StepPill({ state, className, children }: { state: StepState; className?: string; children?: ReactNode }) {
  const { label, tone } = STEP_STATE[state];
  const icon = state === "approved" ? "check" : state === "failed" ? "x" : state === "queued" ? "clock" : undefined;
  return (
    <StatusPill tone={tone} icon={icon} className={className}>
      {children ?? label}
    </StatusPill>
  );
}
