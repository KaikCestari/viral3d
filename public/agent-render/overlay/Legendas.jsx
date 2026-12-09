// Legenda da fala, sincronizada palavra por palavra, no jeito de cada estilo.
// Fica sempre na faixa de baixo (acima da interface do app), longe do título e das etiquetas.
import React, { useMemo } from "react";
import { clamp, prog, springAt } from "../lib/util.js";
import { ZONAS } from "../three/mundo.js";
import { larguraMedia } from "./Titulo.jsx";

/** Palavras que pedem a seguinte: um trecho ou uma linha não termina nelas. */
const FRACA = /^(e|ou|nem|mas|de|do|da|dos|das|o|a|os|as|um|uma|uns|umas|que|em|no|na|nos|nas|num|numa|ao|aos|à|às|com|sem|por|pelo|pela|pelos|pelas|para|pra|até|entre|sobre|como|quando|onde|porque|se|seu|sua|seus|suas|meu|minha|meus|minhas|nosso|nossa|nossos|nossas|esse|essa|esses|essas|este|esta|estes|estas|cada|mais|menos|muito|muitos|muitas|tão|não|poucos|poucas|alguns|algumas|vários|várias|todo|toda|todos|todas|outro|outra|outros|outras|nenhum|nenhuma|próximo|próxima|próximos|próximas|último|última|primeiro|primeira|quase|desse|dessa|deste|desta|nesse|nessa|neste|nesta|pro|pros|é|são|está|estão|foi|era|eram|será|seria|the|a|an|and|of|to|in|on|your|my)$/i;

/** Números por extenso: "vinte e cinco mil" é uma coisa só e não se parte entre trechos nem entre linhas. */
const NUMERAL = /^(zero|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|cem|cento|duzentos|duzentas|trezentos|trezentas|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos|mil|milhão|milhões|bilhão|bilhões|\d[\d.,]*)$/i;
const numeral = (w) => !!w && (NUMERAL.test(w) || /^(um|uma)$/i.test(w));
/** Cortar entre `fim` e `prox` parte um número por extenso ("vinte | e cinco", "vinte e | cinco", "cinco | mil")? */
function parteNumero(ant, fim, prox) {
  if (!prox) return false;
  if (NUMERAL.test(fim) && (/^e$/i.test(prox) || NUMERAL.test(prox))) return true;
  return /^e$/i.test(fim) && NUMERAL.test(ant ?? "") && numeral(prox);
}

/** Caracteres por linha no corpo cheio de cada variante (a legenda usa até duas linhas). */
const LINHA = { karaoke: 19, pecas: 18, frase: 24, caixa: 22 };

/**
 * Agrupa as palavras em trechos legíveis (uma ideia por vez, em até duas linhas): primeiro corta
 * nas frases (pontuação forte ou pausa longa), depois divide cada frase longa em pedaços de tamanho
 * parecido, preferindo cortar numa vírgula e nunca deixando uma palavra sozinha.
 */
