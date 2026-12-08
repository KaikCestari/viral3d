// Título da cena e número de destaque (stat), no topo da tela, na tipografia do estilo.
import React from "react";
import { clamp, easeIn, easeOut, prog, springAt } from "../lib/util.js";
import { ZONAS, escalaDoStat } from "../three/mundo.js";

const LARGURA_UTIL = 900;

/** Largura média de um caractere, em frações do corpo, para caber sem medir o DOM. */
export function larguraMedia(fonte, peso, caixaAlta) {
  let k = 0.54;
  if (/Mono/.test(fonte)) k = 0.61;
  else if (/Playfair|Instrument/.test(fonte)) k = 0.47;
  else if (/Fredoka/.test(fonte)) k = 0.56;
  else if (/Bricolage/.test(fonte)) k = 0.53;
  if (peso >= 700) k += 0.035;
  if (peso <= 300) k -= 0.03;
  if (caixaAlta) k += 0.09;
  return k;
}

/** Quebra em até duas linhas equilibradas. */
function emLinhas(palavras, maxChars) {
  const total = palavras.join(" ").length;
  if (total <= maxChars || palavras.length < 2) return [palavras];
  let melhor = 1, dif = Infinity;
  for (let i = 1; i < palavras.length; i++) {
    const a = palavras.slice(0, i).join(" ").length, b = palavras.slice(i).join(" ").length;
    if (Math.abs(a - b) < dif) { dif = Math.abs(a - b); melhor = i; }
  }
  return [palavras.slice(0, melhor), palavras.slice(melhor)];
}

const corDe = (tema, c, reserva) => (c === "destaque" ? tema.destaque : c === "tinta" ? tema.tinta : c || reserva);

/**
 * Título no topo. `t` = segundos desde o começo da cena, `resta` = segundos até o fim,
 * `continua` = a cena anterior tinha o mesmo título (não anima de novo), `escuro` = fundo escuro.
 */
