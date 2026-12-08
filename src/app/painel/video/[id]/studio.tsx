"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { CopyButton, Dialog, Menu, MenuItem, MenuLabel, MenuSeparator, toast } from "@/components/panel/client";
import { Field, Input, Segmented, Switch, Textarea } from "@/components/panel/form";
import { ENGINE_ICON, Icon, SKILL_ICON, type IconName } from "@/components/panel/icons";
import { StepMark, StepPill, stepStateOf, type StepState } from "@/components/panel/steps";
import { Badge, Button, EmptyState, LinkButton, Notice, ProgressBar, Spinner, StatusPill, cx } from "@/components/panel/ui";
import { AI_CHOICES, AI_CUSTOM_MODEL, ENGINES, SKILLS, aiOf, engineOf, formatOf, type EngineId, type Skill, type SkillSlug } from "@/lib/content";
import type { AiStatus, JobProgress, StepRow, StudioData } from "@/lib/panel-types";
import { LEGACY_SCENES_ERROR, isLegacyScenes } from "@/lib/scene-graph";
import { VOICES } from "@/lib/voices";
import { approveStep, chooseHook, editStep, runSkillAction, setAutopilot, setVideoAi } from "./actions";

/*
 * Estúdio de um vídeo (/painel/video/[id]).
 * - VideoControls: a IA deste vídeo e o "sem perguntas", no topo da página (ao lado do título).
 * - Studio: trilha de etapas (coluna no computador, fileira rolável no celular), o painel da etapa escolhida
 *   e o vídeo final (coluna grudada no computador; primeiro bloco no celular).
 * Tudo vem do servidor em `data` (studioData): resultados, fila com andamento, falhas e links de mídia.
 * Enquanto algo roda, a tela se atualiza sozinha (router.refresh a cada 4 s, só com a aba visível).
 */

/* ------------------------------------------------------------------ leitura defensiva dos resultados */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** "m:ss" a partir de segundos. */
function clock(s: number) {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}
/** "m:ss.d" (tempo de palavra e de cena). */
function stamp(s: number) {
  const m = Math.floor(Math.max(0, s) / 60);
  const rest = Math.max(0, s) - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, "0")}`;
}
/** Segundos a partir de um número ou de "m:ss". */
function seconds(v: unknown): number | null {
  const n = num(v);
  if (n !== null) return n;
  const m = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(str(v).trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
const isHttp = (url: string) => /^https?:\/\//i.test(url);
const cenas = (n: number) => (n === 1 ? "1 cena" : `${n} cenas`);

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
const slugify = (text: string) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "video";

/* ------------------------------------------------------------------ relógio (sem Date.now na renderização) */

let nowValue = 0;
let nowTimer: ReturnType<typeof setInterval> | undefined;
const nowSubs = new Set<() => void>();
function subscribeNow(cb: () => void) {
  nowSubs.add(cb);
  if (!nowTimer) {
    nowValue = Date.now();
    nowTimer = setInterval(() => {
      nowValue = Date.now();
      nowSubs.forEach((f) => f());
    }, 1000);
  }
  return () => {
    nowSubs.delete(cb);
    if (!nowSubs.size && nowTimer) {
      clearInterval(nowTimer);
      nowTimer = undefined;
      nowValue = 0;
    }
  };
}
/** Hora atual, atualizada a cada segundo. null no servidor e no primeiro desenho (evita diferença na hidratação). */
const useNow = () => useSyncExternalStore(subscribeNow, () => nowValue || null, () => null);

function ago(iso: string | null | undefined, now: number | null) {
  if (!iso || now === null) return "";
  const d = (now - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(d)) return "";
  if (d < 45) return "agora";
  if (d < 3600) return `há ${Math.max(1, Math.round(d / 60))} min`;
  if (d < 86400) return `há ${Math.round(d / 3600)} h`;
  const days = Math.round(d / 86400);
  return days === 1 ? "ontem" : `há ${days} dias`;
}

function Ago({ iso, prefix = "" }: { iso: string | null | undefined; prefix?: string }) {
  const now = useNow();
  const text = ago(iso, now);
  return text ? <span>{prefix}{text}</span> : null;
}

/** Tempo desde que a etapa começou ("1:24"). */
function Elapsed({ since }: { since: string | null }) {
  const now = useNow();
  if (!since || now === null) return null;
  const s = (now - new Date(since).getTime()) / 1000;
  return Number.isFinite(s) ? <span className="ui-num">{clock(s)}</span> : null;
}

/* ------------------------------------------------------------------ nomes e rótulos */

const RAIL_LABEL: Record<StepState, string> = {
  approved: "Aprovada",
  done: "Revisar",
  running: "Rodando",
  queued: "Na fila",
  failed: "Falhou",
  ready: "Pronta para rodar",
  waiting: "Bloqueada",
  skipped: "Não se aplica",
  soon: "Em breve",
};

/** Etapas escritas pela IA (as outras são voz, transcrição e render, que rodam com ferramentas locais). */
const TEXT_SKILLS: SkillSlug[] = ["pesquisa", "ganchos", "roteiro", "storyboard", "legenda", "cenas"];
const LOCAL_RUNNER: Partial<Record<SkillSlug, { name: string; icon: IconName }>> = {
  narracao: { name: "a voz neural", icon: "waveform" },
  sincronia: { name: "o Whisper", icon: "captions" },
  animacao: { name: "o renderizador", icon: "film" },
};
const TOOL_SHORT: Record<string, string> = { claude: "Claude", codex: "ChatGPT", api: "API", piper: "Voz neural", whisper: "Whisper", remotion: "Remotion" };

/** "claude-sonnet-5-5" → "Sonnet 5.5". */
function prettyModel(id: string) {
  const m = /^claude-([a-z]+)-(\d+)-(\d+)/.exec(id);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}.${m[3]}` : id;
}
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Quem fez a etapa: nome longo, curto (para a trilha), modelo real e ícone. */
function madeBy(row: StepRow | undefined) {
  if (!row) return null;
  const choice = aiOf(row.ai);
  const engine = row.engine ?? choice?.engine ?? null;
  const tool = engineOf(engine);
  if (!choice && !tool && !row.model_used) return null;
  const model = row.model_used && choice?.api !== row.model_used ? row.model_used : null;
  const long = choice?.name ?? (tool ? cap(tool.name) : row.model_used ? prettyModel(row.model_used) : "IA");
  const short = choice?.model ? choice.short : row.model_used ? prettyModel(row.model_used) : (TOOL_SHORT[engine ?? ""] ?? choice?.short ?? long);
  return { long, short, model, icon: ENGINE_ICON[engine ?? ""] ?? ("sparkles" as IconName) };
}

/** Nome do que o "Automático" usa agora: a IA padrão do painel, ou o programa em uso. */
function autoName(status: AiStatus) {
  const def = aiOf(status.ai_default);
  if (def) return def.name;
  return status.engine && status.engine in ENGINES ? ENGINES[status.engine as EngineId].name : "o padrão do painel";
}

const skillOf = (slug: string) => SKILLS.find((s) => s.slug === slug);
function stepName(slug: SkillSlug, format: string) {
  if (slug === "animacao") return formatOf(format).render === "3d" ? "Animação 3D" : "Animação 2D";
  return skillOf(slug)?.name ?? slug;
}

/* ================================================================== controles do topo */

/** IA deste vídeo e "sem perguntas". Fica nas ações do PageHeader. */
export function VideoControls({ videoId, ai, autopilot, status }: { videoId: string; ai: string | null; autopilot: boolean; status: AiStatus }) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
      <AiMenu videoId={videoId} ai={ai} status={status} />
      <AutopilotSwitch videoId={videoId} on={autopilot} />
    </div>
  );
}

function AiMenu({ videoId, ai, status }: { videoId: string; ai: string | null; status: AiStatus }) {
  const [pending, start] = useTransition();
  const [typing, setTyping] = useState(false);
  const current = aiOf(ai);
  const installed = (e: EngineId) => !status.engines.length || status.engines.includes(e);
  const check = <Icon name="check" size={14} className="text-fg" />;

  function choose(id: string | null) {
    if ((id || null) === (current?.id ?? null)) return;
    start(async () => {
      const r = await setVideoAi(videoId, id);
      if (!r.ok) {
        toast(r.error, { tone: "error" });
        return;
      }
      toast(`IA do vídeo: ${aiOf(id)?.name ?? "automático"}. Vale para as etapas que ainda não começaram.`, { tone: "ok" });
    });
  }

  return (
    <>
      <Menu
        label="IA deste vídeo"
        align="end"
        className="min-w-0 flex-1 sm:flex-none"
        trigger={{
          text: (
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="text-fg3">IA</span>
              <span className="min-w-0 truncate sm:max-w-[160px]">{pending ? "Trocando…" : current ? current.short : "Automático"}</span>
            </span>
          ),
          icon: pending ? "loader" : current ? ENGINE_ICON[current.engine] : "sparkles",
          variant: "secondary",
          size: "md",
        }}
      >
        <MenuLabel>IA que escreve as etapas de texto deste vídeo</MenuLabel>
        <MenuItem icon="sparkles" onSelect={() => choose(null)} hint={!current ? check : undefined}>
          Automático <span className="text-fg3">({autoName(status)})</span>
        </MenuItem>
        {(Object.keys(ENGINES) as EngineId[]).map((engine) => (
          <div key={engine} role="none">
            <MenuSeparator />
            <MenuLabel>
              {ENGINES[engine].name}
              {!installed(engine) && " · não instalado"}
            </MenuLabel>
            {AI_CHOICES.filter((c) => c.engine === engine).map((c) => (
              <MenuItem key={c.id} icon={ENGINE_ICON[engine]} disabled={!installed(engine)} onSelect={() => choose(c.id)} hint={current?.id === c.id ? check : undefined}>
                {c.model ? c.short : "Modelo padrão do programa"}
              </MenuItem>
            ))}
            {current?.custom && current.engine === engine && (
              <MenuItem icon={ENGINE_ICON[engine]} onSelect={() => setTyping(true)} hint={check}>
                <span className="ui-num">{current.model}</span>
              </MenuItem>
            )}
          </div>
        ))}
        <MenuSeparator />
        <MenuItem icon="edit" onSelect={() => setTyping(true)}>
          Digitar outro modelo…
        </MenuItem>
      </Menu>
      {typing && <CustomModelDialog videoId={videoId} initial={current} status={status} onClose={() => setTyping(false)} />}
    </>
  );
}

