// Formato "cards": lista narrada no estilo de interface. O DOM cuida do texto (a fala palavra por palavra, a
// barra de capítulos, o número do contador); as peças com os ícones, o anel e o fundo são 3D (Cards3D.jsx).
import React from "react";
import { AbsoluteFill } from "remotion";
import { clamp, easeOut, prog, rgb, rgba, springAt } from "../lib/util.js";
import { FONTES } from "../styles/temas.js";
import { Cards3D } from "./Cards3D.jsx";

const FUNDO = "#07070a";
const W = 1080;
/** Meio da peça principal na tela (acompanha CENTRO_Y de Cards3D.jsx). */
const MEIO = 1146;

/** Destaque do tema, trocado por um vermelho quando é escuro ou claro demais para brilhar no fundo preto. */
export function corDosCards(tema) {
  const [r, g, b] = rgb(tema.destaque ?? "#ff2d55");
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  return l < 0.22 || l > 0.85 ? "#ff2d55" : tema.destaque;
}

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

/** As palavras da cena em frases curtas (até 6 palavras, cortando na pontuação), como aparecem na tela. */
function frases(words, cena) {
  const ws = words.filter((w) => w.start >= cena.start - 0.05 && w.start < cena.end - 0.02);
  const out = [];
  let atual = [];
  for (const w of ws) {
    atual.push(w);
    if (atual.length >= 6 || /[.,!?;:]$/.test(w.text)) { out.push(atual); atual = []; }
  }
  if (atual.length) out.push(atual);
  return out;
}

