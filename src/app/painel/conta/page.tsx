import { Suspense, type ReactNode } from "react";
import { CopyButton, SubmitButton } from "@/components/panel/client";
import { Icon } from "@/components/panel/icons";
import { Avatar, PageHeader, Skeleton, StatusPill } from "@/components/panel/ui";
import { passwordRequired } from "@/lib/access";
import { DATA_DIR } from "@/lib/db";
import { isDesktop } from "@/lib/desktop";
import { panelSession } from "@/lib/panel-data";
import { profile } from "@/lib/store";
import { signOut } from "../actions";
import { ProfileForm } from "./client";

export default function ContaPage() {
  return (
    <>
      <PageHeader title="Conta" description="Seu nome, o acesso ao painel e onde ficam os seus dados." />
      <Suspense fallback={<ContaSkeleton />}>
        <Conta />
      </Suspense>
    </>
  );
}

function ContaSkeleton() {
  return (
    <div className="grid max-w-[920px] gap-6">
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-3 border-t border-edge pt-6 first:border-0 first:pt-0 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

/** Uma faixa da página de ajustes: título e explicação à esquerda, conteúdo à direita (embaixo no celular). */
function Row({ id, title, description, children }: { id: string; title: string; description: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className="grid scroll-mt-20 grid-cols-1 gap-4 border-t border-edge py-6 first:border-0 first:pt-0 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
      <div>
        <h2 id={`${id}-t`} className="text-lead font-semibold text-fg">{title}</h2>
        <p className="mt-0.5 text-ui text-fg2">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

const Code = ({ children }: { children: ReactNode }) => <code className="ui-num rounded bg-s3 px-1 py-px text-cap text-fg">{children}</code>;

async function Conta() {
  await panelSession();
  const saved = profile().name?.trim() ?? "";
  const name = saved || "Este computador";
  const locked = passwordRequired();
  const desktop = isDesktop(); // app instalado: a configuração fica no config.env

  return (
    <div className="max-w-[920px]">
      <Row id="perfil" title="Perfil" description="Como você aparece no painel.">
        <div className="mb-4 flex items-center gap-3">
          {saved ? (
            <Avatar name={saved} size={40} />
          ) : (
            <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-s3 text-fg2 ring-1 ring-edge2">
              <Icon name="monitor" />
            </span>
          )}
          <div className="min-w-0">
            <div className="truncate text-body font-medium text-fg">{name}</div>
            <div className="text-cap text-fg3">{locked ? "Acesso com senha" : "Acesso só deste computador"}</div>
          </div>
        </div>
        <ProfileForm name={saved} />
      </Row>

      <Row id="acesso" title="Acesso" description="Quem pode abrir este painel.">
        <div className="grid gap-3">
          {locked ? (
            <StatusPill tone="ok" icon="lock" className="justify-self-start">Protegido por senha</StatusPill>
          ) : (
            <StatusPill icon="monitor" className="justify-self-start">Só este computador</StatusPill>
          )}
          {locked ? (
            <p className="text-body text-fg2">
              O painel pede a senha definida em <Code>VIRAL3D_SENHA</Code>. Para trocar, edite o{" "}
              {desktop ? (
                <>
                  <Code>config.env</Code> (menu Arquivo › Abrir configuração) e abra o app de novo.
                </>
              ) : (
                <>
                  <Code>.env.local</Code> e reinicie.
                </>
              )}
            </p>
          ) : (
            <p className="text-body text-fg2">
              Sem login: o Viral3D só aceita conexões deste computador (<Code>127.0.0.1</Code>).{" "}
              {desktop ? (
                <>
                  Para pedir uma senha ao abrir, defina <Code>VIRAL3D_SENHA</Code> no <Code>config.env</Code> (menu Arquivo › Abrir configuração) e abra o app de novo.
                </>
              ) : (
                <>
                  Para abrir num servidor ou na rede, defina <Code>VIRAL3D_SENHA</Code> no <Code>.env.local</Code> e use <Code>npm run start:rede</Code>.
                </>
              )}
            </p>
          )}
        </div>
      </Row>

      <Row id="dados" title="Seus dados" description="Vídeos, áudios e o banco ficam todos nesta pasta. Para fazer backup, copie ela inteira.">
        <div className="flex items-center gap-2 rounded-lg border border-edge bg-s1 py-1.5 pr-1.5 pl-3">
          <code className="ui-num min-w-0 flex-1 text-ui break-all text-fg">{DATA_DIR}</code>
          <CopyButton text={DATA_DIR} iconOnly variant="ghost" label="Copiar o caminho" copiedLabel="Caminho copiado" />
        </div>
      </Row>

      {locked && (
        <Row id="sessao" title="Sessão" description="Sair neste navegador. Para voltar, é preciso a senha.">
          <form action={signOut} className="flex">
            <SubmitButton icon="logout" pendingLabel="Saindo…" className="max-sm:w-full">
              Sair
            </SubmitButton>
          </form>
        </Row>
      )}
    </div>
  );
}
