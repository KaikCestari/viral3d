"use client";

import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { Segmented, Select } from "@/components/panel/form";
import { Icon } from "@/components/panel/icons";
import { Badge, Button, cx } from "@/components/panel/ui";
import { GENDER_WORD, LANGUAGES, VOICES, sampleOf, voiceOf, type Voice } from "@/lib/voices";

/*
 * Vozes da narração.
 * - VoicePicker: catálogo com filtro de idioma e gênero (tela Voz e "Trocar" do novo vídeo).
 * - VoiceField: linha compacta com a voz escolhida, ouvir e trocar (abre o catálogo ali mesmo).
 * - PlayButton: ouvir/parar a amostra de uma voz.
 * Toca uma amostra por vez na página inteira.
 */

/* ------------------------------------------------------------------ amostra (uma por vez) */

let audio: HTMLAudioElement | null = null;
let playingId: string | null = null;
const subs = new Set<() => void>();
const setPlaying = (id: string | null) => {
  playingId = id;
  subs.forEach((s) => s());
};

function toggleSample(id: string, src: string | null) {
  if (!audio) {
    audio = new Audio();
    audio.onended = () => setPlaying(null);
    audio.onerror = () => setPlaying(null);
  }
  if (playingId === id) {
    audio.pause();
    setPlaying(null);
    return;
  }
  if (!src) return;
  audio.src = src;
  audio.play().catch(() => setPlaying(null));
  setPlaying(id);
}

function useSample() {
  const playing = useSyncExternalStore(
    (s) => {
      subs.add(s);
      return () => subs.delete(s);
    },
    () => playingId,
    () => null,
  );
  // a tela some (navegação) ou o catálogo fecha: para a amostra
  useEffect(
    () => () => {
      if (playingId) {
        audio?.pause();
        setPlaying(null);
      }
    },
    [],
  );
  return { playing, toggle: toggleSample };
}

const genderWord = (g: Voice["gender"]) => GENDER_WORD[g];

/* ------------------------------------------------------------------ peças */

export function PlayButton({ id, src, playing, onToggle, size = "md" }: { id: string; src: string | null; playing: boolean; onToggle: (id: string, src: string | null) => void; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(id, src);
      }}
      disabled={!src}
      aria-label={playing ? "Parar amostra" : "Ouvir amostra"}
      aria-pressed={playing}
      title={playing ? "Parar amostra" : "Ouvir amostra"}
      className={cx(
        "ui-btn ui-btn-icon relative z-10",
        size === "sm" && "ui-btn-sm",
        playing ? "border-transparent bg-fg text-on-accent hover:bg-white" : "ui-btn-secondary",
      )}
    >
      <Icon name={playing ? "stop" : "play"} size={size === "sm" ? 12 : 14} />
    </button>
  );
}

/** Catálogo de vozes com filtro de idioma e gênero. `compact`: menos colunas (dentro de um formulário). */
export function VoicePicker({ value, onChange, compact = false, extra = [] }: { value: string; onChange: (id: string) => void; compact?: boolean; extra?: Voice[] }) {
  const [lang, setLang] = useState(voiceOf(value, extra).lang);
  const [gender, setGender] = useState<"all" | "f" | "m">("all");
  const { playing, toggle } = useSample();
  const name = useId();
  const list = useMemo(() => [...extra, ...VOICES].filter((v) => v.lang === lang && (gender === "all" || v.gender === gender)), [extra, lang, gender]);

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Select aria-label="Idioma" value={lang} onChange={(e) => setLang(e.target.value)} className="min-w-0 flex-1 sm:w-60 sm:flex-none">
          {Object.entries(LANGUAGES).map(([id, l]) => (
            <option key={id} value={id}>
              {l.label}
            </option>
          ))}
        </Select>
        <Segmented
          size="sm"
          label="Gênero da voz"
          value={gender}
          onChange={setGender}
          className="max-sm:w-full max-sm:grid"
          options={[
            { value: "all", label: "Todas" },
            { value: "f", label: "Femininas" },
            { value: "m", label: "Masculinas" },
          ]}
        />
      </div>

      <div role="radiogroup" aria-label="Voz da narração" className={cx("grid gap-2", compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3")}>
        {list.map((v) => {
          const on = v.id === value;
          return (
            <div
              key={v.id}
              className={cx(
                "relative flex min-h-[52px] items-center gap-3 rounded-lg border py-2 pr-3 pl-2 transition-colors duration-150",
                "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-fg",
                on ? "border-fg/45 bg-s3" : "border-edge bg-s2/60 hover:border-edge3",
              )}
            >
              <PlayButton id={v.id} src={sampleOf(v)} playing={playing === v.id} onToggle={toggle} size="sm" />
              {/* o rótulo cobre a linha toda (menos o botão de ouvir): tocar em qualquer lugar escolhe */}
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 before:absolute before:inset-0 before:content-['']">
                <input type="radio" name={name} value={v.id} checked={on} onChange={() => onChange(v.id)} className="sr-only" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-ui font-medium text-fg">{v.name}</span>
                    <span className="flex-none text-cap text-fg3">{genderWord(v.gender)}</span>
                    {v.accent && <Badge className="max-sm:hidden">sotaque leve</Badge>}
                    {v.provider === "elevenlabs" && <Badge className="max-sm:hidden">ElevenLabs</Badge>}
                  </span>
                  <span className="block truncate text-cap text-fg3">{v.tone}</span>
                </span>
                <Icon name="check" className={on ? "text-fg" : "invisible"} />
              </label>
            </div>
          );
        })}
        {!list.length && <p className="text-ui text-fg3">Nenhuma voz com esse filtro.</p>}
      </div>
    </div>
  );
}

/** Linha compacta: voz escolhida + ouvir + trocar (abre o catálogo logo abaixo). */
export function VoiceField({ value, onChange, extra = [] }: { value: string; onChange: (id: string) => void; extra?: Voice[] }) {
  const [open, setOpen] = useState(false);
  const { playing, toggle } = useSample();
  const v = voiceOf(value, extra);
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <PlayButton id={v.id} src={sampleOf(v)} playing={playing === v.id} onToggle={toggle} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-ui font-medium text-fg">
            {v.name} <span className="font-normal text-fg3">· {genderWord(v.gender)}</span>
          </div>
          <div className="truncate text-cap text-fg3">{LANGUAGES[v.lang]?.label ?? v.lang} · o roteiro sai neste idioma{v.provider === "elevenlabs" ? " · ElevenLabs" : ""}</div>
        </div>
        <Button type="button" size="sm" variant="ghost" aria-expanded={open} iconRight={open ? "chevron-up" : "chevron-down"} onClick={() => setOpen((o) => !o)} className="sm:-mr-2">
          {open ? "Fechar" : "Trocar"}
        </Button>
      </div>
      {open && <VoicePicker compact value={value} onChange={onChange} extra={extra} />}
    </div>
  );
}
