"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { NewVideoButton } from "@/components/panel/client";
import { Icon } from "@/components/panel/icons";
import { StepMark, stepStateOf, type StepState } from "@/components/panel/steps";
import { EmptyState, List, PageHeader, ProgressBar, Section, Stack, buttonClass, cx } from "@/components/panel/ui";
import { SKILLS, formatOf, type SkillSlug } from "@/lib/content";
import type { VideoRow } from "@/lib/panel-types";

/*
 * Biblioteca (/painel/biblioteca), sem acesso a dados: recebe tudo por props.
 * - Prontos: grade de vídeos com o arquivo final (flag `pronto`). No computador, o vídeo toca mudo ao passar o mouse.
 * - Em produção: lista compacta com a etapa atual e o andamento.
 * `durations` (opcional) traz a duração do vídeo final por id, lida pelo servidor.
 */

const PIPELINE = SKILLS.filter((s) => s.ready);
const nameOf = (slug: string) => SKILLS.find((s) => s.slug === slug)?.name ?? slug;

function clock(s: number) {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
const dateLabel = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" }).format(d).replace(".", "");
};
const slugify = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "video";

/* ------------------------------------------------------------------ prontos */

function ReadyCard({ v, duration }: { v: VideoRow; duration?: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const href = `/painel/video/${v.id}`;
  const format = formatOf(v.format);
  const date = dateLabel(v.created_at);

  // prévia muda só com mouse (no celular o toque abre o estúdio, onde o vídeo vem primeiro)
  const play = () => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    el.play().catch(() => {});
  };
  const stop = () => ref.current?.pause();

  return (
    <li className="group ui-card flex min-w-0 flex-col overflow-hidden transition-colors duration-150 hover:border-edge3">
      <Link href={href} className="block rounded-[11px] focus-visible:outline-offset-[-2px]" onMouseEnter={play} onMouseLeave={stop} onFocus={play} onBlur={stop}>
        <span className="relative block aspect-[9/16] overflow-hidden bg-black">
          {/* com capa (agente 8 em diante) o vídeo só carrega ao tocar; sem ela, a capa é o quadro de 2 s */}
          {v.video_url && (
            <video
              ref={ref}
              src={v.poster_url ? v.video_url : `${v.video_url}#t=2`}
              poster={v.poster_url ?? undefined}
              muted
              loop
              playsInline
              preload={v.poster_url ? "none" : "metadata"}
              tabIndex={-1}
              aria-hidden
              className="absolute inset-0 size-full object-cover"
            />
          )}
          <span className="absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 [@media(hover:none)]:hidden" aria-hidden>
            <span className="grid size-10 place-items-center rounded-full bg-black/55 text-fg backdrop-blur-sm">
              <Icon name="play" size={14} className="translate-x-px" />
            </span>
          </span>
          {typeof duration === "number" && duration > 0 && (
            <span className="ui-num absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-cap text-fg backdrop-blur-sm">{clock(duration)}</span>
          )}
        </span>
        <span className="block px-3 pt-3">
          <span className="line-clamp-2 text-ui font-medium text-pretty text-fg">{v.topic}</span>
        </span>
      </Link>
      <div className="mt-auto flex items-center gap-1 pt-1 pr-1.5 pb-1.5 pl-3">
        {/* no celular (cartão estreito) formato e data ficam em duas linhas; a partir do tablet, numa só, e o formato encolhe */}
        <p className="flex min-w-0 flex-1 flex-col text-cap whitespace-nowrap text-fg3 sm:flex-row">
          <span className="truncate">{format.name}</span>
          <span className="flex-none" suppressHydrationWarning>
            {date && <span className="max-sm:hidden">{"\u00a0· "}</span>}
            {date}
          </span>
        </p>
        {v.video_url && (
          <a href={v.video_url} download={`${slugify(v.topic)}.mp4`} className={buttonClass({ variant: "ghost", size: "sm", iconOnly: true })} aria-label={`Baixar MP4: ${v.topic}`} title="Baixar MP4">
            <Icon name="download" />
          </a>
        )}
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ em produção */

/** A etapa que resume o vídeo agora, com o texto da linha. */
function currentStep(v: VideoRow): { skill: SkillSlug | null; state: StepState; text: string; tone?: "danger" } {
  const running = v.jobs.find((j) => j.status === "running");
  if (running) {
    const pct = typeof running.progress === "number" ? ` ${Math.round(running.progress)}%` : "";
    return { skill: running.skill as SkillSlug, state: "running", text: `${nameOf(running.skill)}: ${running.note ?? "rodando"}${pct}` };
  }
  const queued = v.jobs.find((j) => j.status === "queued");
  if (queued) return { skill: queued.skill as SkillSlug, state: "queued", text: `${nameOf(queued.skill)}: ${queued.note ?? "na fila"}` };
  const failed = v.failed[0];
  if (failed) return { skill: failed.skill as SkillSlug, state: "failed", text: `${nameOf(failed.skill)} falhou`, tone: "danger" };
  const review = !v.autopilot ? PIPELINE.find((s) => v.done.includes(s.slug) && !v.approved.includes(s.slug)) : undefined;
  if (review) return { skill: review.slug, state: "done", text: `${review.name}: falta revisar` };
  if (v.next) return { skill: v.next, state: "ready", text: `Próxima: ${nameOf(v.next)}` };
  return { skill: null, state: "waiting", text: "Parado" };
}

function ProductionRow({ v }: { v: VideoRow }) {
  const now = currentStep(v);
  const done = PIPELINE.filter((s) => v.done.includes(s.slug) || v.skipped.includes(s.slug)).length;
  return (
    <Link href={`/painel/video/${v.id}`} className="ui-row min-h-16 gap-3 py-3">
      {now.skill ? <StepMark state={now.state} skill={now.skill} /> : <StepMark state="waiting" />}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-ui font-medium break-words text-fg sm:line-clamp-1">{v.topic}</span>
        <span className={cx("mt-0.5 block truncate text-cap", now.tone === "danger" ? "text-danger" : "text-fg3")}>
          {now.text}
          {v.autopilot && now.state !== "failed" && <span className="text-fg3"> · sem perguntas</span>}
        </span>
      </span>
      <span className="hidden flex-none items-center gap-1 lg:flex" aria-hidden>
        {PIPELINE.map((s) => (
          <StepMark key={s.slug} state={stepStateOf(v, s)} className="size-3.5 rounded-[4px] [&_svg]:hidden" />
        ))}
      </span>
      <span className="grid w-16 flex-none justify-items-end gap-1.5">
        <span className="ui-num text-cap text-fg2">
          {done}/{PIPELINE.length}
        </span>
        {/* só etapas (o % do render já está no texto); no computador os quadradinhos fazem esse papel */}
        <ProgressBar value={(done / PIPELINE.length) * 100} tone="neutral" size="sm" label="Etapas feitas" className="lg:hidden" />
      </span>
      <Icon name="chevron-right" size={14} className="flex-none text-fg3" />
    </Link>
  );
}

/* ------------------------------------------------------------------ tela */

export function LibraryView({ videos, durations = {} }: { videos: VideoRow[]; durations?: Record<string, number> }) {
  const rootRef = useRef<HTMLDivElement>(null);
  // tela escondida pela navegação (o Next guarda a página): nenhuma prévia continua tocando
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => root?.querySelectorAll("video").forEach((m) => m.pause());
  }, []);

  const ready = videos.filter((v) => v.pronto);
  const wip = videos.filter((v) => !v.pronto);
  // o que está rodando agora vem primeiro
  const order = (v: VideoRow) => (v.jobs.some((j) => j.status === "running") ? 0 : v.jobs.length ? 1 : v.failed.length ? 2 : 3);
  const sortedWip = [...wip].sort((a, b) => order(a) - order(b));

  return (
    <div ref={rootRef}>
      <PageHeader title="Biblioteca" description="Vídeos prontos para baixar e postar, e os que ainda estão em produção." />
      {!videos.length ? (
        <EmptyState icon="library" title="Nenhum vídeo ainda" action={<NewVideoButton variant="primary" label="Criar o primeiro vídeo" />}>
          Escreva um tema e o Viral3D pesquisa, escreve o roteiro, narra e anima. Os vídeos prontos aparecem aqui.
        </EmptyState>
      ) : (
        <Stack>
          <Section title="Prontos" count={ready.length}>
            {ready.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {ready.map((v) => (
                  <ReadyCard key={v.id} v={v} duration={durations[v.id]} />
                ))}
              </ul>
            ) : (
              <EmptyState icon="film" title="Nenhum vídeo pronto ainda" align="start">
                O primeiro aparece aqui assim que a animação terminar de renderizar.
              </EmptyState>
            )}
          </Section>
          {sortedWip.length > 0 && (
            <Section title="Em produção" count={sortedWip.length} description="Abra um vídeo para ver as etapas no estúdio.">
              <List>
                {sortedWip.map((v) => (
                  <ProductionRow key={v.id} v={v} />
                ))}
              </List>
            </Section>
          )}
        </Stack>
      )}
    </div>
  );
}
