"use client";

import { useEffect, useState } from "react";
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

/** Botão do topo: baixa direto o instalador do sistema de quem visita. Sem sistema reconhecido, leva à seção. */
export function HeroDownload({ downloads }: { downloads: Download[] }) {
  const detected = useDetected(downloads);
  const [started, setStarted] = useState(false);
  if (!detected) return <a href="#instalar" className="btn px-7 py-4">Baixar grátis para PC</a>;
  return (
    <span className="relative flex flex-col items-center">
      <a href={detected.file.href} onClick={() => setStarted(true)} className="btn gap-2.5 px-7 py-4">
        <OsIcon os={detected.os} className="size-[18px]" />
        Baixar para {detected.os}
      </a>
      {started && (
        <a href="#instalar" className="absolute top-full mt-2 font-mono text-[12px] whitespace-nowrap text-muted underline-offset-4 hover:underline">
          O download começou · como abrir na 1ª vez
        </a>
      )}
    </span>
  );
}

/** Lista de instaladores: o do sistema de quem visita sobe para o topo, marcado. */
export function DownloadList({ downloads }: { downloads: Download[] }) {
  const detected = useDetected(downloads);
  const list = detected ? [...downloads].sort((a, b) => Number(b.os === detected.os) - Number(a.os === detected.os)) : downloads;

  return (
    <ul className="mt-8 grid gap-2">
      {list.map((d) => {
        const mine = detected?.os === d.os;
        const main = mine ? detected.file : d.files[0];
        const more = d.files.filter((f) => f !== main);
        return (
          <li key={d.os} className={`rounded-[14px] bg-[#0b0b0c] p-2 text-text ${mine ? "ring-2 ring-[#0b0b0c] ring-offset-2 ring-offset-accent" : ""}`}>
            <a href={main.href} className="group flex items-center gap-4 rounded-[10px] px-3 py-2.5 transition-colors duration-200 hover:bg-white/5">
              <span className="grid size-11 flex-none place-items-center rounded-[10px] bg-white/[0.07]">
                <OsIcon os={d.os} className="size-[22px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-[19px] font-semibold">{d.os}</span>
                  {mine && <span className="rounded-full bg-accent px-2 py-0.5 font-mono text-[11px] font-bold tracking-[0.04em] text-[#0b0b0c] uppercase">seu computador</span>}
                </span>
                <span className="block font-mono text-[12px] text-muted">{main.label} · {d.note}</span>
              </span>
              <span className="grid size-10 flex-none place-items-center rounded-full bg-accent text-[#0b0b0c] transition-transform group-hover:translate-y-0.5" aria-hidden>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 2v9M4 7l4 4 4-4M3 14h10" /></svg>
              </span>
            </a>
            {more.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-3 pt-1 pb-2">
                {more.map((f) => (
                  <a key={f.label} href={f.href} className="rounded-full border border-white/15 px-3 py-1 font-mono text-[12px] text-muted transition-colors hover:border-accent hover:text-accent">
                    {f.label}
                  </a>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
