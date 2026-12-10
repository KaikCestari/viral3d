"use client";

import { Mascot } from "@/components/fluid/mascot/Mascot";
import type { MascotObject } from "@/components/fluid/mascot/objects";
import type { Mood } from "@/components/fluid/pet/Pet";

/** O mascote: o quadro 9:16 com pés e o "play" de topete, na caixa 120×120 do Fluid (partes que se encostam viram furo). */
export const BUDDY: MascotObject = {
  id: "viral3d",
  name: { en: "Frame", pt: "Quadrinho" },
  d: [
    "M44 24H76Q88 24 88 36V88Q88 100 76 100V106Q76 112 70 112H68Q62 112 62 106V100H58V106Q58 112 52 112H50Q44 112 44 106V100Q32 100 32 88V36Q32 24 44 24Z",
    "M54 5L68 12.5L54 20Z",
  ].join(""),
  eyes: { x: 60, y: 56, gap: 14, size: 1.15 },
  color: "#ff5b1f",
  words: ["video", "vídeo", "reels", "shorts", "tiktok"],
};

/** Os olhos seguem o ponteiro. */
export function Buddy({ mood = "idle", className }: { mood?: Mood; className?: string }) {
  return <Mascot object={BUDDY} mood={mood} color="var(--fluid-accent)" follow className={className} />;
}
