"use client";

import { useEffect, useRef, useState } from "react";
import { IconMorph, icons } from "@/components/fluid/icon-morph/IconMorph";
import { SpringButton } from "@/components/fluid/spring-button/SpringButton";
import { SpringSwitch } from "@/components/fluid/spring-switch/SpringSwitch";
import { FRAME_RADIUS } from "./frame";

export type StyleItem = { slug: string; style: string; topic: string; desc: string; hasSound: boolean };

/** A coisa viva da página: escolha um estilo e o quadro toca aquele vídeo, com ou sem narração. */
export function Showcase({ items }: { items: StyleItem[] }) {
  const [i, setI] = useState(0);
  const [sound, setSound] = useState(false);
  const [playing, setPlaying] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const v = items[i];
  const src = sound && v.hasSound ? `/videos/${v.slug}-som.mp4` : `/videos/${v.slug}.mp4`;

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.muted = !sound;
    if (playing) el.play().catch(() => {});
    else el.pause();
  }, [src, sound, playing]);

  const show = (n: number) => {
    setI(n);
    setPlaying(true);
  };

  return (
    <div className="grid gap-10 md:min-h-[88svh] md:grid-cols-2 md:gap-0">
      <div className="order-2 grid place-items-center rounded-[20px] bg-surface p-6 md:order-none md:p-10">
        <div className="relative aspect-[9/16] w-full max-w-[min(250px,60vw)] md:max-w-[min(360px,42svh)] overflow-hidden bg-bg" style={{ borderRadius: FRAME_RADIUS }}>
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
          <IconMorph
            on={playing}
            off={icons.play}
            onIcon={icons.pause}
            label={playing ? "Pausar o vídeo" : "Tocar o vídeo"}
            onClick={() => setPlaying((p) => !p)}
            className="absolute right-4 bottom-4"
          />
        </div>
      </div>

      <div className="contents md:flex md:flex-col md:justify-between md:gap-10 md:pl-12">
        <div role="tablist" aria-label="Estilos" className="order-1 -mx-4 flex gap-x-5 gap-y-2 overflow-x-auto px-4 text-[17px] [scrollbar-width:none] md:order-none md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
          {items.map((it, n) => (
            <button
              key={it.slug}
              role="tab"
              aria-selected={n === i}
              onClick={() => show(n)}
              className={`flex-none cursor-pointer rounded-full py-1 whitespace-nowrap transition-colors ${n === i ? "font-semibold text-accent" : "text-muted hover:text-text"}`}
            >
              {it.style}
            </button>
          ))}
        </div>

        <div className="order-3 md:order-none">
          <h3 className="font-display text-[clamp(26px,2.4vw,36px)] leading-[.95] font-bold tracking-[-0.04em]">{v.style}</h3>
          <p className="mt-3 text-[17px] text-muted">Tema: {v.topic}</p>
          <p className="mt-8 max-w-[38ch] text-[17px] leading-relaxed">{v.desc}</p>
        </div>

        <div className="order-4 flex min-h-[80px] flex-wrap md:order-none items-center justify-between gap-4 rounded-[24px] bg-surface py-3 pr-3 pl-5">
          {v.hasSound ? (
            <SpringSwitch label="Ouvir a narração" checked={sound} onChange={setSound} />
          ) : (
            <span className="text-[15px] text-muted">Este exemplo não tem narração</span>
          )}
          <SpringButton variant="quiet" onClick={() => show((i + 1) % items.length)}>Próximo estilo</SpringButton>
        </div>
      </div>
    </div>
  );
}
