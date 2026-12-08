// Props de ciência e símbolos. Formato de cada prop e das peças: veja ./index.js e ./pecas.js.
import { anel, apontar, caixa, cilindro, cupula, esfera, extrusao, prisma, torno } from "./pecas.js";

// três órbitas do átomo: o eixo de cada anel e um elétron em cima dele
const orbitas = [0, 60, 120].flatMap((graus, i) => {
  const a = (graus * Math.PI) / 180, t = (72 * Math.PI) / 180;
  const eixo = [-Math.sin(a) * Math.cos(t), Math.cos(a) * Math.cos(t), Math.sin(t)];
  // dois vetores no plano do anel
  const u = [Math.cos(a), Math.sin(a), 0];
  const v = [eixo[1] * u[2] - eixo[2] * u[1], eixo[2] * u[0] - eixo[0] * u[2], eixo[0] * u[1] - eixo[1] * u[0]];
  const f = (i * 2.1 + 0.6), c = Math.cos(f) * 0.5, s = Math.sin(f) * 0.5;
  return [
    anel([0, 0, 0], [1, 0.022, 1], "#aab2c0", { r: apontar(eixo), tubo: 0.022 }),
    esfera([u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s], 0.1, "$", { m: "luz" }),
  ];
});

const ligacao = (a, b) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  return cilindro([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0.1, len, 0.1], "#b8bcc6", { r: apontar(d), seg: 8 });
};

const bulbo = [[0, 0.5], [0.18, 0.48], [0.34, 0.4], [0.45, 0.26], [0.5, 0.08], [0.46, -0.1], [0.34, -0.26], [0.24, -0.38], [0.2, -0.5]];
const seta = [[-0.5, -0.11], [0.08, -0.11], [0.08, -0.3], [0.5, 0], [0.08, 0.3], [0.08, 0.11], [-0.5, 0.11]];
const raio = [[0.12, 0.5], [-0.3, -0.06], [-0.04, -0.06], [-0.16, -0.5], [0.3, 0.1], [0.03, 0.1], [0.28, 0.5]];
const coracao = [[0, -0.5], [-0.42, -0.1], [-0.5, 0.12], [-0.44, 0.32], [-0.28, 0.42], [-0.12, 0.38], [0, 0.24], [0.12, 0.38], [0.28, 0.42], [0.44, 0.32], [0.5, 0.12], [0.42, -0.1]];