export function Titulo({ cena, t, resta, tema, escuro, continua, some }) {
  const T = tema.titulo;
  const texto = String(cena.title ?? "").trim();
  if (!texto) return null;
  const alta = T.caixa === "alta";
  const palavras = (alta ? texto.toUpperCase() : texto).split(/\s+/).filter(Boolean);
  const linhas = emLinhas(palavras, T.variante === "cartaz" ? 16 : 15);
  const k = larguraMedia(T.fonte, T.peso, alta) * (1 + (T.espaco ?? 0));
  const maior = Math.max(...linhas.map((l) => l.join(" ").length));
  const folga = T.variante === "pecas" ? palavras.length * 34 : T.variante === "fita" || T.variante === "faixa" || T.variante === "etiqueta" ? 110 : 0;
  const tam = Math.round(clamp((LARGURA_UTIL - folga) / (maior * k), 52, T.tam));
  const cor = T.cor && !(escuro && ["limpo", "ficha", "cartaz", "sublinhado"].includes(T.variante) && tema.fundo.tipo !== "escuro" && tema.fundo.tipo !== "galeria" && !tema.fundo.escuro) ? T.cor : escuro ? "#ffffff" : tema.tinta;
  const sai = some ? easeIn(prog(resta, 0.2, 0)) : 0;
  const esquerda = T.alinhar === "esquerda";
  let n = 0;
  const total = palavras.length;

  const palavra = (w, ultimaDaLinha) => {
    const i = n++;
    const e = continua ? 1 : springAt(t - 0.06 - i * 0.07, { freq: 2.4, damp: 0.6 });
    const ultima = i === total - 1 && T.destaque && total > 1;
    const estilo = {
      display: "inline-block", marginRight: ultimaDaLinha ? 0 : tam * 0.26,
      transform: `translateY(${(1 - e) * 46}px) scale(${0.86 + 0.14 * Math.min(1, e)})`, opacity: clamp(e * 1.6, 0, 1),
      color: ultima ? T.corDestaque ?? tema.destaque : undefined,
      fontWeight: ultima && T.pesoDestaque ? T.pesoDestaque : undefined,
      fontStyle: ultima && T.italicoDestaque ? "italic" : undefined,
    };
    if (T.variante === "pecas") {
      Object.assign(estilo, {
        background: ultima ? T.fundoDestaque : T.fundo, color: ultima ? T.corDestaque : T.cor, padding: `${tam * 0.08}px ${tam * 0.26}px ${tam * 0.14}px`, borderRadius: T.raio, boxShadow: T.sombra,
        marginRight: ultimaDaLinha ? 0 : 12, marginBottom: 12, transform: `${estilo.transform} rotate(${(i % 2 ? 1.6 : -1.8) * (i % 3 ? 1 : 0.4)}deg)`,
      });
    }
    return <span key={i} style={estilo}>{w}</span>;
  };

  const bloco = (
    <div style={{
      fontFamily: T.fonte, fontWeight: T.peso, fontStyle: T.italico ? "italic" : "normal", fontSize: tam, lineHeight: T.variante === "pecas" ? 1.0 : 1.04,
      letterSpacing: `${T.espaco ?? -0.02}em`, color: cor, textAlign: esquerda ? "left" : "center", whiteSpace: "nowrap",
      WebkitTextStroke: T.variante === "contornado" ? `${T.larg}px ${T.contorno}` : undefined, paintOrder: "stroke fill",
      textShadow: T.variante === "contornado" ? T.sombra : T.brilho ? `0 0 34px ${tema.destaque}88` : undefined,
    }}>
      {linhas.map((l, li) => <div key={li}>{l.map((w, wi) => palavra(w, wi === l.length - 1))}</div>)}
    </div>
  );

  const entra = continua ? 1 : easeOut(prog(t, 0, 0.22));
  let conteudo = bloco;
  if (T.variante === "fita") {
    conteudo = <div style={{ display: "inline-block", background: T.fundo, padding: `${tam * 0.2}px ${tam * 0.5}px ${tam * 0.28}px`, boxShadow: T.sombra, transform: `rotate(-1.4deg) scaleX(${0.6 + 0.4 * entra})`, borderRadius: 4 }}>{bloco}</div>;
  } else if (T.variante === "faixa") {
    conteudo = <div style={{ display: "inline-block", background: T.fundo, padding: `${tam * 0.2}px ${tam * 0.8}px ${tam * 0.26}px`, clipPath: "polygon(28px 0, calc(100% - 28px) 0, 100% 50%, calc(100% - 28px) 100%, 28px 100%, 0 50%)", transform: `scaleX(${0.5 + 0.5 * entra})` }}>{bloco}</div>;
  } else if (T.variante === "etiqueta") {
    conteudo = <div style={{ display: "inline-block", background: T.fundo, padding: `${tam * 0.26}px ${tam * 0.6}px ${tam * 0.34}px`, borderRadius: T.raio, outline: `3px dashed ${T.pesponto}`, outlineOffset: -12, boxShadow: "0 8px 18px rgba(0,0,0,.2)", transform: `scale(${0.8 + 0.2 * entra})` }}>{bloco}</div>;
  } else if (T.variante === "ficha") {
    conteudo = (
      <div style={{ display: "inline-block" }}>
        <div style={{ fontFamily: T.mono, fontWeight: 500, fontSize: 30, letterSpacing: "0.16em", color: escuro ? "#ffffff" : tema.tinta, opacity: 0.6 * entra, marginBottom: 12 }}>
          FIG. {String(cena.i + 1).padStart(2, "0")} <span style={{ display: "inline-block", width: 70 * entra, height: 2, background: "currentColor", verticalAlign: "middle", marginLeft: 10 }} />
        </div>
        {bloco}
      </div>
    );
  } else if (T.variante === "cartaz") {
    conteudo = (
      <div>
        <div style={{ width: 96 * entra, height: 10, background: tema.tinta, marginBottom: 20 }} />
        {bloco}
      </div>
    );
  } else if (T.variante === "sublinhado") {
    conteudo = (
      <div style={{ display: "inline-block" }}>
        {bloco}
        <div style={{ height: 3, background: tema.destaque, marginTop: 14, width: `${entra * 100}%` }} />
      </div>
    );
  } else if (T.filete) {
    conteudo = (
      <div style={{ display: "inline-block" }}>
        {bloco}
        <div style={{ height: 2, margin: "18px auto 0", width: `${entra * 62}%`, background: `linear-gradient(90deg, transparent, ${tema.destaque}, transparent)` }} />
      </div>
    );
  }
  return (
    <div style={{ position: "absolute", left: esquerda ? 84 : 60, right: esquerda ? 160 : 60, top: ZONAS.tituloTopo, textAlign: esquerda ? "left" : "center", opacity: 1 - sai, transform: `translateY(${-sai * 30}px)` }}>
      {conteudo}
    </div>
  );
}

