// O "diretor": lê o grafo de cenas e responde, para qualquer instante, onde está a câmera,
// que cenas estão montadas, como está a transição e qual é o fundo. Tudo função pura do tempo
// (o Remotion desenha os quadros em paralelo e fora de ordem). Sem React aqui.
//
// As cenas vivem num mundo só: transições de viagem (deslizar, subir, descer) põem a próxima
// maquete ao lado, acima ou abaixo, e a câmera voa de uma para a outra num plano contínuo.
import * as THREE from "three";
import { findProp } from "../props/index.js";
import { fit } from "../props/pecas.js";
import { FLOATING_STAGES, INDOOR_STAGES, TRANSITION_MAX_SHARE, TRANSITION_WINDOW, castDe } from "../vocab.js";
import { DIMS_PERSONAGEM } from "./boneco-pecas.js";
import { RAD, add3, clamp, cleanHex, easeIn, easeInOut, easeOut, easeOutBack, lerp, lerp3, lerpAng, luma, prog, smooth } from "../lib/util.js";

export const TELA = { w: 1080, h: 1920 };
/** Faixas da tela (px): o topo e a base ficam sob a interface dos apps; o título e a legenda têm lugar marcado. */
export const ZONAS = { seguroTopo: 220, seguroBase: 380, seguroDireita: 140, tituloTopo: 250, maqueteTopo: 470, maqueteTopoSemTitulo: 320, maqueteBase: 1310, legendaCentro: 1440 };

const VIAGEM = { deslizar: 1, subir: 1, descer: 1 };
/** Distância (unidades do mundo) entre maquetes vizinhas numa transição de viagem. */
const VAO = { lado: 4.6, alto: 6.2 };
const BLOCOS = { terra: 1, deserto: 1, neve: 1, agua: 1, cidade: 1, bancada: 1, cozinha: 1, sala: 1 };
export const LADO_DO_BLOCO = 2.4;
/** Altura das paredes dos cômodos (`cozinha`, `sala`): baixas, para não esconder nada nem subir até o título. */
export const ALTURA_PAREDE = 0.36;
/** O palco pode sair pelas laterais da tela até este tanto (px por lado): quem enche o quadro é o herói, não o bloco. */
const SANGRIA_PX = 150;
/** Fração do bloco que precisa caber na largura no enquadramento "estável" (o resto pode sangrar). */
const SANGRIA_BLOCO = 0.72;
/** O maior objeto da cena (ou o `focus`) mira esta fração da largura da tela, se tudo ainda couber. */
const ALVO_HEROI = 0.45;
/** No fim de um `aproximar` (e no começo de um `afastar`) o assunto ocupa esta fração da largura da tela. */
const ALVO_FECHADO = 0.58;
/** O plano fechado é pelo menos isto mais perto que o aberto: o movimento sempre se vê. */
const PASSO_FECHADO = 0.68;
/** ...e no máximo isto: mais perto que a metade do aberto o assunto pequeno vira macro e o resto sai cortado. */
const FECHADO_MIN = 0.5;
/** No plano fechado, o miolo (esta fração da caixa) do que é citado sem ser o assunto precisa aparecer. */
const MIOLO = 0.5;
/** ...mas esse miolo cede antes do movimento: o fechado fica a no máximo isto do aberto por causa dele. */
const PASSO_MIOLO = 0.75;
/** O palco pode descer até este tanto (px) por trás da legenda; os objetos, não. */
const SANGRIA_BASE = 180;
/** Objetos que entram até este instante (s) contam desde o corte: a câmera não se mexe por causa deles. */
const ENTRA_CEDO = 0.6;

/**
 * Mundo aberto (Mundo 3D): um chão só, até o horizonte, para o vídeo inteiro. Móveis e cômodos ficam
 * EM CIMA desse chão (a maquete sobe `elev`), e a cor do chão só muda quando a história muda de lugar.
 */
export const CHAO_ABERTO = { terra: "#58ad57", chao: "#58ad57", neve: "#eef5fb", agua: "#3f9fe0", deserto: "#ecc98a", cidade: "#5a5f6e" };
const ELEVACAO = { mesa: 0.42, bancada: 0.5, cozinha: 0.1, sala: 0.1 };

/** O que é cada objeto: peças, medidas (maior lado = 1) e cor principal. Nunca falha: nome estranho vira uma esfera. */
export function infoDoObjeto(o, tema) {
  const cor = cleanHex(o.color);
  if (o.kind === "figura") return { tipo: "figura", emoji: o.name, pecas: null, dims: [0.9, 1, 0.08], main: cor, explicit: !!cor, custom: false, frente: true };
  // marcador invisível: só um brilho enquanto uma etiqueta ou um efeito o usa (three/Objeto.jsx)
  if (o.kind === "ponto") return { tipo: "ponto", pecas: null, dims: [1, 1, 1], main: cor || tema.destaque, explicit: !!cor, custom: false, frente: true };
  if (o.kind === "personagem") {
    const c = castDe(o.name);
    return { tipo: "personagem", cast: c, pecas: null, dims: DIMS_PERSONAGEM, main: cor || c.roupa, explicit: !!cor, custom: false, frente: true };
  }
  if (o.kind === "modelo" && Array.isArray(o.parts) && o.parts.length) {
    return { tipo: "modelo", pecas: o.parts, dims: fit(o.parts).dims, main: cor || tema.neutro, explicit: !!cor, custom: true, frente: false };
  }
  const def = findProp(o.name);
  if (def) return { tipo: "prop", pecas: def.pecas, dims: def.fit.dims, main: cor || def.cor, explicit: !!cor, custom: false, frente: !!def.frente };
  return { tipo: "modelo", pecas: [{ shape: "esfera", p: [0, 0.5, 0], s: [1, 1, 1], r: [0, 0, 0], color: "" }], dims: [1, 1, 1], main: cor || tema.destaque, explicit: true, custom: true, frente: false };
}

/** Cor de céu de uma cena: a pedida pela IA, a do palco (céu, espaço) ou a da vez no estilo. */
function ceuDaCena(c, i, tema) {
  const pedida = cleanHex(c.sky);
  if (pedida) return pedida;
  if (c.stage === "espaco") return "#0b1030";
  if (c.stage === "ceu") return "#7cc4ff";
  return tema.ceus[i % tema.ceus.length] || "";
}

/** Altura (px) reservada ao número de destaque, logo abaixo do título. */
function alturaDoStat(tema, titulo) {
  return Math.round(tema.stat.tam * escalaDoStat(titulo) * 0.92 + (tema.stat.rotulo?.tam ?? 36) * 1.5 + 34);
}
/** O título vai em duas linhas? (mesma regra do overlay/Titulo.jsx) */
export const tituloEmDuasLinhas = (titulo) => {
  const txt = String(titulo ?? "").trim();
  return txt.length > 15 && /\s/.test(txt);
};
/** Com título por cima, o número de destaque encolhe para sobrar tela para a maquete (mais ainda sob um título de duas linhas). */
export const escalaDoStat = (titulo) => (!String(titulo ?? "").trim() ? 1 : tituloEmDuasLinhas(titulo) ? 0.6 : 0.72);

