// Props de dentro de casa: cozinha, eletrodomésticos e aparelhos. Formato de cada prop e das peças:
// veja ./index.js e ./pecas.js. Aparelhos olham para +z (a câmera vê a frente e o lado direito, +x):
// porta, tela e botões ficam na frente, que é o que faz cada um ser reconhecido de longe.
import { anel, caixa, cilindro, cupula, esfera, torno } from "./pecas.js";

const pe = (x, z, cor = "#5b6170") => caixa([x, 0.012, z], [0.07, 0.024, 0.07], cor);
const botao = (x, y, z, cor = "#7c8598", d = 0.06) => cilindro([x, y, z], [d, 0.03, d], cor, { r: [90, 0, 0], seg: 10 });

/** Perfil de tigela (raio, y) para o torno. */
const TIGELA = [[0, -0.5], [0.2, -0.5], [0.3, -0.42], [0.42, -0.2], [0.49, 0.1], [0.5, 0.5], [0.46, 0.5], [0.44, 0.12], [0.36, -0.16], [0.24, -0.36], [0, -0.38]];

export default [
  {
    nome: "micro-ondas", aliases: ["microondas", "micro", "forno-de-micro-ondas", "microwave", "forno-micro-ondas"], desc: "forno de micro-ondas com porta de vidro escura e painel de botões", emoji: "♨️", cor: "#e9ecf2",
    pecas: [
      caixa([0, 0.33, 0], [1, 0.6, 0.68], "$"),
      caixa([-0.13, 0.33, 0.345], [0.66, 0.46, 0.02], "#5b6170"),
      caixa([-0.13, 0.33, 0.352], [0.58, 0.38, 0.02], "#1d2333"),
      caixa([-0.3, 0.42, 0.364], [0.18, 0.04, 0.004], "#4a5570", { r: [0, 0, 28] }),
      caixa([0.19, 0.33, 0.37], [0.035, 0.36, 0.04], "#9aa3b5"),
      caixa([0.34, 0.33, 0.346], [0.24, 0.5, 0.02], "#cdd3dd"),
      caixa([0.34, 0.5, 0.36], [0.17, 0.07, 0.01], "#3bd16f", { m: "luz" }),
      botao(0.3, 0.38, 0.36), botao(0.38, 0.38, 0.36), botao(0.3, 0.3, 0.36), botao(0.38, 0.3, 0.36),
      cilindro([0.34, 0.18, 0.362], [0.11, 0.035, 0.11], "#7c8598", { r: [90, 0, 0], seg: 14 }),
      pe(-0.42, 0.26), pe(0.42, 0.26), pe(-0.42, -0.26), pe(0.42, -0.26),
    ],
  },
  {
    nome: "geladeira", aliases: ["refrigerador", "fridge", "geladeiras", "freezer", "frigorifico"], desc: "geladeira alta de duas portas", emoji: "🧊", cor: "#eef1f6",
    pecas: [
      caixa([0, 0.78, 0], [0.72, 1.5, 0.66], "$"),
      caixa([0, 1.08, 0.335], [0.7, 0.018, 0.02], "#9aa3b5"),
      caixa([0.27, 1.28, 0.36], [0.04, 0.26, 0.05], "#9aa3b5"), caixa([0.27, 0.76, 0.36], [0.04, 0.42, 0.05], "#9aa3b5"),
      caixa([-0.12, 0.62, 0.338], [0.16, 0.12, 0.012], "#ff6b6b"), caixa([-0.18, 0.82, 0.338], [0.12, 0.1, 0.012], "#ffc93c", { r: [0, 0, 8] }),
      caixa([0, 0.02, 0.3], [0.66, 0.04, 0.04], "#5b6170"),
    ],
  },
  {
    nome: "fogao", aliases: ["fogão", "stove", "forno", "cooktop", "fogareiro"], desc: "fogão com quatro bocas e forno de porta escura", emoji: "🍳", cor: "#eef1f6",
    pecas: [
      caixa([0, 0.42, 0], [1, 0.8, 0.72], "$"),
      caixa([0, 0.835, 0], [0.98, 0.03, 0.7], "#2a2d36"),
      ...[[-0.24, -0.16], [0.24, -0.16], [-0.24, 0.16], [0.24, 0.16]].flatMap(([x, z]) => [
        anel([x, 0.86, z], [0.26, 0.03, 0.26], "#4a4f5c", { tubo: 0.03, seg: 18 }),
        cilindro([x, 0.858, z], [0.12, 0.02, 0.12], "#ff7a3d", { seg: 14, m: "luz" }),
      ]),
      caixa([0, 0.38, 0.362], [0.76, 0.42, 0.02], "#1d2333"),
      caixa([0, 0.63, 0.372], [0.6, 0.035, 0.04], "#9aa3b5"),
      ...[-0.36, -0.12, 0.12, 0.36].map((x) => botao(x, 0.74, 0.37, "#5b6170", 0.08)),
      pe(-0.44, 0.3), pe(0.44, 0.3), pe(-0.44, -0.3), pe(0.44, -0.3),
    ],
  },
  {
    nome: "televisao", aliases: ["televisão", "tv", "tela", "monitor", "televisor", "telinha"], desc: "televisão de tela acesa sobre um pé", emoji: "📺", cor: "#22252e",
    pecas: [
      caixa([0, 0.62, 0], [1.24, 0.76, 0.07], "$"),
      caixa([0, 0.63, 0.038], [1.14, 0.64, 0.01], "#4fb6f0", { m: "luz" }),
      caixa([0.2, 0.75, 0.045], [0.5, 0.05, 0.004], "#a8e0ff", { m: "luz", r: [0, 0, 18] }),
      cilindro([0, 0.17, -0.02], [0.08, 0.14, 0.08], "$-", { seg: 10 }),
      caixa([0, 0.025, 0], [0.5, 0.05, 0.26], "$-"),
    ],
  },
  {
    nome: "celular", aliases: ["smartphone", "telefone", "phone", "iphone", "celulares"], desc: "celular em pé com a tela acesa", emoji: "📱", cor: "#1f2330",
    pecas: [
      caixa([0, 0.5, 0], [0.5, 1, 0.07], "$"),
      caixa([0, 0.5, 0.037], [0.44, 0.88, 0.01], "#6cc7ff", { m: "luz" }),
      caixa([0, 0.915, 0.044], [0.14, 0.03, 0.006], "$"),
      ...[0.72, 0.56, 0.4].map((y, i) => caixa([-0.06 + (i % 2) * 0.04, y, 0.045], [0.26 - i * 0.04, 0.09, 0.004], "#e8f6ff", { m: "luz" })),
      caixa([0, 0.115, 0.044], [0.16, 0.016, 0.004], "#e8f6ff", { m: "luz" }),
    ],
  },
  {
    nome: "notebook", aliases: ["laptop", "computador", "pc", "notebooks", "computer"], desc: "notebook aberto com a tela acesa", emoji: "💻", cor: "#c9ced8",
    pecas: [
      caixa([0, 0.025, 0], [1, 0.05, 0.68], "$"),
      caixa([0, 0.052, -0.04], [0.86, 0.006, 0.34], "#3a3f4c"),
      caixa([0, 0.052, 0.24], [0.3, 0.006, 0.14], "$-"),
      caixa([0, 0.369, -0.415], [1, 0.66, 0.04], "$", { r: [-15, 0, 0] }),
      caixa([0, 0.375, -0.393], [0.9, 0.56, 0.01], "#5ec2ff", { r: [-15, 0, 0], m: "luz" }),
    ],
  },
  {
    nome: "panela", aliases: ["pot", "cacarola", "caçarola", "panelas", "caldeirao", "caldeirão"], desc: "panela com tampa e duas alças", emoji: "🍲", cor: "#d9534f",
    pecas: [
      cilindro([0, 0.24, 0], [0.8, 0.46, 0.8], "$", { seg: 24 }),
      anel([0, 0.47, 0], [0.82, 0.04, 0.82], "$-", { tubo: 0.03, seg: 24 }),
      cupula([0, 0.48, 0], [0.78, 0.14, 0.78], "#c9ced8", { seg: 24 }),
      esfera([0, 0.63, 0], [0.1, 0.07, 0.1], "#2a2d36"),
      caixa([-0.46, 0.4, 0], [0.16, 0.05, 0.12], "#2a2d36"), caixa([0.46, 0.4, 0], [0.16, 0.05, 0.12], "#2a2d36"),
    ],
  },
  {
    nome: "prato", oco: true, aliases: ["plate", "pratos", "travessa", "prato-vazio"], desc: "prato raso (ponha a comida em cima, com y na altura do prato)", emoji: "🍽️", cor: "#f5f2ea",
    pecas: [
      cilindro([0, 0.025, 0], [0.7, 0.05, 0.7], "$", { seg: 28, taper: 1.42 }),
      cilindro([0, 0.052, 0], [0.62, 0.006, 0.62], "$-", { seg: 28 }),
    ],
  },
  {
    nome: "xicara", oco: true, aliases: ["xícara", "cafe", "café", "caneca", "cup", "mug", "cha", "chá"], desc: "xícara de café no pires", emoji: "☕", cor: "#f5f2ea",
    pecas: [
      cilindro([0, 0.02, 0], [0.8, 0.04, 0.8], "$", { seg: 24 }),
      cilindro([0, 0.27, 0], [0.48, 0.46, 0.48], "$", { seg: 22, taper: 1.18 }),
      cilindro([0, 0.495, 0], [0.5, 0.01, 0.5], "#6b3e22", { seg: 22 }),
      anel([0.3, 0.3, 0], [0.24, 0.05, 0.24], "$", { r: [90, 0, 0], tubo: 0.05, seg: 14 }),
    ],
  },
  {
    nome: "tigela", oco: true, aliases: ["bowl", "sopa", "tigela-de-sopa", "cumbuca", "vasilha", "pote"], desc: "tigela com sopa", emoji: "🥣", cor: "#f5f2ea",
    pecas: [
      torno([0, 0.26, 0], [0.9, 0.52, 0.9], "$", TIGELA, { seg: 26 }),
      cilindro([0, 0.43, 0], [0.8, 0.02, 0.8], "#e8743b", { seg: 26 }),
      esfera([-0.16, 0.445, 0.1], [0.1, 0.03, 0.1], "#ffd27a"), esfera([0.14, 0.445, -0.08], [0.08, 0.03, 0.08], "#7cc96a"),
    ],
  },
  {
    nome: "copo", oco: true, aliases: ["copo-d-agua", "glass", "copos", "copo-de-agua"], desc: "copo de vidro com água", emoji: "🥛", cor: "#7cc4ff",
    pecas: [
      cilindro([0, 0.34, 0], [0.44, 0.68, 0.44], "#e8f4ff", { seg: 20, taper: 1.15, m: "vidro" }),
      cilindro([0, 0.24, 0], [0.4, 0.44, 0.4], "$", { seg: 20, taper: 1.1 }),
      cilindro([0, 0.015, 0], [0.4, 0.03, 0.4], "#d6ecff", { seg: 20 }),
    ],
  },
  {
    nome: "mesa-de-jantar", oco: true, aliases: ["mesa", "mesinha", "mesa-de-cozinha", "dining-table", "table", "escrivaninha"], desc: "mesa de quatro pés (ponha coisas em cima com y na altura do tampo)", emoji: "🪑", cor: "#c8925a",
    pecas: [
      caixa([0, 0.56, 0], [1, 0.06, 0.7], "$"),
      ...[[-0.44, -0.29], [0.44, -0.29], [-0.44, 0.29], [0.44, 0.29]].map(([x, z]) => caixa([x, 0.265, z], [0.06, 0.53, 0.06], "$-")),
    ],
  },
];
