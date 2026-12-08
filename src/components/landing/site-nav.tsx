"use client";

import { springs } from "@usefluid/motion";
import { useSpring } from "@usefluid/motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MenuMorph } from "@/components/fluid/menu-morph/MenuMorph";
import { Buddy } from "./buddy";

// na ordem em que as seções aparecem na página
const LINKS = [
  ["#como", "Como funciona"],
  ["#estilos", "Estilos"],
  ["#instalar", "Baixar"],
  ["#duvidas", "Dúvidas"],
] as const;

const MENU_COLORS = { "--fluid-accent": "#26262b", "--fluid-on-accent": "#f4f4f5" } as React.CSSProperties;
// a borda da frente da pílula sai antes e a de trás vem depois: é o que dá o ar de líquido
const LEAD = { w: 34, z: 0.8 };
const TRAIL = { w: 17, z: 0.78 };
const ISLAND = { w: 15, z: 0.72 };

type Box = { left: number; right: number };

/**
 * Barra do topo: uma doca escura que cai do alto numa mola e se comporta como uma ilha. Rolando para
 * baixo ela encolhe até sobrar a marca e o botão; rolando para cima, ou com o ponteiro em cima, abre de
 * novo. A pílula laranja escorre até o link apontado e, sem ponteiro, até a seção que está na tela.
 */
