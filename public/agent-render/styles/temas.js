// Direção de arte: um tema por estilo do Viral3D (os 16 de STYLES em src/lib/content.ts).
// Cada tema decide material, luz, contorno, câmera, fundo, paleta e tipografia. Só dados e funções
// de cor: quem desenha é three/ (maquete) e overlay/ (texto).
//
// Para ajustar um estilo, mexa aqui. Campos:
//   tinta/papel/destaque/apoio  cores da casa (texto, etiquetas, efeitos)
//   pintar(hex, ctx) / vivo(hex) como a cor pedida vira cor do estilo (ver ./cor.js)
//   mat        material das peças: tipo, facetado (plano), detalhe 0..2, cantos redondos, variação por face
//   contorno   casco = silhueta (px), vincos = arestas (px), limiar em graus, cor, tracejado, desenha (traço se faz ao entrar)
//   luz        ambiente, hemisférica, sol (com sombra) e luz de enchimento
//   cam        lente (fov), altura (pitch), lado (yaw) e quanto a órbita gira
//   fundo      como o fundo usa a cor de céu da cena
//   titulo/legenda/rotulo/stat  tipografia de cada camada de texto
import { cheio, chapado, metal, traco, vidro, vivo } from "./cor.js";

const F = {
  inter: "'V3D Inter', 'Inter', 'Helvetica Neue', Arial, sans-serif",
  fredoka: "'V3D Fredoka', 'Fredoka', 'Arial Rounded MT Bold', sans-serif",
  space: "'V3D Space Grotesk', 'Space Grotesk', 'Helvetica Neue', sans-serif",
  outfit: "'V3D Outfit', 'Outfit', 'Helvetica Neue', sans-serif",
  playfair: "'V3D Playfair', 'Playfair Display', Georgia, serif",
  instrument: "'V3D Instrument', 'Instrument Serif', Georgia, serif",
  mono: "'V3D Mono', 'JetBrains Mono', ui-monospace, Menlo, monospace",
  bricolage: "'V3D Bricolage', 'Bricolage Grotesque', 'Helvetica Neue', sans-serif",
};
export const FONTES = F;