/** Quanto o palco desce abaixo do chão (entra no enquadramento para a base não invadir a legenda). */
function fundoDoPalco(stage, tema) {
  if (FLOATING_STAGES.includes(stage) || stage === "nenhum" || stage === "chao") return 0;
  switch (tema.palco) {
    case "nenhum": case "linha": return 0;
    case "aberto": return stage === "mesa" || stage === "bancada" ? 0.15 : INDOOR_STAGES.includes(stage) ? 0.1 : 0; // o móvel pode descer por trás da legenda
    case "laje": return 0.1;
    case "pedestal": return 0.7;
    case "disco": return 0.12;
    default: return stage === "mesa" ? 0.5 : stage === "bancada" ? 0.6 : 0.45; // a ponta de baixo do bloco pode entrar um pouco na faixa da legenda
  }
}

function limites(c, objetos, temPalco, fundo, tetoSuave) {
  const flutua = FLOATING_STAGES.includes(c.stage);
  let xmin = Infinity, xmax = -Infinity, zmin = Infinity, zmax = -Infinity, ymin = flutua ? Infinity : -fundo, ymax = flutua ? -Infinity : 0.9;
  const discos = [];
  for (const o of objetos) {
    const [w, h, d] = o.info.dims;
    const r = (Math.max(w, d) * o.size) / 2;
    // objetos que orbitam varrem um círculo em volta do centro
    const orb = o.motion === "orbitar" ? Math.hypot(o.x, o.z) : null;
    const x = orb != null ? 0 : o.x, z = orb != null ? 0 : o.z, raio = orb != null ? orb + r : r;
    xmin = Math.min(xmin, x - raio); xmax = Math.max(xmax, x + raio);
    zmin = Math.min(zmin, z - raio); zmax = Math.max(zmax, z + raio);
    ymin = Math.min(ymin, o.y); ymax = Math.max(ymax, o.y + h * o.size + (o.motion === "quicar" ? 0.15 : 0));
    discos.push({ x, z, r: raio });
  }
  const bloco = c.raioDisco ? c.raioDisco : c.meioLado ? c.meioLado : temPalco && BLOCOS[c.stage] ? LADO_DO_BLOCO / 2 : temPalco && c.stage === "mesa" ? 1.1 : 0;
  if (bloco) {
    xmin = Math.min(xmin, -bloco); xmax = Math.max(xmax, bloco); zmin = Math.min(zmin, -bloco); zmax = Math.max(zmax, bloco);
  }
  if (!Number.isFinite(xmin)) { xmin = -1; xmax = 1; zmin = -1; zmax = 1; }
  if (!Number.isFinite(ymin)) { ymin = 0; ymax = 1; }
  // o que está no ar (sol, nuvens) pesa menos no enquadramento: pode passar por trás do título
  if (!flutua && tetoSuave && ymax > 1.2) ymax = 1.2 + (ymax - 1.2) * 0.5;
  if (ymax - ymin < 0.6) ymax = ymin + 0.6;
  // maquetes em bloco ficam centradas no bloco; as soltas, no que há em cena
  const centro = bloco ? [0, (ymin + ymax) / 2, 0] : [(xmin + xmax) / 2, (ymin + ymax) / 2, (zmin + zmax) / 2];
  return { centro, ymin, ymax, discos, bloco, quadrado: !!(bloco && BLOCOS[c.stage] && !c.raioDisco), paredes: !!(temPalco && c.paredes) };
}

/** Distância para a maquete caber na zona útil do quadro, vista de (yaw, pitch). */
function distancia(c, yawGraus, pitchGraus, fov) {
  const { lim, zona } = c;
  const cy = Math.cos(yawGraus * RAD), sy = Math.sin(yawGraus * RAD);
  let hw = 0.5, hd = 0.5;
  for (const d of lim.discos) {
    const dx = d.x - lim.centro[0], dz = d.z - lim.centro[2];
    hw = Math.max(hw, Math.abs(dx * cy - dz * sy) + d.r);
    hd = Math.max(hd, Math.abs(dx * sy + dz * cy) + d.r);
  }
  if (lim.bloco) {
    // o bloco não precisa caber inteiro: pode sair um pouco pelas bordas (os pontos de controle seguram o título)
    const q = (lim.quadrado ? Math.abs(cy) + Math.abs(sy) : 1) * SANGRIA_BLOCO;
    hw = Math.max(hw, lim.bloco * q);
    hd = Math.max(hd, lim.bloco * q);
  }
  const p = pitchGraus * RAD;
  const hh = ((lim.ymax - lim.ymin) / 2) * Math.cos(p) + hd * Math.sin(p);
  const tv = Math.tan((fov * RAD) / 2), th = tv * (TELA.w / TELA.h);
  return Math.max(hw / (th * 0.9), hh / (tv * zona.frac), 2.2);
}

/** A maior distância ao longo do giro da câmera (yaw ± giro): o enquadramento não "respira" nem corta as bordas. */
function distanciaEstavel(c, yaw, giro, pitch, fov, folga = 0) {
  const d = Math.max(distancia(c, yaw - giro, pitch, fov), distancia(c, yaw, pitch, fov), distancia(c, yaw + giro, pitch, fov));
  return d * (1 + folga);
}

/** Faixa da tela em que objetos podem aparecer (px): fora do título, da legenda e da interface do app à direita. */
const QUADRO = { esquerda: 44, direita: TELA.w - 124, base: ZONAS.maqueteBase + 14 };

/**
 * Pontos de controle do enquadramento, no espaço da maquete: as quinas de cada objeto (com folga
 * para o movimento contínuo). A câmera garante que todos caiam dentro da faixa útil da tela.
 */
/**
 * Altura de onde a seta "só com origem" aponta para `de`: o topo dele, ou o de algo posto em cima dele
 * bem no eixo da seta (o magnetron sobre o micro-ondas). O que está em cima mas de lado não conta:
 * senão a seta flutua alto, apontando para o vazio. Usada pelo Efeitos.jsx, pela câmera e pelas etiquetas.
 */
export function tetoDaSeta(objetos, de) {
  let teto = de.y + de.info.dims[1] * de.size;
  for (const o of objetos) {
    if (o === de || o.y < de.y + 0.02 || o.motion === "orbitar") continue;
    if (Math.hypot(o.x - de.x, o.z - de.z) > (Math.max(o.info.dims[0], o.info.dims[2]) * o.size) / 2 + 0.06) continue;
    teto = Math.max(teto, o.y + o.info.dims[1] * o.size);
  }
  return teto;
}

