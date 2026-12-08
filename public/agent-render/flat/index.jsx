// Formatos 2D (sem WebGL, renderizam rápido): edit, historinha e lista.
// Usam do grafo só o que desenham: `title` (a manchete), as figuras (emoji) e `stat` (o número).
// Tudo é função do tempo recebido; a cena anterior continua montada por baixo enquanto a nova
// entra, para a troca nunca mostrar fundo vazio (era a faixa preta do renderizador antigo).
import React from "react";
import { AbsoluteFill, Img } from "remotion";
import { urlDoEmoji } from "../lib/emoji.js";
import { clamp, easeInOut, easeOut, mix, prog, rgb, springAt } from "../lib/util.js";
import { Legendas } from "../overlay/Legendas.jsx";
import { Progresso } from "../overlay/Titulo.jsx";
import { FONTES } from "../styles/temas.js";

const ESCURO = "#0b0b0c", CLARO = "#f4f4f5";
const ENTRADA = 0.6; // segundos em que a cena anterior fica montada por baixo da nova

/** Cor clara? (luminância relativa aproximada de um #rrggbb) */
function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

/** Corpo que cabe na largura: fonte pesada em caixa alta ocupa ~0,66 da altura por letra. A palavra entra crescendo
 * (no máximo 3% acima do tamanho final), então nunca passa da borda nem durante a animação. */
const fit = (text, base, largura = 860) => Math.min(base, Math.floor(largura / Math.max(1, String(text).length * 0.66)));

