"use client";

import { useSequence } from "@usefluid/motion/react";
import { TextReveal } from "@/components/fluid/text-reveal/TextReveal";

/** O título do herói: a primeira frase entra letra por letra e a resposta, em laranja, vem logo depois. */
export function HeroTitle({ first, second }: { first: string; second: string }) {
  const step = useSequence([0, 0.55]);
  return (
    <>
      <span className="block"><TextReveal text={first} /></span>
      <span className="block text-accent"><TextReveal text={second} play={step >= 1} /></span>
    </>
  );
}