function pontosDe(objetos, lim, efeitos) {
  const pts = [];
  const add = (id, x, y, z) => pts.push({ id, p: [x, y, z] });
  // o tampo do palco também precisa caber (ele pode descer um pouco mais, por trás da legenda)
  if (lim?.bloco) {
    const n = lim.quadrado ? 4 : 10;
    for (let k = 0; k < n; k++) {
      const a = lim.quadrado ? Math.PI / 4 + (k * Math.PI) / 2 : (k / n) * Math.PI * 2;
      const r = lim.quadrado ? lim.bloco * Math.SQRT2 : lim.bloco;
      pts.push({ id: "", palco: true, p: [Math.cos(a) * r, 0, Math.sin(a) * r] });
    }
    // cômodo: o alto das duas paredes do fundo (-x e -z) também conta
    if (lim.paredes) {
      const m = lim.bloco;
      for (const [x, z] of [[-m, -m], [m, -m], [-m, m]]) pts.push({ id: "", palco: true, p: [x, ALTURA_PAREDE, z] });
    }
  }
  for (const o of objetos) {
    const [w, h, d] = o.info.dims;
    const s = o.size * (o.motion === "pulsar" ? 1.06 : 1);
    const figura = o.info.tipo === "figura";
    const folga = o.motion === "quicar" ? 0.17 * o.size : o.motion === "flutuar" ? 0.04 * (0.7 + o.size) : 0.02;
    const y0 = o.y - (figura ? 0.08 * s : 0), y1 = o.y + (figura ? 1.18 : h) * s + folga;
    if (o.motion === "orbitar") {
      const R = Math.hypot(o.x, o.z) + (Math.max(w, d) * s) / 2;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        add(o.id, Math.cos(a) * R, y0, Math.sin(a) * R);
        add(o.id, Math.cos(a) * R, y1, Math.sin(a) * R);
      }
      continue;
    }
    if (o.info.frente || figura) {
      // vira para a câmera: vale o círculo que ele varre
      const r = figura ? 0.55 * s : (Math.max(w, d) * s) / 2;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        add(o.id, o.x + Math.cos(a) * r, y0, o.z + Math.sin(a) * r);
        add(o.id, o.x + Math.cos(a) * r, y1, o.z + Math.sin(a) * r);
      }
      continue;
    }
    const cy = Math.cos(o.yaw * RAD), sy = Math.sin(o.yaw * RAD);
    for (const ux of [-0.5, 0.5]) {
      for (const uz of [-0.5, 0.5]) {
        const lx = ux * w * s, lz = uz * d * s;
        const px = o.x + lx * cy + lz * sy, pz = o.z - lx * sy + lz * cy; // mesma rotação em y do three
        add(o.id, px, y0, pz);
        add(o.id, px, y1, pz);
      }
    }
  }
  // a seta que só tem origem desce do alto sobre o objeto (e sobre o que estiver em cima dele): a haste
  // vai até ~0,6 acima desse topo e também não pode entrar no título (mesma conta do Efeitos.jsx)
  for (const ef of Array.isArray(efeitos) ? efeitos : []) {
    if (ef?.kind !== "seta" || !ef.from || ef.to) continue;
    const de = objetos.find((o) => o.id === ef.from);
    if (!de) continue;
    pts.push({ id: de.id, p: [de.x, tetoDaSeta(objetos, de) + 0.6, de.z], efeito: true });
  }
  return pts;
}

/**
 * Quanto cada coisa exige de distância da câmera (olhando para `alvo` de yaw/pitch) para ficar entre o título e a
 * legenda, e dentro das bordas. Conta exata da projeção: na direção da câmera o deslocamento na tela de um ponto
 * cai com 1/(dist − profundidade), então cada ponto dá uma distância mínima em forma fechada.
 * Devolve { palco, ids: Map(id → distância) }: o palco (que pode sangrar pelas laterais e descer por trás da
 * legenda) e cada objeto separado, para a câmera pesar quem já entrou em cena (minimaEm).
 * `so` (plano fechado): só esses ids contam, na largura e na altura; o palco e os outros objetos podem sair do quadro.
 * Pode ser um Map(id → fração): com fração < 1 basta caber o miolo do objeto (os pontos puxados para o centro dele).
 */
function exigencias(c, alvo, yawGraus, pitchGraus, fov, so = null) {
  const ids = new Map();
  let palcoD = 0;
  const pts = c.pontos;
  if (!pts || !pts.length) return { palco: 0, ids };
  const y = yawGraus * RAD, t = pitchGraus * RAD;
  const Z = [Math.sin(y) * Math.cos(t), Math.sin(t), Math.cos(y) * Math.cos(t)];
  const l = Math.hypot(Z[0], Z[2]) || 1;
  const X = [Z[2] / l, 0, -Z[0] / l];
  const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
  const F = TELA.h / 2 / Math.tan((fov * RAD) / 2);
  const acima = Math.max(60, c.zona.centro - c.zona.topo), abaixo = Math.max(60, QUADRO.base - c.zona.centro);
  const esq = TELA.w / 2 - QUADRO.esquerda, dir = QUADRO.direita - TELA.w / 2;
  for (const { id, p: p0, palco, efeito } of pts) {
    if (so && (palco || !so.has(id))) continue;
    const f = so instanceof Map ? so.get(id) : 1;
    const m = f < 1 ? c.centros?.get(id) : null;
    const p = m ? [m[0] + (p0[0] - m[0]) * f, m[1] + (p0[1] - m[1]) * f, m[2] + (p0[2] - m[2]) * f] : p0;
    const qx = p[0] - alvo[0], qy = p[1] - alvo[1], qz = p[2] - alvo[2];
    const xc = qx * X[0] + qy * X[1] + qz * X[2];
    const yc = qx * Y[0] + qy * Y[1] + qz * Y[2];
    const zr = qx * Z[0] + qy * Z[1] + qz * Z[2];
    let precisa = yc > 0 ? (F * yc) / acima : (F * -yc) / (abaixo + (palco ? SANGRIA_BASE : 0));
    // o palco pode sangrar pelas laterais (SANGRIA_PX); os objetos, não
    if (palco) precisa = Math.max(precisa, xc > 0 ? (F * xc) / (dir + SANGRIA_PX) : (F * -xc) / (esq + SANGRIA_PX));
    else if (!efeito) precisa = Math.max(precisa, xc > 0 ? (F * xc) / dir : (F * -xc) / esq);
    const d = Math.max(zr + precisa, zr + 0.4);
    if (palco) palcoD = Math.max(palcoD, d);
    else ids.set(id, Math.max(ids.get(id) ?? 0, d));
  }
  return { palco: palcoD, ids };
}

