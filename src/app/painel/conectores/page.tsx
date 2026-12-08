import { Suspense, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/panel/icons";
import { Badge, LinkButton, List, Notice, PageHeader, Section, Skeleton, Stack, StatusPill, type Tone } from "@/components/panel/ui";
import { SubmitButton } from "@/components/panel/client";
import { ENGINES, aiOf, type EngineId } from "@/lib/content";
import { isDesktop } from "@/lib/desktop";
import { aiStatus, panelSession } from "@/lib/panel-data";
import { postVia, profile, socialAccounts } from "@/lib/store";
import { elevenStatus, elevenVoices } from "@/lib/elevenlabs";
import { LANGUAGES, voiceOf } from "@/lib/voices";
import { disconnectSocial } from "../actions";

export default function ConectoresPage({ searchParams }: PageProps<"/painel/conectores">) {
  return (
    <>
      <PageHeader
        title="Conectores"
        description="O que o Viral3D usa para criar e postar. Você autoriza cada serviço com um clique ou um comando; nunca pedimos senha, chave ou segredo."
      />
      <Suspense fallback={<ConectoresSkeleton />}>
        <Conectores searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function ConectoresSkeleton() {
  return (
    <Stack className="max-w-[920px]">
      {[2, 4].map((rows, s) => (
        <div key={s} className="grid gap-3">
          <Skeleton className="h-5 w-28" />
          <div className="ui-list">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="ui-row py-3.5">
                <Skeleton className="size-9 rounded-lg" />
                <div className="grid flex-1 gap-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-64 max-w-full" />
                </div>
                <Skeleton className="h-8 w-24 max-sm:hidden" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Stack>
  );
}

/**
 * Uma integração: ícone, nome com o estado ao lado, o que ela faz, um detalhe e a ação.
 * No celular a ação desce para baixo do texto, alinhada com ele.
 */
function Integration({ icon, name, status, description, detail, actions }: { icon: IconName; name: string; status: ReactNode; description: string; detail?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="ui-row flex-wrap items-start gap-y-3 py-3.5 sm:flex-nowrap sm:items-center">
      <span aria-hidden className="grid size-9 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="text-body font-semibold text-fg">{name}</h3>
          {status}
        </div>
        <p className="mt-0.5 text-ui text-fg2">{description}</p>
        {detail && <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-cap text-fg3">{detail}</div>}
      </div>
      {actions && <div className="flex w-full flex-none flex-wrap items-center gap-2 pl-12 sm:w-auto sm:pl-0">{actions}</div>}
    </div>
  );
}

const AGENT: Record<"online" | "outdated" | "offline" | "none", { label: string; tone: Tone }> = {
  online: { label: "Online", tone: "ok" },
  outdated: { label: "Desatualizado", tone: "warn" },
  offline: { label: "Desligado", tone: "neutral" },
  none: { label: "Não conectado", tone: "neutral" },
};

const NETWORKS: { id: "meta" | "tiktok" | "youtube"; icon: IconName; name: string; what: string }[] = [
  { id: "meta", icon: "instagram", name: "Instagram e Facebook", what: "Publica Reels na sua conta profissional da Meta." },
  { id: "tiktok", icon: "tiktok", name: "TikTok", what: "Publica direto no seu perfil do TikTok." },
  { id: "youtube", icon: "youtube", name: "YouTube", what: "Publica como Shorts no seu canal." },
];

async function Conectores({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  await panelSession();
  const socials = socialAccounts();
  const via = postVia();
  const account = (p: string) => socials.find((a) => a.provider === p);
  const ai = aiStatus();
  const desktop = isDesktop();

  // estado do agente com as mesmas palavras da moldura
  const agent = !ai.engines.length && !ai.online ? "none" : !ai.online ? "offline" : ai.outdated ? "outdated" : "online";
  const choice = aiOf(ai.ai_default);
  const engineName = ai.engine && ai.engine in ENGINES ? ENGINES[ai.engine as EngineId].short : null;
  const aiLabel = choice ? choice.name : engineName ? `Automático (${engineName})` : "Automático";
  const voice = voiceOf(profile().voice, elevenVoices());
  const eleven = elevenStatus();

  const rede = { meta: "Meta", tiktok: "TikTok", youtube: "YouTube" }[String(params.rede ?? "")] ?? "a rede";
  const notice: { tone: Tone; title: string; text?: string } | null = params.ok
    ? { tone: "ok", title: `${rede} conectado.` }
    : params.erro === "config"
      ? {
          tone: "warn",
          title: `Conectar ${rede} pela API oficial exige um app de desenvolvedor seu`,
          text: `As chaves ficam no ${desktop ? "config.env (menu Arquivo › Abrir configuração)" : ".env.local"} (veja o README). Para postar sem configurar nada, use o navegador local: a IA posta pelo navegador do computador, nas contas em que você entrou.`,
        }
      : params.erro === "negado"
        ? { tone: "warn", title: "Você cancelou a permissão." }
        : params.erro
          ? { tone: "error", title: `Não foi possível conectar ${rede}. Tente de novo.` }
          : null;

  return (
    <Stack className="max-w-[920px] grid-cols-1">
      {notice && (
        <Notice tone={notice.tone} title={notice.title}>
          {notice.text}
          {params.erro === "config" && (
            <span className="mt-2.5 block">
              <LinkButton href="/painel/navegador" size="sm" iconRight="chevron-right">Usar o navegador local</LinkButton>
            </span>
          )}
        </Notice>
      )}

      <Section title="Criação" description="Quem escreve, narra e monta os vídeos.">
        <List>
          <Integration
            icon="monitor"
            name="Computador e IA"
            status={<StatusPill tone={AGENT[agent].tone}>{AGENT[agent].label}</StatusPill>}
            description="O agente roda as etapas no Claude Code ou no Codex deste computador, com a sua conta."
            detail={
              <>
                {ai.client && <span>{ai.client}</span>}
                {(Object.keys(ENGINES) as EngineId[])
                  .filter((id) => ai.engines.includes(id))
                  .map((id) => (
                    <Badge key={id} icon={id}>{ENGINES[id].name}</Badge>
                  ))}
                <span>IA padrão: <span className="text-fg2">{aiLabel}</span></span>
              </>
            }
            actions={<LinkButton href="/painel/computador" size="sm" iconRight="chevron-right">{agent === "none" ? "Conectar" : "Configurar"}</LinkButton>}
          />
          <Integration
            icon="waveform"
            name="Narração"
            status={<StatusPill tone="ok">Pronta</StatusPill>}
            description="Vozes neurais em vários idiomas, femininas e masculinas. Também pode usar as vozes da sua conta da ElevenLabs."
            detail={
              <>
                <span>
                  Voz padrão: <span className="text-fg2">{voice.name}</span>, {LANGUAGES[voice.lang]?.label ?? voice.lang}
                  {voice.provider === "elevenlabs" && " (ElevenLabs)"}
                </span>
                <span>ElevenLabs: <span className="text-fg2">{eleven.connected ? `conectada, ${eleven.voices} vozes` : "não conectada"}</span></span>
              </>
            }
            actions={<LinkButton href="/painel/voz" size="sm" iconRight="chevron-right">Trocar voz</LinkButton>}
          />
        </List>
      </Section>

      <Section
        title="Publicação"
        description={via === "navegador" ? "O navegador local já posta por você. As APIs oficiais são opcionais." : "Postando pelas APIs oficiais de cada rede."}
      >
        <List>
          <Integration
            icon="globe"
            name="Navegador local"
            status={via === "navegador" ? <StatusPill tone="ok">Em uso</StatusPill> : <StatusPill>Desligado</StatusPill>}
            description="A IA posta num navegador deste computador, com as contas em que você entrou. Sem app de desenvolvedor."
            actions={<LinkButton href="/painel/navegador" size="sm" iconRight="chevron-right">{via === "navegador" ? "Configurar" : "Ligar"}</LinkButton>}
          />
          {NETWORKS.map((n) => {
            const acc = account(n.id);
            return (
              <Integration
                key={n.id}
                icon={n.icon}
                name={n.name}
                status={acc ? <StatusPill tone="ok">Conectado</StatusPill> : <StatusPill>Não conectado</StatusPill>}
                description={n.what}
                detail={
                  acc ? (
                    acc.account_name && <span className="text-fg2">{acc.account_name}</span>
                  ) : via === "navegador" ? (
                    <span>Opcional: o navegador local já posta aqui.</span>
                  ) : undefined
                }
                actions={
                  acc ? (
                    <>
                      <LinkButton href="/painel/fluxo" size="sm" icon="send">Postar</LinkButton>
                      <form action={disconnectSocial}>
                        <input type="hidden" name="provider" value={n.id} />
                        <SubmitButton size="sm" variant="ghost" pendingLabel="Desconectando…">Desconectar</SubmitButton>
                      </form>
                    </>
                  ) : (
                    // navegação completa de propósito: a rota redireciona para a tela da rede
                    <LinkButton href={`/api/social/${n.id}/connect`} size="sm" icon="link">Conectar</LinkButton>
                  )
                }
              />
            );
          })}
        </List>
      </Section>
    </Stack>
  );
}
