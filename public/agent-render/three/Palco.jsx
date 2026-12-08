// Palco: a base em que a maquete se apoia. Também é feito de peças (como os props), então cada
// estilo o pinta e contorna do seu jeito. `tema.palco` escolhe a versão:
//   "bloco"     bloco flutuante com as camadas à mostra (padrão)
//   "laje"      placa fina (estilos de traço e de papel)
//   "linha"     só a linha do chão (cartazes vistos de frente)
//   "pedestal"  pedestal de galeria
//   "disco"     disco baixo de vidro
//   "aberto"    mundo aberto até o horizonte, com cenário espalhado em volta (Mundo 3D). O chão do mundo é
//               um só e é desenhado pela Maquete (ChaoDoMundo); aqui ficam só as manchas, o cenário em volta
//               e os móveis/cômodos, que se apoiam nesse chão (a cena sobe `cena.elev`).
// Os cômodos (`cozinha`, `sala`) têm duas paredes baixas ao fundo (-x e -z): a câmera olha de +x/+z.
import React, { useMemo } from "react";
import * as THREE from "three";
import { anel, caixa, cilindro, pedra } from "../props/pecas.js";
import { PROPS } from "../props/index.js";
import { cleanHex, easeOut, prog, rnd } from "../lib/util.js";
import { FLOATING_STAGES } from "../vocab.js";
import { montarModelo } from "./geometria.js";
import { ALTURA_PAREDE, CHAO_ABERTO, LADO_DO_BLOCO } from "./mundo.js";
import { Tracos } from "./Objeto.jsx";

const L = LADO_DO_BLOCO;
/** Cor do topo de cada palco (o "$" das peças; a IA troca com `ground`). */
/** No mundo aberto (Mundo 3D) a grama é mais funda: o chão ocupa a tela inteira e não pode ofuscar. */
const TOPO_ABERTO = { terra: "#58ad57", chao: "#58ad57", neve: "#eef5fb", agua: "#3f9fe0" };
export const TOPO = { terra: "#86d36b", deserto: "#ecc98a", neve: "#ffffff", agua: "#5bbcf5", cidade: "#5a5f6e", mesa: "#f2eee6", bancada: "#f4f2ec", chao: "#8fd16a", cozinha: "#eef0f2", sala: "#c8925a", nenhum: "#e9e6df" };

/** Piso e paredes de um cômodo em corte (lado L, piso no y 0). As paredes ficam no fundo (-x e -z). */
function pecasDoComodo(stage, lado = L) {
  const m = lado / 2, h = ALTURA_PAREDE, e = 0.06;
  const piso = [];
  if (stage === "cozinha") {
    // ladrilho xadrez: só as casas escuras sobre o piso claro
    const n = 6, c = lado / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) piso.push(caixa([-m + c * (i + 0.5), 0.003, -m + c * (j + 0.5)], [c * 0.96, 0.006, c * 0.96], "#c9d3dc", { liso: true }));
  } else {
    // tábuas de madeira e um tapete redondo
    for (let k = 1; k < 8; k++) piso.push(caixa([0, 0.003, -m + (k * lado) / 8], [lado, 0.006, 0.014], "$-", { liso: true }));
    piso.push(cilindro([0.15, 0.008, 0.2], [1.3, 0.016, 1.0], "#e8743b", { seg: 32, liso: true }), cilindro([0.15, 0.012, 0.2], [1.0, 0.016, 0.72], "#f4c06a", { seg: 32, liso: true }));
  }
  const parede = stage === "cozinha" ? "#cfe6ee" : "#f1e4cc", faixa = stage === "cozinha" ? "#ffffff" : "#e2cfae";
  return [
    ...piso,
    caixa([0, h / 2, -m + e / 2], [lado, h, e], parede), caixa([-m + e / 2, h / 2, 0], [e, h, lado], parede),
    caixa([0, h * 0.42, -m + e + 0.004], [lado, 0.03, 0.008], faixa, { liso: true }), caixa([-m + e + 0.004, h * 0.42, 0], [0.008, 0.03, lado], faixa, { liso: true }),
    caixa([0, h + 0.012, -m + e / 2], [lado, 0.024, e + 0.01], "$-"), caixa([-m + e / 2, h + 0.012, 0], [e + 0.01, 0.024, lado], "$-"),
    // janela no fundo e um quadro (sala) ou prateleira (cozinha) na parede da esquerda
    caixa([0.35, h * 0.62, -m + e + 0.006], [0.56, h * 0.46, 0.012], "#9fd6f5", { liso: true }),
    caixa([0.35, h * 0.62, -m + e + 0.012], [0.03, h * 0.46, 0.012], "#ffffff", { liso: true }),
    stage === "cozinha"
      ? caixa([-m + e + 0.05, h * 0.7, -0.3], [0.1, 0.03, 0.5], "#b98155")
      : caixa([-m + e + 0.006, h * 0.62, -0.25], [0.012, h * 0.4, 0.42], "#7b61ff", { liso: true }),
  ];
}

