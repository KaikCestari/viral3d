"use client";

import { useEffect, useState, useTransition } from "react";
import { Field, Input, Textarea } from "@/components/panel/form";
import { Badge, Button, Card, EmptyState, LinkButton, Notice, Section, Spinner, cx } from "@/components/panel/ui";
import type { Criativo, CriativoTipo } from "@/lib/panel-types";
import { criativosState, newCriativo, removeCriativo, retryCriativoAction } from "./actions";

/* Criativos: o pedido entra na fila do computador (texto pela IA, depois o desenho); a tela consulta até ficar pronto. */

const IDEAS = ["5 ajustes do WhatsApp que protegem a sua conta", "Promoção de inauguração: 20% na primeira compra", "3 erros que deixam o seu currículo no fim da pilha"];
const TIPO_NOME: Record<CriativoTipo, string> = { post: "Post", carrossel: "Carrossel", story: "Story" };

export function Criativos({ initial, tipos, cores }: { initial: Criativo[]; tipos: { id: CriativoTipo; name: string; desc: string }[]; cores: string[] }) {
  const [list, setList] = useState(initial);
  const [topic, setTopic] = useState("");
  const [tipo, setTipo] = useState<CriativoTipo>("carrossel");
  const [cor, setCor] = useState(cores[0]);
  const [arroba, setArroba] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const working = list.some((c) => c.status === "queued" || c.status === "running");

  useEffect(() => {
    if (!working) return;
    const timer = setInterval(async () => {
      try {
        setList(await criativosState());
      } catch {
        // sem conexão agora: tenta na próxima volta
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [working]);

  const create = () =>
    start(async () => {
      setError(null);
      const r = await newCriativo({ topic, tipo, cor, arroba });
      if (r.error) setError(r.error);
      else if (r.list) {
        setList(r.list);
        setTopic("");
      }
    });

  return (
    <div className="grid gap-10">
      <Card className="grid gap-5">
        <Field label="Sobre o que é?" htmlFor="criativo-tema" hint="Uma frase basta: o assunto, a oferta ou a ideia do post.">
          <Textarea id="criativo-tema" rows={3} maxLength={400} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ex.: 5 ajustes do WhatsApp que protegem a sua conta" />
        </Field>
        {!topic && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {IDEAS.map((idea) => (
              <button key={idea} type="button" onClick={() => setTopic(idea)} className="rounded-full bg-s3 px-3 py-1.5 text-cap text-fg2 ring-1 ring-edge2 ring-inset hover:text-fg">
                {idea}
              </button>
            ))}
          </div>
        )}
        <Field label="Formato" group>
          <div role="radiogroup" aria-label="Formato" className="grid gap-2 sm:grid-cols-3">
            {tipos.map((t) => (
              <label key={t.id} className={cx("flex cursor-pointer flex-col gap-0.5 rounded-xl p-3 ring-1 ring-inset", tipo === t.id ? "bg-s3 ring-accent" : "ring-edge2 hover:bg-s2")}>
                <input type="radio" name="tipo" value={t.id} checked={tipo === t.id} onChange={() => setTipo(t.id)} className="sr-only" />
                <span className="text-ui font-semibold text-fg">{t.name}</span>
                <span className="text-cap text-fg3">{t.desc}</span>
              </label>
            ))}
          </div>
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Cor" group>
            <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
              {cores.map((c) => (
                <label key={c} className={cx("grid size-9 cursor-pointer place-items-center rounded-full ring-2 ring-offset-2 ring-offset-s1", cor === c ? "ring-fg" : "ring-transparent")} title={c}>
                  <input type="radio" name="cor" value={c} checked={cor === c} onChange={() => setCor(c)} className="sr-only" aria-label={`Cor ${c}`} />
                  <span aria-hidden className="size-7 rounded-full" style={{ background: c }} />
                </label>
              ))}
            </div>
          </Field>
          <Field label="Seu @" htmlFor="criativo-arroba" optional hint="Aparece no alto de cada página.">
            <Input id="criativo-arroba" maxLength={30} value={arroba} onChange={(e) => setArroba(e.target.value)} placeholder="@seucanal" />
          </Field>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <div>
          <Button type="button" variant="primary" icon="sparkles" loading={busy} disabled={busy || topic.trim().length < 4} onClick={create}>
            Criar criativo
          </Button>
        </div>
      </Card>

      <Section title="Seus criativos" count={list.length}>
        {list.length ? (
          <div className="grid gap-4">
            {list.map((c) => (
              <Item key={c.id} c={c} onList={setList} />
            ))}
          </div>
        ) : (
          <EmptyState icon="image" title="Nenhum criativo ainda">
            Escreva o tema acima e escolha o formato. A arte fica pronta em um ou dois minutos, com a legenda para publicar junto.
          </EmptyState>
        )}
      </Section>
    </div>
  );
}

function Item({ c, onList }: { c: Criativo; onList: (list: Criativo[]) => void }) {
  const [busy, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const working = c.status === "queued" || c.status === "running";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.legenda);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // sem permissão para copiar: a legenda continua visível para copiar à mão
    }
  };
  return (
    <Card className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-body font-semibold text-fg">{c.topic}</h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge icon="image">{TIPO_NOME[c.tipo]}</Badge>
            <span aria-hidden className="size-3 rounded-full" style={{ background: c.cor }} />
            {c.arroba && <span className="text-cap text-fg3">{c.arroba}</span>}
          </div>
        </div>
        <Button type="button" size="sm" variant="ghost" icon="trash" disabled={busy || c.status === "running"} onClick={() => start(async () => onList(await removeCriativo(c.id)))} aria-label={`Apagar o criativo ${c.topic}`}>
          Apagar
        </Button>
      </div>

      {working && (
        <div className="flex items-center gap-2 text-ui text-fg2" role="status">
          <Spinner size={16} />
          {c.status === "queued" ? (c.phase === "arte" ? "Texto pronto. Na fila para desenhar…" : "Na fila do seu computador…") : c.phase === "arte" ? `Desenhando${c.note && c.note !== "desenhando" ? `: ${c.note}` : "…"}` : "A IA está escrevendo as páginas…"}
        </div>
      )}
      {c.status === "error" && (
        <Notice tone="error" action={<Button type="button" size="sm" icon="redo" disabled={busy} onClick={() => start(async () => onList(await retryCriativoAction(c.id)))}>Tentar de novo</Button>}>
          {c.error ?? "Não deu certo desta vez."}
        </Notice>
      )}
      {c.status === "done" && (
        <>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {c.files.map((src, k) => (
              <a key={src} href={src} download={`criativo-${k + 1}.png`} className="group relative flex-none overflow-hidden rounded-xl ring-1 ring-edge2" title={`Baixar a página ${k + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- arquivo local servido pelo próprio app */}
                <img src={src} alt={`Página ${k + 1} do criativo`} loading="lazy" className={cx("block w-auto", c.tipo === "story" ? "h-80" : "h-72")} />
                <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-1 text-cap text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">Baixar</span>
              </a>
            ))}
          </div>
          {c.legenda && (
            <div className="grid gap-2 rounded-xl bg-s2 p-3 ring-1 ring-edge2 ring-inset">
              <p className="text-ui whitespace-pre-wrap text-fg2">{c.legenda}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" icon={copied ? "check" : "copy"} onClick={copy}>
                  {copied ? "Copiada" : "Copiar legenda"}
                </Button>
                {c.files.length === 1 && (
                  <LinkButton href={c.files[0]} size="sm" icon="download" download="criativo.png">
                    Baixar imagem
                  </LinkButton>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
