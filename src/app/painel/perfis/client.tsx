"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { SubmitButton, toast } from "@/components/panel/client";
import { Field, Input, Select } from "@/components/panel/form";
import { STYLES } from "@/lib/content";
import { createChannel, type FormState } from "../actions";

const DEFAULT_COLOR = "#7cf3c5";

/** Formulário de novo perfil (createChannel: handle, palette, style). Limpa e confirma ao salvar. */
export function ChannelForm() {
  const [state, action] = useActionState<FormState, FormData>(createChannel, {});
  const [color, setColor] = useState(DEFAULT_COLOR);
  const form = useRef<HTMLFormElement>(null);
  const seen = useRef(state);

  useEffect(() => {
    if (state === seen.current) return; // a tela voltou a aparecer: não repete o recado
    seen.current = state;
    if (state.ok) {
      form.current?.reset(); // o onReset volta a cor ao padrão
      toast("Perfil adicionado", { tone: "ok" });
    }
  }, [state]);

  return (
    <form ref={form} action={action} onReset={() => setColor(DEFAULT_COLOR)} className="grid gap-4">
      <Field label="@ do perfil" hint="O nome da página na rede, sem espaços." error={state.error}>
        <span className="relative block">
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-fg3">@</span>
          <Input
            name="handle"
            placeholder="seuperfil"
            required
            maxLength={60}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(state.error) || undefined}
            className="pl-7"
          />
        </span>
      </Field>
      <Field label="Cor" hint="Aparece nos vídeos desse perfil.">
        <span className="flex items-center gap-2">
          <span className="relative size-9 flex-none overflow-hidden rounded-lg border border-edge2 max-sm:size-11" style={{ background: color }}>
            <input
              type="color"
              name="palette"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label="Escolher a cor"
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </span>
          <span className="ui-num text-ui text-fg2 uppercase">{color}</span>
        </span>
      </Field>
      <Field label="Estilo padrão">
        <Select name="style">
          {STYLES.map(([s]) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </Field>
      <SubmitButton variant="primary" icon="plus" pendingLabel="Salvando…" block>
        Adicionar perfil
      </SubmitButton>
    </form>
  );
}