const TEMAS = {
  /* ---------------------------------------------------------------- blocos e brinquedos */
  "Isométrico": {
    tinta: "#1f2547", papel: "#ffffff", destaque: "#ff7a3d", apoio: ["#22c7c7", "#ff7a3d", "#7b61ff", "#ffc93c"], neutro: "#eef0f6",
    pintar: cheio({ sat: 1.02, luz: [0.26, 0.9] }), vivo: vivo({ s: 0.88, l: 0.56 }),
    mat: { tipo: "lambert", plano: true, detalhe: 0, redondo: 0, jitter: 0.045 },
    contorno: null,
    luz: { amb: 1.25, hemi: ["#ffffff", "#c8b6ff", 0.9], sol: { dir: [4.5, 7, 3.2], int: 2.2, cor: "#fff3df" }, enche: null, sombra: { raio: 5, forca: 1 } },
    cam: { fov: 15, pitch: 31, yaw: 40, giro: 16 },
    fundo: { tipo: "degrade", a: 0.42, b: 0.74, sat: 0.9 },
    ceus: ["#ffb89e", "#9fd0ff", "#ffe08a", "#b9ecae", "#cbbcff"],
    figura: { modo: "adesivo", borda: "#ffffff" },
    efeito: { forma: "esfera" },
    titulo: { variante: "contornado", fonte: F.fredoka, peso: 700, tam: 92, cor: "#ffffff", contorno: "#1f2547", larg: 14, destaque: true },
    legenda: { variante: "karaoke", fonte: F.fredoka, peso: 700, tam: 84, cor: "#ffffff", contorno: { cor: "#1f2547", larg: 14 }, ativa: { cor: "#ff7a3d" }, apagada: 1 },
    rotulo: { variante: "caixa", fonte: F.fredoka, peso: 600, tam: 44, cor: "#1f2547", fundo: "#ffffff", borda: "4px solid #1f2547", raio: 14, sombra: "0 6px 0 rgba(31,37,71,.18)", linha: { cor: "#1f2547", larg: 4, estilo: "solida" }, ancora: "losango" },
    stat: { fonte: F.fredoka, peso: 700, tam: 190, cor: "#ffffff", contorno: { cor: "#1f2547", larg: 18 }, unidade: { escala: 0.46, cor: "destaque" }, rotulo: { fonte: F.fredoka, peso: 600, tam: 40, cor: "#1f2547", fundo: "#ffffff", raio: 12 }, alinhar: "centro" },
  },

  "Mundo 3D": {
    palco: "aberto",
    tinta: "#1b2030", papel: "#fff6dd", destaque: "#c0179d", apoio: ["#19c3ff", "#ff7a1a", "#c0179d", "#ffd21f"], neutro: "#f2ead8",
    pintar: cheio({ sat: 1.18, luz: [0.22, 0.86], satMax: 0.95 }), vivo: vivo({ s: 0.9, l: 0.52 }),
    mat: { tipo: "lambert", plano: true, detalhe: 1, redondo: 0.12, jitter: 0 },
    contorno: null,
    luz: { amb: 1.2, hemi: ["#dff1ff", "#f2d9a0", 1.0], sol: { dir: [-3.6, 7, 4.4], int: 2.6, cor: "#fff1d0" }, enche: null, sombra: { raio: 2.2, forca: 1 } },
    cam: { fov: 38, pitch: 13, yaw: 24, giro: 26 },
    fundo: { tipo: "mundo", a: 0.18, b: 0.62 },
    ceus: ["#6fc3ff"],
    figura: { modo: "adesivo", borda: "#fff6dd" },
    efeito: { forma: "esfera" },
    titulo: { variante: "pecas", fonte: F.bricolage, peso: 800, tam: 80, cor: "#1b2030", fundo: "#fff6dd", raio: 16, sombra: "0 8px 0 rgba(0,0,0,.18)", destaque: true, fundoDestaque: "#c0179d", corDestaque: "#ffffff" },
    legenda: { variante: "pecas", fonte: F.bricolage, peso: 700, tam: 66, cor: "#1b2030", fundo: "#fff6dd", raio: 14, sombra: "0 6px 0 rgba(0,0,0,.2)", ativa: { fundo: "#c0179d", cor: "#ffffff" } },
    rotulo: { variante: "pilula", fonte: F.bricolage, peso: 800, tam: 38, caixa: "alta", cor: "#ffffff", fundo: "#c0179d", raio: 12, sombra: "0 6px 0 rgba(0,0,0,.22)", linha: { cor: "#c0179d", larg: 4, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.bricolage, peso: 800, tam: 170, cor: "#1b2030", fundo: "#fff6dd", raio: 24, sombra: "0 12px 0 rgba(0,0,0,.2)", unidade: { escala: 0.42, cor: "destaque" }, rotulo: { fonte: F.bricolage, peso: 700, tam: 38, cor: "#ffffff", fundo: "#c0179d", raio: 10, caixa: "alta" }, alinhar: "centro" },
  },

  "Massinha": {
    tinta: "#2a2018", papel: "#f6ecd6", destaque: "#d8452f", apoio: ["#2f6fb5", "#d8452f", "#f0a92c", "#6b4fb0"], neutro: "#eadfc8",
    pintar: cheio({ sat: 0.88, luz: [0.24, 0.84], puxar: ["#e8c9a0", 0.1] }), vivo: vivo({ s: 0.7, l: 0.5 }),
    mat: { tipo: "padrao", plano: false, detalhe: 2, redondo: 0.55, jitter: 0, rugosidade: 0.95 },
    contorno: null,
    luz: { amb: 0.95, hemi: ["#ffe9d2", "#7fae7a", 0.95], sol: { dir: [-4.4, 6, 3.4], int: 2.5, cor: "#ffe7c4" }, enche: { dir: [4, 2, 3], int: 0.5, cor: "#cfe0ff" }, sombra: { raio: 6, forca: 1 } },
    cam: { fov: 30, pitch: 20, yaw: 22, giro: 22 },
    fundo: { tipo: "atelie", parede: "#e9b99b", a: 0.3 },
    ceus: ["#e9b99b", "#9fc3d8", "#e9b99b", "#f2c8a0"],
    cenario: "tapete",
    figura: { modo: "adesivo", borda: "#f6ecd6" },
    efeito: { forma: "esfera" },
    titulo: { variante: "fita", fonte: F.bricolage, peso: 800, tam: 78, cor: "#2a2018", fundo: "#f6ecd6", sombra: "0 5px 0 rgba(60,40,20,.25)", destaque: true },
    legenda: { variante: "caixa", fonte: F.bricolage, peso: 700, tam: 64, cor: "#2a2018", apagada: 0.38, ativa: { cor: "#d8452f" }, caixaCss: { background: "#f6ecd6", padding: "14px 30px 18px", boxShadow: "0 5px 0 rgba(60,40,20,.28)", transform: "rotate(-1deg)", borderRadius: 4 } },
    rotulo: { variante: "caixa", fonte: F.bricolage, peso: 700, tam: 42, cor: "#2a2018", fundo: "#f6ecd6", raio: 4, sombra: "0 4px 0 rgba(60,40,20,.28)", linha: { cor: "#8a6a4a", larg: 5, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.bricolage, peso: 800, tam: 180, cor: "#2a2018", fundo: "#f6ecd6", raio: 6, sombra: "0 8px 0 rgba(60,40,20,.28)", unidade: { escala: 0.44, cor: "destaque" }, rotulo: { fonte: F.bricolage, peso: 600, tam: 38, cor: "#5b4634" }, alinhar: "centro" },
  },

  "Livro Pop-up": {
    palco: "laje",
    tinta: "#2b2118", papel: "#f3e9d2", destaque: "#c8402f", apoio: ["#1f9c8f", "#c8402f", "#e0a52e", "#27447a"], neutro: "#efe4cc",
    pintar: cheio({ sat: 0.72, luz: [0.22, 0.86], puxar: ["#e9d9b4", 0.14] }), vivo: vivo({ s: 0.62, l: 0.47 }),
    mat: { tipo: "lambert", plano: true, detalhe: 1, redondo: 0, jitter: 0.015 },
    contorno: null,
    luz: { amb: 1.15, hemi: ["#fff3dc", "#b8946a", 0.7], sol: { dir: [-6, 4.2, 3.2], int: 2.7, cor: "#ffe9c2" }, enche: null, sombra: { raio: 1.2, forca: 1 } },
    cam: { fov: 28, pitch: 23, yaw: 10, giro: 14 },
    fundo: { tipo: "atelie", parede: "#3a2619", a: 0.0, escuro: true },
    ceus: ["#a9cfe0"],
    cenario: "livro",
    entradaPadrao: "dobrar",
    figura: { modo: "adesivo", borda: "#f3e9d2" },
    efeito: { forma: "cubo" },
    titulo: { variante: "fita", fonte: F.playfair, peso: 800, italico: true, tam: 76, cor: "#2b2118", fundo: "#f3e9d2", sombra: "0 4px 14px rgba(0,0,0,.4)", destaque: true },
    legenda: { variante: "caixa", fonte: F.playfair, peso: 700, italico: true, tam: 60, cor: "#2b2118", apagada: 0.3, ativa: { cor: "#c8402f" }, caixaCss: { background: "#f3e9d2", padding: "14px 34px 18px", boxShadow: "0 6px 18px rgba(0,0,0,.45)", border: "2px solid #d9c9a4", borderRadius: 3 } },
    rotulo: { variante: "caixa", fonte: F.playfair, peso: 700, italico: true, tam: 40, cor: "#2b2118", fundo: "#f3e9d2", raio: 3, borda: "2px solid #d9c9a4", sombra: "0 4px 12px rgba(0,0,0,.35)", linha: { cor: "#f3e9d2", larg: 3, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.playfair, peso: 800, italico: true, tam: 180, cor: "#2b2118", fundo: "#f3e9d2", raio: 4, sombra: "0 8px 22px rgba(0,0,0,.45)", unidade: { escala: 0.44, cor: "destaque" }, rotulo: { fonte: F.playfair, peso: 600, italico: true, tam: 38, cor: "#5b4634" }, alinhar: "centro" },
  },

  "Inflável": {
    palco: "laje",
    tinta: "#4a3aa8", papel: "#ffffff", destaque: "#ff5c9a", apoio: ["#4db8ff", "#ff8a4c", "#ff5c9a", "#9b7bff"], neutro: "#fbf3ff",
    pintar: cheio({ sat: 0.92, luz: [0.5, 0.92], puxar: ["#ffffff", 0.2] }), vivo: vivo({ s: 0.85, l: 0.66 }),
    mat: { tipo: "phong", plano: false, detalhe: 2, redondo: 0.8, jitter: 0, brilho: 70, especular: "#ffffff" },
    contorno: null,
    luz: { amb: 1.5, hemi: ["#ffffff", "#ffd3ea", 1.0], sol: { dir: [3.5, 7, 4], int: 1.7, cor: "#ffffff" }, enche: { dir: [-4, 3, 2], int: 0.6, cor: "#e6dcff" }, sombra: { raio: 7, forca: 0.75 } },
    cam: { fov: 24, pitch: 22, yaw: 30, giro: 18 },
    fundo: { tipo: "degrade", a: 0.5, b: 0.78, sat: 0.8 },
    ceus: ["#ffc2a8", "#b5efd0", "#cdbdff", "#a9d2ff", "#ffb7d5"],
    figura: { modo: "adesivo", borda: "#ffffff" },
    efeito: { forma: "esfera" },
    titulo: { variante: "contornado", fonte: F.fredoka, peso: 700, tam: 92, cor: "#6f55e8", contorno: "#ffffff", larg: 16, sombra: "0 8px 0 rgba(111,85,232,.28)", destaque: true },
    legenda: { variante: "karaoke", fonte: F.fredoka, peso: 700, tam: 84, cor: "#6f55e8", contorno: { cor: "#ffffff", larg: 16 }, sombra: "0 8px 0 rgba(111,85,232,.3)", ativa: { cor: "#ff5c9a" }, apagada: 1 },
    rotulo: { variante: "pilula", fonte: F.fredoka, peso: 600, tam: 44, cor: "#4a3aa8", fundo: "#ffffff", borda: "4px solid #ffb7d5", raio: 40, sombra: "0 6px 0 rgba(255,92,154,.25)", linha: { cor: "#7a62d8", larg: 4, estilo: "curva" }, ancora: "ponto" },
    stat: { fonte: F.fredoka, peso: 700, tam: 190, cor: "#ff5c9a", contorno: { cor: "#ffffff", larg: 20 }, sombra: "0 10px 0 rgba(111,85,232,.25)", unidade: { escala: 0.46, cor: "#6f55e8" }, rotulo: { fonte: F.fredoka, peso: 600, tam: 40, cor: "#4a3aa8", fundo: "#ffffff", raio: 30 }, alinhar: "centro" },
  },

  "Feltro": {
    tinta: "#2c3566", papel: "#fbf1dc", destaque: "#e8762c", apoio: ["#3d8fd1", "#e8762c", "#e0b83a", "#c44d6e"], neutro: "#f4e7cc",
    pintar: cheio({ sat: 0.74, luz: [0.3, 0.86], puxar: ["#f1e4c8", 0.12] }), vivo: vivo({ s: 0.68, l: 0.54 }),
    mat: { tipo: "padrao", plano: false, detalhe: 2, redondo: 0.3, jitter: 0, rugosidade: 1 },
    contorno: { casco: 0, vincos: 3.2, limiar: 32, cor: "#fbf1dc", tracejado: [0.045, 0.035], desenha: false },
    luz: { amb: 1.45, hemi: ["#ffffff", "#d9e8c0", 0.9], sol: { dir: [2.6, 7, 4.6], int: 1.75, cor: "#fff6e6" }, enche: null, sombra: { raio: 7, forca: 0.8 } },
    cam: { fov: 24, pitch: 16, yaw: 16, giro: 16 },
    fundo: { tipo: "degrade", a: 0.5, b: 0.72, sat: 0.6, tecido: true },
    ceus: ["#b9dccb", "#cbbfe6", "#b5d4ea", "#f0b9a8", "#cfe3a8"],
    figura: { modo: "adesivo", borda: "#fbf1dc" },
    efeito: { forma: "esfera", tracejado: true },
    titulo: { variante: "etiqueta", fonte: F.outfit, peso: 800, tam: 76, cor: "#ffffff", fundo: "#2c3566", raio: 14, pesponto: "#fbf1dc", destaque: true, corDestaque: "#ffb35c" },
    legenda: { variante: "caixa", fonte: F.outfit, peso: 700, tam: 62, cor: "#ffffff", apagada: 0.42, ativa: { cor: "#ffb35c" }, caixaCss: { background: "#2c3566", padding: "16px 34px 20px", borderRadius: 14, outline: "3px dashed #fbf1dc", outlineOffset: -11, boxShadow: "0 8px 18px rgba(44,53,102,.3)" } },
    rotulo: { variante: "caixa", fonte: F.outfit, peso: 700, tam: 40, cor: "#2c3566", fundo: "#fbf1dc", raio: 8, borda: "3px dashed #c9a36a", sombra: "0 5px 10px rgba(44,53,102,.22)", linha: { cor: "#8a5a34", larg: 4, estilo: "tracejada" }, ancora: "ponto" },
    stat: { fonte: F.outfit, peso: 800, tam: 180, cor: "#2c3566", fundo: "#fbf1dc", raio: 18, pesponto: "#c9a36a", sombra: "0 8px 18px rgba(44,53,102,.25)", unidade: { escala: 0.44, cor: "destaque" }, rotulo: { fonte: F.outfit, peso: 600, tam: 38, cor: "#5a628f" }, alinhar: "centro" },
  },

  "Facetado": {
    tinta: "#241a4a", papel: "#f7ecff", destaque: "#ffb347", apoio: ["#3de0d0", "#ffb347", "#ff4f6d", "#b48cff"], neutro: "#e9e4f7",
    pintar: cheio({ sat: 0.96, luz: [0.2, 0.86], puxar: ["#8a5cf6", 0.1] }), vivo: vivo({ s: 0.9, l: 0.6 }),
    mat: { tipo: "lambert", plano: true, detalhe: 0, redondo: 0, jitter: 0.11 },
    contorno: null,
    luz: { amb: 0.75, hemi: ["#ffd0b0", "#5b3bb8", 1.5], sol: { dir: [-5, 4.5, 3], int: 2.3, cor: "#ffd9b0" }, enche: { dir: [4, 2, -3], int: 0.8, cor: "#9a7bff" }, sombra: { raio: 2.5, forca: 1 } },
    cam: { fov: 34, pitch: 14, yaw: 18, giro: 24 },
    fundo: { tipo: "poente" },
    ceus: ["#f4a6a0", "#f4a6a0", "#2b2456", "#f4a6a0"],
    figura: { modo: "adesivo", borda: "#f7ecff" },
    efeito: { forma: "tetra" },
    titulo: { variante: "faixa", fonte: F.space, peso: 700, tam: 76, cor: "#ffffff", fundo: "#3b2a7a", destaque: true, corDestaque: "#ffb347" },
    legenda: { variante: "caixa", fonte: F.space, peso: 700, tam: 62, cor: "#ffffff", apagada: 0.4, ativa: { cor: "#ffb347" }, caixaCss: { background: "rgba(59,42,122,.92)", padding: "14px 46px 18px", clipPath: "polygon(22px 0, calc(100% - 22px) 0, 100% 50%, calc(100% - 22px) 100%, 22px 100%, 0 50%)" } },
    rotulo: { variante: "caixa", fonte: F.space, peso: 700, tam: 38, caixa: "alta", cor: "#ffffff", fundo: "#241a4a", raio: 0, cunha: true, linha: { cor: "#ffffff", larg: 3, estilo: "solida" }, ancora: "triangulo" },
    stat: { fonte: F.space, peso: 700, tam: 190, cor: "#ffffff", sombra: "0 10px 0 rgba(36,26,74,.55)", unidade: { escala: 0.42, cor: "destaque" }, rotulo: { fonte: F.space, peso: 700, tam: 36, caixa: "alta", cor: "#ffffff", fundo: "#241a4a" }, alinhar: "centro" },
  },

  /* ---------------------------------------------------------------- manuais e traços */
  "Anatomia": {
    tinta: "#23262b", papel: "#ffffff", destaque: "#c8553d", apoio: ["#2f9bc4", "#c8553d", "#7a5cc0", "#6c8f3c"], neutro: "#e6e3da",
    pintar: cheio({ sat: 0.62, luz: [0.3, 0.86], puxar: ["#d9d4c4", 0.1] }), vivo: vivo({ s: 0.58, l: 0.5 }),
    mat: { tipo: "lambert", plano: false, detalhe: 2, redondo: 0, jitter: 0 },
    contorno: { casco: 2.4, vincos: 1.4, limiar: 30, cor: "#2d2f33", desenha: false },
    luz: { amb: 1.7, hemi: ["#ffffff", "#e8e2d2", 0.9], sol: { dir: [3.4, 7, 3.6], int: 1.55, cor: "#ffffff" }, enche: null, sombra: { raio: 6, forca: 0.55 } },
    cam: { fov: 17, pitch: 29, yaw: 36, giro: 14 },
    fundo: { tipo: "papel", cor: "#f4f2ec", topo: 0.26 },
    ceus: [""],
    figura: { modo: "adesivo", borda: "#ffffff" },
    efeito: { forma: "esfera" },
    titulo: { variante: "ficha", fonte: F.inter, peso: 700, tam: 72, cor: "#23262b", espaco: -0.03, mono: F.mono, destaque: true },
    legenda: { variante: "frase", fonte: F.inter, peso: 500, tam: 58, cor: "#23262b", apagada: 0.32, ativa: { cor: "destaque", peso: 700 }, halo: "#f4f2ec" },
    rotulo: { variante: "caixa", fonte: F.mono, peso: 600, tam: 30, caixa: "alta", espaco: 0.08, cor: "#23262b", fundo: "#ffffff", borda: "2px solid #cfcabd", raio: 3, numerado: true, linha: { cor: "#2d2f33", larg: 2.5, estilo: "solida" }, ancora: "anel" },
    stat: { fonte: F.mono, peso: 700, tam: 120, cor: "#23262b", fundo: "#ffffff", borda: "2px solid #cfcabd", raio: 4, unidade: { escala: 0.42, cor: "#6b6f76" }, rotulo: { fonte: F.mono, peso: 500, tam: 28, caixa: "alta", espaco: 0.1, cor: "#6b6f76" }, alinhar: "centro", rotuloEmCima: true },
  },

  "Contorno": {
    palco: "laje",
    mono: true,
    tinta: "#15161a", papel: "#ffffff", destaque: "#e2582a", apoio: ["#2f6fd8", "#e2582a", "#d12e55"], neutro: "#ffffff",
    pintar: traco({ fundo: "#ffffff", tinge: 0.2, cinza: "#e6e8e4", vivoFn: vivo({ s: 0.8, l: 0.52 }) }), vivo: vivo({ s: 0.8, l: 0.5, neutro: "#15161a" }),
    mat: { tipo: "fundo", plano: false, detalhe: 2, redondo: 0, jitter: 0 },
    contorno: { casco: 2.6, vincos: 1.5, limiar: 24, cor: "#15161a", desenha: true },
    luz: null,
    cam: { fov: 20, pitch: 26, yaw: 34, giro: 18 },
    fundo: { tipo: "papel", cor: "#fdfdfb", mancha: 0.16 },
    ceus: [""],
    figura: { modo: "traco", borda: "#15161a" },
    efeito: { forma: "esfera", tracejado: true },
    titulo: { variante: "ficha", fonte: F.instrument, peso: 400, tam: 96, cor: "#15161a", mono: F.mono, destaque: true, italicoDestaque: true },
    legenda: { variante: "frase", fonte: F.instrument, peso: 400, tam: 70, cor: "#15161a", apagada: 0.3, ativa: { cor: "destaque", italico: true }, alinhar: "esquerda", traco: true, halo: "#fdfdfb" },
    rotulo: { variante: "texto", fonte: F.mono, peso: 500, tam: 30, caixa: "alta", espaco: 0.12, cor: "#15161a", halo: "#fdfdfb", linha: { cor: "#15161a", larg: 2.5, estilo: "pontilhada" }, ancora: "anel" },
    stat: { fonte: F.instrument, peso: 400, tam: 200, cor: "#15161a", unidade: { escala: 0.46, cor: "#15161a", italico: true }, rotulo: { fonte: F.mono, peso: 500, tam: 28, caixa: "alta", espaco: 0.14, cor: "#15161a" }, alinhar: "centro" },
  },

  "Linhas": {
    palco: "laje",
    mono: true,
    tinta: "#f4f4f6", papel: "#0a0a0c", destaque: "#ff2d6f", apoio: ["#ff2d6f", "#ffffff", "#39d7ff"], neutro: "#050506",
    pintar: traco({ fundo: "#050506", tinge: 0.14, vivoFn: vivo({ s: 1, l: 0.58 }) }), vivo: vivo({ s: 1, l: 0.6, neutro: "#f4f4f6" }),
    mat: { tipo: "fundo", plano: false, detalhe: 1, redondo: 0, jitter: 0 },
    contorno: { casco: 2.6, vincos: 1.8, limiar: 26, cor: "#f4f4f6", desenha: true },
    luz: null,
    cam: { fov: 24, pitch: 14, yaw: 20, giro: 20 },
    fundo: { tipo: "escuro", cor: "#050506", borda: "#000000", brilho: 0.2 },
    ceus: [""],
    figura: { modo: "traco", borda: "#f4f4f6" },
    efeito: { forma: "esfera", brilho: true },
    titulo: { variante: "limpo", fonte: F.outfit, peso: 300, tam: 84, cor: "#f4f4f6", destaque: true, pesoDestaque: 600 },
    legenda: { variante: "frase", fonte: F.outfit, peso: 400, tam: 58, cor: "#f4f4f6", apagada: 0.34, ativa: { peso: 700, cor: "#ffffff" } },
    rotulo: { variante: "texto", fonte: F.outfit, peso: 500, tam: 32, caixa: "alta", espaco: 0.16, cor: "#f4f4f6", linha: { cor: "#f4f4f6", larg: 2, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.outfit, peso: 200, tam: 210, cor: "destaque", brilho: true, unidade: { escala: 0.4, cor: "#f4f4f6" }, rotulo: { fonte: F.outfit, peso: 500, tam: 30, caixa: "alta", espaco: 0.2, cor: "#a9a9b2" }, alinhar: "centro" },
  },

  "Malha": {
    palco: "laje",
    mono: true,
    tinta: "#f1f1f1", papel: "#000000", destaque: "#ffb02e", apoio: ["#ffb02e", "#41d6ff", "#ff3b5c"], neutro: "#000000",
    pintar: traco({ fundo: "#000000", tinge: 0.1, vivoFn: vivo({ s: 1, l: 0.58 }) }), vivo: vivo({ s: 1, l: 0.6, neutro: "#f1f1f1" }),
    mat: { tipo: "arame", plano: false, detalhe: 0, redondo: 0, jitter: 0 },
    contorno: { casco: 0, vincos: 1.7, limiar: 1, cor: "#f1f1f1", desenha: true },
    luz: null,
    cam: { fov: 34, pitch: 18, yaw: 30, giro: 38 },
    fundo: { tipo: "escuro", cor: "#000000", borda: "#000000", brilho: 0.12 },
    ceus: [""],
    figura: { modo: "traco", borda: "#f1f1f1" },
    efeito: { forma: "tetra", brilho: true },
    titulo: { variante: "limpo", fonte: F.space, peso: 500, tam: 64, caixa: "alta", espaco: 0.14, cor: "#f1f1f1", destaque: true },
    legenda: { variante: "frase", fonte: F.space, peso: 500, tam: 56, cor: "#f1f1f1", apagada: 0.36, ativa: { cor: "destaque", peso: 700 }, regua: true },
    rotulo: { variante: "texto", fonte: F.mono, peso: 500, tam: 30, caixa: "alta", espaco: 0.14, cor: "#f1f1f1", linha: { cor: "#f1f1f1", larg: 2, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.space, peso: 700, tam: 180, cor: "destaque", unidade: { escala: 0.4, cor: "destaque" }, rotulo: { fonte: F.mono, peso: 500, tam: 30, caixa: "alta", espaco: 0.14, cor: "#f1f1f1" }, alinhar: "centro" },
  },

  "Linha Única": {
    palco: "linha",
    mono: true,
    tinta: "#17171a", papel: "#f2efe8", destaque: "#e2a12a", apoio: ["#e2a12a", "#d5402f", "#3f7fd0"], neutro: "#f2efe8",
    pintar: traco({ fundo: "#f2efe8", tinge: 0.0, vivoFn: vivo({ s: 0.85, l: 0.52 }) }), vivo: vivo({ s: 0.85, l: 0.5, neutro: "#17171a" }),
    mat: { tipo: "fundo", plano: false, detalhe: 1, redondo: 0, jitter: 0 },
    contorno: { casco: 3.2, vincos: 2.2, limiar: 50, cor: "#17171a", desenha: true },
    luz: null,
    cam: { fov: 12, pitch: 9, yaw: 8, giro: 8 },
    fundo: { tipo: "papel", cor: "#f2efe8", mancha: 0.0 },
    ceus: [""],
    figura: { modo: "traco", borda: "#17171a" },
    efeito: { forma: "esfera", tracejado: true },
    titulo: { variante: "sublinhado", fonte: F.outfit, peso: 300, tam: 84, cor: "#17171a", destaque: true, pesoDestaque: 500 },
    legenda: { variante: "frase", fonte: F.outfit, peso: 300, tam: 60, cor: "#17171a", apagada: 0.34, ativa: { peso: 500, sublinhado: "destaque" } },
    rotulo: { variante: "texto", fonte: F.outfit, peso: 400, tam: 34, cor: "#17171a", halo: "#f2efe8", linha: { cor: "#17171a", larg: 2.2, estilo: "solida" }, ancora: "ponto" },
    stat: { fonte: F.outfit, peso: 200, tam: 220, cor: "#17171a", unidade: { escala: 0.42, cor: "destaque" }, rotulo: { fonte: F.outfit, peso: 400, tam: 34, cor: "#17171a" }, alinhar: "centro", sublinhado: true },
  },

  /* ---------------------------------------------------------------- cartazes */
  "Suíço": {
    palco: "linha",
    mono: true,
    tinta: "#111111", papel: "#f1efe9", destaque: "#e2231a", apoio: ["#e2231a", "#111111"], neutro: "#111111",
    pintar: chapado({ tinta: "#111111", papel: "#f1efe9", vivoFn: vivo({ s: 0.84, l: 0.5, neutro: "#9d9c96" }) }), vivo: vivo({ s: 0.84, l: 0.5, neutro: "#111111" }),
    mat: { tipo: "basico", plano: false, detalhe: 2, redondo: 0, jitter: 0 },
    contorno: null,
    luz: null,
    cam: { fov: 9, pitch: 5, yaw: 0, giro: 5 },
    fundo: { tipo: "papel", cor: "#f1efe9", grade: 108, corGrade: "rgba(17,17,17,.075)", bloco: 0.9 },
    ceus: [""],
    figura: { modo: "silhueta", borda: "#111111" },
    efeito: { forma: "cubo" },
    titulo: { variante: "cartaz", fonte: F.inter, peso: 800, tam: 70, cor: "#111111", espaco: -0.035, destaque: true, alinhar: "esquerda" },
    legenda: { variante: "frase", fonte: F.inter, peso: 500, tam: 54, cor: "#111111", apagada: 0.3, ativa: { peso: 800, cor: "destaque" }, alinhar: "esquerda", traco: true, halo: "#f1efe9" },
    rotulo: { variante: "texto", fonte: F.inter, peso: 600, tam: 32, cor: "#111111", halo: "#f1efe9", linha: { cor: "#111111", larg: 3, estilo: "solida" }, ancora: "nenhuma" },
    stat: { fonte: F.inter, peso: 900, tam: 300, espaco: -0.06, cor: "#111111", unidade: { escala: 0.34, cor: "destaque" }, rotulo: { fonte: F.inter, peso: 500, tam: 40, cor: "#111111" }, alinhar: "esquerda", regua: true },
  },

  "Silhueta": {
    palco: "linha",
    mono: true,
    tinta: "#15120f", papel: "#f1ece0", destaque: "#2f3df2", apoio: ["#2f3df2", "#15120f"], neutro: "#15120f",
    pintar: chapado({ tinta: "#15120f", papel: "#f1ece0", vivoFn: vivo({ s: 0.88, l: 0.56, neutro: "#8c877b" }) }), vivo: vivo({ s: 0.88, l: 0.56, neutro: "#15120f" }),
    mat: { tipo: "basico", plano: false, detalhe: 2, redondo: 0, jitter: 0 },
    contorno: null,
    luz: null,
    cam: { fov: 10, pitch: 4, yaw: 0, giro: 6 },
    fundo: { tipo: "papel", cor: "#f1ece0", bloco: 0 },
    ceus: [""],
    figura: { modo: "silhueta", borda: "#15120f" },
    efeito: { forma: "esfera" },
    entradaPadrao: "cair",
    titulo: { variante: "limpo", fonte: F.outfit, peso: 800, tam: 60, caixa: "alta", espaco: 0.16, cor: "#15120f", destaque: true },
    legenda: { variante: "frase", fonte: F.outfit, peso: 500, tam: 54, cor: "#15120f", apagada: 0.32, ativa: { fundo: "destaque", cor: "#ffffff", raio: 30 } },
    rotulo: { variante: "texto", fonte: F.outfit, peso: 700, tam: 30, caixa: "alta", espaco: 0.18, cor: "destaque", halo: "#f1ece0", linha: { cor: "#15120f", larg: 3, estilo: "solida" }, ancora: "nenhuma" },
    stat: { fonte: F.outfit, peso: 800, tam: 240, espaco: -0.03, cor: "#15120f", unidade: { escala: 0.4, cor: "destaque" }, rotulo: { fonte: F.outfit, peso: 700, tam: 30, caixa: "alta", espaco: 0.2, cor: "#15120f" }, alinhar: "centro" },
  },

  /* ---------------------------------------------------------------- estúdios escuros */
  "Cristal": {
    palco: "disco",
    mono: true,
    tinta: "#eef4ff", papel: "#0a1024", destaque: "#ff4f8b", apoio: ["#55c8ff", "#ffc24d", "#ff4f8b"], neutro: "#cfe0ff",
    pintar: vidro({ base: "#cfe0ff", vivoFn: vivo({ s: 0.95, l: 0.62 }) }), vivo: vivo({ s: 0.95, l: 0.64, neutro: "#eef4ff" }),
    mat: { tipo: "vidro", plano: false, detalhe: 2, redondo: 0.25, jitter: 0 },
    contorno: { casco: 0, vincos: 1.3, limiar: 30, cor: "#ffffff", desenha: false, brilho: true },
    luz: null,
    cam: { fov: 28, pitch: 12, yaw: 26, giro: 30 },
    fundo: { tipo: "escuro", cor: "#101a3a", borda: "#02030a", faixas: true, brilho: 0.3 },
    ceus: [""],
    figura: { modo: "adesivo", borda: "#cfe0ff" },
    efeito: { forma: "esfera", brilho: true },
    titulo: { variante: "limpo", fonte: F.space, peso: 600, tam: 66, caixa: "alta", espaco: 0.1, cor: "#eef4ff", destaque: true, brilho: true },
    legenda: { variante: "frase", fonte: F.space, peso: 700, tam: 62, cor: "#eef4ff", apagada: 0.36, ativa: { cor: "destaque" }, sombra: "0 0 28px rgba(120,170,255,.45)" },
    rotulo: { variante: "texto", fonte: F.space, peso: 500, tam: 30, caixa: "alta", espaco: 0.22, cor: "#dbe7ff", linha: { cor: "#dbe7ff", larg: 2, estilo: "solida" }, ancora: "anel" },
    stat: { fonte: F.space, peso: 700, tam: 190, cor: "destaque", brilho: true, unidade: { escala: 0.4, cor: "destaque" }, rotulo: { fonte: F.space, peso: 500, tam: 30, caixa: "alta", espaco: 0.24, cor: "#dbe7ff" }, alinhar: "centro" },
  },

  "Museu": {
    palco: "pedestal",
    mono: true,
    tinta: "#f1e3bd", papel: "#17130e", destaque: "#e7c37a", apoio: ["#e7c37a", "#ff5a4a", "#7fe0d0"], neutro: "#c8924a",
    pintar: metal({ claro: "#f2dca6", medio: "#c8924a", escuro: "#7a4e25", vivoFn: vivo({ s: 0.72, l: 0.56 }) }), vivo: vivo({ s: 0.8, l: 0.6, neutro: "#f1e3bd" }),
    mat: { tipo: "matcap", plano: false, detalhe: 2, redondo: 0.18, jitter: 0 },
    contorno: null,
    luz: null,
    sombraFalsa: 0.55,
    cam: { fov: 30, pitch: 11, yaw: 22, giro: 26 },
    fundo: { tipo: "galeria", parede: "#234a39", piso: "#2a1a10" },
    ceus: ["#234a39", "#234a39", "#5a1f22"],
    palcoPadrao: "mesa",
    figura: { modo: "silhueta", borda: "#c8924a" },
    efeito: { forma: "esfera", brilho: true },
    titulo: { variante: "limpo", fonte: F.playfair, peso: 500, tam: 62, caixa: "alta", espaco: 0.14, cor: "#e7c37a", destaque: false, filete: true },
    legenda: { variante: "caixa", fonte: F.playfair, peso: 500, tam: 58, cor: "#f1e3bd", apagada: 0.4, ativa: { italico: true, cor: "#ffffff" }, caixaCss: { background: "linear-gradient(180deg,#2a2218,#17130e)", padding: "18px 44px 22px", border: "2px solid #8c7440", outline: "1px solid #5c4b28", outlineOffset: 5, boxShadow: "0 14px 40px rgba(0,0,0,.6)" } },
    rotulo: { variante: "texto", fonte: F.playfair, peso: 600, tam: 32, caixa: "alta", espaco: 0.18, cor: "#e7c37a", linha: { cor: "#e7c37a", larg: 2, estilo: "solida" }, ancora: "anel" },
    stat: { fonte: F.playfair, peso: 500, tam: 190, cor: "#e7c37a", unidade: { escala: 0.42, cor: "#e7c37a", italico: true }, rotulo: { fonte: F.playfair, peso: 500, tam: 32, caixa: "alta", espaco: 0.2, cor: "#f1e3bd" }, alinhar: "centro", filete: true },
  },
};

/**
 * Tamanhos mínimos (px num quadro de 1080 de largura). O vídeo é visto num celular de ~390 pt de largura,
 * ou seja, a 36% deste tamanho: 42 px vira ~15 pt, o menor texto que se lê sem esforço com a mão
 * balançando. Vale para todos os estilos, por cima do que o tema pedir.
 */
export const MINIMOS = { rotulo: 42, statRotulo: 40, legenda: 56, titulo: 56, espacoRotulo: 0.12 };

function comMinimos(t) {
  const rotulo = { ...t.rotulo, tam: Math.max(MINIMOS.rotulo, t.rotulo.tam), espaco: Math.min(MINIMOS.espacoRotulo, t.rotulo.espaco ?? 0) };
  const stat = { ...t.stat, rotulo: { ...t.stat.rotulo, tam: Math.max(MINIMOS.statRotulo, t.stat.rotulo?.tam ?? 0), espaco: Math.min(0.14, t.stat.rotulo?.espaco ?? 0) } };
  const legenda = { ...t.legenda, tam: Math.max(MINIMOS.legenda, t.legenda.tam) };
  const titulo = { ...t.titulo, tam: Math.max(MINIMOS.titulo, t.titulo.tam) };
  return { ...t, rotulo, stat, legenda, titulo };
}

const PRONTOS = new Map();
/** Tema de um estilo. Estilo desconhecido cai no Isométrico (o mais neutro e legível). */
export function temaDe(estilo) {
  const nome = typeof estilo === "string" && Object.hasOwn(TEMAS, estilo) ? estilo : "Isométrico";
  if (!PRONTOS.has(nome)) PRONTOS.set(nome, comMinimos({ nome, mono: false, palco: "bloco", cenario: null, entradaPadrao: "surgir", palcoPadrao: null, sombraFalsa: 0, ...TEMAS[nome] }));
  return PRONTOS.get(nome);
}

export const ESTILOS = Object.keys(TEMAS);
