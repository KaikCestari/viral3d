// Normalização do SceneGraph v2: recebe o que a IA devolveu (ou qualquer coisa) e devolve um grafo
// que o renderizador desenha sem sustos. Pura, sem dependências, nunca lança erro.
// Usada pelo servidor (src/lib/scene-v2.ts → normalizeSceneGraph) e, por garantia, pelo renderizador.
//
// O que ela faz: ordena as cenas e cobre 0..duração sem buracos; resolve sinônimos do vocabulário
// e apelidos de props; limita textos, contagens, posições e tamanhos; dá ids únicos; descarta
// etiquetas e efeitos que apontam para objetos que não existem; tira de dentro dos props maciços o que
// sumiria lá dentro (a comida "dentro" do micro-ondas vai para o lado dele); afasta objetos sobrepostos (mas
// respeita o que está dentro ou em cima de outro); tira da frente do protagonista o que o esconderia;
// garante tempo de leitura às etiquetas (puxando-as para antes da troca de cena, ou levando-as para
// a cena seguinte quando o objeto continua lá); faz os efeitos esperarem os objetos deles entrarem;
// põe o protagonista em cena logo no corte (e já parado no quadro 0, a capa); troca a "esfera marcadora"
// (um modelo de uma esfera miúda sobre outro objeto, alvo de etiqueta ou efeito) pelo `ponto` invisível;
// e nos formatos 2D deixa só o que eles desenham (título, figuras e número de destaque).
//
// Entrada hostil (texto enorme, ids gigantes, "constructor"): tudo é cortado antes de qualquer expressão
// regular e os dicionários são consultados só pelas chaves próprias, então o custo fica limitado.
import { fit } from "../props/pecas.js";
import { findProp } from "../props/index.js";
import {
  ALIASES, CALLOUT_READ, CAMERAS, COLOR_NAMES, EFFECTS, EFFECTS_NEED_FROM, EFFECTS_NEED_TO, ENTRANCES, FLAT_FORMATS, INDOOR_STAGES, KINDS, LIMITS, MOTIONS, SHAPES, STAGES, TRANSITIONS,
  CHARACTER_MOTIONS, calloutDeadline, castDe, ids,
} from "../vocab.js";
import { DIMS_PERSONAGEM } from "../three/boneco-pecas.js";
import { clamp, cleanHex, firstEmoji, slug } from "./util.js";

const ID = { kind: ids(KINDS), stage: ids(STAGES), camera: ids(CAMERAS), transition: ids(TRANSITIONS), enter: ids(ENTRANCES), motion: ids(MOTIONS), effect: ids(EFFECTS), shape: ids(SHAPES) };
const ALCANCE = 1.15; // até onde um objeto pode ir em x e z (o palco nominal vai de -1 a 1)
/** Tamanho mínimo de uma figura (emoji) na maquete: menor que isso vira um borrão de 40 px no celular. */
const FIGURA_MIN = 0.45;
/** Maior id que sai (ids gigantes custariam a cada quadro no renderizador). */
const ID_MAX = 32;
/** O protagonista (`focus`) entra no máximo aqui (s): a cena não abre num palco vazio. */
const FOCO_ATE = 0.3;
const tem = (dic, k) => Object.hasOwn(dic, k);

/**
 * Bicho de rosto → bicho de corpo inteiro. Um rosto solto em pé no chão de uma maquete parece uma
 * cabeça cortada; e o mesmo personagem precisa ser sempre o mesmo emoji (o gato não vira 😺 numa cena e 🐱 na outra).
 */
const CORPO = {
  "🐱": "🐈", "😺": "🐈", "😸": "🐈", "😹": "🐈", "😻": "🐈", "😼": "🐈", "😽": "🐈", "🙀": "🐈", "😿": "🐈", "😾": "🐈",
  "🐶": "🐕", "🐭": "🐁", "🐷": "🐖", "🐮": "🐄", "🐯": "🐅", "🐴": "🐎", "🐰": "🐇", "🐵": "🐒", "🐲": "🐉",
};
const corpoDe = (emoji) => CORPO[String(emoji).replace(/\uFE0F/g, "")] ?? emoji;

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const lista = (v) => (Array.isArray(v) ? v : []);
/** Número finito (aceita "1.5" e "1,5"); senão, o padrão. */
function n(v, d = 0) {
  if (typeof v === "number") return Number.isFinite(v) ? v : d;
  if (typeof v === "string" && v.trim()) {
    const x = Number(v.trim().replace(",", "."));
    return Number.isFinite(x) ? x : d;
  }
  return d;
}
const arred = (v, casas = 3) => Math.round(v * 10 ** casas) / 10 ** casas;
const trio = (v, d) => (Array.isArray(v) ? [n(v[0], d[0]), n(v[1], d[1]), n(v[2], d[2])] : typeof v === "number" && Number.isFinite(v) ? [v, v, v] : [...d]);

/** Valor de vocabulário: id oficial, sinônimo, ou uma das palavras do que veio; senão, o padrão. */
function escolher(tipo, valor, padrao) {
  const k = slug(valor);
  if (!k) return padrao;
  if (ID[tipo].includes(k)) return k;
  const apelidos = tem(ALIASES, tipo) ? ALIASES[tipo] : {};
  if (tem(apelidos, k)) return apelidos[k];
  for (const w of k.split("-")) {
    if (ID[tipo].includes(w)) return w;
    if (tem(apelidos, w)) return apelidos[w];
  }
  return padrao;
}

