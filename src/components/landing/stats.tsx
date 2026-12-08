"use client";

import { useInView } from "@usefluid/motion/react";
import { useRef } from "react";
import { StatCounter } from "@/components/fluid/stat-counter/StatCounter";

/** Os números do app: cada um rola do zero quando a faixa entra na tela. */
export function Stats({ items }: { items: { label: string; value: number }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, 0.4);
  return (
    <div ref={ref} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {items.map((s) => (
        <StatCounter key={s.label} label={s.label} value={seen ? s.value : 0} locale="pt-BR" />
      ))}
    </div>
  );
}
