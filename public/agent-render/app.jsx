// Renderizador v2 do Viral3D: ponto de entrada (composição "Viral3D", 1080x1920, 30 fps).
// Recebe SÓ DADOS (nada do que a IA gera roda como programa). `capa: true` desenha a capa sem legenda,
// etiquetas e barra de progresso, que numa imagem parada viram meia frase.
//
// Mapa do diretório:
//   vocab.js   vocabulário (fonte única, lida também pelo servidor)
//   props/     biblioteca de objetos prontos
//   styles/    direção de arte dos estilos
//   three/     a maquete 3D: diretor (mundo.js), palco, objetos, efeitos
//   overlay/   fundo, título, etiquetas, legenda
//   flat/      formatos 2D
//   lib/       utilidades, fontes, emojis e normalização do grafo
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Composition, Html5Audio, continueRender, delayRender, registerRoot, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Plano } from "./flat/index.jsx";
import { carregarEmojis } from "./lib/emoji.js";
import { carregarFontes } from "./lib/fontes.js";
import { normalizar } from "./lib/normalizar.js";
import { clamp, prog } from "./lib/util.js";
import { Cortina, Fundo } from "./overlay/Fundo.jsx";
import { Legendas } from "./overlay/Legendas.jsx";
import { Rotulos } from "./overlay/Rotulos.jsx";
import { Som } from "./overlay/Som.jsx";
import { Progresso, Stat, Titulo } from "./overlay/Titulo.jsx";
import { temaDe } from "./styles/temas.js";
import { Maquete } from "./three/Maquete.jsx";
import { cenaEm, cortinaEm, fundoEm, fundoEscuro, prepararMundo } from "./three/mundo.js";
import { FLAT_FORMATS, calloutDeadline } from "./vocab.js";
import { Criativo, medidaDoCriativo } from "./flat/Criativo.jsx";

const FPS = 30;

/** Segura o primeiro quadro até as fontes e as figuras estarem prontas. */
function usePronto(emojis) {
  const [pronto, setPronto] = useState(false);
  const [trava] = useState(() => delayRender("Carregando fontes e figuras", { timeoutInMilliseconds: 60000 }));
  useEffect(() => {
    let vivo = true;
    Promise.all([carregarFontes(), carregarEmojis(emojis)]).catch(() => undefined).then(() => vivo && setPronto(true));
    return () => { vivo = false; };
  }, [emojis]);
  useEffect(() => {
    if (pronto) continueRender(trava);
  }, [pronto, trava]);
  return pronto;
}

function Video3D({ graph, tema, words, tempo, duracao, capa }) {
  const mundo = useMemo(() => prepararMundo(graph, tema, duracao, !!capa), [graph, tema, duracao, capa]);
  const i = cenaEm(mundo, tempo);
  const cena = mundo.cenas[i];
  const t = tempo - cena.ini, resta = cena.fim - tempo;
  const anterior = mundo.cenas[i - 1], proxima = mundo.cenas[i + 1];
  const escuro = fundoEscuro(tema, cena.ceu);
  const cortina = cortinaEm(mundo, tempo);
  // as etiquetas ficam até a cena começar a sair (mesmo prazo que a normalização usa para o tempo de leitura)
  const prazo = proxima ? calloutDeadline(cena.transition, cena.dur) : Infinity;
  const some = !proxima || cena.transition === "corte" ? 0 : clamp(prog(t, prazo - 0.1, prazo + 0.02), 0, 1);
  return (
    <>
      <Fundo tema={tema} fundo={fundoEm(mundo, tempo)} topo={cena.zona.topo} />
      <Maquete mundo={mundo} tempo={tempo} words={words} />
      {capa ? null : <Rotulos mundo={mundo} indice={i} tempo={tempo} escuro={escuro} some={some} />}
      {/* a primeira cena já abre com o título assentado: o quadro 0 é a capa do vídeo no feed */}
      <Titulo cena={cena} t={i === 0 ? t + 0.8 : t} resta={resta} tema={tema} escuro={escuro} continua={!!anterior && anterior.title === cena.title} some={!!proxima && proxima.title !== cena.title} />
      <Stat cena={cena} t={t} tema={tema} escuro={escuro} />
      {cortina ? <Cortina tema={tema} u={cortina.u} /> : null}
      {capa ? null : <Legendas words={words} tempo={tempo} tema={tema} escuro={escuro} />}
      {capa ? null : <Progresso tema={tema} p={tempo / duracao} />}
    </>
  );
}

function Video({ style, format = "explicativo", graph, words, audio, sons, emojis, icones, capa = false, criativo = null }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const tempo = frame / fps, duracao = durationInFrames / fps;
  const pronto = usePronto(emojis);
  const tema = temaDe(style);
  const plano = FLAT_FORMATS.includes(format);
  // por garantia: o servidor já normaliza, mas o renderizador nunca confia no que recebe
  const cenas = useMemo(() => normalizar(graph, { duration: duracao, format }), [graph, duracao, format]);
  const falas = useMemo(() => (Array.isArray(words) ? words : []).filter((w) => w && Number.isFinite(w.start) && typeof w.text === "string"), [words]);
  return (
    <AbsoluteFill style={{ background: plano ? "#0b0b0c" : tema.fundo.cor ?? tema.papel, overflow: "hidden" }}>
      {!pronto ? null : criativo
        ? <Criativo graph={cenas} criativo={criativo} tempo={tempo} icones={icones} />
        : plano
        ? <Plano format={format} graph={cenas} words={falas} tempo={tempo} duracao={duracao} tema={tema} emojis={emojis} icones={icones} capa={!!capa} />
        : <Video3D graph={cenas} tema={tema} words={falas} tempo={tempo} duracao={duracao} capa={!!capa} />}
      {audio && !capa && !criativo ? <Html5Audio src={staticFile(audio)} /> : null}
      {pronto && !capa && !criativo ? <Som sons={sons} graph={cenas} words={falas} duracao={duracao} /> : null}
    </AbsoluteFill>
  );
}

function Root() {
  return (
    <Composition
      id="Viral3D" component={Video} fps={FPS} width={1080} height={1920} durationInFrames={300}
      defaultProps={{ style: "Isométrico", format: "explicativo", topic: "", graph: { scenes: [] }, words: [], audio: null, sons: null, emojis: {}, icones: {}, durationInFrames: 300, fps: FPS, capa: false }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, Math.round(Number(props.durationInFrames) || 300)), ...(props.criativo ? { width: medidaDoCriativo(props.criativo).w, height: medidaDoCriativo(props.criativo).h } : {}) })}
    />
  );
}
registerRoot(Root);