/** "#abc", "#aabbcc" ou nome de cor → "#aabbcc"; qualquer outra coisa → "". */
function cor(v) {
  const h = cleanHex(v);
  if (h) return h;
  const k = slug(v);
  return (k && tem(COLOR_NAMES, k) && COLOR_NAMES[k]) || "";
}

/** Texto de tela: uma linha, sem aspas nem ponto final, limitado em palavras e caracteres. */
function texto(v, maxPalavras, maxChars) {
  // corta antes de tudo: as expressões abaixo custam mais que o tamanho do texto em sequências longas de aspas e pontos
  let s = (typeof v === "string" || typeof v === "number" ? String(v).slice(0, Math.max(120, maxChars * 4)) : "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "").replace(/[.;:,]+$/, "").trim();
  let w = s.split(" ").filter(Boolean);
  if (maxPalavras) w = w.slice(0, maxPalavras);
  while (w.length > 1 && w.join(" ").length > maxChars) w.pop();
  s = w.join(" ");
  return s.length > maxChars ? Array.from(s).slice(0, maxChars).join("").trim() : s;
}

/** "25 a 150", "25 - 150", "de 25 até 150" → "25–150" (um intervalo cabe no número de destaque). */
function intervalo(v) {
  const m = /^\s*(?:de\s+)?(-?\d[\d.,]*)\s*(?:a|até|ate|-|–|—|to)\s*(-?\d[\d.,]*)\s*$/i.exec(String(v ?? "").slice(0, 60));
  return m ? `${m[1]}–${m[2]}` : v;
}

function peca(p) {
  const q = obj(p);
  let s = trio(q.s, [0.3, 0.3, 0.3]).map((v) => clamp(Math.abs(v), 0, 6));
  if (Math.max(...s) < 0.01) s = [0.3, 0.3, 0.3];
  s = s.map((v) => arred(Math.max(v, 0.01)));
  return {
    shape: escolher("shape", q.shape, "caixa"),
    p: trio(q.p, [0, 0, 0]).map((v) => arred(clamp(v, -8, 8))),
    s,
    r: trio(q.r, [0, 0, 0]).map((v) => arred(clamp(v, -360, 360), 1)),
    color: cor(q.color),
  };
}

/** Grafo antigo (v1: headline + elements) vira o formato novo, para vídeos já salvos não quebrarem. */
function daVersao1(c) {
  if (!Array.isArray(c.elements) || Array.isArray(c.objects)) return c;
  const FORMA = { box: "caixa", pillar: "caixa", sphere: "esfera", cylinder: "cilindro", pyramid: "piramide", ring: "anel", plane: "caixa" };
  const MOV = { float: "flutuar", spin: "girar", pulse: "pulsar" };
  const objects = [];
  let stat = c.stat;
  for (const e of c.elements) {
    const el = obj(e);
    const base = { id: "", x: n(el.x), y: Math.max(0, n(el.y)), z: n(el.z), size: n(el.size, 0.5), yaw: 0, color: el.color ?? "", enter: el.anim === "grow" ? "crescer" : "surgir", at: n(el.delay), motion: MOV[el.anim] ?? "parado" };
    if (el.kind === "emoji") objects.push({ ...base, kind: "figura", name: el.emoji ?? "", parts: [] });
    else if (el.kind === "number") stat = stat ?? { value: el.label ?? "", unit: "", label: "", at: n(el.delay) };
    else if (el.kind === "arrow") objects.push({ ...base, kind: "prop", name: "seta", parts: [] });
    else if (FORMA[el.kind]) {
      const s = el.kind === "pillar" ? [0.4, 1, 0.4] : el.kind === "plane" ? [1, 0.06, 1] : el.kind === "ring" ? [1, 0.2, 1] : [1, 1, 1];
      objects.push({ ...base, kind: "modelo", name: el.kind, parts: [{ shape: FORMA[el.kind], p: [0, s[1] / 2, 0], s, r: [0, 0, 0], color: "" }] });
    }
  }
  return { ...c, title: c.title ?? c.headline, objects, stat, camera: c.camera, callouts: [], effects: [] };
}

function medidas(o) {
  if (o.kind === "figura") return [0.9, 1, 0.08];
  if (o.kind === "ponto") return [1, 1, 1];
  if (o.kind === "personagem") return DIMS_PERSONAGEM;
  if (o.kind === "modelo") return fit(o.parts).dims;
  return findProp(o.name)?.fit?.dims ?? [1, 1, 1];
}

/** Corpo de um objeto no chão: raio do contorno, altura e meias medidas em x e z (sem giro). */
function corpo(o) {
  const d = medidas(o);
  return { o, r: (Math.max(d[0], d[2]) * o.size) / 2, h: d[1] * o.size, hx: (d[0] * o.size) / 2, hz: (d[2] * o.size) / 2 };
}

/**
 * O menor está DENTRO ou EM CIMA do maior? (prato dentro do micro-ondas, filhotes no cesto, xícara na mesa)
 * O centro do menor cai dentro do contorno do maior e ele foi posto acima do chão.
 */
function dentro(peq, grande) {
  if (grande.o.kind === "figura" || grande.o.kind === "ponto" || peq.o.y < 0.02 || peq.r > grande.r * 0.95) return false;
  return Math.abs(peq.o.x - grande.o.x) <= grande.hx * 0.92 && Math.abs(peq.o.z - grande.o.z) <= grande.hz * 0.92 && peq.o.y <= grande.o.y + grande.h;
}

/** Afasta objetos que ocupam o mesmo lugar no chão (quem está acima do outro, ou dentro dele, não conta). */
function separar(objetos) {
  const corpos = objetos.map(corpo);
  const empurrados = new Set();
  for (let passo = 0; passo < 8; passo++) {
    let mexeu = false;
    for (let i = 0; i < corpos.length; i++) {
      for (let j = i + 1; j < corpos.length; j++) {
        const a = corpos[i], b = corpos[j];
        if (a.o.motion === "orbitar" || b.o.motion === "orbitar" || a.o.kind === "ponto" || b.o.kind === "ponto") continue;
        if (a.o.y >= b.o.y + b.h * 0.7 || b.o.y >= a.o.y + a.h * 0.7) continue;
        if (dentro(a, b) || dentro(b, a) || corpos.some((g) => g !== a && g !== b && dentro(a, g) && dentro(b, g))) continue;
        let dx = b.o.x - a.o.x, dz = b.o.z - a.o.z, d = Math.hypot(dx, dz);
        const min = (a.r + b.r) * 0.78;
        if (d >= min - 0.005) continue;
        if (d < 1e-4) { dx = Math.cos(i * 2.4 + j); dz = Math.sin(i * 2.4 + j); d = 1; }
        // o maior quase não sai do lugar: quem se afasta é o menor
        const soma = a.r + b.r || 1, falta = min - d;
        a.o.x -= (dx / d) * falta * (b.r / soma); a.o.z -= (dz / d) * falta * (b.r / soma);
        b.o.x += (dx / d) * falta * (a.r / soma); b.o.z += (dz / d) * falta * (a.r / soma);
        empurrados.add(b.r <= a.r ? b : a);
        mexeu = true;
      }
    }
    for (const c of corpos) { c.o.x = clamp(c.o.x, -ALCANCE, ALCANCE); c.o.z = clamp(c.o.z, -ALCANCE, ALCANCE); }
    if (!mexeu) break;
  }
  // quem estava meio erguido (apoiado em algo) e foi empurrado para fora volta para o chão: não fica pairando
  // (o que vive no ar, como sol e nuvem, fica no ar)
  for (const c of empurrados) if (c.o.y > 0 && c.o.y < 0.35 && c.o.motion !== "flutuar" && !(c.o.kind === "prop" && findProp(c.o.name)?.ar >= 0.5)) c.o.y = 0;
  for (const c of corpos) { c.o.x = arred(c.o.x); c.o.z = arred(c.o.z); c.o.y = arred(c.o.y); }
}

/**
 * Arruma a maquete até ela parar de mudar: afasta o que se sobrepõe (duas voltas: quem volta para o chão
 * depois de empurrado pode encostar em outro) e tira da frente do protagonista o que o esconde (de novo
 * enquanto algo se mexer: um objeto que saiu do caminho pode abrir a vaga de outro). Parar num ponto fixo
 * é o que faz normalizar(normalizar(g)) == normalizar(g).
 */
function arrumar(objetos, focus) {
  const foto = () => objetos.map((o) => `${o.x},${o.y},${o.z}`).join(";");
  for (let volta = 0; volta < 6; volta++) {
    const antes = foto();
    tirarDeDentro(objetos);
    separar(objetos);
    separar(objetos);
    for (let k = 0; k < 4 && desocultar(objetos, focus); k++);
    if (foto() === antes) return;
  }
}

/** Prop maciço: o que fica dentro dele não aparece (micro-ondas, geladeira, casa). Ocos: prato, tigela, copo, mesa. */
function macico(o) {
  if (o.kind !== "prop") return false;
  const d = findProp(o.name);
  return !!d && !d.oco;
}

/**
 * Tira de dentro dos props maciços o que sumiria lá dentro: a IA às vezes põe a comida "dentro do micro-ondas",
 * mas a porta é escura e o objeto nunca aparece. Tudo o que estiver preso no mesmo prop sai junto, como um grupo
 * (o prato leva a comida que está em cima dele), para o lado do prop que dá para a câmera (+x, um pouco à frente;
 * -x se não couber), e desce até a base dele. O que está EM CIMA do prop fica onde está, e o `ponto` (marcador
 * invisível) pode ficar dentro: ele serve justamente para apontar o que está lá dentro.
 */
function tirarDeDentro(objetos) {
  const corpos = objetos.map(corpo);
  for (const g of corpos) {
    if (!macico(g.o) || g.o.motion === "orbitar") continue;
    const presos = corpos.filter((c) => c !== g && c.o.kind !== "ponto" && c.o.motion !== "orbitar" && c.r < g.r * 0.95
      && Math.abs(c.o.x - g.o.x) <= g.hx * 0.92 && Math.abs(c.o.z - g.o.z) <= g.hz * 0.92
      && c.o.y < g.o.y + g.h * 0.85 && c.o.y + c.h * 0.5 > g.o.y);
    if (!presos.length) continue;
    const cx = presos.reduce((a, c) => a + c.o.x, 0) / presos.length, cz = presos.reduce((a, c) => a + c.o.z, 0) / presos.length;
    const R = Math.max(...presos.map((c) => Math.hypot(c.o.x - cx, c.o.z - cz) + c.r));
    const y0 = Math.min(...presos.map((c) => c.o.y));
    const lado = g.o.x + g.hx + R + 0.04 <= ALCANCE ? 1 : -1;
    const nx = clamp(g.o.x + lado * (g.hx + R + 0.04), -ALCANCE, ALCANCE), nz = clamp(g.o.z + g.hz * 0.35, -ALCANCE, ALCANCE);
    const dx = nx - cx, dz = nz - cz, dy = g.o.y - y0;
    for (const c of presos) { c.o.x = arred(c.o.x + dx); c.o.z = arred(c.o.z + dz); c.o.y = arred(Math.max(0, c.o.y + dy)); }
  }
}

/** Ângulos de câmera (graus) em que se confere se algo esconde o protagonista: cobrem os estilos mais usados. */
const OLHARES = [15, 35];
const LIMIAR_OCULTO = 0.22;

/** Quanto (0..1 da largura do menor) `b` esconde `a`, visto do ângulo `yaw`; 0 se `b` está atrás ou acima. */
function esconde(a, b, yaw) {
  const s = Math.sin(yaw * Math.PI / 180), c = Math.cos(yaw * Math.PI / 180);
  const fundoA = a.o.x * s + a.o.z * c, fundoB = b.o.x * s + b.o.z * c;
  if (fundoB <= fundoA + 0.05) return 0;
  // altura: b precisa alcançar o corpo de a (o que está acima da cabeça ou rente ao chão não esconde)
  if (b.o.y >= a.o.y + a.h * 0.85 || b.o.y + b.h <= a.o.y + a.h * 0.18) return 0;
  // a figura é um recorte de 1,25 × size com o emoji ocupando ~85%: meia largura visível ≈ 0,55 × size (+ folga da perspectiva)
  const la = a.o.kind === "figura" ? 0.6 * a.o.size : a.r, lb = b.o.kind === "figura" ? 0.6 * b.o.size : b.r;
  const xa = a.o.x * c - a.o.z * s, xb = b.o.x * c - b.o.z * s;
  const sobra = Math.min(xa + la, xb + lb) - Math.max(xa - la, xb - lb);
  return Math.max(0, sobra) / (2 * Math.min(la, lb));
}

/**
 * Tira da frente do protagonista o que o esconderia. Protagonistas: as figuras (sempre viradas para a
 * câmera, o personagem da cena) e o objeto do `focus` (o maior da cena não conta: costuma ser fundo,
 * como uma parede). O menor que está mais perto da câmera e na mesma linha
 * (ou do mesmo tamanho: duas figuras iguais, uma atrás da outra, também se separam)
 * vai para o LADO do protagonista: desliza em x e, se preciso, recua em z até a profundidade dele, pelo
 * menor caminho que o tira da frente sem bater em outro objeto. O que está dentro de outro objeto vai
 * junto com ele (o cesto leva os filhotes). Detalhes minúsculos (size até 0.2, como um marcador num
 * órgão) e o próprio `focus` ficam onde estão. Sem saída boa, nada se mexe. Devolve se algo se mexeu.
 */
function desocultar(objetos, focus) {
  const corpos = objetos.map(corpo);
  const herois = corpos.filter((c) => (c.o.id === focus && c.o.kind !== "ponto") || (c.o.kind === "figura" && c.o.size >= FIGURA_MIN) || c.o.kind === "personagem");
  const contido = (c) => corpos.some((g) => g !== c && dentro(c, g));
  const conteudo = (g) => corpos.filter((c) => c !== g && dentro(c, g));
  // pior ocultação causada pelo grupo (objeto + o que está dentro dele) se ele andar (dx, dz)
  const pior = (grupo, dx, dz) => {
    let p = 0;
    for (const b of grupo) {
      const x0 = b.o.x, z0 = b.o.z; // volta ao valor exato (somar e subtrair dx deixaria 0.6499999…)
      b.o.x = x0 + dx; b.o.z = z0 + dz;
      for (const a of herois) if (!grupo.includes(a) && a.o.size >= b.o.size && !dentro(b, a)) for (const yaw of OLHARES) p = Math.max(p, esconde(a, b, yaw));
      b.o.x = x0; b.o.z = z0;
    }
    return p;
  };
  const bate = (grupo, dx, dz) => grupo.some((b) => corpos.some((o) => !grupo.includes(o) && o.o.motion !== "orbitar" && !dentro(o, b) && !dentro(b, o)
    && !(b.o.y >= o.o.y + o.h * 0.7 || o.o.y >= b.o.y + b.h * 0.7) && Math.hypot(o.o.x - b.o.x - dx, o.o.z - b.o.z - dz) < (o.r + b.r) * 0.78));
  let mexeu = false;
  for (const b of corpos) {
    if (b.o.id === focus || b.o.kind === "ponto" || b.o.size <= 0.2 || b.o.motion === "orbitar" || contido(b)) continue;
    const grupo = [b, ...conteudo(b)];
    if (pior(grupo, 0, 0) <= LIMIAR_OCULTO) continue;
    // profundidade de referência: o protagonista mais próximo que ele esconde
    const alvo = herois.filter((a) => a !== b && a.o.size >= b.o.size).sort((p, q) => Math.hypot(p.o.x - b.o.x, p.o.z - b.o.z) - Math.hypot(q.o.x - b.o.x, q.o.z - b.o.z))[0];
    const recuo = alvo ? alvo.o.z - b.o.z : 0;
    let melhor = null;
    for (const f of [0, 0.35, 0.7, 1]) {
      const dz = recuo < 0 ? arred(recuo * f) : 0;
      for (let passo = 0; passo <= 40; passo++) {
        for (const lado of [1, -1]) {
          const dx = arred(lado * passo * 0.03);
          const custo = Math.abs(dx) + Math.abs(dz) * 0.8;
          if (melhor && custo >= melhor.custo) continue;
          if (grupo.some((g) => Math.abs(g.o.x + dx) > ALCANCE || Math.abs(g.o.z + dz) > ALCANCE)) continue;
          if (pior(grupo, dx, dz) <= LIMIAR_OCULTO - 0.05 && !bate(grupo, dx, dz)) melhor = { dx, dz, custo };
        }
      }
    }
    if (melhor) { for (const g of grupo) { g.o.x = arred(g.o.x + melhor.dx); g.o.z = arred(g.o.z + melhor.dz); } mexeu = true; }
  }
  return mexeu;
}

function objeto(bruto, plano, ultimaEntrada) {
  const q = obj(bruto);
  let nome = typeof q.name === "string" ? q.name.trim() : "";
  let kind = escolher("kind", q.kind, "prop");
  let parts = lista(q.parts).slice(0, LIMITS.parts).map(peca);
  let emoji = firstEmoji(nome) || firstEmoji(q.emoji);
  let def = null;

  if (kind === "figura" && !emoji) kind = parts.length ? "modelo" : "prop";
  if (kind === "modelo" && !parts.length) kind = "prop";
  if (kind === "personagem") {
    const c = castDe(nome || q.name);
    if (plano) { nome = emoji = c.emoji; kind = "figura"; parts = []; } else { nome = c.id; parts = []; }
  }
  if (kind === "ponto" && plano) return null; // os formatos 2D não têm maquete para marcar
  if (kind === "prop") {
    def = findProp(nome);
    if (!def) {
      if (parts.length) kind = "modelo";
      else if (emoji) kind = "figura";
      else return null; // nome fora do catálogo, sem peças e sem emoji: não há o que desenhar
    }
  }
  if (plano) {
    // formatos 2D só desenham figuras: o prop vira o emoji dele
    if (kind === "prop") { nome = def.emoji; kind = "figura"; } else if (kind === "modelo") {
      const d = findProp(nome);
      if (!d) return null;
      nome = d.emoji; kind = "figura";
    } else nome = emoji;
    parts = [];
  } else if (kind === "figura") { nome = corpoDe(emoji); parts = []; } else if (kind === "prop") { nome = def.nome; parts = []; } else if (kind === "ponto") { nome = texto(nome, 3, 24) || "ponto"; parts = []; } else if (kind === "personagem") { parts = []; } else nome = texto(nome, 3, 24) || "modelo";

  let y = clamp(n(q.y), LIMITS.height[0], LIMITS.height[1]);
  // objetos do ar (sol, nuvem, avião) esquecidos no chão sobem para a altura natural deles
  if (!plano && kind === "prop" && def.ar >= 0.5 && y < 0.05) y = def.ar;
  const tam = n(q.size);
  const idBruto = slug(q.id) || slug(kind === "figura" ? "figura" : nome) || "objeto";
  return {
    id: idBruto.slice(0, ID_MAX).replace(/-+$/, "") || "objeto",
    kind, name: nome, parts,
    x: arred(clamp(n(q.x), -ALCANCE, ALCANCE)), y: arred(y), z: plano ? 0 : arred(clamp(n(q.z), -ALCANCE, ALCANCE)),
    size: arred(kind === "ponto" ? clamp(tam > 0 ? tam : 0.15, 0.08, 0.3) : clamp(tam > 0 ? tam : kind === "personagem" ? 0.75 : 0.5, plano ? 0.2 : kind === "figura" ? FIGURA_MIN : LIMITS.size[0], plano ? 1 : LIMITS.size[1])),
    yaw: arred(((n(q.yaw) % 360) + 360) % 360, 1),
    color: cor(q.color),
    enter: escolher("enter", q.enter, "surgir"),
    at: arred(clamp(n(q.at), 0, ultimaEntrada), 2),
    motion: kind === "ponto" ? "parado" : escolher("motion", q.motion, "parado"),
    _de: [slug(q.id), slug(typeof q.name === "string" ? q.name : "")],
  };
}

function cena(bruta, ini, fim, plano, ultima) {
  const c = daVersao1(obj(bruta));
  // as contas usam o início e o fim já arredondados (como saem): a segunda passada vê a mesma duração
  ini = arred(ini, 2); fim = arred(fim, 2);
  const dur = Math.max(0.2, fim - ini);
  const transition = plano || ultima ? "corte" : escolher("transition", c.transition, "corte");
  // nada entra quando a cena já está indo embora (corte: os últimos 0.4 s; viagem e giro: antes de a maquete partir)
  const ultimaEntrada = Math.max(0, (plano ? dur : calloutDeadline(transition, dur)) - 0.4);
  const max = plano ? LIMITS.figuras2d : LIMITS.objects;
  const objetos = [];
  for (const o of lista(c.objects)) {
    if (objetos.length >= max) break;
    const feito = objeto(o, plano, ultimaEntrada);
    if (feito) objetos.push(feito);
  }
  // ids únicos, e um mapa do que a IA escreveu (id ou nome) para o id final
  const usados = new Set(), mapa = new Map();
  for (const o of objetos) {
    let id = o.id, k = 2;
    while (usados.has(id)) id = `${o.id}-${k++}`;
    usados.add(id);
    for (const de of [o._de[0], id, o._de[1]]) if (de && !mapa.has(de)) mapa.set(de, id);
    o.id = id;
    delete o._de;
  }
  const ref = (v) => mapa.get(slug(v)) ?? "";
  const focus = plano ? "" : ref(c.focus);
  if (!plano) {
    marcadores(objetos, new Set([focus, ...lista(c.callouts).map((k) => ref(obj(k).target)), ...lista(c.effects).flatMap((e) => [ref(obj(e).from), ref(obj(e).to)])].filter(Boolean)));
    // o protagonista já está em cena no corte (ou logo depois): a cena não abre num palco vazio
    const prot = objetos.find((o) => o.id === focus && o.kind !== "ponto");
    if (prot && prot.enter !== "nenhuma" && prot.at > FOCO_ATE) prot.at = FOCO_ATE;
    arrumar(objetos, focus);
  }

  const callouts = [];
  if (!plano) {
    for (const k of lista(c.callouts)) {
      if (callouts.length >= LIMITS.callouts) break;
      const q = obj(k);
      const target = ref(q.target);
      const text = texto(q.text, LIMITS.calloutWords, LIMITS.calloutChars);
      // uma etiqueta por objeto: a segunda no mesmo alvo disputaria o mesmo lugar na tela
      if (!target || !text || callouts.some((x) => x.target === target)) continue;
      callouts.push({ target, text, at: arred(clamp(Math.max(n(q.at), cedoDe(objetos, target)), 0, Math.max(0, dur - 0.3)), 2) });
    }
  }

  const effects = [];
  if (!plano) {
    for (const e of lista(c.effects)) {
      if (effects.length >= LIMITS.effects) break;
      const q = obj(e);
      const kind = escolher("effect", q.kind, "");
      if (!kind) continue;
      const from = ref(q.from);
      let to = ref(q.to);
      if (to === from) to = "";
      if ((EFFECTS_NEED_FROM.includes(kind) && !from) || (EFFECTS_NEED_TO.includes(kind) && !to)) continue;
      const forca = n(q.force);
      // o efeito espera os objetos dele entrarem: onda que sai do nada para o nada parece erro
      let at = n(q.at);
      for (const id of [from, to]) {
        const o = id && objetos.find((x) => x.id === id);
        if (o && o.enter !== "nenhuma") at = Math.max(at, o.at + 0.1);
      }
      effects.push({ kind, from, to, color: cor(q.color), at: arred(clamp(at, 0, Math.max(0, dur - 0.3)), 2), force: arred(forca > 0 ? clamp(forca, 0.05, 1) : 0.5, 2) });
    }
  }

  const st = obj(c.stat);
  const valor = texto(intervalo(st.value), 2, LIMITS.statChars);
  const stat = valor
    ? { value: valor, unit: texto(st.unit, 2, LIMITS.unitChars), label: texto(st.label, 5, LIMITS.statLabelChars), at: arred(clamp(n(st.at), 0, Math.max(0, dur - 0.5)), 2) }
    : { value: "", unit: "", label: "", at: 0 };

  return {
    start: arred(ini, 2), end: arred(fim, 2),
    title: texto(c.title, LIMITS.titleWords, LIMITS.titleChars),
    stage: plano ? "nenhum" : escolher("stage", c.stage, "chao"),
    ground: plano ? "" : cor(c.ground),
    sky: cor(c.sky),
    camera: plano ? "fixa" : escolher("camera", c.camera, "orbita"),
    focus,
    objects: objetos, callouts, stat, effects,
    transition,
  };
}

/**
 * "Esfera marcadora" → `ponto`. Antes do `ponto` existir, o guia pedia um modelo de UMA esfera miúda (size até
 * 0.2) no lugar exato de um órgão ou de uma peça, alvo de etiqueta, efeito ou `focus`; na tela ela virava uma
 * bola colorida sem explicação grudada no bicho. Só converte a esfera que está sobre outro objeto (o centro dela
 * cai no contorno dele, com folga, e na altura dele) e que alguém usa: uma bolinha solta no ar continua bolinha.
 */
function marcadores(objetos, usados) {
  for (const m of objetos) {
    if (m.kind !== "modelo" || m.parts.length !== 1 || m.parts[0].shape !== "esfera" || m.size > 0.2 || !usados.has(m.id)) continue;
    const sobre = objetos.some((o) => {
      if (o === m || o.kind === "ponto" || o.size < m.size * 2) return false;
      const c = corpo(o);
      return Math.abs(m.x - o.x) <= c.hx + 0.18 && Math.abs(m.z - o.z) <= c.hz + 0.18 && m.y >= o.y - 0.05 && m.y <= o.y + c.h + 0.05;
    });
    if (!sobre) continue;
    m.kind = "ponto";
    m.parts = [];
    m.motion = "parado";
    m.size = arred(clamp(m.size, 0.08, 0.3));
  }
}

/**
 * Primeira cena: o quadro 0 é a capa do vídeo no feed. O protagonista (`focus`, ou o maior objeto no chão)
 * já está parado no lugar quando o vídeo abre, em vez de surgir 0,3 s depois de um palco vazio.
 */
function capaComHeroi(c) {
  const vale = (o) => o.kind !== "ponto" && o.motion !== "orbitar";
  let h = c.objects.find((o) => o.id === c.focus && vale(o));
  if (!h) {
    let m = 0;
    for (const o of c.objects) {
      if (!vale(o) || o.y > 0.8) continue;
      const d = medidas(o), v = Math.max(d[0], d[2], d[1] * 0.75) * o.size;
      if (v > m) { m = v; h = o; }
    }
  }
  if (h && h.enter !== "nenhuma") { h.enter = "nenhuma"; h.at = 0; }
}

/** Coisas da casa que pedem a cozinha (o resto da categoria "casa" vai para a sala). */
const DA_COZINHA = new Set(["micro-ondas", "geladeira", "fogao", "panela", "prato", "xicara", "tigela", "copo", "mesa-de-jantar"]);
/** O que só existe na rua: com isso na cena, o bloco de cidade foi escolhido de propósito. */
const DA_RUA = new Set(["predio", "carro", "aviao", "foguete", "casa"]);
/** Enfeite de rua que não cabe num cômodo (sai se ninguém apontar para ele). */
const FORA_DE_CASA = new Set(["arvore", "pinheiro", "montanha", "predio", "carro", "aviao", "foguete", "casa"]);

/**
 * Assunto de dentro de casa (micro-ondas, geladeira, TV) não acontece num quarteirão. Quando a IA põe esses
 * objetos no palco "cidade" sem nada que seja de rua, a cena vai para a cozinha (ou a sala); as outras cenas
 * de cidade sem rua do mesmo vídeo vão para o mesmo cômodo, para o lugar não mudar à toa. Nos cômodos sai o
 * enfeite de rua (árvore, prédio, carro) que nenhuma etiqueta, efeito ou foco usa.
 */
function dentroDeCasa(scenes) {
  const defs = (c) => c.objects.filter((o) => o.kind !== "figura").map((o) => findProp(o.name)).filter(Boolean);
  const daRua = (c) => defs(c).some((p) => DA_RUA.has(p.nome));
  const deCasa = scenes.filter((c) => c.stage === "cidade" && !daRua(c)).flatMap(defs).filter((p) => p.categoria === "casa");
  if (deCasa.length) {
    const comodo = deCasa.some((p) => DA_COZINHA.has(p.nome)) ? "cozinha" : "sala";
    // a cor de chão foi escolhida para o asfalto: no cômodo vale o piso dele
    for (const c of scenes) if (c.stage === "cidade" && !daRua(c)) { c.stage = comodo; c.ground = ""; }
  }
  for (const c of scenes) {
    if (!INDOOR_STAGES.includes(c.stage)) continue;
    const usados = new Set([c.focus, ...c.callouts.map((q) => q.target), ...c.effects.flatMap((e) => [e.from, e.to])].filter(Boolean));
    const ficam = c.objects.filter((o) => usados.has(o.id) || o.kind !== "prop" || !FORA_DE_CASA.has(o.name));
    // sem o enfeite, a maquete se arruma de novo (a próxima passada do normalizar já a vê assim)
    if (ficam.length < c.objects.length) { c.objects = ficam; arrumar(c.objects, c.focus); }
  }
}

/** Primeiro instante em que a etiqueta de um objeto pode aparecer: 0.3 s depois de ele entrar. */
function cedoDe(objetos, id) {
  const o = objetos.find((x) => x.id === id);
  return !o || o.enter === "nenhuma" ? 0.15 : o.at + 0.3;
}

/**
 * Tempo de leitura das etiquetas. Cada uma precisa ficar CALLOUT_READ segundos na tela antes de a cena
 * começar a sair (no corte, até o fim; na viagem e no giro, até a maquete partir). Em português a palavra
 * que importa costuma fechar a frase, então a etiqueta pedida no fim da cena:
 *   1) vai para o começo da cena seguinte, se o mesmo objeto (mesmo id) continua lá;
 *   2) senão, é puxada para antes do limite (e, se o objeto entra tarde demais, ele também entra antes).
 */
function garantirLeitura(scenes) {
  scenes.forEach((c, k) => {
    const dur = c.end - c.start;
    const limite = arred(calloutDeadline(c.transition, dur) - CALLOUT_READ, 2);
    const TOL = 0.011; // um centésimo de folga: os tempos saem arredondados em centésimos
    const prox = scenes[k + 1];
    const ficam = [];
    for (const call of c.callouts) {
      if (call.at <= limite + TOL) { ficam.push(call); continue; }
      const cedo = cedoDe(c.objects, call.target);
      if (cedo <= limite + TOL) { ficam.push({ ...call, at: arred(Math.max(cedo, limite), 2) }); continue; }
      // o objeto entra tarde demais para a etiqueta caber: ela abre a cena seguinte, se ele continua lá
      const la = prox && prox.objects.find((o) => o.id === call.target);
      if (la && (la.enter === "nenhuma" || la.at <= 0.3) && prox.callouts.length < LIMITS.callouts && !prox.callouts.some((x) => x.target === call.target)) {
        prox.callouts.unshift({ ...call, at: arred(cedoDe(prox.objects, call.target), 2) });
        continue;
      }
      // senão o objeto entra um pouco antes, para a etiqueta ainda ter tempo de ser lida
      const alvo = c.objects.find((o) => o.id === call.target);
      if (alvo && alvo.enter !== "nenhuma") alvo.at = arred(Math.max(0, limite - 0.3), 2);
      ficam.push({ ...call, at: arred(Math.max(0, cedoDe(c.objects, call.target)), 2) });
    }
    c.callouts = ficam;
  });
}

/**
 * Quem fala. Só um objeto por cena mexe a boca (dois falando ao mesmo tempo com a mesma voz parece erro).
 * No "falante" toda cena tem um objeto falando; no "vlog" o protagonista (um personagem) está em toda cena.
 */
function elenco(scenes, format) {
  const falavel = (o) => o.kind !== "figura" && o.kind !== "ponto";
  let protagonista = null;
  if (format === "vlog") {
    for (const c of scenes) { protagonista = c.objects.find((o) => o.kind === "personagem") ?? null; if (protagonista) break; }
  }
  scenes.forEach((c, i) => {
    if (format === "vlog" && protagonista && !c.objects.some((o) => o.kind === "personagem") && c.objects.length < LIMITS.objects) {
      const antes = i > 0 && scenes[i - 1].objects.some((o) => o.id === protagonista.id);
      const id = c.objects.some((o) => o.id === protagonista.id) ? `${protagonista.id}-2` : protagonista.id;
      c.objects.push({ ...protagonista, id, x: 0, z: 0.35, y: 0, enter: antes ? "nenhuma" : "surgir", at: 0, motion: "falar" });
    }
    const falando = c.objects.filter((o) => o.motion === "falar");
    if (falando.length > 1) {
      const fica = falando.find((o) => o.id === c.focus) ?? falando.find((o) => o.kind === "personagem") ?? falando[0];
      for (const o of falando) if (o !== fica) o.motion = "parado";
    } else if (!falando.length && (format === "falante" || format === "vlog")) {
      const cands = c.objects.filter(format === "vlog" ? (o) => o.kind === "personagem" : falavel);
      const alvo = cands.find((o) => o.id === c.focus) ?? cands.sort((a, b) => b.size - a.size)[0];
      // personagem que acena, aponta ou comemora continua no gesto e mexe a boca junto (`voz`)
      if (alvo && alvo.kind === "personagem" && CHARACTER_MOTIONS.includes(alvo.motion)) alvo.voz = true;
      else if (alvo) alvo.motion = "falar";
    }
  });
}

/**
 * Normaliza um grafo de cenas.
 *   graph  o que a IA devolveu: { scenes: [...] } (ou qualquer coisa)
 *   opts   { duration: segundos da narração, format: "explicativo" | "falante" | "vlog" | "edit" | "historinha" | "lista" }
 * Devolve sempre { scenes: [ao menos uma] } no formato exato do esquema.
 */
export function normalizar(graph, opts) {
  try {
    const plano = FLAT_FORMATS.includes(obj(opts).format);
    const brutas = lista(obj(graph).scenes).filter((s) => s && typeof s === "object" && !Array.isArray(s));
    let duracao = n(obj(opts).duration);
    if (!(duracao > 0)) duracao = Math.max(0, ...brutas.map((s) => Math.max(n(s.end), n(s.start) + 3))) || 10;
    duracao = clamp(duracao, 1, 3600);

    // em ordem de início (empate: a ordem em que vieram), a primeira em 0, nenhuma curta demais
    const ordem = brutas.map((s, i) => ({ s, i, ini: clamp(n(s.start, i === 0 ? 0 : NaN), 0, duracao) })).filter((x) => Number.isFinite(x.ini)).sort((a, b) => a.ini - b.ini || a.i - b.i);
    const ficam = [];
    for (const x of ordem) {
      if (ficam.length >= LIMITS.scenes) break;
      if (!ficam.length) { ficam.push({ ...x, ini: 0 }); continue; }
      if (x.ini - ficam[ficam.length - 1].ini < LIMITS.minScene || duracao - x.ini < LIMITS.minScene) continue;
      ficam.push(x);
    }
    if (!ficam.length) ficam.push({ s: {}, ini: 0 });
    const scenes = ficam.map((x, i) => cena(x.s, x.ini, i < ficam.length - 1 ? ficam[i + 1].ini : duracao, plano, i === ficam.length - 1));
    if (!plano) {
      // primeiro as etiquetas (podem passar para a cena seguinte); depois o cômodo, que só tira o que ninguém usa;
      // por último a capa, que escolhe o herói da primeira cena entre o que sobrou
      garantirLeitura(scenes);
      dentroDeCasa(scenes);
      // o mesmo marcador (mesmo id) numa cena em que ninguém o usa também vira `ponto`: senão a bola reaparece ali
      const pontos = new Set(scenes.flatMap((c) => c.objects.filter((o) => o.kind === "ponto").map((o) => o.id)));
      if (pontos.size) for (const c of scenes) marcadores(c.objects, pontos);
      elenco(scenes, obj(opts).format);
      capaComHeroi(scenes[0]);
    }
    return { scenes };
  } catch {
    // nunca deveria acontecer; se acontecer, o vídeo sai com uma cena vazia em vez de quebrar
    const fim = Number.isFinite(opts?.duration) && opts.duration > 0 ? opts.duration : 10;
    return { scenes: [{ start: 0, end: fim, title: "", stage: "nenhum", ground: "", sky: "", camera: "orbita", focus: "", objects: [], callouts: [], stat: { value: "", unit: "", label: "", at: 0 }, effects: [], transition: "corte" }] };
  }
}
