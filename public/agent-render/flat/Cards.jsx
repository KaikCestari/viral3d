// Formato "cards": lista narrada no estilo de interface (fundo escuro com brilho, barra de capítulos no alto,
// a fala escrita na tela palavra por palavra e um cartão no centro: ícone do item, contador ou janela).
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { urlDoEmoji } from "../lib/emoji.js";
import { clamp, easeOut, mix, prog, rgb, rgba, springAt } from "../lib/util.js";
import { FONTES } from "../styles/temas.js";

const FUNDO = "#07070a";
const W = 1080;

/** Destaque do tema, trocado por um vermelho quando é escuro ou claro demais para brilhar no fundo preto. */
export function corDosCards(tema) {
  const [r, g, b] = rgb(tema.destaque ?? "#ff2d55");
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  return l < 0.22 || l > 0.85 ? "#ff2d55" : tema.destaque;
}

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const figuras = (cena) => (Array.isArray(cena.objects) ? cena.objects : []).filter((o) => o && o.kind === "figura" && o.name);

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

function Emoji({ emoji, mapa, tam, style }) {
  const url = urlDoEmoji(mapa, emoji);
  if (url) return <Img src={url} style={{ width: tam, height: tam, ...style }} />;
  return <div style={{ width: tam, height: tam, fontSize: tam * 0.8, lineHeight: `${tam}px`, textAlign: "center", ...style }}>{emoji}</div>;
}

/** Ladrilho de app brilhante com o emoji dentro. */
function Ladrilho({ emoji, mapa, tam, cor, style }) {
  return (
    <div style={{
      position: "absolute", width: tam, height: tam, borderRadius: tam * 0.24,
      background: `linear-gradient(160deg, ${mix(cor, "#ffffff", 0.28)} 0%, ${cor} 45%, ${mix(cor, "#000000", 0.35)} 100%)`,
      boxShadow: `0 ${tam * 0.12}px ${tam * 0.4}px ${rgba(cor, 0.45)}, inset 0 ${tam * 0.03}px ${tam * 0.05}px rgba(255,255,255,.45), inset 0 -${tam * 0.04}px ${tam * 0.08}px rgba(0,0,0,.25)`,
      display: "flex", alignItems: "center", justifyContent: "center", ...style,
    }}>
      <Emoji emoji={emoji} mapa={mapa} tam={tam * 0.56} style={{ filter: "drop-shadow(0 6px 10px rgba(0,0,0,.25))" }} />
    </div>
  );
}

/** Mostrador redondo com marcas e o número contando de zero. */
function Mostrador({ stat, t, cor }) {
  const alvo = String(stat.value ?? "").trim();
  const n = Number(alvo.replace(/\./g, "").replace(",", "."));
  const k = easeOut(prog(t - (stat.at ?? 0), 0, 1.4));
  const texto = Number.isFinite(n) && !/[–-]/.test(alvo)
    ? (Math.round(n * k * 100) / 100).toLocaleString("pt-BR", { maximumFractionDigits: alvo.includes(",") ? 1 : 0 })
    : alvo;
  const R = 190, marcas = 72;
  return (
    <div style={{ position: "absolute", left: W / 2 - 260, top: 860, width: 520, height: 520 }}>
      <svg width={520} height={520} viewBox="-260 -260 520 520" style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: marcas }, (_, i) => {
          const a = (i / marcas) * Math.PI * 2 - Math.PI / 2, on = i / marcas <= k;
          return <line key={i} x1={Math.cos(a) * (R + 22)} y1={Math.sin(a) * (R + 22)} x2={Math.cos(a) * (R + (i % 6 ? 34 : 44))} y2={Math.sin(a) * (R + (i % 6 ? 34 : 44))} stroke={on ? cor : "rgba(255,255,255,.18)"} strokeWidth={4} strokeLinecap="round" />;
        })}
        <circle r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={10} />
        <circle r={R} fill="none" stroke={cor} strokeWidth={10} strokeLinecap="round" strokeDasharray={`${2 * Math.PI * R * k} ${2 * Math.PI * R}`} transform="rotate(-90)" style={{ filter: `drop-shadow(0 0 14px ${rgba(cor, 0.7)})` }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: cor, fontFamily: FONTES.inter, fontWeight: 800, letterSpacing: "-0.04em", fontSize: texto.length > 6 ? 96 : 150, textShadow: `0 0 40px ${rgba(cor, 0.5)}` }}>
        {texto}<span style={{ fontSize: 56, marginLeft: 6 }}>{stat.unit}</span>
      </div>
      {stat.label ? <div style={{ position: "absolute", top: 540, width: 520, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 600, fontSize: 28, letterSpacing: "0.22em", textTransform: "uppercase", color: "rgba(255,255,255,.6)" }}>{stat.label}</div> : null}
    </div>
  );
}