/** Empilha camadas de cima para baixo: [[espessura, cor], ...] */
function camadas(lista, lado = L) {
  let y = 0;
  return lista.map(([h, cor], i) => {
    const p = caixa([0, y - h / 2, 0], [lado - (i ? 0.0 : 0), h, lado], cor);
    y -= h;
    return p;
  });
}

function pecasDoBloco(stage) {
  switch (stage) {
    case "deserto":
      return [...camadas([[0.12, "$"], [0.24, "#dba968"], [0.07, "#c58d55"], [0.3, "#a8724b"]]), pedra([-0.6, -0.8, 0.45], [0.8, 0.24, 0.7], "#96633f"), pedra([0.5, -0.78, -0.35], [0.6, 0.2, 0.6], "#a8724b")];
    case "neve":
      return [...camadas([[0.16, "$"], [0.24, "#d7ecfa"], [0.07, "#b6d9f2"], [0.28, "#8cc0e6"]]), pedra([-0.45, -0.8, 0.5], [0.7, 0.24, 0.6], "#a9d2ee"), pedra([0.6, -0.78, -0.3], [0.5, 0.2, 0.5], "#8cc0e6")];
    case "agua":
      return [
        ...camadas([[0.1, "$"], [0.38, "$-"], [0.1, "#e3c58f"], [0.18, "#b98155"]]),
        ...[-0.9, -0.3, 0.35, 0.95].map((z, i) => caixa([(i % 2 ? 0.3 : -0.35), 0.004, z], [0.9 - i * 0.12, 0.008, 0.05], "$+", { liso: true })),
      ];
    case "cidade":
      return [
        ...camadas([[0.1, "$"], [0.12, "#b5bac6"], [0.24, "#8f8577"], [0.3, "#7a6d60"]]),
        ...[-0.9, -0.3, 0.3, 0.9].map((x) => caixa([x, 0.004, 0], [0.32, 0.008, 0.06], "#f4f4f4", { liso: true })),
        caixa([0, 0.02, -(L / 2 - 0.19)], [L, 0.04, 0.38], "#c9cdd6"), caixa([0, 0.02, L / 2 - 0.19], [L, 0.04, 0.38], "#c9cdd6"),
      ];
    case "bancada":
      return [
        caixa([0, -0.05, 0], [L, 0.1, L], "$"), caixa([0, -0.2, 0], [L - 0.2, 0.2, L - 0.2], "$-"),
        ...[-0.9, -0.45, 0, 0.45, 0.9].flatMap((v) => [caixa([v, 0.003, 0], [0.012, 0.006, L - 0.2], "#d5d0c4", { liso: true }), caixa([0, 0.003, v], [L - 0.2, 0.006, 0.012], "#d5d0c4", { liso: true })]),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => caixa([a * (L / 2 - 0.2), -0.57, b * (L / 2 - 0.2)], [0.14, 0.54, 0.14], "#b9b3a6")),
      ];
    case "mesa":
      return [cilindro([0, -0.05, 0], [2.3, 0.1, 2.3], "$", { seg: 40 }), cilindro([0, -0.26, 0], [1.96, 0.32, 1.96], "$-", { seg: 40 }), cilindro([0, -0.46, 0], [2.2, 0.08, 2.2], "$", { seg: 40 })];
    case "chao":
      return [cilindro([0, -0.1, 0], [17, 0.2, 17], "$", { seg: 48, liso: true })];
    case "cozinha":
    case "sala":
      // cômodo em corte sobre uma laje de prédio: piso, contrapiso e concreto à mostra
      return [...camadas([[0.08, "$"], [0.1, "#d9d3c6"], [0.07, "#bdb4a3"], [0.3, "#a59a87"]]), ...pecasDoComodo(stage)];
    case "terra":
      return [
        ...camadas([[0.12, "$"], [0.26, "#b98155"], [0.07, "#9b6a43"], [0.3, "#9a8fc4"]]),
        pedra([-0.55, -0.8, 0.5], [0.9, 0.26, 0.8], "#8b80b8"), pedra([0.5, -0.78, -0.4], [0.7, 0.22, 0.7], "#9a8fc4"), pedra([0.3, -0.82, 0.6], [0.45, 0.2, 0.45], "#7f74ab"),
      ];
    default:
      return [];
  }
}

