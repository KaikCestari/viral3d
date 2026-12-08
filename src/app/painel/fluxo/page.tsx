import { Suspense } from "react";
import { SubmitButton } from "@/components/panel/client";
import { Icon, NETWORK_ICON } from "@/components/panel/icons";
import { Card, CardHeader, EmptyState, LinkButton, List, PageHeader, Section, Skeleton, StatusPill, cx, type Tone } from "@/components/panel/ui";
import { panelSession } from "@/lib/panel-data";
import { postVia, posts as loadPosts, publishSettings, socialAccounts, steps, videoRows } from "@/lib/store";
import { cancelPost, retryPost } from "../actions";
import { Composer, type LibraryItem } from "./composer";
import { WorkflowForm } from "./rules";

export const maxDuration = 300; // "postar agora" espera as redes responderem

export default function FluxoPage({ searchParams }: PageProps<"/painel/fluxo">) {
  return (
    <Suspense fallback={<FluxoSkeleton />}>
      <Fluxo searchParams={searchParams} />
    </Suspense>
  );
}

function FluxoSkeleton() {
  return (
    <>
      <div className="mb-6 grid gap-2 lg:mb-8">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:gap-6">
        <Skeleton className="h-[560px] rounded-xl" />
        <div className="grid gap-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </>
  );
}

const NAMES: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube" };
const STATUS: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Agendada", tone: "neutral" },
  publishing: { label: "Publicando", tone: "running" },
  published: { label: "Publicada", tone: "ok" },
  partial: { label: "Em parte", tone: "warn" },
  error: { label: "Falhou", tone: "error" },
  canceled: { label: "Cancelada", tone: "neutral" },
};
type Result = { ok: boolean; url?: string; error?: string; note?: string };

const brasilia = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Uma rede de uma postagem: ícone, nome e o resultado (publicado, falhou ou esperando). Com link, abre o post. */
function NetworkChip({ id, r }: { id: string; r?: Result }) {
  const cls = cx("inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-cap", r ? (r.ok ? "border-ok/30 text-fg" : "border-danger/35 text-fg") : "border-edge2 text-fg2");
  const body = (
    <>
      <Icon name={NETWORK_ICON[id] ?? "globe"} size={14} className="text-fg2" />
      {NAMES[id] ?? id}
      {r ? (
        <Icon name={r.ok ? "check" : "x"} size={12} className={r.ok ? "text-ok" : "text-danger"} label={r.ok ? "publicado" : "falhou"} />
      ) : (
        <Icon name="clock" size={12} className="text-fg3" label="esperando" />
      )}
      {r?.url && <Icon name="arrow-up-right" size={12} className="text-fg3" />}
    </>
  );
  if (r?.url) {
    return (
      <a href={r.url} target="_blank" rel="noopener noreferrer" className={cx(cls, "transition-colors hover:border-edge3")} title={`Abrir no ${NAMES[id] ?? id}`}>
        {body}
      </a>
    );
  }
  return (
    <span className={cls} title={r?.error ?? undefined}>
      {body}
    </span>
  );
}