/** Modelo digitado à mão: "claude:<modelo>" ou "codex:<modelo>". */
function CustomModelDialog({ videoId, initial, status, onClose }: { videoId: string; initial: ReturnType<typeof aiOf>; status: AiStatus; onClose: () => void }) {
  const formId = useId();
  const firstInstalled = (Object.keys(ENGINES) as EngineId[]).find((e) => !status.engines.length || status.engines.includes(e)) ?? "claude";
  const [engine, setEngine] = useState<EngineId>(initial?.engine ?? firstInstalled);
  const [model, setModel] = useState(initial?.custom ? (initial.model ?? "") : "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function save() {
    const m = model.trim();
    if (!AI_CUSTOM_MODEL.test(m)) {
      setError("Use só letras, números, ponto, hífen, sublinhado e colchetes, sem espaços (até 60 caracteres).");
      return;
    }
    setError("");
    start(async () => {
      const r = await setVideoAi(videoId, `${engine}:${m}`);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast(`IA do vídeo: ${ENGINES[engine].name} com ${m}. Vale para as etapas que ainda não começaram.`, { tone: "ok" });
      onClose();
    });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Outro modelo"
      description="Para usar um modelo que não está na lista. Ele precisa existir na sua conta."
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={pending}>
            {pending ? "Salvando…" : "Usar este modelo"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Programa" group>
          <Segmented
            value={engine}
            onChange={setEngine}
            options={(Object.keys(ENGINES) as EngineId[]).map((e) => ({
              value: e,
              label: ENGINES[e].short,
              icon: ENGINE_ICON[e],
              disabled: status.engines.length > 0 && !status.engines.includes(e),
              title: status.engines.length > 0 && !status.engines.includes(e) ? "Não instalado no computador do agente" : undefined,
            }))}
          />
        </Field>
        <Field label="Nome do modelo" hint={engine === "claude" ? "Como o Claude Code aceita em --model. Ex.: claude-opus-5-5" : "Como o Codex aceita em -m."} error={error || undefined}>
          <Input
            mono
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={engine === "claude" ? "claude-opus-5-5" : "nome-do-modelo"}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            autoFocus
          />
        </Field>
      </form>
    </Dialog>
  );
}

function AutopilotSwitch({ videoId, on }: { videoId: string; on: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [pending, start] = useTransition();
  return (
    <Switch
      label="Sem perguntas"
      checked={value}
      disabled={pending}
      title="Roda as etapas uma atrás da outra e aprova cada uma sozinho"
      className="h-9 flex-none gap-3 rounded-lg border border-edge2 bg-s2 pr-2.5 pl-3"
      onChange={(e) => {
        const next = e.target.checked;
        start(async () => {
          setValue(next);
          const r = await setAutopilot(videoId, next);
          if (!r.ok) toast(r.error, { tone: "error" });
          else toast(next ? "Sem perguntas ligado: as etapas rodam sozinhas e já entram aprovadas." : "Sem perguntas desligado: você roda e aprova cada etapa.", { tone: "ok" });
        });
      }}
    />
  );
}

/* ================================================================== estúdio */

type Draft =
  | { skill: "ganchos"; hooks: { text: string; why: string }[]; chosen: number }
  | { skill: "roteiro"; duration: number; scenes: { start: string; narration: string }[] }
  | { skill: "storyboard"; scenes: { n: number; visual: string; camera: string; text: string }[] }
  | { skill: "legenda"; caption: string; hashtags: string; mood: string };

function toDraft(skill: SkillSlug, output: unknown): Draft | null {
  const o = obj(output);
  if (skill === "ganchos") return { skill, hooks: arr(o.hooks).map((h) => ({ text: str(obj(h).text), why: str(obj(h).why) })), chosen: num(o.chosen) ?? 0 };
  if (skill === "roteiro") return { skill, duration: num(o.duration_seconds) ?? 0, scenes: arr(o.scenes).map((s) => ({ start: str(obj(s).start), narration: str(obj(s).narration) })) };
  if (skill === "storyboard")
    return { skill, scenes: arr(o.scenes).map((s, i) => ({ n: num(obj(s).n) ?? i + 1, visual: str(obj(s).visual), camera: str(obj(s).camera), text: str(obj(s).on_screen_text) })) };
  if (skill === "legenda") return { skill, caption: str(o.caption), hashtags: arr(o.hashtags).map((h) => `#${str(h).replace(/^#+/, "")}`).join(" "), mood: str(o.music_mood) };
  return null;
}

/** O resultado no formato da etapa, para editStep. Devolve uma mensagem se faltar algo. */
function fromDraft(d: Draft): { output: unknown } | { error: string } {
  if (d.skill === "ganchos") {
    const hooks = d.hooks.map((h) => ({ text: h.text.trim(), why: h.why.trim() }));
    if (!hooks.length || hooks.some((h) => !h.text)) return { error: "Cada gancho precisa de um texto." };
    return { output: { hooks, chosen: d.chosen } };
  }
  if (d.skill === "roteiro") {
    const scenes = d.scenes.map((s) => ({ start: s.start, narration: s.narration.trim() }));
    if (!scenes.length || scenes.some((s) => !s.narration)) return { error: "Nenhuma cena pode ficar sem fala." };
    return { output: { duration_seconds: d.duration, scenes } };
  }
  if (d.skill === "storyboard") {
    return { output: { scenes: d.scenes.map((s) => ({ n: s.n, visual: s.visual.trim(), camera: s.camera.trim(), on_screen_text: s.text.trim() })) } };
  }
  if (!d.caption.trim()) return { error: "A legenda não pode ficar vazia." };
  const hashtags = d.hashtags
    .split(/[\s,]+/)
    .map((h) => h.replace(/^#+/, "").trim())
    .filter(Boolean);
  return { output: { caption: d.caption.trim(), hashtags, music_mood: d.mood.trim() } };
}

/** Etapa que abre sozinha: a que roda, a que falhou, a que espera revisão, a próxima, ou o vídeo pronto. */
function autoPick(states: Record<SkillSlug, StepState>, data: StudioData): SkillSlug {
  const first = (want: StepState) => SKILLS.find((s) => states[s.slug] === want)?.slug;
  return (
    first("running") ??
    first("queued") ??
    first("failed") ??
    (data.video.autopilot ? undefined : first("done")) ??
    data.next ??
    (data.pronto ? "animacao" : undefined) ??
    first("ready") ??
    "pesquisa"
  );
}

export function Studio({ data, status, editable }: { data: StudioData; status: AiStatus; editable: SkillSlug[] }) {
  const router = useRouter();
  const videoId = data.video.id;
  const rows = new Map(data.steps.map((s) => [s.skill, s]));
  // direção de cena do motor antigo num vídeo ainda sem render: não conta como feita (é a etapa a refazer, e a
  // animação espera por ela), igual ao "próxima etapa" do servidor
  const legacyPending = !data.pronto && isLegacyScenes(rows.get("cenas")?.output);
  const counts = (s: { skill: string }) => !(legacyPending && s.skill === "cenas");
  const source = { done: data.steps.filter(counts).map((s) => s.skill), approved: data.steps.filter((s) => s.approved && counts(s)).map((s) => s.skill), jobs: data.jobs, failed: data.failed, skipped: data.skipped };
  const states = Object.fromEntries(SKILLS.map((s) => [s.slug, stepStateOf(source, s)])) as Record<SkillSlug, StepState>;
  const jobOf = (slug: SkillSlug) => data.jobs.find((j) => j.skill === slug);

  const [picked, setPicked] = useState<SkillSlug | null>(null);
  const selected = picked ?? autoPick(states, data);
  const [errors, setErrors] = useState<Partial<Record<SkillSlug, { text: string; computer: boolean }>>>({});
  const [stale, setStale] = useState<Partial<Record<SkillSlug, SkillSlug>>>({});
  const [saved, setSaved] = useState<{ skill: SkillSlug; stale: SkillSlug[] } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editError, setEditError] = useState("");
  const [acting, setActing] = useState<SkillSlug | null>(null);
  const [running, startRun] = useTransition();
  const [approving, startApprove] = useTransition();
  const [saving, startSave] = useTransition();

  // acompanha a fila: com algo rodando (ou o modo automático pronto para seguir), atualiza a cada 4 s
  const live = data.jobs.length > 0 || running || (data.video.autopilot && data.next !== null && status.online);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 4000);
    return () => clearInterval(t);
  }, [live, router]);

  // tela escondida pela navegação (o Next guarda a página): para o vídeo e o áudio
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => root?.querySelectorAll("video, audio").forEach((m) => (m as HTMLMediaElement).pause());
  }, []);

  function select(slug: SkillSlug) {
    setPicked(slug);
    if (saved && saved.skill !== slug) setSaved(null);
    // se a pessoa estava lá embaixo no resultado anterior, volta para o começo do painel da etapa
    requestAnimationFrame(() => {
      const el = document.getElementById("etapa-detalhe");
      if (el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop || "0") - 4) el.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  }

  function run(slug: SkillSlug) {
    setActing(slug);
    setErrors((e) => ({ ...e, [slug]: undefined }));
    startRun(async () => {
      const r = await runSkillAction(videoId, slug);
      if (!r.ok) {
        setErrors((e) => ({ ...e, [slug]: { text: r.error, computer: Boolean(r.needsComputer) } }));
        return;
      }
      setStale((s) => {
        const next = { ...s };
        delete next[slug];
        return next;
      });
      if (saved?.skill === slug) setSaved(null);
      startRun(() => router.refresh());
    });
  }

  function approve(slug: SkillSlug) {
    setActing(slug);
    startApprove(async () => {
      const r = await approveStep(videoId, slug);
      if (!r.ok) toast(r.error, { tone: "error" });
      else toast(`${stepName(slug, data.video.format)}: aprovada`, { tone: "ok" });
    });
  }

  function startEdit(slug: SkillSlug) {
    const d = toDraft(slug, rows.get(slug)?.output);
    if (!d) return;
    setEditError("");
    setSaved(null);
    setDraft(d);
  }

  function save() {
    if (!draft) return;
    const built = fromDraft(draft);
    if ("error" in built) {
      setEditError(built.error);
      // Leva até o primeiro campo vazio (a mensagem fica embaixo, fora da tela em textos longos).
      requestAnimationFrame(() => {
        const bad = document.querySelector<HTMLElement>('#etapa-detalhe [aria-invalid="true"]');
        bad?.focus({ preventScroll: true });
        bad?.scrollIntoView({ block: "center", behavior: "auto" });
      });
      return;
    }
    const skill = draft.skill;
    setEditError("");
    startSave(async () => {
      const r = await editStep(videoId, skill, built.output);
      if (!r.ok) {
        setEditError(r.error);
        return;
      }
      setDraft(null);
      setSaved({ skill, stale: r.stale });
      setStale((s) => {
        const next = { ...s };
        for (const x of r.stale) next[x] = skill;
        return next;
      });
      toast("Alterações salvas", { tone: "ok" });
    });
  }

  const ctx: DetailCtx = {
    data,
    status,
    rows,
    states,
    jobOf,
    editable,
    stale,
    saved,
    draft,
    setDraft,
    editError,
    error: (slug) => errors[slug],
    busy: (slug) => (running && acting === slug ? "run" : approving && acting === slug ? "approve" : saving && draft?.skill === slug ? "save" : null),
    run,
    approve,
    startEdit,
    cancelEdit: () => {
      setDraft(null);
      setEditError("");
    },
    save,
    select,
  };

  const renderJob = jobOf("animacao");
  const done = SKILLS.filter((s) => s.ready && (rows.has(s.slug) || data.skipped.includes(s.slug))).length;
  const total = SKILLS.filter((s) => s.ready).length;
  const sel = skillOf(selected)!;
  const stepWantsPrimary = ["ready", "failed"].includes(states[selected]) || (states[selected] === "done" && !data.video.autopilot) || draft?.skill === selected;
  const previewPrimary = data.pronto && !stepWantsPrimary;

  return (
    <div ref={rootRef} className="flex min-w-0 flex-col gap-4">
      {/* celular: o vídeo pronto vem primeiro */}
      {data.video_url && (
        <div className="md:hidden">
          <Preview data={data} job={renderJob} primary={previewPrimary} layout="top" />
        </div>
      )}

      {/* trilha em fileira (celular e tablet), grudada sob a barra do topo */}
      <div className="sticky z-20 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur-md max-lg:top-[calc(48px+env(safe-area-inset-top))] sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-8 lg:px-8 xl:hidden">
        <StepStrip ctx={ctx} selected={selected} done={done} total={total} />
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_240px] xl:grid-cols-[248px_minmax(0,1fr)_300px] xl:gap-6">
        <aside className="hidden xl:sticky xl:top-6 xl:block" aria-label="Etapas">
          <StepRail ctx={ctx} selected={selected} done={done} total={total} />
        </aside>

        <StepDetail key={selected} ctx={ctx} skill={sel} />

        <aside className="hidden md:sticky md:top-16 md:block lg:top-6" aria-label="Vídeo final">
          <Preview data={data} job={renderJob} primary={previewPrimary} layout="column" />
        </aside>
      </div>
    </div>
  );
}

