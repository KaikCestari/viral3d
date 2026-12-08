// Props de cidade e veículos. Formato de cada prop e das peças: veja ./index.js e ./pecas.js.
import { caixa, capsula, cilindro, cone, cupula, esfera, espelharZ, girarY, prisma, rampa } from "./pecas.js";

const janelas = [];
for (let lin = 0; lin < 6; lin++) {
  for (let col = 0; col < 3; col++) {
    const y = 0.2 + lin * 0.17, k = (col - 1) * 0.15;
    janelas.push(caixa([k, y, 0.253], [0.09, 0.1, 0.012], "#e2f3ff"), caixa([0.253, y, k], [0.012, 0.1, 0.09], "#cfe6f7"));
  }
}

const roda = (x, z) => [cilindro([x, 0.1, z], [0.2, 0.08, 0.2], "#2a2a33", { r: [90, 0, 0], seg: 12 }), cilindro([x, 0.1, z + Math.sign(z) * 0.042], [0.09, 0.012, 0.09], "#cfd3dc", { r: [90, 0, 0], seg: 8 })];

const asa = caixa([-0.07, -0.035, 0.37], [0.24, 0.028, 0.72], "#eef0f7", { r: [0, -22, 0] });
const estabilizador = caixa([-0.57, 0.03, 0.15], [0.13, 0.02, 0.28], "#eef0f7", { r: [0, -18, 0] });
const motor = [cilindro([0.03, -0.1, 0.3], [0.1, 0.2, 0.1], "#dfe2ec", { r: [0, 0, 90], seg: 10 }), cilindro([0.135, -0.1, 0.3], [0.086, 0.02, 0.086], "#d6453d", { r: [0, 0, 90], seg: 10 })];
const faixa = caixa([0.04, 0.035, 0.099], [0.82, 0.024, 0.006], "#2b3050");

const aleta = rampa([0.215, 0.3, 0], [0.17, 0.28, 0.03], "$");

