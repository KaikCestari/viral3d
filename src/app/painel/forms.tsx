"use client";

import { useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createVideo, type FormState } from "./actions";
import { AI_CHOICES, AI_CUSTOM_MODEL, ENGINES, FORMATS, VIDEOS, aiOf, formatOf, type EngineId, type FormatId } from "@/lib/content";
import Link from "next/link";
import type { AiStatus, Modelo } from "@/lib/panel-types";
import { DEFAULT_VOICE, voiceOf, type Voice } from "@/lib/voices";
import { StylePicker } from "@/components/style-picker";
import { VoiceField } from "@/components/voice-picker";
import { Field, Input, Segmented, Select, Switch } from "@/components/panel/form";
import { ENGINE_ICON, Icon, type IconName } from "@/components/panel/icons";
import { Badge, Button, LinkButton, Notice, cx } from "@/components/panel/ui";

/* Formulário de novo vídeo: inline (tela vazia) ou no diálogo. O rascunho pode morar fora (`draft` + `onDraftChange`) para não se perder ao fechar. */

/* ------------------------------------------------------------------ rascunho */

export type VideoDraft = {
  topic: string;
  format: FormatId;
  /** id de um modelo próprio ("" = formato pronto); o `format` fica sendo o visual de base dele */
  modelo: string;
  style: string;
  voice: string;
  /** "" = automático; id do catálogo (AI_CHOICES); "custom" = modelo digitado */
  ai: string;
  customEngine: EngineId;
  customModel: string;
  mode: "rapido" | "caprichado";
  channel: string;
  /** revisar cada etapa (desligado = "sem perguntas": roda tudo sozinho) */
  review: boolean;
};

export const newVideoDraft = (voice?: string | null): VideoDraft => ({
  topic: "",
  format: "explicativo",
  modelo: "",
  style: VIDEOS[0].style,
  voice: voice || DEFAULT_VOICE,
  ai: "",
  customEngine: "claude",
  customModel: "",
  mode: "rapido",
  channel: "",
  review: false,
});

const IDEAS = [
  "Por que o avião não cai?",
  "Como o GPS sabe onde você está",
  "Por que o mar é salgado?",
  "5 animais que parecem de mentira",
  "Como nasce um raio",
  "Por que bocejar é contagioso?",
];

const FORMAT_ICON: Record<FormatId, IconName> = { explicativo: "cube", falante: "mic", vlog: "camera", cards: "grid", edit: "type", historinha: "image", lista: "list" };

/** Nome da IA que o "Automático" vai usar agora (o padrão do painel). */
export function autoAiLabel(status?: AiStatus | null) {
  const def = aiOf(status?.ai_default);
  if (def) return def.name;
  const engine = status?.engine && status.engine in ENGINES ? ENGINES[status.engine as EngineId] : null;
  return engine ? `${engine.name}, modelo padrão` : "a IA do agente, modelo padrão";
}

const aiValue = (d: VideoDraft) => (d.ai === "custom" ? `${d.customEngine}:${d.customModel.trim()}` : d.ai);

/* ------------------------------------------------------------------ novo vídeo */

type Errors = { topic?: string; model?: string };

