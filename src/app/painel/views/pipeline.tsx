import Link from "next/link";
import type { ReactNode } from "react";
import { NewVideoButton } from "@/components/panel/client";
import { Icon, SKILL_ICON } from "@/components/panel/icons";
import { PageHeader, Section, Skeleton, Stack, cx } from "@/components/panel/ui";
import { ENGINES, SKILLS, aiOf, type EngineId } from "@/lib/content";
import type { AiStatus, VideoRow } from "@/lib/panel-types";
import { NewVideoPanel, PipelineBoard } from "../pipeline";
import type { Voice } from "@/lib/voices";

/* Tela de produção (/painel), sem acesso a dados: recebe tudo por props. */

const PIPE = SKILLS.filter((s) => s.ready);

/** Estado do agente, com as mesmas palavras da moldura: online, desatualizado, desligado, não conectado. */
export type AgentState = "online" | "offline" | "outdated" | "none";
export const agentStateOf = (ai: AiStatus): AgentState => (!ai.engines.length && !ai.online ? "none" : !ai.online ? "offline" : ai.outdated ? "outdated" : "online");

export type SocialStatus = {
  /** como as postagens saem: pelo navegador do agente ou pelas APIs oficiais */
  via: "navegador" | "api";
  /** contas conectadas pela API (provider e nome exibido) */
  accounts: { provider: string; name: string }[];
};

export function PipelineView({
  name,
  videos,
  channels,
  defaultVoice,
  voices,
  ai,
  social,
}: {
  name: string;
  videos: VideoRow[];
  channels: { id: string; handle: string }[];
  defaultVoice?: string | null;
  /** vozes da ElevenLabs da conta conectada */
  voices?: Voice[];
  ai: AiStatus;
  social: SocialStatus;
}) {
  const empty = videos.length === 0;
  const agent = agentStateOf(ai);

  return (
    <>
      <PageHeader
        title="Produção"
        description={empty ? `Olá, ${name}. Escreva um tema e o agente pesquisa, escreve, narra e anima o vídeo.` : `Olá, ${name}. Crie um vídeo ou acompanhe os que estão em produção.`}
      >
        {!empty && <NewVideoButton variant="primary" />}
      </PageHeader>

      <Stack>
        <StatusStrip ai={ai} agent={agent} social={social} videos={videos} />

        {empty ? (
          // primeiro vídeo: o formulário aberto na página e, ao lado (embaixo no celular), o que vem depois
          <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <NewVideoPanel inline channels={channels} defaultVoice={defaultVoice} voices={voices} ai={ai} agent={agent} />
            <HowItWorks />
          </div>
        ) : (
          <>
            <NewVideoPanel inline={false} channels={channels} defaultVoice={defaultVoice} voices={voices} ai={ai} agent={agent} />
            <Section title="Vídeos" count={videos.length} actions={<Legend />}>
              <PipelineBoard videos={videos} agent={agent} />
            </Section>
          </>
        )}
      </Stack>
    </>
  );
}

/* ------------------------------------------------------------------ faixa de estado */

function StatusStrip({ ai, agent, social, videos }: { ai: AiStatus; agent: AgentState; social: SocialStatus; videos: VideoRow[] }) {
  // agente
  const choice = aiOf(ai.ai_default);
  const engine = ai.engine && ai.engine in ENGINES ? ENGINES[ai.engine as EngineId].short : null;
  const aiLabel = choice ? choice.name : engine ? `Automático (${engine})` : "Automático";
  const AGENT: Record<AgentState, { title: string; sub: string; dot: string }> = {
    online: { title: "Agente online", sub: `IA padrão: ${aiLabel}`, dot: "bg-ok" },
    outdated: { title: "Agente desatualizado", sub: "Reinicie o Viral3D para atualizar", dot: "bg-caution" },
    offline: { title: "Agente desligado", sub: "As etapas esperam na fila até ele ligar", dot: "bg-fg4" },
    none: { title: "Agente não conectado", sub: "Conecte este computador para rodar as etapas", dot: "bg-fg4" },
  };
  const a = AGENT[agent];

  // redes
  const names = social.accounts.map((x) => x.name);
  const net =
    social.via === "navegador"
      ? { href: "/painel/navegador", title: "Postagem pelo navegador", sub: "Instagram, TikTok e YouTube, nas contas em que você entrou" }
      : names.length
        ? { href: "/painel/conectores", title: `${names.length} rede${names.length > 1 ? "s" : ""} conectada${names.length > 1 ? "s" : ""}`, sub: names.join(", ") }
        : { href: "/painel/conectores", title: "Nenhuma rede conectada", sub: "Conecte para postar daqui" };

  // produção
  const ready = videos.filter((v) => v.pronto).length;
  const running = videos.filter((v) => v.jobs.length > 0).length;
  const failed = videos.filter((v) => v.failed.length > 0).length;
  const waiting = videos.filter((v) => !v.pronto && !v.jobs.length && !v.failed.length && v.next && !v.autopilot).length;

  return (
    <div className="grid overflow-hidden rounded-xl border border-edge bg-s1 sm:grid-cols-3">
      <StripCell
        href="/painel/conectores"
        lead={
          <span className="relative">
            <Icon name="monitor" />
            <span aria-hidden className={cx("absolute -top-0.5 -right-1 size-2 rounded-full ring-2 ring-s2", a.dot)} />
          </span>
        }
        title={a.title}
        sub={a.sub}
        subClass={agent === "outdated" ? "text-caution" : undefined}
      />
      <StripCell
        href={net.href}
        lead={<Icon name="send" />}
        title={net.title}
        sub={net.sub}
      />
      <StripCell
        href="/painel/biblioteca"
        lead={<Icon name="library" />}
        title={
          <>
            <span className="ui-num">{ready}</span> pronto{ready === 1 ? "" : "s"} <span className="text-fg4">·</span> <span className="ui-num">{running}</span> em produção
          </>
        }
        sub={failed ? `${failed} com falha` : waiting ? `${waiting} esperando você rodar a próxima etapa` : "Abrir a biblioteca"}
        subClass={failed ? "text-danger" : undefined}
      />
    </div>
  );
}

