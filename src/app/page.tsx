import fs from "node:fs";
import path from "node:path";
import { Reveal } from "@/components/landing-client";
import { CreateDialog } from "@/components/landing/create-dialog";
import { FRAME_RADIUS } from "@/components/landing/frame";
import { HeroStage } from "@/components/landing/hero-stage";
import { OsIcon, type OsName } from "@/components/landing/os-icons";
import { SiteNav } from "@/components/landing/site-nav";
import { Showcase, type StyleItem } from "@/components/landing/showcase";
import { FAQ, VIDEOS } from "@/lib/content";

// endereço do repositório (defina NEXT_PUBLIC_REPO_URL quando publicar no GitHub)
const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/KaikCestari/viral3d";

const wrap = "mx-auto w-full max-w-[1400px] px-4 sm:px-8";

// só entram os exemplos que têm vídeo em public/videos
function styleItems(): StyleItem[] {
  const dir = path.join(process.cwd(), "public", "videos");
  return VIDEOS.filter((v) => fs.existsSync(path.join(dir, `${v.slug}.mp4`))).map((v) => ({
    slug: v.slug,
    style: v.style,
    topic: v.topic,
    desc: v.desc,
    hasSound: fs.existsSync(path.join(dir, `${v.slug}-som.mp4`)),
  }));
}

/* Tempos medidos num vídeo de 45 s rodando neste projeto (Claude Code + render sem placa de vídeo). */
const STAGES = [
  { time: "Um minuto", grow: 72, color: "#6f9bb0", text: "Primeiro, a pesquisa busca na web e guarda a fonte de cada fato." },
  { time: "Um minuto", grow: 56, color: "#c9a27a", text: "Depois, ganchos, roteiro, storyboard e o texto do post." },
  { time: "Minuto e meio", grow: 95, color: "#e57f9c", text: "Então a voz neural narra e o Whisper marca cada palavra." },
  { time: "Uns quinze minutos", grow: 900, color: "#ff5b1f", text: "Por fim, o Remotion monta o 3D em 1080 × 1920." },
];

// Instaladores publicados pelo GitHub Actions (.github/workflows/desktop.yml) na Release da tag v<versão>.
// Os nomes seguem o artifactName do electron-builder.yml: Viral3D-<versão>-<os>-<arch>.<ext>.
const VERSION: string = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")).version;
const file = (name: string) => `${REPO_URL}/releases/download/v${VERSION}/Viral3D-${VERSION}-${name}`;
type Download = { os: OsName; note: string; files: { label: string; href: string }[] };
const DOWNLOADS: Download[] = [
  { os: "Windows", note: "64 bits · sem pedir administrador", files: [{ label: "Instalador .exe", href: file("win-x64.exe") }] },
  {
    os: "macOS",
    note: "confirme ao abrir na 1ª vez",
    files: [
      { label: "Apple Silicon .dmg", href: file("mac-arm64.dmg") },
      { label: "Intel .dmg", href: file("mac-x64.dmg") },
      { label: "Apple Silicon .zip", href: file("mac-arm64.zip") },
      { label: "Intel .zip", href: file("mac-x64.zip") },
    ],
  },
  {
    os: "Linux",
    note: "x64",
    files: [
      { label: "AppImage", href: file("linux-x86_64.AppImage") },
      { label: ".deb", href: file("linux-amd64.deb") },
      { label: ".rpm", href: file("linux-x86_64.rpm") },
      { label: ".tar.gz", href: file("linux-x64.tar.gz") },
    ],
  },
];

