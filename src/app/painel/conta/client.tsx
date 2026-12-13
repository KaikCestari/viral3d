"use client";

import { useActionState, useEffect, useRef } from "react";
import { SubmitButton, toast } from "@/components/panel/client";
import { Field, Input } from "@/components/panel/form";
import { Icon } from "@/components/panel/icons";
import { buttonClass } from "@/components/panel/ui";
import { addMember, resetMemberPassword, savePassword, saveProfile, type FormState } from "../actions";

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
      <Field label="Nome" hint="Aparece na saudação, no menu e na equipe." error={state.error}>
        <Input name="full_name" defaultValue={name} placeholder="Seu nome" maxLength={80} autoComplete="name" aria-invalid={Boolean(state.error) || undefined} />
      </Field>
      <SubmitButton variant="primary" pendingLabel="Salvando…" className="justify-self-start max-sm:w-full max-sm:justify-self-stretch">
        Salvar nome
      </SubmitButton>
    </form>
  );
}

/** Troca a senha da própria conta. */
export function PasswordForm({ min }: { min: number }) {
  const [state, action] = useActionState<FormState, FormData>(savePassword, {});
  const form = useToastOnOk(state, "Senha atualizada");

  return (
    <form ref={form} action={action} className="grid gap-3 sm:max-w-md">
      <Field label="Senha atual">
        <Input name="atual" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="Nova senha" hint={`Pelo menos ${min} caracteres. Fica guardada só neste computador, embaralhada.`} error={state.error}>
        <Input name="nova" type="password" autoComplete="new-password" minLength={min} required aria-invalid={Boolean(state.error) || undefined} />
      </Field>
      <Field label="Repita a senha">
        <Input name="repete" type="password" autoComplete="new-password" minLength={min} required />
      </Field>
      <SubmitButton variant="primary" icon="lock" pendingLabel="Salvando…" className="justify-self-start max-sm:w-full max-sm:justify-self-stretch">
        Trocar senha
      </SubmitButton>
    </form>
  );
}

/** O dono chama alguém para a equipe. */
export function AddMemberForm({ min }: { min: number }) {
  const [state, action] = useActionState<FormState, FormData>(addMember, {});
  const form = useToastOnOk(state, "Pessoa adicionada. Passe o e-mail e a senha para ela entrar.");

  return (
    <form ref={form} action={action} className="grid gap-3 rounded-xl border border-dashed border-edge2 p-4">
      <div className="text-ui font-medium text-fg">Adicionar alguém</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome">
          <Input name="nome" autoComplete="off" maxLength={80} required />
        </Field>
        <Field label="E-mail">
          <Input name="email" type="email" autoComplete="off" required />
        </Field>
      </div>
      <Field label="Senha para o primeiro acesso" hint={`Pelo menos ${min} caracteres. A pessoa troca depois em Conta › Acesso.`} error={state.error}>
        <Input name="senha" type="text" autoComplete="off" minLength={min} required spellCheck={false} aria-invalid={Boolean(state.error) || undefined} />
      </Field>
      <SubmitButton variant="primary" icon="plus" pendingLabel="Adicionando…" className="justify-self-start max-sm:w-full max-sm:justify-self-stretch">
        Adicionar à equipe
      </SubmitButton>
    </form>
  );
}

/** O dono define uma senha nova para alguém da equipe que esqueceu. */
export function MemberPasswordForm({ id, nome, min }: { id: string; nome: string; min: number }) {
  const [state, action] = useActionState<FormState, FormData>(resetMemberPassword, {});
  const form = useToastOnOk(state, `Senha de ${nome} trocada`);

  return (
    <details className="group">
      <summary className={`${buttonClass({ variant: "ghost", size: "sm" })} cursor-pointer list-none`}>
        <Icon name="key" size={14} />
        Senha
      </summary>
      <form ref={form} action={action} className="mt-2 grid gap-2 sm:w-64">
        <input type="hidden" name="id" value={id} />
        <Field label={`Senha nova de ${nome}`} error={state.error}>
          <Input name="senha" type="text" autoComplete="off" minLength={min} required spellCheck={false} />
        </Field>
        <SubmitButton size="sm" variant="primary" pendingLabel="Trocando…">
          Trocar
        </SubmitButton>
      </form>
    </details>
  );
}

/** Mostra o aviso quando a ação dá certo e limpa o formulário. */
function useToastOnOk(state: FormState, message: string) {
  const seen = useRef(state);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state === seen.current) return;
    seen.current = state;
    if (state.ok) {
      toast(message, { tone: "ok" });
      form.current?.reset();
    }
  }, [state, message]);
  return form;
}
