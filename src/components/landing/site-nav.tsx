"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

const LINKS = [
  ["#estilos", "Estilos"],
  ["#como", "Como funciona"],
  ["#instalar", "Baixar"],
  ["#duvidas", "Dúvidas"],
] as const;

/** Barra do topo: solta sobre o herói, vira uma cápsula laranja quando a página rola. */
export function SiteNav({ repo }: { repo: string }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const on = () => setStuck(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header data-stuck={stuck || undefined} className="group/nav pointer-events-none fixed inset-x-0 top-0 z-50 px-3 transition-[top] duration-500 data-[stuck]:top-3 sm:px-6">
      <div className="pointer-events-auto mx-auto flex h-[68px] max-w-full items-center gap-4 rounded-full px-3 transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] group-data-[stuck]/nav:h-[58px] group-data-[stuck]/nav:max-w-[1080px] group-data-[stuck]/nav:bg-accent group-data-[stuck]/nav:pl-2 group-data-[stuck]/nav:text-[#0b0b0c] sm:px-5">
        <span className="flex h-[44px] items-center rounded-full px-1 transition-all duration-500 group-data-[stuck]/nav:bg-[#0b0b0c] group-data-[stuck]/nav:px-4 group-data-[stuck]/nav:text-text">
          <Logo />
        </span>

        <nav aria-label="Seções" className="mx-auto hidden items-center gap-0.5 md:flex">
          {LINKS.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-full px-3.5 py-2 font-mono text-[12px] font-bold tracking-[0.08em] uppercase transition-colors hover:bg-white/15 group-data-[stuck]/nav:hover:bg-[#0b0b0c] group-data-[stuck]/nav:hover:text-text"
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <a
            href={repo}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-[40px] items-center gap-2 rounded-full border border-white/15 px-4 font-mono text-[12px] font-bold tracking-[0.08em] uppercase transition-colors hover:bg-white/10 group-data-[stuck]/nav:border-[#0b0b0c]/30 group-data-[stuck]/nav:hover:bg-[#0b0b0c] group-data-[stuck]/nav:hover:text-text sm:inline-flex"
          >
            <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.49c-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
            </svg>
            GitHub
          </a>
          <a
            href="#instalar"
            className="inline-flex h-[40px] items-center rounded-full bg-text px-5 font-mono text-[12px] font-bold tracking-[0.08em] text-[#0b0b0c] uppercase transition-[transform,box-shadow,background-color] duration-200 hover:-translate-x-[3px] hover:-translate-y-[3px] hover:bg-accent hover:shadow-[3px_3px_0_0_#f4f4f5] active:translate-0 active:shadow-none group-data-[stuck]/nav:bg-[#0b0b0c] group-data-[stuck]/nav:text-text group-data-[stuck]/nav:hover:bg-text group-data-[stuck]/nav:hover:text-[#0b0b0c] group-data-[stuck]/nav:hover:shadow-[3px_3px_0_0_#0b0b0c]"
          >
            Baixar
          </a>
        </div>
      </div>
    </header>
  );
}
