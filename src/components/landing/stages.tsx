"use client";

import { useInView } from "@usefluid/motion/react";
import { useRef } from "react";
import { SpringBars } from "@/components/fluid/spring-bars/SpringBars";
import { StatCounter } from "@/components/fluid/stat-counter/StatCounter";

export type Stage = { name: string; time: string; minutes: number; color: string; text: string };

const MINUTES = { style: "unit", unit: "minute", unitDisplay: "short", maximumFractionDigits: 1 } as const;

/** Para onde vai o tempo de um vídeo: o total rola até o valor e as barras sobem quando a seção aparece. */
export function Stages({ stages }: { stages: Stage[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, 0.25);
  const total = stages.reduce((sum, s) => sum + s.minutes, 0);
  const longest = Math.max(...stages.map((s) => s.minutes));

  return (
    <div ref={ref} className="grid gap-3 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="grid content-start gap-3">
        <StatCounter label="Tempo aproximado, do tema ao vídeo de 45 s" value={seen ? total : 0} format={MINUTES} locale="pt-BR" />
        <SpringBars
          label="Minutos por etapa"
          data={stages.map((s) => ({ label: s.name, value: seen ? s.minutes : 0, color: s.color }))}
          max={longest}
          format={MINUTES}
          locale="pt-BR"
        />
      </div>

      <ol className="grid content-start gap-px overflow-hidden rounded-[24px] bg-line">
        {stages.map((s, n) => (
          <li key={s.name} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1 bg-surface p-6 md:p-7">
            <span className="row-span-2 mt-1 grid size-9 place-items-center rounded-[10px] font-mono text-[13px] font-bold text-[#0b0b0c]" style={{ background: s.color }}>
              {n + 1}
            </span>
            <h3 className="flex flex-wrap items-baseline gap-x-3 font-display text-[22px] font-extrabold tracking-[-0.01em]">
              {s.name}
              <span className="font-mono text-[12px] font-normal tracking-normal text-muted">{s.time}</span>
            </h3>
            <p className="max-w-[46ch] text-[16px] leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
