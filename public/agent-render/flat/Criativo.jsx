// Criativo: arte parada (post, story ou cada página de um carrossel) com o mesmo material dos vídeos em cards.
// Cada página é uma cena do grafo: a peça 3D com o ícone, o celular 3D com a tela ou o anel do número. O texto
// (chamada, apoio, assinatura) é DOM por cima. Uma página dura SEGUNDOS_POR_PAGINA no tempo da composição.
import React from "react";
import { AbsoluteFill } from "remotion";
import { cleanHex, rgba } from "../lib/util.js";
import { FONTES } from "../styles/temas.js";
import { Numero } from "./Cards.jsx";
import { Cards3D, telaDaCena } from "./Cards3D.jsx";

export const SEGUNDOS_POR_PAGINA = 2;
const FUNDO = "#07070a";
// no quadro 3D (1080 × 1920): meio da peça e alto do celular
const MEIO_3D = 1146, TOPO_CELULAR = 690;

/** Medidas aceitas (o que vier fora disso vira post 4:5). */
export function medidaDoCriativo(c) {
  const w = Math.round(Number(c?.w)), h = Math.round(Number(c?.h));
  return w === 1080 && [1080, 1350, 1920].includes(h) ? { w, h } : { w: 1080, h: 1350 };
}

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

/** A chamada, com as palavras de destaque em itálico colorido. */
function Chamada({ texto, destaque, cor, tam }) {
  const chaves = new Set(String(destaque ?? "").split(/\s+/).map(norm).filter(Boolean));
  return (
    <div style={{ fontFamily: FONTES.inter, fontWeight: 800, fontSize: tam, lineHeight: 1.04, letterSpacing: "-0.04em", color: "#ffffff", textShadow: "0 4px 30px rgba(0,0,0,.55)" }}>
      {String(texto).split(/\s+/).filter(Boolean).map((p, k) => {
        const chave = chaves.has(norm(p));
        return <span key={k} style={{ display: "inline-block", marginRight: "0.22em", color: chave ? cor : undefined, fontFamily: chave ? FONTES.instrument : undefined, fontStyle: chave ? "italic" : undefined, fontWeight: chave ? 400 : undefined, fontSize: chave ? "1.1em" : undefined }}>{p}</span>;
      })}
    </div>
  );
}

export function Criativo({ graph, criativo, tempo, icones }) {
  const cenas = graph.scenes;
  const { w, h } = medidaDoCriativo(criativo);
  const cor = cleanHex(criativo?.cor) || "#ff2d55";
  const i = Math.max(0, Math.min(cenas.length - 1, Math.floor(tempo / SEGUNDOS_POR_PAGINA)));
  const cena = cenas[i];
  if (!cena) return <AbsoluteFill style={{ background: FUNDO }} />;
  const story = h >= 1900, quadrado = h <= 1080;
  const apoio = String(criativo?.textos?.[i] ?? "").trim();
  const arroba = String(criativo?.arroba ?? "").trim();
  const cta = String(criativo?.cta ?? "").trim();
  const ultima = i === cenas.length - 1, varias = cenas.length > 1;
  const temTela = !!telaDaCena(cena);
  const temNumero = String(cena.stat?.value ?? "").trim() !== "";
  const titulo = String(criativo?.chamadas?.[i] ?? cena.title ?? "").trim();
  const letras = titulo.length;
  const tam = (story ? 118 : quadrado ? 84 : 104) * (letras > 34 ? 0.74 : letras > 22 ? 0.86 : 1);
  const alto = story ? 250 : quadrado ? 96 : 130;
  // onde cai o desenho 3D: o celular logo abaixo do texto; a peça e o anel no meio do espaço que sobra
  const desce = temTela
    ? (story ? 760 : quadrado ? 400 : 520) - TOPO_CELULAR
    : (story ? 1210 : quadrado ? 690 : temNumero ? 930 : 905) - MEIO_3D;
  const meio = MEIO_3D + desce;
  return (
    <AbsoluteFill style={{ background: FUNDO, overflow: "hidden", width: w, height: h }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 44% at 50% ${(meio / h) * 100}%, ${rgba(cor, 0.42)} 0%, ${rgba(cor, 0.09)} 50%, ${rgba(cor, 0)} 78%), radial-gradient(ellipse 90% 30% at ${i % 2 ? 70 : 30}% 0%, ${rgba(cor, 0.2)} 0%, ${rgba(cor, 0)} 70%)` }} />
      <div style={{ position: "absolute", left: 0, top: desce, width: 1080, height: 1920 }}>
        <Cards3D cenas={cenas} i={i} tempo={cena.end - 0.01} icones={icones} cor={cor} capa />
        {temNumero && !temTela ? <Numero stat={cena.stat} t={9} cor={cor} visual={1} /> : null}
      </div>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 90% 75% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,.5) 100%)" }} />
      {/* assinatura e página */}
      <div style={{ position: "absolute", left: 80, right: 80, top: alto - 74, display: "flex", justifyContent: "space-between", fontFamily: FONTES.inter, fontWeight: 600, fontSize: 28, letterSpacing: "0.12em", textTransform: "uppercase", color: "rgba(255,255,255,.62)" }}>
        <span><span style={{ color: cor }}>● </span>{arroba || " "}</span>
        {varias ? <span>{String(i + 1).padStart(2, "0")} / {String(cenas.length).padStart(2, "0")}</span> : null}
      </div>
      <div style={{ position: "absolute", left: 80, right: 80, top: alto }}>
        <Chamada texto={titulo} destaque={criativo?.destaques?.[i]} cor={cor} tam={tam} />
        {apoio && !temTela ? <div style={{ marginTop: 26, fontFamily: FONTES.inter, fontWeight: 500, fontSize: story ? 46 : 40, lineHeight: 1.25, letterSpacing: "-0.01em", color: "rgba(255,255,255,.74)", maxWidth: 860 }}>{apoio}</div> : null}
      </div>
      {/* rodapé: o pedido na última página, "arraste" nas outras */}
      {ultima && cta ? (
        <div style={{ position: "absolute", left: 0, right: 0, bottom: story ? 250 : 84, display: "flex", justifyContent: "center" }}>
          <div style={{ padding: "26px 54px", borderRadius: 999, background: cor, color: "#ffffff", fontFamily: FONTES.inter, fontWeight: 800, fontSize: 40, letterSpacing: "-0.01em", boxShadow: `0 18px 60px ${rgba(cor, 0.55)}` }}>{cta}</div>
        </div>
      ) : varias && !ultima && !temTela && !temNumero ? (
        <div style={{ position: "absolute", right: 80, bottom: story ? 250 : 84, fontFamily: FONTES.inter, fontWeight: 700, fontSize: 30, letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(255,255,255,.8)", textShadow: "0 2px 16px rgba(0,0,0,.8)" }}>arraste <span style={{ color: cor }}>→</span></div>
      ) : null}
    </AbsoluteFill>
  );
}
