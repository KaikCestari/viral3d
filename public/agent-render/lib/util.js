// Utilidades puras (sem dependências): usadas pelo renderizador e pelo servidor (normalização).

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const num = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
export const sat = (v) => clamp(v, 0, 1);

/** Progresso 0..1 de `v` entre `a` e `b`. */
export const prog = (v, a, b) => (b === a ? (v >= b ? 1 : 0) : sat((v - a) / (b - a)));

export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t) => t * t * t;
export const easeOutBack = (t, k = 1.70158) => 1 + (k + 1) * Math.pow(t - 1, 3) + k * Math.pow(t - 1, 2);
export const smooth = (t) => t * t * (3 - 2 * t);

/**
 * Mola amortecida analítica: 0 → 1 a partir de t = 0 (segundos), com leve passagem do ponto.
 * Função pura do tempo, igual em qualquer quadro (o Remotion desenha os quadros fora de ordem).
 */
export function springAt(t, { freq = 3.2, damp = 0.55 } = {}) {
  if (t <= 0) return 0;
  const w = freq * Math.PI * 2;
  if (damp >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - damp * damp);
  const v = 1 - Math.exp(-damp * w * t) * (Math.cos(wd * t) + ((damp * w) / wd) * Math.sin(wd * t));
  return t > 2.5 ? 1 : v;
}

/** Número pseudoaleatório 0..1 estável para uma semente (texto ou número) e um índice. */
export function rnd(seed, i = 0) {
  let h = 2166136261 >>> 0;
  const s = String(seed) + "|" + i;
  for (let k = 0; k < s.length; k++) {
    h ^= s.charCodeAt(k);
    h = Math.imul(h, 16777619);
  }
  h += h << 13; h ^= h >>> 7; h += h << 3; h ^= h >>> 17; h += h << 5;
  return ((h >>> 0) % 1000003) / 1000003;
}

/* ------------------------------------------------------------ cores */
const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const isHex = (c) => typeof c === "string" && HEX.test(c.trim());

/** "#abc" ou "#aabbcc" → "#aabbcc" (minúsculo); qualquer outra coisa → "" */
export function cleanHex(c) {
  if (!isHex(c)) return "";
  let h = c.trim().replace("#", "").toLowerCase();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return "#" + h;
}

export function rgb(hex) {
  const h = cleanHex(hex) || "#888888";
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function toHex([r, g, b]) {
  const c = (v) => Math.round(sat(v) * 255).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}
export function mix(a, b, t) {
  const x = rgb(a), y = rgb(b);
  return toHex([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]);
}
export const luma = (hex) => {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};
export function hsl(hex) {
  const [r, g, b] = rgb(hex);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
export function fromHsl([h, s, l]) {
  h = ((h % 1) + 1) % 1; s = sat(s); l = sat(l);
  if (s === 0) return toHex([l, l, l]);
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => {
    t = ((t % 1) + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  return toHex([f(h + 1 / 3), f(h), f(h - 1 / 3)]);
}
/** Ajusta saturação (multiplica) e luminosidade (soma) de uma cor. */
export function tune(hex, sMul = 1, lAdd = 0) {
  const [h, s, l] = hsl(hex);
  return fromHsl([h, s * sMul, l + lAdd]);
}
export const lighten = (hex, a) => mix(hex, "#ffffff", a);
export const darken = (hex, a) => mix(hex, "#000000", a);
export function rgba(hex, a) {
  const [r, g, b] = rgb(hex);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
}

/* ------------------------------------------------------------ texto */
/** minúsculas, sem acento, só letras/números e hífen (de no máximo 400 caracteres de entrada) */
export function slug(s) {
  return String(s ?? "").slice(0, 400)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
/** Tem cara de emoji? (pictograma, não letra) */
export function hasEmoji(s) {
  return /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u.test(String(s ?? ""));
}
/**
 * Primeiro emoji completo do texto (com modificadores e junções), ou "". Olha só o começo do texto e no máximo
 * 10 junções: um "emoji" de milhares de caracteres (saída estranha da IA) não passa adiante.
 */
export function firstEmoji(s) {
  const m = /(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}])(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}]|[\u{1F1E6}-\u{1F1FF}]){0,10}/u.exec(String(s ?? "").slice(0, 200));
  return m ? m[0] : "";
}
export function words(s, max) {
  const w = String(s ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return (max ? w.slice(0, max) : w).join(" ");
}

/* ------------------------------------------------------------ vetores e listas */
/** Lista de 3 números a partir de qualquer coisa (número solto vale para os três). */
export function v3(v, d = [0, 0, 0]) {
  if (typeof v === "number" && Number.isFinite(v)) return [v, v, v];
  if (!Array.isArray(v)) return [d[0], d[1], d[2]];
  return [num(v[0], d[0]), num(v[1], d[1]), num(v[2], d[2])];
}
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const RAD = Math.PI / 180;
/** Interpola ângulos em graus pelo caminho mais curto. */
export function lerpAng(a, b, t) {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * t;
}
