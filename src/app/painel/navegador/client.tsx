"use client";

import { useOptimistic, useTransition } from "react";
import { Icon } from "@/components/panel/icons";
import { Badge, Spinner, cx } from "@/components/panel/ui";
import { setPostVia } from "../actions";

type Via = "navegador" | "api";

/**
 * Como postar: duas opções em cartão. A escolha muda na hora (otimista) e é salva com setPostVia.
 */
export function PostViaPicker({ via, desktop }: { via: Via; desktop: boolean }) {
  const [shown, setShown] = useOptimistic(via);
  const [pending, start] = useTransition();
  const options: { id: Via; title: string; desc: string }[] = [
    { id: "navegador", title: "Pelo navegador local", desc: "A IA clica por você. Não precisa de app de desenvolvedor nem de endereço público." },
    { id: "api", title: "Pelas APIs oficiais", desc: `Usa os apps da Meta, do TikTok e do Google configurados no ${desktop ? "config.env" : ".env.local"}.` },
  ];
  return (
    <div role="radiogroup" aria-label="Como postar" className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const on = shown === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={pending}
            onClick={() => {
              if (on) return;
              start(async () => {
                setShown(o.id);
                const form = new FormData();
                form.set("via", o.id);
                await setPostVia(form);
              });
            }}
            className={cx(
              "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-progress",
              on ? "border-fg/50 bg-s2" : "border-edge2 bg-transparent hover:border-edge3 hover:bg-[rgb(244_244_245/0.03)]",
            )}
          >
            <span
              aria-hidden
              className={cx("mt-0.5 grid size-4 flex-none place-items-center rounded-full border", on ? "border-fg bg-fg shadow-[inset_0_0_0_3.5px_var(--color-s2)]" : "border-edge3")}
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-body font-semibold text-fg">{o.title}</span>
                {on && (pending ? <Spinner size={14} className="text-fg2" label="Salvando" /> : <Badge tone="ok" icon="check">Em uso</Badge>)}
              </span>
              <span className="mt-1 block text-ui text-fg2">{o.desc}</span>
            </span>
            <Icon name={o.id === "navegador" ? "globe" : "plug"} className="mt-0.5 text-fg3" />
          </button>
        );
      })}
    </div>
  );
}
