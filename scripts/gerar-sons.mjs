#!/usr/bin/env node
// Gera as trilhas e os efeitos sonoros dos vídeos em public/agent-render/sons/, sintetizados aqui mesmo
// (nada baixado de banco de áudio: não há licença de terceiros a respeitar).
//
//   node scripts/gerar-sons.mjs           gera tudo (precisa do ffmpeg no PATH para virar .mp3)
//
// Depois de gerar, atualize o manifest do renderizador:  node scripts/render-preview.mjs manifest
//
// As trilhas são laços de duração exata (o renderizador repete) e os ids batem com TRILHAS em
// public/agent-render/vocab.js. Mudou o som? Rode de novo: o resultado é sempre o mesmo (sem aleatório solto).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SAIDA = path.join(REPO, "public", "agent-render", "sons");
const SR = 44100;
const TAU = Math.PI * 2;

/* ------------------------------------------------------------ utilidades */

/** Gerador pseudoaleatório com semente: o mesmo som sai igual em toda máquina. */
function aleatorio(semente) {
  let s = semente >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const nota = (n) => 440 * 2 ** ((n - 69) / 12); // número MIDI → Hz

/** Faixa estéreo: dois Float32Array do mesmo tamanho. */
function faixa(seg) {
  const n = Math.round(seg * SR);
  return { L: new Float32Array(n), R: new Float32Array(n), n };
}

/** Soma um som mono na faixa a partir de `t0` segundos, com pan de -1 a 1. Passa do fim? Dá a volta (laço sem emenda). */
function somar(f, t0, sinal, ganho = 1, pan = 0, laco = true) {
  const i0 = Math.round(t0 * SR);
  const gl = ganho * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2;
  const gr = ganho * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
  for (let i = 0; i < sinal.length; i++) {
    let j = i0 + i;
    if (j >= f.n) { if (!laco) break; j %= f.n; }
    f.L[j] += sinal[i] * gl;
    f.R[j] += sinal[i] * gr;
  }
}

/** Envelope ataque/decaimento exponencial. */
const env = (t, ataque, decai) => (t < ataque ? t / ataque : Math.exp(-(t - ataque) / decai));

/** Passa-baixa de um polo, no lugar. */
function passaBaixa(x, corte) {
  const a = 1 - Math.exp(-TAU * corte / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; }
  return x;
}
function passaAlta(x, corte) {
  const a = 1 - Math.exp(-TAU * corte / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] -= y; }
  return x;
}

/** Eco estéreo simples com realimentação (dá espaço sem reverb pesado). */
function eco(f, tempo, volta, mistura) {
  const d = Math.round(tempo * SR);
  for (const [a, b] of [[f.L, f.R], [f.R, f.L]]) {
    const c = Float32Array.from(a);
    for (let i = 0; i < f.n; i++) {
      const j = (i - d + f.n) % f.n;
      c[i] += c[j] * volta;
    }
    for (let i = 0; i < f.n; i++) b[i] += (c[i] - a[i]) * mistura * 0.5;
  }
}

/** Compressão suave e normalização para `pico` (0..1). */
function finalizar(f, pico = 0.89) {
  for (const x of [f.L, f.R]) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.2);
  let m = 0;
  for (const x of [f.L, f.R]) for (const v of x) m = Math.max(m, Math.abs(v));
  const g = m > 0 ? pico / m : 1;
  for (const x of [f.L, f.R]) for (let i = 0; i < x.length; i++) x[i] *= g;
  return f;
}

/* ------------------------------------------------------------ instrumentos (devolvem Float32Array mono) */