/** Quanto um objeto já pesa no enquadramento no instante t (0..1): a câmera abre espaço quando ele chega, não antes. */
function pesoEm(c, id, t) {
  const o = c.objetos.find((x) => x.id === id);
  if (!o || o.enter === "nenhuma" || o.at <= ENTRA_CEDO) return 1;
  return smooth(prog(t, o.at - 0.2, o.at + 0.5));
}

/**
 * Menor distância em que tudo o que já entrou cabe (o palco sempre). Quem está entrando pesa aos poucos (0 → 1
 * em 0,7 s em volta do `at`): a câmera recua suave para dar lugar, em vez de reservar desde o corte o espaço de
 * um objeto que só chega no fim da cena (a abertura ficava vazia e de longe).
 */
function minimaEm(c, t, alvo, yaw, pitch, fov) {
  const { palco, ids } = exigencias(c, alvo, yaw, pitch, fov);
  let base = palco;
  const pesos = new Map();
  for (const [id, d] of ids) {
    const w = pesoEm(c, id, t);
    pesos.set(id, w);
    if (w >= 1) base = Math.max(base, d);
  }
  let m = base;
  for (const [id, d] of ids) {
    const w = pesos.get(id);
    if (w > 0 && w < 1) m = Math.max(m, base + (d - base) * w);
  }
  return m;
}

/** Centro do enquadramento no instante t: o do que já está em cena, deslizando quando algo novo entra. */
function centroEm(c, t) {
  const est = c.estados;
  if (!est || !est.length) return [...c.lim.centro];
  const r = [...est[0].centro];
  for (let k = 1; k < est.length; k++) {
    const w = smooth(prog(t, est[k].t - 0.2, est[k].t + 0.5));
    if (w <= 0) continue;
    for (let q = 0; q < 3; q++) r[q] += (est[k].centro[q] - est[k - 1].centro[q]) * w;
  }
  return r;
}

/** Altura (px) que o título ocupa, pelo número de linhas e pelo jeito do estilo. */
function alturaDoTitulo(titulo, tema) {
  const txt = String(titulo ?? "").trim();
  if (!txt) return 0;
  const T = tema.titulo;
  const linhas = tituloEmDuasLinhas(txt) ? 2 : 1;
  const extra = { ficha: 44, cartaz: 34, pecas: linhas * 26, fita: T.tam * 0.5, faixa: T.tam * 0.48, etiqueta: T.tam * 0.62, sublinhado: 20 }[T.variante] ?? (T.filete ? 22 : 0);
  return Math.round(linhas * T.tam * 1.06 + extra);
}

/** Quantos ids de objetos a cena repete da anterior (0..1): mede se é "o mesmo lugar". */
function repete(c, ant) {
  if (!ant) return 0;
  const ids = new Set((ant.objects ?? []).map((o) => o.id));
  const meus = (c.objects ?? []).map((o) => o.id);
  const menor = Math.min(meus.length, ids.size);
  return menor ? meus.filter((id) => ids.has(id)).length / menor : 0;
}

/** O herói da cena (para o enquadramento): o `focus`, ou o maior objeto que não está no céu. */
function heroiDe(objetos, foco, flutua) {
  if (foco) return foco;
  let melhor = null, m = 0;
  for (const o of objetos) {
    if ((!flutua && o.y > 0.8) || o.info.tipo === "ponto") continue;
    const [w, h, d] = o.info.dims;
    const v = Math.max(w, d, h * 0.75) * o.size;
    if (v > m) { m = v; melhor = o; }
  }
  return melhor;
}

/** Objeto em que o marcador `ponto` está (o de contorno mais próximo que o contém, com folga), ou null. */
function hospedeDe(objetos, m) {
  let melhor = null, dm = Infinity;
  for (const o of objetos) {
    if (o === m || o.info.tipo === "ponto") continue;
    const [w, h, d] = o.info.dims;
    const hx = (Math.max(w, d) * o.size) / 2 + 0.2;
    if (Math.abs(m.x - o.x) > hx || Math.abs(m.z - o.z) > hx || m.y < o.y - 0.1 || m.y > o.y + h * o.size + 0.1) continue;
    const dd = Math.hypot(m.x - o.x, m.z - o.z);
    if (dd < dm) { dm = dd; melhor = o; }
  }
  return melhor;
}

/**
 * Prepara o grafo para ser consultado por tempo. `duracao` em segundos.
 * `capa`: a imagem parada não tem etiquetas, então o marcador (`ponto`) só brilha para os efeitos.
 */
