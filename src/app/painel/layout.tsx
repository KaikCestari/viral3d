import Link from "next/link";
import { connection } from "next/server";
import { Suspense, cache } from "react";
import { Avatar, ProgressBar, Skeleton, Spinner, StatusPill, cx } from "@/components/panel/ui";
import { Icon } from "@/components/panel/icons";
import { passwordRequired } from "@/lib/access";
import { ENGINES, SKILLS, aiOf, type EngineId } from "@/lib/content";
import { aiStatus } from "@/lib/panel-data";
import { profile, videoRows } from "@/lib/store";
import { signOut } from "./actions";
import { AutoRefresh, PanelShell } from "./shell";

export const metadata = { title: "Painel · Viral3D" };

/*
 * A moldura lê o banco (estado do agente, o que está rodando, o nome) em trechos dinâmicos, cada um no
 * seu <Suspense>, fora da casca pré-montada no build. `frame()` junta tudo numa leitura só por pedido.
 * O layout não renderiza de novo ao trocar de tela: os dados se renovam com router.refresh() (as telas que
 * acompanham etapas já chamam; a moldura chama ao voltar para a aba e a cada 10 s enquanto algo roda).
 */
const frame = cache(async () => {
  await connection();
  const ai = aiStatus();
  const rows = videoRows();
  const running = rows.flatMap((v) =>
    v.jobs
      .filter((j) => j.status === "running")
      .map((j) => ({ videoId: v.id, topic: v.topic, skill: j.skill, progress: j.progress, note: j.note })),
  );
  const queued = rows.reduce((n, v) => n + v.jobs.filter((j) => j.status === "queued").length, 0);
  const choice = aiOf(ai.ai_default);
  const engineName = ai.engine && ai.engine in ENGINES ? ENGINES[ai.engine as EngineId].short : null;
  return {
    agent: !ai.engines.length && !ai.online ? ("none" as const) : !ai.online ? ("offline" as const) : ai.outdated ? ("outdated" as const) : ("online" as const),
    aiLabel: choice ? choice.name : engineName ? `Automático (${engineName})` : "Automático",
    running,
    queued,
    name: profile().name?.trim() || null,
    signOut: passwordRequired(),
  };
});

const skillName = (slug: string) => SKILLS.find((s) => s.slug === slug)?.name ?? slug;

const AGENT = {
  online: { text: "Agente online", tone: "ok", short: "Online" },
  outdated: { text: "Agente desatualizado", tone: "warn", short: "Atualizar" },
  offline: { text: "Agente desligado", tone: "neutral", short: "Desligado" },
  none: { text: "Agente não conectado", tone: "neutral", short: "Conectar" },
} as const;

/** Estado do agente e IA padrão: barra lateral e folha "Mais". Leva a Conectores. */
async function AgentStatus() {
  const f = await frame();
  const a = AGENT[f.agent];
  const dot = f.agent === "online" ? "bg-ok" : f.agent === "outdated" ? "bg-caution" : "bg-fg4";
  return (
    <Link href="/painel/conectores" className="ui-status-card">
      <span className="flex items-center gap-2">
        <span aria-hidden className={cx("ui-dot", dot)} />
        <span className="min-w-0 flex-1 truncate text-ui font-medium text-fg">{a.text}</span>
        <Icon name="chevron-right" size={14} className="text-fg3" />
      </span>
      <span className="mt-1 flex items-baseline gap-2 pl-[14px] text-cap">
        {f.agent === "none" ? (
          <span className="text-fg2">Conecte este computador para rodar as etapas</span>
        ) : f.agent === "outdated" ? (
          <span className="text-fg2">Abra para ver como atualizar</span>
        ) : (
          <>
            <span className="flex-none text-fg3">IA padrão</span>
            <span className="min-w-0 truncate text-fg2">{f.aiLabel}</span>
          </>
        )}
      </span>
    </Link>
  );
}