function bumbo(r, forte = 1) {
  const d = 0.45, x = new Float32Array(Math.round(d * SR));
  let fase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const fq = 48 + 110 * Math.exp(-t / 0.035);
    fase += TAU * fq / SR;
    x[i] = Math.sin(fase) * env(t, 0.002, 0.16) * forte + (r() * 2 - 1) * env(t, 0.0005, 0.004) * 0.3;
  }
  return x;
}
function caixa(r, brilho = 1) {
  const d = 0.3, x = new Float32Array(Math.round(d * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = (r() * 2 - 1) * env(t, 0.001, 0.07) * 0.8 + Math.sin(TAU * 190 * t) * env(t, 0.001, 0.05) * 0.5;
  }
  passaAlta(x, 900 * brilho);
  return x;
}
function palma(r) {
  const d = 0.25, x = new Float32Array(Math.round(d * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const rajada = t < 0.03 ? (Math.floor(t / 0.01) % 2 === 0 ? 1 : 0.4) : 1;
    x[i] = (r() * 2 - 1) * env(t, 0.001, 0.06) * rajada;
  }
  passaAlta(x, 1200);
  return passaBaixa(x, 7000);
}
function chimbal(r, aberto = false) {
  const d = aberto ? 0.32 : 0.06, x = new Float32Array(Math.round(d * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = (r() * 2 - 1) * env(t, 0.0005, aberto ? 0.12 : 0.018);
  }
  return passaAlta(x, 7000);
}
function chocalho(r) {
  const d = 0.09, x = new Float32Array(Math.round(d * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = (r() * 2 - 1) * env(t, 0.012, 0.03);
  }
  return passaAlta(x, 5000);
}
function surdo(r, fq = 90) {
  const d = 0.9, x = new Float32Array(Math.round(d * SR));
  let fase = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    fase += TAU * (fq + 60 * Math.exp(-t / 0.05)) / SR;
    x[i] = Math.sin(fase) * env(t, 0.003, 0.32) + (r() * 2 - 1) * env(t, 0.001, 0.03) * 0.25;
  }
  return passaBaixa(x, 2500);
}

/** Piano elétrico: senoide com segundo harmônico, sino no ataque e tremolo. */
function piano(fq, dur, brilho = 1) {
  const x = new Float32Array(Math.round((dur + 0.9) * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const solta = t > dur ? Math.exp(-(t - dur) / 0.25) : 1;
    const e = env(t, 0.004, 1.4) * solta;
    const trem = 1 + 0.12 * Math.sin(TAU * 4.8 * t);
    x[i] = e * trem * (Math.sin(TAU * fq * t) + 0.32 * brilho * Math.sin(TAU * fq * 2 * t) * Math.exp(-t / 0.4) + 0.12 * Math.sin(TAU * fq * 7 * t) * Math.exp(-t / 0.05));
  }
  return x;
}
/** Dente de serra limitado em banda (soma de harmônicos): base de pads e baixos. */
function serra(fq, t, harm = 10) {
  let v = 0;
  for (let h = 1; h <= harm; h++) { if (fq * h > SR / 2.2) break; v += Math.sin(TAU * fq * h * t) / h; }
  return v * 0.55;
}
function pad(fqs, dur, corte = 1400) {
  const x = new Float32Array(Math.round((dur + 1.2) * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const e = Math.min(1, t / 0.6) * (t > dur ? Math.exp(-(t - dur) / 0.5) : 1);
    let v = 0;
    for (const fq of fqs) v += serra(fq * 1.003, t, 8) + serra(fq * 0.997, t, 8);
    x[i] = v * e / fqs.length;
  }
  return passaBaixa(passaBaixa(x, corte), corte * 1.4);
}
/** Corda dedilhada (Karplus-Strong): pluck, ukulele, marimba seca. */
function dedilhado(fq, dur, r, abafar = 0.996) {
  const x = new Float32Array(Math.round(dur * SR));
  const p = Math.max(2, Math.round(SR / fq));
  const buf = new Float32Array(p).map(() => r() * 2 - 1);
  let idx = 0;
  for (let i = 0; i < x.length; i++) {
    const a = buf[idx], b = buf[(idx + 1) % p];
    const v = (a + b) * 0.5 * abafar;
    buf[idx] = v;
    x[i] = a;
    idx = (idx + 1) % p;
  }
  return passaBaixa(x, 6000);
}
function marimba(fq, dur) {
  const x = new Float32Array(Math.round(dur * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] = Math.sin(TAU * fq * t) * env(t, 0.002, 0.28) + 0.35 * Math.sin(TAU * fq * 3.98 * t) * env(t, 0.001, 0.05);
  }
  return x;
}
function baixo(fq, dur, timbre = "seno") {
  const x = new Float32Array(Math.round((dur + 0.1) * SR));
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    const e = Math.min(1, t / 0.006) * (t > dur ? Math.exp(-(t - dur) / 0.04) : 1) * (0.7 + 0.3 * Math.exp(-t / 0.2));
    x[i] = e * (timbre === "serra" ? serra(fq, t, 6) : Math.sin(TAU * fq * t) + 0.18 * Math.sin(TAU * fq * 2 * t));
  }
  return timbre === "serra" ? passaBaixa(x, 900) : x;
}

/* ------------------------------------------------------------ trilhas */

/** Grade de tempo: segundos do tempo `b` (em batidas) com swing nas colcheias pares. */
const grade = (bpm, swing = 0) => (b) => {
  const s = 60 / bpm;
  const meio = (b * 2) % 2;
  return (b + (meio >= 1 && meio < 1.5 ? swing : 0)) * s;
};

// acordes como notas MIDI
const ACORDES = {
  Fmaj7: [53, 57, 60, 64], Em7: [52, 55, 59, 62], Dm7: [50, 53, 57, 60], Cmaj7: [48, 52, 55, 59],
  C: [48, 52, 55, 60], G: [43, 47, 50, 55], Am: [45, 48, 52, 57], F: [41, 45, 48, 53],
  Dm: [50, 53, 57, 62], Bb: [46, 50, 53, 58], Gm: [43, 46, 50, 55], A: [45, 49, 52, 57],
  Cm: [48, 51, 55, 60], Ab: [44, 48, 51, 56], Eb: [51, 55, 58, 63], G7: [43, 47, 50, 53],
};

/** Lo-fi curioso: piano elétrico, bateria macia com swing, baixo redondo. 84 bpm, 8 compassos. */
function curioso() {
  const bpm = 84, comp = 8, r = aleatorio(11), em = grade(bpm, 0.12);
  const f = faixa((comp * 4 * 60) / bpm);
  const prog = ["Fmaj7", "Em7", "Dm7", "Cmaj7"];
  for (let c = 0; c < comp; c++) {
    const ac = ACORDES[prog[c % 4]];
    ac.forEach((n, k) => somar(f, em(c * 4) + k * 0.018, piano(nota(n + 12), 3.4, 0.7), 0.16, (k - 1.5) * 0.25));
    if (c % 2 === 1) somar(f, em(c * 4 + 2.5), piano(nota(ac[3] + 24), 0.5, 0.4), 0.07, 0.4);
    somar(f, em(c * 4), baixo(nota(ac[0] - 12), 1.6), 0.42);
    somar(f, em(c * 4 + 2.5), baixo(nota(ac[0] - 12), 0.4), 0.3);
    for (let b = 0; b < 4; b++) {
      if (b === 0 || (b === 2 && c % 2 === 1)) somar(f, em(c * 4 + b), bumbo(r, 0.9), 0.55);
        if (b === 1 || b === 3) somar(f, em(c * 4 + b), caixa(r, 0.8), 0.22, 0.05);
      for (const m of [0, 0.5]) somar(f, em(c * 4 + b + m), chimbal(r), m ? 0.06 : 0.09, 0.3);
    }
    somar(f, em(c * 4 + 1.5), bumbo(r, 0.6), 0.25);
  }
  // chiado de vinil
  const vinil = new Float32Array(f.n);
  for (let i = 0; i < f.n; i++) vinil[i] = (r() * 2 - 1) * 0.005 + (r() < 0.00008 ? (r() * 2 - 1) * 0.15 : 0);
  somar(f, 0, passaBaixa(vinil, 5000), 1, 0);
  for (const x of [f.L, f.R]) passaBaixa(x, 9000);
  eco(f, (60 / bpm) * 0.75, 0.3, 0.35);
  return finalizar(f);
}

/** Pop enérgico: quatro no chão, palmas, arpejo dedilhado e baixo no contratempo. 122 bpm, 8 compassos. */
function energico() {
  const bpm = 122, comp = 8, r = aleatorio(22), em = grade(bpm);
  const f = faixa((comp * 4 * 60) / bpm);
  const prog = ["C", "G", "Am", "F"];
  for (let c = 0; c < comp; c++) {
    const ac = ACORDES[prog[c % 4]];
    somar(f, em(c * 4), pad(ac.map((n) => nota(n + 12)), (4 * 60) / bpm, 1800), 0.1);
    for (let s = 0; s < 16; s++) {
      const b = c * 4 + s * 0.25;
      const n = ac[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + 24;
      somar(f, em(b), dedilhado(nota(n), 0.4, r, 0.993), s % 4 === 0 ? 0.16 : 0.1, s % 2 ? 0.35 : -0.35);
    }
    for (let b = 0; b < 4; b++) {
      somar(f, em(c * 4 + b), bumbo(r, 1), 0.6);
      somar(f, em(c * 4 + b + 0.5), baixo(nota(ac[0] - 12), 0.22, "serra"), 0.4);
      somar(f, em(c * 4 + b + 0.5), chimbal(r, b === 3), 0.1, 0.25);
      if (b === 1 || b === 3) somar(f, em(c * 4 + b), palma(r), 0.3);
    }
  }
  eco(f, (60 / bpm) * 0.75, 0.25, 0.25);
  return finalizar(f);
}

/** Épico: pad grave de cordas, pulsação de colcheias e surdos. 92 bpm, 8 compassos. */
function epico() {
  const bpm = 92, comp = 8, r = aleatorio(33), em = grade(bpm);
  const f = faixa((comp * 4 * 60) / bpm);
  const prog = ["Dm", "Bb", "F", "A"];
  for (let c = 0; c < comp; c++) {
    const ac = ACORDES[prog[c % 4]];
    somar(f, em(c * 4), pad(ac.map((n) => nota(n)), (4 * 60) / bpm, 1100), 0.32);
    somar(f, em(c * 4), pad([nota(ac[0] + 24), nota(ac[2] + 24)], (4 * 60) / bpm, 2600), 0.08 + 0.02 * (c % 4));
    for (let s = 0; s < 8; s++) somar(f, em(c * 4 + s * 0.5), baixo(nota(ac[0] - 12), 0.2, "serra"), s % 2 ? 0.2 : 0.3);
    somar(f, em(c * 4), surdo(r, 70), 0.7, -0.1);
    somar(f, em(c * 4 + 2), surdo(r, 82), 0.5, 0.1);
    if (c % 2 === 1) for (const b of [3, 3.5, 3.75]) somar(f, em(c * 4 + b), surdo(r, 110), 0.35, 0.2);
    for (let b = 0; b < 4; b++) somar(f, em(c * 4 + b + 0.5), chimbal(r), 0.05, 0.3);
  }
  eco(f, (60 / bpm) * 0.5, 0.35, 0.4);
  return finalizar(f);
}

/** Fofo: marimba saltitante, ukulele, chocalho e baixo pulando. 112 bpm, 8 compassos. */
function fofo() {
  const bpm = 112, comp = 8, r = aleatorio(44), em = grade(bpm, 0.08);
  const f = faixa((comp * 4 * 60) / bpm);
  const prog = ["C", "Am", "F", "G7"];
  const melodia = [72, 76, 79, 76, 77, 76, 74, 72, 69, 72, 76, 74, 72, 74, 79, 77];
  for (let c = 0; c < comp; c++) {
    const ac = ACORDES[prog[c % 4]];
    for (const b of [0, 1, 1.5, 2, 3, 3.5]) ac.forEach((n, k) => somar(f, em(c * 4 + b) + k * 0.012, dedilhado(nota(n + 12), 0.35, r, 0.99), 0.07, -0.3));
    for (let s = 0; s < 4; s++) {
      const n = melodia[(c % 4) * 4 + s];
      somar(f, em(c * 4 + s), marimba(nota(n), 0.6), 0.22, 0.3);
      if (c >= 4 && s % 2 === 1) somar(f, em(c * 4 + s + 0.5), marimba(nota(n + 7), 0.4), 0.1, 0.4);
    }
    for (const [b, n] of [[0, ac[0]], [1, ac[2]], [2, ac[0]], [3, ac[2] - 12 + 12]]) somar(f, em(c * 4 + b), baixo(nota(n - 12), 0.3), 0.4);
    for (let b = 0; b < 4; b++) {
      if (b % 2 === 0) somar(f, em(c * 4 + b), bumbo(r, 0.7), 0.4);
      else somar(f, em(c * 4 + b), palma(r), 0.16);
      for (const m of [0, 0.5]) somar(f, em(c * 4 + b + m), chocalho(r), 0.1, 0.2);
    }
  }
  eco(f, (60 / bpm) * 0.5, 0.2, 0.2);
  return finalizar(f);
}

/** Mistério: pad menor, notas esparsas de piano e um pulso grave. 72 bpm, 8 compassos. */
function misterio() {
  const bpm = 72, comp = 8, r = aleatorio(55), em = grade(bpm);
  const f = faixa((comp * 4 * 60) / bpm);
  const prog = ["Cm", "Ab", "Eb", "G"];
  const notas = [72, 75, 79, 74, 72, 68, 70, 67];
  for (let c = 0; c < comp; c++) {
    const ac = ACORDES[prog[c % 4]] ?? ACORDES.G;
    somar(f, em(c * 4), pad(ac.map((n) => nota(n)), (4 * 60) / bpm, 800), 0.34);
    somar(f, em(c * 4), surdo(r, 55), 0.45);
    somar(f, em(c * 4 + 2.5), surdo(r, 55), 0.2);
    somar(f, em(c * 4 + 1), piano(nota(notas[c] + 12), 1.2, 0.3), 0.1, 0.3);
    if (c % 2) somar(f, em(c * 4 + 3), piano(nota(notas[(c + 3) % 8] + 12), 0.8, 0.3), 0.07, -0.3);
    for (let b = 0; b < 4; b++) somar(f, em(c * 4 + b + 0.5), chimbal(r), 0.035, 0.4);
  }
  eco(f, (60 / bpm) * 0.75, 0.45, 0.5);
  return finalizar(f);
}

/* ------------------------------------------------------------ efeitos sonoros (curtos, sem laço) */

function efeito(seg, gerar, pico = 0.8) {
  const f = faixa(seg);
  const x = new Float32Array(f.n);
  gerar(x);
  somar(f, 0, x, 1, 0, false);
  return finalizar(f, pico);
}

/** Vento rápido de passagem: ruído num passa-banda que varre de grave para agudo e volta. */
function whoosh(dur = 0.55, semente = 1) {
  const r = aleatorio(semente);
  return efeito(dur, (x) => {
    let lp = 0, lp2 = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, u = t / dur;
      const corte = 300 + 4200 * Math.sin(Math.PI * u) ** 2;
      const a = 1 - Math.exp(-TAU * corte / SR);
      const n = r() * 2 - 1;
      lp += a * (n - lp);
      lp2 += a * 0.35 * (n - lp2);
      x[i] = (lp - lp2) * Math.sin(Math.PI * u) ** 1.5;
    }
  });
}
/** Subida (riser) para viagens de câmera e mergulhos. */
function subida(dur = 0.9) {
  const r = aleatorio(7);
  return efeito(dur, (x) => {
    let lp = 0, fase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR, u = t / dur;
      const a = 1 - Math.exp(-TAU * (400 + 6000 * u * u) / SR);
      lp += a * ((r() * 2 - 1) - lp);
      fase += TAU * (180 + 900 * u * u) / SR;
      const e = u ** 1.6 * (u > 0.92 ? (1 - u) / 0.08 : 1);
      x[i] = (lp * 0.8 + Math.sin(fase) * 0.25) * e;
    }
  });
}
/** Bolha que estoura: entrada de um objeto. */
function pop() {
  return efeito(0.16, (x) => {
    let fase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      fase += TAU * (260 + 900 * Math.exp(-t / 0.02)) / SR;
      x[i] = Math.sin(fase) * env(t, 0.001, 0.04);
    }
  }, 0.7);
}
/** Batida surda de algo pousando. */
function baque() {
  const r = aleatorio(9);
  return efeito(0.35, (x) => {
    let fase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      fase += TAU * (60 + 70 * Math.exp(-t / 0.03)) / SR;
      x[i] = Math.sin(fase) * env(t, 0.002, 0.09) + (r() * 2 - 1) * env(t, 0.001, 0.01) * 0.4;
    }
    passaBaixa(x, 1800);
  });
}
/** Sininho do número de destaque. */
function ding() {
  return efeito(1.4, (x) => {
    const fq = nota(88);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = Math.sin(TAU * fq * t) * env(t, 0.002, 0.45) + 0.45 * Math.sin(TAU * fq * 2.76 * t) * env(t, 0.001, 0.18) + 0.2 * Math.sin(TAU * fq * 5.4 * t) * env(t, 0.001, 0.07);
    }
  }, 0.6);
}
/** Clique seco de etiqueta aparecendo. */
function tique() {
  const r = aleatorio(3);
  return efeito(0.05, (x) => {
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = ((r() * 2 - 1) * 0.6 + Math.sin(TAU * 2400 * t)) * env(t, 0.0005, 0.006);
    }
  }, 0.5);
}

