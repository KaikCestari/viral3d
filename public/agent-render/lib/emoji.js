// Emojis como imagem: o run.mjs manda os SVGs do Twemoji prontos em props.emojis, então o render não depende
// de rede. Sem a imagem, o emoji é desenhado com a fonte do sistema.

export function codigoDoEmoji(e) {
  const cps = Array.from(String(e || "✨")).map((c) => c.codePointAt(0).toString(16));
  // regra do Twemoji: o seletor fe0f só fica no nome quando o emoji é uma junção (200d)
  return (cps.includes("200d") ? cps : cps.filter((c) => c !== "fe0f")).join("-");
}

const IMAGENS = new Map(); // emoji -> HTMLImageElement já decodificada
const TELAS = new Map(); // "emoji|modo|borda|cor" -> canvas pronto para virar textura

/** Carrega e decodifica as imagens antes do primeiro quadro. Nunca rejeita. */
export async function carregarEmojis(mapa) {
  const pares = Object.entries(mapa && typeof mapa === "object" ? mapa : {});
  await Promise.all(pares.map(async ([emoji, url]) => {
    if (IMAGENS.has(emoji) || typeof url !== "string" || !url.startsWith("data:")) return;
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      IMAGENS.set(emoji, img);
    } catch {
    }
  }));
}

/** A imagem já decodificada do emoji (ou null), para virar textura. */
export const imagemDoEmoji = (emoji) => IMAGENS.get(emoji) ?? null;

export const urlDoEmoji = (mapa, emoji) => (mapa && typeof mapa[emoji] === "string" ? mapa[emoji] : null);

function desenharEmoji(g, emoji, x, y, lado) {
  const img = IMAGENS.get(emoji);
  if (img) {
    g.drawImage(img, x, y, lado, lado);
    return;
  }
  g.save();
  g.font = `${Math.round(lado * 0.86)}px 'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji','Twemoji Mozilla',sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(emoji || "✨", x + lado / 2, y + lado / 2 + lado * 0.04);
  g.restore();
}

/**
 * Canvas quadrado com a figura recortada para virar um totem na maquete. modo: "adesivo" (borda `borda`),
 * "silhueta" (preenchida com `cor`) ou "traco" (contorno `cor`, miolo `fundo`).
 */
export function telaDaFigura(emoji, { modo = "adesivo", borda = "#ffffff", cor = "#111111", fundo = "#ffffff" } = {}) {
  const chave = `${emoji}|${modo}|${borda}|${cor}|${fundo}|${IMAGENS.has(emoji) ? 1 : 0}`;
  if (TELAS.has(chave)) return TELAS.get(chave);
  const N = 512, lado = N * 0.8, x0 = (N - lado) / 2, y0 = N - lado - N * 0.06;
  const novo = () => {
    const c = document.createElement("canvas");
    c.width = c.height = N;
    return c;
  };
  const forma = (corForma) => {
    const c = novo(), g = c.getContext("2d");
    desenharEmoji(g, emoji, x0, y0, lado);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = corForma;
    g.fillRect(0, 0, N, N);
    return c;
  };
  const engordar = (g, src, raio) => {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      g.drawImage(src, Math.cos(a) * raio, Math.sin(a) * raio);
    }
  };
  const out = novo(), g = out.getContext("2d");
  if (modo === "silhueta") {
    g.drawImage(forma(cor), 0, 0);
  } else if (modo === "traco") {
    engordar(g, forma(cor), N * 0.016);
    g.drawImage(forma(fundo), 0, 0);
  } else {
    engordar(g, forma(borda), N * 0.034);
    desenharEmoji(g, emoji, x0, y0, lado);
  }
  if (TELAS.size > 200) TELAS.clear();
  TELAS.set(chave, out);
  return out;
}

export function emojisDoGrafo(graph) {
  const set = new Set();
  for (const s of Array.isArray(graph?.scenes) ? graph.scenes : []) {
    for (const o of Array.isArray(s?.objects) ? s.objects : []) if (o?.kind === "figura" && o.name) set.add(o.name);
  }
  return [...set];
}
