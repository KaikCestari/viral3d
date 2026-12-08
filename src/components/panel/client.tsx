"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { Icon, type IconName } from "./icons";
import { Button, IconButton, Spinner, buttonClass, cx, type Tone } from "./ui";

/*
 * Peças do painel que precisam de JavaScript. Use só dentro de componentes de cliente ("use client"),
 * ou passe-as prontas de um componente de servidor (elas mesmas já são de cliente).
 *
 *   Diálogo (elemento <dialog> nativo; no celular vira folha que sobe de baixo):
 *   const [open, setOpen] = useState(false);
 *   <Dialog open={open} onClose={() => setOpen(false)} title="Apagar vídeo?" description="Isso não tem volta." size="sm"
 *     footer={<><Button onClick={() => setOpen(false)}>Cancelar</Button><Button variant="danger">Apagar</Button></>}>
 *     …conteúdo…
 *   </Dialog>
 *   Esc, o X e um toque fora fecham (chamam onClose). Se a tela for escondida pela navegação (o Next guarda
 *   as telas visitadas), o diálogo some junto e reaparece aberto quando a pessoa voltar.
 *
 *   Menu (popover nativo, posicionado sob o botão; setas do teclado andam pelos itens):
 *   <Menu label="Mais ações">
 *     <MenuItem icon="edit" onSelect={() => …}>Editar</MenuItem>
 *     <MenuItem icon="download" href={video_url} download>Baixar</MenuItem>
 *     <MenuSeparator />
 *     <form action={deleteVideo}><input type="hidden" name="id" value={id} /><MenuItem icon="trash" danger type="submit">Apagar</MenuItem></form>
 *   </Menu>
 *
 *   Botão de envio de formulário com estado de espera (lê o <form action={…}> em volta):
 *   <SubmitButton variant="primary" pendingLabel="Salvando…">Salvar</SubmitButton>
 *
 *   Recado que some sozinho (o <Toaster /> já está montado pela moldura):
 *   toast("Configurações salvas", { tone: "ok" });   toast("Não consegui salvar", { tone: "error" });
 *   Erro que a pessoa precisa ler ou corrigir fica na tela, num <Notice> (./ui), não em toast.
 *
 *   Novo vídeo (a ação principal do produto, disponível em todas as telas):
 *   <NewVideoButton />                       botão pronto (abre o formulário em /painel)
 *   requestNewVideo(router, pathname)        para chamar de outro lugar
 *   useNewVideoRequest(() => setOpen(true))  na tela /painel: abre o formulário quando pedirem
 *   NEW_VIDEO_HREF ("/painel?novo=1")        link simples, de qualquer tela
 */

/* ------------------------------------------------------------------ diálogo */

export function Dialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  footer,
  children,
  className,
  closeLabel = "Fechar",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** sm 400 · md 520 · lg 760 · xl 1040 px (no celular, sempre a largura toda) */
  size?: "sm" | "md" | "lg" | "xl";
  /** botões do rodapé; o principal por último (fica à direita) */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const onCloseRef = useRef(onClose);
  // fechado por nós ao esconder a tela: não é a pessoa fechando, então não avisa o onClose
  const hiding = useRef(false);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // a tela ficou escondida (navegação) ou o diálogo saiu da página: tira da camada de cima.
  // Quando a tela volta, o efeito acima abre de novo se `open` ainda for true.
  useLayoutEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) {
        hiding.current = true;
        d.close();
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={cx("ui-dialog", size !== "md" && `ui-dialog-${size}`, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => {
        if (hiding.current) hiding.current = false;
        else onCloseRef.current();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onCloseRef.current();
      }}
      onClick={(e) => {
        // toque no fundo escuro (fora da caixa) fecha
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!inside) onCloseRef.current();
        }
      }}
    >
      {open && (
        <>
          <div className="ui-dialog-head">
            <div className="min-w-0 pt-1">
              <h2 id={titleId} className="text-lead font-semibold text-fg">{title}</h2>
              {description && <p id={descId} className="mt-1 text-ui text-fg2">{description}</p>}
            </div>
            <IconButton icon="x" label={closeLabel} size="sm" onClick={() => onCloseRef.current()} />
          </div>
          <div className="ui-dialog-body">{children}</div>
          {footer && <div className="ui-dialog-foot">{footer}</div>}
        </>
      )}
    </dialog>
  );
}

/* ------------------------------------------------------------------ menu */

const MenuCtx = createContext<{ close: () => void }>({ close: () => {} });

