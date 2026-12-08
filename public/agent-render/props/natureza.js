// Props de natureza. Formato de cada prop e das peças: veja ./index.js e ./pecas.js.
import { cilindro, cone, emCirculo, esfera, pedra, torno } from "./pecas.js";

const gota = [[0, -0.5], [0.24, -0.46], [0.4, -0.34], [0.48, -0.16], [0.46, 0.02], [0.36, 0.2], [0.22, 0.35], [0.09, 0.45], [0, 0.5]];

export default [
  {
    nome: "arvore", aliases: ["árvore", "tree", "arvores", "planta", "carvalho"], desc: "árvore de copa redonda", emoji: "🌳", cor: "#4fb06d",
    pecas: [
      cilindro([0, 0.24, 0], [0.15, 0.48, 0.15], "#8b5e3c", { taper: 0.7, seg: 7 }),
      esfera([0, 0.74, 0], [0.74, 0.68, 0.74], "$"), esfera([-0.22, 0.58, 0.12], 0.42, "$-"), esfera([0.24, 0.62, -0.06], 0.4, "$+"), esfera([0.04, 0.6, 0.22], 0.34, "$"),
    ],
  },
  {
    nome: "pinheiro", aliases: ["pine", "pinheiros", "arvore-de-natal", "conifera", "floresta"], desc: "pinheiro em camadas", emoji: "🌲", cor: "#2f8f5b",
    pecas: [
      cilindro([0, 0.1, 0], [0.12, 0.2, 0.12], "#7a5234", { seg: 6 }),
      cone([0, 0.4, 0], [0.62, 0.44, 0.62], "$-", { seg: 7 }), cone([0, 0.64, 0], [0.48, 0.4, 0.48], "$", { seg: 7 }), cone([0, 0.87, 0], [0.32, 0.34, 0.32], "$+", { seg: 7 }),
    ],
  },
  {
    nome: "montanha", aliases: ["mountain", "montanhas", "morro", "pico", "serra", "vulcao"], desc: "montanha com pico nevado", emoji: "⛰️", cor: "#8e8fb5",
    pecas: [
      cone([0, 0.5, 0], [1.2, 1.0, 1.1], "$", { seg: 6, r: [0, 15, 0] }),
      cone([0, 0.866, 0], [0.37, 0.3, 0.34], "#ffffff", { seg: 6, r: [0, 15, 0] }),
      cone([0.44, 0.3, 0.12], [0.74, 0.6, 0.7], "$-", { seg: 5, r: [0, 40, 0] }),
      cone([-0.42, 0.24, -0.08], [0.66, 0.48, 0.62], "$-", { seg: 5 }),
    ],
  },
  {
    nome: "gota", aliases: ["drop", "gota-dagua", "agua", "pingo", "lagrima"], desc: "gota d'água", emoji: "💧", cor: "#3aa6f2",
    pecas: [torno([0, 0.5, 0], [0.72, 1, 0.72], "$", gota), esfera([-0.13, 0.36, 0.27], [0.09, 0.17, 0.05], "#ffffff", { m: "luz", r: [0, -25, 12] })],
  },
  {
    nome: "flor", aliases: ["flower", "flores", "margarida", "girassol"], desc: "flor de pétalas redondas", emoji: "🌼", cor: "#ff8fb3",
    pecas: [
      cilindro([0, 0.3, 0], [0.05, 0.6, 0.05], "#4fa35f", { seg: 6 }),
      esfera([0.1, 0.24, 0], [0.22, 0.05, 0.12], "#5bb86c", { r: [0, 0, 20] }), esfera([-0.1, 0.34, 0], [0.22, 0.05, 0.12], "#5bb86c", { r: [0, 0, -20] }),
      ...emCirculo(7, (c, s) => esfera([c * 0.17, 0.66 + s * 0.17, 0], [0.2, 0.2, 0.08], "$")),
      esfera([0, 0.66, 0.03], [0.2, 0.2, 0.12], "#ffd23f"),
    ],
  },
  {
    nome: "pedra", aliases: ["rock", "rocha", "pedras", "pedregulho"], desc: "pedra facetada", emoji: "🪨", cor: "#9a9aa8",
    pecas: [pedra([0, 0.3, 0], [0.9, 0.6, 0.7], "$"), pedra([0.42, 0.14, 0.2], [0.36, 0.28, 0.32], "$-"), pedra([-0.4, 0.1, 0.24], [0.26, 0.2, 0.24], "$+")],
  },
];
