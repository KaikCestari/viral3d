// Peças do personagem 3D (kind "personagem"). Só dados: o servidor também lê as medidas daqui.
// O boneco tem 1 de altura, os pés no chão (y = 0) e olha para +z. Cada membro é uma lista de peças
// escrita em volta da sua junta (o ombro, o quadril, o pescoço): é ela que gira quando o boneco se mexe.
import { anel, caixa, capsula, cilindro, cone, cupula, esfera } from "../props/pecas.js";

/** Caixa que o boneco ocupa (largura com os braços, altura, profundidade). */
export const DIMS_PERSONAGEM = [0.48, 1, 0.34];

/** Onde fica cada junta, em relação aos pés (quadril) e ao quadril (o resto). */
export const JUNTAS = {
  quadril: [0, 0.34, 0],
  pescoco: [0, 0.3, 0],
  ombroE: [-0.163, 0.25, 0],
  ombroD: [0.163, 0.25, 0],
  pernaE: [-0.075, 0, 0],
  pernaD: [0.075, 0, 0],
};

/** Centro do rosto em relação ao pescoço: os olhos e a boca são desenhados por cima (three/Boneco.jsx). */
export const ROSTO = { olhos: [0.072, 0.19, 0.163], boca: [0, 0.105, 0.17], visor: false };

const SAPATO = "#2b2b30";

function cabeca(c) {
  const [penteado, corCabelo] = c.cabelo;
  const robo = c.extra === "visor";
  const p = robo
    ? [caixa([0, 0.16, 0], [0.36, 0.3, 0.3], c.pele), caixa([0, 0.17, 0.152], [0.29, 0.11, 0.012], "#111827")]
    : [esfera([0, 0.17, 0], [0.36, 0.34, 0.33], c.pele), esfera([0, 0.16, 0.16], [0.045, 0.035, 0.035], c.pele)];
  if (penteado === "curto" || penteado === "comprido" || penteado === "coque") {
    p.push(cupula([0, 0.255, -0.03], [0.385, 0.2, 0.36], corCabelo, { r: [-22, 0, 0] }), esfera([0.05, 0.305, 0.11], [0.2, 0.07, 0.11], corCabelo, { r: [25, 0, -12] }));
  }
  if (penteado === "comprido") p.push(capsula([0, 0.13, -0.2], [0.11, 0.26, 0.11], corCabelo, { r: [-24, 0, 0] }), esfera([0, 0.27, -0.16], [0.09, 0.09, 0.09], corCabelo));
  if (penteado === "coque") p.push(esfera([0, 0.37, -0.05], [0.15, 0.13, 0.15], corCabelo));
  if (penteado === "capacete") p.push(esfera([0, 0.17, 0], [0.47, 0.45, 0.45], "#cfe8ff", { m: "vidro" }), anel([0, -0.02, 0], [0.34, 0.05, 0.34], "#d1d5db"));
  if (penteado === "antena") p.push(cilindro([0, 0.36, 0], [0.025, 0.12, 0.025], "#9ca3af"), esfera([0, 0.435, 0], [0.065, 0.065, 0.065], corCabelo, { m: "luz" }));
  if (c.extra === "oculos") {
    for (const x of [-0.072, 0.072]) p.push(anel([x, 0.19, 0.166], [0.1, 0.016, 0.1], "#1f2937", { r: [90, 0, 0] }));
    p.push(caixa([0, 0.19, 0.17], [0.05, 0.012, 0.012], "#1f2937"));
  }
  if (c.extra === "chapeu-chef") p.push(cilindro([0, 0.36, 0], [0.27, 0.12, 0.27], "#fafafa"), esfera([0, 0.45, 0], [0.36, 0.17, 0.32], "#fafafa"));
  if (c.id === "dino") p.push(cone([0, 0.36, -0.05], [0.07, 0.08, 0.07], c.cabelo[1]), cone([0, 0.33, -0.13], [0.06, 0.07, 0.06], c.cabelo[1], { r: [-40, 0, 0] }));
  return p;
}

/** As peças do personagem `c` (uma entrada de CAST), separadas por junta. "$" = a roupa (o `color` do objeto troca). */
export function pecasDoBoneco(c) {
  const tronco = [
    capsula([0, 0.15, 0], [0.3, 0.36, 0.22], "$"),
    cilindro([0, 0.02, 0], [0.27, 0.07, 0.2], c.calca),
  ];
  if (c.id === "cientista") tronco.push(caixa([0, 0.13, 0.105], [0.06, 0.24, 0.02], "#cbd5e1"));
  if (c.extra === "mochila") tronco.push(caixa([0, 0.17, -0.14], [0.24, 0.26, 0.1], "#cbd5e1"));
  if (c.extra === "cauda") tronco.push(cone([0, 0.03, -0.2], [0.15, 0.32, 0.15], "$", { r: [-105, 0, 0] }));
  const braco = [capsula([0, -0.11, 0], [0.088, 0.25, 0.088], "$"), esfera([0, -0.25, 0], [0.09, 0.09, 0.09], c.pele)];
  const perna = [capsula([0, -0.15, 0], [0.11, 0.31, 0.11], c.calca), esfera([0, -0.315, 0.025], [0.13, 0.07, 0.18], c.id === "dino" ? c.pele : SAPATO)];
  return { tronco, cabeca: cabeca(c), braco, perna };
}