export function Menu({
  label,
  icon = "more",
  trigger,
  align = "end",
  className,
  children,
}: {
  /** nome do botão para leitores de tela e dica ao passar o mouse */
  label: string;
  /** ícone do botão padrão (ghost, pequeno) */
  icon?: IconName;
  /** troca o botão padrão por um botão com texto: { text: "Ordenar", icon?: "filter", variant?: "secondary" } */
  trigger?: { text: ReactNode; icon?: IconName; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" };
  /** de que lado do botão o menu se alinha */
  align?: "start" | "end";
  className?: string;
  children: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect();
    const m = pop.current;
    if (!b || !m) return;
    const mw = m.offsetWidth;
    const mh = m.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = align === "end" ? b.right - mw : b.left;
    left = Math.max(8, Math.min(left, vw - mw - 8));
    let top = b.bottom + 4;
    if (top + mh > vh - 8 && b.top - mh - 4 > 8) top = b.top - mh - 4;
    m.style.left = `${Math.round(left)}px`;
    m.style.top = `${Math.round(top)}px`;
  }, [align]);

  const close = useCallback(() => {
    try {
      pop.current?.hidePopover();
    } catch {
      /* já fechado */
    }
  }, []);

  useEffect(() => {
    const m = pop.current;
    if (!m) return;
    const onToggle = (e: Event) => {
      const isOpen = (e as ToggleEvent).newState === "open";
      setOpen(isOpen);
      if (isOpen) {
        place();
        m.querySelector<HTMLElement>("[role=menuitem]:not([aria-disabled=true])")?.focus();
      }
    };
    m.addEventListener("toggle", onToggle);
    return () => m.removeEventListener("toggle", onToggle);
  }, [place]);

  useEffect(() => {
    if (!open) return;
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, place]);

  // tela escondida pela navegação: fecha
  useLayoutEffect(() => () => close(), [close]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(pop.current?.querySelectorAll<HTMLElement>("[role=menuitem]:not([aria-disabled=true])") ?? []);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") items[(i + 1) % items.length].focus();
    else if (e.key === "ArrowUp") items[(i - 1 + items.length) % items.length].focus();
    else if (e.key === "Home") items[0].focus();
    else if (e.key === "End") items[items.length - 1].focus();
    else if (e.key === "Tab") close();
    else return;
    e.preventDefault();
  }

  return (
    <MenuCtx.Provider value={{ close }}>
      <button
        ref={btn}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={trigger ? undefined : label}
        title={trigger ? undefined : label}
        className={cx(buttonClass({ variant: trigger?.variant ?? "ghost", size: trigger?.size ?? "sm", iconOnly: !trigger }), className)}
      >
        {trigger ? (
          <>
            {trigger.icon && <Icon name={trigger.icon} />}
            {trigger.text}
            <Icon name="chevron-down" size={14} className="-mr-0.5 text-fg3" />
          </>
        ) : (
          <Icon name={icon} />
        )}
      </button>
      <div ref={pop} id={id} popover="auto" role="menu" aria-label={label} className="ui-menu" onKeyDown={onKeyDown}>
        {children}
      </div>
    </MenuCtx.Provider>
  );
}

