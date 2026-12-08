// Etiquetas (callouts): texto curto preso a um objeto da maquete por uma linha de chamada.
// A posição na tela vem da MESMA câmera da maquete (projetada aqui em JS), então a etiqueta
// acompanha o objeto enquanto a câmera se move. O lugar de cada etiqueta é escolhido uma vez por
// cena (num instante de referência), para não pular de um quadro para o outro: as etiquetas da
// cena são planejadas JUNTAS, testando todas as combinações de posições candidatas, e a escolhida
// é a que não cobre objetos (nem o próprio alvo), abre para o lado em que o alvo está, não cruza
// linhas entre si nem passa linha por cima de outra etiqueta, e fica fora da coluna de botões do app.
import React, { useMemo } from "react";
import { clamp, easeOut, prog, springAt } from "../lib/util.js";
import { estadoDoObjeto } from "../three/Objeto.jsx";
import { TELA, ZONAS, aplicarCamera, cameraEm, novaCamera, projetar, tetoDaSeta } from "../three/mundo.js";
import { larguraMedia } from "./Titulo.jsx";

/** A coluna da direita é dos botões do TikTok/Reels: nenhuma etiqueta passa de x = 940. */
const LIMITE_DIREITA = TELA.w - ZONAS.seguroDireita;
const LIMITE_ESQUERDA = 36;
const LIMITE_BASE = 1335;

/** Caixa (px) que o texto da etiqueta ocupa. */
function medir(texto, R) {
  const alta = R.caixa === "alta";
  const k = larguraMedia(R.fonte, R.peso, alta) * (1 + (R.espaco ?? 0));
  const numero = R.numerado ? R.tam * 1.5 : 0;
  const pad = R.variante === "texto" ? 6 : R.variante === "pilula" ? R.tam * 0.62 : R.tam * 0.46;
  return { w: Math.round(texto.length * R.tam * k + pad * 2 + numero), h: Math.round(R.tam * (R.variante === "texto" ? 1.3 : 1.75)), pad };
}

/** Ponto de ancoragem de um objeto (um pouco acima do meio) no mundo, no instante t da cena. */
function ancoraDe(cena, o, t, tema, camYaw) {
  const st = estadoDoObjeto(o, t, tema, camYaw);
  if (!st.visivel) return null;
  const alto = o.info.dims[1] * o.size * st.esc[1];
  return { ponto: [cena.origem[0] + st.pos[0], cena.origem[1] + st.pos[1] + alto * 0.6, cena.origem[2] + st.pos[2]], raio: Math.max(o.info.dims[0], o.info.dims[1]) * o.size * 0.5, k: st.k };
}

