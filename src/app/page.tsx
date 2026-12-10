import fs from "node:fs";
import path from "node:path";
import { Archivo } from "next/font/google";
import { Reveal } from "@/components/landing-client";
import { FRAME_RADIUS } from "@/components/landing/frame";
import { HeroStage } from "@/components/landing/hero-stage";
import { WordCycle } from "@/components/fluid/word-cycle/WordCycle";
import { DownloadPicker, HeroDownload, type Download } from "@/components/landing/downloads";
import { Faq } from "@/components/landing/faq";
import { FooterMark } from "@/components/landing/footer-mark";
import { HeroTitle } from "@/components/landing/hero-title";
import { JumpButton } from "@/components/landing/jump-button";
import { Stages, type Stage } from "@/components/landing/stages";
import { Stats } from "@/components/landing/stats";
import { SiteNav } from "@/components/landing/site-nav";
import { Showcase, type StyleItem } from "@/components/landing/showcase";
import { FAQ, VIDEOS } from "@/lib/content";

// endereço do repositório (defina NEXT_PUBLIC_REPO_URL quando publicar no GitHub)
const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL ?? "https://github.com/KaikCestari/viral3d";

// fontes só da landing (o painel continua com as do layout): Archivo pesada nos títulos e no texto
const landingDisplay = Archivo({ variable: "--font-l-display", subsets: ["latin"], weight: ["800", "900"] });
const landingSans = Archivo({ variable: "--font-l-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const landingFonts = {
  "--font-display": "var(--font-l-display), sans-serif",
  "--font-sans": "var(--font-l-sans), sans-serif",
} as React.CSSProperties;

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
const STAGES: Stage[] = [
  { name: "Pesquisa", time: "um minuto", minutes: 1, color: "#6f9bb0", text: "Primeiro, a pesquisa busca na web e guarda a fonte de cada fato." },
  { name: "Roteiro", time: "um minuto", minutes: 1, color: "#c9a27a", text: "Depois, ganchos, roteiro, storyboard e o texto do post." },
  { name: "Narração", time: "minuto e meio", minutes: 1.5, color: "#e57f9c", text: "Então a voz neural narra e o Whisper marca cada palavra." },
  { name: "Render 3D", time: "uns quinze minutos", minutes: 15, color: "#ff5b1f", text: "Por fim, o Remotion monta o 3D em 1080 × 1920." },
];

// Instaladores publicados pelo GitHub Actions (.github/workflows/desktop.yml) na Release da tag v<versão>.
// Os nomes seguem o artifactName do electron-builder.yml: Viral3D-<versão>-<os>-<arch>.<ext>.
const VERSION: string = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")).version;
const file = (name: string) => `${REPO_URL}/releases/download/v${VERSION}/Viral3D-${VERSION}-${name}`;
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
  { title: "Pesquisa com fonte", text: "Busca o tema na web e guarda de onde veio cada fato." },
  { title: "Cinco ganchos", text: "Cinco aberturas para os 2 primeiros segundos: contradição, pergunta, número, segredo e cena. Você escolhe uma." },
  { title: "Roteiro e storyboard", text: "Texto com tempo por cena e o que cada cena mostra. Editável à mão." },
  { title: "Narração", text: "14 vozes neurais em português e 9 idiomas, ou as vozes da sua conta ElevenLabs." },
  { title: "Legenda sincronizada", text: "O Whisper marca cada palavra; a legenda segue a fala." },
  { title: "Animação 3D", text: "1080 × 1920, no tempo da narração, em 16 estilos, com trilha e efeitos sonoros." },
  { title: "Seis formatos", text: "Explicativo 3D, falante, vlog com bonequinho 3D, edit, historinha e top lista." },
  { title: "Escolha a IA", text: "Claude Code ou Codex, com o modelo que quiser por vídeo." },
  { title: "Posta e agenda", text: "Instagram, TikTok, YouTube e Facebook, com legenda e hashtags." },
];

// os números que aparecem nos recursos acima
const NUMBERS = [
  { label: "vozes neurais", value: 14 },
  { label: "idiomas", value: 9 },
  { label: "formatos de vídeo", value: 6 },
  { label: "ganchos por tema", value: 5 },
  { label: "estilos de animação", value: 16 },
  { label: "personagens 3D", value: 9 },
  { label: "trilhas sonoras", value: 5 },
  { label: "redes para postar", value: 4 },
];

const YOURS = [
  { title: "Sem conta", text: "Cada pessoa tem o próprio banco, guardado pelo app no seu computador junto com os vídeos. Nada fica num servidor nosso." },
  { title: "Na sua IA", text: "As etapas de texto rodam no Claude Code ou no Codex já logados no seu PC. O login não passa pelo app." },
  { title: "Código aberto", text: "Licença MIT. Grátis e sem limite de vídeos. O código está no GitHub." },
];