/** Móvel do mundo aberto: pedestal e bancada do tamanho do que está em cima; cômodo como uma laje baixa com paredes. */
function pecasDoMovel(stage, cena) {
  const elev = cena?.elev ?? 0;
  if (stage === "mesa") {
    const d = 2 * (cena?.raioDisco || 1) + 0.08;
    return [
      cilindro([0, -0.05, 0], [d, 0.1, d], "$", { seg: 40 }), cilindro([0, -(0.1 + (elev - 0.16) / 2), 0], [d * 0.82, elev - 0.16, d * 0.82], "$-", { seg: 40 }),
      cilindro([0, -elev + 0.03, 0], [d * 0.94, 0.06, d * 0.94], "$", { seg: 40 }),
    ];
  }
  if (stage === "bancada") {
    const lado = 2 * (cena?.meioLado || 1) + 0.12, m = lado / 2;
    const grade = [];
    for (let k = 1; k < 5; k++) {
      const v = -m + 0.06 + (k * (lado - 0.12)) / 5;
      grade.push(caixa([v, 0.003, 0], [0.012, 0.006, lado - 0.14], "#d5d0c4", { liso: true }), caixa([0, 0.003, v], [lado - 0.14, 0.006, 0.012], "#d5d0c4", { liso: true }));
    }
    const perna = elev - 0.18;
    return [
      caixa([0, -0.05, 0], [lado, 0.1, lado], "$"), caixa([0, -0.14, 0], [lado - 0.16, 0.08, lado - 0.16], "$-"), ...grade,
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => caixa([a * (m - 0.12), -0.18 - perna / 2, b * (m - 0.12)], [0.1, perna, 0.1], "#b9b3a6")),
    ];
  }
  if (stage === "cozinha" || stage === "sala") return [caixa([0, -elev / 2, 0], [L, elev, L], "$"), ...pecasDoComodo(stage)];
  return [];
}

function pecasDoPalco(stage, tema, raioDisco, cena) {
  if (FLOATING_STAGES.includes(stage) || stage === "nenhum") return [];
  switch (tema.palco) {
    case "nenhum":
      return [];
    case "linha":
      return [caixa([0, -0.014, 0], [stage === "chao" ? 5 : 3.1, 0.028, 0.028], tema.tinta, { cru: true })];
    case "laje":
      if (stage === "chao") return [cilindro([0, -0.02, 0], [5.6, 0.04, 5.6], "$", { seg: 48 })];
      if (stage === "mesa") return [cilindro([0, -0.05, 0], [2.3, 0.1, 2.3], "$", { seg: 40 })];
      return [caixa([0, -0.05, 0], [L, 0.1, L], "$")];
    case "pedestal":
      return [
        caixa([0, -0.04, 0], [2.2, 0.08, 2.2], "#3a342d", { cru: true }), caixa([0, -0.62, 0], [2.0, 1.08, 2.0], "#211d19", { cru: true }), caixa([0, -1.2, 0], [2.26, 0.1, 2.26], "#3a342d", { cru: true }),
        caixa([0, -0.42, 1.006], [0.74, 0.3, 0.012], "#b8924e", { cru: true }), caixa([0, -0.42, 1.014], [0.62, 0.2, 0.008], "#e7c37a", { cru: true }),
      ];
    case "aberto":
      // o chão do mundo vem da Maquete; aqui só o móvel ou o cômodo, que ficam em cima dele (a cena sobe `elev`)
      return pecasDoMovel(stage, cena);
    case "disco": {
      // o disco abraça o que está em cena (objeto herói grande, câmera perto), em vez de um tamanho fixo
      // estúdio escuro: tampo quase preto e só a borda acesa, para o vidro dos objetos brilhar por contraste
      const d = 2 * (raioDisco || 1.25);
      return [
        cilindro([0, -0.03, 0], [d, 0.06, d], "#0d1533", { seg: 64, cru: true, m: "luz" }),
        anel([0, 0, 0], [d, 0.018, d], "#9cc2ff", { seg: 64, cru: true, m: "luz", tubo: 0.018, liso: true }),
        anel([0, -0.004, 0], [d * 0.72, 0.008, d * 0.72], "#3b5aa8", { seg: 64, cru: true, m: "luz", tubo: 0.008, liso: true }),
      ];
    }
    default:
      return pecasDoBloco(stage);
  }
}

