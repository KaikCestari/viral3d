"use client";

import { useEffect, useRef, useState } from "react";
import { MorphButton, type MorphButtonState } from "@/components/fluid/morph-button/MorphButton";
import { SegmentedPicker } from "@/components/fluid/segmented-picker/SegmentedPicker";
import { JumpButton } from "@/components/landing/jump-button";
import { OsIcon, type OsName } from "@/components/landing/os-icons";

export type Download = { os: OsName; note: string; files: { label: string; href: string }[] };
type Detected = { os: OsName; file: { label: string; href: string } };

/**
 * Descobre o sistema de quem visita e o instalador certo para ele. Celular e tablet ficam de fora (o app é
 * só para computador). No Mac, o Chrome/Edge contam a arquitetura; o Safari sempre diz "Intel", então sem
 * essa informação vale o Apple Silicon, que é o de todo Mac vendido desde 2020.
 */
async function detect(downloads: Download[]): Promise<Detected | null> {
  const nav = navigator as Navigator & {
    userAgentData?: { platform?: string; mobile?: boolean; getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }> };
  };
  const ua = nav.userAgent;
  const platform = nav.userAgentData?.platform || nav.platform || "";
  if (nav.userAgentData?.mobile || /android|iphone|ipad|ipod|mobile/i.test(ua)) return null;

  let os: OsName | null = null;
  if (/win/i.test(platform) || /windows/i.test(ua)) os = "Windows";
  else if (/mac/i.test(platform) || /mac os x/i.test(ua)) os = nav.maxTouchPoints > 1 ? null : "macOS"; // iPad pede site de "computador"
  else if (/linux|x11/i.test(platform) || /linux|x11/i.test(ua)) os = "Linux";
  if (!os) return null;

  const d = downloads.find((x) => x.os === os);
  if (!d) return null;
  let file = d.files[0];
  if (os === "macOS") {
    let arch = "arm64";
    try {
      const v = await nav.userAgentData?.getHighEntropyValues?.(["architecture"]);
      if (v?.architecture === "x86") arch = "x64";
    } catch {}
    file = d.files.find((f) => f.href.endsWith(`mac-${arch}.dmg`)) ?? file;
  }
  return { os, file };
}

function useDetected(downloads: Download[]) {
  const [detected, setDetected] = useState<Detected | null>(null);
  useEffect(() => {
    let alive = true;
    detect(downloads).then((d) => { if (alive) setDetected(d); });
    return () => { alive = false; };
  }, [downloads]);
  return detected;
}

/** O botão de baixar: encolhe numa bolinha enquanto o navegador pega o arquivo e reabre com o visto. */
function DownloadButton({ href, label }: { href: string; label: string }) {
  const [state, setState] = useState<MorphButtonState>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return (
    <MorphButton
      state={state}
      labels={{ idle: label, loading: "Baixando", done: "O download começou" }}
      onClick={() => {
        if (state !== "idle") return;
        setState("loading");
        window.location.assign(href);
        timers.current = [setTimeout(() => setState("done"), 1400), setTimeout(() => setState("idle"), 7000)];
      }}
    />
  );
}

/** Botão do topo: baixa direto o instalador do sistema de quem visita. Sem sistema reconhecido, leva à seção. */
export function HeroDownload({ downloads }: { downloads: Download[] }) {
  const detected = useDetected(downloads);
  if (!detected) return <JumpButton to="#instalar">Baixar grátis para PC</JumpButton>;
  return <DownloadButton href={detected.file.href} label={`Baixar para ${detected.os}`} />;
}

const ON_ACCENT = { "--fluid-text": "#0b0b0c", "--fluid-accent": "#0b0b0c", "--fluid-on-accent": "#f4f4f5", "--fluid-focus": "#0b0b0c" } as React.CSSProperties;
const ON_DARK = { "--fluid-text": "var(--color-text)", "--fluid-accent": "var(--color-accent)", "--fluid-on-accent": "#0b0b0c", "--fluid-focus": "var(--color-accent)" } as React.CSSProperties;

/** Instaladores: a pílula escolhe o sistema (já vem no de quem visita) e o cartão mostra os arquivos dele. */
export function DownloadPicker({ downloads }: { downloads: Download[] }) {
  const detected = useDetected(downloads);
  const [picked, setPicked] = useState<OsName | null>(null);
  const os = picked ?? detected?.os ?? downloads[0].os;
  const d = downloads.find((x) => x.os === os) ?? downloads[0];
  const mine = detected?.os === d.os;
  const main = mine ? detected.file : d.files[0];
  const more = d.files.filter((f) => f !== main);

  return (
    <div style={ON_ACCENT}>
      <SegmentedPicker
        label="Sistema"
        value={d.os}
        onChange={setPicked}
        options={downloads.map((x) => ({
          value: x.os,
          label: (
            <span className="inline-flex items-center gap-2">
              <OsIcon os={x.os} className="size-4" />
              {x.os}
            </span>
          ),
        }))}
      />

      <div className="mt-3 rounded-[24px] bg-[#0b0b0c] p-6 text-text sm:p-8" style={ON_DARK}>
        <div className="flex items-center gap-4">
          <span className="grid size-14 flex-none place-items-center rounded-[14px] bg-white/[0.07]">
            <OsIcon os={d.os} className="size-7" />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-display text-[26px] leading-none font-extrabold">{d.os}</span>
              {mine && <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.04em] text-[#0b0b0c] uppercase">seu computador</span>}
            </p>
            <p className="mt-1.5 font-mono text-[12px] text-muted">{main.label} · {d.note}</p>
          </div>
        </div>

        <div className="mt-7">
          <DownloadButton key={main.href} href={main.href} label={`Baixar ${main.label}`} />
        </div>

        {more.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-5">
            <span className="mr-1 font-mono text-[12px] text-ghost">Outros arquivos</span>
            {more.map((f) => (
              <a key={f.label} href={f.href} className="rounded-full border border-white/15 px-3 py-1 font-mono text-[12px] text-muted transition-colors hover:border-accent hover:text-accent">
                {f.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
