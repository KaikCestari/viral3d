// Props de céu e espaço. Formato de cada prop e das peças: veja ./index.js e ./pecas.js.
import { anel, apontar, cilindro, cone, emCirculo, esfera, extrusao, olhar, rodar } from "./pecas.js";

const mancha = (d, w, h, color, raio = 0.478, fundo = 0.06) => esfera([d[0] * raio, d[1] * raio, d[2] * raio], [w, h, fundo], color, { r: olhar(d) });
const dir = (lon, lat) => {
  const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
};

const estrela5 = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.5;
  return [Math.cos(a) * r, Math.sin(a) * r];
});

export default [
  {
    nome: "sol", aliases: ["sun", "sol-amarelo", "estrela-sol"], desc: "sol com raios; aceso", emoji: "☀️", cor: "#ffc93c", ar: 1.15, frente: true,
    pecas: [
      esfera([0, 0, 0], 0.62, "$", { m: "luz" }),
      ...emCirculo(10, (c, s, a) => cone([c * 0.47, s * 0.47, 0], [0.13, 0.2, 0.13], "$-", { r: [0, 0, a - 90], m: "luz", seg: 4 })),
    ],
  },
  {
    nome: "lua", aliases: ["moon", "lua-cheia", "satelite-natural"], desc: "lua cheia com crateras", emoji: "🌕", cor: "#e9e6dc", ar: 1.1,
    pecas: [
      esfera([0, 0, 0], 1, "$"),
      mancha(dir(-25, 30), 0.26, 0.26, "$-"), mancha(dir(30, -10), 0.34, 0.34, "$-"), mancha(dir(-40, -35), 0.2, 0.2, "$-"),
      mancha(dir(10, 55), 0.16, 0.16, "$-"), mancha(dir(70, 35), 0.22, 0.22, "$-"), mancha(dir(140, 10), 0.3, 0.3, "$-"),
      mancha(dir(-120, -20), 0.26, 0.26, "$-"), mancha(dir(200, 50), 0.2, 0.2, "$-"),
    ],
  },
  {
    nome: "nuvem", aliases: ["cloud", "nuvens", "nuvem-branca"], desc: "nuvem fofa", emoji: "☁️", cor: "#ffffff", ar: 1.0,
    pecas: [
      esfera([0, 0.3, 0], [0.62, 0.52, 0.5], "$"), esfera([-0.36, 0.2, 0.03], [0.46, 0.36, 0.4], "$"), esfera([0.38, 0.21, 0], [0.5, 0.4, 0.42], "$"),
      esfera([0.14, 0.2, 0.14], [0.42, 0.32, 0.34], "$"), esfera([-0.12, 0.17, -0.12], [0.5, 0.3, 0.34], "$"), esfera([0, 0.12, 0], [1.0, 0.22, 0.4], "$"),
    ],
  },
  {
    nome: "estrela", aliases: ["star", "estrelinha"], desc: "estrela de cinco pontas", emoji: "⭐", cor: "#ffd23f", ar: 1.0, frente: true,
    pecas: [extrusao([0, 0, 0], [1, 1, 0.2], "$", estrela5, { m: "luz" })],
  },
  {
    nome: "terra", aliases: ["planeta-terra", "earth", "globo", "mundo", "globo-terrestre"], desc: "planeta Terra com continentes e uma casca fina de atmosfera", emoji: "🌍", cor: "#2f7fd6", ar: 0.75,
    pecas: [
      esfera([0, 0, 0], 1, "$"),
      mancha(dir(-30, 20), 0.36, 0.42, "#58b96b"), mancha(dir(-15, -25), 0.26, 0.4, "#58b96b"), mancha(dir(40, 30), 0.5, 0.34, "#58b96b"),
      mancha(dir(55, -10), 0.26, 0.3, "#6cc77b"), mancha(dir(110, 15), 0.34, 0.3, "#58b96b"), mancha(dir(160, -25), 0.3, 0.24, "#6cc77b"),
      mancha(dir(-110, 30), 0.44, 0.36, "#58b96b"), mancha(dir(-95, -15), 0.24, 0.4, "#6cc77b"),
      mancha([0, 1, 0], 0.4, 0.4, "#f4f8fb"), mancha([0, -1, 0], 0.46, 0.46, "#f4f8fb"),
      esfera([0, 0, 0], 1.13, "#9fd4ff", { m: "vidro" }),
    ],
  },
  {
    nome: "planeta", aliases: ["planet", "marte", "mars", "venus", "mercurio", "planeta-rochoso"], desc: "planeta rochoso liso; pinte com `color` (Marte = #c1440e)", emoji: "🪐", cor: "#d9793f", ar: 0.8,
    pecas: [
      esfera([0, 0, 0], 1, "$"),
      cilindro([0, 0.2, 0], [0.925, 0.07, 0.925], "$-"), cilindro([0, -0.12, 0], [0.98, 0.09, 0.98], "$+"), cilindro([0, -0.33, 0], [0.76, 0.05, 0.76], "$-"),
      mancha(dir(-30, 38), 0.2, 0.2, "$-"), mancha(dir(45, -48), 0.22, 0.22, "$-"), mancha(dir(150, 30), 0.24, 0.24, "$-"),
    ],
  },
  {
    nome: "saturno", aliases: ["saturn", "planeta-com-aneis", "planeta-anel"], desc: "planeta gasoso com anéis", emoji: "🪐", cor: "#e3c178", ar: 0.8,
    pecas: [
      esfera([0, 0, 0], 1, "$"),
      cilindro(rodar([0, 0.18, 0], [14, 0, 8]), [0.94, 0.08, 0.94], "$-", { r: [14, 0, 8] }), cilindro(rodar([0, -0.14, 0], [14, 0, 8]), [0.975, 0.08, 0.975], "$+", { r: [14, 0, 8] }),
      anel([0, 0, 0], [1.9, 0.03, 1.9], "$-", { tubo: 0.26, r: [14, 0, 8] }),
      anel([0, 0, 0], [1.46, 0.03, 1.46], "$+", { tubo: 0.1, r: [14, 0, 8] }),
    ],
  },
  {
    nome: "cometa", aliases: ["comet", "meteoro", "asteroide", "estrela-cadente"], desc: "cometa com cauda, voando para +x", emoji: "☄️", cor: "#9ad7ff", ar: 1.0,
    pecas: [
      esfera([0.3, 0, 0], 0.34, "#e8eef5"),
      cone([-0.14, 0.03, 0], [0.3, 0.8, 0.3], "$", { r: apontar([-1, 0.12, 0]), m: "luz", seg: 8 }),
      cone([-0.05, -0.05, 0.03], [0.2, 0.5, 0.2], "$+", { r: apontar([-1, -0.2, 0.1]), m: "luz", seg: 6 }),
    ],
  },
];
