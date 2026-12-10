"use client";

import { useActionState, useEffect, useRef } from "react";
import { SubmitButton, toast } from "@/components/panel/client";
import { Field, Input } from "@/components/panel/form";
import { savePassword, saveProfile, type FormState } from "../actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveProfile, {});
  const seen = useRef(state);
  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    if (state.ok) toast("Nome salvo", { tone: "ok" });
  }, [state]);

  return (
    <form action={action} className="grid gap-3 sm:max-w-md">
      <Field label="Nome" hint="Aparece na saudação e no menu. Deixe vazio para usar “Este computador”." error={state.error}>
        <Input name="full_name" defaultValue={name} placeholder="Seu nome" maxLength={80} autoComplete="name" aria-invalid={Boolean(state.error) || undefined} />
      </Field>
      <SubmitButton variant="primary" pendingLabel="Salvando…" className="justify-self-start max-sm:w-full max-sm:justify-self-stretch">
        Salvar nome
      </SubmitButton>
    </form>
  );
}

/** Define, troca ou remove a senha do painel. `locked`: já existe uma senha (pede a atual). */
export function PasswordForm({ locked, min }: { locked: boolean; min: number }) {
  const [state, action] = useActionState<FormState, FormData>(savePassword, {});
  const seen = useRef(state);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    if (state.ok) {
      toast(locked ? "Senha atualizada" : "Senha definida", { tone: "ok" });
      form.current?.reset();
    }
  }, [state, locked]);

  return (
    <form ref={form} action={action} className="grid gap-3 sm:max-w-md">
      {locked && (
        <Field label="Senha atual">
          <Input name="atual" type="password" autoComplete="current-password" required />
        </Field>
      )}
      <Field label={locked ? "Nova senha" : "Senha"} hint={`Pelo menos ${min} caracteres. Fica guardada só neste computador, embaralhada.`} error={state.error}>
        <Input name="nova" type="password" autoComplete="new-password" minLength={min} aria-invalid={Boolean(state.error) || undefined} />
      </Field>
      <Field label="Repita a senha">
        <Input name="repete" type="password" autoComplete="new-password" minLength={min} />
      </Field>
      {locked && (
        <label className="flex items-center gap-2 text-ui text-fg2">
          <input type="checkbox" name="remover" className="size-4 accent-current" />
          Remover a senha (o painel volta a abrir sem login, só neste computador)
        </label>
      )}
      <SubmitButton variant="primary" icon="lock" pendingLabel="Salvando…" className="justify-self-start max-sm:w-full max-sm:justify-self-stretch">
        {locked ? "Salvar senha" : "Definir senha"}
      </SubmitButton>
    </form>
  );
}
