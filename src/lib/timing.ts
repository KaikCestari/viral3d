/*
 * Tempo real de cada cena do roteiro, medido na narração gravada.
 * O roteiro só tem uma estimativa ("0:08"); o Whisper marcou o segundo de cada palavra falada.
 * Aqui as duas coisas se encontram, para a direção de cena cortar junto com a fala.
 * Sem dependências: roda no servidor e em testes soltos.
 */

export type TimedWord = { start: number; end: number; text: string };
export type SceneTiming = {
  /** segundo em que a fala da cena começa (a primeira é sempre 0) */
  start: number;
  /** segundo em que a cena seguinte começa (a última vai até o fim da narração) */
  end: number;
  /** palavras ditas na cena, com o segundo em que cada uma começa */
  words: TimedWord[];
};

/** Compara palavras sem ligar para acento, caixa ou pontuação. */
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

/** O Whisper às vezes erra uma letra ("Filhoite"): palavras longas batem pelo começo. */
const same = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4));

const tokens = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Acha onde cada cena começa na lista de palavras do Whisper.
 * Primeiro estima pela proporção de palavras (o Whisper pode juntar ou separar algumas);
 * depois procura ali perto as duas primeiras palavras da cena, para acertar o corte.
 */
export function sceneTimings(scenes: { narration: string }[], words: TimedWord[], duration: number): SceneTiming[] {
  const total = Math.max(0, duration);
  if (!scenes.length) return [];
  const counts = scenes.map((s) => Math.max(1, tokens(s.narration).length));
  const sum = counts.reduce((a, b) => a + b, 0);

  // sem legendas: divide o tempo pela quantidade de palavras de cada cena
  if (!words.length) {
    let acc = 0;
    return scenes.map((_, i) => {
      const start = (acc / sum) * total;
      acc += counts[i];
      return { start: round(start), end: round((acc / sum) * total), words: [] };
    });
  }

  const heard = words.map((w) => norm(w.text));
  const reach = Math.max(3, Math.round(words.length * 0.06));
  const starts: number[] = [];
  let acc = 0;
  for (let i = 0; i < scenes.length; i++) {
    const guess = Math.round((acc / sum) * words.length);
    acc += counts[i];
    if (i === 0) {
      starts.push(0);
      continue;
    }
    const min = starts[i - 1] + 1;
    const [first, second] = tokens(scenes[i].narration).map(norm).filter(Boolean);
    let best = -1;
    let bestScore = 0.4; // abaixo disso, a estimativa pela proporção é mais confiável
    for (let j = Math.max(min, guess - reach); j <= Math.min(words.length - 1, guess + reach); j++) {
      let score = -Math.abs(j - guess) / reach;
      // a fala de uma cena começa depois de um ponto final ou de uma pausa
      if (/[.!?…]["”')]?$/.test(words[j - 1].text) || words[j].start - words[j - 1].end >= 0.4) score += 1.5;
      // palavra curta sozinha ("o", "e") aparece em todo lugar: vale pouco
      if (first && same(heard[j], first)) score += first.length >= 4 ? 1.2 : 0.5;
      if (second && j + 1 < words.length && same(heard[j + 1], second)) score += 0.8;
      if (score > bestScore) {
        best = j;
        bestScore = score;
      }
    }
    starts.push(Math.min(words.length - 1, Math.max(min, best >= 0 ? best : guess)));
  }

  return scenes.map((_, i) => {
    const from = starts[i];
    const to = i < scenes.length - 1 ? starts[i + 1] : words.length;
    const start = i === 0 ? 0 : words[from].start;
    const end = i < scenes.length - 1 ? words[Math.min(to, words.length - 1)].start : Math.max(total, words[words.length - 1].end);
    return { start: round(start), end: round(Math.max(end, start)), words: words.slice(from, Math.max(from, to)) };
  });
}

/** Formato enxuto para o prompt: "0.30 O · 0.48 céu · 0.76 devia". */
export const compactWords = (words: TimedWord[]) => words.map((w) => `${w.start.toFixed(2)} ${w.text}`).join(" · ");

/** Divide um intervalo entre palavras, dando mais tempo às mais compridas. */
function spread(texts: string[], from: number, to: number): TimedWord[] {
  const weights = texts.map((t) => Math.max(1, norm(t).length));
  const sum = weights.reduce((a, b) => a + b, 0);
  const span = Math.max(0, to - from);
  let acc = 0;
  return texts.map((text, i) => {
    const start = from + (acc / sum) * span;
    acc += weights[i];
    return { start, end: from + (acc / sum) * span, text };
  });
}

/** Casa as palavras do roteiro de uma cena com as que o Whisper ouviu nela e herda os tempos. */
function alignScene(script: string[], heard: TimedWord[], from: number, to: number): TimedWord[] {
  if (!script.length) return [];
  if (!heard.length) return spread(script, from, to);
  const a = script.map(norm);
  const b = heard.map((w) => norm(w.text));
  // maior subsequência em comum (as cenas são curtas: a tabela é pequena)
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = same(a[i], b[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: TimedWord[] = [];
  let i = 0;
  let j = 0;
  // trecho sem par dos dois lados ("Com fome" × "Confome", "vinte e cinco" × "25"): reparte o tempo do que foi ouvido
  const flush = (si: number, hj: number) => {
    if (si === i) return;
    const start = hj > j ? heard[j].start : j > 0 ? heard[j - 1].end : heard[0].start;
    const end = hj > j ? heard[hj - 1].end : hj < heard.length ? Math.max(start, heard[hj].start) : start;
    out.push(...spread(script.slice(i, si), start, end));
  };
  let si = 0;
  let hj = 0;
  while (si < a.length && hj < b.length) {
    if (same(a[si], b[hj])) {
      flush(si, hj);
      out.push({ start: heard[hj].start, end: heard[hj].end, text: script[si] });
      si++;
      hj++;
      i = si;
      j = hj;
    } else if (lcs[si + 1][hj] >= lcs[si][hj + 1]) si++;
    else hj++;
  }
  flush(a.length, b.length);
  return out;
}

/**
 * Legendas com o texto exato do roteiro e o tempo medido na gravação.
 * O Whisper acerta o tempo, mas erra palavras ("arqueiris", "morrona"); o roteiro é o que foi dito de fato.
 * `lines` são as falas na ordem em que foram gravadas (uma por cena).
 */
export function alignWords(lines: string[], heard: TimedWord[], duration: number): TimedWord[] {
  const timings = sceneTimings(lines.map((narration) => ({ narration })), heard, duration);
  const out: TimedWord[] = [];
  timings.forEach((t, i) => {
    // sinal solto ("—") não é palavra: fica de fora da legenda
    const script = tokens(lines[i]).filter((w) => norm(w));
    out.push(...alignScene(script, t.words, t.words[0]?.start ?? t.start, t.end));
  });
  let last = 0;
  for (const w of out) {
    w.start = round(Math.max(last, w.start));
    w.end = round(Math.max(w.start, w.end));
    last = w.start;
  }
  return out;
}