/** Manchas mais claras e mais escuras no chão do mundo aberto, na altura `-elev` (o chão fica abaixo do móvel). */
function manchasDoChao(elev) {
  return Array.from({ length: 9 }, (_, k) => {
    const a = k * 2.39996, r = 1.6 + (k % 5) * 1.9 + (k > 4 ? 1.2 : 0);
    return cilindro([Math.cos(a) * r, -elev + 0.002 + k * 0.0004, Math.sin(a) * r], [2.2 + (k % 3) * 1.3, 0.004, 1.5 + (k % 4) * 0.8], k % 2 ? "$~" : "$^", { seg: 9, liso: true, r: [0, k * 37, 0] });
  });
}

/** De que lugar é o chão (para escolher o cenário em volta): o palco, ou o lugar cuja cor o móvel herdou. */
function lugarDe(stage, chaoMundo) {
  if (CHAO_ABERTO[stage]) return stage;
  return Object.keys(CHAO_ABERTO).find((k) => CHAO_ABERTO[k] === chaoMundo) ?? "chao";
}

/** O que cresce em volta da cena no mundo aberto, por palco: nomes de props da biblioteca. */
const ARREDORES = { terra: ["arvore", "pinheiro", "arvore", "pedra"], chao: ["arvore", "pinheiro", "flor", "pedra"], deserto: ["pedra", "pedra", "montanha"], neve: ["pinheiro", "pinheiro", "pedra"], cidade: ["predio", "casa", "arvore"] };

/**
 * Props espalhados num anel em volta da cena, só atrás e dos lados (nunca entre a câmera e a maquete). Nenhum
 * nasce em cima de uma maquete vizinha (`vizinhos`: onde ficam a cena anterior e a seguinte, relativo a esta):
 * as maquetes de uma viagem ficam a 4,6 de distância e o anel vai até 5,9, então sem isso a pedra da próxima
 * cena aparecia no meio desta, por cima do que estava lá, no começo do deslizar.
 */
function arredoresDe(stage, i, camYawGraus, vizinhos = []) {
  const nomes = ARREDORES[stage];
  if (!nomes) return [];
  const frente = (camYawGraus * Math.PI) / 180; // direção da câmera no chão
  const out = [];
  for (let k = 0; k < 14 && out.length < 9; k++) {
    const a = frente + Math.PI * (0.42 + rnd(`arr${i}`, k) * 1.16) * (k % 2 ? 1 : -1);
    const r = 2.1 + rnd(`arr${i}r`, k) * 3.8;
    const nome = nomes[Math.floor(rnd(`arr${i}n`, k) * nomes.length)];
    const def = PROPS.find((p) => p.nome === nome);
    if (!def) continue;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    const s = (nome === "montanha" ? 1.6 : nome === "predio" ? 1.1 : 0.62) * (0.7 + rnd(`arr${i}s`, k) * 0.6);
    const meia = (Math.max(def.fit.dims[0], def.fit.dims[2]) * s) / 2;
    // nem em cima da vizinha, nem entre ela e a câmera (de lá a câmera olha na mesma direção, `frente`)
    const tapa = (v) => {
      if (Math.abs(v[1]) >= 1) return false;
      const qx = x - v[0], qz = z - v[2];
      const junto = Math.sin(frente) * qx + Math.cos(frente) * qz, lado = Math.abs(Math.cos(frente) * qx - Math.sin(frente) * qz);
      return Math.hypot(qx, qz) < L / 2 + 0.6 + meia || (junto > 0 && junto < 9 && lado < L / 2 + 0.5 + meia);
    };
    if (vizinhos.some(tapa)) continue;
    out.push({ def, x, z, s, yaw: rnd(`arr${i}y`, k) * 360 });
  }
  return out;
}

