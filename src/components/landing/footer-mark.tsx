"use client";

import { useInView } from "@usefluid/motion/react";
import { useRef } from "react";
import { ShapeMorph } from "@/components/fluid/shape-morph/ShapeMorph";
import { FRAME_PATH } from "./frame";

/** A marca do rodapé: passa por algumas formas e pousa no quadro 9:16 quando aparece na tela. */
export function FooterMark() {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, 0.6);
  return (
    <span ref={ref} className="inline-block size-12 flex-none text-accent">
      <ShapeMorph logo={FRAME_PATH} play={seen} className="size-full" />
    </span>
  );
}