export function prepararMundo(graph, tema, duracao, capa = false) {
  const lista = (Array.isArray(graph?.scenes) ? graph.scenes : []).filter((s) => s && Number.isFinite(s.start));
  const brutas = lista.length ? lista : [{ start: 0, end: duracao, title: "", stage: "nenhum", ground: "", sky: "", camera: "orbita", focus: "", objects: [], callouts: [], stat: { value: "", unit: "", label: "", at: 0 }, effects: [], transition: "corte" }];
  const direita = [Math.cos(tema.cam.yaw * RAD), 0, -Math.sin(tema.cam.yaw * RAD)];
  const mundoAberto = tema.palco === "aberto";
  const comPalco = tema.palco !== "nenhum" && tema.palco !== "linha";
  let origem = [0, 0, 0];
  const cenas = [];
  brutas.forEach((c, i) => {
    const ant = cenas[i - 1];
    const ini = i === 0 ? 0 : c.start;
    const fim = i < brutas.length - 1 ? brutas[i + 1].start : Math.max(duracao, c.start + 0.5);
    const objetos = (Array.isArray(c.objects) ? c.objects : []).map((o) => ({ ...o, info: infoDoObjeto(o, tema) }));
    const stage = tema.palcoPadrao && !FLOATING_STAGES.includes(c.stage) ? tema.palcoPadrao : c.stage;
    const flutua = FLOATING_STAGES.includes(stage);
    const temStat = !!String(c.stat?.value ?? "").trim();
    const statTopo = c.title ? ZONAS.tituloTopo + alturaDoTitulo(c.title, tema) + 26 : ZONAS.maqueteTopoSemTitulo - 20;
    const topo = Math.max(c.title ? statTopo + 14 : ZONAS.maqueteTopoSemTitulo, 0) + (temStat ? alturaDoStat(tema, c.title) : 0);
    const base = ZONAS.maqueteBase;
    // mesmo lugar da cena anterior (mesmo palco, a maioria dos mesmos objetos): o céu não muda de cor
    const mesmoLugar = !!ant && ant.stage === stage && repete(c, brutas[i - 1]) >= 0.6;
    // continuidade em corte seco (mesmo lugar, ou o mesmo herói de novo): o enquadramento troca
    // (aberto ↔ fechado) para o corte não parecer um pulo dentro do mesmo plano
    const heroiBruto = (o) => o && (o.focus || [...(o.objects ?? [])].sort((p, q) => (q.size ?? 0) - (p.size ?? 0))[0]?.id);
    const continua = !!ant && ant.transition === "corte" && (mesmoLugar || (!!heroiBruto(c) && heroiBruto(c) === heroiBruto(brutas[i - 1])));
    const elev = mundoAberto ? ELEVACAO[stage] ?? 0 : 0;
    const cena = {
      ...c, stage, i, ini, fim, dur: Math.max(0.2, fim - ini), objetos, temStat,
      zona: { topo, base, centro: (topo + base) / 2, frac: (base - topo) / TELA.h, statTopo },
      ceu: cleanHex(c.sky) || (mesmoLugar ? ant.ceu : ceuDaCena({ ...c, stage }, i, tema)),
      // no mundo aberto, móvel e cômodo sobem a maquete: a base continua no chão do mundo
      origem: add3(origem, [0, elev, 0]), base: origem, elev,
      continua,
      paredes: INDOOR_STAGES.includes(stage) && (tema.palco === "bloco" || mundoAberto),
    };
    cena.fechado = c.camera === "aproximar" || (continua && !ant.fechado && c.camera !== "afastar");
    // estilos de disco (Cristal) e o pedestal/bancada do mundo aberto: a base tem o tamanho do que está em cima
    const moveldoAberto = mundoAberto && (stage === "mesa" || stage === "bancada");
    if ((tema.palco === "disco" && stage !== "nenhum" && !flutua) || moveldoAberto) {
      let r = 0.5;
      for (const o of objetos) if (o.y < 0.6 && o.motion !== "orbitar") r = Math.max(r, (stage === "bancada" ? Math.max(Math.abs(o.x), Math.abs(o.z)) : Math.hypot(o.x, o.z)) + (Math.max(o.info.dims[0], o.info.dims[2]) * o.size) / 2);
      if (stage === "bancada" && moveldoAberto) cena.meioLado = clamp(r + 0.12, 0.6, 1.2);
      else cena.raioDisco = clamp(r + 0.14, 0.62, 1.25);
    }
    // chão do mundo aberto: a cor do lugar; móvel, cômodo e "nenhum" herdam a do lugar em que estão
    if (mundoAberto && !flutua) {
      cena.chaoMundo = CHAO_ABERTO[stage] ? cleanHex(c.ground) || CHAO_ABERTO[stage] : stage === "nenhum" ? null : ant?.chaoMundo ?? null;
    }
    const soChao = mundoAberto && !!CHAO_ABERTO[stage];
    cena.lim = limites(cena, objetos, comPalco && !soChao, fundoDoPalco(stage, tema), tema.cam.pitch >= 16);
    cena.pontos = pontosDe(objetos, cena.lim, c.effects);
    // centro de cada objeto (média dos pontos dele): o encaixe do miolo no plano fechado puxa os pontos para ele
    cena.centros = new Map();
    {
      const soma = new Map();
      for (const { id, p, palco, efeito } of cena.pontos) {
        if (palco || efeito || !id) continue;
        const a = soma.get(id) ?? [0, 0, 0, 0];
        soma.set(id, [a[0] + p[0], a[1] + p[1], a[2] + p[2], a[3] + 1]);
      }
      for (const [id, a] of soma) cena.centros.set(id, [a[0] / a[3], a[1] / a[3], a[2] / a[3]]);
    }
    // centro do enquadramento a cada entrada: o que está em cena desde o corte, depois cada objeto que chega
    {
      const lim = (lista) => limites(cena, lista, comPalco && !soChao, fundoDoPalco(stage, tema), tema.cam.pitch >= 16).centro;
      const cedo = objetos.filter((o) => o.enter === "nenhuma" || o.at <= ENTRA_CEDO);
      const tarde = objetos.filter((o) => !cedo.includes(o)).sort((a, b) => a.at - b.at);
      const conj = [...cedo];
      cena.estados = [{ t: 0, centro: lim(conj) }];
      for (const o of tarde) { conj.push(o); cena.estados.push({ t: o.at, centro: lim(conj) }); }
      if (!cedo.length && cena.estados.length > 1) cena.estados[0].centro = [...cena.estados[1].centro];
    }
    // marcadores (`ponto`): quando brilham (etiqueta ou efeito presos a eles) e em que objeto estão
    for (const o of objetos) {
      if (o.info.tipo !== "ponto") continue;
      o.janelas = [
        ...(capa ? [] : Array.isArray(c.callouts) ? c.callouts : []).filter((q) => q.target === o.id).map((q) => q.at),
        ...(Array.isArray(c.effects) ? c.effects : []).filter((q) => q.from === o.id || q.to === o.id).map((q) => q.at),
      ];
      o.hospede = hospedeDe(objetos, o);
    }
    const foco = objetos.find((o) => o.id && o.id === c.focus);
    cena.foco = foco ?? null;
    // foco num marcador (`ponto`): para o tamanho do enquadramento vale o objeto em que ele está
    cena.heroi = heroiDe(objetos, cena.foco?.info.tipo === "ponto" ? cena.foco.hospede : cena.foco, flutua);
    // o assunto do plano fechado na continuidade: o foco, ou a maior novidade da cena (o que entra animado)
    cena.assunto = cena.foco ?? heroiDe(objetos.filter((o) => o.enter !== "nenhuma"), null, flutua) ?? cena.heroi;
    // viagem: a próxima maquete nasce ao lado, acima ou abaixo desta
    const t = c.transition;
    if (i < brutas.length - 1) {
      // perto o bastante para as duas aparecerem juntas no meio do caminho: a tela nunca fica só com o fundo
      if (t === "deslizar") origem = add3(origem, [direita[0] * VAO.lado * (i % 2 ? -1 : 1), 0, direita[2] * VAO.lado * (i % 2 ? -1 : 1)]);
      else if (t === "subir") origem = add3(origem, [0, VAO.alto, 0]);
      else if (t === "descer") origem = add3(origem, [0, -VAO.alto, 0]);
    }
    cenas.push(cena);
  });
  // onde ficam as maquetes vizinhas (relativo a cada uma): o cenário em volta não nasce em cima delas (Palco.jsx)
  cenas.forEach((c, i) => {
    c.vizinhos = [cenas[i - 1], cenas[i + 1]].filter(Boolean).map((v) => [v.base[0] - c.base[0], v.base[1] - c.base[1], v.base[2] - c.base[2]]);
  });
  // móvel ou cômodo logo na abertura (sem lugar anterior): herda o chão do primeiro lugar que vier depois
  if (mundoAberto) {
    let seguinte = CHAO_ABERTO.chao;
    for (let k = cenas.length - 1; k >= 0; k--) {
      const c = cenas[k];
      if (FLOATING_STAGES.includes(c.stage) || c.stage === "nenhum") continue;
      if (CHAO_ABERTO[c.stage]) seguinte = c.chaoMundo;
      else if (!c.chaoMundo) c.chaoMundo = seguinte;
    }
  }
  return { cenas, tema, duracao, direita };
}

