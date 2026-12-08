import { Badge, Card, CardHeader, EmptyState, List, PageHeader, Section } from "@/components/panel/ui";
import type { Channel } from "@/lib/panel-types";
import { ChannelForm } from "../perfis/client";

/* Perfis (/painel/perfis), sem acesso a dados: recebe tudo por props. */

export function ProfilesView({ channels }: { channels: Channel[] }) {
  return (
    <>
      <PageHeader title="Perfis" description="Cada perfil guarda o @, a cor e o estilo padrão dos vídeos de uma página." />
      <ProfilesBody channels={channels} />
    </>
  );
}

/** O conteúdo da tela sem o título (a página mostra o título antes de ler o banco). */
export function ProfilesBody({ channels }: { channels: Channel[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
      <Section title="Seus perfis" count={channels.length} className="grid-cols-1">
        {channels.length ? (
          <List>
            {channels.map((c) => (
              <div key={c.id} className="ui-row">
                <span aria-hidden className="size-8 flex-none rounded-lg ring-1 ring-edge2 ring-inset" style={{ background: c.palette }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-body font-medium text-fg">@{c.handle}</div>
                  <div className="ui-num text-cap text-fg3 uppercase">{c.palette}</div>
                </div>
                <Badge icon="palette">{c.style}</Badge>
              </div>
            ))}
          </List>
        ) : (
          <EmptyState icon="at" title="Nenhum perfil ainda">
            Crie um perfil para cada página que você publica. Ele marca o @ e as cores nos vídeos.
          </EmptyState>
        )}
      </Section>
      <Card className="grid gap-4 lg:sticky lg:top-8">
        <CardHeader title="Novo perfil" description="Você escolhe o perfil ao criar um vídeo." />
        <ChannelForm />
      </Card>
    </div>
  );
}
