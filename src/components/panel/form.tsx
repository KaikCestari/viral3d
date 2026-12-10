import { useId, type ComponentProps, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { cx } from "./ui";

/*
 * Campos de formulário do painel, sem estado próprio (servem no servidor com `name`/`defaultValue` e no cliente
 * com `value`/`onChange`). No celular o texto dos campos fica em 16 px: abaixo disso o iPhone dá zoom ao focar.
 */

/**
 * Rótulo + campo + dica/erro. Padrão: tudo num <label>; `htmlFor`: rótulo separado;
 * `group`: <fieldset>/<legend>, para Segmented, vários Checkbox ou vários Switch.
 */
export function Field({ label, hint, error, optional = false, htmlFor, group = false, className, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; optional?: boolean; htmlFor?: string; group?: boolean; className?: string; children: ReactNode }) {
  const text = (
    <>
      {label}
      {optional && <small>opcional</small>}
    </>
  );
  const foot = error ? (
    <span className="ui-error" role="alert">
      <Icon name="alert" size={12} />
      {error}
    </span>
  ) : hint ? (
    <span className="ui-hint">{hint}</span>
  ) : null;
  if (group) {
    return (
      <fieldset className={cx("ui-field", className)}>
        <legend className="ui-label mb-1.5">{text}</legend>
        {children}
        {foot}
      </fieldset>
    );
  }
  if (htmlFor) {
    return (
      <div className={cx("ui-field", className)}>
        <label htmlFor={htmlFor} className="ui-label">{text}</label>
        {children}
        {foot}
      </div>
    );
  }
  return (
    <label className={cx("ui-field", className)}>
      <span className="ui-label">{text}</span>
      {children}
      {foot}
    </label>
  );
}

export function Input({ className, mono = false, ...rest }: { mono?: boolean } & ComponentProps<"input">) {
  return <input className={cx("ui-input", mono && "ui-input-mono", className)} {...rest} />;
}

export function Textarea({ className, mono = false, ...rest }: { mono?: boolean } & ComponentProps<"textarea">) {
  return <textarea className={cx("ui-input", mono && "ui-input-mono", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cx("ui-input", className)} {...rest}>
      {children}
    </select>
  );
}

export type SegmentedOption<T extends string = string> = { value: T; label: ReactNode; icon?: IconName; disabled?: boolean; title?: string };

/** Escolha única entre 2 a 4 opções curtas. Sem `name` é só visual/controlado. */
export function Segmented<T extends string>({ options, value, defaultValue, onChange, name, label, size = "md", block = false, disabled = false, className }: { options: SegmentedOption<T>[]; value?: T; defaultValue?: T; onChange?: (value: T) => void; name?: string; label?: string; size?: "sm" | "md"; block?: boolean; disabled?: boolean; className?: string }) {
  const auto = useId();
  const controlled = value !== undefined;
  return (
    <div role="radiogroup" aria-label={label} className={cx("ui-seg", size === "sm" && "ui-seg-sm", block && "ui-seg-block", className)}>
      {options.map((o) => (
        <label key={o.value} title={o.title}>
          <input
            type="radio"
            name={name ?? auto}
            value={o.value}
            disabled={disabled || o.disabled}
            {...(controlled ? { checked: value === o.value, onChange: () => onChange?.(o.value) } : { defaultChecked: defaultValue === o.value, onChange: onChange ? () => onChange(o.value) : undefined })}
          />
          {o.icon && <Icon name={o.icon} />}
          <span className="truncate">{o.label}</span>
        </label>
      ))}
    </div>
  );
}

/** Com `label` vira uma linha inteira clicável; sem `label` é só a chave (passe aria-label). */
export function Switch({ label, description, className, ...rest }: { label?: ReactNode; description?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  const knob = (
    <span className="ui-switch">
      <input type="checkbox" role="switch" {...rest} />
      <span aria-hidden />
    </span>
  );
  if (!label) return <span className={className}>{knob}</span>;
  return (
    <label className={cx("ui-switch-row", className)}>
      <span className="min-w-0">
        <span className="block text-ui font-medium text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-cap text-fg3">{description}</span>}
      </span>
      {knob}
    </label>
  );
}

/** Envia "on" no formulário. */
export function Checkbox({ label, description, className, ...rest }: { label: ReactNode; description?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cx("ui-check", className)}>
      <input type="checkbox" {...rest} />
      <span className="min-w-0">
        <span className="block text-ui text-fg">{label}</span>
        {description && <span className="mt-0.5 block text-cap text-fg3">{description}</span>}
      </span>
    </label>
  );
}