/** Índice da cena que "manda" no instante dado. */
export function cenaEm(mundo, tempo) {
  const { cenas } = mundo;
  let i = 0;
  for (let k = 0; k < cenas.length; k++) if (tempo >= cenas[k].ini) i = k;
  return i;
}

const JANELA = { deslizar: TRANSITION_WINDOW.deslizar, subir: TRANSITION_WINDOW.subir, descer: TRANSITION_WINDOW.descer, girar: TRANSITION_WINDOW.girar };

/** Distância em que o herói da cena ocupa ALVO_HEROI da largura da tela. */
function distanciaDoHeroi(c, fov) {
  const h = c.heroi;
  if (!h) return Infinity;
  const [w, hh, d] = h.info.dims;
  const largura = (h.info.tipo === "figura" ? 1 : Math.max(w, d, hh * 0.75)) * h.size;
  const F = TELA.h / 2 / Math.tan((fov * RAD) / 2);
  return (F * largura) / (TELA.w * ALVO_HEROI);
}

/** Largura (unidades) que o assunto de um plano fechado precisa mostrar. O marcador mostra a região em volta dele. */
function larguraDoAssunto(o) {
  if (o.info.tipo === "ponto") {
    const h = o.hospede;
    if (!h) return 0.6;
    const [w, hh, d] = h.info.dims;
    // boa parte do dono: o bicho inteiro de perto ainda deixa lugar para a etiqueta do lado
    return Math.max(0.45, 0.8 * (h.info.tipo === "figura" ? 1 : Math.max(w, d, hh * 0.75)) * h.size);
  }
  const [w, hh, d] = o.info.dims;
  return Math.max(0.35, (o.info.tipo === "figura" ? 1 : Math.max(w, d, hh * 0.75)) * o.size);
}

/** Centro do assunto de um plano fechado (o marcador puxa um pouco para o centro do objeto em que está). */
function centroDoAssunto(o) {
  const p = [o.x, o.y + o.info.dims[1] * o.size * 0.5, o.z];
  const h = o.info.tipo === "ponto" ? o.hospede : null;
  return h ? lerp3(p, [h.x, h.y + h.info.dims[1] * h.size * 0.5, h.z], 0.25) : p;
}

/** Fração da largura da tela do assunto no plano fechado: o pequeno ocupa menos (senão vira macro e o resto, gigante). */
function fracDoAssunto(o, max) {
  return clamp(0.3 + 0.25 * larguraDoAssunto(o), 0.4, max);
}

/**
 * Distância do plano fechado no assunto: ele ocupa `frac` da largura da tela, e ele e os objetos com etiqueta
 * cabem inteiros entre o título e a legenda (`duro`). Do que entra animado na cena (a novidade que a fala aponta) e
 * das pontas dos efeitos aparece ao menos o miolo, e quem ficou com o centro dentro do quadro também, para nada
 * sair cortado no meio da tela (`macio`, que cede para o movimento se ver). O resto da maquete pode sair do quadro.
 */
function distanciaFechada(c, assunto, alvo, yaw, pitch, fov, frac) {
  const inteiros = new Map();
  for (const id of [assunto.id, ...(Array.isArray(c.callouts) ? c.callouts.map((q) => q.target) : [])]) inteiros.set(id, 1);
  const so = new Map();
  for (const q of Array.isArray(c.effects) ? c.effects : []) for (const id of [q.from, q.to]) if (id) so.set(id, MIOLO);
  for (const o of c.objetos) if (o.enter !== "nenhuma" && o.at > ENTRA_CEDO && o.info.tipo !== "ponto") so.set(o.id, MIOLO);
  for (const id of inteiros.keys()) so.set(id, 1);
  const F = TELA.h / 2 / Math.tan((fov * RAD) / 2);
  const medir = (conj) => {
    let d = 0;
    for (const yy of [yaw - 1.5, yaw, yaw + 1.5]) for (const v of exigencias(c, alvo, yy, pitch, fov, conj).ids.values()) d = Math.max(d, v);
    return d;
  };
  const duro = Math.max(medir(inteiros), (F * larguraDoAssunto(assunto)) / (TELA.w * frac), 0.9);
  let d = Math.max(medir(so), duro);
  // quem tem o centro dentro do quadro nessa distância entra com o miolo (uma passada: só pode recuar)
  const centros = new Map();
  for (const o of c.objetos) if (!so.has(o.id) && o.info.tipo !== "ponto") centros.set(o.id, 0.001);
  if (centros.size) {
    const { ids } = exigencias(c, alvo, yaw, pitch, fov, centros);
    const dentro = new Map(so);
    for (const [id, v] of ids) if (v <= d) dentro.set(id, MIOLO);
    if (dentro.size > so.size) d = Math.max(d, medir(dentro));
  }
  return { duro, macio: d };
}

/** Ponta fechada: o assunto e as etiquetas sempre inteiros; o miolo do resto só até PASSO_MIOLO do aberto; nunca macro. */
function pontaFechada({ duro, macio }, natural) {
  return Math.max(duro, natural * FECHADO_MIN, Math.min(macio, natural * PASSO_MIOLO));
}

/** Enquadramento "aberto" da cena no instante t (sem os efeitos de edição): base do herói, sem deixar nada que já entrou de fora. */
function distanciaAberta(c, cam, t, alvo, yaw, pitch, yawRef, giroRef, folga) {
  let minima = 0;
  for (const yy of [yaw, yawRef - giroRef, yawRef + giroRef]) minima = Math.max(minima, minimaEm(c, t, alvo, yy, pitch, cam.fov));
  const base = Math.min(distanciaEstavel(c, yawRef, giroRef, pitch, cam.fov, folga), distanciaDoHeroi(c, cam.fov));
  return { base, minima };
}

/**
 * Plano de um `aproximar`/`afastar` (e do fechado de continuidade), calculado uma vez por cena: as distâncias
 * das duas pontas. A distância vai de uma à outra sem voltar (antes ela era o máximo entre o zoom e o que a
 * maquete inteira pedia, e o "aproximar" chegava a recuar).
 */
