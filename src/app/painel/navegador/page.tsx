import { Suspense } from "react";
import { SubmitButton } from "@/components/panel/client";
import { Icon, type IconName } from "@/components/panel/icons";
import { Badge, Card, EmptyState, List, Notice, PageHeader, Section, Skeleton, Stack, StatusPill, type Tone } from "@/components/panel/ui";
import { isDesktop } from "@/lib/desktop";
import { onlineEngine, panelSession } from "@/lib/panel-data";
import { agentState, browserJobs, postVia } from "@/lib/store";
import { openBrowser } from "../actions";
import { PostViaPicker } from "./client";

export default function NavegadorPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/painel/conectores", label: "Conectores" }}
        title="Navegador local"
        description="O Viral3D abre um navegador próprio neste computador. Você entra nas redes uma vez e o login fica guardado nele. Na hora de postar, o Claude Code ou o Codex controla esse navegador: envia o vídeo, cola a legenda e publica, com a janela visível para você acompanhar."
      />
      <Suspense fallback={<NavegadorSkeleton />}>
        <Navegador />
      </Suspense>
    </>
  );
}

function NavegadorSkeleton() {
  return (
    <Stack className="max-w-[920px]">
      <Skeleton className="h-44 rounded-xl" />
      <Skeleton className="h-36 rounded-xl" />
      <Skeleton className="h-48 rounded-xl" />
    </Stack>
  );
}

const NETWORKS: { name: string; icon: IconName }[] = [
  { name: "Instagram", icon: "instagram" },
  { name: "TikTok", icon: "tiktok" },
  { name: "YouTube Studio", icon: "youtube" },
  { name: "Facebook", icon: "facebook" },
];
const NAMES: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube" };
const STATUS: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Na fila", tone: "neutral" },
  running: { label: "Rodando", tone: "running" },
  done: { label: "Feito", tone: "ok" },
  error: { label: "Falhou", tone: "error" },
};
type Result = { ok: boolean; url?: string; error?: string; note?: string };

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Erro do agente: às vezes vem um texto enorme (a saída inteira do programa). Mostra o começo e guarda o resto. */
function ErrorText({ text }: { text: string }) {
  // saída técnica do programa (JSON) em vez de uma frase: não adianta mostrar o começo dela
  const raw = /^\s*[{[]/.test(text);
  if (!raw && text.length <= 180) return <p className="text-ui text-danger [overflow-wrap:anywhere]">{text}</p>;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-ui text-danger [overflow-wrap:anywhere] [&::-webkit-details-marker]:hidden">
        {raw ? "O agente parou sem dizer o motivo." : `${text.slice(0, 160)}…`}{" "}
        <span className="whitespace-nowrap font-medium text-fg2 underline underline-offset-2 hover:text-fg">
          <span className="group-open:hidden">{raw ? "ver detalhes técnicos" : "ver tudo"}</span>
          <span className="hidden group-open:inline">esconder</span>
        </span>
      </summary>
      <pre className="ui-num mt-2 max-h-48 overflow-auto rounded-lg border border-edge bg-bg p-3 text-cap whitespace-pre-wrap break-all text-fg2">{text}</pre>
    </details>
  );
}

async function Navegador() {
  await panelSession();
  const via = postVia();
  const online = onlineEngine();
  const old = agentState().version < 5;
  const jobs = browserJobs(8);
  const desktop = isDesktop();

  return (
    <Stack className="max-w-[920px] grid-cols-1">
      <Section title="1. Entre nas suas contas">
        <Card className="grid gap-4">
          <p className="text-body text-fg2">
            Abre o navegador na tela do computador onde o Viral3D roda (não no celular), com uma aba para cada rede. Entre normalmente, com senha e verificação. Depois pode fechar.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {NETWORKS.map((n) => (
              <Badge key={n.name} icon={n.icon}>{n.name}</Badge>
            ))}
          </div>
          {!online && (
            <Notice tone="warn" title="O agente está desligado">
              {desktop ? "Feche o Viral3D e abra de novo." : "Inicie o Viral3D com npm start."}
            </Notice>
          )}
          {online && old && (
            <Notice tone="warn" title="O agente está numa versão antiga">
              Reinicie o Viral3D para atualizar.
            </Notice>
          )}
          <form action={openBrowser} className="flex flex-wrap items-center gap-3 border-t border-edge pt-4">
            <SubmitButton variant="primary" icon="globe" disabled={!online || old} pendingLabel="Pedindo ao agente…" className="max-sm:w-full">
              Abrir o navegador
            </SubmitButton>
            <span className="text-cap text-fg3">A janela abre no computador, não neste aparelho.</span>
          </form>
        </Card>
      </Section>

      <Section title="2. Como postar">
        <PostViaPicker via={via} desktop={desktop} />
        <Notice tone="warn">
          Automatizar postagens vai contra os termos de algumas redes e pode levar a bloqueio da conta. Use por sua conta e risco.
        </Notice>
      </Section>

      <Section title="Atividade do navegador" count={jobs.length || undefined} className="grid-cols-1">
        {jobs.length ? (
          <List>
            {jobs.map((j) => {
              const results = (j.result?.results ?? {}) as Record<string, Result>;
              const st = STATUS[j.status] ?? { label: j.status, tone: "neutral" as Tone };
              const targets = ((j.payload.targets as string[]) ?? []).map((t) => NAMES[t] ?? t);
              return (
                <div key={j.id} className="ui-row items-start py-3">
                  <span aria-hidden className="grid size-8 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">
                    <Icon name={j.kind === "post" ? "send" : "globe"} />
                  </span>
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="min-w-0 text-body font-medium text-fg">{j.kind === "post" ? `Postagem em ${targets.join(", ") || "redes"}` : "Abrir para login"}</span>
                      <span className="flex items-center gap-2">
                        <time dateTime={j.created_at} className="ui-num text-cap text-fg3">{when(j.created_at)}</time>
                        <StatusPill tone={st.tone}>{st.label}</StatusPill>
                      </span>
                    </div>
                    {j.error && <ErrorText text={j.error} />}
                    {Object.entries(results).map(([t, r]) => (
                      <p key={t} className="flex items-start gap-1.5 text-ui">
                        <Icon name={r.ok ? "check" : "x"} size={14} className={r.ok ? "mt-0.5 text-ok" : "mt-0.5 text-danger"} />
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          <span className="font-medium text-fg">{NAMES[t] ?? t}</span>{" "}
                          {r.ok ? (
                            r.url ? (
                              <a className="text-fg2 underline underline-offset-2 hover:text-fg" href={r.url} target="_blank" rel="noreferrer">ver post</a>
                            ) : (
                              <span className="text-fg2">publicado</span>
                            )
                          ) : (
                            <span className="text-danger">{r.error}</span>
                          )}
                          {r.ok && r.note && <span className="text-fg3"> · {r.note}</span>}
                        </span>
                      </p>
                    ))}
                  </div>
                </div>
              );
            })}
          </List>
        ) : (
          <EmptyState icon="globe" title="Nada ainda">
            Quando você abrir o navegador ou postar por ele, o resultado aparece aqui.
          </EmptyState>
        )}
      </Section>
    </Stack>
  );
}
