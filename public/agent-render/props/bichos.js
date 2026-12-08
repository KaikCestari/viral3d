// Bichos de corpo inteiro (o assunto mais comum depois do céu). Formato de cada prop e das peças:
// veja ./index.js e ./pecas.js. Os de quatro patas ficam sentados olhando para a câmera (+z), que é
// como se reconhece um bicho num relance; peixe e pássaro ficam de perfil, de frente para +x.
// Para mostrar algo DENTRO do bicho (garganta, coração), o guia manda pôr uma esfera pequena no lugar:
// o pescoço do gato e do cachorro fica em torno de y 0.62 (num bicho de size 1), um pouco à frente (z 0.1).
import { capsula, caixa, cone, esfera, tubo } from "./pecas.js";

const CLARO = "#fff4e6";
const OLHO = "#1f2330";

export default [
  {
    nome: "gato", aliases: ["cat", "gatinho", "gata", "gatos", "felino", "filhote-de-gato", "bichano"], desc: "gato sentado olhando para a frente", emoji: "🐈", cor: "#f0a04b",
    pecas: [
      esfera([0, 0.31, -0.05], [0.5, 0.6, 0.48], "$"),
      esfera([0, 0.3, 0.1], [0.34, 0.42, 0.28], CLARO),
      esfera([0, 0.78, 0.04], [0.46, 0.38, 0.38], "$"),
      esfera([0, 0.72, 0.2], [0.2, 0.13, 0.1], CLARO),
      esfera([0, 0.765, 0.252], [0.055, 0.035, 0.03], "#f28b9b"),
      esfera([-0.095, 0.82, 0.2], [0.075, 0.09, 0.04], OLHO), esfera([0.095, 0.82, 0.2], [0.075, 0.09, 0.04], OLHO),
      cone([-0.135, 0.99, 0.03], [0.14, 0.18, 0.1], "$", { r: [0, 0, 14], seg: 4 }), cone([0.135, 0.99, 0.03], [0.14, 0.18, 0.1], "$", { r: [0, 0, -14], seg: 4 }),
      cone([-0.13, 0.975, 0.07], [0.075, 0.11, 0.03], "#f6b3c0", { r: [0, 0, 14], seg: 4 }), cone([0.13, 0.975, 0.07], [0.075, 0.11, 0.03], "#f6b3c0", { r: [0, 0, -14], seg: 4 }),
      caixa([0, 0.93, 0.13], [0.03, 0.08, 0.02], "$-"), caixa([-0.05, 0.92, 0.13], [0.025, 0.06, 0.02], "$-", { r: [0, 0, 14] }), caixa([0.05, 0.92, 0.13], [0.025, 0.06, 0.02], "$-", { r: [0, 0, -14] }),
      capsula([-0.1, 0.15, 0.13], [0.1, 0.3, 0.1], "$"), capsula([0.1, 0.15, 0.13], [0.1, 0.3, 0.1], "$"),
      esfera([-0.1, 0.03, 0.17], [0.12, 0.07, 0.14], CLARO), esfera([0.1, 0.03, 0.17], [0.12, 0.07, 0.14], CLARO),
      tubo([[0.16, 0.08, -0.24], [0.34, 0.08, -0.08], [0.37, 0.14, 0.1], [0.29, 0.2, 0.22]], 0.075, "$"),
    ],
  },
  {
    nome: "cachorro", aliases: ["cao", "cão", "dog", "cachorrinho", "cachorros", "filhote-de-cachorro", "doguinho"], desc: "cachorro sentado de orelhas caídas", emoji: "🐕", cor: "#c8894b",
    pecas: [
      esfera([0, 0.33, -0.06], [0.52, 0.64, 0.52], "$"),
      esfera([0, 0.32, 0.1], [0.34, 0.44, 0.28], CLARO),
      esfera([0, 0.8, 0.02], [0.44, 0.4, 0.4], "$"),
      capsula([0, 0.73, 0.2], [0.2, 0.3, 0.2], CLARO, { r: [90, 0, 0] }),
      esfera([0, 0.775, 0.35], [0.09, 0.06, 0.06], OLHO),
      caixa([0, 0.64, 0.27], [0.08, 0.1, 0.02], "#ef6f8a", { r: [10, 0, 0] }),
      esfera([-0.1, 0.86, 0.18], [0.07, 0.08, 0.04], OLHO), esfera([0.1, 0.86, 0.18], [0.07, 0.08, 0.04], OLHO),
      capsula([-0.22, 0.76, 0.0], [0.12, 0.3, 0.08], "$-", { r: [0, 0, -12] }), capsula([0.22, 0.76, 0.0], [0.12, 0.3, 0.08], "$-", { r: [0, 0, 12] }),
      capsula([-0.11, 0.16, 0.14], [0.11, 0.32, 0.11], "$"), capsula([0.11, 0.16, 0.14], [0.11, 0.32, 0.11], "$"),
      esfera([-0.11, 0.03, 0.18], [0.13, 0.07, 0.15], CLARO), esfera([0.11, 0.03, 0.18], [0.13, 0.07, 0.15], CLARO),
      tubo([[0.14, 0.12, -0.28], [0.26, 0.22, -0.34], [0.32, 0.36, -0.3]], 0.08, "$"),
    ],
  },
  {
    nome: "peixe", aliases: ["fish", "peixes", "peixinho", "sardinha", "atum"], desc: "peixe de perfil, nadando para a direita", emoji: "🐟", cor: "#ff8a3d",
    pecas: [
      esfera([0, 0.32, 0], [0.8, 0.5, 0.28], "$"),
      esfera([0.06, 0.26, 0.02], [0.56, 0.26, 0.26], "$+"),
      cone([-0.5, 0.32, 0], [0.38, 0.3, 0.06], "$-", { r: [0, 0, -90], seg: 3 }),
      cone([0.02, 0.6, 0], [0.26, 0.16, 0.04], "$-", { r: [0, 0, 20], seg: 3 }),
      esfera([0.24, 0.37, 0.13], [0.09, 0.09, 0.04], "#ffffff"), esfera([0.255, 0.37, 0.15], [0.05, 0.05, 0.02], OLHO),
      caixa([0.08, 0.32, 0.135], [0.03, 0.22, 0.01], "$-", { r: [0, 0, 6] }),
    ],
  },
  {
    nome: "passaro", aliases: ["pássaro", "bird", "passarinho", "ave", "aves", "passaros", "pombo", "andorinha"], desc: "passarinho de perfil, olhando para a direita", emoji: "🐦", cor: "#4aa3df",
    pecas: [
      esfera([0, 0.32, 0], [0.5, 0.4, 0.36], "$"),
      esfera([0.06, 0.27, 0.02], [0.36, 0.26, 0.3], "#fff1c9"),
      esfera([0.22, 0.52, 0], [0.3, 0.3, 0.28], "$"),
      cone([0.42, 0.51, 0], [0.09, 0.14, 0.08], "#ffb020", { r: [0, 0, -90], seg: 5 }),
      esfera([0.29, 0.56, 0.115], [0.06, 0.07, 0.03], OLHO),
      esfera([-0.04, 0.36, 0.17], [0.34, 0.2, 0.06], "$-", { r: [0, 0, 12] }),
      cone([-0.32, 0.4, 0], [0.16, 0.26, 0.14], "$-", { r: [0, 0, -110], seg: 4 }),
      caixa([0.02, 0.06, 0.05], [0.025, 0.14, 0.025], "#ffb020"), caixa([0.1, 0.06, -0.05], [0.025, 0.14, 0.025], "#ffb020"),
    ],
  },
];
