// Fundo do vídeo (DOM, atrás da tela 3D transparente) e a cortina de transição.
// O fundo traduz a cor de céu da cena no jeito de cada estilo: degradê pastel, papel com grade,
// estúdio escuro com brilho, pôr do sol facetado...
import React from "react";
import { AbsoluteFill } from "remotion";
import { clamp, cleanHex, darken, easeInOut, lighten, luma, mix, rgba, rnd, tune } from "../lib/util.js";

const misturaCeu = (f) => {
  const a = cleanHex(f.a), b = cleanHex(f.b);
  if (a && b) return mix(a, b, f.m);
  // um dos lados não pede cor: a que existe some ou aparece aos poucos
  return { cor: a || b || "", peso: a ? 1 - f.m : b ? f.m : 0 };
};

function Estrelinhas({ n = 60, cor = "#ffffff", semente = "ceu", opacidade = 1 }) {
  return (
    <AbsoluteFill style={{ opacity: opacidade }}>
      {Array.from({ length: n }, (_, i) => {
        const s = 2 + rnd(semente, i) * 5;
        return <div key={i} style={{ position: "absolute", left: rnd(semente, i + 100) * 1080, top: rnd(semente, i + 200) * 1500, width: s, height: s, borderRadius: s, background: cor, opacity: 0.35 + rnd(semente, i + 300) * 0.65 }} />;
      })}
    </AbsoluteFill>
  );
}

/** Montanhas facetadas no horizonte (estilo Facetado): polígonos chapados em tons do céu. */
function Serra({ cor, noite }) {
  const camada = (base, altura, semente, tom) => {
    const pts = [`0% 100%`];
    for (let i = 0; i <= 8; i++) pts.push(`${(i / 8) * 100}% ${100 - (i % 2 ? altura * (0.55 + rnd(semente, i) * 0.45) : altura * (0.1 + rnd(semente, i) * 0.3))}%`);
    pts.push(`100% 100%`);
    return <div style={{ position: "absolute", left: 0, right: 0, top: base, height: 520, background: tom, clipPath: `polygon(${pts.join(",")})` }} />;
  };
  return (
    <>
      {camada(760, 62, "s1", noite ? "#2a1f5e" : mix(cor, "#7a4fb5", 0.45))}
      {camada(900, 48, "s2", noite ? "#1f1748" : mix(cor, "#55328f", 0.62))}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1415, bottom: 0, background: noite ? "#171038" : mix(cor, "#3b2a7a", 0.8) }} />
    </>
  );
}

