"use client";

import { useActionState, useEffect, useTransition } from "react";
import { toast } from "@/components/panel/client";
import { Field, Input } from "@/components/panel/form";
import { Icon } from "@/components/panel/icons";
import { Button, Card, CardHeader, StatusPill } from "@/components/panel/ui";
import { connectElevenLabs, disconnectElevenLabs, refreshElevenLabs, type FormState } from "../actions";

export type ElevenStatus = { connected: boolean; fromEnv: boolean; voices: number };

/**
 * Conectar a conta da ElevenLabs: a chave é conferida (lista as vozes) e fica só no banco local.
 * Depois, as vozes da conta aparecem no catálogo junto das outras, marcadas "ElevenLabs".
 */
export function ElevenLabsCard({ status }: { status: ElevenStatus }) {
  const [state, connect, connecting] = useActionState(connectElevenLabs, {} as FormState);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (state.ok) toast("ElevenLabs conectada", { tone: "ok" });
  }, [state]);

  const run = (fn: () => Promise<FormState>, done: string) =>
    start(async () => {
      const r = await fn();
      if (r.error) toast(r.error, { tone: "error" });
      else toast(done, { tone: "ok" });
    });

  return (
    <Card>
      <CardHeader
        icon="waveform"
        title="ElevenLabs"
        description="Narre com as vozes da sua conta da ElevenLabs, inclusive as que você clonou. Cada narração gasta créditos da sua conta."
        actions={status.connected ? <StatusPill tone="ok">Conectada</StatusPill> : <StatusPill>Opcional</StatusPill>}
      />
      {status.connected ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="flex-1 text-ui text-fg2">
            {status.voices === 1 ? "1 voz da sua conta" : `${status.voices} vozes da sua conta`} no catálogo abaixo, em Português.
            {status.fromEnv && " A chave vem do arquivo de configuração."}
          </span>
          <Button size="sm" icon="sync" loading={pending} onClick={() => run(refreshElevenLabs, "Lista de vozes atualizada")}>
            Atualizar vozes
          </Button>
          {!status.fromEnv && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(disconnectElevenLabs, "ElevenLabs desconectada")}>
              Desconectar
            </Button>
          )}
        </div>
      ) : (
        <form action={connect} className="mt-4 flex flex-wrap items-end gap-3">
          <Field
            label="Chave da API"
            hint="Em elevenlabs.io › Developers › API Keys. Ela fica só neste computador."
            error={state.error}
            className="min-w-0 flex-1 basis-72"
          >
            <Input name="api_key" type="password" mono autoComplete="off" spellCheck={false} placeholder="sk_…" required />
          </Field>
          <Button type="submit" variant="primary" loading={connecting}>
            {connecting ? "Conferindo…" : "Conectar"}
          </Button>
        </form>
      )}
      {status.connected && !status.voices && (
        <p className="mt-3 flex items-center gap-1.5 text-cap text-fg3">
          <Icon name="alert" size={12} />A conta não tem vozes. Adicione na ElevenLabs e clique em Atualizar vozes.
        </p>
      )}
    </Card>
  );
}