function planoFechado(mundo, k) {
  const c = mundo.cenas[k];
  if (c._plano !== undefined) return c._plano;
  const cam = mundo.tema.cam;
  const sinal = k % 2 ? -1 : 1;
  let plano = null;
  const aprox = c.camera === "aproximar", afast = c.camera === "afastar";
  if (aprox || afast) {
    const assunto = c.foco ?? c.heroi;
    if (assunto) {
      const frac = fracDoAssunto(assunto, c.foco ? ALVO_FECHADO : 0.5);
      const pf = centroDoAssunto(assunto);
      const limita = (y) => (cam.yawMax != null ? clamp(y, cam.yaw - cam.yawMax, cam.yaw + cam.yawMax) : y);
      const yawFechado = limita(cam.yaw + (aprox ? cam.giro / 4 : -cam.giro / 4) * sinal);
      const yawAberto = limita(cam.yaw + (aprox ? -cam.giro / 4 : cam.giro / 4) * sinal);
      const pitch = Math.min(cam.pitch, cam.pitchMax ?? Infinity);
      const tAberto = aprox ? 0 : c.dur;
      const ab = distanciaAberta(c, cam, tAberto, centroEm(c, tAberto), yawAberto, pitch, cam.yaw, cam.giro / 4, 0);
      const natural = Math.max(ab.base, ab.minima);
      const fechado = pontaFechada(distanciaFechada(c, assunto, pf, yawFechado, pitch, cam.fov, frac), natural);
      const aberto = Math.max(natural, fechado / PASSO_FECHADO);
      plano = { assunto, pf, fechado, aberto };
    }
  } else if (c.continua && c.fechado && c.assunto) {
    const pf = centroDoAssunto(c.assunto);
    const meio = c.dur * 0.5;
    const alvo = lerp3(centroEm(c, meio), pf, 0.8);
    const pitch = Math.min(cam.pitch, cam.pitchMax ?? Infinity);
    const ab = distanciaAberta(c, cam, meio, centroEm(c, meio), cam.yaw, pitch, cam.yaw, cam.giro / 2, 0);
    const fechado = distanciaFechada(c, c.assunto, alvo, cam.yaw, pitch, cam.fov, fracDoAssunto(c.assunto, 0.5));
    plano = { assunto: c.assunto, pf, fechado: pontaFechada(fechado, Math.max(ab.base, ab.minima)), continuidade: true };
  }
  c._plano = plano;
  return plano;
}

/** Enquadramento da cena k no instante dado, em coordenadas do mundo. */
function pose(mundo, k, tempo) {
  const { tema } = mundo;
  const c = mundo.cenas[k];
  const cam = tema.cam;
  const t = tempo - c.ini;
  const e = easeInOut(clamp(t / c.dur, 0, 1));
  const sinal = k % 2 ? -1 : 1;
  let yaw = cam.yaw, pitch = cam.pitch, zoom = 1;
  let alvo = centroEm(c, t);
  const plano = planoFechado(mundo, k);
  switch (c.camera) {
    case "aproximar":
      if (plano) alvo = lerp3(alvo, plano.pf, e);
      else zoom = lerp(1.1, 0.82, e);
      yaw += lerp(-cam.giro / 4, cam.giro / 4, e) * sinal;
      break;
    case "afastar":
      if (plano) alvo = lerp3(plano.pf, alvo, e);
      else zoom = lerp(0.82, 1.04, e);
      yaw += lerp(cam.giro / 4, -cam.giro / 4, e) * sinal;
      break;
    case "lateral": {
      const d = lerp(-0.3, 0.3, e) * sinal;
      alvo = add3(alvo, [mundo.direita[0] * d, 0, mundo.direita[2] * d]);
      yaw += lerp(-5, 5, e) * sinal;
      break;
    }
    case "subir":
      pitch = lerp(Math.max(3, cam.pitch - 13), cam.pitch + 7, e);
      alvo[1] += lerp(-0.12, 0.16, e);
      break;
    case "descer":
      pitch = lerp(cam.pitch + 10, Math.max(4, cam.pitch - 8), e);
      alvo[1] += lerp(0.16, -0.1, e);
      break;
    case "topo":
      pitch = lerp(54, 62, e);
      yaw += lerp(-7, 7, e) * sinal;
      break;
    case "frente":
      pitch = lerp(5, 8, e);
      yaw = lerp(-8, 8, e) * sinal;
      break;
    case "fixa":
      break;
    default:
      yaw += lerp(-cam.giro / 2, cam.giro / 2, e) * sinal;
  }
  let yawRef = cam.yaw, giroRef = cam.giro / 2, folga = 0;
  if (c.camera === "frente") { yawRef = 0; giroRef = 8; } else if (c.camera === "aproximar" || c.camera === "afastar") giroRef = cam.giro / 4;
  else if (c.camera === "lateral") { giroRef = 5; folga = 0.2; } else if (c.camera === "topo") giroRef = 7;
  else if (c.camera === "subir" || c.camera === "descer" || c.camera === "fixa") giroRef = 1;
  // continuidade (mesmo cenário depois de um corte seco): troca o plano. Fechado no herói se a anterior
  // era aberta; aberta e de outro ângulo se a anterior era fechada. Sem isso, três cenas seguidas
  // do mesmo bicho no mesmo lugar parecem uma só.
  const continuidade = plano?.continuidade;
  if (continuidade) alvo = lerp3(alvo, plano.pf, 0.8);
  else if (c.continua && c.camera !== "aproximar" && c.camera !== "afastar" && !(c.fechado && c.assunto)) {
    const giroExtra = 30 * (k % 2 ? -1 : 1);
    yaw += giroExtra; yawRef += giroExtra;
  }
  if (cam.pitchMax != null) pitch = Math.min(pitch, cam.pitchMax);
  if (cam.yawMax != null) yaw = clamp(yaw, cam.yaw - cam.yawMax, cam.yaw + cam.yawMax);
  // respiro: a câmera nunca fica completamente parada
  yaw += Math.sin(t * 0.55 + k) * 1.0;
  pitch += Math.sin(t * 0.41 + k * 2) * 0.4;
  const respiro = 1 + Math.sin(t * 0.47 + k) * 0.008;

  let dist;
  if (plano && (c.camera === "aproximar" || c.camera === "afastar")) {
    // de uma ponta à outra, sempre no mesmo sentido (interpolação geométrica: a escala muda num ritmo só)
    const [a, b] = c.camera === "aproximar" ? [plano.aberto, plano.fechado] : [plano.fechado, plano.aberto];
    dist = a * Math.pow(b / a, e) * respiro;
  } else if (continuidade) {
    dist = plano.fechado * lerp(1.05, 0.95, e) * respiro;
  } else {
    // nada que já entrou fica na faixa do título nem na da legenda: a câmera recua o quanto for preciso
    // (conferido no giro inteiro da órbita, para o enquadramento não "respirar")
    const ab = distanciaAberta(c, cam, t, alvo, yaw, pitch, yawRef, giroRef, folga);
    dist = Math.max(ab.base * zoom * respiro, ab.minima);
  }

  // como a cena chegou e como ela sai (efeitos de edição, passageiros)
  const ant = mundo.cenas[k - 1];
  if (ant && (ant.transition === "corte" || !JANELA[ant.transition]) && ant.transition !== "zoom" && t >= 0) dist *= 1 - 0.07 * Math.exp(-t * 9);
  // saída do mergulho: a cena seguinte começa já perto (dentro dela) e abre até o enquadramento normal
  if (ant && ant.transition === "zoom" && t >= 0) dist *= lerp(0.6, 1, easeOut(prog(t, 0, 0.5)));
  if (c.transition === "zoom" && mundo.cenas[k + 1]) dist *= lerp(1, 0.46, easeIn(prog(tempo, c.fim - 0.24, c.fim)));

  return { alvo: add3(c.origem, alvo), yaw, pitch, dist, centroY: c.zona.centro, origem: c.origem };
}