/** O número do contador, contando de zero, no meio do anel 3D. */
export function Numero({ stat, t, cor, visual }) {
  const alvo = String(stat.value ?? "").trim();
  const n = Number(alvo.replace(/\./g, "").replace(",", "."));
  const k = easeOut(prog(t - (stat.at ?? 0), 0, 1.4));
  const texto = Number.isFinite(n) && !/[–-]/.test(alvo)
    ? (Math.round(n * k * 100) / 100).toLocaleString("pt-BR", { maximumFractionDigits: alvo.includes(",") ? 1 : 0 })
    : alvo;
  const unidade = String(stat.unit ?? "").trim();
  return (
    <>
      <div style={{ position: "absolute", left: W / 2 - 250, top: MEIO - 250, width: 500, height: 500, display: "flex", alignItems: "center", justifyContent: "center", color: "#ffffff", fontFamily: FONTES.inter, fontWeight: 800, letterSpacing: "-0.045em", fontSize: texto.length + unidade.length > 5 ? 104 : 168, textShadow: `0 0 46px ${rgba(cor, 0.75)}, 0 6px 0 rgba(0,0,0,.25)`, transform: `scale(${0.7 + 0.3 * Math.min(1.05, visual)})`, opacity: clamp(visual * 1.4, 0, 1) }}>
        {texto}{unidade ? <span style={{ fontSize: "0.38em", marginLeft: 8, color: cor, letterSpacing: 0 }}>{unidade}</span> : null}
      </div>
      {stat.label ? <div style={{ position: "absolute", left: 0, right: 0, top: MEIO + 372, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 600, fontSize: 30, letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(255,255,255,.66)", opacity: clamp((t - 0.25) / 0.3, 0, 1) }}>{stat.label}</div> : null}
    </>
  );
}

/** O texto de uma cena: a palavra gigante apagada do fundo (`camada` "fundo") ou a fala e o número ("frente"). */
function Texto({ cena, t, agora, words, cor, entra, camada }) {
  const visual = entra ? springAt(t - 0.05, { freq: 2.6, damp: 0.62 }) : 1;
  const titulo = String(cena.title ?? "").trim();
  if (camada === "fundo") {
    return titulo ? (
      <div style={{ position: "absolute", left: -40, right: -40, top: MEIO - 330, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 900, fontSize: Math.min(250, Math.floor(1300 / Math.max(4, titulo.length))), letterSpacing: "-0.05em", textTransform: "uppercase", color: rgba(cor, 0.14), filter: "blur(2px)", whiteSpace: "nowrap", transform: `translateY(${(1 - visual) * 60}px)`, opacity: entra ? clamp(t / 0.25, 0, 1) : 1 }}>
        {titulo}
      </div>
    ) : null;
  }
  const borra = entra ? (1 - easeOut(prog(t, 0, 0.3))) * 14 : 0;
  const fs = frases(words, cena);
  let fi = 0;
  fs.forEach((f, k) => { if (f[0].start <= agora) fi = k; });
  const frase = fs[fi] ?? titulo.split(/\s+/).filter(Boolean).map((text) => ({ text, start: cena.start }));
  const chaves = new Set(titulo.split(/\s+/).map(norm).filter((w) => w.length >= 3));
  const temNumero = String(cena.stat?.value ?? "").trim() !== "";
  return (
    <AbsoluteFill style={{ filter: borra > 0.3 ? `blur(${borra}px)` : undefined, opacity: entra ? clamp(t / 0.18, 0, 1) : 1 }}>
      <div style={{ position: "absolute", left: 70, right: 70, top: 300, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 700, fontSize: 92, lineHeight: 1.08, letterSpacing: "-0.035em", textShadow: "0 4px 30px rgba(0,0,0,.55)" }}>
        {frase.map((w, k) => {
          const dita = w.start <= agora;
          const e = dita ? springAt(agora - w.start, { freq: 3.4, damp: 0.6 }) : 0;
          const chave = chaves.has(norm(w.text)) || /\d/.test(w.text);
          return (
            <span key={k} style={{
              display: "inline-block", marginRight: "0.24em",
              color: chave ? cor : dita ? "#ffffff" : "rgba(255,255,255,.26)",
              fontFamily: chave ? FONTES.instrument : undefined, fontStyle: chave ? "italic" : undefined, fontWeight: chave ? 400 : 700,
              fontSize: chave ? "1.12em" : undefined, transform: `translateY(${(1 - Math.min(1, e)) * 18}px)`,
            }}>{w.text}</span>
          );
        })}
      </div>
      {temNumero ? <Numero stat={cena.stat} t={t} cor={cor} visual={visual} /> : null}
    </AbsoluteFill>
  );
}

/** Vídeo inteiro do formato cards no instante `tempo`. */
export function PlanoCards({ graph, words, tempo, tema, icones, capa }) {
  const cenas = graph.scenes;
  const cor = corDosCards(tema);
  let i = 0;
  for (let k = 0; k < cenas.length; k++) if (tempo >= cenas[k].start) i = k;
  const atual = cenas[i], anterior = cenas[i - 1];
  const t = tempo - atual.start;
  const ws = Array.isArray(words) ? words : [];
  const n = Math.min(cenas.length, 16);
  const rotulo = String(atual.title ?? "").trim();
  const entra = !!anterior && !capa;
  const agora = capa ? atual.end : tempo;
  return (
    <AbsoluteFill style={{ background: FUNDO, overflow: "hidden" }}>
      {/* brilho atrás da peça e um segundo foco no alto, respirando devagar */}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 78% 46% at 50% ${(MEIO / 1920) * 100}%, ${rgba(cor, 0.38 + 0.05 * Math.sin(tempo * 1.3))} 0%, ${rgba(cor, 0.08)} 48%, ${rgba(cor, 0)} 76%), radial-gradient(ellipse 90% 30% at ${50 + 12 * Math.sin(tempo * 0.35)}% 0%, ${rgba(cor, 0.16)} 0%, ${rgba(cor, 0)} 70%)` }} />
      <Texto cena={atual} t={t} agora={agora} words={ws} cor={cor} entra={entra} camada="fundo" />
      <Cards3D cenas={cenas} i={i} tempo={tempo} icones={icones} cor={cor} capa={capa} />
      {/* escurece as bordas: o olho fica no centro */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 85% 70% at 50% 52%, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)" }} />
      <Texto cena={atual} t={t} agora={agora} words={ws} cor={cor} entra={entra} camada="frente" />
      {/* capítulos no alto */}
      <div style={{ position: "absolute", left: 80, right: 80, top: 150, display: "flex", gap: 10 }}>
        {Array.from({ length: n }, (_, k) => {
          const c = cenas[k], feito = k < i, agoraK = k === i;
          const p = agoraK ? clamp((tempo - c.start) / Math.max(0.1, c.end - c.start), 0, 1) : feito ? 1 : 0;
          return (
            <div key={k} style={{ flex: 1, height: 5, borderRadius: 3, background: "rgba(255,255,255,.14)", overflow: "hidden" }}>
              <div style={{ width: `${p * 100}%`, height: "100%", background: agoraK ? cor : "rgba(255,255,255,.6)" }} />
            </div>
          );
        })}
      </div>
      {rotulo ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 190, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 600, fontSize: 26, letterSpacing: "0.3em", textTransform: "uppercase", color: "rgba(255,255,255,.62)" }}>
          <span style={{ color: cor }}>● </span>{i > 0 && i < cenas.length - 1 ? `${String(i).padStart(2, "0")} · ` : ""}{rotulo}
        </div>
      ) : null}
    </AbsoluteFill>
  );
}
