"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "@/components/panel/client";
import { Icon } from "@/components/panel/icons";
import { Badge, Button, Card, LinkButton, Notice, cx } from "@/components/panel/ui";
import { formatOf } from "@/lib/content";
import type { ChatMsg, ModeloChat } from "@/lib/panel-types";
import { discardModeloChat, modeloChatState, retryModeloChat, saveModelo, sendModeloMessage } from "../actions";

/* Conversa que cria um modelo. Cada mensagem vai para a IA do computador pela fila do agente; a tela consulta até a resposta chegar. */

const HELLO =
  "Oi! Me conta como é o vídeo que você quer fazer sempre: o assunto, o jeito de falar, uma referência que você viu. Eu monto o modelo e você ajusta o que quiser.";

const IDEAS = [
  "Fofoca de famosos contada em tom de novela",
  "Curiosidades de futebol com voz de locutor",
  "Dicas de dinheiro em 3 passos, direto ao ponto",
  "História de terror curta, em primeira pessoa",
];

const MAX = 2000;

export function ModeloChatView({ initial, online }: { initial: ModeloChat | null; online: boolean }) {
  const [chat, setChat] = useState<ModeloChat | null>(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [waited, setWaited] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  const waiting = chat?.status === "queued" || chat?.status === "running";
  const messages: ChatMsg[] = chat?.messages ?? [];
  const draft = chat?.draft ?? null;
  const dirty = Boolean(draft) && !chat?.saved;

  // enquanto a IA responde, consulta a conversa
  useEffect(() => {
    if (!waiting || !chat) return;
    const started = Date.now();
    const timer = setInterval(async () => {
      setWaited(Math.round((Date.now() - started) / 1000));
      try {
        const next = await modeloChatState(chat.id);
        if (next) setChat(next);
      } catch {
        // sem conexão agora: tenta na próxima volta
      }
    }, 1500);
    return () => {
      clearInterval(timer);
      setWaited(0);
    };
  }, [waiting, chat?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length, waiting]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`;
  }, [text]);

  async function send(body = text) {
    const msg = body.trim();
    if (!msg || sending || waiting) return;
    setSending(true);
    try {
      const r = await sendModeloMessage(chat?.id ?? null, msg);
      if (r.error || !r.chat) return void toast(r.error ?? "Não consegui enviar. Tente de novo.", { tone: "error" });
      setChat(r.chat);
      setText("");
      // guarda a conversa no endereço: recarregar a página não perde nada
      const url = new URL(window.location.href);
      url.searchParams.set("c", r.chat.id);
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      toast("Não consegui falar com o painel. Confira a conexão e tente de novo.", { tone: "error" });
    } finally {
      setSending(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  async function retry() {
    if (!chat) return;
    const next = await retryModeloChat(chat.id).catch(() => null);
    if (next) setChat(next);
  }

  async function save() {
    if (!chat || !draft || saving) return;
    setSaving(true);
    try {
      const r = await saveModelo(chat.id);
      if (!r.ok || !r.id) return void toast(r.error ?? "Não consegui salvar o modelo.", { tone: "error" });
      setChat({ ...chat, modelo_id: r.id, saved: true });
      toast(`Modelo “${r.name}” salvo. Ele já aparece na hora de criar um vídeo.`, { tone: "ok" });
    } catch {
      toast("Não consegui falar com o painel. Confira a conexão e tente de novo.", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function restart() {
    if (chat && !chat.modelo_id) await discardModeloChat(chat.id).catch(() => {});
    setChat(null);
    setText("");
    window.history.replaceState(null, "", window.location.pathname);
    box.current?.focus();
  }

  const modeloId = chat?.modelo_id ?? null;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card pad="none" className="flex min-h-[440px] min-w-0 flex-col lg:h-[calc(100dvh-230px)] lg:min-h-[520px]">
        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5" aria-live="polite">
          <Bubble role="ai" text={HELLO} />
          {!messages.length && (
            <div className="flex flex-wrap gap-2 pl-10">
              {IDEAS.map((idea) => (
                <button key={idea} type="button" onClick={() => send(idea)} disabled={sending} className="rounded-full border border-edge2 bg-s2/50 px-3 py-1.5 text-left text-ui text-fg2 transition-colors hover:border-edge3 hover:text-fg disabled:opacity-50">
                  {idea}
                </button>
              ))}
            </div>
          )}
          {messages.map((m, i) => (
            <Bubble key={i} role={m.role} text={m.text} />
          ))}
          {waiting && (
            <div className="flex items-end gap-2.5">
              <AiMark />
              <div className="rounded-2xl rounded-bl-md bg-s2 px-4 py-3">
                <span className="flex items-center gap-1" role="status" aria-label="A IA está escrevendo">
                  {[0, 1, 2].map((n) => (
                    <span key={n} className="size-1.5 animate-pulse rounded-full bg-fg3" style={{ animationDelay: `${n * 180}ms` }} />
                  ))}
                </span>
              </div>
              {waited >= 25 && <span className="pb-2 text-cap text-fg3">{online ? "A IA está terminando outra tarefa; a resposta vem em seguida." : "Esperando o agente ligar."}</span>}
            </div>
          )}
          {chat?.status === "error" && (
            <Notice tone="error" title="A IA não conseguiu responder" action={<Button size="sm" icon="redo" onClick={retry}>Tentar de novo</Button>}>
              {chat.error ?? "Tente de novo em instantes."}
            </Notice>
          )}
          <div ref={end} />
        </div>

        {!online && !waiting && (
          <div className="px-4 pb-3 sm:px-5">
            <Notice tone="warn" title="O agente está desligado" action={<LinkButton href="/painel/conectores" size="sm">Ver conexão</LinkButton>}>
              A conversa usa a IA deste computador. Você pode escrever, e a resposta chega quando o agente ligar.
            </Notice>
          </div>
        )}

        <div className="border-t border-edge p-3 sm:p-4">
          <div className="flex items-end gap-2">
            <textarea
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX))}
              onKeyDown={onKey}
              rows={1}
              placeholder={messages.length ? "Peça um ajuste ou responda…" : "Como é o vídeo que você quer criar?"}
              aria-label="Mensagem"
              className="ui-input min-h-[44px] flex-1 resize-none py-2.5"
            />
            <Button variant="primary" icon="arrow-right" onClick={() => send()} loading={sending} disabled={!text.trim() || waiting} aria-label="Enviar">
              Enviar
            </Button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 text-cap text-fg3">
            <span className="max-sm:hidden">Enter envia · Shift + Enter quebra a linha</span>
            {messages.length > 0 && (
              <button type="button" onClick={restart} disabled={waiting} className="ml-auto inline-flex items-center gap-1 text-fg2 transition-colors hover:text-fg disabled:opacity-50">
                <Icon name="sync" size={12} />
                Começar outra conversa
              </button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-3 lg:sticky lg:top-8">
        {draft ? (
          <Card className="grid gap-4">
            <div className="flex items-start gap-3">
              <span aria-hidden className="grid size-11 flex-none place-items-center rounded-xl bg-s3 text-[22px] ring-1 ring-edge2 ring-inset">{draft.emoji}</span>
              <div className="min-w-0 flex-1">
                <h2 className="text-body font-semibold text-fg">{draft.name}</h2>
                <p className="mt-0.5 text-ui text-fg2">{draft.desc}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge icon={formatOf(draft.base).render === "3d" ? "cube" : "type"}>Visual: {formatOf(draft.base).name}</Badge>
              <Badge icon="timer">{draft.min} a {draft.max} s</Badge>
            </div>
            <Detail title="Como o roteiro é escrito" text={draft.script} open />
            {draft.visual && <Detail title="O que aparece na tela" text={draft.visual} />}
            {draft.example && (
              <p className="text-ui text-fg2">
                <span className="text-fg3">Tema de exemplo: </span>
                {draft.example}
              </p>
            )}
            <div className="grid gap-2 border-t border-edge pt-4">
              {dirty || !modeloId ? (
                <Button variant="primary" icon="check" block onClick={save} loading={saving} disabled={waiting}>
                  {modeloId ? "Salvar alterações" : "Salvar modelo"}
                </Button>
              ) : (
                <LinkButton href={`/painel?novo=1&modelo=${modeloId}`} variant="primary" icon="plus" block>
                  Criar vídeo com este modelo
                </LinkButton>
              )}
              <p className="text-cap text-fg3">{modeloId && !dirty ? "Salvo. Quer mudar algo? É só pedir na conversa." : "Quer mudar algo antes? É só pedir na conversa."}</p>
            </div>
          </Card>
        ) : (
          <Card className="grid gap-3">
            <div className="flex items-center gap-2 text-body font-semibold text-fg">
              <Icon name="sparkles" className="text-accent" />
              Seu modelo aparece aqui
            </div>
            <p className="text-ui text-fg2">Depois de uma ou duas mensagens a IA propõe o modelo: nome, jeito do roteiro, tamanho e o visual. Você salva e ele passa a aparecer junto dos modelos prontos.</p>
            <ul className="grid gap-1.5 text-ui text-fg2">
              {["Diga o assunto ou o nicho", "Conte o tom: sério, engraçado, dramático", "Se tiver uma referência, descreva como ela é"].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Icon name="check" size={14} className="mt-0.5 flex-none text-fg3" />
                  {t}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}

function AiMark() {
  return (
    <span aria-hidden className="grid size-7 flex-none place-items-center rounded-full bg-accent/15 text-accent">
      <Icon name="sparkles" size={14} />
    </span>
  );
}

function Bubble({ role, text }: { role: ChatMsg["role"]; text: string }) {
  const mine = role === "user";
  return (
    <div className={cx("flex items-end gap-2.5", mine && "justify-end")}>
      {!mine && <AiMark />}
      <div className={cx("max-w-[85%] rounded-2xl px-4 py-2.5 text-body break-words whitespace-pre-wrap sm:max-w-[75%]", mine ? "rounded-br-md bg-fg text-bg" : "rounded-bl-md bg-s2 text-fg")}>{text}</div>
    </div>
  );
}

function Detail({ title, text, open = false }: { title: string; text: string; open?: boolean }) {
  return (
    <details open={open} className="group rounded-lg border border-edge2 bg-s2/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-ui font-medium text-fg [&::-webkit-details-marker]:hidden">
        {title}
        <Icon name="chevron-down" size={14} className="text-fg3 transition-transform group-open:rotate-180" />
      </summary>
      <p className="max-h-56 overflow-y-auto px-3 pb-3 text-ui whitespace-pre-wrap text-fg2">{text}</p>
    </details>
  );
}
