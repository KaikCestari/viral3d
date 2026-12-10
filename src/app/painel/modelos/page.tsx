import { Suspense } from "react";
import { Icon, type IconName } from "@/components/panel/icons";
import { Badge, Button, Card, EmptyState, LinkButton, PageHeader, Section, Skeleton } from "@/components/panel/ui";
import { FORMATS, formatOf, type FormatId } from "@/lib/content";
import { modelos } from "@/lib/modelos";
import { panelSession } from "@/lib/panel-data";
import { adjustModelo, removeModelo } from "./actions";

const FORMAT_ICON: Record<FormatId, IconName> = { explicativo: "cube", falante: "mic", vlog: "camera", cards: "grid", edit: "type", historinha: "image", lista: "list" };

export default function ModelosPage() {
  return (
    <>
      <PageHeader title="Modelos" description="O modelo define o jeito do vídeo: como o roteiro é escrito, o tamanho e o que aparece na tela. Use um pronto ou crie o seu conversando com a IA.">
        <LinkButton href="/painel/modelos/criar" variant="primary" icon="sparkles">
          Crie seu modelo
        </LinkButton>
      </PageHeader>
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <Modelos />
      </Suspense>
    </>
  );
}

async function Modelos() {
  await panelSession();
  const mine = modelos();
  return (
    <div className="grid gap-10">
      <Section title="Seus modelos" count={mine.length}>
        {mine.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mine.map((m) => (
              <Card key={m.id} className="flex min-w-0 flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="grid size-10 flex-none place-items-center rounded-xl bg-s3 text-[20px] ring-1 ring-edge2 ring-inset">{m.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-body font-semibold text-fg">{m.name}</h3>
                    <p className="mt-0.5 line-clamp-3 text-ui text-fg2">{m.desc}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge icon={FORMAT_ICON[m.base]}>{formatOf(m.base).name}</Badge>
                  <Badge icon="timer">{m.min} a {m.max} s</Badge>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                  <LinkButton href={`/painel?novo=1&modelo=${m.id}`} size="sm" variant="primary" icon="plus">
                    Criar vídeo
                  </LinkButton>
                  <form action={adjustModelo}>
                    <input type="hidden" name="id" value={m.id} />
                    <Button type="submit" size="sm" icon="edit">
                      Ajustar
                    </Button>
                  </form>
                  <form action={removeModelo} className="ml-auto">
                    <input type="hidden" name="id" value={m.id} />
                    <Button type="submit" size="sm" variant="ghost" icon="trash" aria-label={`Apagar o modelo ${m.name}`}>
                      Apagar
                    </Button>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon="sparkles"
            title="Você ainda não criou nenhum modelo"
            action={
              <LinkButton href="/painel/modelos/criar" variant="primary" icon="sparkles">
                Crie seu modelo
              </LinkButton>
            }
          >
            Conte para a IA como é o vídeo que você quer fazer sempre (o nicho, o tom, uma referência). Ela monta o modelo e ele fica aqui, pronto para qualquer tema.
          </EmptyState>
        )}
      </Section>

      <Section title="Modelos prontos" count={FORMATS.length}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {FORMATS.map((f) => (
            <Card key={f.id} className="flex min-w-0 flex-col gap-3">
              <div className="flex items-start gap-3">
                <span aria-hidden className="grid size-10 flex-none place-items-center rounded-xl bg-s3 text-fg2 ring-1 ring-edge2 ring-inset">
                  <Icon name={FORMAT_ICON[f.id]} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-body font-semibold text-fg">{f.name}</h3>
                  <p className="mt-0.5 text-ui text-fg2">{f.desc}</p>
                </div>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                <LinkButton href={`/painel?novo=1&formato=${f.id}`} size="sm" icon="plus">
                  Criar vídeo
                </LinkButton>
                <span className="text-cap text-fg3">{f.render === "3d" ? "3D, mais lento" : "2D, mais rápido"}</span>
              </div>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  );
}
