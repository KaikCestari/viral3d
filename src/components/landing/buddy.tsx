"use client";

import { Mascot } from "@/components/fluid/mascot/Mascot";
import type { MascotObject } from "@/components/fluid/mascot/objects";
import type { Mood } from "@/components/fluid/pet/Pet";

/**
 * O bonequinho do Viral3D: o quadro vertical 9:16 de todo vídeo, com dois pezinhos e o "play" de topete.
 * Desenhado na caixa 120×120 do Fluid; as partes não se encostam (onde encostam vira furo).
 */
export const BUDDY: MascotObject = {
  id: "viral3d",
  name: { en: "Frame", pt: "Quadrinho" },
  d: [
    // corpo e pés, num contorno só
    "M44 24H76Q88 24 88 36V88Q88 100 76 100V106Q76 112 70 112H68Q62 112 62 106V100H58V106Q58 112 52 112H50Q44 112 44 106V100Q32 100 32 88V36Q32 24 44 24Z",
    // topete: o play
    "M54 5L68 12.5L54 20Z",
  ].join(""),
  eyes: { x: 60, y: 56, gap: 14, size: 1.15 },
  color: "#ff5b1f",
  words: ["video", "vídeo", "reels", "shorts", "tiktok"],
};

/** O mascote, do tamanho da caixa em que for colocado. Os olhos seguem o ponteiro. */
export function Buddy({ mood = "idle", className }: { mood?: Mood; className?: string }) {
  return <Mascot object={BUDDY} mood={mood} color="var(--fluid-accent)" follow className={className} />;
}