// o que o app faz, tirado das funções reais (README: agentes, formatos, painel, postagem)
const FEATURES = [
  { title: "Pesquisa com fontes", text: "Busca o tema na web e guarda de onde veio cada fato." },
  { title: "Três ganchos", text: "Três aberturas para os 2 primeiros segundos. Você escolhe a melhor." },
  { title: "Roteiro e storyboard", text: "Texto narrado com tempo por cena e o que cada cena mostra. Dá para corrigir à mão." },
  { title: "Narração com voz neural", text: "14 vozes em português e 9 idiomas, com amostra para ouvir antes." },
  { title: "Legenda palavra a palavra", text: "O Whisper marca o tempo de cada palavra e a legenda acompanha a fala." },
  { title: "Animação em 3D", text: "Cenas montadas no tempo da narração, em 1080 × 1920, em mais de dez estilos." },
  { title: "Quatro formatos", text: "Explicativo 3D, edit com tipografia, historinha com personagem e top lista." },
  { title: "Você escolhe a IA", text: "Claude Code ou Codex, com o modelo que quiser em cada vídeo." },
  { title: "Posta e agenda", text: "Instagram, TikTok, YouTube e Facebook, com legenda e hashtags prontas." },
];

export default function Home() {
  const items = styleItems();
  const pick = ["cristal", "inflavel", "anatomia", "feltro", "isometrico"].flatMap((s) => items.find((i) => i.slug === s) ?? []);
  const heroClips = pick.length ? pick : items.slice(0, 4);
  const wall = items.map((i) => i.slug);

  return (
    <main>
      <SiteNav repo={REPO_URL} />

      {/* ------------------------------------------------ herói: parede de quadros 9:16 + título centralizado + palco */}
      <section id="top" aria-labelledby="hero-title" className="relative isolate overflow-hidden pb-24 md:pb-32">
        {/* parede de capas deslizando devagar atrás do título */}
        <div aria-hidden className="absolute inset-x-0 top-0 -z-20 h-[min(100svh,980px)] overflow-hidden">
          <div className="hero-wall absolute top-[6%] left-0 flex gap-4">
            {[...wall, ...wall].map((slug, n) => (
              <div
                key={n}
                className="aspect-[9/16] h-[min(62svh,560px)] flex-none bg-surface bg-cover bg-center"
                style={{
                  backgroundImage: `url(/videos/${slug}.jpg)`,
                  borderRadius: FRAME_RADIUS,
                  transform: `translateY(${[0, 14, 4, 18, 8, 12, 2, 16][n % 8]}%)`,
                }}
              />
            ))}
          </div>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,rgb(11_11_12/.55),rgb(11_11_12/.9)_70%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(11_11_12/.6)_0%,transparent_18%,transparent_45%,var(--color-bg)_92%)]" />
          <div className="absolute top-[18%] left-1/2 h-[420px] w-[min(900px,90vw)] -translate-x-1/2 rounded-full bg-accent/25 blur-[120px]" />
        </div>

        <div className={`${wrap} flex flex-col items-center pt-36 text-center md:pt-[clamp(170px,22svh,240px)]`}>
          <a href="#como" data-rise="1" className="inline-flex h-[34px] max-w-full items-center gap-2.5 rounded-full bg-surface/80 pr-4 pl-1 text-[13px] text-muted backdrop-blur-md transition-colors hover:text-text sm:text-[14px]">
            <b className="inline-flex h-[26px] items-center rounded-full bg-accent px-2.5 font-mono text-[11px] font-bold tracking-[0.06em] text-[#0b0b0c] uppercase">Novo</b>
            <span className="truncate">Narração com voz neural, em 14 vozes</span>
            <span aria-hidden>→</span>
          </a>

          <h1 id="hero-title" data-rise="2" className="display mt-7 text-[clamp(40px,6.6vw,104px)] [text-shadow:0_2px_30px_#0b0b0c]">
            <span className="block">Escreva o tema.</span>
            <span className="hero-glow block pb-[0.08em]">Sai narrado e em 3D.</span>
          </h1>

          <p data-rise="3" className="mt-7 max-w-[680px] text-[17px] leading-relaxed text-[#cfcfd6] [text-shadow:0_2px_24px_#0b0b0c] md:text-[20px]">
            O Viral3D é um <strong className="font-semibold text-text">app grátis para o seu PC</strong> que transforma um tema em vídeo vertical. Ele pesquisa, escreve o roteiro, narra com voz neural, legenda e anima em 3D. Sai pronto para Reels, TikTok e Shorts.
          </p>

          <div data-rise="4" className="mt-9 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <a href="#instalar" className="btn px-7 py-4">Baixar grátis para PC</a>
            <a href="#estilos" className="btn btn-ghost px-7 py-4">Ver os estilos</a>
          </div>

          <p data-rise="5" className="mt-5 font-mono text-[12px] text-ghost">
            Grátis · Windows, macOS e Linux · sem criar conta · usa o Claude Code ou o Codex que você já tem
          </p>
        </div>

        <div data-rise="6" className="mx-auto mt-[clamp(64px,9vw,130px)] w-full max-w-[1160px] px-4 sm:px-8">
          <HeroStage clips={heroClips} />
          <p className="mt-5 flex items-center justify-center gap-2.5 text-center font-mono text-[12px] text-ghost">
            <span className="size-[7px] flex-none rounded-full bg-accent pulse-dot" />
            prévia ao vivo · vídeos reais feitos pelo app, com narração e sem edição
          </p>
        </div>
      </section>

      {/* ------------------------------------------------ estilos (a coisa viva) */}
      <section id="estilos" className="pt-32 md:pt-48">
        <div className={wrap}>
          <Reveal>
            <h2 className="display mb-12 text-[clamp(48px,6.4vw,104px)] lowercase">nada foi filmado</h2>
          </Reveal>
          <Reveal delay={80}>
            <Showcase items={items} />
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ como funciona: a barra de progresso do vídeo, ampliada */}
      <section id="como" className="pt-32 md:pt-48">
        <div className={wrap}>
          <Reveal>
            <h2 className="display text-[clamp(48px,6.4vw,104px)] lowercase">do tema ao vídeo</h2>
          </Reveal>
          <Reveal delay={80} className="mt-16">
            <ol data-ui className="flex flex-col gap-1.5 md:h-[22vh] md:min-h-[170px] md:flex-row">
              {STAGES.map((s) => (
                <li
                  key={s.text}
                  className="flex min-h-[72px] flex-col justify-between gap-2 rounded-[14px] p-5 text-[#0b0b0c] md:min-h-0 md:min-w-[12%] md:[flex:var(--g)_1_0]"
                  style={{ "--g": s.grow, background: s.color } as React.CSSProperties}
                >
                  <span className="font-display text-[clamp(26px,2.4vw,36px)] leading-none font-bold tracking-[-0.03em]">{s.time}</span>
                  <span className="text-[17px] leading-snug md:hidden">{s.text}</span>
                </li>
              ))}
            </ol>
            <div className="mt-5 hidden gap-1.5 md:flex">
              {STAGES.map((s) => (
                <p key={s.text} className="text-[17px] leading-snug" style={{ flexGrow: s.grow, flexBasis: 0, minWidth: "12%" }}>
                  <span className="block max-w-[22ch]">{s.text}</span>
                </p>
              ))}
            </div>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-14 max-w-[52ch] text-[17px] leading-relaxed text-muted">
              Ligue o modo automático e uma etapa chama a outra até o vídeo ficar pronto. Ou vá passo a passo: leia o roteiro, escolha um dos três ganchos, ouça a narração e aprove.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ o que vem pronto: um parágrafo com peças do produto */}
      <section aria-labelledby="pronto" className="pt-32 md:pt-48">
        <h2 id="pronto" className="sr-only">O que vem no app</h2>
        <div className={wrap}>
          <Reveal>
            <p className="max-w-[28ch] text-[24px] leading-[1.22] md:text-[clamp(28px,2.4vw,36px)] font-medium tracking-[-0.01em] md:max-w-[34ch]">
              Um app que você instala no PC{" "}
              {/* eslint-disable-next-line @next/next/no-img-element -- ícone fixo, já no tamanho certo */}
              <Slot><img src="/brand/icon.png" alt="" className="size-full bg-[#0b0b0c] object-contain" /></Slot>{" "}
              usa o Claude Code ou o Codex{" "}
              <Slot>
                <span className="grid size-full grid-cols-2 gap-[3px] bg-surface2 p-[3px] text-[0.36em] font-semibold">
                  <span className="grid place-items-center rounded-[0.12em] bg-accent text-[#0b0b0c]">Claude</span>
                  <span className="grid place-items-center text-muted">Codex</span>
                </span>
              </Slot>
              {" "}e narra o vídeo em catorze vozes{" "}
              <Slot><video src="/videos/linhas.mp4" muted loop autoPlay playsInline className="size-full object-cover" aria-hidden /></Slot>.
            </p>
          </Reveal>
          <Reveal delay={100} className="mt-16 grid md:grid-cols-12">
            <div className="md:col-span-5 md:col-start-7">
              <p className="text-[17px] leading-relaxed">
                Cada pessoa tem o próprio banco: vídeos, roteiros, vozes e configurações ficam guardados pelo app no seu computador. Não precisa criar conta nem pagar nuvem, e não há limite de vídeos. O código é aberto no GitHub.
              </p>
              <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn mt-6">Ver no GitHub</a>
            </div>
          </Reveal>
          <Reveal delay={140}>
            <ul className="mt-20 grid gap-px overflow-hidden rounded-[20px] bg-line sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <li key={f.title} className="bg-bg p-6 md:p-8">
                  <h3 className="text-[20px] font-semibold tracking-[-0.01em]">{f.title}</h3>
                  <p className="mt-2 max-w-[36ch] text-[16px] leading-relaxed text-muted">{f.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ baixar: instaladores da Release + o primeiro passo já aberto */}
      <section id="instalar" className="mt-32 bg-accent text-[#0b0b0c] md:mt-48">
        <div className={`${wrap} grid grid-cols-1 gap-12 py-16 md:min-h-[90svh] md:grid-cols-12 md:items-end md:py-20`}>
          <div className="min-w-0 md:col-span-5">
            <h2 className="display text-[clamp(48px,6.4vw,104px)] lowercase">baixe grátis</h2>
            <p className="mt-6 max-w-[40ch] text-[17px] leading-relaxed">
              Instale como qualquer programa, abra e escreva o primeiro tema. Só precisa do Claude Code ou do Codex logado no PC.
            </p>
            <ul className="mt-8 grid gap-2">
              {DOWNLOADS.map((d) => {
                const [main, ...more] = d.files;
                return (
                  <li key={d.os} className="rounded-[14px] bg-[#0b0b0c] p-2 text-text">
                    <a
                      href={main.href}
                      className="group flex items-center gap-4 rounded-[10px] px-3 py-2.5 transition-colors duration-200 hover:bg-white/5"
                    >
                      <span className="grid size-11 flex-none place-items-center rounded-[10px] bg-white/[0.07]">
                        <OsIcon os={d.os} className="size-[22px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[19px] font-semibold">{d.os}</span>
                        <span className="block font-mono text-[12px] text-muted">{main.label} · {d.note}</span>
                      </span>
                      <span className="grid size-10 flex-none place-items-center rounded-full bg-accent text-[#0b0b0c] transition-transform group-hover:translate-y-0.5" aria-hidden>
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 2v9M4 7l4 4 4-4M3 14h10" /></svg>
                      </span>
                    </a>
                    {more.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 px-3 pt-1 pb-2">
                        {more.map((f) => (
                          <a
                            key={f.label}
                            href={f.href}
                            className="rounded-full border border-white/15 px-3 py-1 font-mono text-[12px] text-muted transition-colors hover:border-accent hover:text-accent"
                          >
                            {f.label}
                          </a>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 font-mono text-[12px]">
              Versão {VERSION}. Todas as versões em{" "}
              <a href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">GitHub › Releases</a>
            </p>
          </div>
          <div className="flex min-w-0 justify-center md:col-span-5 md:col-start-8 md:self-center">
            <CreateDialog />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ dúvidas */}
      <section id="duvidas" className="pt-32 md:pt-48">
        <div className={`${wrap} grid gap-10 md:grid-cols-12`}>
          <h2 className="display text-[clamp(48px,6.4vw,104px)] lowercase md:sticky md:top-24 md:col-span-4 md:self-start">dúvidas</h2>
          <div className="grid gap-2 md:col-span-8">
            {FAQ.map(([q, a], n) => (
              <Reveal key={q} delay={n * 60}>
                <details name="faq" className="group rounded-[20px] bg-surface transition-colors open:bg-accent open:text-[#0b0b0c]">
                  <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-6 px-6 py-4 text-[20px] font-medium">
                    {q}
                    <span aria-hidden className="relative size-4 flex-none">
                      <span className="absolute top-1/2 left-0 h-[3px] w-4 -translate-y-1/2 rounded bg-current" />
                      <span className="absolute top-0 left-1/2 h-4 w-[3px] -translate-x-1/2 rounded bg-current transition-transform duration-300 group-open:rotate-90" />
                    </span>
                  </summary>
                  <p className="max-w-[52ch] px-6 pb-6 text-[17px] leading-relaxed">{a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ rodapé: a marca montada em blocos 9:16 */}
      <footer className="mt-32 pb-8 md:mt-48">
        <div className={wrap}>
          <div aria-label="viral3d" role="img" className="flex h-[22svh] items-end gap-1 md:h-[34svh]">
            {"viral3d".split("").map((ch, n) => (
              <span
                key={n}
                className="grid flex-1 place-items-center font-display leading-none font-bold text-bg"
                style={{
                  height: `${[78, 64, 100, 70, 86, 92, 60][n]}%`,
                  background: n >= 5 ? "var(--color-accent)" : "var(--color-text)",
                  borderRadius: FRAME_RADIUS,
                  fontSize: "clamp(40px, 9vw, 150px)",
                }}
              >
                {ch}
              </span>
            ))}
          </div>
          <div className="mt-14 grid gap-8 text-[17px] sm:grid-cols-2 md:grid-cols-4">
            <ul className="grid gap-2">
              <li><a href="#estilos" className="hover:text-accent">Estilos</a></li>
              <li><a href="#como" className="hover:text-accent">Como funciona</a></li>
            </ul>
            <ul className="grid gap-2">
              <li><a href="#instalar" className="hover:text-accent">Baixar</a></li>
              <li><a href="#duvidas" className="hover:text-accent">Dúvidas</a></li>
            </ul>
            <ul className="grid gap-2">
              <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="hover:text-accent">GitHub</a></li>
              <li><a href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer" className="hover:text-accent">Suporte</a></li>
            </ul>
            <ul className="grid gap-2">
              <li><a href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer" className="hover:text-accent">Releases</a></li>
              <li><a href="https://fluidui.willradoux.com" target="_blank" rel="noopener noreferrer" className="hover:text-accent">Animações: Fluid</a></li>
            </ul>
          </div>
          <div className="mt-12 flex items-center justify-between gap-4 text-[14px] text-muted">
            <span>Viral3D · app grátis e de código aberto</span>
            <a href="#top" className="btn btn-ghost px-5 py-2.5">Voltar ao topo</a>
          </div>
        </div>
      </footer>
    </main>
  );
}

/** Peça do produto dentro da frase, com o canto do quadro 9:16. */
function Slot({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block h-[1em] w-[1.5em] overflow-hidden rounded-[0.18em] align-[-0.12em] md:w-[1.9em]" aria-hidden>
      {children}
    </span>
  );
}
