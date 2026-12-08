// Peças (dados) → geometria do three, já na cor do estilo.
// Cada objeto vira poucas malhas: as peças são fundidas numa geometria só por tipo de material
// ("base", "luz", "vidro"), com a cor de cada peça gravada nos vértices. Assim uma cena com oito
// objetos de vinte peças custa umas vinte chamadas de desenho, e não trezentas.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RAD, clamp, num, rnd, v3 } from "../lib/util.js";
import { fit } from "../props/pecas.js";
import { corLinha, pintar } from "../styles/cor.js";

// nível de detalhe: 0 = low poly (facetado), 1 = médio, 2 = liso
const DET = [
  { sw: 10, sh: 7, cil: 10, toro: [6, 18], cap: [3, 8], torno: 10 },
  { sw: 18, sh: 12, cil: 18, toro: [8, 28], cap: [5, 14], torno: 18 },
  { sw: 30, sh: 20, cil: 32, toro: [12, 44], cap: [8, 24], torno: 32 },
];

function triangulo(pts) {
  const shape = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -0.5);
  return g;
}

/** Sólidos de revolução com o perfil escrito de cima para baixo saem do avesso: desvira. */
function garantirFora(g) {
  const p = g.attributes.position;
  let vol = 0;
  for (let i = 0; i < p.count; i += 3) {
    const ax = p.getX(i), ay = p.getY(i), az = p.getZ(i);
    const bx = p.getX(i + 1), by = p.getY(i + 1), bz = p.getZ(i + 1);
    const cx = p.getX(i + 2), cy = p.getY(i + 2), cz = p.getZ(i + 2);
    vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  if (vol >= 0) return g;
  for (const name of Object.keys(g.attributes)) {
    const a = g.attributes[name], n = a.itemSize, arr = a.array;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const t = arr[(i + 1) * n + k];
        arr[(i + 1) * n + k] = arr[(i + 2) * n + k];
        arr[(i + 2) * n + k] = t;
      }
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Geometria de UMA peça, no lugar dela dentro do modelo (sem cor). Nunca lança: forma estranha vira caixa. */
export function geometriaDaPeca(part, q) {
  const d = DET[clamp(q?.detalhe ?? 1, 0, 2)];
  const s = v3(part?.s, [0.3, 0.3, 0.3]).map((x) => Math.max(0.002, Math.abs(x)));
  const seg = (padrao) => clamp(Math.round(num(part?.seg, padrao)), 3, 48);
  let g;
  try {
    switch (part?.shape) {
      case "esfera":
        g = new THREE.SphereGeometry(0.5, d.sw, d.sh);
        g.scale(s[0], s[1], s[2]);
        break;
      case "cilindro":
        g = new THREE.CylinderGeometry(0.5 * clamp(num(part.taper, 1), 0, 2), 0.5, 1, seg(d.cil));
        g.scale(s[0], s[1], s[2]);
        break;
      case "cone":
        g = new THREE.ConeGeometry(0.5, 1, seg(d.cil));
        g.scale(s[0], s[1], s[2]);
        break;
      case "piramide":
        g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4);
        g.rotateY(Math.PI / 4);
        g.scale(s[0], s[1], s[2]);
        break;
      case "anel": {
        const tubo = clamp(num(part.tubo, s[1]) / 2, 0.002, s[0] / 4);
        const arco = clamp(num(part.arc, 360), 10, 360) * RAD;
        g = new THREE.TorusGeometry(Math.max(0.002, s[0] / 2 - tubo), tubo, d.toro[0], Math.max(6, Math.round((d.toro[1] * arco) / (Math.PI * 2))), arco);
        g.rotateX(-Math.PI / 2);
        g.scale(1, s[1] / (tubo * 2), s[2] / s[0]);
        break;
      }
      case "capsula": {
        const raio = s[0] / 2;
        g = new THREE.CapsuleGeometry(raio, Math.max(0.0001, s[1] - s[0]), d.cap[0], d.cap[1]);
        g.scale(1, s[1] < s[0] ? s[1] / s[0] : 1, s[2] / s[0]);
        break;
      }
      case "cupula": {
        const topo = new THREE.SphereGeometry(0.5, d.sw, Math.max(3, Math.ceil(d.sh / 2)), 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
        const base = new THREE.CircleGeometry(0.5, d.sw).toNonIndexed();
        base.rotateX(Math.PI / 2);
        g = mergeGeometries([topo, base]);
        g.translate(0, -0.25, 0);
        g.scale(s[0], s[1] * 2, s[2]);
        break;
      }
      case "rampa":
        g = triangulo([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]);
        g.scale(s[0], s[1], s[2]);
        break;
      case "prisma":
        g = triangulo([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]);
        g.scale(s[0], s[1], s[2]);
        break;
      case "pedra": {
        g = new THREE.IcosahedronGeometry(0.5, 0);
        if (g.index) g = g.toNonIndexed();
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          // o deslocamento depende só da posição: vértices repetidos continuam juntos
          const chave = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
          const k = 0.82 + rnd(chave, 1) * 0.36;
          p.setXYZ(i, p.getX(i) * k, Math.max(-0.42, p.getY(i) * k), p.getZ(i) * k);
        }
        g.computeVertexNormals();
        g.scale(s[0] * 1.05, s[1] * 1.1, s[2] * 1.05);
        break;
      }
      case "torno": {
        const pts = (Array.isArray(part.pts) ? part.pts : []).filter(Array.isArray).map((p) => new THREE.Vector2(Math.max(0, num(p[0], 0)), num(p[1], 0)));
        if (pts.length < 2) throw new Error("perfil curto");
        g = garantirFora(new THREE.LatheGeometry(pts, d.torno).toNonIndexed());
        g.scale(s[0], s[1], s[2]);
        break;
      }
      case "extrusao": {
        const pts = (Array.isArray(part.pts) ? part.pts : []).filter(Array.isArray).map((p) => [num(p[0], 0), num(p[1], 0)]);
        if (pts.length < 3) throw new Error("contorno curto");
        g = triangulo(pts);
        g.scale(s[0], s[1], s[2]);
        break;
      }
      case "tubo": {
        const pts = (Array.isArray(part.pts) ? part.pts : []).map((p) => new THREE.Vector3(...v3(p)));
        if (pts.length < 2) throw new Error("caminho curto");
        g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.min(64, pts.length * 6), s[0] / 2, d.cil > 12 ? 8 : 5, false);
        break;
      }
      default: {
        const redondo = clamp(num(q?.redondo, 0), 0, 1);
        g = redondo > 0.01 ? new RoundedBoxGeometry(s[0], s[1], s[2], 3, Math.min(s[0], s[1], s[2]) * 0.5 * redondo) : new THREE.BoxGeometry(s[0], s[1], s[2]);
      }
    }
  } catch {
    g = new THREE.BoxGeometry(s[0], s[1], s[2]);
  }
  if (g.index) g = g.toNonIndexed();
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (part?.shape !== "tubo") {
    const r = v3(part?.r);
    const p = v3(part?.p);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * RAD, r[1] * RAD, r[2] * RAD, "XYZ")), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
  }
  return g;
}