/** Caixa (px) que um objeto ocupa na tela: as oito quinas projetadas (a figura é um recorte virado para a câmera). */
function caixaDoObjeto(cena, o, t, tema, camYaw, cam) {
  const st = estadoDoObjeto(o, t, tema, camYaw);
  if (!st.visivel) return null;
  const O = cena.origem, [w, h, d] = o.info.dims;
  const sx = o.size * st.esc[0], sy = o.size * st.esc[1], sz = o.size * st.esc[2];
  if (o.info.tipo === "figura") {
    const c = projetar(cam, [O[0] + st.pos[0], O[1] + st.pos[1] + 0.55 * sy, O[2] + st.pos[2]]);
    if (c.atras) return null;
    const r = 0.46 * sx * c.escala, a = 0.56 * sy * c.escala;
    return { x: c.x - r, y: c.y - a, w: 2 * r, h: 2 * a };
  }
  const cy = Math.cos(st.rot[1]), sn = Math.sin(st.rot[1]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const ux of [-0.5, 0.5]) for (const uz of [-0.5, 0.5]) for (const uy of [0, 1]) {
    const lx = ux * w * sx, lz = uz * d * sz;
    const p = projetar(cam, [O[0] + st.pos[0] + lx * cy + lz * sn, O[1] + st.pos[1] + uy * h * sy, O[2] + st.pos[2] - lx * sn + lz * cy]);
    if (p.atras) return null;
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** De onde a linha sai da etiqueta: a borda mais próxima da âncora (o desenho técnico chega por baixo do texto). */
function pontaDaLinha(p, caixa, R) {
  const cx = caixa.x + caixa.w / 2, cy = caixa.y + caixa.h / 2;
  if (R.variante === "texto") return { x: p.x <= cx ? caixa.x : caixa.x + caixa.w, y: caixa.y + caixa.h + 2 };
  if (p.y > caixa.y - 10 && p.y < caixa.y + caixa.h + 10) return { x: p.x < cx ? caixa.x : caixa.x + caixa.w, y: cy };
  return { x: clamp(p.x, caixa.x + 14, caixa.x + caixa.w - 14), y: p.y < cy ? caixa.y : caixa.y + caixa.h };
}

const areaComum = (a, b, folga = 0) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) + folga - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) + folga - Math.max(a.y, b.y));
const dentroDe = (p, c, folga = 0) => p.x > c.x - folga && p.x < c.x + c.w + folga && p.y > c.y - folga && p.y < c.y + c.h + folga;
/** Os segmentos p1-p2 e q1-q2 se cruzam? */
function cruzam(p1, p2, q1, q2) {
  const o = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return o(p1, p2, q1) !== o(p1, p2, q2) && o(q1, q2, p1) !== o(q1, q2, p2);
}
/** O segmento a-b passa por dentro da caixa (encolhida um pouco)? */
function cortaCaixa(a, b, c, encolhe = 6) {
  const k = { x: c.x + encolhe, y: c.y + encolhe, w: c.w - 2 * encolhe, h: c.h - 2 * encolhe };
  if (k.w <= 0 || k.h <= 0) return false;
  if (dentroDe(a, k) || dentroDe(b, k)) return true;
  const q = [{ x: k.x, y: k.y }, { x: k.x + k.w, y: k.y }, { x: k.x + k.w, y: k.y + k.h }, { x: k.x, y: k.y + k.h }];
  return q.some((v, i) => cruzam(a, b, v, q[(i + 1) % 4]));
}

/**
 * Escolhe, uma vez por cena, onde cada etiqueta fica. Devolve [{ dx, dy, m }] por callout (ou null):
 * o deslocamento da caixa em relação à âncora, que acompanha o objeto quadro a quadro.
 */
