"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { SubmitButton, toast } from "@/components/panel/client";
import { Input, Switch } from "@/components/panel/form";
import { Icon, type IconName } from "@/components/panel/icons";
import { Card, Notice, cx } from "@/components/panel/ui";
import { SKILLS } from "@/lib/content";
import { savePublishSettings, type FormState } from "../actions";

type Settings = { auto_post: boolean; targets: string[]; post_time: string; use_caption: boolean };

const NETWORKS: { id: string; label: string; icon: IconName }[] = [
  { id: "instagram", label: "Instagram", icon: "instagram" },
  { id: "facebook", label: "Facebook", icon: "facebook" },
  { id: "tiktok", label: "TikTok", icon: "tiktok" },
  { id: "youtube", label: "YouTube", icon: "youtube" },
];
const POST_STEP = SKILLS.find((s) => s.slug === "legenda")?.name ?? "Texto do post";

/** Um passo da regra, em sequência: número, o que acontece e o controle (à direita; embaixo no celular). */
function Step({ n, title, hint, children, last = false }: { n: number; title: string; hint: string; children?: ReactNode; last?: boolean }) {
  return (
    <div className="relative flex gap-3 pb-5 last:pb-0">
      {!last && <span aria-hidden className="absolute top-7 bottom-1 left-[11px] w-px bg-edge2" />}
      <span className="ui-num grid size-6 flex-none place-items-center rounded-full border border-edge2 bg-s1 text-cap text-fg2">{n}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-0.5">
        <div className="min-w-0 basis-56 flex-1">
          <div className="text-body font-medium text-fg">{title}</div>
          <div className="text-ui text-fg2">{hint}</div>
        </div>
        {children && <div className="flex max-w-full flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}

export function WorkflowForm({ initial, connected }: { initial: Settings; connected: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(savePublishSettings, {});
  const [auto, setAuto] = useState(initial.auto_post);
  const [caption, setCaption] = useState(initial.use_caption);
  const [targets, setTargets] = useState(new Set(initial.targets));
  const seen = useRef(state);
  const toggle = (t: string) =>
    setTargets((s) => {
      const n = new Set(s);
      if (n.has(t)) n.delete(t);
      else n.add(t);
      return n;
    });

  useEffect(() => {
    if (state === seen.current) return; // a tela voltou a aparecer: não repete o recado
    seen.current = state;
    if (state.ok) toast("Regras salvas", { tone: "ok" });
  }, [state]);

  return (
    <Card pad="none">
      <form action={action}>
        <div className="p-4 sm:p-5">
          <Step n={1} title="Vídeo fica pronto" hint="Todas as etapas aprovadas na produção." />
          <Step n={2} title={`Usar o ${POST_STEP.toLowerCase()}`} hint={`Legenda e hashtags geradas na etapa ${POST_STEP}.`}>
            <Switch name="use_caption" checked={caption} onChange={(e) => setCaption(e.target.checked)} aria-label={`Usar o ${POST_STEP.toLowerCase()}`} />
          </Step>
          <Step n={3} title="Agendar para" hint="Horário de Brasília, no dia em que o vídeo ficar pronto.">
            <Input type="time" name="post_time" defaultValue={initial.post_time} aria-label="Horário da postagem" className="ui-num w-32" />
          </Step>
          <Step n={4} title="Onde postar" hint="Reels, TikTok e Shorts.">
            {NETWORKS.map((n) => {
              const on = targets.has(n.id);
              return (
                <label
                  key={n.id}
                  className={cx(
                    "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-ui transition-colors max-sm:h-10",
                    on ? "border-fg/45 bg-s3 text-fg" : "border-edge2 text-fg2 hover:border-edge3 hover:text-fg",
                  )}
                >
                  <input type="checkbox" name={`target_${n.id}`} checked={on} onChange={() => toggle(n.id)} className="peer sr-only" />
                  <Icon name={on ? "check" : n.icon} size={14} />
                  {n.label}
                  <span aria-hidden className="pointer-events-none absolute inset-0 rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg" />
                </label>
              );
            })}
          </Step>
          <Step n={5} title="Postar sozinho" hint={connected ? "Sem precisar clicar em nada." : "Conecte uma rede para poder ligar."} last>
            <Switch name="auto_post" checked={auto && connected} disabled={!connected} onChange={(e) => setAuto(e.target.checked)} aria-label="Postar sozinho" />
          </Step>
        </div>

        <div className="grid gap-3 border-t border-edge px-4 py-3 sm:px-5">
          {state.error && <Notice tone="error">{state.error}</Notice>}
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel="Salvando…" icon="check" className="max-sm:w-full">
              Salvar regras
            </SubmitButton>
            <span className="text-cap text-fg3">{initial.auto_post && connected ? "Regra ligada: posta sozinho quando um vídeo fica pronto." : "Regra desligada: você posta quando quiser."}</span>
          </div>
        </div>
      </form>
    </Card>
  );
}