type DetailCtx = {
  data: StudioData;
  status: AiStatus;
  rows: Map<SkillSlug, StepRow>;
  states: Record<SkillSlug, StepState>;
  jobOf: (slug: SkillSlug) => JobProgress | undefined;
  editable: SkillSlug[];
  stale: Partial<Record<SkillSlug, SkillSlug>>;
  saved: { skill: SkillSlug; stale: SkillSlug[] } | null;
  draft: Draft | null;
  setDraft: (d: Draft) => void;
  editError: string;
  error: (slug: SkillSlug) => { text: string; computer: boolean } | undefined;
  busy: (slug: SkillSlug) => "run" | "approve" | "save" | null;
  run: (slug: SkillSlug) => void;
  approve: (slug: SkillSlug) => void;
  startEdit: (slug: SkillSlug) => void;
  cancelEdit: () => void;
  save: () => void;
  select: (slug: SkillSlug) => void;
};

/* ------------------------------------------------------------------ trilha */

/** Texto curto sob o nome da etapa na trilha. */
function railSub(ctx: DetailCtx, slug: SkillSlug): { text: string; tone?: "danger" | "caution" } {
  const st = ctx.states[slug];
  if (st === "running") return { text: cap(ctx.jobOf(slug)?.note ?? "Rodando") };
  if (st === "queued") return { text: cap(ctx.jobOf(slug)?.note ?? "Na fila") };
  if (st === "failed") return { text: "Falhou", tone: "danger" };
  if ((st === "done" || st === "approved") && ctx.stale[slug]) return { text: "Refazer: usa a versão anterior", tone: "caution" };
  if (st === "done" || st === "approved") {
    const by = madeBy(ctx.rows.get(slug));
    return { text: by ? `${RAIL_LABEL[st]} · ${by.short}` : RAIL_LABEL[st] };
  }
  return { text: RAIL_LABEL[st] };
}