/** Item de menu: botão (onSelect, ou type="submit" dentro de um form) ou link (href). Fecha o menu ao escolher. */
export function MenuItem({
  icon,
  danger = false,
  href,
  download,
  external = false,
  onSelect,
  disabled = false,
  type = "button",
  hint,
  children,
}: {
  icon?: IconName;
  danger?: boolean;
  href?: string;
  download?: boolean | string;
  external?: boolean;
  onSelect?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  /** texto curto à direita (um atalho, um valor) */
  hint?: ReactNode;
  children: ReactNode;
}) {
  const { close } = useContext(MenuCtx);
  const cls = cx("ui-menu-item", danger && "ui-menu-danger");
  const content = (
    <>
      {icon && <Icon name={icon} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="ml-3 text-cap text-fg3">{hint}</span>}
    </>
  );
  if (href && !disabled) {
    const plain = download !== undefined || external || /^(https?:|mailto:)/.test(href) || href.startsWith("/api/");
    const props = { role: "menuitem", className: cls, onClick: () => close() } as const;
    if (plain) {
      return (
        <a href={href} download={download === true ? "" : download || undefined} {...(external ? { target: "_blank", rel: "noreferrer" } : null)} {...props}>
          {content}
        </a>
      );
    }
    return (
      <Link href={href} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type={type}
      role="menuitem"
      className={cls}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onClick={() => {
        onSelect?.();
        // um envio de formulário precisa do clique antes de o menu sumir
        if (type === "submit") setTimeout(close, 0);
        else close();
      }}
    >
      {content}
    </button>
  );
}

export function MenuSeparator() {
  return <div role="separator" className="ui-menu-sep" />;
}

/** Título pequeno de um grupo de itens dentro do menu. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2 pt-2 pb-1 text-cap text-fg3">{children}</div>;
}

/* ------------------------------------------------------------------ envio de formulário */

/**
 * Botão de envio que mostra a espera sozinho, lendo o <form action={…}> em volta (useFormStatus).
 * Para formulários com useActionState, use `pending` do hook no <Button loading> se preferir.
 */
export function SubmitButton({ pendingLabel, children, disabled, ...rest }: Omit<ComponentProps<typeof Button>, "type" | "loading"> & { pendingLabel?: ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} disabled={disabled} {...rest}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/* ------------------------------------------------------------------ recados (toast) */

type ToastItem = { id: number; text: ReactNode; tone: Tone; action?: { label: string; onClick: () => void } };
let toasts: ToastItem[] = [];
let toastSeq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const EMPTY: ToastItem[] = [];

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/**
 * Mostra um recado curto no canto (embaixo no celular, acima da barra de navegação). Some sozinho:
 * 4 s (erro: 7 s). `action` põe um botão no recado ("Desfazer", "Abrir").
 */
export function toast(text: ReactNode, opts: { tone?: Tone; action?: ToastItem["action"]; duration?: number } = {}) {
  const id = ++toastSeq;
  const tone = opts.tone ?? "neutral";
  toasts = [...toasts.slice(-2), { id, text, tone, action: opts.action }];
  emit();
  if (typeof window !== "undefined") window.setTimeout(() => dismiss(id), opts.duration ?? (tone === "error" ? 7000 : 4000));
  return id;
}

const TOAST_ICON: Record<Tone, IconName> = { neutral: "info", running: "loader", ok: "check-circle", warn: "alert", error: "x-circle" };
const TOAST_COLOR: Record<Tone, string> = { neutral: "text-fg2", running: "text-accent", ok: "text-ok", warn: "text-caution", error: "text-danger" };

/** Onde os recados aparecem. A moldura do painel já monta um; não monte outro. */
export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
    () => EMPTY,
  );
  return (
    <div className="ui-toasts" aria-live="polite" aria-relevant="additions">
      {list.map((t) => (
        <div key={t.id} className="ui-toast" role={t.tone === "error" ? "alert" : "status"}>
          {t.tone === "running" ? <Spinner size={16} className="text-accent" /> : <Icon name={TOAST_ICON[t.tone]} className={TOAST_COLOR[t.tone]} />}
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="ml-1 rounded-md px-1.5 py-0.5 text-ui font-semibold text-fg underline-offset-2 hover:underline"
              onClick={() => {
                t.action?.onClick();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Fechar recado" className="-mr-1 grid size-6 flex-none place-items-center rounded-md text-fg3 hover:text-fg" onClick={() => dismiss(t.id)}>
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ novo vídeo */

/** Evento que a tela /painel escuta para abrir o formulário de novo vídeo. */
export const NEW_VIDEO_EVENT = "viral3d:novo-video";
/** Link que abre /painel já com o formulário de novo vídeo aberto. */
export const NEW_VIDEO_HREF = "/painel?novo=1";

/** Pede o formulário de novo vídeo: na própria /painel abre na hora; em outra tela, navega até lá. */
export function requestNewVideo(router: ReturnType<typeof useRouter>, pathname: string) {
  if (pathname === "/painel") window.dispatchEvent(new Event(NEW_VIDEO_EVENT));
  else router.push(NEW_VIDEO_HREF);
}

/**
 * Para a tela /painel: chama `open` quando alguém pede um vídeo novo (botão da moldura, tecla N,
 * link NEW_VIDEO_HREF). Tira o `?novo=1` do endereço depois de abrir.
 */
export function useNewVideoRequest(open: () => void) {
  const router = useRouter();
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    const go = () => openRef.current();
    window.addEventListener(NEW_VIDEO_EVENT, go);
    const url = new URL(window.location.href);
    if (url.searchParams.has("novo")) {
      go();
      url.searchParams.delete("novo");
      router.replace(url.pathname + url.search + url.hash, { scroll: false });
    }
    return () => window.removeEventListener(NEW_VIDEO_EVENT, go);
  }, [router]);
}

/** Botão "Novo vídeo" que funciona em qualquer tela. Por padrão é secundário: o laranja fica para a ação principal da tela. */
export function NewVideoButton({ variant = "secondary", size = "md", block = false, label = "Novo vídeo", className, kbd = false }: { variant?: "primary" | "secondary" | "ghost"; size?: "sm" | "md"; block?: boolean; label?: string; className?: string; /** mostra a tecla N (só no computador) */ kbd?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <button type="button" className={cx(buttonClass({ variant, size, block }), className)} onClick={() => requestNewVideo(router, pathname)}>
      <Icon name="plus" />
      <span className={kbd ? "flex-1 text-left" : undefined}>{label}</span>
      {kbd && <kbd className="ui-kbd max-lg:hidden">N</kbd>}
    </button>
  );
}

/* ------------------------------------------------------------------ copiar */

/** Botão que copia um texto e confirma com um recado. */
export function CopyButton({ text, label = "Copiar", copiedLabel = "Copiado", size = "sm", variant = "secondary", iconOnly = false }: { text: string; label?: string; copiedLabel?: string; size?: "sm" | "md"; variant?: "secondary" | "ghost"; iconOnly?: boolean }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      toast("Não consegui copiar. Selecione o texto e copie à mão.", { tone: "error" });
    }
  }
  if (iconOnly) return <IconButton icon={done ? "check" : "copy"} label={done ? copiedLabel : label} size={size} variant={variant} onClick={copy} />;
  return (
    <Button type="button" size={size} variant={variant} icon={done ? "check" : "copy"} onClick={copy}>
      {done ? copiedLabel : label}
    </Button>
  );
}