export function Fundo({ tema, fundo, topo = 0 }) {
  const f = tema.fundo;
  const ms = misturaCeu(fundo);
  const ceu = typeof ms === "string" ? ms : ms.cor;
  const peso = typeof ms === "string" ? 1 : ms.peso;
  const escuroCeu = !!ceu && luma(ceu) < 0.36;
  let base, extras = null;

  switch (f.tipo) {
    case "degrade": {
      const c = ceu || "#cfe3ff";
      const s = tune(c, f.sat ?? 1, 0);
      base = escuroCeu
        ? `linear-gradient(180deg, ${darken(c, 0.3)} 0%, ${c} 55%, ${lighten(c, 0.14)} 100%)`
        : `linear-gradient(180deg, ${mix(s, "#ffffff", f.a)} 0%, ${mix(s, "#ffffff", f.b)} 62%, ${mix(s, "#ffffff", Math.min(0.92, f.b + 0.14))} 100%)`;
      extras = (
        <>
          <AbsoluteFill style={{ background: `radial-gradient(60% 34% at 50% 46%, ${rgba("#ffffff", escuroCeu ? 0.1 : 0.42)} 0%, rgba(255,255,255,0) 100%)` }} />
          {escuroCeu && <Estrelinhas semente="deg" />}
        </>
      );
      break;
    }
    case "mundo": {
      const c = ceu || "#6fc3ff";
      base = escuroCeu
        ? `linear-gradient(180deg, ${darken(c, 0.35)} 0%, ${c} 60%, ${lighten(c, 0.2)} 100%)`
        : `linear-gradient(180deg, ${mix(c, "#ffffff", f.a)} 0%, ${mix(c, "#ffffff", f.b)} 58%, ${mix(c, "#fff4d6", 0.82)} 100%)`;
      extras = escuroCeu ? <Estrelinhas semente="mun" /> : null;
      break;
    }
    case "poente": {
      const c = ceu || "#f4a6a0";
      base = escuroCeu
        ? `linear-gradient(180deg, #120c30 0%, ${c} 46%, ${mix(c, "#6a3fb0", 0.5)} 74%, #2a1f5e 100%)`
        : `linear-gradient(180deg, ${mix(c, "#ffd9a8", 0.3)} 0%, ${c} 34%, ${mix(c, "#b05fc0", 0.4)} 62%, ${mix(c, "#5b3bb8", 0.7)} 100%)`;
      extras = (
        <>
          {escuroCeu ? <Estrelinhas semente="poe" n={70} /> : <div style={{ position: "absolute", left: 700, top: 560, width: 190, height: 190, borderRadius: 190, background: mix(c, "#fff1c9", 0.75), opacity: 0.9 }} />}
          <Serra cor={c} noite={escuroCeu} />
        </>
      );
      break;
    }
    case "papel": {
      base = f.cor;
      const viva = ceu ? tema.vivo(ceu) : "";
      extras = (
        <>
          {f.topo ? <AbsoluteFill style={{ background: `linear-gradient(180deg, ${mix(f.cor, ceu ? mix("#cfdbe6", viva, 0.5) : "#cfdbe6", f.topo + (ceu ? 0.2 * peso : 0))} 0%, ${rgba(f.cor, 0)} 52%)` }} /> : null}
          {f.grade ? <AbsoluteFill style={{ backgroundImage: `linear-gradient(${f.corGrade} 2px, transparent 2px), linear-gradient(90deg, ${f.corGrade} 2px, transparent 2px)`, backgroundSize: `${f.grade}px ${f.grade}px` }} /> : null}
          {viva && f.bloco ? (() => {
            // o bloco de cor começa numa linha da grade logo abaixo do título e do número (nunca por trás deles)
            const y = Math.max(f.grade * 6, Math.ceil((topo + 12) / f.grade) * f.grade);
            return <div style={{ position: "absolute", left: f.grade * 4, top: y, width: f.grade * 5, height: Math.max(f.grade * 3, f.grade * 12 - y), background: viva, opacity: f.bloco * peso }} />;
          })() : null}
          {viva && f.mancha ? <AbsoluteFill style={{ background: `radial-gradient(58% 30% at 50% 47%, ${rgba(viva, f.mancha * peso)} 0%, ${rgba(viva, 0)} 100%)` }} /> : null}
          {viva && f.bloco === 0 ? <div style={{ position: "absolute", left: 540 - 330, top: 560, width: 660, height: 660, borderRadius: 660, background: viva, opacity: 0.16 * peso }} /> : null}
        </>
      );
      break;
    }
    case "escuro": {
      base = `radial-gradient(90% 62% at 50% 44%, ${f.cor} 0%, ${f.borda} 100%)`;
      const viva = ceu ? tema.vivo(ceu) : "";
      extras = (
        <>
          {viva ? <AbsoluteFill style={{ background: `radial-gradient(70% 42% at 50% 40%, ${rgba(viva, f.brilho * peso)} 0%, ${rgba(viva, 0)} 100%)` }} /> : null}
          {f.faixas ? [170, 540, 900].map((x, i) => (
            <div key={i} style={{ position: "absolute", left: x - 30, top: 0, width: 60, height: 1920, background: `linear-gradient(90deg, rgba(190,215,255,0) 0%, rgba(190,215,255,${i === 1 ? 0.2 : 0.13}) 50%, rgba(190,215,255,0) 100%)`, maskImage: "linear-gradient(180deg, transparent 0%, #000 12%, #000 62%, transparent 78%)" }} />
          )) : null}
          {f.faixas ? <AbsoluteFill style={{ background: "radial-gradient(60% 12% at 50% 66%, rgba(120,150,255,.22) 0%, rgba(120,150,255,0) 100%)" }} /> : null}
          {fundo.estrelas ? <Estrelinhas semente="esc" cor={tema.tinta} opacidade={fundo.estrelas} /> : null}
        </>
      );
      break;
    }
    case "atelie": {
      const c = ceu || f.parede;
      base = f.escuro
        ? `linear-gradient(180deg, #24150c 0%, ${f.parede} 40%, #4a2f1d 100%)`
        : `linear-gradient(180deg, ${mix(c, "#ffffff", 0.05)} 0%, ${mix(c, "#fff3e2", 0.42)} 60%, ${mix(c, "#fff3e2", 0.6)} 100%)`;
      extras = f.escuro
        ? <AbsoluteFill style={{ backgroundImage: "repeating-linear-gradient(180deg, rgba(0,0,0,0) 0px, rgba(0,0,0,0) 150px, rgba(0,0,0,.2) 152px, rgba(0,0,0,0) 156px)", opacity: 0.6 }} />
        : (escuroCeu ? <Estrelinhas semente="ate" /> : null);
      if (!f.escuro && escuroCeu) base = `linear-gradient(180deg, ${darken(c, 0.25)} 0%, ${c} 60%, ${lighten(c, 0.15)} 100%)`;
      break;
    }
    case "galeria": {
      // galeria é sempre penumbra: um céu claro pedido pela cena vira uma parede funda do mesmo matiz (o ouro do texto precisa de contraste)
      const c = ceu ? mix(ceu, "#0e0b08", Math.min(0.78, Math.max(0, (luma(ceu) - 0.1) * 1.2))) : f.parede;
      base = `radial-gradient(85% 55% at 50% 40%, ${lighten(c, 0.08)} 0%, ${c} 38%, ${darken(c, 0.72)} 100%)`;
      extras = (
        <>
          <div style={{ position: "absolute", left: 0, right: 0, top: 470, height: 5, background: "linear-gradient(90deg, rgba(231,195,122,0), rgba(231,195,122,.55) 20%, rgba(231,195,122,.55) 80%, rgba(231,195,122,0))" }} />
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 58%, rgba(10,6,3,.82) 80%, rgba(10,6,3,.95) 100%)" }} />
          <AbsoluteFill style={{ background: "conic-gradient(from 180deg at 50% -6%, rgba(255,236,190,0) 0deg, rgba(255,236,190,0) 162deg, rgba(255,236,190,.16) 172deg, rgba(255,236,190,.2) 180deg, rgba(255,236,190,.16) 188deg, rgba(255,236,190,0) 198deg, rgba(255,236,190,0) 360deg)" }} />
        </>
      );
      break;
    }
    default:
      base = f.cor || "#f4f2ec";
  }
  return (
    <AbsoluteFill style={{ background: base }}>
      {extras}
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 58%, rgba(0,0,0,${f.tipo === "papel" ? 0.05 : 0.16}) 100%)` }} />
    </AbsoluteFill>
  );
}

/** Cortina: três faixas inclinadas atravessam a tela e escondem o corte. `u` vai de 0 a 1. */
export function Cortina({ tema, u }) {
  const cores = [tema.destaque, tema.mono ? tema.tinta : tema.tinta, tema.apoio.find((c) => c !== tema.destaque && c !== tema.tinta) ?? tema.papel];
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {cores.map((cor, i) => {
        const e = easeInOut(clamp((u - 0.12 * i) / 0.76, 0, 1));
        const x = (-1.75 + e * 3.1) * 1080;
        return <div key={i} style={{ position: "absolute", top: -100, height: 2120, left: x, width: 1080 * 1.9, background: i === 1 ? darken(cor, 0.05) : cor, transform: "skewX(-11deg)" }} />;
      })}
    </AbsoluteFill>
  );
}
