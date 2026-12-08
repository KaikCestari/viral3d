"use client";

import { useEffect, useRef, useState } from "react";
import { FRAME_RADIUS } from "./frame";

export type StyleItem = { slug: string; style: string; topic: string; desc: string; hasSound: boolean };

/** A coisa viva da página: escolha um estilo e o quadro toca aquele vídeo, com ou sem narração. */
export function Showcase({ items }: { items: StyleItem[] }) {
  const [i, setI] = useState(0);
  const [sound, setSound] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const v = items[i];
  const src = sound && v.hasSound ? `/videos/${v.slug}-som.mp4` : `/videos/${v.slug}.mp4`;

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.muted = !sound;
    el.play().catch(() => {});
  }, [src, sound]);

  return (
    <div className="grid gap-10 md:min-h-[88svh] md:grid-cols-2 md:gap-0">
      <div className="grid place-items-center rounded-[20px] bg-surface p-6 md:p-10">
        <div className="relative aspect-[9/16] w-full max-w-[min(360px,42svh)] overflow-hidden bg-bg" style={{ borderRadius: FRAME_RADIUS }}>
          <video
            ref={video}
            key={src}
            src={src}
            poster={`/videos/${v.slug}.jpg`}
            muted={!sound}
            loop
            playsInline
            autoPlay
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      </div>

      <div className="flex flex-col justify-between gap-10 md:pl-12">
        <div role="tablist" aria-label="Estilos" className="flex flex-wrap gap-x-5 gap-y-2 text-[17px]">
          {items.map((it, n) => (
            <button
              key={it.slug}
              role="tab"
              aria-selected={n === i}
              onClick={() => setI(n)}
              className={`cursor-pointer rounded-full py-1 transition-colors ${n === i ? "font-semibold text-accent" : "text-muted hover:text-text"}`}
            >
              {it.style}
            </button>
          ))}
        </div>

        <div>
          <h3 className="font-display text-[clamp(26px,2.4vw,36px)] leading-[.95] font-bold tracking-[-0.04em]">{v.style}</h3>
          <p className="mt-3 text-[17px] text-muted">Tema: {v.topic}</p>
          <p className="mt-8 max-w-[38ch] text-[17px] leading-relaxed">{v.desc}</p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setSound((s) => !s)}
            disabled={!v.hasSound}
            className="h-[72px] cursor-pointer rounded-[20px] bg-accent px-5 text-left text-[17px] font-semibold text-[#0b0b0c] transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sound ? "Tirar o som" : v.hasSound ? "Ouvir a narração" : "Sem narração"}
          </button>
          <button
            onClick={() => setI((n) => (n + 1) % items.length)}
            className="h-[72px] cursor-pointer rounded-[20px] bg-surface2 px-5 text-left text-[17px] font-semibold transition hover:bg-[#2c2c31] active:scale-[.98]"
          >
            Próximo estilo
          </button>
        </div>
      </div>
    </div>
  );
}