export default [
  {
    nome: "atomo", aliases: ["átomo", "atom", "nucleo", "eletrons"], desc: "átomo: núcleo e três órbitas com elétrons", emoji: "⚛️", cor: "#22c1dc", ar: 0.7,
    pecas: [
      esfera([0.05, 0.03, 0.02], 0.17, "#e5484d"), esfera([-0.05, -0.02, 0.04], 0.17, "#3b82f6"), esfera([0, -0.05, -0.05], 0.17, "#e5484d"), esfera([0, 0.07, -0.02], 0.17, "#3b82f6"),
      ...orbitas,
    ],
  },
  {
    nome: "molecula", aliases: ["molécula", "molecule", "h2o", "molecula-de-agua", "moleculas"], desc: "molécula de três átomos (como a da água)", emoji: "🧪", cor: "#e5484d", ar: 0.6,
    pecas: [
      ligacao([0, 0.08, 0], [-0.36, -0.2, 0.04]), ligacao([0, 0.08, 0], [0.36, -0.2, 0.04]),
      esfera([0, 0.08, 0], 0.54, "$"), esfera([-0.38, -0.22, 0.04], 0.34, "#f4f4f6"), esfera([0.38, -0.22, 0.04], 0.34, "#f4f4f6"),
    ],
  },
  {
    nome: "lampada", aliases: ["lâmpada", "bulb", "lightbulb", "ideia", "luz"], desc: "lâmpada acesa", emoji: "💡", cor: "#ffd95a",
    pecas: [
      torno([0, 0.7, 0], [0.7, 0.72, 0.7], "$", bulbo, { m: "luz" }),
      cilindro([0, 0.3, 0], [0.28, 0.08, 0.28], "#b3b9c5", { seg: 12 }), cilindro([0, 0.225, 0], [0.25, 0.07, 0.25], "#8d93a0", { seg: 12 }),
      cilindro([0, 0.155, 0], [0.22, 0.07, 0.22], "#b3b9c5", { seg: 12 }), cupula([0, 0.09, 0], [0.14, 0.07, 0.14], "#444a5a", { r: [180, 0, 0] }),
    ],
  },
  {
    nome: "prisma", aliases: ["prism", "prisma-de-vidro", "cristal", "triangulo-de-vidro"], desc: "prisma triangular de vidro (decompõe a luz)", emoji: "🔺", cor: "#bfe9ff",
    pecas: [prisma([0, 0.4, 0], [0.5, 0.8, 0.92], "$", { r: [0, 90, 0], m: "vidro" })],
  },
  {
    nome: "olho", aliases: ["eye", "olhos", "globo-ocular", "visao"], desc: "olho humano olhando para a frente", emoji: "👁️", cor: "#3b82f6", ar: 0.6, frente: true,
    pecas: [
      esfera([0, 0, 0], 1, "#fbfbfd"), esfera([0, 0, 0.4], [0.54, 0.54, 0.24], "$"), esfera([0, 0, 0.475], [0.27, 0.27, 0.13], "#14141c"),
      esfera([0.1, 0.1, 0.52], [0.09, 0.09, 0.04], "#ffffff", { m: "luz" }),
    ],
  },
  {
    nome: "ima", aliases: ["ímã", "magnet", "magneto", "ima-ferradura"], desc: "ímã em ferradura", emoji: "🧲", cor: "#e5484d",
    pecas: [
      anel([0, 0.6, 0], [0.8, 0.2, 0.8], "$", { r: [90, 0, 0], arc: 180, tubo: 0.2 }),
      caixa([-0.3, 0.38, 0], [0.2, 0.44, 0.2], "$"), caixa([0.3, 0.38, 0], [0.2, 0.44, 0.2], "$"),
      caixa([-0.3, 0.08, 0], [0.2, 0.16, 0.2], "#d9dde6"), caixa([0.3, 0.08, 0], [0.2, 0.16, 0.2], "#d9dde6"),
    ],
  },
  {
    nome: "seta", aliases: ["arrow", "flecha", "seta-direita", "indicador"], desc: "seta apontando para +x (gire com `yaw`)", emoji: "➡️", cor: "#ef4444", ar: 0.6,
    pecas: [extrusao([0, 0, 0], [1, 1, 0.14], "$", seta)],
  },
  {
    nome: "seta-baixo", aliases: ["seta-para-baixo", "arrow-down", "peso", "gravidade", "queda"], desc: "seta apontando para baixo (peso, queda)", emoji: "⬇️", cor: "#ef4444", ar: 0.7, frente: true,
    pecas: [extrusao([0, 0, 0], [1, 1, 0.14], "$", seta, { r: [0, 0, -90] })],
  },
  {
    nome: "seta-cima", aliases: ["seta-para-cima", "arrow-up", "sustentacao", "subida", "empuxo"], desc: "seta apontando para cima (força, subida)", emoji: "⬆️", cor: "#22c55e", ar: 0.7, frente: true,
    pecas: [extrusao([0, 0, 0], [1, 1, 0.14], "$", seta, { r: [0, 0, 90] })],
  },
  {
    nome: "raio", aliases: ["relampago", "lightning", "eletricidade", "energia", "trovao"], desc: "raio de eletricidade", emoji: "⚡", cor: "#ffd23f", ar: 0.7, frente: true,
    pecas: [extrusao([0, 0, 0], [0.7, 1, 0.12], "$", raio, { m: "luz" })],
  },
  {
    nome: "coracao", aliases: ["coração", "heart", "amor", "vida"], desc: "coração de ícone", emoji: "❤️", cor: "#ef4466", ar: 0.6, frente: true,
    pecas: [extrusao([0, 0, 0], [1, 0.92, 0.26], "$", coracao)],
  },
];
