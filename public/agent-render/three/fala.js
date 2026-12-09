// Quanto a boca está aberta num instante, a partir dos tempos de cada palavra da narração.
// Sem análise de áudio: cada palavra abre e fecha a boca uma vez por sílaba (estimada pelo tamanho),
// e entre as palavras a boca fecha. Função pura do tempo, como tudo o que o Remotion desenha.

/** Lista de palavras pronta para consulta: ordenada e sempre com fim. */
export function prepararFalas(words) {
  const l = (Array.isArray(words) ? words : [])
    .filter((w) => w && Number.isFinite(w.start) && typeof w.text === "string")
    .map((w) => ({ start: w.start, end: Number.isFinite(w.end) && w.end > w.start ? w.end : w.start + 0.3, text: w.text }))
    .sort((a, b) => a.start - b.start);
  return l.map((w) => ({ ...w, silabas: Math.max(1, Math.round(w.text.replace(/[^\p{L}]/gu, "").length / 2.6)) }));
}

/** Abertura da boca (0 fechada .. 1 bem aberta) no instante T (segundos do vídeo). */
export function aberturaEm(falas, T) {
  let lo = 0, hi = falas.length - 1, w = null;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const x = falas[m];
    if (T < x.start) hi = m - 1;
    else if (T >= x.end) lo = m + 1;
    else { w = x; break; }
  }
  if (!w) return 0;
  const u = (T - w.start) / (w.end - w.start);
  const borda = Math.min(1, u * 5, (1 - u) * 5);
  const silaba = Math.abs(Math.sin(u * w.silabas * Math.PI));
  return Math.min(1, (0.25 + 0.75 * silaba) * borda);
}