function planejar(mundo, cena) {
  const { tema } = mundo;
  const R = tema.rotulo;
  const lista = Array.isArray(cena.callouts) ? cena.callouts : [];
  if (!lista.length) return [];
  // instante de referência: depois de tudo ter entrado, perto do meio da cena
  const tRef = clamp(Math.max(cena.dur * 0.55, ...lista.map((c) => (c.at ?? 0) + 0.5)), 0, Math.max(0, cena.dur - 0.1));
  const pose = cameraEm(mundo, cena.ini + tRef);
  const cam = aplicarCamera(novaCamera(), pose);
  const lim = { esq: LIMITE_ESQUERDA, dir: LIMITE_DIREITA, topo: cena.zona.topo - 6, base: LIMITE_BASE };
  // obstáculos: a caixa de cada objeto visível na tela
  const corpos = cena.objetos.map((o) => {
    const c = caixaDoObjeto(cena, { ...o, enter: "nenhuma" }, tRef, tema, pose.yaw, cam);
    return c ? { id: o.id, ...c } : null;
  }).filter(Boolean);
  // a seta que desce do alto sobre um objeto (efeito "seta" só com origem) também é obstáculo:
  // a etiqueta não a cobre (mesma conta de altura do Efeitos.jsx)
  for (const ef of Array.isArray(cena.effects) ? cena.effects : []) {
    if (ef?.kind !== "seta" || !ef.from || ef.to) continue;
    const de = cena.objetos.find((o) => o.id === ef.from);
    if (!de) continue;
    const teto = tetoDaSeta(cena.objetos, de);
    const O = cena.origem;
    const a = projetar(cam, [O[0] + de.x, O[1] + teto, O[2] + de.z]), b = projetar(cam, [O[0] + de.x, O[1] + teto + 0.6, O[2] + de.z]);
    if (a.atras || b.atras) continue;
    const meia = Math.max(14, 0.12 * a.escala);
    corpos.push({ id: `seta:${de.id}`, x: Math.min(a.x, b.x) - meia, y: Math.min(a.y, b.y), w: 2 * meia + Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  }

  // candidatas de cada etiqueta, já com o custo de cada uma sozinha
  const opcoes = lista.map((c) => {
    const o = cena.objetos.find((x) => x.id === c.target);
    const a = o && ancoraDe(cena, { ...o, enter: "nenhuma" }, tRef, tema, pose.yaw);
    if (!a) return null;
    const p = projetar(cam, a.ponto);
    if (p.atras) return null;
    const m = medir(String(c.text ?? ""), R);
    const alvo = corpos.find((b) => b.id === c.target);
    // marcador (`ponto`): as candidatas abrem a partir do objeto em que ele está, senão todas caem em cima dele
    const dono = o.info?.tipo === "ponto" && o.hospede ? corpos.find((b) => b.id === o.hospede.id) : null;
    const raio = dono ? Math.max(dono.w, dono.h) / 2 : alvo ? Math.max(alvo.w, alvo.h) / 2 : a.raio * p.escala;
    const lista2 = [];
    const add = (lado, x, y) => {
      const caixa = { x: clamp(x, lim.esq, lim.dir - m.w), y: clamp(y, lim.topo, lim.base - m.h), w: m.w, h: m.h };
      const ponta = pontaDaLinha(p, caixa, R);
      let custo = Math.hypot(ponta.x - p.x, ponta.y - p.y) * 0.08;
      // abre para o lado de fora: alvo à esquerda do centro → etiqueta à esquerda
      if (lado !== 0 && lado !== (p.x < TELA.w / 2 ? -1 : 1)) custo += 45;
      if (caixa.y > p.y) custo += 22; // por cima lê melhor (embaixo fica a legenda)
      if (dentroDe(p, caixa, 12)) custo += 900; // a etiqueta não pode cobrir o ponto que ela aponta
      for (const b of corpos) {
        const frac = areaComum(caixa, b, 10) / (m.w * m.h);
        custo += frac * (b.id === c.target ? 260 : 520);
        if (b.id !== c.target && cortaCaixa(p, ponta, b)) custo += 70;
      }
      // no dono do marcador (um bicho, uma pessoa), cobrir a cabeça é o pior: se não houver lugar livre, que cubra o corpo
      if (dono) custo += (areaComum(caixa, { x: dono.x, y: dono.y, w: dono.w, h: dono.h * 0.4 }, 0) / (m.w * m.h)) * 700;
      lista2.push({ caixa, ponta, custo });
    };
    for (const lado of [-1, 1]) {
      for (const g of [raio * 0.35 + 50, raio * 0.6 + 100, raio * 0.9 + 170]) {
        for (const dy of [-210, -130, -60, 10, 90]) add(lado, lado < 0 ? p.x - g - m.w : p.x + g, p.y + dy - m.h / 2);
      }
    }
    for (const g of [raio * 0.7 + 60, raio + 140]) { add(0, p.x - m.w / 2, p.y - g - m.h); add(0, p.x - m.w / 2, p.y + g); }
    if (dono) {
      // rente ao contorno do dono: em cima dele e dos dois lados, na altura do marcador
      add(0, p.x - m.w / 2, dono.y - m.h - 24);
      add(-1, dono.x - m.w - 24, p.y - m.h / 2);
      add(1, dono.x + dono.w + 24, p.y - m.h / 2);
    }
    return { p, m, lista: lista2 };
  });

  // todas as combinações (no máximo 3 etiquetas × ~34 candidatas): cobre também as interações entre elas
  const ativos = opcoes.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
  const par = (i, a, j, b) => {
    const A = opcoes[i], B = opcoes[j], ca = A.lista[a], cb = B.lista[b];
    let custo = 0;
    if (areaComum(ca.caixa, cb.caixa, 16) > 0) custo += 2400;
    if (cruzam(A.p, ca.ponta, B.p, cb.ponta)) custo += 900;
    if (cortaCaixa(A.p, ca.ponta, cb.caixa, 2) || cortaCaixa(B.p, cb.ponta, ca.caixa, 2)) custo += 700;
    if (dentroDe(A.p, cb.caixa, 10) || dentroDe(B.p, ca.caixa, 10)) custo += 700;
    return custo;
  };
  let melhor = null;
  const escolha = new Array(ativos.length).fill(0);
  const andar = (k, soma) => {
    if (melhor && soma >= melhor.soma) return;
    if (k === ativos.length) { melhor = { soma, escolha: [...escolha] }; return; }
    const i = ativos[k];
    const ordem = opcoes[i].lista.map((c, a) => [c.custo, a]).sort((x, y) => x[0] - y[0]);
    for (const [custo, a] of ordem) {
      let s = soma + custo;
      for (let q = 0; q < k; q++) s += par(ativos[q], escolha[q], i, a);
      escolha[k] = a;
      andar(k + 1, s);
    }
  };
  andar(0, 0);
  const plano = lista.map(() => null);
  ativos.forEach((i, k) => {
    const o = opcoes[i], c = o.lista[melhor.escolha[k]];
    plano[i] = { dx: c.caixa.x - o.p.x, dy: c.caixa.y - o.p.y, m: o.m };
  });
  return plano;
}

function Marca({ tipo, x, y, cor, fundo, s }) {
  if (tipo === "nenhuma" || s <= 0.01) return null;
  const r = 9 * s;
  if (tipo === "losango") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={fundo} stroke={cor} strokeWidth={4} transform={`rotate(45 ${x} ${y})`} />;
  if (tipo === "anel") return <><circle cx={x} cy={y} r={r * 1.25} fill="none" stroke={cor} strokeWidth={2.5} /><circle cx={x} cy={y} r={r * 0.42} fill={cor} /></>;
  if (tipo === "triangulo") return <polygon points={`${x},${y + r} ${x - r},${y - r * 0.8} ${x + r},${y - r * 0.8}`} fill={cor} />;
  return <circle cx={x} cy={y} r={r * 0.8} fill={cor} stroke={fundo} strokeWidth={fundo ? 3 : 0} />;
}

/** Todas as etiquetas da cena em curso. `tempo` em segundos do vídeo. */
export function Rotulos({ mundo, indice, tempo, escuro, some }) {
  const { tema } = mundo;
  const R = tema.rotulo;
  const cena = mundo.cenas[indice];
  const plano = useMemo(() => planejar(mundo, cena), [mundo, cena]);
  const lista = Array.isArray(cena.callouts) ? cena.callouts : [];
  if (!lista.length || some >= 1) return null;
  const t = tempo - cena.ini;
  const pose = cameraEm(mundo, tempo);
  const cam = aplicarCamera(novaCamera(), pose);
  const topo = cena.zona.topo - 6;
  const corTexto = R.cor === "destaque" ? tema.destaque : R.variante === "texto" && escuro && tema.fundo.tipo === "degrade" ? "#ffffff" : R.cor;
  const corLinhaBase = R.variante === "texto" && escuro && tema.fundo.tipo === "degrade" ? "#ffffff" : R.linha.cor;
  const linhas = [], caixas = [];

  lista.forEach((c, i) => {
    const pl = plano[i];
    const o = cena.objetos.find((x) => x.id === c.target);
    if (!pl || !o) return;
    const te = t - Math.max(c.at ?? 0, o.enter === "nenhuma" ? 0 : (o.at ?? 0) + 0.25);
    if (te < 0) return;
    const a = ancoraDe(cena, o, t, tema, pose.yaw);
    if (!a) return;
    const p = projetar(cam, a.ponto);
    if (p.atras || p.x < -80 || p.x > TELA.w + 80 || p.y < 120 || p.y > 1500) return;
    const { m } = pl;
    const x = clamp(p.x + pl.dx, LIMITE_ESQUERDA, LIMITE_DIREITA - m.w);
    const y = clamp(p.y + pl.dy, topo, LIMITE_BASE - m.h);
    const destaque = tema.mono && o.info.explicit ? tema.vivo(o.info.main) : null;
    const corLinha = destaque ?? corLinhaBase;
    const cresce = easeOut(prog(te, 0.04, 0.3));
    const pop = springAt(te - 0.16, { freq: 2.8, damp: 0.55 });
    const marca = springAt(te, { freq: 3, damp: 0.5 });
    const op = (1 - some) * clamp(te * 9, 0, 1);

    // de onde a linha sai da etiqueta: a borda mais próxima da âncora (a mesma conta do planejamento)
    const cx = x + m.w / 2, cy = y + m.h / 2;
    const ponta = pontaDaLinha(p, { x, y, w: m.w, h: m.h }, R);
    const fx = ponta.x, fy = ponta.y;
    const extra = R.variante === "texto" ? [p.x <= cx ? x + m.w : x, fy] : null;
    const ex = p.x + (fx - p.x) * cresce, ey = p.y + (fy - p.y) * cresce;
    const traco = R.linha.estilo === "tracejada" ? "14 10" : R.linha.estilo === "pontilhada" ? `0.1 ${R.linha.larg * 3.4}` : undefined;
    let d = `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    if (R.linha.estilo === "curva") {
      const mx = (p.x + ex) / 2 + (ey - p.y) * 0.22, my = (p.y + ey) / 2 - (ex - p.x) * 0.22;
      d = `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
    }
    if (extra && cresce >= 1) {
      const u = easeOut(prog(te, 0.3, 0.5));
      d += ` L ${(fx + (extra[0] - fx) * u).toFixed(1)} ${extra[1].toFixed(1)}`;
    }
    linhas.push(
      <g key={i} opacity={op}>
        {R.halo || R.fundo ? <path d={d} fill="none" stroke={R.halo ?? tema.papel} strokeWidth={R.linha.larg + 5} strokeLinecap="round" strokeLinejoin="round" opacity={R.halo ? 0.9 : 0} /> : null}
        <path d={d} fill="none" stroke={corLinha} strokeWidth={R.linha.larg} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={traco} />
        <Marca tipo={R.ancora} x={p.x} y={p.y} cor={corLinha} fundo={R.fundo ?? R.halo ?? tema.papel} s={marca} />
      </g>,
    );

    const texto = R.caixa === "alta" ? String(c.text).toUpperCase() : String(c.text);
    const origem = `${clamp(((p.x - x) / m.w) * 100, 0, 100)}% ${p.y < cy ? 0 : 100}%`;
    caixas.push(
      <div key={i} style={{
        position: "absolute", left: x, top: y, width: m.w, height: m.h, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: R.tam * 0.34,
        fontFamily: R.fonte, fontWeight: R.peso, fontStyle: R.italico ? "italic" : "normal", fontSize: R.tam, letterSpacing: `${R.espaco ?? 0}em`, lineHeight: 1, whiteSpace: "nowrap",
        color: corTexto, background: R.variante === "texto" ? undefined : R.fundo, border: R.variante === "texto" ? undefined : R.borda, borderRadius: R.variante === "pilula" ? m.h : R.raio,
        boxShadow: R.variante === "texto" ? undefined : R.sombra, textShadow: R.variante === "texto" && R.halo ? `0 0 10px ${R.halo}, 0 0 4px ${R.halo}, 0 0 2px ${R.halo}` : undefined,
        clipPath: R.cunha ? "polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px)" : undefined,
        transform: `scale(${0.55 + 0.45 * pop})`, transformOrigin: origem, opacity: op * clamp((te - 0.14) * 9, 0, 1),
      }}>
        {R.numerado ? <span style={{ color: destaque ?? tema.destaque, fontWeight: 700 }}>{String(i + 1).padStart(2, "0")}</span> : null}
        <span>{texto}</span>
      </div>,
    );
  });
  if (!caixas.length) return null;
  return (
    <>
      <svg width={TELA.w} height={TELA.h} viewBox={`0 0 ${TELA.w} ${TELA.h}`} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>{linhas}</svg>
      {caixas}
    </>
  );
}
