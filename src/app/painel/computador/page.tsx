import { Suspense, type ReactNode } from "react";
import { Icon } from "@/components/panel/icons";
import { Badge, Card, CardHeader, Divider, List, Notice, PageHeader, Section, Skeleton, StatusPill, cx, type Tone } from "@/components/panel/ui";
import { ENGINES, aiOf, type EngineId } from "@/lib/content";
import { localSecret } from "@/lib/db";
import { isDesktop } from "@/lib/desktop";
import { aiStatus, panelSession } from "@/lib/panel-data";
import { agentState, recentEvents } from "@/lib/store";
import { DefaultAiPicker, LiveConsole, RemoteCommand, type AgentEvent } from "./client";

export default function ComputadorPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/painel/conectores", label: "Conectores" }}
        title="Computador e IA"
        description="O agente roda cada etapa no Claude Code ou no Codex desta máquina, com o login que já está aqui. Nada de chave de API: sua conta da IA nunca sai deste computador."
      />
      <Suspense fallback={<ComputadorSkeleton />}>
        <Computador />
      </Suspense>
    </>
  );
}

function ComputadorSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
      <Skeleton className="h-56 rounded-xl lg:col-start-2" />
      <div className="grid content-start gap-3 lg:row-start-1">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-[360px] rounded-xl" />
      </div>
    </div>
  );
}

const AGENT: Record<"online" | "outdated" | "offline" | "none", { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "ok" },
  outdated: { label: "Desatualizado", tone: "warn" },
  offline: { label: "Desligado", tone: "neutral" },
  none: { label: "Não conectado", tone: "neutral" }, // curto: divide a linha com o título do cartão
};

/** "agora", "há 4 min", "há 2 h" ou a data. */
function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4 py-1.5">
      <dt className="text-ui text-fg3">{label}</dt>
      <dd className="min-w-0 truncate text-right text-ui text-fg">{children}</dd>
    </div>
  );
}

