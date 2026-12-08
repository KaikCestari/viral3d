"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "@usefluid/motion/react";

/** A faixa do topo do cartão: as etapas do vídeo acendendo uma depois da outra, em laço. */
export function PipelineBand({ steps }: { steps: { name: string; tint: string }[] }) {
  const reduced = useReducedMotion();
  const [lit, setLit] = useState(steps.length);
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => setLit((n) => (n >= steps.length + 3 ? 1 : n + 1)), 700);
    return () => clearInterval(t);
  }, [reduced, steps.length]);
  return (
    <ol className="grid grid-cols-8 gap-1 sm:gap-1.5" aria-label="Etapas de cada vídeo">
      {steps.map((s, n) => {
        const on = n < lit;
        return (
          <li
            key={s.name}
            className="flex h-10 items-end rounded-[8px] px-2 pb-1.5 sm:h-14 text-[14px] font-semibold transition-[background-color,color] duration-500"
            style={{ background: on ? s.tint : "var(--color-surface2)", color: on ? "#0b0b0c" : "var(--color-muted)" }}
          >
            <span className="sr-only sm:not-sr-only">{s.name}</span>
          </li>
        );
      })}
    </ol>
  );
}