export default function Home() {
  const items = styleItems();
  const pick = ["cristal", "inflavel", "anatomia", "feltro", "isometrico"].flatMap((s) => items.find((i) => i.slug === s) ?? []);
  const heroClips = pick.length ? pick : items.slice(0, 4);
  const wall = items.map((i) => i.slug);

  return (
    <main className={`${landingDisplay.variable} ${landingSans.variable} bg-black font-sans`} style={landingFonts}>
      <SiteNav repo={REPO_URL} />

      {/* ------------------------------------------------ herói */}
      <section id="top" aria-labelledby="hero-title" className="relative isolate overflow-hidden pb-24 md:pb-32">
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
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_42%,rgb(0_0_0/.6),rgb(0_0_0/.92)_70%)]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgb(0_0_0/.6)_0%,transparent_18%,transparent_45%,#000_92%)]" />
        </div>

        <div className={`${wrap} flex flex-col items-center pt-36 text-center md:pt-[clamp(170px,22svh,240px)]`}>
          <Eyebrow>App grátis · Windows, macOS e Linux</Eyebrow>

          <h1 id="hero-title" className="mt-6 font-display text-[clamp(44px,7vw,112px)] leading-[0.92] font-black tracking-[-0.035em] [word-spacing:0.14em] [text-shadow:0_2px_30px_#000]">
            <HeroTitle first="Escreva o tema." second="Sai narrado e em 3D." />
          </h1>

          <p data-rise="3" className="mt-7 max-w-[640px] text-[17px] leading-relaxed text-[#cfcfd6] [text-shadow:0_2px_24px_#000] md:text-[19px]">
            Pesquisa com fonte, roteiro, narração, legenda e animação 3D, num vídeo vertical pronto para{" "}
            <span className="sr-only">Reels, TikTok e Shorts.</span>
            <span aria-hidden className="font-semibold text-text"><WordCycle words={["Reels.", "TikTok.", "Shorts."]} every={2} /></span>
          </p>

          <div data-rise="4" className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <HeroDownload downloads={DOWNLOADS} />
            <JumpButton to="#estilos" variant="quiet">Ver os estilos</JumpButton>
          </div>

          <p data-rise="5" className="mt-10 font-mono text-[12px] text-ghost">
            Código aberto · sem conta · usa o Claude Code ou o Codex que você já tem
          </p>
        </div>

        <div data-rise="6" className="mx-auto mt-[clamp(64px,9vw,130px)] w-full max-w-[1160px] px-4 sm:px-8">
          <HeroStage clips={heroClips} />
          <p className="mt-5 flex items-center justify-center gap-2.5 text-center font-mono text-[12px] text-ghost">
            <span className="size-[7px] flex-none rounded-full bg-accent pulse-dot" />
            vídeos reais feitos pelo app, sem edição
          </p>
        </div>
      </section>

      {/* ------------------------------------------------ como funciona */}
      <section id="como" className="pt-32 md:pt-44">
        <div className={wrap}>
          <SectionHead eyebrow="Como funciona" first="Você escreve o tema." second="O app faz o resto." />
          <Reveal delay={80} className="mt-14">
            <Stages stages={STAGES} />
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-12 max-w-[56ch] text-[17px] leading-relaxed text-muted">
              No modo automático, uma etapa chama a próxima até o vídeo ficar pronto. No passo a passo, você lê, escolhe o gancho, ouve a narração e aprova.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ estilos */}
      <section id="estilos" className="pt-32 md:pt-44">
        <div className={wrap}>
          <SectionHead eyebrow="Estilos" first="Nada foi filmado." second="Tudo é render." />
          <Reveal delay={80} className="mt-12">
            <Showcase items={items} />
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ o que o app faz */}
      <section aria-labelledby="recursos" className="pt-32 md:pt-44">
        <div className={wrap}>
          <SectionHead id="recursos" eyebrow="O que o app faz" first="Do tema ao post." second="Sem editor de vídeo." />
          <Reveal delay={80} className="mt-12">
            <Stats items={NUMBERS} />
          </Reveal>
          <Reveal delay={120}>
            <ul className="mt-3 grid gap-px overflow-hidden rounded-[24px] bg-line sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, n) => (
                <li key={f.title} className="bg-black p-6 md:p-8">
                  <span className="font-mono text-[12px] text-ghost">{String(n + 1).padStart(2, "0")}</span>
                  <h3 className="mt-3 font-display text-[22px] font-extrabold tracking-[-0.01em]">{f.title}</h3>
                  <p className="mt-2 max-w-[34ch] text-[16px] leading-relaxed text-muted">{f.text}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ seu: dados, IA e código */}
      <section aria-labelledby="seu" className="pt-32 md:pt-44">
        <div className={wrap}>
          <SectionHead id="seu" eyebrow="Seu" first="Seu computador, seu banco." second="Sua assinatura de IA." />
          <Reveal delay={80}>
            <ul className="mt-12 grid gap-10 md:grid-cols-3">
              {YOURS.map((y) => (
                <li key={y.title} className="border-t border-line pt-6">
                  <h3 className="font-display text-[22px] font-extrabold">{y.title}</h3>
                  <p className="mt-3 max-w-[40ch] text-[16px] leading-relaxed text-muted">{y.text}</p>
                </li>
              ))}
            </ul>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn btn-ghost mt-12">Ver no GitHub</a>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------ baixar */}
      <section id="instalar" className="mt-32 bg-accent text-[#0b0b0c] md:mt-44">
        <div className={`${wrap} grid grid-cols-1 gap-12 py-16 md:grid-cols-12 md:py-24`}>
          <div className="min-w-0 md:col-span-6">
            <p className="font-mono text-[12px] font-bold tracking-[0.14em] uppercase">Baixar</p>
            <h2 className="mt-5 font-display text-[clamp(40px,5.4vw,84px)] leading-[0.92] font-black tracking-[-0.035em] [word-spacing:0.1em]">
              <span className="block">Instale e escreva</span>
              <span className="block">o primeiro tema.</span>
            </h2>
            <p className="mt-6 max-w-[40ch] text-[17px] leading-relaxed">
              Precisa do Claude Code ou do Codex logado no computador. O app não pede conta.
            </p>
          </div>
          <div className="min-w-0 md:col-span-6">
            <DownloadPicker downloads={DOWNLOADS} />
            <p className="mt-4 font-mono text-[12px]">
              Versão {VERSION} · todas as versões em{" "}
              <a href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">GitHub › Releases</a>
            </p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ dúvidas */}
      <section id="duvidas" className="pt-32 md:pt-44">
        <div className={`${wrap} grid gap-10 md:grid-cols-12`}>
          <Faq items={FAQ}>
            <SectionHead eyebrow="Antes de instalar" first="Algumas" second="respostas." />
          </Faq>
        </div>
      </section>

      {/* ------------------------------------------------ rodapé */}
      <footer className="mt-32 border-t border-line pt-12 pb-8 md:mt-44">
        <div className={`${wrap} grid gap-10 text-[16px] md:grid-cols-12`}>
          <div className="md:col-span-5">
            <p className="flex items-center gap-3 font-display text-[28px] font-black tracking-[-0.03em]">
              <FooterMark />
              <span>viral<span className="text-accent">3d</span></span>
            </p>
            <p className="mt-3 max-w-[36ch] text-muted">Um tema vira vídeo vertical narrado em 3D. App grátis e de código aberto.</p>
          </div>
          <nav aria-label="Produto" className="md:col-span-3 md:col-start-7">
            <p className="font-mono text-[12px] tracking-[0.14em] text-ghost uppercase">Produto</p>
            <ul className="mt-4 grid gap-2">
              <li><a href="#como" className="hover:text-accent">Como funciona</a></li>
              <li><a href="#estilos" className="hover:text-accent">Estilos</a></li>
              <li><a href="#instalar" className="hover:text-accent">Baixar</a></li>
              <li><a href="#duvidas" className="hover:text-accent">Dúvidas</a></li>
            </ul>
          </nav>
          <nav aria-label="Projeto" className="md:col-span-3">
            <p className="font-mono text-[12px] tracking-[0.14em] text-ghost uppercase">Projeto</p>
            <ul className="mt-4 grid gap-2">
              <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="hover:text-accent">GitHub</a></li>
              <li><a href={`${REPO_URL}/releases`} target="_blank" rel="noopener noreferrer" className="hover:text-accent">Releases</a></li>
              <li><a href={`${REPO_URL}/issues`} target="_blank" rel="noopener noreferrer" className="hover:text-accent">Suporte</a></li>
              <li><a href="https://fluidui.willradoux.com" target="_blank" rel="noopener noreferrer" className="hover:text-accent">Animações: Fluid</a></li>
            </ul>
          </nav>
        </div>
        <div className={`${wrap} mt-12 flex items-center justify-between gap-4 text-[14px] text-ghost`}>
          <span>Viral3D · licença MIT</span>
          <a href="#top" className="hover:text-text">Voltar ao topo ↑</a>
        </div>
      </footer>
    </main>
  );
}

/** Rótulo curto acima do título da seção, em monoespaçada. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p data-rise="1" className="font-mono text-[12px] tracking-[0.14em] text-accent uppercase">{children}</p>;
}

/** Título de seção em duas frases: a afirmação e a resposta, a segunda apagada. */
function SectionHead({ eyebrow, first, second, id }: { eyebrow: string; first: string; second: string; id?: string }) {
  return (
    <Reveal>
      <p className="font-mono text-[12px] tracking-[0.14em] text-accent uppercase">{eyebrow}</p>
      <h2 id={id} className="mt-5 font-display text-[clamp(40px,5.4vw,84px)] leading-[0.92] font-black tracking-[-0.035em] [word-spacing:0.1em]">
        <span className="block">{first}</span>
        <span className="block text-ghost">{second}</span>
      </h2>
    </Reveal>
  );
}