function StripCell({ href, lead, title, sub, subClass }: { href: string; lead: ReactNode; title: ReactNode; sub: ReactNode; subClass?: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-14 min-w-0 items-center gap-3 border-t border-edge px-4 py-2.5 transition-colors duration-150 first:border-t-0 hover:bg-fg/[0.03] sm:border-t-0 sm:border-l sm:first:border-l-0"
    >
      <span className="grid size-8 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">{lead}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium text-fg">{title}</span>
        <span className={cx("block truncate text-cap text-fg3", subClass)}>{sub}</span>
      </span>
      <Icon name="chevron-right" size={14} className="flex-none text-fg4 transition-colors group-hover:text-fg2" />
    </Link>
  );
}

/** Tela vazia: as etapas por que cada vídeo passa, para quem está começando. */
function HowItWorks() {
  return (
    <aside aria-labelledby="como-funciona" className="ui-card ui-card-md grid gap-4 xl:sticky xl:top-8">
      <div>
        <h2 id="como-funciona" className="text-body font-semibold text-fg">
          O que acontece depois
        </h2>
        <p className="mt-0.5 text-ui text-fg2">O agente faz {PIPE.length} etapas no seu computador. Seus vídeos aparecem nesta tela, com o andamento de cada uma.</p>
      </div>
      <ol className="grid gap-0.5">
        {PIPE.map((s) => (
          <li key={s.slug} className="flex items-start gap-3 py-1.5">
            <span className="mt-px grid size-6 flex-none place-items-center rounded-md border border-edge2 text-fg3">
              <Icon name={SKILL_ICON[s.slug]} size={14} />
            </span>
            <span className="min-w-0">
              <span className="block text-ui font-medium text-fg">{s.name}</span>
              <span className="block text-cap text-fg3">{s.desc}</span>
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** Cores da barra de etapas (só a partir do tablet; no celular as dicas ficam nos rótulos de acessibilidade). */
function Legend() {
  const items: [string, string][] = [
    ["bg-ok", "aprovada"],
    ["bg-fg/80", "feita"],
    ["bg-accent", "rodando"],
    ["bg-danger", "falhou"],
    ["bg-edge2", "a fazer"],
  ];
  return (
    <ul aria-hidden className="hidden items-center gap-3 text-cap text-fg3 sm:flex">
      {items.map(([c, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={cx("h-1.5 w-3 rounded-full", c)} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ carregando */

/** Esqueleto da tela enquanto o banco é lido (fallback do <Suspense> da página). */
export function PipelineSkeleton() {
  return (
    <>
      <PageHeader title="Produção" description={<Skeleton className="mt-1 h-4 w-72 max-w-full" />} />
      <Stack>
        <div className="grid overflow-hidden rounded-xl border border-edge bg-s1 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex min-h-14 items-center gap-3 border-t border-edge px-4 py-2.5 first:border-t-0 sm:border-t-0 sm:border-l sm:first:border-l-0">
              <Skeleton className="size-8 flex-none rounded-lg" />
              <span className="grid flex-1 gap-1.5">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-44 max-w-full" />
              </span>
            </div>
          ))}
        </div>
        <section className="grid gap-3" aria-busy="true" aria-label="Carregando vídeos">
          <Skeleton className="h-5 w-24" />
          <div className="ui-list">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4 border-t border-edge px-4 py-3.5 first:border-t-0 sm:px-5 xl:py-3">
                <Skeleton className="aspect-[9/16] w-12 flex-none rounded-md xl:w-9" />
                <div className="grid min-w-0 flex-1 gap-2">
                  <Skeleton className="h-4 w-2/3 max-w-80" />
                  <Skeleton className="h-3 w-1/3 max-w-48" />
                  <Skeleton className="h-1.5 w-full max-w-60 xl:hidden" />
                </div>
                <Skeleton className="hidden h-1.5 w-44 xl:block" />
                <Skeleton className="hidden h-4 w-60 xl:block" />
              </div>
            ))}
          </div>
        </section>
      </Stack>
    </>
  );
}

