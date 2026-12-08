"use client";

import { useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "@/components/panel/client";
import { Field, Segmented, Select } from "@/components/panel/form";
import { Icon } from "@/components/panel/icons";
import { Badge, Button, EmptyState, IconButton, Spinner, cx } from "@/components/panel/ui";
import { DEFAULT_VOICE, GENDER_WORD, LANGUAGES, VOICES, sampleOf, voiceOf, type Voice } from "@/lib/voices";
import { setDefaultVoice } from "../actions";

const GENDER = GENDER_WORD;

/** Toca uma amostra por vez. Para quando a tela some (navegação) ou sai da página. */
function useSample() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  useLayoutEffect(
    () => () => {
      audio.current?.pause();
      setPlaying(null);
      setLoading(null);
    },
    [],
  );

  function toggle(id: string, src: string | null) {
    if (!audio.current) {
      const a = new Audio();
      a.preload = "none";
      a.onended = () => setPlaying(null);
      a.onplaying = () => setLoading(null);
      audio.current = a;
    }
    const a = audio.current;
    if (playing === id) {
      a.pause();
      setPlaying(null);
      setLoading(null);
      return;
    }
    if (!src) {
      toast("Esta voz não tem amostra.", { tone: "error" });
      return;
    }
    a.src = src;
    setPlaying(id);
    setLoading(id);
    a.play().catch((e: unknown) => {
      // trocar de amostra no meio interrompe a anterior: não é erro
      if (e instanceof DOMException && e.name === "AbortError") return;
      setPlaying(null);
      setLoading(null);
      toast("Não consegui tocar a amostra.", { tone: "error" });
    });
  }
  return { playing, loading, toggle };
}

export function VoiceSettings({ initial, extra = [] }: { initial: string | null; extra?: Voice[] }) {
  const [saved, setSaved] = useState(voiceOf(initial || DEFAULT_VOICE, extra).id);
  const [voice, setVoice] = useState(saved);
  const [lang, setLang] = useState(voiceOf(saved, extra).lang);
  const [gender, setGender] = useState<"all" | "f" | "m">("all");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const { playing, loading, toggle } = useSample();
  // as vozes da ElevenLabs entram primeiro, no idioma delas (português: o modelo multilíngue fala o roteiro)
  const all = useMemo(() => [...extra, ...VOICES], [extra]);
  const list = useMemo(() => all.filter((v) => v.lang === lang && (gender === "all" || v.gender === gender)), [all, lang, gender]);
  const dirty = voice !== saved;
  const v = voiceOf(voice, extra);

  // a voz salva mudou em outro lugar (outra aba): acompanha, se não houver escolha pendente
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    const id = voiceOf(initial || DEFAULT_VOICE, extra).id;
    if (voice === saved) setVoice(id);
    setSaved(id);
  }

  function save() {
    start(async () => {
      setError("");
      try {
        const r = await setDefaultVoice(voice);
        if (r.error) setError(r.error);
        else {
          setSaved(voice);
          toast(`${voiceOf(voice, extra).name} é a voz padrão`, { tone: "ok" });
        }
      } catch {
        setError("Não consegui salvar. Tente de novo.");
      }
    });
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Idioma" className="w-full sm:w-64">
          <Select value={lang} onChange={(e) => setLang(e.target.value)}>
            {Object.entries(LANGUAGES).map(([id, l]) => (
              <option key={id} value={id}>
                {l.label} ({all.filter((x) => x.lang === id).length})
              </option>
            ))}
          </Select>
        </Field>
        <Segmented
          label="Gênero"
          value={gender}
          onChange={setGender}
          className="max-sm:grid max-sm:w-full"
          options={[
            { value: "all", label: "Todas" },
            { value: "f", label: "Femininas" },
            { value: "m", label: "Masculinas" },
          ]}
        />
      </div>

      {list.length ? (
        <div role="radiogroup" aria-label="Voz padrão" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((x) => {
            const on = x.id === voice;
            const isPlaying = playing === x.id;
            return (
              <div
                key={x.id}
                className={cx(
                  "relative flex items-center gap-3 rounded-xl border py-2.5 pr-3 pl-2.5 transition-colors",
                  on ? "border-fg/45 bg-s2" : "border-edge bg-s1 hover:border-edge3",
                )}
              >
                {loading === x.id ? (
                  <span className="grid size-9 flex-none place-items-center rounded-lg border border-edge2 bg-s2 text-accent max-sm:size-11">
                    <Spinner size={16} label="Carregando a amostra" />
                  </span>
                ) : (
                  <IconButton
                    icon={isPlaying ? "stop" : "play"}
                    label={isPlaying ? `Parar a amostra de ${x.name}` : `Ouvir ${x.name}`}
                    variant="secondary"
                    onClick={() => toggle(x.id, sampleOf(x))}
                    className={cx("relative z-[1] flex-none", isPlaying && "border-accent/50 text-accent")}
                  />
                )}
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch before:absolute before:inset-0 before:rounded-xl">
                  <input type="radio" name="voz-padrao" value={x.id} checked={on} onChange={() => setVoice(x.id)} className="peer sr-only" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-body font-medium text-fg">{x.name}</span>
                      <span className="text-cap text-fg3">{GENDER[x.gender]}</span>
                      {x.id === saved && <Badge tone="ok">Padrão</Badge>}
                      {x.accent && <Badge title="Voz estrangeira falando o idioma">Sotaque leve</Badge>}
                      {x.provider === "elevenlabs" && <Badge title="Voz da sua conta da ElevenLabs; gasta créditos dela">ElevenLabs</Badge>}
                    </span>
                    <span className="block truncate text-ui text-fg2">{x.tone}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cx("grid size-4 flex-none place-items-center rounded-full border transition", on ? "border-fg bg-fg shadow-[inset_0_0_0_3.5px_var(--color-s2)]" : "border-edge3")}
                  />
                  <span className="pointer-events-none absolute inset-0 rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg" />
                </label>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState icon="waveform" title="Nenhuma voz com esse filtro" action={<Button size="sm" onClick={() => setGender("all")}>Mostrar todas</Button>}>
          Este idioma não tem vozes {gender === "f" ? "femininas" : "masculinas"} no catálogo.
        </EmptyState>
      )}

      {/* barra grudada embaixo com a escolha atual */}
      <div className="sticky bottom-[calc(var(--ui-bottom)+12px)] z-30 mt-2 grid grid-cols-1 gap-2 rounded-xl border border-edge2 bg-s1/95 p-3 pl-4 shadow-pop backdrop-blur-xl lg:bottom-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-cap text-fg3">{dirty ? "Nova voz padrão" : "Voz padrão"}</div>
            <div className="truncate text-body">
              <span className="font-medium text-fg">{v.name}</span>
              <span className="text-fg2">
                {" "}
                · {GENDER[v.gender]} · {LANGUAGES[v.lang]?.label ?? v.lang}
              </span>
            </div>
          </div>
          {dirty ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => { setVoice(saved); setError(""); }} disabled={pending} className="max-sm:hidden">
                Desfazer
              </Button>
              <Button variant="primary" onClick={save} loading={pending}>
                {pending ? "Salvando…" : "Usar como padrão"}
              </Button>
            </>
          ) : (
            <span className="flex flex-none items-center gap-1.5 text-ui text-fg2">
              <Icon name="check" size={14} className="text-ok" />
              Salva
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="flex items-center gap-1.5 text-cap text-danger">
            <Icon name="alert" size={12} />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
