"use client";

import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";
import { useActionState, useEffect, useState } from "react";
import { Mascot } from "@/components/fluid/mascot/Mascot";
import type { Mood } from "@/components/fluid/pet/Pet";
import { BUDDY } from "@/components/landing/buddy";
import { Logo } from "@/components/logo";
import { Icon, type IconName } from "@/components/panel/icons";
import { Button, IconButton } from "@/components/panel/ui";
import { entrar } from "./actions";
import s from "./entrar.module.css";

/* Entrar: o palco do estúdio à esquerda (o mascote reage ao que acontece nos campos) e o formulário à direita: criar conta, entrar ou senha nova. */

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

type Modo = "criar" | "entrar" | "nova";

const TEXTOS: Record<Modo, { titulo: [string, string, string]; lead: string; botao: string; pendente: string; ola: string }> = {
  criar: {
    titulo: ["Seu ", "estúdio", " começa aqui."],
    lead: "Crie sua conta. Ela é a dona deste estúdio; depois dá para chamar a equipe.",
    botao: "Criar conta e entrar",
    pendente: "Montando o estúdio…",
    ola: "Oi! Primeira vez? Bora criar sua conta.",
  },
  entrar: {
    titulo: ["De volta ao ", "estúdio", "."],
    lead: "Entre com o e-mail e a senha da sua conta.",
    botao: "Entrar no estúdio",
    pendente: "Conferindo…",
    ola: "Oi! Bora fazer vídeo?",
  },
  nova: {
    titulo: ["Uma senha ", "nova", "."],
    lead: "Escolha outra senha para a sua conta. Isso só funciona aqui, no computador do estúdio.",
    botao: "Salvar e entrar",
    pendente: "Trocando…",
    ola: "Acontece! Escolhe uma senha nova.",
  },
};

const DICA_CAMPO: Record<string, string> = {
  nome: "Como eu te chamo?",
  email: "O e-mail que você vai usar para entrar.",
  servidor: "A senha que já protegia este painel.",
  senha: "A senha, por favor.",
};

