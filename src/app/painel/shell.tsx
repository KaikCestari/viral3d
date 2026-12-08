"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Logo } from "@/components/logo";
import { Dialog, NewVideoButton, Toaster, requestNewVideo } from "@/components/panel/client";
import { Icon, type IconName } from "@/components/panel/icons";
import { cx } from "@/components/panel/ui";

/*
 * Moldura do painel.
 * - Computador (a partir de 1024 px): barra lateral fixa com a marca, "Novo vídeo" (tecla N), a navegação
 *   em dois grupos, o que está rodando, o estado do agente e a conta.
 * - Celular e tablet: barra de cima fina (marca e estado) e barra de baixo com Produção, Biblioteca,
 *   Novo vídeo, Postagens e "Mais" (folha com o resto do menu, o estado do agente e a conta).
 * Os blocos que leem o banco (estado, atividade, conta) chegam prontos do layout, como slots.
 */

type NavItem = { href: string; label: string; icon: IconName };

/** Telas do painel. O título de cada tela (PageHeader) deve ser igual ao `label` daqui. */
export const NAV_MAIN: NavItem[] = [
  { href: "/painel", label: "Produção", icon: "reel" },
  { href: "/painel/biblioteca", label: "Biblioteca", icon: "library" },
  { href: "/painel/fluxo", label: "Postagens", icon: "send" },
];
export const NAV_SETTINGS: NavItem[] = [
  { href: "/painel/conectores", label: "Conectores", icon: "plug" },
  { href: "/painel/voz", label: "Voz", icon: "waveform" },
  { href: "/painel/perfis", label: "Perfis", icon: "at" },
  { href: "/painel/conta", label: "Conta", icon: "sliders" },
];
/** compatibilidade: a lista inteira, na ordem do menu */
export const NAV = [...NAV_MAIN, ...NAV_SETTINGS];

// páginas de detalhe de cada conector contam como "Conectores" no menu
const CONNECTOR_PATHS = ["/painel/conectores", "/painel/computador", "/painel/navegador"];

function isActive(path: string, href: string) {
  if (href === "/painel") return path === "/painel" || path.startsWith("/painel/video");
  if (href === "/painel/conectores") return CONNECTOR_PATHS.some((p) => path.startsWith(p));
  return path === href || path.startsWith(`${href}/`);
}

/** Tecla N abre um vídeo novo (fora de campos de texto e sem diálogo aberto). */
function useNewVideoKey() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector("dialog[open], [popover]:popover-open")) return;
      e.preventDefault();
      requestNewVideo(router, pathname);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, pathname]);
}

/** Ao voltar para a aba (ou desbloquear o celular), busca o estado novo do servidor. */
function useRefreshOnReturn() {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    last.current = Date.now();
    function onVisible() {
      if (document.visibilityState !== "visible" || Date.now() - last.current < 15_000) return;
      last.current = Date.now();
      router.refresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);
}

/**
 * Enquanto alguma etapa roda, mantém a moldura (e a tela aberta) em dia a cada 10 s.
 * A tela de produção e o estúdio já se atualizam sozinhos; lá isto não faz nada.
 */
export function AutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const selfPolling = pathname === "/painel" || pathname.startsWith("/painel/video/");
  useEffect(() => {
    if (!active || selfPolling) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 10_000);
    return () => clearInterval(t);
  }, [active, selfPolling, router]);
  return null;
}