export default [
  {
    nome: "casa", aliases: ["house", "casinha", "lar", "casas", "moradia"], desc: "casinha de telhado inclinado", emoji: "🏠", cor: "#d9534f",
    pecas: [
      caixa([0, 0.25, 0], [0.8, 0.5, 0.6], "#f4ead6"),
      prisma([0, 0.665, 0], [0.92, 0.34, 0.72], "$"),
      caixa([0, 0.15, 0.305], [0.14, 0.3, 0.02], "#8b5e3c"),
      caixa([-0.24, 0.3, 0.305], [0.15, 0.15, 0.02], "#9ad0f5"), caixa([0.24, 0.3, 0.305], [0.15, 0.15, 0.02], "#9ad0f5"),
      caixa([0.405, 0.3, 0], [0.02, 0.15, 0.2], "#9ad0f5"),
      caixa([0.24, 0.8, -0.12], [0.1, 0.26, 0.1], "#b9694a"),
    ],
  },
  {
    nome: "predio", aliases: ["prédio", "building", "edificio", "predios", "arranha-ceu", "torre"], desc: "prédio alto com janelas", emoji: "🏢", cor: "#7d97c2",
    pecas: [
      caixa([0, 0.03, 0], [0.58, 0.06, 0.58], "$-"), caixa([0, 0.62, 0], [0.5, 1.16, 0.5], "$"), ...janelas,
      caixa([0, 1.225, 0], [0.42, 0.05, 0.42], "$-"), caixa([-0.08, 1.29, -0.06], [0.16, 0.08, 0.14], "$-"), cilindro([0.12, 1.4, 0.08], [0.02, 0.3, 0.02], "#5a6070", { seg: 5 }),
    ],
  },
  {
    nome: "aviao", aliases: ["avião", "airplane", "plane", "jato", "aeronave", "boeing"], desc: "avião de passageiros, nariz para +x", emoji: "✈️", cor: "#3b4cc0", ar: 0.75,
    pecas: [
      capsula([0, 0, 0], [0.2, 1.3, 0.2], "#f7f7fb", { r: [0, 0, -90] }),
      caixa([0.5, 0.045, 0], [0.11, 0.05, 0.15], "#2b3050"),
      asa, espelharZ(asa), estabilizador, espelharZ(estabilizador),
      rampa([-0.53, 0.23, 0], [0.3, 0.32, 0.03], "$"),
      ...motor, ...motor.map(espelharZ), faixa, espelharZ(faixa),
    ],
  },
  {
    nome: "foguete", aliases: ["rocket", "nave", "onibus-espacial", "missil"], desc: "foguete em pé com chama", emoji: "🚀", cor: "#e5484d", ar: 0.2,
    pecas: [
      cilindro([0, 0.5, 0], [0.3, 0.6, 0.3], "#f4f5f8", { seg: 14 }), cone([0, 0.95, 0], [0.3, 0.3, 0.3], "$", { seg: 14 }),
      cilindro([0, 0.77, 0], [0.305, 0.05, 0.305], "$", { seg: 14 }),
      esfera([0, 0.58, 0.135], [0.13, 0.13, 0.06], "#7cc7ff"), cilindro([0, 0.58, 0.14], [0.17, 0.02, 0.17], "#5a6070", { r: [90, 0, 0], seg: 12 }),
      aleta, girarY(aleta, 120), girarY(aleta, 240),
      cilindro([0, 0.17, 0], [0.2, 0.08, 0.2], "#444a5a", { taper: 0.7, seg: 10 }),
      cone([0, 0.04, 0], [0.17, 0.22, 0.17], "#ffb020", { r: [180, 0, 0], m: "luz", seg: 8 }), cone([0, 0.07, 0], [0.09, 0.14, 0.09], "#fff1a8", { r: [180, 0, 0], m: "luz", seg: 8 }),
    ],
  },
  {
    nome: "carro", aliases: ["car", "automovel", "carrinho", "veiculo", "carros"], desc: "carro, frente para +x", emoji: "🚗", cor: "#e5484d",
    pecas: [
      caixa([0, 0.21, 0], [1.0, 0.2, 0.46], "$"), caixa([-0.05, 0.38, 0], [0.5, 0.16, 0.42], "$"),
      caixa([-0.05, 0.385, 0], [0.44, 0.11, 0.435], "#bfe6ff"), caixa([-0.05, 0.385, 0], [0.515, 0.11, 0.36], "#bfe6ff"),
      caixa([-0.05, 0.468, 0], [0.5, 0.03, 0.42], "$-"),
      ...roda(0.3, 0.2), ...roda(-0.32, 0.2), ...roda(0.3, -0.2), ...roda(-0.32, -0.2),
      caixa([0.502, 0.23, 0.15], [0.02, 0.06, 0.09], "#fff3b0", { m: "luz" }), caixa([0.502, 0.23, -0.15], [0.02, 0.06, 0.09], "#fff3b0", { m: "luz" }),
      caixa([-0.502, 0.23, 0.15], [0.02, 0.05, 0.09], "#b3261e"), caixa([-0.502, 0.23, -0.15], [0.02, 0.05, 0.09], "#b3261e"),
      caixa([0, 0.13, 0], [1.03, 0.05, 0.4], "#3a3d48"),
    ],
  },
  {
    nome: "pessoa", aliases: ["person", "gente", "homem", "mulher", "humano", "personagem", "boneco", "crianca"], desc: "pessoa em pé, olhando para a frente", emoji: "🧍", cor: "#e5484d",
    pecas: [
      caixa([-0.075, 0.21, 0], [0.11, 0.38, 0.12], "#2b2f3a"), caixa([0.075, 0.21, 0], [0.11, 0.38, 0.12], "#2b2f3a"),
      caixa([-0.075, 0.02, 0.025], [0.11, 0.04, 0.18], "#1c1f27"), caixa([0.075, 0.02, 0.025], [0.11, 0.04, 0.18], "#1c1f27"),
      caixa([0, 0.57, 0], [0.3, 0.34, 0.17], "$"),
      caixa([-0.2, 0.57, 0], [0.08, 0.32, 0.1], "$-", { r: [0, 0, -6] }), caixa([0.2, 0.57, 0], [0.08, 0.32, 0.1], "$-", { r: [0, 0, 6] }),
      esfera([-0.22, 0.385, 0], 0.085, "#f1c9a5"), esfera([0.22, 0.385, 0], 0.085, "#f1c9a5"),
      cilindro([0, 0.76, 0], [0.09, 0.05, 0.09], "#f1c9a5", { seg: 8 }),
      esfera([0, 0.89, 0], [0.25, 0.27, 0.25], "#f1c9a5"), cupula([0, 0.95, -0.012], [0.27, 0.16, 0.27], "#5a3a22"),
    ],
  },
];
