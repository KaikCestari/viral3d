// Kit para escrever props à mão. Só dados e matemática simples: nada de three/react aqui,
// porque o servidor também lê o catálogo (nomes, descrições e tamanho de cada prop).
//
// UMA PEÇA é um objeto { shape, p, s, r, color, ...extras }:
//   shape  forma (lista em ../vocab.js SHAPES, mais as formas só da biblioteca: torno, extrusao, tubo)
//   p      [x, y, z] do CENTRO da peça.  +x = direita, +y = cima, +z = frente (para a câmera)
//   s      [largura, altura, profundidade] totais (um número só vale para os três)
//   r      [rx, ry, rz] em graus (aplicados na ordem z, depois y, depois x)
//   color  "#rrggbb", ou "$" = cor principal do objeto (a IA pode trocar), "$-" = principal mais escura, "$+" = mais clara
//          ("$~" e "$^" = só um pouco mais escura / mais clara, para variações sutis)
// Extras opcionais:
//   m      material: "luz" (acende, não recebe sombra), "vidro" (translúcido). Sem `m` = material do estilo.
//   seg    número de lados de cilindro/cone (3 = prisma triangular, 6 = hexágono...)
//   taper  cilindro: raio do topo em relação à base (0.5 = tronco de cone)
//   tubo   anel: espessura radial (padrão = a altura s[1])
//   pts    torno: perfil [[raio, y], ...] com raio 0..0.5 e y -0.5..0.5 (gira em torno de y)
//          extrusao: contorno [[x, y], ...] dentro de -0.5..0.5 (ganha a profundidade s[2])
//          tubo: caminho [[x, y, z], ...] em unidades do modelo; s[0] é o diâmetro
//
// O modelo pode ser escrito em qualquer escala: na hora de desenhar ele é encaixado numa caixa
// de lado 1 (a maior dimensão vira 1), com a base no chão (y = 0) e centrado em x e z.
// Veículos apontam para +x; personagens e rostos olham para +z.

const vec3 = (v, d) => (Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0] : typeof v === "number" ? [v, v, v] : d);

const peca = (shape) => (p, s, color, extra) => ({ ...(extra || {}), shape, p: vec3(p, [0, 0, 0]), s: vec3(s, [1, 1, 1]), r: vec3(extra?.r, [0, 0, 0]), color: color ?? "$" });

export const caixa = peca("caixa");
export const esfera = peca("esfera");
export const cilindro = peca("cilindro");
export const cone = peca("cone");
export const piramide = peca("piramide");
export const anel = peca("anel");
export const capsula = peca("capsula");
export const cupula = peca("cupula");
export const rampa = peca("rampa");
export const prisma = peca("prisma");
export const pedra = peca("pedra");
/** Sólido de revolução: `pts` é o perfil [[raio, y], ...] */
export const torno = (p, s, color, pts, extra) => peca("torno")(p, s, color, { ...extra, pts });
/** Contorno 2D [[x, y], ...] com espessura s[2] */
export const extrusao = (p, s, color, pts, extra) => peca("extrusao")(p, s, color, { ...extra, pts });
/** Tubo passando pelos pontos [[x, y, z], ...] */
export const tubo = (pts, diametro, color, extra) => peca("tubo")([0, 0, 0], [diametro, diametro, diametro], color, { ...extra, pts });

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** Rotação `r` que faz o eixo +y da peça (ponta do cone, eixo do cilindro/anel) apontar para a direção d. */
export function apontar(d) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const x = d[0] / l, y = d[1] / l, z = d[2] / l;
  const g = -Math.asin(Math.max(-1, Math.min(1, x)));
  return [Math.atan2(z, y) * DEG, 0, g * DEG];
}
/** Rotação `r` que faz a frente +z da peça olhar para a direção d (manchas e janelas sobre uma esfera). */
export function olhar(d) {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const x = d[0] / l, y = d[1] / l, z = d[2] / l;
  return [Math.atan2(-y, z) * DEG, Math.asin(Math.max(-1, Math.min(1, x))) * DEG, 0];
}
/** Copia a peça girada em torno do eixo y do modelo (aletas, pernas, rodas em volta). */
export function girarY(part, graus) {
  const c = Math.cos(graus * RAD), s = Math.sin(graus * RAD);
  const [x, y, z] = part.p;
  return { ...part, p: [x * c + z * s, y, -x * s + z * c], r: [part.r[0], part.r[1] + graus, part.r[2]] };
}
/** Copia a peça espelhada no plano z = 0 (lado esquerdo/direito de um veículo). */
export function espelharZ(part) {
  return { ...part, p: [part.p[0], part.p[1], -part.p[2]], r: [-part.r[0], -part.r[1], part.r[2]] };
}
/** n cópias em círculo: fn(cos, sin, ângulo em graus, índice) devolve a peça. */
export function emCirculo(n, fn, fase = 0) {
  return Array.from({ length: n }, (_, i) => {
    const a = fase + (i * 360) / n;
    return fn(Math.cos(a * RAD), Math.sin(a * RAD), a, i);
  });
}

/* ------------------------------------------------------------ medidas */
/** Gira o vetor v pela rotação r (graus, mesma convenção das peças). */
export function rodar(v, r) {
  let [x, y, z] = v;
  const cz = Math.cos(r[2] * RAD), sz = Math.sin(r[2] * RAD);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  const cy = Math.cos(r[1] * RAD), sy = Math.sin(r[1] * RAD);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cx = Math.cos(r[0] * RAD), sx = Math.sin(r[0] * RAD);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  return [x, y, z];
}

/** Caixa que envolve uma lista de peças: { min, max } */
export function bounds(parts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const add = (v) => {
    for (let k = 0; k < 3; k++) {
      if (v[k] < min[k]) min[k] = v[k];
      if (v[k] > max[k]) max[k] = v[k];
    }
  };
  for (const part of Array.isArray(parts) ? parts : []) {
    if (!part) continue;
    const p = vec3(part.p, [0, 0, 0]), s = vec3(part.s, [0.3, 0.3, 0.3]), r = vec3(part.r, [0, 0, 0]);
    if (part.shape === "tubo" && Array.isArray(part.pts)) {
      const h = Math.abs(s[0]) / 2;
      for (const q of part.pts) {
        const v = vec3(q, [0, 0, 0]);
        add([v[0] - h, v[1] - h, v[2] - h]);
        add([v[0] + h, v[1] + h, v[2] + h]);
      }
      continue;
    }
    for (let i = 0; i < 8; i++) {
      const c = rodar([((i & 1) - 0.5) * s[0], (((i >> 1) & 1) - 0.5) * s[1], (((i >> 2) & 1) - 0.5) * s[2]], r);
      add([p[0] + c[0], p[1] + c[1], p[2] + c[2]]);
    }
  }
  if (!Number.isFinite(min[0])) return { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] };
  return { min, max };
}

/**
 * Encaixe do modelo na caixa unitária: multiplique por `k` depois de somar `o`.
 * `dims` são as medidas finais [largura, altura, profundidade] (a maior vale 1).
 */
export function fit(parts) {
  const { min, max } = bounds(parts);
  const size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const big = Math.max(size[0], size[1], size[2], 1e-4);
  const k = 1 / big;
  return {
    k,
    o: [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2],
    dims: [size[0] * k, size[1] * k, size[2] * k],
  };
}