export function NewVideoForm({
  channels,
  disabled = false,
  defaultVoice,
  voices = [],
  ai,
  modelos = [],
  variant = "inline",
  draft: outer,
  onDraftChange,
  onCreated,
  topicRef,
}: {
  channels: { id: string; handle: string }[];
  disabled?: boolean;
  defaultVoice?: string | null;
  voices?: Voice[];
  modelos?: Modelo[];
  ai?: AiStatus | null;
  /** inline: dentro de um cartão na página; dialog: dentro do <Dialog> (a barra de baixo gruda no pé da folha) */
  variant?: "inline" | "dialog";
  draft?: VideoDraft;
  onDraftChange?: (d: VideoDraft) => void;
  /** `id`: o vídeo criado (para o recado oferecer "Abrir") */
  onCreated?: (info: { review: boolean; topic: string; id?: string }) => void;
  topicRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [own, setOwn] = useState(() => newVideoDraft(defaultVoice));
  const draft = outer ?? own;
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  });
  const set = (patch: Partial<VideoDraft>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    if (onDraftChange) onDraftChange(next);
    else setOwn(next);
  };

  const [errors, setErrors] = useState<Errors>({});
  const localTopic = useRef<HTMLTextAreaElement>(null);
  const topic = topicRef ?? localTopic;
  const modelRef = useRef<HTMLInputElement>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const ids = { topic: useId(), format: useId(), channel: useId() };

  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData): Promise<FormState> => {
    let result: FormState;
    try {
      result = await createVideo(prev, form);
    } catch {
      return { error: "Não consegui falar com o painel. Confira a conexão e tente de novo." };
    }
    if (result.ok) {
      const done = latest.current;
      set({ topic: "" });
      onCreated?.({ review: done.review, topic: done.topic.trim(), id: result.id });
    }
    return result;
  }, {});

  useEffect(() => {
    const el = topic.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`;
  }, [draft.topic, topic]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const next: Errors = {};
    if (draft.topic.trim().length < 3) next.topic = "Escreva um tema com pelo menos 3 letras.";
    if (draft.ai === "custom" && !AI_CUSTOM_MODEL.test(draft.customModel.trim())) next.model = "Digite o nome do modelo sem espaços (letras, números, ponto, hífen ou colchetes).";
    setErrors(next);
    if (next.topic || next.model) {
      e.preventDefault();
      if (next.topic) topic.current?.focus();
      else {
        setAiOpen(true);
        requestAnimationFrame(() => modelRef.current?.focus());
      }
    }
  }

  const choice = draft.ai === "custom" ? null : aiOf(draft.ai);
  const aiShort = draft.ai === "" ? "IA automática" : draft.ai === "custom" ? draft.customModel.trim() || "outro modelo" : (choice?.short ?? "IA automática");
  const custom = modelos.find((m) => m.id === draft.modelo) ?? null;
  const summary = [custom?.name ?? formatOf(draft.format).name, draft.style, voiceOf(draft.voice, voices).name, aiShort, draft.mode === "caprichado" ? "caprichado" : "rápido", draft.review ? "com revisão" : "sem perguntas"];
  const agent = !ai ? null : !ai.engines.length && !ai.online ? "none" : !ai.online ? "offline" : null;
  // o erro do tema já aparece embaixo do campo; o resto vai num aviso perto do botão
  const serverError = state.error && !errors.topic ? state.error : null;

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="grid min-w-0">
      <input type="hidden" name="style" value={draft.style} />
      <input type="hidden" name="modelo" value={custom?.id ?? ""} />
      <input type="hidden" name="voice" value={draft.voice} />
      <input type="hidden" name="ai" value={aiValue(draft)} />
      {!draft.review && <input type="hidden" name="autopilot" value="on" />}

      <fieldset disabled={disabled} className="m-0 grid min-w-0 border-0 p-0">
        {agent && (
          <Notice
            tone="neutral"
            icon="power"
            className="mb-4"
            action={
              <LinkButton href={agent === "none" ? "/painel/computador" : "/painel/conectores"} size="sm" variant="ghost">
                {agent === "none" ? "Conectar" : "Ver agente"}
              </LinkButton>
            }
          >
            {agent === "none" ? "Nenhum agente conectado. O vídeo espera na fila até você conectar um." : "Agente desligado. O vídeo espera na fila até ele ligar."}
          </Notice>
        )}

        <div className="grid min-w-0 gap-3 pb-5">
          <label htmlFor={ids.topic} className="text-lead font-semibold text-fg">
            Sobre o que é o vídeo?
          </label>
          <div
            className={cx(
              "min-w-0 rounded-xl border bg-fg/[0.03] transition-[border-color,box-shadow] duration-150",
              errors.topic
                ? "border-danger focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-danger)_22%,transparent)]"
                : "border-edge2 hover:border-edge3 focus-within:border-fg/60 focus-within:shadow-[0_0_0_3px_rgb(244_244_245/0.1)]",
            )}
          >
            <textarea
              ref={topic}
              id={ids.topic}
              name="topic"
              rows={2}
              maxLength={300}
              value={draft.topic}
              onChange={(e) => {
                set({ topic: e.target.value.replace(/\s*\n\s*/g, " ") });
                if (errors.topic) setErrors((er) => ({ ...er, topic: undefined }));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder="Uma pergunta ou um assunto, em uma frase"
              autoComplete="off"
              enterKeyHint="go"
              aria-invalid={errors.topic ? true : undefined}
              aria-describedby={errors.topic ? `${ids.topic}-erro` : undefined}
              className="block min-h-[72px] w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-lead text-fg outline-none placeholder:text-fg3 sm:min-h-[80px] sm:text-head"
            />
            <div role="group" aria-label="Ideias de tema" className="flex min-w-0 items-center gap-1.5 overflow-x-auto px-3 pt-1 pb-3 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden">
              <Icon name="sparkles" size={14} className="mr-0.5 flex-none text-fg3" />
              {IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => {
                    set({ topic: idea });
                    setErrors((er) => ({ ...er, topic: undefined }));
                    // no celular, focar abriria o teclado por cima das opções
                    if (window.matchMedia("(pointer: fine)").matches) topic.current?.focus();
                  }}
                  className={cx(
                    "inline-flex h-7 flex-none cursor-pointer items-center rounded-lg border px-2.5 text-ui whitespace-nowrap transition-colors duration-150 max-sm:h-9 max-sm:px-3",
                    draft.topic === idea ? "border-fg/45 bg-s3 text-fg" : "border-edge2 bg-s2 text-fg2 hover:border-edge3 hover:text-fg",
                  )}
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>
          {errors.topic && (
            <span id={`${ids.topic}-erro`} className="ui-error" role="alert">
              <Icon name="alert" size={12} />
              {errors.topic}
            </span>
          )}
        </div>

        <Row label="Modelo">
          <div role="radiogroup" aria-label="Modelo" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FORMATS.map((f) => {
              const on = !custom && f.id === draft.format;
              return (
                <label
                  key={f.id}
                  className={cx(
                    "relative flex min-h-[52px] min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-lg border px-3 py-2 transition-colors duration-150",
                    "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-fg",
                    on ? "border-fg/45 bg-s3" : "border-edge2 bg-s2/50 hover:border-edge3",
                  )}
                >
                  <input type="radio" name="format" value={f.id} checked={on} onChange={() => set({ format: f.id, modelo: "" })} className="sr-only" />
                  <span className="flex min-w-0 items-center gap-1.5 text-ui font-medium text-fg">
                    <Icon name={FORMAT_ICON[f.id]} size={14} className={on ? "text-fg" : "text-fg3"} />
                    <span className="truncate">{f.name}</span>
                  </span>
                  <span className="text-cap text-fg3">{f.render === "3d" ? "3D, mais lento" : "2D, mais rápido"}</span>
                </label>
              );
            })}
            {modelos.map((m) => {
              const on = custom?.id === m.id;
              return (
                <label
                  key={m.id}
                  className={cx(
                    "relative flex min-h-[52px] min-w-0 cursor-pointer flex-col justify-center gap-0.5 rounded-lg border px-3 py-2 transition-colors duration-150",
                    "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-fg",
                    on ? "border-fg/45 bg-s3" : "border-edge2 bg-s2/50 hover:border-edge3",
                  )}
                >
                  <input type="radio" name="format" value={m.base} checked={on} onChange={() => set({ format: m.base, modelo: m.id })} className="sr-only" />
                  <span className="flex min-w-0 items-center gap-1.5 text-ui font-medium text-fg">
                    <span aria-hidden className="text-[13px] leading-none">{m.emoji}</span>
                    <span className="truncate">{m.name}</span>
                  </span>
                  <span className="text-cap text-fg3">Seu modelo</span>
                </label>
              );
            })}
            <Link
              href="/painel/modelos/criar"
              className="flex min-h-[52px] min-w-0 flex-col justify-center gap-0.5 rounded-lg border border-dashed border-edge3 px-3 py-2 transition-colors duration-150 hover:border-fg/45 hover:bg-s2/50"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-ui font-medium text-fg">
                <Icon name="sparkles" size={14} className="text-accent" />
                <span className="truncate">Crie seu modelo</span>
              </span>
              <span className="text-cap text-fg3">Conversando com a IA</span>
            </Link>
          </div>
          <p className="mt-2 text-cap text-fg3">{custom ? custom.desc || `Seu modelo, com o visual de ${formatOf(custom.base).name}.` : formatOf(draft.format).desc}</p>
        </Row>

        <Row label="Estilo">
          <StylePicker value={draft.style} onChange={(style) => set({ style })} />
        </Row>

        <Row label="Voz">
          <VoiceField value={draft.voice} onChange={(voice) => set({ voice })} extra={voices} />
        </Row>

        <Row label="IA">
          <AiPicker draft={draft} set={set} status={ai} open={aiOpen} setOpen={setAiOpen} error={errors.model} modelRef={modelRef} clearError={() => setErrors((er) => ({ ...er, model: undefined }))} />
        </Row>

        <Row label="Duração">
          <Segmented
            name="mode"
            label="Duração"
            value={draft.mode}
            onChange={(mode) => set({ mode })}
            className="max-sm:grid max-sm:w-full"
            options={[
              { value: "rapido", label: "Rápido · 35–50 s" },
              { value: "caprichado", label: "Caprichado · 60–90 s" },
            ]}
          />
          <p className="mt-2 text-cap text-fg3">{draft.mode === "caprichado" ? "Pesquisa mais e confere mais fatos. Leva mais tempo." : "Menos pesquisa, sai mais rápido."}</p>
        </Row>

        <Row label="Perfil" htmlFor={channels.length ? ids.channel : undefined}>
          {channels.length ? (
            <Select id={ids.channel} name="channel_id" value={draft.channel} onChange={(e) => set({ channel: e.target.value })} className="sm:max-w-[280px]">
              <option value="">Nenhum</option>
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  @{c.handle}
                </option>
              ))}
            </Select>
          ) : (
            <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-ui text-fg3">Nenhum perfil criado.</span>
              <LinkButton href="/painel/perfis" size="sm" variant="ghost" iconRight="arrow-right" className="-ml-2.5">
                Criar perfil
              </LinkButton>
            </div>
          )}
        </Row>

        <Row label="Etapas">
          <Switch
            checked={!draft.review}
            onChange={(e) => set({ review: !e.target.checked })}
            label="Sem perguntas"
            description={draft.review ? "Desligado: você roda e aprova cada etapa no estúdio antes da próxima." : "Cada etapa começa sozinha quando a anterior termina, do tema ao vídeo pronto."}
          />
        </Row>
      </fieldset>

      {serverError && (
        <Notice tone="error" className="mt-1 mb-4">
          {serverError}
        </Notice>
      )}

      {/* gruda no pé (da folha ou da tela) para o botão estar sempre ao alcance */}
      <div
        className={cx(
          "z-10 flex flex-col gap-3 border-t border-edge bg-s1 py-3 sm:flex-row sm:items-center sm:gap-4",
          variant === "dialog"
            ? // o corpo do diálogo tem 20 px (16 no celular) de respiro embaixo: o "bottom" negativo compensa
              "sticky -bottom-5 -mx-5 -mb-5 px-5 max-sm:-bottom-4 max-sm:-mx-4 max-sm:-mb-4 max-sm:px-4"
            : "sticky bottom-[var(--ui-bottom)] -mx-4 -mb-4 rounded-b-xl px-4 sm:-mx-5 sm:-mb-5 sm:px-5 lg:bottom-0",
        )}
      >
        <p className="line-clamp-2 min-w-0 flex-1 text-cap text-fg3 sm:line-clamp-1 sm:text-ui" aria-label="Resumo">
          {summary.map((part, i) => (
            <span key={i}>
              {i > 0 && <span className="text-fg4"> · </span>}
              <span className={i < 4 ? "text-fg2" : undefined}>{part}</span>
            </span>
          ))}
        </p>
        <Button type="submit" variant="primary" loading={pending} disabled={disabled} icon={pending ? undefined : "plus"} className="max-sm:w-full">
          {pending ? "Criando…" : "Criar vídeo"}
        </Button>
      </div>
    </form>
  );
}

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const id = useId();
  const text = "text-ui font-medium text-fg2 sm:pt-2";
  return (
    <div role={htmlFor ? undefined : "group"} aria-labelledby={htmlFor ? undefined : id} className="grid min-w-0 gap-2.5 border-t border-edge py-4 sm:grid-cols-[88px_minmax(0,1fr)] sm:gap-4">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={text}>
          {label}
        </label>
      ) : (
        <div id={id} className={text}>
          {label}
        </div>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ escolha da IA */

function AiPicker({
  draft,
  set,
  status,
  open,
  setOpen,
  error,
  clearError,
  modelRef,
}: {
  draft: VideoDraft;
  set: (p: Partial<VideoDraft>) => void;
  status?: AiStatus | null;
  open: boolean;
  setOpen: (o: boolean) => void;
  error?: string;
  clearError: () => void;
  modelRef: React.RefObject<HTMLInputElement | null>;
}) {
  const name = useId();
  // sem nenhum sinal do agente não dá para saber o que está instalado: nada fica desligado
  const known = Boolean(status?.engines.length);
  const installed = (e: EngineId) => !known || Boolean(status?.engines.includes(e));
  const choice = draft.ai === "custom" ? null : aiOf(draft.ai);
  const engine: EngineId | null = draft.ai === "custom" ? draft.customEngine : (choice?.engine ?? null);
  const hasModel = draft.ai === "custom" || Boolean(choice?.model);

  const current =
    draft.ai === ""
      ? { icon: "sparkles" as IconName, title: "Automático", desc: `Usa a IA padrão do painel: ${autoAiLabel(status)}.` }
      : draft.ai === "custom"
        ? { icon: ENGINE_ICON[draft.customEngine], title: draft.customModel.trim() || "Outro modelo", desc: `${ENGINES[draft.customEngine].name}, modelo digitado por você.` }
        : { icon: ENGINE_ICON[choice?.engine ?? "claude"], title: choice?.name ?? "Automático", desc: choice?.desc ?? "" };

  const pick = (ai: string) => {
    set({ ai });
    if (ai !== "custom") setOpen(false);
    else requestAnimationFrame(() => modelRef.current?.focus());
  };

  const option = (value: string, title: string, desc: string, icon: IconName, off = false, reason?: string) => {
    const on = draft.ai === value;
    return (
      <label
        key={value}
        title={off ? reason : undefined}
        className={cx(
          // relative: o rádio escondido (sr-only, absoluto) fica preso aqui e não escapa da rolagem do diálogo
          "relative flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 transition-colors duration-150 sm:min-h-10",
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-fg",
          off ? "cursor-not-allowed opacity-45" : "cursor-pointer",
          on ? "bg-s3" : !off && "hover:bg-edge",
        )}
      >
        <input type="radio" name={name} value={value} checked={on} disabled={off} onChange={() => pick(value)} className="sr-only" />
        <Icon name={icon} className={on ? "text-fg" : "text-fg3"} />
        <span className="min-w-0 flex-1">
          <span className="block text-ui font-medium text-fg">{title}</span>
          <span className="block text-cap text-fg3">{desc}</span>
        </span>
        <Icon name="check" className={on ? "text-fg" : "invisible"} />
      </label>
    );
  };

  const group = (id: EngineId) => {
    const ok = installed(id);
    const reason = `O ${ENGINES[id].name} não está instalado no computador do agente.`;
    return (
      <div key={id} className="grid">
        <div className="flex items-center gap-2 px-2.5 pt-3 pb-1">
          <span className="text-cap text-fg3">{ENGINES[id].name}</span>
          {!ok && <Badge tone="warn">não instalado</Badge>}
        </div>
        {AI_CHOICES.filter((c) => c.engine === id).map((c) => option(c.id, c.model ? c.short : "Modelo padrão", c.desc, ENGINE_ICON[id], !ok, reason))}
        {!ok && <p className="px-2.5 pb-1 text-cap text-fg3">Instale e entre no {ENGINES[id].short} no computador do agente para usar.</p>}
      </div>
    );
  };

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-8 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2 max-sm:size-9">
          <Icon name={current.icon} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui font-medium text-fg">{current.title}</div>
          <div className="truncate text-cap text-fg3">{current.desc}</div>
        </div>
        <Button type="button" size="sm" variant="ghost" aria-expanded={open} iconRight={open ? "chevron-up" : "chevron-down"} onClick={() => setOpen(!open)} className="sm:-mr-2">
          {open ? "Fechar" : "Trocar"}
        </Button>
      </div>

      {open && (
        <div role="radiogroup" aria-label="IA que escreve o vídeo" className="grid rounded-lg border border-edge2 bg-bg/50 p-1">
          {option("", "Automático", `Usa a IA padrão do painel: ${autoAiLabel(status)}.`, "sparkles")}
          {group("claude")}
          {group("codex")}
          <div className="mt-1 border-t border-edge pt-1">{option("custom", "Outro modelo", "Digite o nome de um modelo da sua conta.", "terminal")}</div>
          {draft.ai === "custom" && (
            <div className="grid gap-3 px-2.5 pt-1 pb-2.5">
              <Segmented
                size="sm"
                label="Programa do modelo"
                value={draft.customEngine}
                onChange={(customEngine) => set({ customEngine })}
                className="justify-self-start max-sm:grid max-sm:w-full"
                options={(Object.keys(ENGINES) as EngineId[]).map((e) => ({ value: e, label: ENGINES[e].name, disabled: !installed(e), title: installed(e) ? undefined : "Não instalado no agente" }))}
              />
              <Field label="Nome do modelo" hint="Como o programa chama o modelo, sem espaços. Precisa existir na sua conta." error={error}>
                <Input
                  ref={modelRef}
                  mono
                  value={draft.customModel}
                  onChange={(e) => {
                    set({ customModel: e.target.value });
                    if (error) clearError();
                  }}
                  placeholder={draft.customEngine === "claude" ? "claude-opus-5-5" : "nome-do-modelo"}
                  maxLength={60}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={error ? true : undefined}
                />
              </Field>
            </div>
          )}
        </div>
      )}

      {engine && known && !installed(engine) && (
        <Notice tone="warn">O {ENGINES[engine].name} não está instalado no agente. As etapas rodam no programa instalado, com o modelo padrão dele.</Notice>
      )}
      {hasModel && status?.online && status.outdated && (
        <Notice tone="warn">O agente está desatualizado: etapas com modelo escolhido esperam na fila até ele se atualizar. Reinicie o Viral3D para atualizar.</Notice>
      )}
    </div>
  );
}
