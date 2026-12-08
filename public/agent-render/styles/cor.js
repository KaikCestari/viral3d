// Cor: a IA diz a intenção ("o céu é azul", "#3b82f6") e cada estilo traduz para a própria paleta.
// O matiz é sempre preservado: um vídeo sobre o céu azul fica azul em qualquer estilo.
// Só matemática de cor: nada de three/react aqui.
import { clamp, cleanHex, darken, fromHsl, hsl, lighten, luma, mix } from "../lib/util.js";

/** Token de cor de uma peça → [cor, veio da cor principal do objeto?] */
export function resolver(token, main) {
  const t = String(token ?? "$").trim();
  if (t === "" || t === "$") return [main, true];
  if (t === "$-") return [darken(main, 0.2), true];
  if (t === "$+") return [lighten(main, 0.24), true];
  if (t === "$~") return [darken(main, 0.07), true];
  if (t === "$^") return [lighten(main, 0.09), true];
  const h = cleanHex(t);
  return h ? [h, false] : [main, true];
}

/**
 * Cor final de uma peça no estilo.
 *   obj     { main, explicit, custom }: cor principal do objeto, se a IA a escolheu, e se as peças vieram da IA
 *   classe  "base" | "luz" | "vidro"
 *   rel     volume da peça em relação à maior do modelo (0..1)
 */
export function pintar(tema, token, obj, classe = "base", rel = 1) {
  const main = cleanHex(obj?.main) || tema.neutro;
  const [hex, doPrincipal] = resolver(token, main);
  const explicito = doPrincipal ? !!obj?.explicit : !!obj?.custom;
  try {
    return cleanHex(tema.pintar(hex, { explicito, classe, rel, doPrincipal })) || hex;
  } catch {
    return hex;
  }
}

/** Cor do traço (contorno e vincos) de um objeto. */
export function corLinha(tema, obj) {
  if (!tema.contorno) return null;
  if (tema.mono && obj?.explicit && cleanHex(obj.main)) return tema.vivo(cleanHex(obj.main));
  return tema.contorno.cor;
}

/** Cor de um efeito ou destaque: a pedida pela IA (no tom do estilo) ou a cor de apoio do estilo. */
export function corDeApoio(tema, pedida, i = 0) {
  const h = cleanHex(pedida);
  if (h) return tema.vivo(h);
  return tema.apoio[i % tema.apoio.length];
}

/* ------------------------------------------------------------ fábricas de tradução */

/** Ajusta saturação e luminosidade mantendo o matiz. */
export function tom(hex, { sat = 1, luz = [0, 1], satMax = 1, satMin = 0 } = {}) {
  const [h, s, l] = hsl(hex);
  return fromHsl([h, clamp(s * sat, satMin, satMax), clamp(l, luz[0], luz[1])]);
}

/** Estilo de cor cheia: mantém o matiz, ajusta saturação/luminosidade e puxa de leve para uma cor da casa. */
export function cheio({ sat = 1, luz = [0.18, 0.92], satMax = 1, puxar = null, luzGanho = 0 } = {}) {
  return (hex, ctx) => {
    let c = tom(hex, { sat, luz, satMax });
    if (puxar) c = mix(c, puxar[0], puxar[1]);
    if (luzGanho) c = lighten(c, luzGanho);
    if (ctx?.classe === "luz") c = lighten(tom(hex, { sat: 1.05, luz: [0.5, 0.92] }), 0.12);
    return c;
  };
}

/** Cor "viva" de um estilo: matiz preservado, saturação e luminosidade da casa. */
export function vivo({ s = 0.9, l = 0.55, neutro = null } = {}) {
  return (hex) => {
    const [h, sat, lum] = hsl(hex);
    // cinzas, brancos e pretos não têm matiz: viram o neutro do estilo (ou continuam cinza)
    if (sat < 0.12) return neutro ?? fromHsl([h, 0, clamp(lum, 0.25, 0.9)]);
    return fromHsl([h, s, l]);
  };
}

/** Chapado de uma tinta só (cartaz, silhueta): corpo na tinta, detalhe claro no papel, cor só para o que a IA coloriu. */
export function chapado({ tinta, papel, vivoFn }) {
  return (hex, ctx) => {
    if (ctx?.explicito) return vivoFn(hex);
    if (!ctx?.doPrincipal && ctx?.rel < 0.25 && luma(hex) > 0.62) return papel;
    return tinta;
  };
}

/** Desenho a traço: o preenchimento é o fundo; a cor aparece no traço (e num leve tom por dentro). */
export function traco({ fundo, tinge = 0.16, cinza = null, vivoFn }) {
  return (hex, ctx) => {
    if (ctx?.explicito) return mix(fundo, vivoFn(hex), tinge);
    if (cinza && !ctx?.doPrincipal && ctx?.rel < 0.5 && luma(hex) < 0.5) return cinza;
    return fundo;
  };
}

/** Metal (museu): tudo em tons de bronze conforme o claro/escuro original; cor pedida vira metal colorido. */
export function metal({ claro, medio, escuro, vivoFn }) {
  return (hex, ctx) => {
    if (ctx?.explicito) return vivoFn(hex);
    const l = luma(hex);
    return l > 0.75 ? claro : l < 0.3 ? escuro : medio;
  };
}

/** Vidro (cristal): tudo no tom do vidro; cor pedida corre por dentro. */
export function vidro({ base, vivoFn }) {
  return (hex, ctx) => (ctx?.explicito ? vivoFn(hex) : luma(hex) < 0.3 ? darken(base, 0.35) : base);
}