/** Cenário próprio de alguns estilos, por baixo do palco: tapete de corte, livro aberto, piso da galeria. */
function pecasDoCenario(tema, stage) {
  const flutua = FLOATING_STAGES.includes(stage);
  if (tema.cenario === "tapete" && !flutua) {
    const y = stage === "nenhum" || stage === "chao" || stage === "mesa" ? (stage === "mesa" ? -0.5 : 0) : stage === "bancada" ? -0.84 : -0.94;
    const linhas = [];
    for (let v = -6; v <= 6; v += 0.75) {
      linhas.push(caixa([v, y + 0.003, 0], [0.022, 0.006, 13], "#5cc08a", { cru: true, liso: true }), caixa([0, y + 0.003, v], [13, 0.006, 0.022], "#5cc08a", { cru: true, liso: true }));
    }
    return [caixa([0, y - 0.05, 0], [13, 0.1, 13], "#2f9e63", { cru: true }), ...linhas];
  }
  if (tema.cenario === "livro" && !flutua) {
    const y = stage === "nenhum" || stage === "chao" ? 0 : -0.1;
    return [
      caixa([-1.82, y - 0.04, 0], [3.6, 0.08, 4.8], "#f3e9d2", { cru: true }), caixa([1.82, y - 0.04, 0], [3.6, 0.08, 4.8], "#efe3c8", { cru: true }),
      caixa([0, y - 0.03, 0], [0.05, 0.062, 4.8], "#cdbb93", { cru: true }),
      caixa([0, y - 0.15, 0], [7.36, 0.14, 4.9], "#d9c9a4", { cru: true }), caixa([0, y - 0.26, 0], [7.6, 0.08, 5.14], "#27447a", { cru: true }),
    ];
  }
  if (tema.palco === "pedestal" && !flutua) {
    return [cilindro([0, -1.3, 0], [11, 0.1, 11], "#24160d", { cru: true, seg: 40 }), cilindro([0, -1.245, 0], [4.6, 0.01, 4.6], "#3d281a", { cru: true, seg: 40 })];
  }
  return [];
}

const CHAO = new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2);
const NUVEM = PROPS.find((p) => p.nome === "nuvem");

function Modelo({ pecas, tema, mats, obj, semente, sombra = true }) {
  const m = useMemo(() => (pecas.length ? montarModelo(pecas, tema, obj, { encaixar: false, semente }) : null), [pecas, tema, obj, semente]);
  if (!m) return null;
  const ct = tema.contorno;
  return (
    <>
      {m.base && <mesh geometry={m.base} material={mats.base} receiveShadow castShadow={sombra} />}
      {m.luz && <mesh geometry={m.luz} material={mats.luz} />}
      {m.vidro && <mesh geometry={m.vidro} material={mats.vidro} renderOrder={2} />}
      {m.casco && ct?.casco > 0 && <mesh geometry={m.casco} material={mats.casco(m.linha)} />}
      {m.vincos && ct?.vincos > 0 && <Tracos pontos={m.vincos} material={mats.linha(m.linha, ct.vincos, ct.tracejado ? { dashed: true, dashSize: ct.tracejado[0], gapSize: ct.tracejado[1] } : {})} tracejado={!!ct.tracejado} />}
    </>
  );
}

