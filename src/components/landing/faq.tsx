"use client";

import { MorphPath } from "@usefluid/motion/react";
import { useState, type ReactNode } from "react";
import { icons } from "@/components/fluid/icon-morph/IconMorph";
import { Reveal } from "@/components/landing-client";
import { Buddy } from "./buddy";

/**
 * Dúvidas: uma pergunta aberta por vez, com o "+" virando "×". O mascote ao lado acompanha o ponteiro,
 * fica curioso quando você chega nas perguntas e contente quando abre uma.
 */
export function Faq({ items, children }: { items: [string, string][]; children: ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  const [near, setNear] = useState(false);
  const mood = open !== null ? "happy" : near ? "curious" : "idle";

  return (
    <>
      <div className="md:sticky md:top-24 md:col-span-4 md:self-start">
        {children}
        <div className="mt-6 size-24 md:mt-10 md:size-[150px]">
          <Buddy mood={mood} />
        </div>
      </div>

      <Reveal className="md:col-span-8">
        <div className="grid gap-2" onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)}>
          {items.map(([q, a], n) => {
            const isOpen = open === n;
            return (
              <div key={q} className={`rounded-[20px] transition-colors duration-300 ${isOpen ? "bg-accent text-[#0b0b0c]" : "bg-surface"}`}>
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${n}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-a-${n}`}
                    onClick={() => setOpen(isOpen ? null : n)}
                    className="flex min-h-[72px] w-full cursor-pointer items-center justify-between gap-6 rounded-[20px] px-6 py-4 text-left text-[19px] font-medium"
                  >
                    {q}
                    <svg viewBox="0 0 120 120" className="size-5 flex-none" aria-hidden>
                      <MorphPath d={isOpen ? icons.close : icons.plus} fill="currentColor" config={{ w: 20, z: 0.76, points: 96 }} />
                    </svg>
                  </button>
                </h3>
                <div
                  id={`faq-a-${n}`}
                  role="region"
                  aria-labelledby={`faq-q-${n}`}
                  inert={!isOpen}
                  className="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
                  style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-[52ch] px-6 pb-6 text-[17px] leading-relaxed">{a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Reveal>
    </>
  );
}
