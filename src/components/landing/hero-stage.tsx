"use client";

import { useReducedMotion } from "@usefluid/motion/react";
import { useCallback, useEffect, useState } from "react";
import { Buddy } from "./buddy";
import "./hero.css";
import { HeroFrame, type HeroClip } from "./hero-frame";

const STEPS = [
  ["Pesquisa", "fontes na web", "#6f9bb0"],
  ["Ganchos", "3 opções", "#ff5b1f"],
  ["Roteiro", "45 s", "#c9a27a"],
  ["Storyboard", "9 cenas", "#7f8fe0"],
  ["Narração", "voz neural", "#e57f9c"],
  ["Legendas", "palavra a palavra", "#9cb7d6"],
  ["Render 3D", "1080 × 1920", "#7fa58b"],
] as const;

/**
 * O palco do herói: à esquerda o painel recebe o tema e acende as etapas;
 * à direita o quadro 9:16 toca o vídeo que saiu daquele tema.
 */
export function HeroStage({ clips }: { clips: HeroClip[] }) {
  const reduced = useReducedMotion();
  const [clip, setClip] = useState(0);
  const [typed, setTyped] = useState({ topic: "", n: 0, done: 0 });
  const topic = clips[clip]?.topic ?? "";

  const onIndex = useCallback((i: number) => setClip(i), []);

  // a cada vídeo novo: digita o tema e roda as etapas (o estado guarda de qual tema é a contagem)
  useEffect(() => {
    if (reduced) return;
    const type = setInterval(
      () => setTyped((t) => (t.topic !== topic ? { topic, n: 1, done: 0 } : { ...t, n: Math.min(t.n + 1, topic.length) })),
      32,
    );
    const steps = setInterval(
      () => setTyped((t) => (t.topic !== topic ? { topic, n: 1, done: 0 } : { ...t, done: Math.min(t.done + 1, STEPS.length) })),
      560,
    );
    return () => {
      clearInterval(type);
      clearInterval(steps);
    };
  }, [topic, reduced]);

  const fresh = typed.topic === topic;
  const shown = reduced ? topic.length : fresh ? typed.n : 0;
  const done = reduced ? STEPS.length : fresh ? typed.done : 0;

  return (
    <div className="relative grid gap-3 rounded-[28px] bg-surface p-3 md:grid-cols-[minmax(0,1fr)_auto]">
      {/* o mascote em pé na borda do cartão: curioso enquanto as etapas rodam, contente quando o vídeo sai */}
      <div aria-hidden className="pointer-events-none absolute -top-[59px] left-5 size-16 sm:-top-[89px] sm:left-8 sm:size-24">
        <Buddy mood={done >= STEPS.length ? "happy" : "curious"} />
      </div>

      {/* painel */}
      <div className="order-2 flex min-w-0 flex-col rounded-[20px] bg-bg2 p-5 text-left sm:p-7 md:order-1">
        <div className="flex items-center justify-between gap-4 font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
          <span>Novo vídeo</span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-ok pulse-dot" />
            agente local
          </span>
        </div>

        <div className="mt-5 rounded-2xl bg-surface2 px-4 py-4 sm:px-5">
          <p className="font-mono text-[11px] tracking-[0.08em] text-ghost uppercase">Tema</p>
          <p className="mt-1.5 min-h-[1.4em] text-[19px] font-medium sm:text-[22px]" aria-live="polite">
            {topic.slice(0, shown)}
            <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[3px] animate-pulse bg-accent" aria-hidden />
          </p>
        </div>

        <ol className="mt-5 grid flex-1 content-start gap-1.5" aria-label="Etapas">
          {STEPS.map(([name, meta, tint], n) => {
            const state = n < done ? "ok" : n === done ? "run" : "wait";
            return (
              <li
                key={name}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors duration-500"
                style={{ background: state === "wait" ? "transparent" : "var(--color-surface)" }}
              >
                <span
                  className="size-2.5 flex-none rounded-[3px] transition-all duration-500"
                  style={{ background: state === "wait" ? "var(--color-line)" : tint, transform: state === "run" ? "scale(1.35)" : "none" }}
                />
                <span className={`text-[15px] font-medium transition-colors ${state === "wait" ? "text-ghost" : "text-text"}`}>{name}</span>
                <span className="ml-auto font-mono text-[11px] text-muted">
                  {state === "ok" ? meta : state === "run" ? "rodando…" : "na fila"}
                </span>
              </li>
            );
          })}
        </ol>

        {clips[clip] && (
          <p className="mt-4 font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
            estilo · <span className="text-accent">{clips[clip].style}</span>
          </p>
        )}
      </div>

      {/* o quadro 9:16 */}
      <div className="order-1 grid h-[min(520px,62svh)] place-items-center overflow-hidden rounded-[20px] bg-accent px-6 py-6 md:order-2 md:h-[560px] md:px-10">
        <HeroFrame clips={clips} onIndex={onIndex} />
      </div>
    </div>
  );
}
