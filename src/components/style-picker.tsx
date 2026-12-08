"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/panel/icons";
import { Button, IconButton, cx } from "@/components/panel/ui";
import { VIDEOS } from "@/lib/content";

/*
 * Escolha do estilo pelas capas (public/videos/<slug>.jpg), numa faixa que rola de lado.
 * O vídeo de exemplo só carrega quando a pessoa pede ("Ver exemplo").
 * Rádios nativos por baixo: setas do teclado trocam o estilo.
 */
export function StylePicker({ value, onChange }: { value: string; onChange: (style: string) => void }) {
  const current = VIDEOS.find((v) => v.style === value) ?? VIDEOS[0];
  const [example, setExample] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const name = useId();

  // a capa escolhida fica à vista na faixa (sem rolar a página: só a faixa anda)
  useEffect(() => {
    const box = strip.current;
    const tile = box?.querySelector<HTMLElement>(`[data-slug="${current.slug}"]`);
    if (!box || !tile) return;
    const left = tile.offsetLeft - box.clientWidth / 2 + tile.clientWidth / 2;
    box.scrollTo({ left, behavior: first.current ? "auto" : "smooth" });
    first.current = false;
  }, [current.slug]);

  function page(dir: 1 | -1) {
    const box = strip.current;
    if (box) box.scrollBy({ left: dir * box.clientWidth * 0.8, behavior: "smooth" });
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div className="group/strip relative min-w-0">
        <div
          ref={strip}
          role="radiogroup"
          aria-label="Estilo do vídeo"
          className="-mx-1 flex snap-x snap-mandatory scroll-px-1 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {VIDEOS.map((v) => {
            const on = v.slug === current.slug;
            return (
              <label key={v.slug} data-slug={v.slug} title={v.style} className="relative w-16 flex-none cursor-pointer snap-start">
                <input type="radio" name={name} value={v.style} checked={on} onChange={() => onChange(v.style)} className="peer sr-only" />
                <span
                  className={cx(
                    "relative block aspect-[9/16] overflow-hidden rounded-lg bg-s2 transition-[box-shadow,opacity] duration-150",
                    "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg",
                    on ? "shadow-[0_0_0_2px_var(--color-fg)]" : "opacity-80 shadow-[0_0_0_1px_var(--color-edge2)] hover:opacity-100 hover:shadow-[0_0_0_1px_var(--color-edge3)]",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- capas estáticas de public/ */}
                  <img src={`/videos/${v.slug}.jpg`} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-1.5 pt-5 pb-1.5 text-cap leading-[14px] font-medium text-white">
                    {v.style}
                  </span>
                  {on && (
                    <span className="absolute top-1 right-1 grid size-[18px] place-items-center rounded-full bg-fg text-on-accent">
                      <Icon name="check" size={12} />
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
        {/* setas para quem usa mouse (no toque, arrasta-se a faixa) */}
        <div className="pointer-events-none absolute inset-y-1 -left-1 hidden w-10 items-center bg-gradient-to-r from-s1 to-transparent pointer-fine:flex">
          <IconButton icon="chevron-left" label="Estilos anteriores" size="sm" variant="secondary" className="pointer-events-auto opacity-0 transition-opacity group-hover/strip:opacity-100 focus-visible:opacity-100" onClick={() => page(-1)} type="button" />
        </div>
        <div className="pointer-events-none absolute inset-y-1 -right-1 hidden w-10 items-center justify-end bg-gradient-to-l from-s1 to-transparent pointer-fine:flex">
          <IconButton icon="chevron-right" label="Mais estilos" size="sm" variant="secondary" className="pointer-events-auto opacity-0 transition-opacity group-hover/strip:opacity-100 focus-visible:opacity-100" onClick={() => page(1)} type="button" />
        </div>
      </div>

      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-ui font-medium text-fg">{current.style}</div>
          <p className="mt-0.5 line-clamp-2 text-cap text-fg3">{current.desc}</p>
        </div>
        <Button type="button" size="sm" variant="ghost" icon={example ? "x" : "play"} aria-expanded={example} onClick={() => setExample((e) => !e)} className="sm:-mr-2">
          {example ? "Fechar" : "Ver exemplo"}
        </Button>
      </div>

      {example && (
        <div className="flex items-start gap-4 rounded-xl border border-edge bg-bg p-3">
          <video
            key={current.slug}
            src={`/videos/${current.slug}.mp4`}
            poster={`/videos/${current.slug}.jpg`}
            autoPlay
            muted
            loop
            playsInline
            className="aspect-[9/16] w-28 flex-none rounded-lg bg-black object-cover sm:w-32"
          />
          <div className="min-w-0 pt-1">
            <div className="text-ui font-medium text-fg">Exemplo em {current.style}</div>
            <p className="mt-1 text-cap text-fg3">Tema: {current.topic}</p>
            <p className="mt-3 text-cap text-fg3">Sem som. Seu vídeo sai com a narração e as legendas.</p>
          </div>
        </div>
      )}
    </div>
  );
}