function NavLink({ item, path, large = false, onNavigate }: { item: NavItem; path: string; large?: boolean; onNavigate?: () => void }) {
  const active = isActive(path, item.href);
  return (
    <Link href={item.href} className={cx("ui-nav-item", large && "ui-nav-item-lg")} aria-current={active ? "page" : undefined} onClick={onNavigate}>
      <Icon name={item.icon} size={large ? 20 : 16} className={active ? "text-fg" : "text-fg3"} />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

function TabLink({ item, path }: { item: NavItem; path: string }) {
  const active = isActive(path, item.href);
  return (
    <Link href={item.href} className="ui-tab-item" aria-current={active ? "page" : undefined}>
      <Icon name={item.icon} size={20} />
      <span className="max-w-full truncate px-0.5">{item.label}</span>
    </Link>
  );
}

export function PanelShell({
  children,
  status,
  activity,
  chip,
  account,
}: {
  children: ReactNode;
  /** estado do agente e IA padrão (barra lateral e folha "Mais") */
  status: ReactNode;
  /** etapas rodando agora (barra lateral) */
  activity?: ReactNode;
  /** selo da barra de cima no celular */
  chip?: ReactNode;
  /** nome da pessoa e "Sair" (barra lateral e folha "Mais") */
  account: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [more, setMore] = useState(false);
  useNewVideoKey();
  useRefreshOnReturn();

  // a folha fecha ao trocar de tela (inclusive pelo voltar do navegador)
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setMore(false);
  }

  const moreActive = NAV_SETTINGS.some((n) => isActive(path, n.href));

  return (
    <div className="panel min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <a href="#conteudo" className="ui-skip">Pular para o conteúdo</a>

      {/* barra lateral (computador) */}
      <aside className="ui-sidebar" aria-label="Menu do painel">
        <div className="flex h-12 flex-none items-center px-2">
          <Logo href="/painel" className="h-11" />
        </div>

        <div className="mt-3 px-0.5">
          <NewVideoButton block kbd size="sm" className="justify-start" />
        </div>

        <nav aria-label="Telas" className="mt-5 grid gap-0.5">
          {NAV_MAIN.map((n) => (
            <NavLink key={n.href} item={n} path={path} />
          ))}
        </nav>
        <nav aria-labelledby="nav-ajustes" className="mt-6 grid gap-0.5">
          <span id="nav-ajustes" className="px-2 pb-1 text-cap text-fg3">Ajustes</span>
          {NAV_SETTINGS.map((n) => (
            <NavLink key={n.href} item={n} path={path} />
          ))}
        </nav>

        <div className="mt-auto grid grid-cols-[minmax(0,1fr)] gap-2 pt-6">
          {activity}
          {status}
          <div className="mt-1 border-t border-edge pt-2">{account}</div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* barra de cima (celular e tablet) */}
        <header className="ui-topbar lg:hidden">
          <Logo href="/painel" className="h-11" />
          <div className="flex min-w-0 items-center">{chip}</div>
        </header>

        <main id="conteudo" tabIndex={-1} className="ui-main outline-none">
          {children}
        </main>
      </div>

      {/* barra de baixo (celular e tablet) */}
      <nav className="ui-tabbar lg:hidden" aria-label="Telas">
        <TabLink item={NAV_MAIN[0]} path={path} />
        <TabLink item={NAV_MAIN[1]} path={path} />
        <div className="grid place-items-center">
          <button type="button" className="ui-tab-create" aria-label="Novo vídeo" title="Novo vídeo" onClick={() => requestNewVideo(router, path)}>
            <Icon name="plus" size={22} />
          </button>
        </div>
        <TabLink item={NAV_MAIN[2]} path={path} />
        <button type="button" className="ui-tab-item" aria-haspopup="dialog" aria-expanded={more} aria-current={moreActive && !more ? "page" : undefined} onClick={() => setMore(true)}>
          <Icon name="menu" size={20} />
          <span>Mais</span>
        </button>
      </nav>

      <Dialog open={more} onClose={() => setMore(false)} title="Menu" closeLabel="Fechar menu">
        <nav aria-label="Ajustes" className="-mx-1 grid gap-0.5">
          {NAV_SETTINGS.map((n) => (
            <NavLink key={n.href} item={n} path={path} large onNavigate={() => setMore(false)} />
          ))}
        </nav>
        <div className="mt-4 grid gap-2">
          {status}
          <div className="border-t border-edge pt-2">{account}</div>
        </div>
      </Dialog>

      <Toaster />
    </div>
  );
}
