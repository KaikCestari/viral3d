"use client";

import { useActionState, useEffect, useRef } from "react";
import { SubmitButton, toast } from "@/components/panel/client";
import { Field, Input } from "@/components/panel/form";
import { saveProfile, type FormState } from "../actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveProfile, {});
  const seen = useRef(state);
  useEffect(() => {
    if (state === seen.current) return; // a tela voltou a aparecer: não repete o recado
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