/** Distância entre duas cores (0..~1,7, em RGB normalizado). Abaixo de ~0,25 duas telas seguidas parecem a mesma. */
function distCor(a, b) {
  const p = rgb(a), q = rgb(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
const SEMELHANTE = 0.28;

/** Ciclo de campos de cor do edit: destaque → escuro → claro → uma quarta cor, sem duas cenas seguidas iguais.
 * A quarta é a cor de apoio mais distante das vizinhas (o claro antes e o destaque depois); se o tema não tiver
 * uma boa, usa o destaque escurecido ou clareado. Destaque quase preto ou quase branco pula o campo igual a ele. */
function camposDoEdit(tema) {
  const d = tema.destaque;
  const pretoDemais = distCor(d, ESCURO) < SEMELHANTE, brancoDemais = distCor(d, CLARO) < SEMELHANTE;
  const vizinhas = pretoDemais ? [CLARO, d] : brancoDemais ? [ESCURO, d] : [CLARO, d];
  const longe = (c) => Math.min(...vizinhas.map((v) => distCor(c, v)));
  const opcoes = [...(Array.isArray(tema.apoio) ? tema.apoio : []), mix(d, ESCURO, 0.5), mix(d, CLARO, 0.55)].filter(Boolean);
  const quarta = opcoes.reduce((m, c) => (longe(c) > longe(m) ? c : m), opcoes[0]);
  if (pretoDemais) return [d, CLARO, quarta];
  if (brancoDemais) return [d, ESCURO, quarta];
  return [d, ESCURO, CLARO, quarta];
}

const semPonto = (s) => String(s ?? "").replace(/[.,!?;:]+$/, "");
const figuras = (cena) => (Array.isArray(cena.objects) ? cena.objects : []).filter((o) => o && o.kind === "figura" && o.name);

function Emoji({ emoji, mapa, tam, style }) {
  const url = urlDoEmoji(mapa, emoji);
  if (url) return <Img src={url} style={{ position: "absolute", width: tam, height: tam, ...style }} />;
  // sem a imagem (computador offline na hora do render): fonte de emoji do sistema
  return <div style={{ position: "absolute", width: tam, height: tam, fontSize: tam * 0.8, lineHeight: `${tam}px`, textAlign: "center", fontFamily: "'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif", ...style }}>{emoji}</div>;
}

/* ------------------------------------------------------------ edit / motion */

/** A fala bate na tela em palavras gigantes; o campo de cor troca a cada corte. */
function CenaEdit({ cena, i, t, agora, words, tema, emojis, entra }) {
  const campos = camposDoEdit(tema);
  const bg = campos[i % campos.length];
  const fg = isLight(bg) ? ESCURO : CLARO;
  const forte = bg === tema.destaque ? fg : tema.destaque;
  const wipe = entra ? easeOut(prog(t, 0, 0.32)) : 1;
  let ditas = (Array.isArray(words) ? words : []).filter((w) => w.start <= agora && w.start >= cena.start - 0.05 && w.start < cena.end - 0.02).slice(-4);
  // antes da primeira palavra da cena (ou numa pausa), mostra a manchete para a tela nunca ficar vazia
  if (!ditas.length) ditas = String(cena.title ?? "").split(/\s+/).filter(Boolean).slice(0, 4).map((text, k) => ({ text, start: cena.start + k * 0.05 }));
  const fig = figuras(cena)[0];
  const numero = String(cena.stat?.value ?? "").trim();
  const unidade = String(cena.stat?.unit ?? "").trim();
  const tn = t - (cena.stat?.at ?? 0);
  return (
    <AbsoluteFill style={{ background: bg, clipPath: wipe < 1 ? `inset(0 ${(1 - wipe) * 100}% 0 0)` : undefined }}>
      <div style={{ position: "absolute", left: 80, right: 80, top: 400, fontFamily: FONTES.inter, fontWeight: 900, color: fg, letterSpacing: "-0.035em", lineHeight: 0.94 }}>
        {ditas.map((w, k) => {
          const e = springAt(agora - w.start, { freq: 3.2, damp: 0.5 });
          const ultima = k === ditas.length - 1;
          const txt = semPonto(w.text).toUpperCase();
          return (
            <div key={`${w.start}-${k}`} style={{ fontSize: fit(txt, ultima ? 190 : 150), whiteSpace: "nowrap", opacity: ultima ? 1 : 0.5, color: ultima && ditas.length > 1 && numero === "" && k % 3 === 2 ? forte : undefined, transform: `scale(${0.55 + 0.45 * Math.min(1.06, e)}) rotate(${(1 - Math.min(1, e)) * (k % 2 ? 4 : -4)}deg)`, transformOrigin: "left center" }}>
              {txt}
            </div>
          );
        })}
      </div>
      {numero && tn >= 0 ? (
        <div style={{ position: "absolute", left: 80, bottom: 420, fontFamily: FONTES.inter, fontWeight: 900, fontSize: fit(numero + unidade, 260, fig ? 520 : 860), whiteSpace: "nowrap", letterSpacing: "-0.05em", lineHeight: 0.9, color: forte, transform: `scale(${0.6 + 0.4 * springAt(tn, { freq: 2.6, damp: 0.5 })})`, transformOrigin: "left bottom" }}>
          {numero}{unidade ? <span style={{ fontSize: "0.42em", letterSpacing: "-0.02em", marginLeft: 10, color: fg }}>{unidade}</span> : null}
        </div>
      ) : null}
      {fig && t >= (fig.at ?? 0) ? <Emoji emoji={fig.name} mapa={emojis} tam={300} style={{ right: 150, bottom: 420, transform: `scale(${springAt(t - (fig.at ?? 0) - 0.1, { freq: 2.4, damp: 0.45 })}) rotate(${Math.sin(t * 3) * 6}deg)` }} /> : null}
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------ historinha */

const PAPEL = "#f6efe2";

/** Cada cena é uma página de livro ilustrado: título em cima, figuras no meio, a fala embaixo. */
function CenaPagina({ cena, i, t: tCena, tema, emojis, entra }) {
  const vira = entra ? easeInOut(prog(tCena, 0, 0.55)) : 1;
  const t = entra ? tCena : tCena + 1.2; // a primeira página já abre montada: o vídeo nunca começa numa folha em branco
  const figs = figuras(cena).slice(0, 3);
  const titulo = String(cena.title ?? "").trim();
  const numero = String(cena.stat?.value ?? "").trim();
  const papel = mix(PAPEL, tema.destaque, 0.035);
  return (
    <AbsoluteFill style={{ perspective: 2400 }}>
      <AbsoluteFill style={{ background: papel, transformOrigin: "left center", transform: vira < 1 ? `rotateY(${(1 - vira) * -86}deg)` : undefined, boxShadow: `inset 46px 0 70px -40px rgba(80,50,20,.38)${vira < 1 ? `, ${40 * (1 - vira)}px 0 80px rgba(40,20,5,${0.5 * (1 - vira)})` : ""}` }}>
        <div style={{ position: "absolute", left: 60, right: 60, top: 130, bottom: 130, border: "5px solid #e3d5bd", borderRadius: 30 }} />
        <div style={{ position: "absolute", left: 60, right: 60, top: 150, textAlign: "center", fontFamily: FONTES.mono, fontSize: 24, letterSpacing: "0.3em", color: "#b79f7c" }}>{String(i + 1).padStart(2, "0")}</div>
        {titulo ? (
          <div style={{ position: "absolute", left: 110, right: 110, top: 262, textAlign: "center", fontFamily: FONTES.playfair, fontWeight: 800, fontSize: clamp(Math.floor(900 / (titulo.length * 0.5)), 56, 96), lineHeight: 1.06, letterSpacing: "-0.01em", color: "#3a2a1c", opacity: clamp((t - 0.15) * 5, 0, 1), transform: `translateY(${(1 - easeOut(prog(t, 0.15, 0.5))) * 26}px)` }}>
            {titulo}
            <div style={{ width: 120 * easeOut(prog(t, 0.3, 0.7)), height: 6, borderRadius: 6, background: tema.destaque, margin: "22px auto 0" }} />
          </div>
        ) : null}
        {figs.map((f, k) => {
          const e = springAt(t - (entra ? Math.max(f.at ?? 0, 0.25 + k * 0.22) : (f.at ?? 0) > 1.5 ? (f.at ?? 0) + 1.2 : 0.9 + k * 0.2), { freq: 2.3, damp: 0.5 });
          if (e <= 0) return null;
          const tam = clamp(f.size ?? 0.5, 0.2, 1) * (figs.length > 1 ? 470 : 600);
          const x = 540 + clamp(figs.length === 1 && !f.x ? 0 : f.x ?? (k - 1) * 0.6, -1, 1) * 290;
          const alto = clamp(f.y ?? 0, 0, 1.6);
          const y = 960 - alto * 190 + Math.sin(t * 1.7 + k * 1.3) * 14;
          // a sombra fica no chão: some e encolhe conforme a figura sobe (acima de y 0,8 já não há chão por perto)
          const perto = 1 - clamp(alto / 0.8, 0, 1);
          return (
            <React.Fragment key={k}>
              {perto > 0.05 ? <div style={{ position: "absolute", left: x - tam * 0.34, top: 960 + tam * 0.44, width: tam * 0.68, height: tam * 0.1, borderRadius: "50%", background: "rgba(90,60,30,.2)", filter: "blur(10px)", opacity: perto, transform: `scale(${Math.min(1, e) * (0.55 + 0.45 * perto)})` }} /> : null}
              <Emoji emoji={f.name} mapa={emojis} tam={tam} style={{ left: x - tam / 2, top: y - tam / 2, transform: `scale(${e}) rotate(${(1 - Math.min(1, e)) * (k % 2 ? 10 : -10)}deg)`, filter: "drop-shadow(0 18px 14px rgba(90,60,30,.22))" }} />
            </React.Fragment>
          );
        })}
        {numero ? (
          <div style={{ position: "absolute", left: 110, right: 110, top: figs.length ? 1180 : 820, textAlign: "center", fontFamily: FONTES.playfair, fontWeight: 800, fontStyle: "italic", fontSize: fit(numero, figs.length ? 120 : 240, 1100), color: tema.destaque, opacity: clamp((t - (cena.stat.at ?? 0)) * 6, 0, 1) }}>
            {numero}{cena.stat.unit ? <span style={{ fontSize: "0.5em", marginLeft: 12, color: "#3a2a1c" }}>{cena.stat.unit}</span> : null}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------ top lista */

/** Até onde cada algarismo vai na Inter Black (em em): avanço com o espaçamento -0,06em e a folga lateral
 * do desenho (medido nos quadros: o "5" de 860 px termina ~520 px depois da margem). */
const LARG_ALG = { 0: 0.67, 1: 0.47, 2: 0.62, 3: 0.63, 4: 0.65, 5: 0.62, 6: 0.64, 7: 0.57, 8: 0.65, 9: 0.64 };
const larguraDoNumero = (n) => [...n].reduce((s, c) => s + (LARG_ALG[c] ?? 0.58), 0);

/** Número gigante, o nome do item e um ícone. O ícone fica à direita do número sem encostar nele:
 * com dois algarismos o número encolhe até sobrar lugar para um ícone de bom tamanho. */
function CenaLista({ cena, i, t: tCena, tema, emojis, entra }) {
  const t = entra ? tCena : tCena + 0.7; // a abertura já começa com a manchete na tela
  const n = String(cena.stat?.value ?? "").replace(/[^\d]/g, "").slice(0, 2);
  const fig = figuras(cena)[0];
  const escuro = i % 2 === 0;
  const bg = escuro ? ESCURO : tema.destaque;
  const fg = escuro ? CLARO : isLight(tema.destaque) ? ESCURO : CLARO;
  const corNumero = escuro ? tema.destaque : isLight(tema.destaque) ? ESCURO : CLARO;
  const sobe = entra ? easeOut(prog(tCena, 0, 0.34)) : 1;
  const k = springAt(t - 0.08, { freq: 2.2, damp: 0.55 });
  const k2 = springAt(t - 0.3, { freq: 2.4, damp: 0.6 });
  const titulo = String(cena.title ?? "").trim();
  const corpo = clamp(Math.floor(1500 / Math.max(8, titulo.length) ** 0.75), 76, 124);
  const DIREITA = 930, ESQ = 50, VAO = 50, ICONE_MIN = 290;
  const larg = larguraDoNumero(n);
  const fonteN = !n ? 0 : Math.min(n.length > 1 ? 620 : 860, fig ? Math.floor((DIREITA - ICONE_MIN - VAO - ESQ) / Math.max(0.3, larg)) : 860);
  const fimN = ESQ + larg * fonteN;
  const icone = n ? clamp(DIREITA - fimN - VAO, ICONE_MIN, 360) : 500;
  const topoIcone = n ? Math.round(190 + fonteN * 0.42 - icone / 2 + 30) : 470;
  return (
    <AbsoluteFill style={{ background: bg, clipPath: sobe < 1 ? `inset(${(1 - sobe) * 100}% 0 0 0)` : undefined }}>
      {n ? (
        <div style={{ position: "absolute", left: 50, top: 190, fontFamily: FONTES.inter, fontWeight: 900, fontSize: fonteN, lineHeight: 0.8, letterSpacing: "-0.06em", color: corNumero, transform: `translateY(${(1 - Math.min(1.04, k)) * 300}px)`, opacity: clamp(k * 2, 0, 1) }}>
          {n}
        </div>
      ) : null}
      {fig ? <Emoji emoji={fig.name} mapa={emojis} tam={icone} style={{ left: n ? DIREITA - icone : undefined, right: n ? undefined : 150, top: topoIcone, transform: `scale(${k2}) rotate(${Math.sin(t * 2.1) * 5}deg)` }} /> : null}
      <div style={{ position: "absolute", left: 80, right: 150, top: n ? 960 : fig ? 1010 : 520, fontFamily: FONTES.inter, fontWeight: 900, fontSize: corpo, lineHeight: 0.98, letterSpacing: "-0.035em", color: fg, transform: `translateY(${(1 - Math.min(1, k2)) * 80}px)`, opacity: clamp(k2 * 2, 0, 1) }}>
        {titulo}
        {cena.stat?.label ? <div style={{ fontWeight: 600, fontSize: 44, letterSpacing: "-0.01em", lineHeight: 1.15, marginTop: 22, opacity: 0.72 }}>{cena.stat.label}</div> : null}
      </div>
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------ vídeo */

const CENAS = { edit: CenaEdit, historinha: CenaPagina, lista: CenaLista };

/** Vídeo de um formato 2D no instante `tempo` (segundos). */
export function Plano({ format, graph, words, tempo, duracao, tema, emojis, capa = false }) {
  const cenas = graph.scenes;
  let i = 0;
  for (let k = 0; k < cenas.length; k++) if (tempo >= cenas[k].start) i = k;
  const Cena = CENAS[format] ?? CenaEdit;
  const atual = cenas[i], anterior = cenas[i - 1];
  const t = tempo - atual.start;
  const fundo = format === "historinha" ? "#3a2619" : ESCURO;
  const legenda = format === "historinha"
    ? { variante: "frase", fonte: FONTES.playfair, peso: 600, italico: true, tam: 58, cor: "#3a2a1c", apagada: 0.3, ativa: { cor: tema.destaque === "#ffffff" ? "#c8402f" : mix(tema.destaque, "#3a2a1c", 0.25) } }
    : { variante: "karaoke", fonte: FONTES.inter, peso: 900, tam: 80, caixa: "alta", espaco: -0.03, cor: "#ffffff", contorno: { cor: "#000000", larg: 12 }, sombra: "0 8px 0 rgba(0,0,0,.35)", ativa: { cor: isLight(tema.destaque) ? tema.destaque : mix(tema.destaque, "#ffffff", 0.35) }, apagada: 1 };
  return (
    <AbsoluteFill style={{ background: fundo, overflow: "hidden" }}>
      {anterior && t < ENTRADA ? <Cena cena={anterior} i={i - 1} t={anterior.end - anterior.start} agora={anterior.end - 0.001} words={words} tema={tema} emojis={emojis} entra={false} /> : null}
      <Cena cena={atual} i={i} t={t} agora={tempo} words={words} tema={tema} emojis={emojis} entra={!!anterior} />
      {format !== "edit" && !capa ? <Legendas words={words} tempo={tempo} tema={{ ...tema, legenda, fundo: { tipo: "papel" } }} escuro={false} /> : null}
      {capa ? null : <Progresso tema={tema} p={tempo / duracao} />}
    </AbsoluteFill>
  );
}