/* ------------------------------------------------------------ gravar */

function gravarWav(f, arquivo) {
  const n = f.n, dados = Buffer.alloc(44 + n * 4);
  dados.write("RIFF", 0); dados.writeUInt32LE(36 + n * 4, 4); dados.write("WAVE", 8);
  dados.write("fmt ", 12); dados.writeUInt32LE(16, 16); dados.writeUInt16LE(1, 20); dados.writeUInt16LE(2, 22);
  dados.writeUInt32LE(SR, 24); dados.writeUInt32LE(SR * 4, 28); dados.writeUInt16LE(4, 32); dados.writeUInt16LE(16, 34);
  dados.write("data", 36); dados.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f.L[i])) * 32767), 44 + i * 4);
    dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f.R[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(arquivo, dados);
}

const SONS = {
  "trilha-curioso": [curioso, 112],
  "trilha-energico": [energico, 112],
  "trilha-epico": [epico, 112],
  "trilha-fofo": [fofo, 112],
  "trilha-misterio": [misterio, 112],
  "sfx-whoosh": [() => whoosh(0.5, 1), 128],
  "sfx-subida": [subida, 128],
  "sfx-pop": [pop, 128],
  "sfx-baque": [baque, 128],
  "sfx-ding": [ding, 128],
  "sfx-tique": [tique, 128],
};

fs.mkdirSync(SAIDA, { recursive: true });
// os .wav intermediários vão para o disco do projeto (o /tmp de algumas máquinas fica na memória)
const tmp = fs.mkdtempSync(path.join(REPO, ".sons-"));
try {
  for (const [nome, [gerar, kbps]] of Object.entries(SONS)) {
    const wav = path.join(tmp, `${nome}.wav`);
    gravarWav(gerar(), wav);
    const mp3 = path.join(SAIDA, `${nome}.mp3`);
    const r = spawnSync("ffmpeg", ["-loglevel", "error", "-y", "-i", wav, "-codec:a", "libmp3lame", "-b:a", `${kbps}k`, mp3], { stdio: "inherit" });
    if (r.status !== 0) throw new Error(`o ffmpeg falhou em ${nome} (ele está instalado?)`);
    console.log(`${nome}.mp3  ${(fs.statSync(mp3).size / 1024).toFixed(0)} KB`);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
