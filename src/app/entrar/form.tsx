"use client";

import type { CSSProperties } from "react";
import { useActionState, useEffect, useState } from "react";
import { Mascot } from "@/components/fluid/mascot/Mascot";
import type { Mood } from "@/components/fluid/pet/Pet";
import { BUDDY } from "@/components/landing/buddy";
import { Logo } from "@/components/logo";
import { Icon, type IconName } from "@/components/panel/icons";
import { Button, IconButton } from "@/components/panel/ui";
import { login } from "./actions";
import s from "./entrar.module.css";

/* Entrar: o palco do estúdio à esquerda (o mascote reage ao que acontece no campo da senha) e o formulário à direita. */

type Reaction = { mood: Mood; say: string };

// peças da órbita: ícone, ângulo, raio e altura (as escuras ficam mais longe)
const PIECES: { icon: IconName; a: number; r: number; y: number; dim?: boolean }[] = [
  { icon: "search", a: 0, r: 250, y: -40 },
  { icon: "script", a: 60, r: 290, y: 30 },
  { icon: "mic", a: 120, r: 250, y: -70 },
  { icon: "captions", a: 180, r: 290, y: 10 },
  { icon: "cube", a: 240, r: 250, y: -20 },
  { icon: "send", a: 300, r: 290, y: 50 },
  { icon: "sparkles", a: 30, r: 380, y: -120, dim: true },
  { icon: "film", a: 150, r: 380, y: 90, dim: true },
  { icon: "waveform", a: 270, r: 380, y: -90, dim: true },
];

const STEPS = ["pesquisa", "roteiro", "narração", "legenda", "3D", "postagem"];
const CYCLE = 9; // segundos para a linha do tempo dar a volta

export function LoginScreen({ next, initial = {} }: { next: string; initial?: { error?: string } }) {
  const [state, action, pending] = useActionState(login, initial);
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(false);
  const [focus, setFocus] = useState(false);
  const [filled, setFilled] = useState(false);
  const error = !typed && !pending ? state.error : undefined;

  const react: Reaction = pending
    ? { mood: "curious", say: "Conferindo…" }
    : error
      ? { mood: "surprised", say: "Hmm, não é essa. Tenta de novo?" }
      : show && filled
        ? { mood: "surprised", say: "Ei, tá aparecendo!" }
        : filled
          ? { mood: "sleepy", say: "Pode digitar, não tô olhando." }
          : focus
            ? { mood: "curious", say: "A senha do estúdio, por favor." }
            : { mood: "idle", say: "Oi! Bora fazer vídeo?" };

  return (
    <main className={`panel ${s.screen}`}>
      <Stage react={react} />

      <section aria-labelledby="entrar-titulo" className={`${s.side} ${s.enter}`}>
        <div>
          <h1 id="entrar-titulo" className={s.title}>
            De volta ao <em>estúdio</em>.
          </h1>
          <p className={s.lead}>Digite a senha para abrir o painel neste aparelho.</p>
        </div>

        {/* o erro some enquanto confere e volta depois: a classe sai e entra, e o formulário sacode a cada tentativa */}
        <form
          action={action}
          onSubmit={() => {
            setTyped(false);
            setFilled(false); // o React limpa o formulário depois de enviar
          }} className={`grid gap-5 ${error ? s.shake : ""}`}>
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
                onChange={(e) => {
                  setTyped(true);
                  setFilled(e.target.value.length > 0);
                }}
                onFocus={() => setFocus(true)}
                onBlur={() => setFocus(false)}
                className="ui-input pr-12"
              />
              <IconButton
                type="button"
                icon="eye"
                size="sm"
                label={show ? "Esconder a senha" : "Mostrar a senha"}
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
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
          <Button type="submit" variant="primary" block loading={pending} iconRight={pending ? undefined : "play"}>
            {pending ? "Conferindo…" : "Entrar no estúdio"}
          </Button>
        </form>

        <p className={s.hint}>
          <Icon name="key" size={14} className="mt-px flex-none" />
          <span>
            É a senha definida em Conta › Acesso (ou em <code className="ui-num text-fg2">VIRAL3D_SENHA</code>, num servidor). O acesso fica guardado neste navegador por 30 dias.
          </span>
        </p>
      </section>
    </main>
  );
}

function Stage({ react }: { react: Reaction }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    const timer = setInterval(() => setT((performance.now() - start) / 1000), 100);
    return () => clearInterval(timer);
  }, []);
  const k = (t % CYCLE) / CYCLE;
  const clock = new Date(Math.floor(t) * 1000).toISOString().slice(14, 19);

  return (
    <div className={s.stage} aria-hidden>
      <div className={s.floor} />
      <span className={s.rec}>
        <span className={s.recDot} />
        REC {clock}
      </span>
      <Logo className={s.logo} href="/" />

      <div className={s.world}>
        <div className={s.orbit}>
          <div className={s.spin}>
            {PIECES.map((p) => (
              <div key={p.icon} className={s.slot} style={{ "--a": `${p.a}deg`, "--r": `${p.r}px`, "--y": `${p.y}px` } as CSSProperties}>
                <div className={s.face} style={{ "--a": `${p.a}deg` } as CSSProperties}>
                  <span className={`${s.tile} ${p.dim ? s.tileDim : ""}`} style={{ "--d": `${-(p.a / 360) * 3.6}s` } as CSSProperties}>
                    <Icon name={p.icon} size={p.dim ? 18 : 26} />
                  </span>
                </div>
              </div>
            ))}
          </div>
          <span className={s.buddyShadow} />
          <span className={s.buddy}>
            <Mascot object={BUDDY} mood={react.mood} color="var(--color-accent)" follow={react.mood !== "sleepy"} />
          </span>
        </div>
      </div>

      <p key={react.say} className={s.bubble}>{react.say}</p>

      <div className={s.timeline}>
        {STEPS.map((name, i) => {
          const p = Math.min(1, Math.max(0, k * STEPS.length - i));
          return (
            <div key={name} className={`${s.step} ${p > 0 ? s.stepOn : ""}`}>
              <span>{name}</span>
              <span className={s.bar}>
                <span className={s.fill} style={{ "--p": p } as CSSProperties} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