function StepRail({ ctx, selected, done, total }: { ctx: DetailCtx; selected: SkillSlug; done: number; total: number }) {
  return (
    <div className="ui-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-edge px-4 py-3">
        <h2 className="text-ui font-semibold text-fg">Etapas</h2>
        <span className="ui-num text-cap text-fg3" title={`${done} de ${total} etapas feitas`}>
          {done}/{total}
        </span>
      </div>
      <ol className="grid gap-0.5 p-1.5">
        {SKILLS.map((s) => {
          const st = ctx.states[s.slug];
          const job = ctx.jobOf(s.slug);
          const sub = railSub(ctx, s.slug);
          const on = s.slug === selected;
          const muted = st === "waiting" || st === "soon" || st === "skipped";
          return (
            <li key={s.slug}>
              <button
                type="button"
                onClick={() => ctx.select(s.slug)}
                aria-current={on ? "step" : undefined}
                className={cx(
                  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150",
                  on ? "bg-s3 shadow-[inset_0_0_0_1px_var(--color-edge2)]" : "hover:bg-edge",
                )}
              >
                <StepMark state={st} skill={s.slug} />
                <span className="min-w-0 flex-1">
                  <span className={cx("block truncate text-ui font-medium", muted && !on ? "text-fg3" : "text-fg")}>{stepName(s.slug, ctx.data.video.format)}</span>
                  <span className={cx("mt-0.5 block truncate text-cap", sub.tone === "danger" ? "text-danger" : sub.tone === "caution" ? "text-caution" : "text-fg3")}>{sub.text}</span>
                  {st === "running" && typeof job?.progress === "number" && <ProgressBar value={job.progress} size="sm" className="mt-1.5" label={`${s.name}: andamento`} />}
                </span>
                {st === "running" && typeof job?.progress === "number" && <span className="ui-num flex-none text-cap text-accent">{Math.round(job.progress)}%</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A mesma trilha, em fileira rolável (celular e tablet). A etapa escolhida fica sempre à vista. */
function StepStrip({ ctx, selected, done, total }: { ctx: DetailCtx; selected: SkillSlug; done: number; total: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = ref.current;
    const el = strip?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!strip || !el || !strip.offsetWidth) return;
    const left = el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.scrollTo({ left: Math.max(0, left), behavior: reduce ? "auto" : "smooth" });
  }, [selected]);

  return (
    <div className="flex items-center gap-3">
      <div ref={ref} className="relative -my-1 flex min-w-0 flex-1 snap-x gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Etapas">
        {SKILLS.map((s) => {
          const st = ctx.states[s.slug];
          const job = ctx.jobOf(s.slug);
          const on = s.slug === selected;
          const pct = st === "running" && typeof job?.progress === "number" ? Math.round(job.progress) : null;
          return (
            <button
              key={s.slug}
              type="button"
              onClick={() => ctx.select(s.slug)}
              aria-current={on ? "step" : undefined}
              aria-label={`${stepName(s.slug, ctx.data.video.format)}: ${RAIL_LABEL[st].toLowerCase()}`}
              className={cx(
                "flex h-11 flex-none cursor-pointer snap-start items-center gap-2 rounded-lg border pr-3 pl-2 text-ui font-medium transition-colors duration-150",
                on ? "border-edge3 bg-s3 text-fg" : "border-edge bg-s1 text-fg2 hover:border-edge2",
                ctx.stale[s.slug] && !on && "border-caution/40",
              )}
            >
              <StepMark state={st} skill={s.slug} title="" />
              <span className="whitespace-nowrap">{stepName(s.slug, ctx.data.video.format)}</span>
              {pct !== null && <span className="ui-num text-cap text-accent">{pct}%</span>}
            </button>
          );
        })}
      </div>
      <span className="ui-num hidden flex-none text-cap text-fg3 sm:block" title={`${done} de ${total} etapas feitas`}>
        {done}/{total}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ painel da etapa */

function StepDetail({ ctx, skill }: { ctx: DetailCtx; skill: Skill }) {
  const { data, status } = ctx;
  const slug = skill.slug;
  const st = ctx.states[slug];
  const row = ctx.rows.get(slug);
  const job = ctx.jobOf(slug);
  const by = madeBy(row);
  const editing = ctx.draft?.skill === slug ? ctx.draft : null;
  const err = ctx.error(slug);
  const busy = ctx.busy(slug);
  const autopilot = data.video.autopilot;
  const canEdit = Boolean(row) && ctx.editable.includes(slug) && st !== "running" && st !== "queued";
  const staleFrom = ctx.stale[slug];
  const name = stepName(slug, data.video.format);
  // direção de cena do motor antigo: o vídeo pronto continua valendo, mas renderizar de novo pede refazê-la
  const legacyScenes = isLegacyScenes(ctx.rows.get("cenas")?.output);
  const toScenes =
    slug === "animacao" && legacyScenes ? (
      <Button type="button" size="sm" icon={SKILL_ICON.cenas} onClick={() => ctx.select("cenas")}>
        Abrir {stepName("cenas", data.video.format)}
      </Button>
    ) : undefined;
  const idx = SKILLS.findIndex((s) => s.slug === slug);
  const prev = SKILLS[idx - 1];
  const next = SKILLS[idx + 1];

  // ações da etapa: no cabeçalho (tablet e computador) e numa barra grudada embaixo (celular)
  const actions: ReactNode = editing ? (
    <>
      <Button type="button" variant="ghost" onClick={ctx.cancelEdit} disabled={busy === "save"}>
        Cancelar
      </Button>
      <Button type="button" variant="primary" icon="check" loading={busy === "save"} onClick={ctx.save} className="max-md:flex-1">
        {busy === "save" ? "Salvando…" : "Salvar alterações"}
      </Button>
    </>
  ) : st === "ready" || st === "failed" ? (
    <Button type="button" variant="primary" icon={st === "failed" ? "redo" : "play"} loading={busy === "run"} onClick={() => ctx.run(slug)} className="max-md:flex-1">
      {busy === "run" ? "Enviando…" : st === "failed" ? "Tentar de novo" : "Rodar etapa"}
    </Button>
  ) : st === "skipped" ? (
    <Button type="button" icon="play" loading={busy === "run"} onClick={() => ctx.run(slug)} className="max-md:flex-1">
      {busy === "run" ? "Enviando…" : "Rodar mesmo assim"}
    </Button>
  ) : st === "done" || st === "approved" ? (
    <>
      {canEdit && (
        <Button type="button" variant="ghost" icon="edit" onClick={() => ctx.startEdit(slug)} className="max-md:px-2.5">
          Editar
        </Button>
      )}
      <Button type="button" variant={st === "done" && !autopilot ? "ghost" : "secondary"} icon="redo" loading={busy === "run"} onClick={() => ctx.run(slug)} className={st === "done" && !autopilot ? "max-md:px-2.5" : "max-md:flex-1"}>
        {busy === "run" ? "Enviando…" : "Refazer"}
      </Button>
      {st === "done" && !autopilot && (
        <Button type="button" variant="primary" icon="check" loading={busy === "approve"} onClick={() => ctx.approve(slug)} className="max-md:flex-1">
          Aprovar
        </Button>
      )}
    </>
  ) : null;

  const pillText = st === "running" && typeof job?.progress === "number" ? `Rodando ${Math.round(job.progress)}%` : RAIL_LABEL[st];
  // a etapa pede uma decisão agora (rodar, tentar de novo, aprovar, salvar): no celular a ação gruda embaixo
  const urgent = Boolean(editing) || st === "ready" || st === "failed" || (st === "done" && !autopilot);

  return (
    <section id="etapa-detalhe" className="ui-card min-w-0 scroll-mt-[120px] lg:scroll-mt-16 xl:scroll-mt-6" aria-labelledby={`etapa-${slug}`}>
      <header className="grid gap-1 border-b border-edge px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">
            <Icon name={SKILL_ICON[slug]} />
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 id={`etapa-${slug}`} className="text-head font-semibold tracking-[-0.01em] text-fg">
              {name}
            </h2>
            <StepPill state={st}>{pillText}</StepPill>
          </div>
          {!by && actions && !editing && <div className="ml-auto hidden flex-none items-center gap-2 md:flex">{actions}</div>}
        </div>
        <p className="text-ui text-pretty text-fg2 sm:pl-12">{skill.desc}</p>
        {by && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 sm:pl-12">
            {by && (
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-cap text-fg3">
                <span className="inline-flex items-center gap-1.5 text-fg2">
                  <Icon name={by.icon} size={14} className="text-fg3" />
                  {by.long}
                </span>
                {by.model && (
                  <span className="ui-num" title="Modelo que respondeu">
                    {by.model}
                  </span>
                )}
                {row && <Ago iso={row.updated_at} prefix="Atualizado " />}
              </div>
            )}
            {actions && !editing && <div className="ml-auto hidden flex-wrap items-center justify-end gap-2 md:flex">{actions}</div>}
          </div>
        )}
      </header>

      <div className="grid min-w-0 gap-4 px-4 py-4 sm:px-5 sm:py-5">
        {err && (
          <Notice
            tone={err.text === LEGACY_SCENES_ERROR ? "warn" : "error"}
            title="Não deu para rodar"
            action={err.computer ? <LinkButton href="/painel/computador" size="sm">Conectar computador</LinkButton> : err.text === LEGACY_SCENES_ERROR ? toScenes : undefined}
          >
            {err.text}
          </Notice>
        )}
        {st === "failed" && !editing && (
          <Notice tone="error" title="A etapa falhou na última tentativa" action={data.failed.find((f) => f.skill === slug)?.error === LEGACY_SCENES_ERROR ? toScenes : undefined}>
            {data.failed.find((f) => f.skill === slug)?.error ?? "Tente de novo."}
          </Notice>
        )}
        {slug === "cenas" && legacyScenes && row && !editing && st !== "running" && st !== "queued" && (
          <Notice
            tone="neutral"
            title="Feita no motor antigo"
            action={
              st === "done" || st === "approved" ? (
                <Button type="button" size="sm" icon="redo" loading={busy === "run"} onClick={() => ctx.run(slug)}>
                  Refazer
                </Button>
              ) : undefined
            }
          >
            {data.pronto ? "O vídeo pronto continua valendo. " : ""}Para renderizar de novo, refaça esta etapa com {aiOf(data.video.ai)?.name ?? `a IA automática (${autoName(status)})`}: o renderizador novo lê as cenas em outro formato.
          </Notice>
        )}
        {ctx.saved?.skill === slug && ctx.saved.stale.length > 0 && (
          <Notice tone="warn" title="Alterações salvas. Estas etapas usam a versão anterior:">
            <span className="mt-2 flex flex-wrap gap-1.5">
              {ctx.saved.stale.map((s) => (
                <Button key={s} type="button" size="sm" icon={SKILL_ICON[s]} onClick={() => ctx.select(s)}>
                  {stepName(s, data.video.format)}
                </Button>
              ))}
            </span>
            <span className="mt-2 block">Abra cada uma e use Refazer para que fiquem com o texto novo. Nada é refeito sozinho.</span>
          </Notice>
        )}
        {staleFrom && !editing && (st === "done" || st === "approved") && (
          <Notice
            tone="warn"
            title={`Feita com a versão anterior de ${stepName(staleFrom, data.video.format)}`}
            action={
              <Button type="button" size="sm" icon="redo" loading={busy === "run"} onClick={() => ctx.run(slug)}>
                Refazer
              </Button>
            }
          >
            Refaça para usar as alterações.
          </Notice>
        )}
        {(st === "ready" || st === "failed") && !status.online && (
          <Notice tone="warn" title="O agente está desligado" action={<LinkButton href="/painel/conectores" size="sm">Ver conectores</LinkButton>}>
            As etapas rodam no seu computador. Abra o Viral3D lá para continuar.
          </Notice>
        )}

        {editing ? (
          <Editor draft={editing} setDraft={ctx.setDraft} error={ctx.editError} />
        ) : st === "running" || st === "queued" ? (
          <>
            <JobCard skill={slug} job={job} status={status} video={data.video} />
            {row && (
              <details className="group rounded-lg border border-edge">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-ui text-fg2 hover:text-fg [&::-webkit-details-marker]:hidden">
                  <Icon name="chevron-right" size={14} className="transition-transform duration-150 group-open:rotate-90" />
                  Ver o resultado anterior
                </summary>
                <div className="border-t border-edge p-3 opacity-80 sm:p-4">
                  <Output ctx={ctx} skill={slug} row={row} />
                </div>
              </details>
            )}
          </>
        ) : st === "failed" ? null : row ? (
          <Output ctx={ctx} skill={slug} row={row} />
        ) : st === "waiting" ? (
          <Blocked ctx={ctx} skill={skill} />
        ) : st === "soon" ? (
          <EmptyState icon={SKILL_ICON[slug]} title="Em breve no estúdio" boxed={false} action={<LinkButton href={`/painel/fluxo?video=${data.video.id}`} icon="calendar">Agendar em Postagens</LinkButton>}>
            Por enquanto, publique e agende o vídeo pronto pela tela Postagens.
          </EmptyState>
        ) : st === "skipped" ? (
          <EmptyState icon="minus" title="Este vídeo não precisa desta etapa" boxed={false}>
            Ele foi renderizado antes de a direção de cena existir e já está pronto. Rode mesmo assim só se quiser renderizar de novo com o renderizador atual.
          </EmptyState>
        ) : (
          <Ready ctx={ctx} skill={skill} />
        )}
      </div>

      {actions && !urgent && <div className="flex flex-wrap items-center gap-2 px-4 pb-4 md:hidden">{actions}</div>}

      {/* editando (tablet e computador): Cancelar e Salvar grudam no pé da tela até o fim do texto */}
      {editing && (
        <div className="sticky bottom-[var(--ui-bottom)] z-10 hidden items-center justify-end gap-2 rounded-b-xl border-t border-edge bg-s1/95 px-5 py-3 backdrop-blur-md md:flex">
          {actions}
        </div>
      )}

      {/* celular: a ação que a etapa pede fica presa ao alcance do polegar enquanto a etapa está na tela */}
      {actions && urgent && (
        <div className="sticky bottom-[calc(var(--ui-bottom)+12px)] z-10 mx-2 mb-3 flex items-center gap-1 rounded-xl border border-edge2 bg-s2/95 p-2 shadow-pop backdrop-blur-md md:hidden">
          {actions}
        </div>
      )}

      {(prev || next) && !editing && (
        <nav className="flex items-center justify-between gap-2 border-t border-edge px-2 py-2 xl:hidden" aria-label="Outras etapas">
          {prev ? (
            <Button type="button" variant="ghost" size="sm" icon="chevron-left" onClick={() => ctx.select(prev.slug)} className="min-w-0">
              <span className="truncate">{stepName(prev.slug, data.video.format)}</span>
            </Button>
          ) : (
            <span />
          )}
          {next && (
            <Button type="button" variant="ghost" size="sm" iconRight="chevron-right" onClick={() => ctx.select(next.slug)} className="min-w-0">
              <span className="truncate">{stepName(next.slug, data.video.format)}</span>
            </Button>
          )}
        </nav>
      )}

    </section>
  );
}

/** Etapa rodando ou na fila: recado do agente, barra de andamento e há quanto tempo. */
function JobCard({ skill, job, status, video }: { skill: SkillSlug; job: JobProgress | undefined; status: AiStatus; video: StudioData["video"] }) {
  const queued = job?.status !== "running";
  const waitingUpdate = queued && job?.note === "esperando o agente se atualizar";
  const pct = typeof job?.progress === "number" ? Math.round(job.progress) : null;
  const ai = aiOf(job?.ai);
  const local = LOCAL_RUNNER[skill];
  const slow =
    skill === "animacao"
      ? "O render leva alguns minutos. Pode fechar esta página: ele continua no seu computador."
      : skill === "cenas"
        ? "Costuma levar de 2 a 15 minutos, conforme a IA."
        : skill === "pesquisa"
          ? "Costuma levar de 1 a 3 minutos."
          : "Costuma levar menos de 2 minutos.";

  if (queued) {
    return (
      <div className="grid gap-3">
        {waitingUpdate ? (
          <Notice tone="warn" title="Esperando o agente se atualizar" action={<LinkButton href="/painel/computador" size="sm">Ver o agente</LinkButton>}>
            O agente deste computador é de uma versão anterior. Feche o Viral3D e abra de novo; um agente em outro computador se atualiza sozinho em até 30 minutos.
          </Notice>
        ) : !status.online ? (
          <Notice tone="warn" title="Na fila, com o agente desligado" action={<LinkButton href="/painel/conectores" size="sm">Ver conectores</LinkButton>}>
            A etapa começa assim que o agente voltar a dar sinal.
          </Notice>
        ) : (
          <div className="flex items-start gap-3 rounded-lg border border-edge2 bg-s2/60 p-4">
            <Icon name="clock" className="mt-0.5 text-fg2" />
            <div className="min-w-0">
              <p className="font-medium text-fg">Na fila</p>
              <p className="mt-0.5 text-ui text-fg2">{job?.note ? cap(job.note) : "Esperando o agente pegar a tarefa. Começa em alguns segundos."}</p>
            </div>
          </div>
        )}
        {TEXT_SKILLS.includes(skill) && (
          <p className="text-cap text-fg3">Vai rodar com {aiOf(video.ai)?.name ?? `a IA automática (${autoName(status)})`}.</p>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3 rounded-lg border border-accent/25 bg-accent/[0.05] p-4" role="status" aria-live="polite">
      <div className="flex items-center gap-2.5">
        <Spinner size={16} className="flex-none text-accent" />
        <p className="min-w-0 flex-1 truncate font-medium text-fg">{job?.note ? cap(job.note) : "Rodando no seu computador"}</p>
        {pct !== null ? (
          <span className="ui-num text-lead font-medium text-accent">{pct}%</span>
        ) : (
          <span className="text-ui text-fg2" title="Tempo rodando">
            <Elapsed since={job?.started_at ?? null} />
          </span>
        )}
      </div>
      <ProgressBar value={pct} label="Andamento da etapa" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-cap text-fg3">
        {(ai || local) && (
          <span className="inline-flex items-center gap-1.5">
            <Icon name={ai ? ENGINE_ICON[ai.engine] : local!.icon} size={14} />
            {ai ? ai.name : cap(local!.name.replace(/^(a|o) /, ""))}
          </span>
        )}
        {job?.started_at && pct !== null && (
          <span>
            Rodando há <Elapsed since={job.started_at} />
          </span>
        )}
      </div>
      {status.online ? (
        <SlowHint since={job?.started_at ?? null} skill={skill} usual={slow} />
      ) : (
        // o computador dormiu ou o Viral3D fechou no meio da etapa
        <p className="flex items-start gap-2 text-ui text-caution">
          <Icon name="alert" size={14} className="mt-[3px] flex-none" />
          <span>O agente parou de dar sinal. Se ele não voltar, a etapa é marcada como falha em até {patience(skill).fail} minutos e você pode tentar de novo.</span>
        </p>
      )}
    </div>
  );
}

/**
 * Minutos até o aviso de demora (`warn`) e até o servidor dar a etapa como perdida (`fail`, o heartbeat em
 * src/lib/store.ts): o render e a direção de cena (guia longo, JSON grande) têm mais tempo que as outras.
 */
const patience = (skill: SkillSlug) => (skill === "animacao" ? { warn: 30, fail: 90 } : skill === "cenas" ? { warn: 20, fail: 40 } : { warn: 6, fail: 20 });

/** Texto de quanto costuma levar; passa a avisar quando a etapa já passou muito disso. */
function SlowHint({ since, skill, usual }: { since: string | null; skill: SkillSlug; usual: string }) {
  const now = useNow();
  const min = since && now !== null ? (now - new Date(since).getTime()) / 60_000 : 0;
  const { warn, fail } = patience(skill);
  if (min > warn)
    return (
      <p className="flex items-start gap-2 text-ui text-caution">
        <Icon name="alert" size={14} className="mt-[3px] flex-none" />
        <span>Está demorando mais que o normal. Se o agente não responder em até {fail} minutos, a etapa é marcada como falha e você pode tentar de novo.</span>
      </p>
    );
  return <p className="text-ui text-fg2">{usual}</p>;
}

/** Etapa que ainda não pode rodar: diz o que falta e leva até lá. */
function Blocked({ ctx, skill }: { ctx: DetailCtx; skill: Skill }) {
  const missing = skill.needs.filter((n) => ctx.states[n] !== "approved" && ctx.states[n] !== "done" && ctx.states[n] !== "skipped");
  return (
    <div className="grid justify-items-start gap-3 py-2">
      <span className="grid size-10 place-items-center rounded-[10px] border border-edge2 bg-s2 text-fg2">
        <Icon name="lock" size={18} />
      </span>
      <div>
        <p className="font-semibold text-fg">{missing.length === 1 ? "Falta uma etapa" : `Faltam ${missing.length} etapas`} antes desta</p>
        <p className="mt-0.5 max-w-[480px] text-ui text-fg2">
          Ela libera assim que {missing.length === 1 ? "esta estiver pronta" : "estas estiverem prontas"}:
        </p>
      </div>
      <ul className="grid w-full max-w-[480px] gap-1.5">
        {missing.map((n) => {
          const st = ctx.states[n];
          return (
            <li key={n}>
              <button
                type="button"
                onClick={() => ctx.select(n)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-edge bg-s2/50 px-3 py-2.5 text-left transition-colors duration-150 hover:border-edge3"
              >
                <StepMark state={st} skill={n} />
                <span className="min-w-0 flex-1 truncate text-ui font-medium text-fg">{stepName(n, ctx.data.video.format)}</span>
                <span className={cx("text-cap", st === "failed" ? "text-danger" : "text-fg3")}>{RAIL_LABEL[st]}</span>
                <Icon name="chevron-right" size={14} className="text-fg3" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Etapa pronta para rodar: o que ela faz e com que IA. */
function Ready({ ctx, skill }: { ctx: DetailCtx; skill: Skill }) {
  const { data, status } = ctx;
  const local = LOCAL_RUNNER[skill.slug];
  const ai = aiOf(data.video.ai);
  const who = TEXT_SKILLS.includes(skill.slug) ? (ai ? ai.name : `a IA automática (${autoName(status)})`) : (local?.name ?? "o agente");
  return (
    <div className="grid justify-items-start gap-3 py-2">
      <span className="grid size-10 place-items-center rounded-[10px] border border-edge2 bg-s2 text-fg">
        <Icon name="play" size={16} />
      </span>
      <div>
        <p className="font-semibold text-fg">Pronta para rodar</p>
        <p className="mt-0.5 max-w-[480px] text-ui text-fg2">
          Roda no seu computador com {who}.{" "}
          {data.video.autopilot && status.online ? "Com o sem perguntas ligado, ela entra na fila sozinha em instantes." : "Use Rodar etapa quando quiser."}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ vídeo final */

/**
 * Player 9:16. A capa é o JPG que o agente envia junto do vídeo (agente 8 em diante). Sem ela (vídeos antigos):
 * o primeiro quadro costuma ser vazio (a cena ainda está entrando), então a capa é o quadro de 2 s e, no
 * primeiro play, o vídeo volta para o começo.
 */
function FinalVideo({ src, poster, label }: { src: string; poster: string | null; label: string }) {
  const fresh = useRef(true);
  return (
    <video
      src={poster ? src : `${src}#t=2`}
      poster={poster ?? undefined}
      controls
      playsInline
      preload="metadata"
      className="absolute inset-0 size-full object-contain"
      aria-label={label}
      onPlay={(e) => {
        if (poster || !fresh.current) return;
        fresh.current = false;
        if (e.currentTarget.currentTime > 0.5 && e.currentTarget.currentTime < 2.5) e.currentTarget.currentTime = 0;
      }}
    />
  );
}

function Preview({ data, job, primary, layout }: { data: StudioData; job: JobProgress | undefined; primary: boolean; layout: "top" | "column" }) {
  const out = obj(data.steps.find((s) => s.skill === "animacao")?.output);
  const duration = num(out.duration_seconds);
  const scenes = num(out.scenes);
  const pct = job?.status === "running" && typeof job.progress === "number" ? Math.round(job.progress) : null;
  const missing = SKILLS.filter((s) => s.ready && !data.steps.some((r) => r.skill === s.slug) && !data.skipped.includes(s.slug));
  const file = `${slugify(data.video.topic)}.mp4`;
  const top = layout === "top";

  const pill = job ? (
    <StatusPill tone="running">{job.status === "running" ? (pct !== null ? `Renderizando ${pct}%` : "Renderizando") : "Na fila"}</StatusPill>
  ) : data.video_url ? (
    <StatusPill tone="ok">Pronto</StatusPill>
  ) : (
    <StatusPill>{missing.length === 1 ? "Falta 1 etapa" : `Faltam ${missing.length} etapas`}</StatusPill>
  );

  return (
    <div className={cx("ui-card overflow-hidden", top && "p-3")}>
      {!top && (
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <h2 className="text-ui font-semibold text-fg">Vídeo final</h2>
          {pill}
        </div>
      )}
      <div className={cx(top ? "mx-auto w-[min(100%,calc(62svh*9/16))]" : "px-3")}>
        <div className="relative aspect-[9/16] w-full overflow-hidden rounded-lg border border-edge bg-black">
          {data.video_url ? (
            <FinalVideo key={data.video_url} src={data.video_url} poster={data.poster_url} label={`Vídeo final: ${data.video.topic}`} />
          ) : job ? (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-5 text-center">
              {pct !== null ? <span className="ui-num text-[40px] leading-none font-medium text-fg">{pct}%</span> : <Spinner size={24} className="text-accent" />}
              <ProgressBar value={job.status === "running" ? pct : null} className="w-32" label="Andamento do render" />
              <p className="text-ui text-fg2">{job.note ? cap(job.note) : job.status === "running" ? "Renderizando" : "Na fila para renderizar"}</p>
            </div>
          ) : (
            <div className="absolute inset-0 grid place-content-center justify-items-center gap-2 p-5 text-center">
              <span className="grid size-10 place-items-center rounded-[10px] border border-edge2 text-fg3">
                <Icon name="film" size={18} />
              </span>
              <p className="text-ui font-medium text-fg2">O vídeo aparece aqui</p>
              <p className="text-cap text-fg3">Assim que a animação terminar de renderizar.</p>
            </div>
          )}
          {data.video_url && job && (
            <span className="absolute top-2 left-2">
              <StatusPill tone="running" className="bg-bg/80 backdrop-blur">
                {pct !== null ? `Renderizando de novo ${pct}%` : "Na fila para renderizar de novo"}
              </StatusPill>
            </span>
          )}
        </div>
      </div>
      {data.video_url && (
        <div className={cx("grid gap-3", top ? "pt-3" : "p-3")}>
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-cap text-fg3">
            {duration !== null && <span className="ui-num text-fg2">{clock(duration)}</span>}
            {scenes !== null && <span>{cenas(scenes)}</span>}
            <span className="ui-num">1080×1920</span>
          </div>
          <div className={cx("grid gap-2", top && "grid-cols-2")}>
            <LinkButton href={data.video_url} download={file} icon="download" block>
              Baixar MP4
            </LinkButton>
            <LinkButton href={`/painel/fluxo?video=${data.video.id}`} icon="calendar" variant={primary ? "primary" : "secondary"} block>
              Agendar postagem
            </LinkButton>
          </div>
        </div>
      )}
      {!data.video_url && <div className="h-3" />}
    </div>
  );
}

/* ------------------------------------------------------------------ resultados de cada etapa */

function Output({ ctx, skill, row }: { ctx: DetailCtx; skill: SkillSlug; row: StepRow }) {
  const o = obj(row.output);
  switch (skill) {
    case "pesquisa":
      return <Pesquisa o={o} />;
    case "ganchos":
      return <Ganchos o={o} ctx={ctx} />;
    case "roteiro":
      return <Roteiro o={o} />;
    case "storyboard":
      return <Storyboard o={o} />;
    case "narracao":
      return <Narracao o={o} audioUrl={ctx.data.audio_url} fallbackVoice={ctx.data.video.voice} />;
    case "sincronia":
      return <Sincronia o={o} />;
    case "legenda":
      return <Legenda o={o} />;
    case "cenas":
      return <Cenas output={row.output} />;
    case "animacao":
      return <Animacao o={o} data={ctx.data} />;
    default:
      return <Raw value={row.output} />;
  }
}

function Raw({ value, label = "Ver o conteúdo bruto" }: { value: unknown; label?: string }) {
  return (
    <details className="group rounded-lg border border-edge">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-ui text-fg2 hover:text-fg [&::-webkit-details-marker]:hidden">
        <Icon name="chevron-right" size={14} className="transition-transform duration-150 group-open:rotate-90" />
        {label}
      </summary>
      <pre className="ui-num max-h-96 overflow-auto border-t border-edge p-3 text-cap whitespace-pre-wrap text-fg2">{JSON.stringify(value, null, 2)}</pre>
    </details>
  );
}

/** Rótulo pequeno sobre um bloco. */
function Label({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex min-h-5 items-center justify-between gap-3">
      <h3 className="text-cap font-medium text-fg3">{children}</h3>
      {aside && <span className="text-cap text-fg3">{aside}</span>}
    </div>
  );
}

function Pesquisa({ o }: { o: Obj }) {
  const facts = arr(o.facts).map(obj);
  return (
    <div className="grid gap-5">
      {str(o.angle) && (
        <div className="grid gap-1.5">
          <Label>Ângulo do vídeo</Label>
          <p className="max-w-[68ch] text-lead text-pretty text-fg">{str(o.angle)}</p>
        </div>
      )}
      <div className="grid gap-2">
        <Label aside={`${facts.length} ${facts.length === 1 ? "fato" : "fatos"}`}>Fatos conferidos</Label>
        {facts.length ? (
          <ol className="ui-list">
            {facts.map((f, i) => {
              const url = str(f.source_url);
              const title = str(f.source_title) || hostOf(url) || "Fonte";
              return (
                <li key={i} className="ui-row items-start gap-3 py-3">
                  <span className="ui-num mt-0.5 w-5 flex-none text-cap text-fg3">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="max-w-[72ch] text-pretty text-fg">{str(f.claim)}</p>
                    {isHttp(url) ? (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-cap text-fg2 underline-offset-2 hover:text-fg hover:underline">
                        <Icon name="external" size={12} className="flex-none text-fg3" />
                        <span className="truncate">{title}</span>
                        {hostOf(url) && <span className="flex-none text-fg3">{hostOf(url)}</span>}
                      </a>
                    ) : (
                      title && <p className="mt-1.5 text-cap text-fg3">{title}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-ui text-fg3">A pesquisa não trouxe fatos.</p>
        )}
      </div>
    </div>
  );
}

function Ganchos({ o, ctx }: { o: Obj; ctx: DetailCtx }) {
  const hooks = arr(o.hooks).map(obj);
  const chosen = num(o.chosen) ?? 0;
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const videoId = ctx.data.video.id;

  function pick(i: number) {
    if (i === chosen) return;
    setPendingIndex(i);
    start(async () => {
      const r = await chooseHook(videoId, i);
      if (!r.ok) toast(r.error, { tone: "error" });
      else toast(ctx.states.roteiro === "done" || ctx.states.roteiro === "approved" ? "Gancho escolhido. Refaça o roteiro para usar este." : "Gancho escolhido", { tone: "ok" });
    });
  }

  return (
    <div className="grid gap-2">
      <Label>Escolha o gancho que abre o roteiro</Label>
      <div role="radiogroup" aria-label="Gancho do vídeo" className="grid gap-2">
        {hooks.map((h, i) => {
          const on = (pending && pendingIndex !== null ? pendingIndex : chosen) === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={pending}
              onClick={() => pick(i)}
              className={cx(
                "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3.5 text-left transition-colors duration-150 disabled:cursor-progress sm:p-4",
                on ? "border-fg/40 bg-s3" : "border-edge bg-s2/40 hover:border-edge3",
              )}
            >
              <span className={cx("mt-0.5 grid size-[18px] flex-none place-items-center rounded-full border", on ? "border-fg bg-fg text-on-accent" : "border-edge3")}>
                {pending && pendingIndex === i ? <Spinner size={12} /> : on ? <Icon name="check" size={12} /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lead font-medium text-pretty text-fg">{str(h.text)}</span>
                {str(h.why) && <span className="mt-1 block text-ui text-pretty text-fg2">{str(h.why)}</span>}
              </span>
              {on && !pending && (
                <StatusPill tone="ok" icon="check" className="max-sm:hidden">
                  Escolhido
                </StatusPill>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Roteiro({ o }: { o: Obj }) {
  const scenes = arr(o.scenes).map(obj);
  const duration = num(o.duration_seconds);
  return (
    <div className="grid gap-2">
      <Label aside={<>{cenas(scenes.length)}{duration !== null && <> · cerca de <span className="ui-num">{clock(duration)}</span></>}</>}>Falas, cena a cena</Label>
      <ol className="ui-list">
        {scenes.map((s, i) => (
          <li key={i} className="ui-row items-start gap-4 py-3">
            <span className="ui-num mt-0.5 w-10 flex-none text-cap text-fg3">{str(s.start) || "—"}</span>
            <p className="min-w-0 flex-1 text-pretty text-fg">{str(s.narration)}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Storyboard({ o }: { o: Obj }) {
  const scenes = arr(o.scenes).map(obj);
  return (
    <div className="grid gap-2">
      <Label aside={cenas(scenes.length)}>Cena a cena</Label>
      <ol className="grid gap-2 2xl:grid-cols-2">
        {scenes.map((s, i) => (
          <li key={i} className="grid content-start gap-2.5 rounded-lg border border-edge bg-s2/40 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="ui-num text-cap font-medium text-fg2">Cena {num(s.n) ?? i + 1}</span>
              {str(s.on_screen_text) && (
                <Badge icon="type" title="Texto na tela" className="max-w-full">
                  <span className="truncate">{str(s.on_screen_text)}</span>
                </Badge>
              )}
            </div>
            <p className="text-pretty text-fg">{str(s.visual)}</p>
            {str(s.camera) && (
              <p className="flex items-start gap-2 text-ui text-fg2">
                <Icon name="camera" size={14} className="mt-0.5 flex-none text-fg3" />
                <span className="text-pretty">{str(s.camera)}</span>
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Narracao({ o, audioUrl, fallbackVoice }: { o: Obj; audioUrl: string | null; fallbackVoice: string | null }) {
  const raw = str(o.voice) || fallbackVoice || "";
  const voice = VOICES.find((v) => v.id === raw || v.name === raw);
  const duration = num(o.duration_seconds);
  const script = arr(o.script).map(str).filter(Boolean);
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 rounded-lg border border-edge bg-s2/40 p-3.5 sm:p-4">
        {audioUrl ? (
          <audio controls preload="metadata" src={audioUrl} className="h-10 w-full [color-scheme:dark]" aria-label="Narração" />
        ) : (
          <Notice tone="warn">O áudio foi gravado, mas o arquivo não foi encontrado agora. Recarregue a página.</Notice>
        )}
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-ui">
          <div className="flex items-center gap-2">
            <dt className="text-fg3">Voz</dt>
            <dd className="text-fg">{voice?.name ?? (raw || "Padrão")}</dd>
            {voice?.tone && <dd className="text-fg3">{voice.tone}</dd>}
          </div>
          {duration !== null && (
            <div className="flex items-center gap-2">
              <dt className="text-fg3">Duração</dt>
              <dd className="ui-num text-fg">{clock(duration)}</dd>
            </div>
          )}
          {audioUrl && (
            <div className="ml-auto">
              <a href={audioUrl} download className="inline-flex items-center gap-1.5 text-fg2 underline-offset-2 hover:text-fg hover:underline">
                <Icon name="download" size={14} />
                Baixar áudio
              </a>
            </div>
          )}
        </dl>
      </div>
      {script.length > 0 && (
        <div className="grid gap-2">
          <Label aside={`${script.length} falas`}>O que foi gravado</Label>
          <ol className="ui-list">
            {script.map((line, i) => (
              <li key={i} className="ui-row items-start gap-3 py-2.5">
                <span className="ui-num mt-0.5 w-5 flex-none text-cap text-fg3">{i + 1}</span>
                <p className="min-w-0 flex-1 text-pretty text-fg">{line}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

type Word = { start: number; end: number; text: string };
/** Junta as palavras em frases: quebra no ponto final, numa pausa longa, na vírgula de uma frase comprida ou a cada 16 palavras. */
function phrases(words: Word[]) {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (prev && (/[.!?…]$/.test(prev.text) || w.start - prev.end > 0.6 || (cur.length >= 8 && /[,;:]$/.test(prev.text)) || cur.length >= 16)) {
      out.push(cur);
      cur = [];
    }
    cur.push(w);
  }
  if (cur.length) out.push(cur);
  return out;
}

function Sincronia({ o }: { o: Obj }) {
  const words: Word[] = arr(o.words)
    .map(obj)
    .map((w) => ({ start: num(w.start) ?? NaN, end: num(w.end) ?? NaN, text: str(w.text) }))
    .filter((w) => Number.isFinite(w.start) && w.text);
  const lines = phrases(words);
  const last = words[words.length - 1];
  return (
    <div className="grid gap-2">
      <Label aside={<>{words.length} palavras{last && <> · <span className="ui-num">{clock(last.end)}</span></>}</>}>Legendas com o tempo de cada palavra</Label>
      {lines.length ? (
        <ol className="ui-list">
          {lines.map((line, i) => (
            <li key={i} className="ui-row min-h-10 items-baseline gap-4 py-2">
              <span className="ui-num w-12 flex-none text-cap text-fg3">{stamp(line[0].start)}</span>
              <p className="min-w-0 flex-1 text-pretty text-fg">
                {line.map((w, j) => (
                  <span key={j}>
                    <span title={`${w.start.toFixed(2)} s – ${Number.isFinite(w.end) ? w.end.toFixed(2) : "?"} s`} className="rounded-sm transition-colors duration-150 hover:bg-edge2">
                      {w.text}
                    </span>{" "}
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-ui text-fg3">Nenhuma palavra marcada.</p>
      )}
      <p className="text-cap text-fg3">É o texto que aparece na tela, em sincronia com a voz. Passe o mouse numa palavra para ver o tempo exato.</p>
    </div>
  );
}

function Legenda({ o }: { o: Obj }) {
  const caption = str(o.caption);
  const tags = arr(o.hashtags).map(str).filter(Boolean).map((h) => `#${h.replace(/^#+/, "")}`);
  const full = [caption, tags.join(" ")].filter(Boolean).join("\n\n");
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label aside={<CopyButton text={full} label="Copiar legenda" variant="ghost" />}>Legenda do post</Label>
        <div className="rounded-lg border border-edge bg-s2/40 p-3.5 sm:p-4">
          <p className="max-w-[60ch] text-pretty whitespace-pre-wrap text-fg">{caption}</p>
          {tags.length > 0 && <p className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-ui text-fg2">{tags.map((t) => <span key={t}>{t}</span>)}</p>}
        </div>
      </div>
      {str(o.music_mood) && (
        <div className="grid gap-1.5">
          <Label>Clima da trilha</Label>
          <p className="flex items-start gap-2 text-ui text-fg2">
            <Icon name="music" size={14} className="mt-0.5 flex-none text-fg3" />
            <span className="max-w-[68ch] text-pretty">{str(o.music_mood)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/* direção de cena: o formato muda com o renderizador novo, então tudo é lido como dado desconhecido */

type SceneChip = { icon: IconName; text: string; title: string; base: string; count: number };
type SceneCard = { start: number | null; end: number | null; title: string; chips: SceneChip[] };

/*
 * Nomes em português das palavras da direção de cena. v2: os ids de public/agent-render/vocab.js (STAGES, CAMERAS,
 * TRANSITIONS, EFFECTS, KINDS), escritos aqui para não levar o vocabulário inteiro para o navegador; v1: câmeras e
 * peças do motor antigo. Palavra que não está aqui (vocabulário novo) aparece como veio.
 */
const STAGE_PT: Record<string, string> = {
  terra: "terra",
  deserto: "deserto",
  neve: "neve",
  agua: "água",
  cidade: "cidade",
  cozinha: "cozinha",
  sala: "sala",
  mesa: "pedestal",
  bancada: "bancada",
  chao: "chão aberto",
  ceu: "céu",
  espaco: "espaço",
};
const CAMERA_PT: Record<string, string> = {
  orbita: "órbita",
  aproximar: "aproxima",
  afastar: "afasta",
  lateral: "lateral",
  subir: "sobe",
  descer: "desce",
  topo: "de cima",
  frente: "de frente",
  fixa: "fixa",
  // motor antigo
  orbit: "órbita",
  push: "aproximação",
  pan: "panorâmica",
  static: "fixa",
};
const TRANSITION_PT: Record<string, string> = { corte: "corte seco", deslizar: "desliza", subir: "sobe", descer: "desce", girar: "gira", zoom: "mergulho", cortina: "cortina" };
const EFFECT_PT: Record<string, string> = {
  particulas: "partículas",
  fluxo: "fluxo",
  raios: "raios",
  ondas: "ondas",
  chuva: "chuva",
  brilhos: "brilhos",
  aneis: "anéis",
  feixe: "feixe de luz",
  seta: "seta",
};
const OBJECT_PT: Record<string, string> = { prop: "Objeto pronto", modelo: "Objeto montado", figura: "Figura" };
// objetos prontos (public/agent-render/props): os ids vêm sem acento; os outros aparecem com o hífen virando espaço
const PROP_PT: Record<string, string> = {
  arvore: "árvore",
  predio: "prédio",
  aviao: "avião",
  atomo: "átomo",
  molecula: "molécula",
  lampada: "lâmpada",
  ima: "ímã",
  "seta-baixo": "seta para baixo",
  "seta-cima": "seta para cima",
  coracao: "coração",
  "micro-ondas": "micro-ondas",
  fogao: "fogão",
  televisao: "televisão",
  xicara: "xícara",
  passaro: "pássaro",
};
const ptOf = (map: Record<string, string>, id: string) => (Object.hasOwn(map, id) ? map[id] : id);
const KIND_PT: Record<string, string> = {
  box: "caixa",
  pillar: "pilar",
  sphere: "esfera",
  cylinder: "cilindro",
  pyramid: "pirâmide",
  ring: "anel",
  plane: "plano",
  emoji: "figura",
  label: "texto",
  number: "número",
  arrow: "seta",
};

function readScene(raw: unknown): SceneCard {
  const s = obj(raw);
  const chips: SceneChip[] = [];
  const add = (icon: IconName, text: string, title: string) => {
    const t = text.trim();
    if (!t) return;
    // peças repetidas viram uma só, com a contagem ("cilindro ×5")
    const same = chips.find((c) => c.icon === icon && c.base === t);
    if (same) {
      same.count += 1;
      return;
    }
    chips.push({ icon, base: t, text: t.length > 40 ? `${t.slice(0, 39)}…` : t, title, count: 1 });
  };
  const camera = str(s.camera);
  if (camera) add("camera", ptOf(CAMERA_PT, camera), "Câmera");
  const stage = str(s.stage);
  if (stage && stage !== "nenhum") add("grid", ptOf(STAGE_PT, stage), "Palco");
  // versão 2: objetos com nome (prop do catálogo, objeto montado ou emoji); versão 1: peças (emoji, texto, forma)
  for (const item of arr(s.objects)) {
    const x = obj(item);
    const kind = str(x.kind);
    const name = str(x.name) || str(x.id) || kind;
    add(kind === "figura" ? "image" : "cube", kind === "prop" ? (Object.hasOwn(PROP_PT, name) ? PROP_PT[name] : name.replace(/-/g, " ")) : name, kind ? ptOf(OBJECT_PT, kind) : "Objeto");
  }
  for (const item of arr(s.elements)) {
    const x = obj(item);
    const kind = str(x.kind);
    add(kind === "label" ? "type" : kind === "number" ? "hash" : kind === "emoji" ? "image" : "cube", str(x.emoji) || str(x.label) || KIND_PT[kind] || kind, KIND_PT[kind] ? `Peça: ${KIND_PT[kind]}` : "Peça");
  }
  for (const item of arr(s.callouts)) add("type", str(obj(item).text), "Etiqueta");
  const stat = obj(s.stat);
  if (str(stat.value)) add("hash", [str(stat.value), str(stat.unit), str(stat.label)].filter(Boolean).join(" "), "Número em destaque");
  for (const item of arr(s.effects)) add("sparkles", ptOf(EFFECT_PT, str(obj(item).kind)), "Efeito");
  const transition = str(s.transition);
  if (transition) add("arrow-right", ptOf(TRANSITION_PT, transition), "Transição para a próxima cena");
  return {
    start: seconds(s.start),
    end: seconds(s.end),
    title: str(s.title) || str(s.headline) || str(s.on_screen_text) || str(s.text),
    chips,
  };
}

function Cenas({ output }: { output: unknown }) {
  const list = arr(obj(output).scenes);
  if (!list.length) {
    return (
      <div className="grid gap-3">
        <Notice tone="neutral" title="Não reconheci o formato desta direção de cena">
          O renderizador ainda consegue usar o arquivo. Abaixo está o conteúdo como foi salvo.
        </Notice>
        <Raw value={output} label="Ver o conteúdo salvo" />
      </div>
    );
  }
  const cards = list.map(readScene);
  const total = Math.max(0, ...cards.map((c) => c.end ?? c.start ?? 0));
  const MAX_CHIPS = 8;
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label aside={<>{cenas(cards.length)}{total > 0 && <> · <span className="ui-num">{clock(total)}</span></>}</>}>Linha do tempo</Label>
        {total > 0 && (
          <div className="flex h-2 w-full gap-px overflow-hidden rounded-full" aria-hidden>
            {cards.map((c, i) => {
              const len = c.start !== null && c.end !== null ? Math.max(0.01, c.end - c.start) : total / cards.length;
              return <span key={i} title={`${c.title || `Cena ${i + 1}`}`} className={i % 2 ? "bg-fg/25" : "bg-fg/40"} style={{ flexGrow: len, flexBasis: 0 }} />;
            })}
          </div>
        )}
      </div>
      <ol className="ui-list">
        {cards.map((c, i) => (
          <li key={i} className="ui-row items-start gap-4 py-3">
            <span className="ui-num mt-0.5 grid w-14 flex-none text-cap">
              <span className="text-fg2">{c.start !== null ? stamp(c.start) : `Cena ${i + 1}`}</span>
              {c.end !== null && <span className="text-fg3">{stamp(c.end)}</span>}
            </span>
            <div className="grid min-w-0 flex-1 gap-2">
              <p className={cx("text-pretty", c.title ? "font-medium text-fg" : "text-fg3")}>{c.title || "Sem título"}</p>
              {c.chips.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {c.chips.slice(0, MAX_CHIPS).map((chip, j) => (
                    <Badge key={j} icon={chip.icon} title={chip.title} className="max-w-full">
                      <span className="truncate">{chip.text}</span>
                      {chip.count > 1 && <span className="ui-num text-fg3">×{chip.count}</span>}
                    </Badge>
                  ))}
                  {c.chips.length > MAX_CHIPS && <Badge title={c.chips.slice(MAX_CHIPS).map((x) => x.text).join(", ")}>+{c.chips.length - MAX_CHIPS}</Badge>}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Animacao({ o, data }: { o: Obj; data: StudioData }) {
  const duration = num(o.duration_seconds);
  const scenes = num(o.scenes);
  const format = formatOf(data.video.format);
  if (!data.video_url) {
    return <Notice tone="warn" title="O vídeo foi gerado, mas o arquivo não foi encontrado">Recarregue a página. Se continuar assim, use Refazer para renderizar de novo.</Notice>;
  }
  const items: [string, ReactNode][] = [
    ["Duração", duration !== null ? <span className="ui-num">{clock(duration)}</span> : "—"],
    ["Cenas", scenes !== null ? <span className="ui-num">{scenes}</span> : "—"],
    ["Formato", <span key="f">Vertical 9:16, <span className="ui-num">1080×1920</span></span>],
    ["Render", format.render === "3d" ? "3D, com placa de vídeo" : "2D"],
  ];
  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-edge bg-edge sm:grid-cols-4">
        {items.map(([k, v]) => (
          <div key={k} className="grid gap-1 bg-s1 p-3">
            <dt className="text-cap text-fg3">{k}</dt>
            <dd className="text-ui text-fg">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-ui text-fg2">
        <span className="md:hidden">O vídeo está no topo desta página, com os botões para baixar e agendar.</span>
        <span className="max-md:hidden">O vídeo está ao lado, com os botões para baixar e agendar a postagem.</span>
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ edição à mão */

/** Cresce com o texto onde o navegador permite (field-sizing), até 40% da tela. */
const GROW = "field-sizing-content min-h-16 max-h-[40vh]";

function Editor({ draft, setDraft, error }: { draft: Draft; setDraft: (d: Draft) => void; error: string }) {
  return (
    <div className="grid gap-4">
      <Notice tone="neutral">Corrija o texto e salve. As etapas que já usaram esta versão continuam como estão até você refazer cada uma.</Notice>
      {draft.skill === "ganchos" && (
        <ol className="grid gap-3">
          {draft.hooks.map((h, i) => (
            <li key={i} className="grid gap-3 rounded-lg border border-edge bg-s2/40 p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-cap font-medium text-fg2">Gancho {i + 1}</span>
                {draft.chosen === i && <StatusPill tone="ok" icon="check">Escolhido</StatusPill>}
              </div>
              <Field label="Texto falado" error={error && !h.text.trim() ? "Escreva o texto do gancho." : undefined}>
                <Textarea rows={2} className={GROW} value={h.text} aria-invalid={Boolean(error) && !h.text.trim()} onChange={(e) => setDraft({ ...draft, hooks: draft.hooks.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
              </Field>
              <Field label="Por que funciona" optional>
                <Textarea rows={2} className={GROW} value={h.why} onChange={(e) => setDraft({ ...draft, hooks: draft.hooks.map((x, j) => (j === i ? { ...x, why: e.target.value } : x)) })} />
              </Field>
            </li>
          ))}
        </ol>
      )}
      {draft.skill === "roteiro" && (
        <ol className="grid gap-3">
          {draft.scenes.map((s, i) => (
            <li key={i}>
              <Field
                label={
                  <span className="flex items-baseline gap-2">
                    Cena {i + 1}
                    {s.start && <span className="ui-num text-cap font-normal text-fg3">{s.start}</span>}
                  </span>
                }
                error={error && !s.narration.trim() ? "Escreva a fala desta cena." : undefined}
              >
                <Textarea rows={2} className={GROW} value={s.narration} aria-invalid={Boolean(error) && !s.narration.trim()} onChange={(e) => setDraft({ ...draft, scenes: draft.scenes.map((x, j) => (j === i ? { ...x, narration: e.target.value } : x)) })} />
              </Field>
            </li>
          ))}
        </ol>
      )}
      {draft.skill === "storyboard" && (
        <ol className="grid gap-3">
          {draft.scenes.map((s, i) => {
            const set = (patch: Partial<(typeof draft.scenes)[number]>) => setDraft({ ...draft, scenes: draft.scenes.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
            return (
              <li key={i} className="grid gap-3 rounded-lg border border-edge bg-s2/40 p-3.5 sm:p-4">
                <span className="ui-num text-cap font-medium text-fg2">Cena {s.n}</span>
                <Field label="O que aparece">
                  <Textarea rows={3} className={GROW} value={s.visual} onChange={(e) => set({ visual: e.target.value })} />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Câmera">
                    <Input value={s.camera} onChange={(e) => set({ camera: e.target.value })} />
                  </Field>
                  <Field label="Texto na tela" optional>
                    <Input value={s.text} onChange={(e) => set({ text: e.target.value })} />
                  </Field>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {draft.skill === "legenda" && (
        <div className="grid gap-4">
          <Field label="Legenda do post" error={error && !draft.caption.trim() ? "Escreva a legenda." : undefined}>
            <Textarea rows={7} className={GROW} value={draft.caption} aria-invalid={Boolean(error) && !draft.caption.trim()} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} />
          </Field>
          <Field label="Hashtags" hint="Separe com espaço. O # é opcional.">
            <Input value={draft.hashtags} onChange={(e) => setDraft({ ...draft, hashtags: e.target.value })} autoCapitalize="none" spellCheck={false} />
          </Field>
          <Field label="Clima da trilha" optional>
            <Input value={draft.mood} onChange={(e) => setDraft({ ...draft, mood: e.target.value })} />
          </Field>
        </div>
      )}
      {error && <Notice tone="error" title="Não deu para salvar">{error}</Notice>}
    </div>
  );
}