export function SiteNav({ repo }: { repo: string }) {
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(false);
  const [compact, setCompact] = useState(false);
  const [peek, setPeek] = useState(false);
  const [active, setActive] = useState(-1);
  const [hover, setHover] = useState(-1);
  const [cta, setCta] = useState<"rest" | "hover" | "down">("rest");
  const [pill, setPill] = useState({ at: 0, from: 0 });
  const [layout, setLayout] = useState<{ boxes: Box[]; width: number }>({ boxes: [], width: 0 });

  const header = useRef<HTMLElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const pillEl = useRef<HTMLSpanElement>(null);
  const ctaEl = useRef<HTMLAnchorElement>(null);
  const hovering = useRef(false);

  const moveTo = (n: number) => setPill((p) => (p.at === n ? p : { at: n, from: p.at }));

  useEffect(() => {
    const sections = LINKS.map(([hash]) => document.querySelector(hash));
    let lastY = window.scrollY;

    const measure = () => {
      const el = nav.current;
      if (!el) return;
      const boxes = [...el.querySelectorAll("a")].map((a) => ({ left: a.offsetLeft, right: a.offsetLeft + a.offsetWidth }));
      setLayout((l) => (l.width === el.offsetWidth && l.boxes.length === boxes.length ? l : { boxes, width: el.offsetWidth }));
    };
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 240 || y < lastY - 4) setCompact(false);
      else if (y > lastY + 4 && y > 480) setCompact(true);
      lastY = y;

      const line = window.innerHeight * 0.4;
      const now = sections.findIndex((el) => {
        const r = el?.getBoundingClientRect();
        return r ? r.top <= line && r.bottom > line : false;
      });
      setActive(now);
      if (now >= 0 && !hovering.current) moveTo(now);
    };

    measure();
    onScroll();
    const first = requestAnimationFrame(() => setReady(true));
    const observer = new ResizeObserver(measure);
    if (nav.current) observer.observe(nav.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  // a doca cai do alto ao carregar
  useSpring(
    { y: ready ? 0 : -110 },
    ({ y }) => {
      if (header.current) header.current.style.transform = `translateY(${y}px)`;
    },
    springs.bouncy,
  );

  // a ilha: a faixa dos links abre e fecha em largura
  const open = !compact || peek;
  const measured = layout.width > 0;
  useSpring(
    { w: open ? layout.width : 0 },
    ({ w }) => {
      if (!wrap.current || !measured) return;
      wrap.current.style.width = `${Math.max(0, w)}px`;
      wrap.current.style.opacity = String(Math.min(1, Math.max(0, w / layout.width)));
    },
    { ...ISLAND, immediate: !measured },
  );

  // a pílula: cada borda na sua mola
  const box = layout.boxes[pill.at] ?? { left: 0, right: 0 };
  const movingRight = box.left >= (layout.boxes[pill.from]?.left ?? 0);
  const edges = useRef({ left: 0, right: 0 });
  const paint = () => {
    if (!pillEl.current) return;
    pillEl.current.style.left = `${edges.current.left}px`;
    pillEl.current.style.width = `${Math.max(0, edges.current.right - edges.current.left)}px`;
  };
  useSpring({ v: box.left }, ({ v }) => { edges.current.left = v; paint(); }, { ...(movingRight ? TRAIL : LEAD), immediate: !measured });
  useSpring({ v: box.right }, ({ v }) => { edges.current.right = v; paint(); }, { ...(movingRight ? LEAD : TRAIL), immediate: !measured });

  // o botão de baixar cede sob o dedo e volta com peso
  useSpring(
    { s: cta === "down" ? 0.93 : cta === "hover" ? 1.04 : 1 },
    ({ s }, velocity) => {
      if (!ctaEl.current) return;
      const stretch = Math.max(-0.05, Math.min(0.05, velocity.s * 0.03));
      ctaEl.current.style.transform = `scale(${s - stretch}, ${s + stretch})`;
    },
    springs.bouncy,
  );

  const lit = hover >= 0 ? hover : active;
  const mood = cta !== "rest" ? "happy" : hover >= 0 ? "curious" : "idle";

  return (
    <header ref={header} className="pointer-events-none fixed inset-x-0 top-3 z-50 px-3 sm:px-6" style={{ transform: "translateY(-110px)" }}>
      <div
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setPeek(true); }}
        onPointerLeave={() => setPeek(false)}
        onFocus={() => setPeek(true)}
        onBlur={() => setPeek(false)}
        className="pointer-events-auto mx-auto flex h-[60px] items-center gap-2 rounded-[22px] border border-white/10 bg-[#131315]/85 pr-2 pl-3 shadow-[0_18px_50px_-20px_rgb(0_0_0/.9)] backdrop-blur-xl md:w-fit"
      >
        <Link href="/" aria-label="Viral3D, início" className="flex items-center gap-1.5 pr-2 font-display text-[22px] leading-none font-bold tracking-[-0.04em]">
          <span className="block size-9 flex-none"><Buddy mood={mood} /></span>
          viral3d
        </Link>

        <div ref={wrap} className="hidden overflow-hidden md:block" inert={!open}>
          <nav
            ref={nav}
            aria-label="Seções"
            className="relative flex w-max items-center px-3"
            onPointerLeave={() => {
              hovering.current = false;
              setHover(-1);
              if (active >= 0) moveTo(active);
            }}
          >
            <span
              ref={pillEl}
              aria-hidden
              className={`absolute inset-y-0 my-auto h-9 rounded-[12px] bg-accent/15 transition-opacity duration-300 ${lit >= 0 ? "opacity-100" : "opacity-0"}`}
            />
            {LINKS.map(([href, label], n) => (
              <a
                key={href}
                href={href}
                aria-current={n === active ? "true" : undefined}
                onPointerEnter={() => {
                  hovering.current = true;
                  setHover(n);
                  moveTo(n);
                }}
                onFocus={() => moveTo(n)}
                className={`relative rounded-[12px] px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors duration-300 ${n === lit ? "text-accent" : "text-muted"}`}
              >
                {label}
              </a>
            ))}
          </nav>
        </div>

        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <a
            href={repo}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Viral3D no GitHub"
            className="hidden size-11 place-items-center rounded-[14px] text-muted transition-colors hover:bg-white/10 hover:text-text sm:grid"
          >
            <svg width="19" height="19" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.49c-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
            </svg>
          </a>
          <a
            ref={ctaEl}
            href="#instalar"
            onPointerEnter={(e) => { if (e.pointerType === "mouse") setCta("hover"); }}
            onPointerLeave={() => setCta("rest")}
            onPointerDown={() => setCta("down")}
            onPointerUp={() => setCta("rest")}
            onPointerCancel={() => setCta("rest")}
            className="inline-flex h-11 items-center gap-2 rounded-[14px] bg-accent px-4 text-[15px] font-semibold text-[#0b0b0c] will-change-transform sm:px-5"
          >
            Baixar
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M8 2v9M4 7.5 8 11l4-3.5M3 14h10" />
            </svg>
          </a>
          {/* no celular as seções ficam no menu: os três traços viram o cartão */}
          <div className="md:hidden" style={MENU_COLORS}>
            <MenuMorph
              open={menu}
              onOpenChange={setMenu}
              title="viral3d"
              label="Seções"
              items={[...LINKS.map(([href, label]) => ({ href, label })), { href: repo, label: "GitHub" }]}
            />
          </div>
        </div>
      </div>
    </header>
  );
}
