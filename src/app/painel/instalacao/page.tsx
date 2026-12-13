import { Suspense, type ReactNode } from "react";
import { SubmitButton } from "@/components/panel/client";
import { Icon, type IconName } from "@/components/panel/icons";
import { LinkButton, Notice, PageHeader, Skeleton, StatusPill, type Tone } from "@/components/panel/ui";
import { ENGINES } from "@/lib/content";
import { aiStatus, panelSession } from "@/lib/panel-data";
import { PREP_STEPS, prepStatus, type PrepState, type PrepStep } from "@/lib/store";
import { prepararDeNovo } from "./actions";
import { Refresh } from "./refresh";

export const metadata = { title: "Instalação · Viral3D" };

export default function InstalacaoPage() {
  return (
    <>
      <PageHeader
        title="Instalação básica"
        description="O que este computador precisa para fazer vídeos. O Viral3D instala sozinho na primeira vez; acompanhe aqui."
      />
      <Suspense fallback={<Skeleton className="h-96 max-w-[760px] rounded-xl" />}>
        <Instalacao />
      </Suspense>
    </>
  );
}

const PECAS: Record<PrepStep, { icon: IconName; nome: string; texto: string }> = {
  renderizador: { icon: "cube", nome: "Renderizador 3D", texto: "Os arquivos que montam as cenas, baixados do painel e conferidos." },
  voz: { icon: "mic", nome: "Voz neural", texto: "A narração em português." },
  whisper: { icon: "captions", nome: "Legendas (Whisper)", texto: "Marca cada palavra no tempo da fala." },
  pacotes: { icon: "film", nome: "Remotion e Three.js", texto: "O motor que desenha o 3D e grava o vídeo." },
  navegador: { icon: "monitor", nome: "Navegador do render", texto: "Um Chrome só para gravar o vídeo, sem mexer no seu." },
};

type Linha = { tone: Tone; label: string; icon?: IconName };
const ESTADO: Record<PrepState["estado"] | "espera", Linha> = {
  pronto: { tone: "ok", label: "Pronto", icon: "check" },
  instalando: { tone: "running", label: "Instalando…" },
  erro: { tone: "error", label: "Falhou", icon: "x" },
  espera: { tone: "neutral", label: "Na fila" },
};

function Passo({ n, icon, nome, texto, status, children }: { n: number; icon: IconName; nome: string; texto: string; status: Linha; children?: ReactNode }) {
  return (
    <li className="ui-row items-start gap-3 py-3.5">
      <span aria-hidden className="grid size-9 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">
        <Icon name={icon} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="text-body font-semibold text-fg">
            <span className="ui-num mr-1.5 text-fg3">{n}.</span>
            {nome}
          </h3>
          <StatusPill tone={status.tone} icon={status.icon}>{status.label}</StatusPill>
        </div>
        <p className="mt-0.5 text-ui text-fg2">{texto}</p>
        {children}
      </div>
    </li>
  );
}

async function Instalacao() {
  await panelSession();
  const ai = aiStatus();
  const prep = prepStatus();
  const agentOk = ai.online && !ai.outdated;
  const temIa = ai.engines.length > 0;
  const estados = PREP_STEPS.map((p) => prep[p]?.estado ?? "espera");
  const tudoPronto = agentOk && temIa && estados.every((e) => e === "pronto");
  const algumErro = estados.includes("erro");
  const trabalhando = !tudoPronto && !algumErro;

  return (
    <div className="grid max-w-[760px] gap-5">
      {trabalhando && <Refresh />}
      {tudoPronto ? (
        <Notice tone="ok" icon="check-circle" title="Tudo pronto para fazer vídeos" action={<LinkButton href="/painel" variant="primary" iconRight="arrow-right">Fazer o primeiro vídeo</LinkButton>}>
          Este computador já tem tudo o que o Viral3D usa.
        </Notice>
      ) : algumErro ? (
        <Notice tone="error" icon="alert" title="Uma parte não instalou">
          Confira a internet e toque em “Tentar de novo”. Se continuar, o texto do erro ajuda a achar o problema.
        </Notice>
      ) : (
        <Notice tone="running" icon="loader" title="Preparando este computador">
          Na primeira vez leva alguns minutos (baixa uns 500 MB). Pode deixar esta tela aberta ou ir usando o painel.
        </Notice>
      )}

      <ol className="ui-list">
        <Passo
          n={1}
          icon="bolt"
          nome="Agente do Viral3D"
          texto="O programa que faz o trabalho pesado neste computador. No app, ele liga sozinho."
          status={agentOk ? ESTADO.pronto : ai.outdated ? { tone: "warn", label: "Desatualizado" } : { tone: "warn", label: "Desligado" }}
        >
          {!agentOk && (
            <div className="mt-2">
              <LinkButton href="/painel/conectores" size="sm" icon="plug">Ver em Conectores</LinkButton>
            </div>
          )}
        </Passo>
        <Passo
          n={2}
          icon="sparkles"
          nome="IA para o texto"
          texto="Claude Code ou ChatGPT (Codex), logado neste computador: escreve pesquisa, roteiro e legenda."
          status={temIa ? { tone: "ok", label: ai.engines.map((e) => ENGINES[e].short).join(" e "), icon: "check" } : { tone: "warn", label: "Nenhuma encontrada" }}
        >
          {!temIa && (
            <p className="mt-2 text-ui text-fg2">
              Instale e entre numa das duas (no terminal: <code className="ui-num text-fg">npm i -g @anthropic-ai/claude-code</code> e depois <code className="ui-num text-fg">claude</code>, ou{" "}
              <code className="ui-num text-fg">npm i -g @openai/codex</code> e <code className="ui-num text-fg">codex</code>). Depois feche e abra o Viral3D.
            </p>
          )}
        </Passo>
        {PREP_STEPS.map((p, i) => {
          const s = prep[p];
          return (
            <Passo key={p} n={i + 3} icon={PECAS[p].icon} nome={PECAS[p].nome} texto={PECAS[p].texto} status={ESTADO[s?.estado ?? "espera"]}>
              {s?.estado === "erro" && s.erro && <p className="ui-num mt-2 rounded-lg bg-s2 px-2.5 py-2 text-cap break-words text-danger">{s.erro}</p>}
            </Passo>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-2">
        <form action={prepararDeNovo}>
          <SubmitButton variant={algumErro ? "primary" : "secondary"} icon="redo" pendingLabel="Pedindo…">
            {algumErro ? "Tentar de novo" : "Conferir de novo"}
          </SubmitButton>
        </form>
        <form action={prepararDeNovo}>
          <input type="hidden" name="force" value="1" />
          <SubmitButton variant="ghost" icon="download" pendingLabel="Pedindo…">
            Reinstalar tudo
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}