export function LoginScreen({
  next,
  setup,
  serverPassword,
  canReset,
}: {
  next: string;
  setup: boolean;
  /** para criar a primeira conta: "env" = pede VIRAL3D_SENHA; "antiga" = a senha que o painel tinha */
  serverPassword: "env" | "antiga" | null;
  canReset: boolean;
}) {
  const [state, action, pending] = useActionState(entrar, {});
  const [modo, setModo] = useState<Modo>(setup ? "criar" : "entrar");
  const [show, setShow] = useState(false);
  const [typed, setTyped] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [filled, setFilled] = useState(false);
  const error = !typed && !pending ? state.error : undefined;
  const t = TEXTOS[modo];
  const novaSenha = modo !== "entrar";

  const react: Reaction = pending
    ? { mood: "curious", say: t.pendente }
    : error
      ? { mood: "surprised", say: modo === "entrar" ? "Hmm, não confere. Tenta de novo?" : "Opa, falta um detalhe." }
      : show && filled
        ? { mood: "surprised", say: "Ei, tá aparecendo!" }
        : filled && focus === "senha"
          ? { mood: "sleepy", say: "Pode digitar, não tô olhando." }
          : focus && DICA_CAMPO[focus]
            ? { mood: "curious", say: modo !== "entrar" && focus === "senha" ? `Uma senha boa, com ${MIN} letras ou mais.` : DICA_CAMPO[focus] }
            : { mood: "idle", say: t.ola };

  const trocar = (m: Modo) => {
    setModo(m);
    setTyped(true); // o erro do outro modo não aparece aqui
    setFilled(false);
    setShow(false);
  };

  return (
    <main className={`panel ${s.screen}`}>
      <Stage react={react} />

      <section aria-labelledby="entrar-titulo" className={`${s.side} ${s.enter}`}>
        <div key={`titulo-${modo}`} className={s.enter}>
          <h1 id="entrar-titulo" className={s.title}>
            {t.titulo[0]}
            <em>{t.titulo[1]}</em>
            {t.titulo[2]}
          </h1>
          <p className={s.lead}>{t.lead}</p>
        </div>

        {/* o erro some enquanto confere e volta depois: a classe sai e entra, e o formulário sacode a cada tentativa */}
        <form
          key={modo}
          action={action}
          onSubmit={() => {
            setTyped(false);
            setFilled(false); // o React limpa o formulário depois de enviar
          }}
          onFocus={(e) => setFocus(nomeDoCampo(e.target))}
          onBlur={() => setFocus(null)}
          onChange={(e) => {
            const el: EventTarget = e.target;
            setTyped(true);
            if (el instanceof HTMLInputElement && el.name === "senha") setFilled(el.value.length > 0);
          }}
          className={`grid gap-4 ${error ? s.shake : ""}`}
        >
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="modo" value={modo} />
          {modo === "criar" && serverPassword && (
            <Campo
              name="servidor"
              label={serverPassword === "env" ? "Senha do servidor" : "Senha atual do painel"}
              hint={serverPassword === "env" ? "A de VIRAL3D_SENHA. Ela continua valendo para entrar como dono." : "A senha que o painel pedia até agora. Ela sai quando a conta for criada."}
              type="password"
              autoComplete="current-password"
              error={state.campo === "servidor" ? error : undefined}
            />
          )}
          {modo === "criar" && <Campo name="nome" label="Seu nome" autoComplete="name" maxLength={80} error={state.campo === "nome" ? error : undefined} />}
          <Campo
            name="email"
            label="E-mail"
            type="email"
            autoComplete={modo === "criar" ? "email" : "username"}
            inputMode="email"
            error={state.campo === "email" ? error : undefined}
          />
          <Campo
            name="senha"
            label={modo === "nova" ? "Senha nova" : "Senha"}
            hint={novaSenha ? `Pelo menos ${MIN} caracteres.` : undefined}
            type={show ? "text" : "password"}
            autoComplete={novaSenha ? "new-password" : "current-password"}
            minLength={novaSenha ? MIN : undefined}
            error={state.campo === "senha" || (error && !state.campo) ? error : undefined}
            extra={
              <IconButton
                type="button"
                icon="eye"
                size="sm"
                label={show ? "Esconder a senha" : "Mostrar a senha"}
                aria-pressed={show}
                onClick={() => setShow((v) => !v)}
                className="absolute top-1/2 right-1 -translate-y-1/2 aria-pressed:text-fg"
              />
            }
          />
          <Button type="submit" variant="primary" block loading={pending} iconRight={pending ? undefined : modo === "criar" ? "sparkles" : "play"}>
            {pending ? t.pendente : t.botao}
          </Button>
        </form>

        <div className={s.hint}>
          <Icon name={modo === "criar" ? "lock" : "key"} size={14} className="mt-px flex-none" />
          <span>
            {modo === "criar" && "A conta fica guardada só neste computador, com a senha embaralhada. Você continua conectado aqui; ninguém de fora entra sem e-mail e senha."}
            {modo === "entrar" && (
              <>
                O acesso fica salvo neste navegador.{" "}
                {canReset ? (
                  <button type="button" className={s.link} onClick={() => trocar("nova")}>
                    Esqueci a senha
                  </button>
                ) : (
                  "Esqueceu a senha? Peça para o dono da conta trocar em Conta › Equipe."
                )}
              </>
            )}
            {modo === "nova" && (
              <button type="button" className={s.link} onClick={() => trocar("entrar")}>
                Lembrei, voltar para entrar
              </button>
            )}
          </span>
        </div>
      </section>
    </main>
  );
}

const MIN = 8;
const nomeDoCampo = (el: EventTarget) => (el instanceof HTMLInputElement && el.name ? el.name : null);

function Campo({
  name,
  label,
  hint,
  error,
  extra,
  ...input
}: { name: string; label: string; hint?: string; error?: string; extra?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = `campo-${name}`;
  return (
    <div className="ui-field">
      <label htmlFor={id} className="ui-label">{label}</label>
      <div className="relative">
        <input
          id={id}
          name={name}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erro` : hint ? `${id}-dica` : undefined}
          className={`ui-input ${extra ? "pr-12" : ""}`}
          {...input}
        />
        {extra}
      </div>
      {error ? (
        <span id={`${id}-erro`} className="ui-error" role="alert">
          <Icon name="alert" size={12} />
          {error}
        </span>
      ) : (
        hint && <span id={`${id}-dica`} className="text-cap text-fg3">{hint}</span>
      )}
    </div>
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
