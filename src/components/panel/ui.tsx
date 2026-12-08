import Link from "next/link";
import type { ComponentProps, CSSProperties, ElementType, ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { WideMain } from "./wide";

/*
 * Peças visuais do painel. Nenhuma tem estado: servem em componente de servidor e de cliente.
 * (As que precisam de JavaScript, como Dialog, Menu, toast, SubmitButton e NewVideoButton, ficam em ./client.)
 * Campos de formulário ficam em ./form; ícones em ./icons; estado das etapas do pipeline em ./steps.
 * Importe de cada arquivo: import { Button, Card } from "@/components/panel/ui";
 *
 * Regras do sistema (valem para toda tela do painel):
 * - Cor: fundo bg; cartões bg-s1; controles bg-s2; selecionado bg-s3. Fios: border-edge (divisória),
 *   border-edge2 (controle), border-edge3 (sob o mouse). Texto: text-fg, text-fg2 (apoio), text-fg3 (legenda).
 *   Laranja (accent) só em duas coisas: a ação principal da tela e o que está rodando agora.
 *   Estados: text-ok (verde), text-caution (âmbar), text-danger (vermelho).
 * - Texto: text-cap 12 · text-ui 13 · text-body 14 (padrão) · text-lead 16 · text-head 20 · ui-title (título da página,
 *   League Spartan, só no PageHeader). Números e tempos: classe `ui-num` (JetBrains Mono). Pesos: 400, 500 e 600.
 * - Cantos: rounded-lg (8, controles) · rounded-xl (12, cartões) · rounded-2xl (16, diálogos) · rounded-full (selos de estado).
 * - Espaço: grade de 4 px. Entre seções da página gap-8; dentro da seção gap-3 ou gap-4; dentro do cartão p-4/p-5.
 * - `className` nestas peças é para posição e tamanho (margem, largura, grid). As classes `ui-*` ficam na camada
 *   `components`, então qualquer utilitário do Tailwind passa por cima sem `!`.
 *
 *   <PageHeader title="Biblioteca" description="Vídeos prontos e em produção.">
 *     <Button variant="primary" icon="plus">Novo vídeo</Button>
 *   </PageHeader>
 *   <Section title="Prontos" count={3} actions={<LinkButton href="/painel" size="sm" variant="ghost">Ver todos</LinkButton>}>…</Section>
 *   <Card><CardHeader title="Agente" description="online" actions={<StatusPill tone="ok">Online</StatusPill>} />…</Card>
 *   <Notice tone="error" title="A etapa falhou" action={<Button size="sm">Tentar de novo</Button>}>O agente não respondeu a tempo.</Notice>
 *   <EmptyState icon="reel" title="Nenhum vídeo ainda" action={<Button variant="primary">Criar vídeo</Button>}>Escreva um tema para começar.</EmptyState>
 *   <ProgressBar value={job.progress} label="Renderizando" />   (value null = sem porcentagem, barra correndo)
 */

/** Junta classes, ignorando o que for vazio. */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export type Tone = "neutral" | "running" | "ok" | "warn" | "error";
const toneClass = (tone: Tone) => (tone === "neutral" ? "" : `ui-tone-${tone}`);
const TONE_ICON: Record<Tone, IconName> = { neutral: "info", running: "loader", ok: "check-circle", warn: "alert", error: "x-circle" };

/* ------------------------------------------------------------------ andamento */

/** Rodinha de carregamento. Tamanho em px; herda a cor do texto. */
export function Spinner({ size = 16, className = "", label }: { size?: number; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" className={cx("ui-icon ui-spin", className)} role={label ? "status" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Barra de andamento. `value` de 0 a 100; `null`/`undefined` = não dá para medir (a barra corre).
 * Só o render informa porcentagem; as etapas de texto usam `value={null}` com o recado ao lado.
 */
export function ProgressBar({ value, tone = "accent", size = "md", label, className }: { value?: number | null; tone?: "accent" | "ok" | "neutral"; size?: "sm" | "md"; label?: string; className?: string }) {
  const known = typeof value === "number" && Number.isFinite(value);
  const pct = known ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <span
      role="progressbar"
      aria-label={label ?? "Andamento"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(pct) : undefined}
      className={cx("ui-progress", size === "sm" && "ui-progress-sm", tone !== "accent" && `ui-progress-${tone}`, !known && "ui-progress-indet", className)}
    >
      <span style={known ? { width: `${pct}%` } : undefined} />
    </span>
  );
}

/** Bloco cinza no lugar do conteúdo que está carregando. Dê o tamanho pelo className: <Skeleton className="h-4 w-40" /> */
export function Skeleton({ className, style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={cx("ui-skel", className)} style={style} />;
}

/* ------------------------------------------------------------------ botões */

type ButtonLook = {
  /** primary = a ação principal da tela (uma por tela); secondary = padrão; ghost = ação discreta; danger = apagar */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  /** md = 36 px (44 no celular); sm = 32 px (36 no celular) */
  size?: "sm" | "md";
  /** ocupa a largura toda */
  block?: boolean;
  icon?: IconName;
  iconRight?: IconName;
};

/** Classes de botão, para pôr em outro elemento (um <Link>, um <summary>, um <label>). */
export function buttonClass({ variant = "secondary", size = "md", block = false, iconOnly = false }: Pick<ButtonLook, "variant" | "size" | "block"> & { iconOnly?: boolean } = {}) {
  return cx("ui-btn", `ui-btn-${variant}`, size === "sm" && "ui-btn-sm", block && "ui-btn-block", iconOnly && "ui-btn-icon");
}

function ButtonContent({ icon, iconRight, loading, children }: { icon?: IconName; iconRight?: IconName; loading?: boolean; children?: ReactNode }) {
  return (
    <>
      {loading ? <Spinner size={14} /> : icon ? <Icon name={icon} /> : null}
      {children}
      {iconRight && <Icon name={iconRight} />}
    </>
  );
}

/**
 * Botão. Como no HTML, dentro de um <form> ele envia o formulário: use type="button" no que não for envio.
 * `loading` mostra a rodinha, desliga o clique e avisa leitores de tela; troque o texto junto
 * ({pending ? "Criando…" : "Criar vídeo"}). Dentro de <form action={…}> prefira SubmitButton (./client).
 */
export function Button({ variant, size, block, icon, iconRight, loading = false, className, children, disabled, ...rest }: ButtonLook & { loading?: boolean } & ComponentProps<"button">) {
  return (
    <button className={cx(buttonClass({ variant, size, block }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      <ButtonContent icon={icon} iconRight={iconRight} loading={loading}>{children}</ButtonContent>
    </button>
  );
}

const isPlainHref = (href: string) => /^(https?:|mailto:|tel:|#)/.test(href) || href.startsWith("/api/");

/**
 * Link com cara de botão. Endereço do próprio painel vira <Link>; endereço de fora, de /api/media
 * ou com `download`/`target` vira <a> comum. `external` abre em outra aba.
 */
export function LinkButton({ href, variant, size, block, icon, iconRight, external = false, className, children, ...rest }: ButtonLook & { href: string; external?: boolean } & Omit<ComponentProps<"a">, "href">) {
  const cls = cx(buttonClass({ variant, size, block }), className);
  const content = <ButtonContent icon={icon} iconRight={iconRight}>{children}</ButtonContent>;
  if (external || rest.download !== undefined || rest.target || isPlainHref(href)) {
    return <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noreferrer" } : null)} {...rest}>{content}</a>;
  }
  return <Link href={href} className={cls} {...rest}>{content}</Link>;
}

/** Botão só com ícone. `label` é obrigatório: vira o nome para leitores de tela e a dica ao passar o mouse. Com `href`, vira link. */
export function IconButton({ icon, label, variant = "ghost", size = "md", loading = false, href, className, disabled, ...rest }: { icon: IconName; label: string; variant?: ButtonLook["variant"]; size?: ButtonLook["size"]; loading?: boolean; href?: string } & Omit<ComponentProps<"button">, "children">) {
  const cls = cx(buttonClass({ variant, size, iconOnly: true }), className);
  const content = loading ? <Spinner size={16} /> : <Icon name={icon} />;
  if (href) return <Link href={href} className={cls} aria-label={label} title={label}>{content}</Link>;
  return (
    <button className={cls} aria-label={label} title={label} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
}

/* ------------------------------------------------------------------ selos */

/** Etiqueta curta e retangular: formato, modo, modelo, contagem ("2D", "sem perguntas", "Sonnet 5.5"). */
export function Badge({ tone = "neutral", icon, mono = false, className, children, title }: { tone?: Tone; icon?: IconName; mono?: boolean; className?: string; children: ReactNode; title?: string }) {
  return (
    <span className={cx("ui-badge", toneClass(tone), mono && "ui-num", className)} title={title}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

/**
 * Estado de alguma coisa, em pílula com ponto: neutral (parado), running (rodando agora, ponto pulsa),
 * ok (pronto), warn (pede atenção), error (falhou). `icon` troca o ponto por um ícone.
 */
export function StatusPill({ tone = "neutral", icon, className, children, title }: { tone?: Tone; icon?: IconName; className?: string; children: ReactNode; title?: string }) {
  return (
    <span className={cx("ui-pill", toneClass(tone), className)} title={title}>
      {icon ? <Icon name={icon} size={12} /> : <span aria-hidden className={cx("ui-dot", tone === "running" && "ui-dot-live")} />}
      {children}
    </span>
  );
}

/** Tecla: <Kbd>Enter</Kbd> */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="ui-kbd">{children}</kbd>;
}

/** Dica ao passar o mouse ou focar (só CSS; no celular não aparece). Para botões de ícone, o `label` do IconButton já basta. */
export function Tooltip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return <span className={cx("ui-tip", className)} data-tip={label}>{children}</span>;
}

/** Círculo com as iniciais. */
export function Avatar({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  const initials = name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
  return (
    <span aria-hidden className={cx("grid flex-none place-items-center rounded-full bg-s3 font-semibold text-fg2 ring-1 ring-edge2", className)} style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.42)) }}>
      {initials}
    </span>
  );
}

/* ------------------------------------------------------------------ superfícies */

/**
 * Cartão: superfície s1 com fio e canto de 12 px. `pad`: "md" (16, 20 a partir de 640 px), "sm" (12) ou "none"
 * (para listas e mídia que encostam na borda). Com `as="a"`/`as={Link}` o contorno acende sob o mouse.
 */
export function Card<T extends ElementType = "div">({ as, pad = "md", className, ...rest }: { as?: T; pad?: "none" | "sm" | "md"; className?: string } & Omit<ComponentProps<T>, "as" | "className">) {
  const Tag: ElementType = as ?? "div";
  return <Tag className={cx("ui-card", pad !== "none" && `ui-card-${pad}`, typeof as !== "string" && as ? "ui-card-link" : "", className)} {...rest} />;
}

/** Cabeçalho de cartão: título (14 px, 600), descrição e ações à direita. */
export function CardHeader({ title, description, actions, icon, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; icon?: IconName; className?: string }) {
  return (
    <div className={cx("flex items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <Icon name={icon} className="mt-0.5 text-fg2" />}
        <div className="min-w-0">
          <h3 className="text-body font-semibold text-fg">{title}</h3>
          {description && <p className="mt-0.5 text-ui text-fg2">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Fio horizontal. */
export function Divider({ className }: { className?: string }) {
  return <hr className={cx("ui-divider", className)} />;
}

/**
 * Lista densa: caixa com fio e linhas separadas. Cada ListRow tem pelo menos 48 px.
 *   <List><ListRow href="/painel/video/1">…</ListRow><ListRow>…</ListRow></List>
 */
export function List({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("ui-list", className)}>{children}</div>;
}
export function ListRow({ href, className, children }: { href?: string; className?: string; children: ReactNode }) {
  if (href) return <Link href={href} className={cx("ui-row", className)}>{children}</Link>;
  return <div className={cx("ui-row", className)}>{children}</div>;
}

/* ------------------------------------------------------------------ página */

/**
 * Topo de toda página do painel. `title` é texto simples (o nome da tela, igual ao do menu);
 * `description` explica em uma linha; `back` mostra o caminho de volta nas páginas de dentro;
 * `meta` é uma fileira de selos sob o título; os filhos são as ações, à direita (embaixo no celular).
 * `wide` solta a largura do conteúdo (1560 px em vez de 1200) para telas de trabalho como o estúdio.
 * `eyebrow` é do desenho antigo: ainda é aceito para não quebrar as telas não migradas, mas não aparece.
 */
export function PageHeader({ title, description, back, meta, wide = false, children, className }: { title: ReactNode; description?: ReactNode; back?: { href: string; label: string }; meta?: ReactNode; wide?: boolean; children?: ReactNode; className?: string; /** @deprecated não aparece mais */ eyebrow?: string }) {
  return (
    <header className={cx("mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 lg:mb-8", className)}>
      {wide && <WideMain />}
      <div className="min-w-0 max-w-[720px]">
        {back && (
          <Link href={back.href} className="-ml-1 mb-2 inline-flex h-7 items-center gap-1 rounded-md px-1 text-ui font-medium text-fg2 transition-colors hover:text-fg">
            <Icon name="chevron-left" size={14} />
            {back.label}
          </Link>
        )}
        <h1 className="ui-title text-balance break-words">{title}</h1>
        {description && <p className="mt-1.5 text-body text-fg2">{description}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-1.5">{meta}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/**
 * Seção de página: título (16 px, 600) com contagem opcional, descrição e ações à direita.
 * Empilhe seções com `grid gap-8` (ou use <Stack>).
 */
export function Section({ title, count, description, actions, id, className, children }: { title?: ReactNode; count?: number; description?: ReactNode; actions?: ReactNode; id?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} className={cx("grid min-w-0 scroll-mt-20 content-start gap-3", className)}>
      {(title || actions) && <SectionHeader title={title} count={count} description={description} actions={actions} />}
      {children}
    </section>
  );
}
export function SectionHeader({ title, count, description, actions, className }: { title?: ReactNode; count?: number; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <h2 className="flex items-baseline gap-2 text-lead font-semibold text-fg">
          {title}
          {typeof count === "number" && <span className="ui-num text-ui font-normal text-fg3">{count}</span>}
        </h2>
        {description && <p className="mt-0.5 text-ui text-fg2">{description}</p>}
      </div>
      {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Pilha vertical de seções com o espaço padrão entre elas (32 px). */
export function Stack({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("grid min-w-0 gap-8", className)}>{children}</div>;
}

/* ------------------------------------------------------------------ avisos e vazio */

/**
 * Aviso dentro da página: erro de uma ação, resultado, alerta. Fica onde o problema está.
 * tone: neutral (informação), running (em andamento), ok, warn, error. `action` vai à direita (embaixo do texto no celular).
 * Erros e alertas são anunciados por leitores de tela.
 */
export function Notice({ tone = "neutral", title, icon, action, className, children }: { tone?: Tone; title?: ReactNode; icon?: IconName; action?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={cx("ui-notice", toneClass(tone), className)} role={tone === "error" || tone === "warn" ? "alert" : "status"}>
      {tone === "running" && !icon ? <Spinner size={16} className="mt-px text-accent" /> : <Icon name={icon ?? TONE_ICON[tone]} />}
      <div className="min-w-0 flex-1">
        {title && <div className="font-medium text-fg">{title}</div>}
        {children && <div className={title ? "mt-0.5 text-fg2" : undefined}>{children}</div>}
      </div>
      {/* no celular a ação vai para a linha de baixo, alinhada ao texto, para o texto não virar uma coluna fina */}
      {action && <div className="flex flex-none flex-wrap items-center gap-2 self-center max-sm:basis-full max-sm:pl-[26px]">{action}</div>}
    </div>
  );
}

/**
 * Lugar vazio: diz o que aparece ali e oferece o próximo passo. Sem caixa tracejada.
 * `boxed` (padrão) desenha o cartão; use boxed={false} dentro de um Card ou List. `align="start"` para faixas estreitas.
 */
export function EmptyState({ icon, title, action, align = "center", boxed = true, className, children }: { icon?: IconName; title: ReactNode; action?: ReactNode; align?: "center" | "start"; boxed?: boolean; className?: string; children?: ReactNode }) {
  return (
    <div className={cx("ui-empty", align === "start" && "ui-empty-start", boxed && "ui-empty-box", className)}>
      {icon && <span className="ui-empty-icon"><Icon name={icon} size={20} /></span>}
      <div className="text-body font-semibold text-fg">{title}</div>
      {children && <p className="max-w-[420px] text-ui text-fg2">{children}</p>}
      {action && <div className="mt-3 flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ abas */

export type TabItem<T extends string = string> = { id: T; label: ReactNode; icon?: IconName; count?: number; href?: string };

/**
 * Abas com sublinhado. Duas formas de usar:
 * - com estado (dentro de componente de cliente): <Tabs value={tab} onChange={setTab} items={[{ id: "a", label: "A" }]} />
 * - com links (serve no servidor): itens com `href`; `value` diz qual está aberta.
 */
export function Tabs<T extends string>({ items, value, onChange, label, className }: { items: TabItem<T>[]; value: T; onChange?: (id: T) => void; label?: string; className?: string }) {
  const linked = items.some((i) => i.href);
  const content = (i: TabItem<T>) => (
    <>
      {i.icon && <Icon name={i.icon} />}
      {i.label}
      {typeof i.count === "number" && <span className="ui-num text-cap font-normal text-fg3">{i.count}</span>}
    </>
  );
  if (linked) {
    return (
      <nav aria-label={label} className={cx("ui-tabs", className)}>
        {items.map((i) => (
          <Link key={i.id} href={i.href ?? "#"} className="ui-tab" aria-current={i.id === value ? "page" : undefined}>{content(i)}</Link>
        ))}
      </nav>
    );
  }
  return (
    <div role="tablist" aria-label={label} className={cx("ui-tabs", className)}>
      {items.map((i) => (
        <button key={i.id} type="button" role="tab" aria-selected={i.id === value} className="ui-tab" onClick={() => onChange?.(i.id)}>
          {content(i)}
        </button>
      ))}
    </div>
  );
}