export function agrupar(words, variante) {
  const porLinha = LINHA[variante] ?? LINHA.frase;
  // trechos curtos (3 a 5 palavras, uma linha e pouco), como nos vídeos que viralizam: a letra fica grande e
  // o olho lê de uma vez. Antes cabiam duas linhas cheias e a legenda virava parágrafo.
  const max = Math.round(porLinha * 1.3);
  const lista = (Array.isArray(words) ? words : []).filter((w) => w && Number.isFinite(w.start) && String(w.text ?? "").trim())
    .map((w) => ({ start: w.start, end: Number.isFinite(w.end) ? w.end : w.start + 0.3, texto: String(w.text).trim() }));
  // 1) frases
  const frases = [];
  let atual = [];
  lista.forEach((w, i) => {
    const ant = lista[i - 1];
    if (atual.length && ant && w.start - ant.end > 0.6) { frases.push(atual); atual = []; }
    atual.push(w);
    if (/[.!?;:…]["”»)]*$/.test(w.texto)) { frases.push(atual); atual = []; }
  });
  if (atual.length) frases.push(atual);
  // 2) frases longas em pedaços equilibrados (programação dinâmica sobre os pontos de corte)
  const grupos = [];
  for (const f of frases) {
    const total = f.reduce((a, w) => a + w.texto.length + 1, -1);
    if (total <= max) { grupos.push(f); continue; }
    const n = f.length;
    const alvo = total / Math.ceil(total / max);
    const larg = (a, b) => f.slice(a, b).reduce((s, w) => s + w.texto.length + 1, -1);
    const custo = new Array(n + 1).fill(Infinity), corte = new Array(n + 1).fill(0);
    custo[0] = 0;
    for (let b = 1; b <= n; b++) {
      for (let a = Math.max(0, b - 14); a < b; a++) {
        const L = larg(a, b);
        let c = custo[a] + ((L - alvo) / porLinha) ** 2 * 8 + Math.max(0, 14 - L) * 1.2; // trecho curto demais também não diz nada
        if (L > max) c += 400 + (L - max) * 20;
        if (b - a === 1 && n > 1) c += 60; // palavra sozinha não diz nada
        const fim = f[b - 1].texto;
        if (b < n && /,["”»)]*$/.test(fim)) c -= 5;
        if (b < n && /^\d[\d.,]*$/.test(fim)) c += 12; // o número fica com o que ele conta ("10 vezes")
        if (b < n && FRACA.test(fim)) c += 14; // não termina em artigo, preposição ou possessivo
        if (b < n && b >= 2 && /^(não|nem|nunca)$/i.test(f[b - 2].texto)) c += 16; // "não esquenta | a comida" leria como o contrário
        if (b < n && parteNumero(f[b - 2]?.texto, fim, f[b].texto)) c += 40; // "vinte e cinco" fica junto
        else if (b < n && NUMERAL.test(fim) && !/^\d/.test(fim)) c += 10; // o número por extenso fica com o que ele conta
        if (c < custo[b]) { custo[b] = c; corte[b] = a; }
      }
    }
    const pedacos = [];
    for (let b = n; b > 0; b = corte[b]) pedacos.unshift(f.slice(corte[b], b));
    grupos.push(...pedacos);
  }
  return grupos.map((g, i) => ({ palavras: g, ini: g[0].start - 0.08, fim: Math.min(grupos[i + 1] ? grupos[i + 1][0].start - 0.08 : Infinity, g[g.length - 1].end + 0.9) }));
}

/** Divide o trecho em até duas linhas de tamanho parecido. Devolve o índice da primeira palavra da 2ª linha (ou -1). */
export function quebraDeLinha(textos, porLinha) {
  const total = textos.join(" ").length;
  if (total <= porLinha * 1.2 || textos.length < 2) return -1; // um pouco além cabe numa linha com a letra menor
  let melhor = -1, dif = Infinity;
  for (let i = 1; i < textos.length; i++) {
    const a = textos.slice(0, i).join(" ").length, b = textos.slice(i).join(" ").length;
    const fim = textos[i - 1];
    const d = Math.abs(a - b) + (a > b ? 0.5 : 0) + (FRACA.test(fim) ? 10 : 0) + (parteNumero(textos[i - 2], fim, textos[i]) ? 20 : 0) - (/,["”»)]*$/.test(fim) ? 6 : 0); // empate: a de baixo fica mais longa; a vírgula é um bom lugar
    if (d < dif) { dif = d; melhor = i; }
  }
  return melhor;
}

const limpar = (s) => s.replace(/[.,;:]+$/, "");
/** Quanto a legenda pode crescer além do corpo do estilo, agora que os trechos são curtos. */
const ESCALA = 1.18;

export function Legendas({ words, tempo, tema, escuro }) {
  const L = tema.legenda;
  const grupos = useMemo(() => agrupar(words, L.variante), [words, L.variante]);
  const g = grupos.find((x) => tempo >= x.ini && tempo < x.fim);
  if (!g) return null;
  const textos = g.palavras.map((w) => (L.variante === "frase" || L.variante === "caixa" ? w.texto : limpar(w.texto)));
  // até duas linhas equilibradas (decididas com a pontuação original, que mostra onde a frase respira); o corpo sai da linha mais longa
  const quebra = quebraDeLinha(g.palavras.map((w) => w.texto), LINHA[L.variante] ?? LINHA.frase);
  const linhas = quebra < 0 ? [[0, textos.length]] : [[0, quebra], [quebra, textos.length]];
  const k = larguraMedia(L.fonte, L.peso, L.caixa === "alta") * (1 + Math.max(0, L.espaco ?? 0));
  const tam = Math.round(Math.min(...linhas.map(([a, b]) => {
    const chars = textos.slice(a, b).join(" ").length;
    const extra = L.variante === "pecas" ? (b - a) * 44 : L.variante === "caixa" ? 100 : 0;
    return clamp((880 - extra) / (chars * k), 44, Math.round(L.tam * ESCALA));
  })));
  const entra = springAt(tempo - g.ini, { freq: 3, damp: 0.7 });
  let ativa = -1;
  g.palavras.forEach((w, i) => { if (w.start <= tempo + 0.02) ativa = i; });
  const esquerda = L.alinhar === "esquerda";
  const corBase = escuro && !L.contorno && L.variante === "frase" && tema.fundo.tipo !== "escuro" && tema.fundo.tipo !== "galeria" ? "#ffffff" : L.cor;
  const corAtiva = L.ativa?.cor === "destaque" ? tema.destaque : L.ativa?.cor;
  const fundoAtivo = L.ativa?.fundo === "destaque" ? tema.destaque : L.ativa?.fundo;

  const palavras = textos.map((texto, i) => {
    const w = g.palavras[i];
    const dita = i <= ativa;
    const naVez = i === ativa;
    const bate = springAt(tempo - w.start, { freq: 3.4, damp: 0.5 });
    const fimDaLinha = i === textos.length - 1 || i === quebra - 1;
    const estilo = { display: "inline-block", marginRight: fimDaLinha ? 0 : tam * (L.variante === "karaoke" ? 0.34 : 0.26), whiteSpace: "pre" };
    if (L.variante === "pecas") {
      // as peças entram uma a uma, na palavra dita (o lugar de cada uma já fica reservado: a frase não pula).
      // Antes as ainda não ditas apareciam apagadas, e no verde do Mundo 3D viravam caixas fantasmas ilegíveis.
      if (!dita) return <span key={i} style={{ ...estilo, padding: `${tam * 0.1}px ${tam * 0.3}px ${tam * 0.16}px`, marginRight: fimDaLinha ? 0 : 10, marginBottom: 10, visibility: "hidden" }}>{texto}</span>;
      Object.assign(estilo, {
        background: naVez ? fundoAtivo : L.fundo, color: naVez ? corAtiva : L.cor, padding: `${tam * 0.1}px ${tam * 0.3}px ${tam * 0.16}px`, borderRadius: L.raio, boxShadow: L.sombra, marginRight: fimDaLinha ? 0 : 10, marginBottom: 10,
        transform: `scale(${0.85 + 0.15 * bate}) rotate(${(i % 2 ? 2 : -2.4) * (1.2 - 0.2 * bate)}deg)`,
      });
    } else if (L.variante === "karaoke") {
      Object.assign(estilo, { color: naVez ? corAtiva : undefined, transform: naVez ? `scale(${1 + 0.07 * (2 - bate) * Math.min(1, bate)}) rotate(-1.5deg)` : undefined });
    } else {
      Object.assign(estilo, {
        opacity: dita ? 1 : L.apagada ?? 0.35,
        color: naVez && corAtiva ? corAtiva : undefined,
        fontWeight: naVez && L.ativa?.peso ? L.ativa.peso : undefined,
        fontStyle: naVez && L.ativa?.italico ? "italic" : undefined,
        background: naVez && fundoAtivo ? fundoAtivo : undefined,
        borderRadius: naVez && fundoAtivo ? L.ativa.raio ?? 8 : undefined,
        padding: fundoAtivo ? `0 ${tam * 0.2}px ${tam * 0.06}px` : undefined,
        marginRight: fimDaLinha ? 0 : fundoAtivo ? tam * 0.02 : tam * 0.26,
        boxShadow: naVez && L.ativa?.sublinhado ? `inset 0 -${Math.max(3, tam * 0.07)}px 0 ${L.ativa.sublinhado === "destaque" ? tema.destaque : L.ativa.sublinhado}` : undefined,
      });
    }
    return <span key={i} style={estilo}>{texto}</span>;
  });

  const tipografia = {
    fontFamily: L.fonte, fontWeight: L.peso, fontStyle: L.italico ? "italic" : "normal", fontSize: tam, lineHeight: L.variante === "pecas" ? 1.0 : 1.1, letterSpacing: `${L.espaco ?? -0.01}em`, color: corBase,
    textTransform: L.caixa === "alta" ? "uppercase" : "none", whiteSpace: "nowrap",
    WebkitTextStroke: L.contorno ? `${L.contorno.larg}px ${L.contorno.cor}` : undefined, paintOrder: "stroke fill",
    textShadow: L.sombra && L.variante !== "pecas" ? L.sombra : L.halo && !escuro ? `0 0 14px ${L.halo}, 0 0 5px ${L.halo}, 0 0 2px ${L.halo}` : undefined,
  };
  return (
    <div style={{ position: "absolute", left: esquerda ? 84 : 40, right: esquerda ? 170 : 40, top: ZONAS.legendaCentro, textAlign: esquerda ? "left" : "center", transform: "translateY(-50%)" }}>
      {L.traco ? <div style={{ width: 54, height: 6, background: escuro ? "#ffffff" : tema.tinta, marginBottom: 16, transform: `scaleX(${clamp(entra, 0, 1)})`, transformOrigin: "left" }} /> : null}
      {L.regua ? (
        <div style={{ width: 96, height: 2, background: tema.tinta, margin: "0 auto 18px", position: "relative", opacity: 0.9 }}>
          <span style={{ position: "absolute", left: -3, top: -3, width: 8, height: 8, borderRadius: 8, background: tema.tinta }} />
          <span style={{ position: "absolute", right: -3, top: -3, width: 8, height: 8, borderRadius: 8, background: tema.tinta }} />
        </div>
      ) : null}
      <div style={{ display: "inline-block", ...tipografia, ...(L.variante === "caixa" ? L.caixaCss : null), transform: `${L.variante === "caixa" && L.caixaCss?.transform ? `${L.caixaCss.transform} ` : ""}scale(${0.92 + 0.08 * clamp(entra, 0, 1.1)})`, opacity: prog(tempo - g.ini, 0, 0.08) }}>
        {linhas.map(([a, b]) => <div key={a}>{palavras.slice(a, b)}</div>)}
      </div>
    </div>
  );
}