async function Computador() {
  await panelSession();
  const state = agentState();
  const ai = aiStatus();
  const desktop = isDesktop(); // app instalado: não existe "npm start"
  const agent = !ai.engines.length && !ai.online ? "none" : !ai.online ? "offline" : ai.outdated ? "outdated" : "online";
  const current = ai.engine && ai.engine in ENGINES ? ENGINES[ai.engine as EngineId] : null;
  const restart = desktop ? "Feche o Viral3D e abra de novo" : "Reinicie o Viral3D (npm start)";

  // a IA padrão é de um programa que não está instalado: as etapas rodam no que existir, com o modelo padrão
  const chosen = aiOf(ai.ai_default);
  const fallback = chosen && ai.engines.length > 0 && !ai.engines.includes(chosen.engine) ? ai.engines[0] : null;

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
      {/* estado do agente: primeiro no celular, coluna da direita no computador */}
      <aside className="grid grid-cols-1 content-start gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <Card>
          <CardHeader icon="monitor" title="Agente" actions={<StatusPill tone={AGENT[agent].tone}>{AGENT[agent].label}</StatusPill>} />
          {/* fora do cabeçalho para usar a largura toda do cartão (a coluna tem só 320 px) */}
          <p className="mt-1 text-ui text-fg2">
            {state.last_seen_at ? `Último sinal ${ago(state.last_seen_at)}.` : `Ainda não deu sinal. Ele inicia ${desktop ? "junto com o app" : "com o npm start"}.`}
          </p>
          {state.last_seen_at && (
            <dl className="mt-3 border-t border-edge pt-1.5">
              <Fact label="Computador">{state.client ?? "—"}</Fact>
              <Fact label="Versão">
                <span className={cx("ui-num", ai.outdated && "text-caution")}>{state.version}</span>
              </Fact>
              <Fact label="Programa em uso">{current?.name ?? "—"}</Fact>
            </dl>
          )}

          <Divider className="my-3" />
          <h4 className="mb-1 text-cap text-fg3">Programas neste computador</h4>
          <ul className="grid grid-cols-1">
            {(Object.keys(ENGINES) as EngineId[]).map((id) => {
              const has = ai.engines.includes(id);
              return (
                <li key={id} className="flex min-h-9 items-center gap-2.5 py-1">
                  <Icon name={id} className={has ? "text-fg" : "text-fg4"} />
                  <span className={cx("min-w-0 flex-1 truncate text-ui", has ? "text-fg" : "text-fg3")}>{ENGINES[id].name}</span>
                  {has ? <Badge tone="ok" icon="check">Instalado</Badge> : <Badge>{state.last_seen_at ? "Não instalado" : "Sem informação"}</Badge>}
                </li>
              );
            })}
            <li className="flex min-h-9 items-center gap-2.5 py-1">
              <Icon name="waveform" className="text-fg2" />
              <span className="min-w-0 flex-1 text-ui text-fg2">Voz neural, Whisper e Remotion</span>
              <Badge>Vêm com o app</Badge>
            </li>
          </ul>
        </Card>

        {agent === "outdated" && (
          <Notice tone="warn" title="O agente está numa versão antiga">
            {restart} para atualizar. Até lá, etapas com um modelo escolhido esperam na fila.
          </Notice>
        )}
        {state.last_seen_at && !ai.engines.length && (
          <Notice tone="warn" title="Nenhuma IA encontrada nesta máquina">
            Instale e faça login no{" "}
            <a className="font-medium text-fg underline underline-offset-2" href="https://docs.claude.com/en/docs/claude-code" target="_blank" rel="noreferrer">Claude Code</a> ou no{" "}
            <a className="font-medium text-fg underline underline-offset-2" href="https://developers.openai.com/codex/cli" target="_blank" rel="noreferrer">Codex</a> e reinicie o app.
            Voz e legendas funcionam mesmo assim.
          </Notice>
        )}

        <RemoteCommand secret={localSecret()} />
      </aside>

      <div className="grid min-w-0 grid-cols-1 content-start gap-8 lg:row-start-1">
        <Section
          title="IA padrão"
          description="Escreve as etapas de texto (pesquisa, ganchos, roteiro, storyboard, texto do post e direção de cena) dos vídeos em automático."
        >
          {fallback && chosen && (
            <Notice tone="warn" title={`${ENGINES[chosen.engine].name} não está instalado aqui`}>
              Enquanto isso, as etapas rodam no {ENGINES[fallback].name}, com o modelo padrão dele.
            </Notice>
          )}
          <DefaultAiPicker value={ai.ai_default} engines={ai.engines} reported={Boolean(state.last_seen_at)} current={ai.engine} />
        </Section>

        <Section title="Atividade" description="O que o agente fez por último. Atualiza sozinho.">
          <LiveConsole initial={recentEvents() as AgentEvent[]} />
        </Section>

        <Section title="Como funciona">
          <List>
            {[
              ["Instale uma IA", "Tenha o Claude Code ou o Codex instalado e logado na sua conta."],
              desktop
                ? ["Abra o Viral3D", "O app sobe o painel e o agente juntos. Nada para configurar."]
                : ["Rode o Viral3D", "npm start sobe o painel e o agente juntos. Nada para configurar."],
              ["Crie vídeos", "No estúdio, use Rodar etapa em cada uma, ou ligue o modo sem perguntas e deixe tudo rodar sozinho."],
            ].map(([t, d], i) => (
              <div key={t} className="ui-row items-start py-3">
                <span className="ui-num mt-px grid size-6 flex-none place-items-center rounded-full border border-edge2 text-cap text-fg2">{i + 1}</span>
                <div className="min-w-0">
                  <div className="text-body font-medium text-fg">{t}</div>
                  <p className="text-ui text-fg2">{d}</p>
                </div>
              </div>
            ))}
          </List>
        </Section>
      </div>
    </div>
  );
}
