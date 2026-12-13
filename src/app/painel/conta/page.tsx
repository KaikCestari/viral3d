import { Suspense, type ReactNode } from "react";
import { CopyButton, SubmitButton } from "@/components/panel/client";
import { Icon } from "@/components/panel/icons";
import { Avatar, PageHeader, Skeleton, StatusPill } from "@/components/panel/ui";
import { MIN_PASSWORD, canResetHere, passwordFromEnv, people } from "@/lib/access";
import { DATA_DIR } from "@/lib/db";
import { headers } from "next/headers";
import { panelSession } from "@/lib/panel-data";
import { profile } from "@/lib/store";
import { signOut, removeMember } from "../actions";
import { AddMemberForm, MemberPasswordForm, PasswordForm, ProfileForm } from "./client";

export default function ContaPage() {
  return (
    <>
      <PageHeader title="Conta" description="Seu nome, sua senha, a equipe do estúdio e onde ficam os dados." />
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
  const { conta: eu } = await panelSession();
  const saved = eu?.nome ?? profile().name?.trim() ?? "";
  const dono = eu?.papel === "dono";
  const equipe = people();
  const reset = canResetHere(await headers());

  return (
    <div className="max-w-[920px]">
      <Row id="perfil" title="Perfil" description="Como você aparece no painel.">
        <div className="mb-4 flex items-center gap-3">
          {saved ? (
            <Avatar name={saved} size={40} />
          ) : (
            <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-s3 text-fg2 ring-1 ring-edge2">
              <Icon name="user" />
            </span>
          )}
          <div className="min-w-0">
            <div className="truncate text-body font-medium text-fg">{saved || "Sem nome"}</div>
            <div className="truncate text-cap text-fg3">{eu ? `${eu.email} · ${dono ? "dono do estúdio" : "equipe"}` : "Sessão do servidor"}</div>
          </div>
        </div>
        <ProfileForm name={saved} />
      </Row>

      <Row id="acesso" title="Acesso" description="Sua senha para entrar no painel.">
        <div className="grid gap-3">
          <p className="text-body text-fg2">
            Entra-se com e-mail e senha. A sessão fica salva em cada navegador; trocar a senha desconecta os outros.
            {reset ? " Se esquecer, use “Esqueci a senha” na tela de entrar, aqui neste computador." : dono ? "" : " Se esquecer, o dono do estúdio troca para você."}
          </p>
          {passwordFromEnv() && (
            <p className="text-body text-fg2">
              A senha do servidor (<Code>VIRAL3D_SENHA</Code>) também abre o painel como o dono: é o jeito de voltar se a senha da conta se perder.
            </p>
          )}
          {eu && <PasswordForm min={MIN_PASSWORD} />}
        </div>
      </Row>

      <Row id="equipe" title="Equipe" description={dono ? "Quem mais pode usar este estúdio. Cada pessoa entra com o próprio e-mail e senha." : "Quem usa este estúdio."}>
        <div className="grid gap-4">
          <ul className="grid divide-y divide-edge rounded-xl border border-edge bg-s1">
            {equipe.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Avatar name={p.nome} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-ui font-medium text-fg">
                    {p.nome}
                    {p.id === eu?.id && <span className="text-fg3"> (você)</span>}
                  </div>
                  <div className="truncate text-cap text-fg3">{p.email}</div>
                </div>
                <StatusPill tone={p.papel === "dono" ? "ok" : undefined} icon={p.papel === "dono" ? "key" : "user"}>
                  {p.papel === "dono" ? "Dono" : "Equipe"}
                </StatusPill>
                {dono && p.papel !== "dono" && (
                  <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto">
                    <MemberPasswordForm id={p.id} nome={p.nome} min={MIN_PASSWORD} />
                    <form action={removeMember}>
                      <input type="hidden" name="id" value={p.id} />
                      <SubmitButton size="sm" variant="ghost" icon="trash" pendingLabel="Tirando…" aria-label={`Tirar ${p.nome} da equipe`}>
                        Tirar
                      </SubmitButton>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {dono && <AddMemberForm min={MIN_PASSWORD} />}
        </div>
      </Row>

      <Row id="dados" title="Seus dados" description="Vídeos, áudios, o banco e as contas ficam todos nesta pasta. Para fazer backup, copie ela inteira.">
        <div className="flex items-center gap-2 rounded-lg border border-edge bg-s1 py-1.5 pr-1.5 pl-3">
          <code className="ui-num min-w-0 flex-1 text-ui break-all text-fg">{DATA_DIR}</code>
          <CopyButton text={DATA_DIR} iconOnly variant="ghost" label="Copiar o caminho" copiedLabel="Caminho copiado" />
        </div>
      </Row>

      <Row id="sessao" title="Sessão" description="Sair neste navegador. Para voltar, é preciso o e-mail e a senha.">
        <form action={signOut} className="flex">
          <SubmitButton icon="logout" pendingLabel="Saindo…" className="max-sm:w-full">
            Sair
          </SubmitButton>
        </form>
      </Row>
    </div>
  );
}
