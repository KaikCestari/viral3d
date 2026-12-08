"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CopyButton, toast } from "@/components/panel/client";
import { Input, Segmented, Select } from "@/components/panel/form";
import { Icon, type IconName } from "@/components/panel/icons";
import { Badge, Button, Card, EmptyState, StatusPill, cx } from "@/components/panel/ui";
import { AI_CHOICES, AI_CUSTOM_MODEL, ENGINES, SKILLS, aiOf, type AiChoice, type EngineId } from "@/lib/content";
import { setDefaultAi } from "../actions";
import { eventsAfter } from "./events";

/* ------------------------------------------------------------------ IA padrão */

const AUTO = "";
const CUSTOM = "custom";

/**
 * Escolha da IA padrão do painel (setDefaultAi). Cada opção do catálogo com a dica; programas que não estão
 * instalados ficam desligados com o motivo; "Outro modelo" aceita um nome digitado.
 */
export function DefaultAiPicker({ value, engines, reported, current }: { value: string | null; engines: EngineId[]; reported: boolean; current: string | null }) {
  const saved = aiOf(value);
  const [selected, setSelected] = useState<string>(saved ? (saved.custom ? CUSTOM : saved.id) : AUTO);
  const [customEngine, setCustomEngine] = useState<EngineId>(saved?.custom ? saved.engine : (engines[0] ?? "claude"));
  const [customModel, setCustomModel] = useState(saved?.custom ? (saved.model ?? "") : "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  // programa instalado? Sem informação do agente, deixa escolher (ele confere ao pegar a tarefa)
  const installed = (e: EngineId) => !reported || !engines.length || engines.includes(e);
  const currentName = current && current in ENGINES ? ENGINES[current as EngineId].name : null;
  const target = selected === CUSTOM ? `${customEngine}:${customModel.trim()}` : selected;
  const dirty = target !== (saved?.id ?? AUTO);

  function save() {
    setError("");
    if (selected === CUSTOM && !AI_CUSTOM_MODEL.test(customModel.trim())) {
      setError(customModel.trim() ? "Use só letras, números, ponto, hífen, sublinhado e colchetes (até 60)." : "Digite o nome do modelo.");
      return;
    }
    const choice = target ? aiOf(target) : null;
    if (target && !choice) {
      setError("Esse modelo não é aceito.");
      return;
    }
    start(async () => {
      const form = new FormData();
      form.set("ai", target);
      try {
        const r = await setDefaultAi(form);
        if (!r.ok) {
          setError(r.error ?? "Não consegui salvar. Tente de novo.");
          return;
        }
        toast(choice ? `IA padrão: ${choice.name}` : "IA padrão: automático", { tone: "ok" });
      } catch {
        setError("Não consegui salvar. Confira se o Viral3D está aberto e tente de novo.");
      }
    });
  }

  const groups: { engine: EngineId; choices: AiChoice[] }[] = (Object.keys(ENGINES) as EngineId[]).map((engine) => ({
    engine,
    choices: AI_CHOICES.filter((c) => c.engine === engine),
  }));

  return (
    <Card pad="none">
      <div role="radiogroup" aria-label="IA padrão" className="grid">
        <Option
          checked={selected === AUTO}
          onSelect={() => setSelected(AUTO)}
          title="Automático"
          desc={currentName ? `Usa o programa em uso, com o modelo padrão dele. Hoje: ${currentName}.` : "Usa o programa em uso, com o modelo padrão dele."}
          inUse={!saved}
        />
        {groups.map((g) => (
          <div key={g.engine} className="grid border-t border-edge">
            <div className="flex items-center gap-2 px-4 pt-3 pb-1 text-cap text-fg3">
              <Icon name={g.engine} size={14} />
              {ENGINES[g.engine].name}
              {!installed(g.engine) && <span className="text-fg3">· não está instalado neste computador</span>}
            </div>
            {g.choices.map((c) => (
              <Option
                key={c.id}
                checked={selected === c.id}
                onSelect={() => setSelected(c.id)}
                title={c.model ? c.short : "Modelo padrão"}
                desc={c.desc}
                disabled={!installed(c.engine)}
                inUse={saved?.id === c.id}
              />
            ))}
          </div>
        ))}
        <div className="border-t border-edge">
          <Option
            checked={selected === CUSTOM}
            onSelect={() => setSelected(CUSTOM)}
            title="Outro modelo"
            desc="Digite o nome de um modelo que a sua conta aceita."
            inUse={Boolean(saved?.custom)}
          />
          {selected === CUSTOM && (
            <div className="grid gap-3 bg-[rgb(244_244_245/0.04)] px-4 pb-4 pl-11 sm:grid-cols-[180px_minmax(0,1fr)]">
              <Select aria-label="Programa" value={customEngine} onChange={(e) => setCustomEngine(e.target.value as EngineId)}>
                {(Object.keys(ENGINES) as EngineId[]).map((e) => (
                  <option key={e} value={e} disabled={!installed(e)}>
                    {ENGINES[e].name}
                    {installed(e) ? "" : " (não instalado)"}
                  </option>
                ))}
              </Select>
              <Input
                mono
                aria-label="Nome do modelo"
                aria-invalid={Boolean(error) || undefined}
                value={customModel}
                onChange={(e) => {
                  setCustomModel(e.target.value);
                  setError("");
                }}
                placeholder={customEngine === "claude" ? "claude-opus-5-5" : "gpt-5-codex"}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={60}
              />
              {error && <ErrorLine text={error} className="sm:col-span-2" />}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge px-4 py-3">
        <p className="min-w-0 flex-1 basis-60 text-cap text-fg3">Vale para as tarefas que ainda não começaram, inclusive as que estão na fila.</p>
        <Button variant={dirty ? "primary" : "secondary"} onClick={save} disabled={!dirty} loading={pending} className="max-sm:w-full">
          {pending ? "Salvando…" : "Salvar IA padrão"}
        </Button>
        {error && selected !== CUSTOM && <ErrorLine text={error} className="w-full" />}
      </div>
    </Card>
  );
}

function ErrorLine({ text, className }: { text: string; className?: string }) {
  return (
    <p role="alert" className={cx("flex items-center gap-1.5 text-cap text-danger", className)}>
      <Icon name="alert" size={12} className="flex-none" />
      {text}
    </p>
  );
}

function Option({ checked, onSelect, title, desc, disabled = false, inUse = false }: { checked: boolean; onSelect: () => void; title: string; desc: string; disabled?: boolean; inUse?: boolean }) {
  return (
    <label
      className={cx(
        "flex min-h-12 items-start gap-3 px-4 py-2.5 transition-colors",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[rgb(244_244_245/0.03)]",
        checked && "bg-[rgb(244_244_245/0.04)]",
      )}
    >
      <input
        type="radio"
        name="ai-padrao"
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
        className="mt-0.5 size-4 flex-none cursor-[inherit] appearance-none rounded-full border border-edge3 bg-transparent transition checked:border-fg checked:bg-fg checked:shadow-[inset_0_0_0_3.5px_var(--color-s1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
      />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-body font-medium text-fg">{title}</span>
          {inUse && <Badge tone="ok">Em uso</Badge>}
        </span>
        <span className="block text-ui text-fg2">{desc}</span>
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ comando para outro computador */

export function RemoteCommand({ secret }: { secret: string }) {
  // o endereço só é lido no clique, já no navegador
  const [origin, setOrigin] = useState<string | null>(null);
  const code = origin ? `curl -fsSL ${origin}/agent.mjs -o viral3d.mjs\nnode viral3d.mjs connect --url ${origin} --token ${secret}` : "";
  return (
    <details className="group ui-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl px-4 py-3 text-body font-medium text-fg [&::-webkit-details-marker]:hidden">
        <Icon name="terminal" className="text-fg2" />
        <span className="flex-1">Usar a IA de outro computador</span>
        <Icon name="chevron-down" className="text-fg3 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-3 px-4 pb-4">
        <p className="text-ui text-fg2">
          Se o Viral3D roda num servidor, deixe o agente de lá desligado (<code className="ui-num rounded bg-s3 px-1 py-px text-cap text-fg">VIRAL3D_AGENT=off</code>) e
          rode este comando no computador que tem o Claude Code ou o Codex. Ele fica em segundo plano e volta sozinho ao ligar.
        </p>
        <p className="flex items-start gap-2 text-cap text-caution">
          <Icon name="lock" size={14} className="mt-px" />
          A chave dá acesso à fila: não compartilhe.
        </p>
        {origin ? (
          <div className="relative rounded-lg border border-edge bg-bg">
            <pre className="ui-num overflow-x-auto p-3 pr-12 text-cap leading-5 whitespace-pre-wrap break-all text-fg">{code}</pre>
            <div className="absolute top-1.5 right-1.5">
              <CopyButton text={code} iconOnly variant="ghost" label="Copiar comando" />
            </div>
          </div>
        ) : (
          <Button size="sm" icon="eye" className="justify-self-start" onClick={() => setOrigin(window.location.origin)}>
            Mostrar comando
          </Button>
        )}
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ atividade ao vivo */

export type AgentEvent = { id: number; skill: string | null; level: string; message: string; created_at: string };

const LEVEL: Record<string, { icon: IconName; cls: string; label: string }> = {
  ok: { icon: "check", cls: "text-ok", label: "concluído" },
  warn: { icon: "alert", cls: "text-caution", label: "aviso" },
  error: { icon: "x-circle", cls: "text-danger", label: "erro" },
  info: { icon: "circle-dot", cls: "text-fg3", label: "informação" },
};
const SKILL_NAME: Record<string, string> = Object.fromEntries(SKILLS.map((s) => [s.slug, s.name]));

// no servidor e na hidratação o horário sai em Brasília (igual dos dois lados); depois, no fuso do aparelho
const noop = () => () => {};
const useMounted = () => useSyncExternalStore(noop, () => true, () => false);

function dayKey(iso: string, tz?: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: tz });
}

export function LiveConsole({ initial }: { initial: AgentEvent[] }) {
  const [events, setEvents] = useState(initial);
  const [live, setLive] = useState<"connecting" | "live" | "lost">("connecting");
  const [filter, setFilter] = useState<"all" | "problems">("all");
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // a pessoa está no fim da lista: acompanha o que chega
  const last = useRef(initial.at(-1)?.id ?? 0);
  const router = useRouter();
  const mounted = useMounted();
  const [now] = useState(() => Date.now()); // referência para "Hoje" e "Ontem"
  const tz = mounted ? undefined : "America/Sao_Paulo";

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const fresh = await eventsAfter(last.current);
        if (stop) return;
        setLive("live");
        if (fresh.length) {
          last.current = fresh.at(-1)!.id;
          setEvents((e) => [...e, ...fresh].slice(-200));
          router.refresh();
        }
      } catch {
        if (!stop) setLive("lost");
      }
      if (!stop) timer = setTimeout(tick, 3000);
    };
    timer = setTimeout(tick, 600);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [router]);

  const shown = useMemo(() => (filter === "all" ? events : events.filter((e) => e.level === "warn" || e.level === "error")), [events, filter]);

  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [shown]);

  const today = dayKey(new Date(now).toISOString(), tz);
  const yesterday = dayKey(new Date(now - 86400e3).toISOString(), tz);
  const dayLabel = (iso: string) => {
    const k = dayKey(iso, tz);
    if (k === today) return "Hoje";
    if (k === yesterday) return "Ontem";
    return new Date(iso).toLocaleDateString("pt-BR", { timeZone: tz, day: "numeric", month: "long" });
  };

  return (
    <Card pad="none" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-2.5">
        {live === "live" ? (
          <StatusPill tone="ok">Ao vivo</StatusPill>
        ) : live === "lost" ? (
          <StatusPill tone="warn" title="O painel não respondeu; tentando de novo">Reconectando</StatusPill>
        ) : (
          <StatusPill>Conectando</StatusPill>
        )}
        <Segmented
          size="sm"
          label="Mostrar"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Tudo" },
            { value: "problems", label: "Avisos e erros" },
          ]}
        />
      </div>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
        className="h-[360px] overflow-y-auto overscroll-contain bg-bg/40 pb-1 sm:h-[400px]"
        role="log"
        aria-live="polite"
        aria-label="Atividade do agente"
      >
        {shown.length === 0 ? (
          <EmptyState boxed={false} icon="terminal" title={filter === "all" ? "Nada por aqui ainda" : "Nenhum aviso ou erro"} className="h-full justify-center">
            {filter === "all" ? "Crie um vídeo e rode uma etapa: o que o agente fizer aparece aqui." : "Quando algo der errado, aparece aqui."}
          </EmptyState>
        ) : (
          shown.map((e, i) => {
            const lv = LEVEL[e.level] ?? LEVEL.info;
            const newDay = i === 0 || dayKey(shown[i - 1].created_at, tz) !== dayKey(e.created_at, tz);
            return (
              <Fragment key={e.id}>
                {newDay && (
                  <div className="sticky top-0 z-[1] flex items-center gap-3 bg-s1/95 px-4 py-1.5 text-cap text-fg3 backdrop-blur-sm">
                    {dayLabel(e.created_at)}
                    <span className="h-px flex-1 bg-edge" />
                  </div>
                )}
                <div className={cx("grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-4 py-1.5 sm:grid-cols-[64px_auto_minmax(0,1fr)]", e.level === "error" && "bg-danger/[.05]")}>
                  <time dateTime={e.created_at} className="ui-num pt-px text-cap leading-[18px] text-fg3 max-sm:col-span-2">
                    {new Date(e.created_at).toLocaleTimeString("pt-BR", { timeZone: tz })}
                  </time>
                  <Icon name={lv.icon} size={14} label={lv.label} className={cx("mt-0.5", lv.cls)} />
                  <p className="text-ui break-words text-fg">
                    {e.skill && <span className="mr-2 font-medium text-fg2">{SKILL_NAME[e.skill] ?? e.skill}</span>}
                    <span className={e.level === "error" ? "text-danger" : e.level === "warn" ? "text-caution" : undefined}>{e.message}</span>
                  </p>
                </div>
              </Fragment>
            );
          })
        )}
      </div>
    </Card>
  );
}