/** Etapas rodando agora (barra lateral). Some quando não há nada. */
async function Activity() {
  const f = await frame();
  if (!f.running.length && !f.queued) return <AutoRefresh active={false} />;
  return (
    <div className="ui-activity">
      <AutoRefresh active />
      <div className="flex items-center justify-between px-2.5 pt-2 pb-1 text-cap">
        <span className="text-fg3">Em andamento</span>
        {f.queued > 0 && <span className="text-fg3"><span className="ui-num">{f.queued}</span> na fila</span>}
      </div>
      {f.running.slice(0, 3).map((r) => (
        <Link key={`${r.videoId}-${r.skill}`} href={`/painel/video/${r.videoId}`} className="ui-activity-row">
          <span className="flex items-center gap-2">
            <Spinner size={12} className="text-accent" />
            <span className="min-w-0 flex-1 truncate text-ui font-medium text-fg">{skillName(r.skill)}</span>
            {typeof r.progress === "number" && <span className="ui-num text-cap text-fg2">{Math.round(r.progress)}%</span>}
          </span>
          <span className="mt-0.5 block truncate pl-5 text-cap text-fg3">{r.topic}</span>
          {typeof r.progress === "number" && <ProgressBar value={r.progress} size="sm" label={`${skillName(r.skill)}: andamento`} className="mt-1.5 ml-5 !w-[calc(100%-20px)]" />}
        </Link>
      ))}
      {!f.running.length && (
        <div className="flex items-center gap-2 px-2.5 pb-2 text-ui text-fg2">
          <Icon name="clock" size={14} className="text-fg3" />
          Esperando o agente pegar
        </div>
      )}
    </div>
  );
}

/** Selo da barra de cima no celular: o que está rodando (leva ao vídeo) ou o estado do agente (leva a Conectores). */
async function TopChip() {
  const f = await frame();
  const r = f.running[0];
  if (r) {
    const pct = typeof r.progress === "number" ? ` ${Math.round(r.progress)}%` : "";
    return (
      <Link href={`/painel/video/${r.videoId}`} className="ui-chip-link" aria-label={`Rodando: ${skillName(r.skill)}${pct}. Abrir o vídeo`}>
        <StatusPill tone="running" className="max-w-[180px]">
          <span className="truncate">{skillName(r.skill)}{pct}</span>
          {f.running.length > 1 && <span className="ui-num text-fg3">+{f.running.length - 1}</span>}
        </StatusPill>
      </Link>
    );
  }
  const a = AGENT[f.agent];
  return (
    <Link href="/painel/conectores" className="ui-chip-link" aria-label={`${a.text}. Abrir Conectores`}>
      <StatusPill tone={a.tone}>{a.short}</StatusPill>
    </Link>
  );
}

/** Nome da pessoa (leva à Conta) e "Sair", que só existe com senha. */
async function Account() {
  const f = await frame();
  const name = f.name ?? "Este computador";
  return (
    <div className="flex items-center gap-1">
      <Link href="/painel/conta" className="ui-nav-item min-w-0 flex-1 !px-1.5 max-lg:h-11" title="Conta">
        {f.name ? (
          <Avatar name={f.name} size={22} />
        ) : (
          <span aria-hidden className="grid size-[22px] flex-none place-items-center rounded-full bg-s3 text-fg2 ring-1 ring-edge2">
            <Icon name="user" size={13} />
          </span>
        )}
        <span className="truncate">{name}</span>
      </Link>
      {f.signOut && (
        <form action={signOut}>
          <button className="ui-btn ui-btn-ghost ui-btn-sm ui-btn-icon max-lg:size-11" aria-label="Sair" title="Sair">
            <Icon name="logout" />
          </button>
        </form>
      )}
    </div>
  );
}

/*
 * O <Suspense> de fora é obrigatório: a moldura usa usePathname(), que suspende no pré-render das rotas com
 * parâmetro desconhecido (/painel/video/[id]); sem ele o `next build` falha com Cache Components ligado.
 */
export default function PainelLayout({ children }: LayoutProps<"/painel">) {
  return (
    <Suspense>
      <PanelShell
        status={
          <Suspense fallback={<Skeleton className="h-[58px] w-full rounded-xl" />}>
            <AgentStatus />
          </Suspense>
        }
        activity={
          <Suspense fallback={null}>
            <Activity />
          </Suspense>
        }
        chip={
          <Suspense fallback={<Skeleton className="h-[22px] w-20 rounded-full" />}>
            <TopChip />
          </Suspense>
        }
        account={
          <Suspense fallback={<Skeleton className="m-1.5 h-[22px] w-32" />}>
            <Account />
          </Suspense>
        }
      >
        {children}
      </PanelShell>
    </Suspense>
  );
}