export function Palco({ cena, tema, mats, t }) {
  const stage = cena.stage;
  const chao = cleanHex(cena.ground);
  const obj = useMemo(() => ({ main: chao || (tema.palco === "aberto" && TOPO_ABERTO[stage]) || TOPO[stage] || TOPO.nenhum, explicit: !!chao, custom: false }), [chao, stage, tema]);
  const pecas = useMemo(() => pecasDoPalco(stage, tema, cena.raioDisco, cena), [stage, tema, cena]);
  // mundo aberto: manchas no chão do mundo (que fica `elev` abaixo da maquete) para ele não parecer uma cartolina lisa
  const manchas = useMemo(() => (tema.palco === "aberto" && cena.chaoMundo ? manchasDoChao(cena.elev ?? 0) : []), [tema, cena]);
  const corDoChao = useMemo(() => ({ main: cena.chaoMundo || TOPO.chao, explicit: false, custom: false }), [cena.chaoMundo]);
  const cenario = useMemo(() => pecasDoCenario(tema, stage), [tema, stage]);
  const neutro = useMemo(() => ({ main: tema.neutro, explicit: false, custom: false }), [tema]);
  const flutua = FLOATING_STAGES.includes(stage);
  // nuvens de fundo no palco "céu": dão escala e profundidade sem pedir nada à IA
  const nuvens = useMemo(() => {
    if (stage !== "ceu" || !NUVEM) return [];
    return [0, 1, 2, 3].map((i) => ({
      x: (i % 2 ? 1 : -1) * (1.5 + rnd(`${cena.i}n`, i) * 0.9), y: -0.6 + i * 0.75 + rnd(`${cena.i}y`, i) * 0.3, z: -1.6 - rnd(`${cena.i}z`, i) * 1.4, s: 0.7 + rnd(`${cena.i}s`, i) * 0.5,
    }));
  }, [stage, cena.i]);
  const branco = useMemo(() => ({ main: "#ffffff", explicit: false, custom: false }), []);
  const arredores = useMemo(() => (tema.palco === "aberto" && cena.chaoMundo ? arredoresDe(lugarDe(stage, cena.chaoMundo), cena.i, tema.cam.yaw, cena.vizinhos) : []), [tema, stage, cena.i, cena.chaoMundo, cena.vizinhos]);
  // a cena que chega numa viagem é montada uns 0,4 s antes do corte (t < 0): o cenário em volta cresce em vez de pipocar
  const cresce = easeOut(prog(t, -0.42, -0.12));
  // sem bloco por baixo, um plano invisível ainda recebe a sombra: o objeto não fica "colado" no fundo
  // (só se algo estiver no chão: a sombra de um objeto que flutua longe do chão parece sujeira)
  const apanhaSombra = mats.sombra && !flutua && (pecas.length === 0 || tema.palco === "linha") && !cenario.length && cena.objetos.some((o) => o.y < 0.08);
  return (
    <>
      <Modelo pecas={pecas} tema={tema} mats={mats} obj={obj} semente={`palco${cena.i}`} />
      {cenario.length > 0 && <Modelo pecas={cenario} tema={tema} mats={mats} obj={neutro} semente="cenario" sombra={false} />}
      {apanhaSombra && <mesh geometry={CHAO} material={mats.sombra} position={[0, 0.001, 0]} receiveShadow />}
      {manchas.length > 0 && <Modelo pecas={manchas} tema={tema} mats={mats} obj={corDoChao} semente={`manchas${cena.i}`} sombra={false} />}
      {cresce > 0.01 && arredores.map((a, i) => (
        <group key={`a${i}`} position={[a.x, -(cena.elev ?? 0), a.z]} rotation={[0, (a.yaw * Math.PI) / 180, 0]} scale={a.s * cresce}>
          <Arredor def={a.def} tema={tema} mats={mats} />
        </group>
      ))}
      {nuvens.map((n, i) => (
        <group key={i} position={[n.x + Math.sin(t * 0.25 + i) * 0.12, n.y, n.z]} scale={n.s}>
          <NuvemDeFundo tema={tema} mats={mats} obj={branco} />
        </group>
      ))}
    </>
  );
}

function Arredor({ def, tema, mats }) {
  const obj = useMemo(() => ({ main: def.cor, explicit: false, custom: false }), [def]);
  const m = useMemo(() => montarModelo(def.pecas, tema, obj), [def, tema, obj]);
  return (
    <>
      {m.base && <mesh geometry={m.base} material={mats.base} castShadow receiveShadow />}
      {m.luz && <mesh geometry={m.luz} material={mats.luz} />}
    </>
  );
}

function NuvemDeFundo({ tema, mats, obj }) {
  const m = useMemo(() => montarModelo(NUVEM.pecas, tema, obj), [tema, obj]);
  const ct = tema.contorno;
  return (
    <>
      {m.base && <mesh geometry={m.base} material={mats.base} />}
      {m.casco && ct?.casco > 0 && <mesh geometry={m.casco} material={mats.casco(m.linha)} />}
      {m.vincos && ct?.vincos > 0 && <Tracos pontos={m.vincos} material={mats.linha(m.linha, ct.vincos)} />}
    </>
  );
}
