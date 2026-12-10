// Telas de celular desenhadas num canvas (viram a textura do celular 3D do formato cards). Cada tipo mostra as
// linhas da cena (os `callouts` presos à tela) do jeito de uma interface: lista, conversa, busca, notificações,
// ajustes, gráfico, chamada ou terminal. Tudo é função do tempo `t` da cena.
import { clamp, easeOut, mix, prog, rgba, springAt } from "./util.js";

export const TELA_W = 540, TELA_H = 1170;
const SANS = "'V3D Inter', Inter, system-ui, sans-serif";
const MONO = "'V3D Mono', ui-monospace, monospace";
const FUNDO = "#0c0c11", CARTAO = "#1a1a22", TEXTO = "#f4f4f6", FRACO = "#8b8b99";

function caixa(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Texto que cabe em `larg`: quebra em até `max` linhas e encolhe o fim com reticências. */
function linhasDe(g, texto, larg, max = 2) {
  const palavras = String(texto).split(/\s+/).filter(Boolean);
  const out = [];
  let atual = "";
  for (const p of palavras) {
    const tenta = atual ? `${atual} ${p}` : p;
    if (g.measureText(tenta).width <= larg || !atual) atual = tenta;
    else { out.push(atual); atual = p; }
  }
  if (atual) out.push(atual);
  if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1].replace(/.{2}$/, "")}…`; }
  return out;
}

/** 0..1 de quanto a linha já entrou. */
const entrada = (l, t, dur = 0.35) => easeOut(prog(t - l.at, 0, dur));

function barraDoAlto(g, titulo, cor) {
  g.fillStyle = TEXTO;
  g.font = `600 26px ${SANS}`;
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillText("9:41", 44, 50);
  // bateria e sinal
  caixa(g, TELA_W - 96, 38, 52, 24, 7); g.strokeStyle = rgba(TEXTO, 0.5); g.lineWidth = 2.5; g.stroke();
  caixa(g, TELA_W - 91, 43, 36, 14, 3); g.fillStyle = TEXTO; g.fill();
  for (let i = 0; i < 4; i++) { caixa(g, TELA_W - 150 + i * 11, 58 - (i + 1) * 5, 7, (i + 1) * 5 + 4, 2); g.fillStyle = TEXTO; g.fill(); }
  // ilha
  caixa(g, TELA_W / 2 - 62, 30, 124, 36, 18); g.fillStyle = "#000"; g.fill();
  if (titulo) {
    g.fillStyle = TEXTO;
    // título comprido encolhe até caber; só depois disso é cortado
    let tam = 44;
    g.font = `800 ${tam}px ${SANS}`;
    while (tam > 28 && g.measureText(titulo).width > TELA_W - 88) g.font = `800 ${(tam -= 2)}px ${SANS}`;
    g.textAlign = "left";
    const [t1] = linhasDe(g, titulo, TELA_W - 88, 1);
    g.fillText(t1, 44, 138);
    caixa(g, 44, 176, 64, 7, 4); g.fillStyle = cor; g.fill();
  }
}

function lista(g, linhas, t, cor) {
  let y = 222;
  linhas.forEach((l, i) => {
    const e = entrada(l, t);
    if (e <= 0) return;
    const ultima = i === linhas.filter((x) => x.at <= t).length - 1;
    g.save();
    g.globalAlpha = e;
    g.translate((1 - e) * 60, 0);
    g.font = `600 31px ${SANS}`;
    const txt = linhasDe(g, l.text, TELA_W - 88 - 112, 2);
    const h = 78 + txt.length * 38;
    caixa(g, 44, y, TELA_W - 88, h, 26); g.fillStyle = ultima ? mix(CARTAO, cor, 0.16) : CARTAO; g.fill();
    if (ultima) { g.strokeStyle = rgba(cor, 0.9); g.lineWidth = 3; g.stroke(); }
    g.beginPath(); g.arc(44 + 50, y + h / 2, 26, 0, Math.PI * 2); g.fillStyle = ultima ? cor : rgba(TEXTO, 0.1); g.fill();
    g.fillStyle = ultima ? "#fff" : FRACO; g.font = `800 26px ${SANS}`; g.textAlign = "center"; g.fillText(String(i + 1), 44 + 50, y + h / 2 + 1);
    g.fillStyle = TEXTO; g.font = `600 31px ${SANS}`; g.textAlign = "left";
    txt.forEach((s, k) => g.fillText(s, 44 + 96, y + h / 2 - ((txt.length - 1) * 38) / 2 + k * 38));
    g.restore();
    y += h + 18;
  });
}

function conversa(g, linhas, t, cor) {
  let y = 226;
  linhas.forEach((l, i) => {
    const meu = i % 2 === 1;
    // três pontinhos antes de a mensagem chegar
    const antes = t >= l.at - 0.7 && t < l.at;
    const e = clamp(springAt(t - l.at, { freq: 3, damp: 0.6 }), 0, 1.1);
    if (!antes && e <= 0) return;
    g.font = `500 31px ${SANS}`;
    const txt = antes ? ["• • •"] : linhasDe(g, l.text, 330, 3);
    const w = Math.min(380, Math.max(...txt.map((s) => g.measureText(s).width)) + 60), h = 44 + txt.length * 40;
    const x = meu ? TELA_W - 40 - w : 40;
    g.save();
    g.translate(x + (meu ? w : 0), y + h);
    g.scale(antes ? 1 : 0.6 + 0.4 * e, antes ? 1 : 0.6 + 0.4 * e);
    g.translate(-(x + (meu ? w : 0)), -(y + h));
    g.globalAlpha = antes ? 0.6 : Math.min(1, e * 1.5);
    caixa(g, x, y, w, h, 30); g.fillStyle = meu && !antes ? cor : CARTAO; g.fill();
    g.fillStyle = antes ? FRACO : TEXTO; g.textAlign = "left";
    txt.forEach((s, k) => g.fillText(s, x + 30, y + 22 + 20 + k * 40));
    g.restore();
    y += h + 20;
  });
}

function busca(g, linhas, t, cor) {
  const q = linhas[0];
  caixa(g, 40, 214, TELA_W - 80, 84, 42); g.fillStyle = CARTAO; g.fill(); g.strokeStyle = rgba(cor, 0.8); g.lineWidth = 3; g.stroke();
  g.strokeStyle = FRACO; g.lineWidth = 5; g.beginPath(); g.arc(92, 254, 14, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(102, 265); g.lineTo(113, 277); g.stroke();
  if (q) {
    const n = Math.floor(clamp((t - q.at) / 0.045, 0, q.text.length));
    g.font = `500 32px ${SANS}`; g.fillStyle = TEXTO; g.textAlign = "left";
    const dito = linhasDe(g, q.text.slice(0, n), TELA_W - 80 - 110, 1)[0] ?? "";
    g.fillText(dito, 130, 257);
    if (Math.floor(t * 2.5) % 2 === 0) { g.fillStyle = cor; g.fillRect(132 + g.measureText(dito).width, 236, 3, 40); }
  }
  let y = 330;
  linhas.slice(1).forEach((l, i) => {
    const e = entrada(l, t);
    if (e <= 0) return;
    g.save(); g.globalAlpha = e; g.translate(0, (1 - e) * 30);
    g.font = `700 31px ${SANS}`;
    const txt = linhasDe(g, l.text, TELA_W - 150, 2);
    const h = 92 + txt.length * 38;
    caixa(g, 40, y, TELA_W - 80, h, 24); g.fillStyle = CARTAO; g.fill();
    caixa(g, 62, y + 24, 14, h - 48, 7); g.fillStyle = i === 0 ? cor : rgba(TEXTO, 0.16); g.fill();
    g.fillStyle = TEXTO; g.textAlign = "left";
    txt.forEach((s, k) => g.fillText(s, 96, y + 46 + k * 38));
    caixa(g, 96, y + 40 + txt.length * 38, 250, 12, 6); g.fillStyle = rgba(TEXTO, 0.14); g.fill();
    caixa(g, 96, y + 62 + txt.length * 38, 170, 12, 6); g.fill();
    g.restore();
    y += h + 16;
  });
}

function notificacoes(g, linhas, t, cor) {
  g.fillStyle = TEXTO; g.textAlign = "center"; g.font = `300 120px ${SANS}`; g.fillText("9:41", TELA_W / 2, 170);
  g.font = `500 28px ${SANS}`; g.fillStyle = FRACO; g.fillText("agora", TELA_W / 2, 252);
  let y = 300;
  linhas.forEach((l) => {
    const e = clamp(springAt(t - l.at, { freq: 2.6, damp: 0.6 }), 0, 1.08);
    if (e <= 0) return;
    g.save(); g.globalAlpha = Math.min(1, e * 1.4); g.translate(0, (1 - e) * -70);
    g.font = `600 30px ${SANS}`;
    const txt = linhasDe(g, l.text, TELA_W - 80 - 140, 2);
    const h = 70 + txt.length * 38;
    caixa(g, 40, y, TELA_W - 80, h, 30); g.fillStyle = rgba("#2a2a35", 0.96); g.fill();
    caixa(g, 62, y + h / 2 - 34, 68, 68, 18); g.fillStyle = cor; g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(96, y + h / 2 - 4, 13, Math.PI, 0); g.lineTo(113, y + h / 2 + 10); g.lineTo(79, y + h / 2 + 10); g.closePath(); g.fill();
    g.fillStyle = TEXTO; g.textAlign = "left";
    txt.forEach((s, k) => g.fillText(s, 152, y + h / 2 - ((txt.length - 1) * 38) / 2 + k * 38 + 1));
    g.restore();
    y += h + 16;
  });
}

function ajustes(g, linhas, t, cor) {
  let y = 222;
  linhas.forEach((l) => {
    const e = entrada(l, t);
    if (e <= 0) return;
    const liga = easeOut(prog(t - l.at, 0.5, 0.8));
    g.save(); g.globalAlpha = e;
    g.font = `600 31px ${SANS}`;
    const txt = linhasDe(g, l.text, TELA_W - 88 - 150, 3);
    const h = 70 + txt.length * 38;
    caixa(g, 44, y, TELA_W - 88, h, 26); g.fillStyle = CARTAO; g.fill();
    g.fillStyle = TEXTO; g.textAlign = "left";
    txt.forEach((s, k) => g.fillText(s, 72, y + h / 2 - ((txt.length - 1) * 38) / 2 + k * 38 + 1));
    const cx = TELA_W - 44 - 116, cy = y + h / 2;
    caixa(g, cx, cy - 26, 92, 52, 26); g.fillStyle = mix("#3a3a46", cor, liga); g.fill();
    g.beginPath(); g.arc(cx + 26 + 40 * liga, cy, 21, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
    g.restore();
    y += h + 16;
  });
}

function grafico(g, linhas, t, cor) {
  const itens = linhas.slice(0, 5).map((l) => {
    const m = /(-?\d+(?:[.,]\d+)?)\s*(%|[a-zA-Zµ]{0,4})\s*$/.exec(l.text);
    return { ...l, valor: m ? Number(m[1].replace(",", ".")) : 0, rotulo: (m ? l.text.slice(0, m.index) : l.text).replace(/[:\-–\s]+$/, "") || l.text, unidade: m ? m[2] : "" };
  });
  const maior = Math.max(1, ...itens.map((i) => Math.abs(i.valor)));
  const base = 740, alto = 400, n = Math.max(1, itens.length);
  const larg = Math.min(110, (TELA_W - 100) / n - 22), vao = (TELA_W - 100 - larg * n) / Math.max(1, n - 1 || 1);
  g.strokeStyle = rgba(TEXTO, 0.1); g.lineWidth = 2;
  for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(50, base - (alto * k) / 4); g.lineTo(TELA_W - 50, base - (alto * k) / 4); g.stroke(); }
  itens.forEach((it, i) => {
    const e = easeOut(prog(t - it.at, 0, 0.8));
    if (e <= 0) return;
    const x = n === 1 ? TELA_W / 2 - larg / 2 : 50 + i * (larg + vao), h = Math.max(14, (Math.abs(it.valor) / maior) * alto * e);
    const forte = Math.abs(it.valor) === maior;
    caixa(g, x, base - h, larg, h, 16); g.fillStyle = forte ? cor : rgba(cor, 0.4); g.fill();
    g.fillStyle = TEXTO; g.textAlign = "center"; g.font = `800 34px ${SANS}`;
    g.fillText(`${(Math.round(it.valor * e * 10) / 10).toLocaleString("pt-BR")}${it.unidade}`, x + larg / 2, base - h - 30);
    g.fillStyle = FRACO; g.font = `600 24px ${SANS}`;
    linhasDe(g, it.rotulo, larg + vao - 6, 2).forEach((s, k) => g.fillText(s, x + larg / 2, base + 40 + k * 30));
  });
}

function chamada(g, linhas, t, cor) {
  const nome = linhas[0]?.text ?? "", sub = linhas[1] && t >= linhas[1].at ? linhas[1].text : "chamando…";
  const cx = TELA_W / 2, cy = 330;
  for (let k = 0; k < 3; k++) {
    const u = ((t * 0.6 + k / 3) % 1);
    g.beginPath(); g.arc(cx, cy, 120 + u * 150, 0, Math.PI * 2); g.strokeStyle = rgba(cor, (1 - u) * 0.5); g.lineWidth = 5; g.stroke();
  }
  g.beginPath(); g.arc(cx, cy, 120, 0, Math.PI * 2); g.fillStyle = cor; g.fill();
  g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `800 110px ${SANS}`; g.fillText((nome.trim()[0] ?? "?").toUpperCase(), cx, cy + 6);
  g.fillStyle = TEXTO; g.font = `700 46px ${SANS}`;
  linhasDe(g, nome, TELA_W - 100, 2).forEach((s, k) => g.fillText(s, cx, 530 + k * 54));
  g.fillStyle = FRACO; g.font = `500 30px ${SANS}`; g.fillText(linhasDe(g, sub, TELA_W - 100, 1)[0] ?? "", cx, 640);
  [["#ff3b30", cx - 120], ["#34c759", cx + 120]].forEach(([c, x], k) => {
    g.beginPath(); g.arc(x, 790, 54 + (k ? Math.sin(t * 6) * 3 : 0), 0, Math.PI * 2); g.fillStyle = c; g.fill();
    caixa(g, x - 26, 782, 52, 16, 8); g.fillStyle = "#fff"; g.fill();
  });
}

function terminal(g, linhas, t, cor) {
  caixa(g, 30, 214, TELA_W - 60, 880, 26); g.fillStyle = "#07070a"; g.fill(); g.strokeStyle = rgba(TEXTO, 0.1); g.lineWidth = 2; g.stroke();
  ["#ff5f57", "#febc2e", "#28c840"].forEach((c, k) => { g.beginPath(); g.arc(66 + k * 30, 250, 9, 0, Math.PI * 2); g.fillStyle = c; g.fill(); });
  g.font = `500 27px ${MONO}`; g.textAlign = "left";
  let y = 320;
  linhas.forEach((l, i) => {
    if (t < l.at) return;
    const n = Math.floor(clamp((t - l.at) / 0.03, 0, l.text.length));
    const comando = i % 2 === 0;
    const txt = linhasDe(g, `${comando ? "$ " : ""}${l.text.slice(0, n)}`, TELA_W - 120, 3);
    g.fillStyle = comando ? TEXTO : cor;
    txt.forEach((s, k) => g.fillText(s, 58, y + k * 40));
    if (n < l.text.length && Math.floor(t * 3) % 2 === 0) g.fillRect(60 + g.measureText(txt.at(-1)).width, y + (txt.length - 1) * 40 - 18, 14, 34);
    y += txt.length * 40 + 22;
  });
}

const TIPOS = { lista, conversa, busca, notificacoes, ajustes, grafico, chamada, terminal };

/** Desenha a tela inteira no canvas `g` (TELA_W × TELA_H). `linhas`: [{ text, at }] na ordem da cena. */
export function desenharTela(g, { tipo, titulo, linhas, t, cor }) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  const fundo = g.createLinearGradient(0, 0, 0, TELA_H);
  fundo.addColorStop(0, mix(FUNDO, cor, 0.1));
  fundo.addColorStop(0.45, FUNDO);
  g.fillStyle = fundo;
  g.fillRect(0, 0, TELA_W, TELA_H);
  g.textBaseline = "middle";
  const semTitulo = tipo === "notificacoes" || tipo === "chamada";
  barraDoAlto(g, semTitulo ? "" : titulo, cor);
  (TIPOS[tipo] ?? lista)(g, linhas, t, cor);
  // barrinha de início
  caixa(g, TELA_W / 2 - 80, TELA_H - 30, 160, 8, 4); g.fillStyle = rgba(TEXTO, 0.5); g.fill();
}