/** "2,4" → 2.4 · "300.000" → 300000 · "1/3" e "25–150" ficam como texto. Devolve { antes, n, casas, depois } ou null. */
export function lerNumero(valor) {
  const m = /^([^\d-]*)(-?\d[\d.,]*)(.*)$/.exec(String(valor ?? "").trim());
  if (!m || /\d\s*\/\s*\d/.test(valor)) return null;
  // faixa ("25–150", "10 a 20"): contar de zero só até o primeiro número mostraria "0–150"; fica como texto
  if (/^\s*(?:[–—-]|a\s|até\s|ou\s|e\s)\s*\d/.test(m[3])) return null;
  let bruto = m[2].replace(/[.,]$/, "");
  let casas = 0;
  if (/,\d+$/.test(bruto)) {
    casas = bruto.split(",")[1].length;
    bruto = bruto.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(bruto)) bruto = bruto.replace(/\./g, "");
  else if (/\.\d+$/.test(bruto)) casas = bruto.split(".")[1].length;
  const n = Number(bruto);
  return Number.isFinite(n) ? { antes: m[1], n, casas: Math.min(casas, 3), depois: m[3] } : null;
}

/** Número de destaque: conta de zero até o valor a partir de `at`, com unidade e um rótulo pequeno. */
export function Stat({ cena, t, tema, escuro }) {
  const st = cena.stat;
  const valor = String(st?.value ?? "").trim();
  if (!valor) return null;
  const S = tema.stat;
  const te = t - (st.at ?? 0);
  if (te < 0) return null;
  const pop = springAt(te, { freq: 2.6, damp: 0.5 });
  const num = lerNumero(valor);
  const conta = easeOut(prog(te, 0, 0.9));
  const mostrado = num ? `${num.antes}${(num.n * conta).toLocaleString("pt-BR", { minimumFractionDigits: num.casas, maximumFractionDigits: num.casas })}${num.depois}` : valor;
  const unidade = String(st.unit ?? "").trim();
  const rotulo = String(st.label ?? "").trim();
  const alta = S.rotulo?.caixa === "alta";
  const k = larguraMedia(S.fonte, S.peso, false) * (1 + (S.espaco ?? 0));
  const chars = String(num ? `${num.antes}${num.n.toLocaleString("pt-BR", { minimumFractionDigits: num.casas, maximumFractionDigits: num.casas })}${num.depois}` : valor).length + unidade.length * (S.unidade?.escala ?? 0.45) + (unidade ? 0.4 : 0);
  const tam = Math.round(clamp((S.fundo ? 720 : 860) / (chars * k), 60, S.tam * escalaDoStat(cena.title)));
  const esquerda = S.alinhar === "esquerda";
  const solto = !S.fundo;
  const corNum = solto && escuro && tema.fundo.tipo !== "escuro" && tema.fundo.tipo !== "galeria" && !S.contorno ? "#ffffff" : corDe(tema, S.cor, tema.tinta);
  const rot = rotulo ? (
    <div style={{
      display: "inline-block", fontFamily: S.rotulo.fonte, fontWeight: S.rotulo.peso, fontStyle: S.rotulo.italico ? "italic" : "normal", fontSize: S.rotulo.tam, letterSpacing: `${S.rotulo.espaco ?? 0}em`, lineHeight: 1.15,
      color: S.rotulo.fundo ? S.rotulo.cor : solto && escuro && tema.fundo.tipo !== "escuro" && tema.fundo.tipo !== "galeria" ? "#ffffff" : S.rotulo.cor, background: S.rotulo.fundo, borderRadius: S.rotulo.raio, padding: S.rotulo.fundo ? "6px 18px 9px" : 0,
      opacity: clamp((te - 0.25) * 5, 0, 1), marginTop: S.rotuloEmCima ? 0 : 6, marginBottom: S.rotuloEmCima ? 8 : 0,
    }}>{alta ? rotulo.toUpperCase() : rotulo}</div>
  ) : null;
  const topo = cena.zona?.statTopo ?? (cena.title ? ZONAS.maqueteTopo - 6 : ZONAS.maqueteTopoSemTitulo - 20);
  return (
    <div style={{ position: "absolute", left: esquerda ? 84 : 60, right: esquerda ? 160 : 60, top: topo, textAlign: esquerda ? "left" : "center" }}>
      <div style={{
        display: "inline-block", transform: `scale(${0.7 + 0.3 * pop})`, transformOrigin: esquerda ? "left top" : "center top", opacity: clamp(te * 8, 0, 1),
        background: S.fundo, border: S.borda, borderRadius: S.raio, boxShadow: S.fundo ? S.sombra : undefined, padding: S.fundo ? `${tam * 0.1}px ${tam * 0.3}px ${tam * 0.16}px` : 0,
        outline: S.pesponto ? `3px dashed ${S.pesponto}` : undefined, outlineOffset: S.pesponto ? -12 : undefined,
      }}>
        {S.rotuloEmCima && rot ? <div>{rot}</div> : null}
        {S.regua ? <div style={{ width: `${conta * 100}%`, minWidth: 40, height: 10, background: tema.tinta, marginBottom: 6 }} /> : null}
        <div style={{
          fontFamily: S.fonte, fontWeight: S.peso, fontStyle: S.italico ? "italic" : "normal", fontSize: tam, lineHeight: 0.92, letterSpacing: `${S.espaco ?? -0.03}em`, color: corNum, whiteSpace: "nowrap",
          fontVariantNumeric: "tabular-nums", WebkitTextStroke: S.contorno ? `${S.contorno.larg}px ${S.contorno.cor}` : undefined, paintOrder: "stroke fill",
          textShadow: S.brilho ? `0 0 46px ${corNum}99` : !S.fundo ? S.sombra : undefined,
        }}>
          {mostrado}
          {unidade ? <span style={{ fontSize: tam * (S.unidade?.escala ?? 0.45), marginLeft: tam * 0.06, letterSpacing: "0em", color: corDe(tema, S.unidade?.cor, corNum), fontStyle: S.unidade?.italico ? "italic" : undefined }}>{unidade}</span> : null}
        </div>
        {S.sublinhado || S.filete ? <div style={{ height: S.filete ? 2 : 3, width: `${conta * 100}%`, margin: S.filete ? "14px auto 6px" : "10px 0 4px", background: S.filete ? `linear-gradient(90deg, transparent, ${tema.destaque}, transparent)` : tema.destaque }} /> : null}
        {!S.rotuloEmCima && rot ? <div>{rot}</div> : null}
      </div>
    </div>
  );
}

/** Barra fina de progresso no topo: segura a atenção até o fim. */
export function Progresso({ tema, p }) {
  return <div style={{ position: "absolute", left: 0, top: 0, height: 8, width: `${clamp(p, 0, 1) * 100}%`, background: tema.destaque }} />;
}
