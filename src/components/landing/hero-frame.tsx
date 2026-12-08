"use client";

import { shapes } from "@usefluid/motion";
import { MorphPath, useReducedMotion } from "@usefluid/motion/react";
import { useEffect, useRef, useState } from "react";
import { FRAME_PATH, FRAME_RADIUS } from "./frame";

export type HeroClip = { slug: string; style: string; topic: string };

/**
 * O herói: um ponto (o tema) flui até virar o quadro 9:16 e o vídeo aparece dentro.
 * Depois os exemplos trocam devagar, como luz mudando na sala.
 */
export function HeroFrame({ clips, onIndex }: { clips: HeroClip[]; onIndex?: (i: number) => void }) {
  const reduced = useReducedMotion();
  const [shape, setShape] = useState(shapes.dot);
  const [ready, setReady] = useState(false);
  const [i, setI] = useState(0);
  const videos = useRef<(HTMLVideoElement | null)[]>([]);

  // o ponto vira quadro logo depois de pintar
  useEffect(() => {
    const t = setTimeout(() => setShape(FRAME_PATH), reduced ? 0 : 350);
    return () => clearTimeout(t);
  }, [reduced]);

  // troca de exemplo a cada 6 s; para quando a aba some
  useEffect(() => {
    if (!ready || reduced) return;
    let timer = setInterval(() => setI((n) => (n + 1) % clips.length), 6000);
    const vis = () => {
      clearInterval(timer);
      if (!document.hidden) timer = setInterval(() => setI((n) => (n + 1) % clips.length), 6000);
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [ready, reduced, clips.length]);

  useEffect(() => {
    onIndex?.(i);
  }, [i, onIndex]);

  useEffect(() => {
    videos.current.forEach((v, n) => {
      if (!v) return;
      if (n === i && ready) v.play().catch(() => {});
      else v.pause();
    });
  }, [i, ready]);

  const now = clips[i];
  return (
    <figure className="relative mx-auto aspect-[9/16] h-full max-h-full">
      <svg viewBox="26.25 0 67.5 120" className="absolute inset-0 size-full" aria-hidden>
        <MorphPath d={shape} fill="#0b0b0c" onRest={(d) => d === FRAME_PATH && setReady(true)} />
      </svg>
      <div
        className="absolute inset-0 overflow-hidden transition-opacity duration-700"
        style={{ borderRadius: FRAME_RADIUS, opacity: ready || reduced ? 1 : 0 }}
      >
        {clips.map((c, n) => (
          <video
            key={c.slug}
            ref={(el) => {
              videos.current[n] = el;
            }}
            src={`/videos/${c.slug}.mp4`}
            poster={`/videos/${c.slug}.jpg`}
            muted
            loop
            playsInline
            preload={n === 0 ? "auto" : "none"}
            className="absolute inset-0 size-full object-cover transition-opacity duration-[1600ms]"
            style={{ opacity: n === i ? 1 : 0 }}
            aria-hidden={n !== i}
          />
        ))}
      </div>
      <figcaption className="sr-only" aria-live="polite">
        Exemplo no estilo {now.style}: {now.topic}
      </figcaption>
    </figure>
  );
}