function misturar(a, b, u, salto = 0) {
  return {
    alvo: lerp3(a.alvo, b.alvo, u),
    yaw: lerpAng(a.yaw, b.yaw, u),
    pitch: lerp(a.pitch, b.pitch, u),
    dist: lerp(a.dist, b.dist, u) * (1 + salto * Math.sin(Math.PI * u)),
    centroY: lerp(a.centroY, b.centroY, u),
    origem: lerp3(a.origem, b.origem, u),
  };
}

/** Transição em curso no instante dado: { k (cena que sai), tipo, u 0..1, T (instante do corte) } ou null. */
export function transicaoEm(mundo, tempo) {
  const { cenas } = mundo;
  for (let k = 0; k < cenas.length - 1; k++) {
    const tipo = cenas[k].transition;
    const T = cenas[k + 1].ini;
    const j = TRANSITION_WINDOW[tipo];
    if (!j) continue;
    // janelas nunca passam da metade das cenas vizinhas
    const a = Math.min(j[0], cenas[k].dur * TRANSITION_MAX_SHARE), b = Math.min(j[1], cenas[k + 1].dur * TRANSITION_MAX_SHARE);
    if (tempo >= T - a && tempo <= T + b) return { k, tipo, T, a, b, u: (tempo - (T - a)) / (a + b) };
  }
  return null;
}

/** Câmera no instante dado: { alvo, yaw, pitch, dist, centroY, fov, origem } no mundo. */
export function cameraEm(mundo, tempo) {
  const tr = transicaoEm(mundo, tempo);
  let p;
  if (tr && tr.tipo !== "cortina") {
    const u = easeInOut(clamp(tr.u, 0, 1));
    p = misturar(pose(mundo, tr.k, tempo), pose(mundo, tr.k + 1, tempo), u, VIAGEM[tr.tipo] ? 0.16 : 0);
  } else p = pose(mundo, cenaEm(mundo, tempo), tempo);
  return { ...p, fov: mundo.tema.cam.fov };
}

/**
 * Cenas montadas no instante dado, cada uma com o tempo local e a transformação da transição:
 * [{ cena, t, escala, giro (rad), dy }]. Numa viagem as duas maquetes aparecem juntas.
 */
export function cenasMontadas(mundo, tempo) {
  const { cenas } = mundo;
  const tr = transicaoEm(mundo, tempo);
  const i = cenaEm(mundo, tempo);
  const mk = (k) => ({ cena: cenas[k], t: tempo - cenas[k].ini, escala: 1, giro: 0, dy: 0 });
  if (!tr || tr.tipo === "cortina") return [mk(i)];
  if (VIAGEM[tr.tipo]) return [mk(tr.k), mk(tr.k + 1)];
  // girar: a que sai afunda girando enquanto a que entra sobe girando; as duas se cruzam, nunca fica vazio
  const sai = mk(tr.k), entra = mk(tr.k + 1);
  const us = easeIn(prog(tr.u, 0, 0.68)), ue = prog(tr.u, 0.3, 1);
  sai.escala = 1 - us; sai.giro = us * 2.4; sai.dy = -us * 0.9;
  entra.escala = easeOutBack(ue, 1.1); entra.giro = -(1 - easeOut(ue)) * 2.4; entra.dy = -(1 - easeOut(ue)) * 0.9;
  return [sai, entra].filter((s) => s.escala > 0.002);
}

/** Fundo no instante dado: duas cores de céu e quanto da segunda (0..1). */
export function fundoEm(mundo, tempo) {
  const { cenas } = mundo;
  const tr = transicaoEm(mundo, tempo);
  if (tr && tr.tipo !== "cortina") return { a: cenas[tr.k].ceu, b: cenas[tr.k + 1].ceu, m: easeInOut(clamp(tr.u, 0, 1)), ia: tr.k, ib: tr.k + 1 };
  const i = cenaEm(mundo, tempo);
  return { a: cenas[i].ceu, b: cenas[i].ceu, m: 0, ia: i, ib: i };
}

/** Cortina no instante dado: null ou { u 0..1, k }. */
export function cortinaEm(mundo, tempo) {
  const tr = transicaoEm(mundo, tempo);
  return tr && tr.tipo === "cortina" ? tr : null;
}

/** O fundo da cena é escuro? (decide a cor do texto solto sobre ele) */
export function fundoEscuro(tema, ceu) {
  const f = tema.fundo;
  if (f.tipo === "escuro" || f.tipo === "galeria" || f.escuro) return true;
  if (f.tipo === "papel") return false;
  return !!ceu && luma(ceu) < 0.36;
}

/* ------------------------------------------------------------ câmera de verdade e projeção */

/** Aplica o enquadramento a uma câmera do three (a da maquete e a "sombra" usada pelas etiquetas). */
export function aplicarCamera(cam, p) {
  const y = p.yaw * RAD, t = p.pitch * RAD;
  cam.fov = p.fov;
  cam.aspect = TELA.w / TELA.h;
  cam.near = Math.max(0.05, p.dist * 0.02);
  cam.far = p.dist * 6 + 60;
  cam.position.set(p.alvo[0] + Math.sin(y) * Math.cos(t) * p.dist, p.alvo[1] + Math.sin(t) * p.dist, p.alvo[2] + Math.cos(y) * Math.cos(t) * p.dist);
  cam.up.set(0, 1, 0);
  cam.lookAt(p.alvo[0], p.alvo[1], p.alvo[2]);
  // o alvo cai no centro da zona da maquete, e não no centro do quadro
  cam.setViewOffset(TELA.w, TELA.h, 0, Math.round(TELA.h / 2 - p.centroY), TELA.w, TELA.h);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

const _v = new THREE.Vector3();
/** Ponto do mundo → pixel da tela (mesma conta da placa de vídeo). `escala` = px por unidade naquele ponto. */
export function projetar(cam, ponto) {
  _v.set(ponto[0], ponto[1], ponto[2]).applyMatrix4(cam.matrixWorldInverse);
  const fundo = -_v.z;
  _v.applyMatrix4(cam.projectionMatrix);
  const escala = (TELA.h / 2 / Math.tan((cam.fov * RAD) / 2)) / Math.max(0.01, fundo);
  return { x: (_v.x * 0.5 + 0.5) * TELA.w, y: (1 - (_v.y * 0.5 + 0.5)) * TELA.h, atras: fundo <= 0, escala, fundo };
}

export const novaCamera = () => new THREE.PerspectiveCamera(30, TELA.w / TELA.h, 0.1, 200);