const _cor = new THREE.Color();
function colorir(g, hex, jitter, semente) {
  _cor.set(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) {
    // facetado: cada triângulo um tom levemente diferente
    const k = jitter ? 1 + (rnd(semente, i) - 0.5) * 2 * jitter : 1;
    for (let v = 0; v < 3 && i + v < n; v++) {
      arr[(i + v) * 3] = _cor.r * k;
      arr[(i + v) * 3 + 1] = _cor.g * k;
      arr[(i + v) * 3 + 2] = _cor.b * k;
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Casco para o contorno de silhueta: mesma forma, com normais suavizadas (sem frestas nas quinas). */
function casco(g) {
  const so = new THREE.BufferGeometry();
  so.setAttribute("position", g.attributes.position.clone());
  const liso = mergeVertices(so, 1e-4);
  liso.computeVertexNormals();
  return liso.toNonIndexed();
}

const CACHE = new Map();

/**
 * Monta um modelo (lista de peças) no estilo dado.
 *   obj = { main: "#rrggbb" cor principal, explicit: a IA pediu essa cor?, custom: as peças vieram da IA? }
 *   opts.encaixar = false mantém a escala original (palcos); o padrão encaixa numa caixa de lado 1 com a base em y = 0.
 * Devolve { base, luz, vidro, casco, vincos, dims, linha }: geometrias fundidas (ou null) e a cor do traço.
 */
export function montarModelo(pecas, tema, obj, opts = {}) {
  const lista = (Array.isArray(pecas) ? pecas : []).filter((p) => p && typeof p === "object").slice(0, 400);
  const chave = `${tema.nome}|${obj?.main}|${obj?.explicit ? 1 : 0}|${obj?.custom ? 1 : 0}|${opts.encaixar === false ? 0 : 1}|${opts.semente ?? ""}|${JSON.stringify(lista)}`;
  const pronto = CACHE.get(chave);
  if (pronto) return pronto;

  const enc = opts.encaixar === false ? { k: 1, o: [0, 0, 0], dims: [1, 1, 1] } : fit(lista);
  const q = { detalhe: tema.mat.detalhe, redondo: tema.mat.redondo };
  const grupos = { base: [], luz: [], vidro: [] };
  const cascos = [];
  const vincos = [];
  const usaCasco = !!tema.contorno?.casco;
  const usaVincos = !!tema.contorno?.vincos;
  // volume de cada peça em relação à maior: os estilos de uma tinta só usam isso para separar corpo de detalhe
  const vols = lista.map((part) => { const s = v3(part.s, [0.3, 0.3, 0.3]); return Math.abs(s[0] * s[1] * s[2]); });
  const maior = Math.max(1e-9, ...vols);
  lista.forEach((part, i) => {
    const g = geometriaDaPeca(part, q);
    g.translate(enc.o[0], enc.o[1], enc.o[2]);
    g.scale(enc.k, enc.k, enc.k);
    const classe = part.m === "luz" ? "luz" : part.m === "vidro" ? "vidro" : "base";
    // `cru: true` = cor exata, sem passar pela paleta do estilo (peças de cenário do próprio estilo)
    const cor = part.cru && typeof part.color === "string" && part.color[0] === "#" ? part.color : pintar(tema, part.color, obj, classe, vols[i] / maior);
    // `liso: true` = peça sem traço (riscos finos do palco, que virariam um borrão de contorno)
    if (usaCasco && classe !== "vidro" && !part.liso) cascos.push(casco(g));
    if (usaVincos && !part.liso) {
      const e = new THREE.EdgesGeometry(g, tema.contorno.limiar ?? 28);
      vincos.push(e.attributes.position.array);
    }
    grupos[classe].push(colorir(g, cor, classe === "base" && !part.liso ? tema.mat.jitter : 0, `${opts.semente ?? ""}${i}`));
  });
  const fundir = (l) => (l.length ? mergeGeometries(l, false) : null);
  let segs = null;
  if (vincos.length) {
    const total = vincos.reduce((n, a) => n + a.length, 0);
    const todos = new Float32Array(total);
    let o = 0;
    for (const a of vincos) { todos.set(a, o); o += a.length; }
    // ordena os traços de baixo para cima: é a ordem em que o desenho "se faz"
    const n = total / 6;
    const ordem = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.min(todos[a * 6 + 1], todos[a * 6 + 4]) - Math.min(todos[b * 6 + 1], todos[b * 6 + 4]));
    segs = new Float32Array(total);
    ordem.forEach((de, para) => segs.set(todos.subarray(de * 6, de * 6 + 6), para * 6));
  }
  const out = {
    base: fundir(grupos.base),
    luz: fundir(grupos.luz),
    vidro: fundir(grupos.vidro),
    casco: fundir(cascos),
    vincos: segs,
    dims: enc.dims,
    linha: corLinha(tema, obj),
  };
  if (CACHE.size > 400) CACHE.clear();
  CACHE.set(chave, out);
  return out;
}
