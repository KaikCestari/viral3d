"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/panel/icons";
import { Button, IconButton } from "@/components/panel/ui";
import { login } from "./actions";

export function LoginForm({ next, initial = {} }: { next: string; initial?: { error?: string } }) {
  const [state, action, pending] = useActionState(login, initial);
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(false); // depois de um erro, digitar de novo apaga o aviso
  const error = !typed && !pending ? state.error : undefined;

  return (
    <form action={action} onSubmit={() => setTyped(false)} className="grid gap-5">
      <input type="hidden" name="next" value={next} />
      <div className="ui-field">
        <label htmlFor="senha" className="ui-label">Senha</label>
        <div className="relative">
          <input
            id="senha"
            type={show ? "text" : "password"}
            name="senha"
            required
            autoFocus
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "senha-erro" : undefined}
            onChange={() => setTyped(true)}
            className="ui-input pr-12"
          />
          <IconButton
            type="button"
            icon="eye"
            size="sm"
            label={show ? "Esconder a senha" : "Mostrar a senha"}
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
            className="absolute top-1/2 right-1 -translate-y-1/2 aria-pressed:text-fg"
          />
        </div>
        {error && (
          <span id="senha-erro" className="ui-error" role="alert">
            <Icon name="alert" size={12} />
            {error}
          </span>
        )}
      </div>
      <Button type="submit" variant="primary" block loading={pending}>
        {pending ? "Conferindo…" : "Entrar"}
      </Button>
    </form>
  );
}