function Cena({ cena, i, t, agora, words, emojis, cor, entra }) {
  const visual = entra ? springAt(t - 0.05, { freq: 2.6, damp: 0.62 }) : 1;
  const borra = entra ? (1 - easeOut(prog(t, 0, 0.35))) * 16 : 0;
  const fs = frases(words, cena);
  let fi = 0;
  fs.forEach((f, k) => { if (f[0].start <= agora) fi = k; });
  const frase = fs[fi] ?? String(cena.title ?? "").split(/\s+/).filter(Boolean).map((text) => ({ text, start: cena.start }));
  const chaves = new Set(String(cena.title ?? "").split(/\s+/).map(norm).filter((w) => w.length >= 3));
  const figs = figuras(cena);
  const temNumero = String(cena.stat?.value ?? "").trim() !== "";
  const flutua = Math.sin((agora + i) * 1.6) * 10;
  const titulo = String(cena.title ?? "").trim();
  return (
    <AbsoluteFill style={{ filter: borra > 0.3 ? `blur(${borra}px)` : undefined, opacity: entra ? clamp(t / 0.2, 0, 1) : 1 }}>
      {/* palavra gigante apagada atrás do cartão */}
      {titulo ? (
        <div style={{ position: "absolute", left: -40, right: -40, top: 820, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 900, fontSize: Math.min(260, Math.floor(1300 / Math.max(4, titulo.length))), letterSpacing: "-0.05em", textTransform: "uppercase", color: rgba(cor, 0.16), filter: "blur(3px)", whiteSpace: "nowrap", transform: `translateY(${(1 - visual) * 60}px)` }}>
          {titulo}
        </div>
      ) : null}

      {/* a fala, palavra por palavra */}
      <div style={{ position: "absolute", left: 70, right: 70, top: 300, textAlign: "center", fontFamily: FONTES.inter, fontWeight: 700, fontSize: 92, lineHeight: 1.08, letterSpacing: "-0.035em" }}>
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

      {/* cartão do centro */}
      {temNumero ? <Mostrador stat={cena.stat} t={t} cor={cor} /> : figs.length ? (
        <div style={{ position: "absolute", left: W / 2, top: 1120 + flutua, transform: `translate(-50%, -50%) scale(${0.6 + 0.4 * visual}) rotate(${(1 - visual) * -8}deg)` }}>
          <div style={{ position: "absolute", left: -260, top: -260, width: 520, height: 520, borderRadius: "50%", background: `radial-gradient(circle, ${rgba(cor, 0.35)} 0%, ${rgba(cor, 0)} 65%)` }} />
          <Ladrilho emoji={figs[0].name} mapa={emojis} tam={330} cor={cor} style={{ left: -165, top: -165 }} />
          {figs[1] ? <Ladrilho emoji={figs[1].name} mapa={emojis} tam={110} cor={mix(cor, "#ffffff", 0.12)} style={{ left: 150, top: -200, transform: `scale(${clamp(springAt(t - 0.5, { freq: 3, damp: 0.5 }), 0, 1.2)})` }} /> : null}
        </div>
      ) : (
        <div style={{ position: "absolute", left: 140, right: 140, top: 900, height: 420, borderRadius: 34, background: "rgba(22,22,26,.92)", border: "1px solid rgba(255,255,255,.08)", boxShadow: `0 40px 120px ${rgba(cor, 0.18)}`, transform: `translateY(${(1 - visual) * 80}px)` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "26px 30px", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
            {[0, 1, 2].map((d) => <div key={d} style={{ width: 16, height: 16, borderRadius: 8, background: "rgba(255,255,255,.18)" }} />)}
            <div style={{ marginLeft: 12, fontFamily: FONTES.inter, fontWeight: 600, fontSize: 30, color: "#fff" }}>{titulo}</div>
          </div>
          {[0.82, 0.64, 0.74].map((w, k) => (
            <div key={k} style={{ margin: "34px 30px 0", height: 22, width: `${w * 100 * clamp((t - 0.3 - k * 0.15) / 0.5, 0, 1)}%`, borderRadius: 11, background: k === 0 ? rgba(cor, 0.85) : "rgba(255,255,255,.12)" }} />
          ))}
        </div>
      )}
    </AbsoluteFill>
  );
}

/** Ladrilhos borrados que flutuam nos cantos, para dar profundidade. */
function Fundo({ cenas, tempo, emojis, cor }) {
  const todas = cenas.flatMap((c) => figuras(c).map((o) => o.name));
  const lista = todas.length ? todas : [];
  const pos = [[-60, 380, 230], [860, 1420, 260], [820, 160, 150], [-40, 1560, 170]];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 80% 55% at 50% 58%, ${rgba(cor, 0.32 + 0.04 * Math.sin(tempo * 1.3))} 0%, ${rgba(cor, 0.06)} 45%, ${FUNDO} 75%)` }} />
      {lista.length ? pos.map(([x, y, tam], k) => (
        <Ladrilho key={k} emoji={lista[k % lista.length]} mapa={emojis} tam={tam} cor={cor} style={{ left: x, top: y + Math.sin(tempo * 0.7 + k) * 18, opacity: 0.45, filter: "blur(14px)" }} />
      )) : null}
    </AbsoluteFill>
  );
}

/** Vídeo inteiro do formato cards no instante `tempo`. */
export function PlanoCards({ graph, words, tempo, tema, emojis, capa }) {
  const cenas = graph.scenes;
  const cor = corDosCards(tema);
  let i = 0;
  for (let k = 0; k < cenas.length; k++) if (tempo >= cenas[k].start) i = k;
  const atual = cenas[i], anterior = cenas[i - 1];
  const t = tempo - atual.start;
  const ws = Array.isArray(words) ? words : [];
  const n = Math.min(cenas.length, 16);
  const rotulo = String(atual.title ?? "").trim();
  return (
    <AbsoluteFill style={{ background: FUNDO, overflow: "hidden" }}>
      <Fundo cenas={cenas} tempo={tempo} emojis={emojis} cor={cor} />
      {anterior && t < 0.35 ? <div style={{ position: "absolute", inset: 0, opacity: 1 - t / 0.35 }}><Cena cena={anterior} i={i - 1} t={anterior.end - anterior.start} agora={anterior.end - 0.001} words={ws} emojis={emojis} cor={cor} entra={false} /></div> : null}
      <Cena cena={atual} i={i} t={t} agora={capa ? atual.end : tempo} words={ws} emojis={emojis} cor={cor} entra={!!anterior && !capa} />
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