async function Fluxo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await panelSession();
  // "Agendar postagem" no estúdio chega com ?video=<id>: esse vídeo já vem escolhido
  const wanted = (await searchParams).video;
  const accounts = socialAccounts();
  const posts = loadPosts();
  const settings = publishSettings();

  // vídeos com animação pronta podem ir direto para a postagem
  const library: LibraryItem[] = videoRows().flatMap((v) => {
    if (!v.done.includes("animacao")) return [];
    const mine = steps(v.id);
    const anim = mine.find((s) => s.skill === "animacao")?.output as { video_path?: string } | undefined;
    if (!anim?.video_path) return [];
    const post = mine.find((s) => s.skill === "legenda")?.output as { caption?: string; hashtags?: string[] } | undefined;
    const caption = post ? `${post.caption ?? ""}\n\n${(post.hashtags ?? []).map((h) => `#${h.replace(/^#/, "")}`).join(" ")}`.trim() : "";
    return [{ id: v.id, topic: v.topic, style: v.style, media_path: anim.video_path, video_url: v.video_url, poster_url: v.poster_url, caption }];
  });
  const browser = postVia() === "navegador";
  const connected = browser ? ["meta", "tiktok", "youtube"] : accounts.map((a) => a.provider);

  return (
    <>
      <PageHeader title="Postagens" description="Publique os vídeos prontos no Instagram, no TikTok, no YouTube e no Facebook, agora ou num horário marcado.">
        {/* pelo navegador local as redes são as contas em que você entrou nele, não conexões de API */}
        {browser ? (
          <LinkButton href="/painel/navegador" size="sm" icon="globe">
            Postando pelo navegador
          </LinkButton>
        ) : (
          <LinkButton href="/painel/conectores" size="sm" icon={connected.length ? "check" : "plug"}>
            {connected.length ? `${connected.length} rede${connected.length > 1 ? "s" : ""} conectada${connected.length > 1 ? "s" : ""}` : "Conectar redes"}
          </LinkButton>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:gap-6">
        <Card className="grid grid-cols-1 gap-5">
          <CardHeader title="Nova postagem" description="Escolha o vídeo, revise a legenda, marque as redes e o horário." />
          <Composer library={library} connected={connected} disabled={false} initialVideoId={typeof wanted === "string" ? wanted : undefined} />
        </Card>

        <div className="grid min-w-0 grid-cols-1 content-start gap-8">
          <Section title="Fila e histórico" count={posts.length || undefined} description="Agendadas e publicadas, no horário de Brasília.">
            {posts.length ? (
              <List>
                {posts.map((p) => {
                  const results = p.results as Record<string, Result>;
                  const st = STATUS[p.status] ?? STATUS.queued;
                  const notes = Object.entries(results).filter(([, r]) => r.ok && r.note);
                  const errors = Object.entries(results).filter(([, r]) => !r.ok);
                  return (
                    <div key={p.id} className="ui-row grid grid-cols-1 items-start gap-2.5 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-body font-medium text-fg">{p.title || p.caption.split("\n")[0] || "Sem título"}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-cap text-fg3">
                            <Icon name={p.status === "queued" ? "clock" : "calendar"} size={12} />
                            <time dateTime={p.scheduled_at} className="ui-num">
                              {brasilia(p.scheduled_at)}
                            </time>
                          </div>
                        </div>
                        <StatusPill tone={st.tone} className="flex-none">
                          {st.label}
                        </StatusPill>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {p.targets.map((t) => (
                          <NetworkChip key={t} id={t} r={results[t]} />
                        ))}
                      </div>
                      {notes.length > 0 && (
                        <ul className="grid gap-0.5 text-cap text-fg2">
                          {notes.map(([t, r]) => (
                            <li key={t} className="[overflow-wrap:anywhere]">
                              <span className="text-fg">{NAMES[t] ?? t}:</span> {r.note}
                            </li>
                          ))}
                        </ul>
                      )}
                      {errors.length > 0 && (
                        <ul className="grid gap-0.5 text-cap text-danger">
                          {errors.map(([t, r]) => (
                            <li key={t} className="[overflow-wrap:anywhere]">
                              <span className="font-medium">{NAMES[t] ?? t}:</span> {r.error}
                            </li>
                          ))}
                        </ul>
                      )}
                      {(p.status === "queued" || p.status === "error" || p.status === "partial") && (
                        <div className="flex flex-wrap gap-2">
                          {p.status === "queued" && (
                            <form action={cancelPost}>
                              <input type="hidden" name="id" value={p.id} />
                              <SubmitButton size="sm" variant="ghost" icon="x" pendingLabel="Cancelando…">
                                Cancelar
                              </SubmitButton>
                            </form>
                          )}
                          {(p.status === "error" || p.status === "partial") && (
                            <form action={retryPost}>
                              <input type="hidden" name="id" value={p.id} />
                              <SubmitButton size="sm" icon="redo" pendingLabel="Tentando…">
                                Tentar de novo
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </List>
            ) : (
              <EmptyState icon="send" title="Nenhuma postagem ainda">
                O que você publicar ou agendar aparece aqui, com o resultado de cada rede.
              </EmptyState>
            )}
          </Section>

          <Section title="Postagem automática" description="O que fazer sozinho quando um vídeo termina todas as etapas.">
            <WorkflowForm connected={connected.length > 0} initial={settings} />
          </Section>
        </div>
      </div>
    </>
  );
}
