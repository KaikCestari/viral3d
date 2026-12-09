// Viral3D · renderizador v2 · executor. Baixado pelo programa de conexão e executado no computador do usuário.
//
// Uso (o agente chama assim, com a pasta do runtime como diretório atual):
//   node renderer/run.mjs <props.json> <saida.mp4> [--poster <capa.jpg>]
// props.json: { style, format, topic, graph, words: [{ start, end, text }], audio: "narracao.mp3" | null, durationInFrames, fps: 30,
//               mood?: clima da trilha (texto livre), trilha?: id de TRILHAS (vocab.js) ou false para vídeo sem trilha }
// A narração fica em renderer/public/<audio>. Trilhas e efeitos sonoros vêm em renderer/sons/ (do manifest).
//
// Opções:
//   --poster <capa.jpg>  depois do vídeo, grava também a capa: um JPEG de um quadro da primeira cena, depois de
//                        tudo dela ter entrado (com o título, sem legenda nem etiquetas), no mesmo navegador.
//                        Se a capa falhar, o vídeo vale do mesmo jeito.
// Extras para pré-visualização (scripts/render-preview.mjs):
//   --stills 1.5,4,7.2   em vez do vídeo, grava um PNG por instante (em segundos); <saida> é uma pasta
//                        ("--stills capa" com --poster: só a capa)
//   --scale 0.5          escala da imagem (1 = 1080x1920)
//
// Variáveis de ambiente:
//   RENDER_CONCURRENCY   quantas abas desenham em paralelo (padrão 2)
//   RENDER_GL            força o modo gráfico (angle-egl, vulkan, angle, swangle). Sem ela, este
//                        arquivo testa os modos da plataforma e guarda o que funcionou em <runtime>/gl.json.
//
// A página do vídeo (o pacote do webpack) fica guardada em <runtime>/pacote/<resumo>, onde o resumo junta os
// arquivos do renderizador e as versões dos pacotes: o próximo vídeo com os mesmos arquivos pula o empacotamento.
//
// Saída (uma por linha): @@STAGE@@<o que está fazendo>, @@PROGRESS@@<0 a 100>, @@POSTER@@ (capa gravada)
// e, no fim, @@DONE@@. Se falhar: uma linha "Error: <mensagem em português>" e código de saída diferente de zero.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url)); // funciona também no Windows
const RUNTIME = path.dirname(AQUI);
const TMP = path.join(RUNTIME, "tmp", `r-${process.pid}`);
const GL_JSON = path.join(RUNTIME, "gl.json");
const PACOTES = path.join(RUNTIME, "pacote");
const ID = "Viral3D";
/**
 * Instante da capa (s): na primeira cena, 0,6 s depois de o último objeto dela entrar (o título já está lá desde o
 * quadro 0), nunca antes de 0,9 s nem depois do fim da cena. Antes era fixo em 1,2 s e pegava objetos entrando.
 */
function instanteDaCapa(graph, plano) {
  const c = graph?.scenes?.[0];
  if (!c) return 1.2;
  const fim = Number(graph.scenes[1]?.start ?? c.end) || 3;
  const entradas = (Array.isArray(c.objects) ? c.objects : []).filter((o) => o.enter !== "nenhuma" && o.kind !== "ponto").map((o) => (Number(o.at) || 0) + (plano ? 0.5 : 0.6));
  const stat = String(c.stat?.value ?? "").trim() ? [(Number(c.stat.at) || 0) + 1] : [];
  return Math.max(0, Math.min(Math.max(0.9, ...entradas, ...stat), fim - 0.25));
}

const diga = (linha) => process.stdout.write(`${linha}\n`);
const etapa = (texto) => diga(`@@STAGE@@${texto}`);
let ultimo = -1;
function progresso(p) {
  const v = Math.max(0, Math.min(100, Math.floor(p)));
  if (v !== ultimo) { ultimo = v; diga(`@@PROGRESS@@${v}`); }
}

class Falha extends Error {}

/** Recusa a promessa se ela passar do tempo (o modo gráfico errado costuma travar em vez de falhar). */
function limite(promessa, ms, mensagem) {
  let relogio;
  return Promise.race([
    promessa,
    new Promise((_, recusa) => { relogio = setTimeout(() => recusa(new Error(mensagem)), ms); }),
  ]).finally(() => clearTimeout(relogio));
}

function argumentos() {
  const args = process.argv.slice(2);
  const livres = [], op = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) op[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : "1";
    else livres.push(args[i]);
  }
  return { propsFile: livres[0], saida: livres[1], op };
}

/* ------------------------------------------------------------ emojis (figuras) */

/** Baixa os SVGs do Twemoji uma vez (cache em disco) e devolve { emoji: dataURL }. Sem rede, devolve o que tiver. */
async function prepararEmojis(lista, codigoDoEmoji) {
  const pasta = path.join(RUNTIME, "emoji-cache");
  fs.mkdirSync(pasta, { recursive: true });
  const mapa = {};
  await Promise.all(lista.slice(0, 80).map(async (emoji) => {
    try {
      const codigo = codigoDoEmoji(emoji);
      if (!/^[0-9a-f-]{2,80}$/.test(codigo)) return;
      const arquivo = path.join(pasta, `${codigo}.svg`);
      let svg = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, "utf8") : "";
      if (!svg) {
        const res = await fetch(`https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${codigo}.svg`, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) return;
        svg = await res.text();
        if (!svg.includes("<svg") || svg.length > 400000) return;
        fs.writeFileSync(arquivo, svg);
      }
      // tamanho explícito: sem ele o navegador não sabe em que resolução desenhar o SVG numa textura
      if (!/<svg[^>]*\swidth=/.test(svg)) svg = svg.replace("<svg", '<svg width="512" height="512"');
      mapa[emoji] = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
    } catch {
      // sem a imagem, o renderizador desenha o emoji com a fonte do sistema
    }
  }));
  return mapa;
}

/* ------------------------------------------------------------ modo gráfico */

const candidatosDaPlataforma = () => (process.platform === "linux" ? ["angle-egl", "vulkan", "angle", "swangle"] : ["angle", "swangle"]);

function lerGl() {
  try {
    const j = JSON.parse(fs.readFileSync(GL_JSON, "utf8"));
    return j && j.plataforma === process.platform && typeof j.gl === "string" ? j.gl : null;
  } catch {
    return null;
  }
}
function guardarGl(gl, ms) {
  try { fs.writeFileSync(GL_JSON, JSON.stringify({ gl, plataforma: process.platform, ms, quando: new Date().toISOString() })); } catch { /* só um cache */ }
}
function esquecerGl() {
  try { fs.rmSync(GL_JSON, { force: true }); } catch { /* tanto faz */ }
}

/* ------------------------------------------------------------ pacote da página (guardado entre vídeos) */

/**
 * Resumo do que entra no pacote: os arquivos do renderizador (menos a narração, este executor e o que não é
 * código) e as versões dos pacotes npm que o webpack embute. Mudou qualquer um, o pacote é refeito.
 */
function resumoDoPacote() {
  const h = crypto.createHash("sha1");
  const varrer = (dir, base) => {
    for (const nome of fs.readdirSync(dir).sort()) {
      if (nome.startsWith(".")) continue;
      const rel = base ? `${base}/${nome}` : nome;
      if (["public", "node_modules", "run.mjs", "manifest.json"].includes(rel)) continue;
      const p = path.join(dir, nome);
      const st = fs.statSync(p);
      if (st.isDirectory()) varrer(p, rel);
      else if (st.isFile()) { h.update(rel); h.update(fs.readFileSync(p)); }
    }
  };
  varrer(AQUI, "");
  for (const pacote of ["remotion", "@remotion/bundler", "@remotion/three", "react", "react-dom", "three", "@react-three/fiber"]) {
    let versao = "?";
    try { versao = JSON.parse(fs.readFileSync(path.join(RUNTIME, "node_modules", ...pacote.split("/"), "package.json"), "utf8")).version; } catch { /* sem o pacote, o import falha antes */ }
    h.update(`${pacote}@${versao}`);
  }
  return h.digest("hex").slice(0, 16);
}

const pacoteCompleto = (dir) => fs.existsSync(path.join(dir, "index.html")) && fs.existsSync(path.join(dir, "bundle.js"));

/**
 * Pasta com a página do vídeo pronta para o navegador (o serveUrl do Remotion). Usa a guardada se os arquivos
 * não mudaram; senão empacota numa pasta nova e só depois a põe no lugar (um render interrompido não deixa
 * pacote pela metade). O pacote vai sem a pasta public: a narração de cada vídeo é copiada para ele na hora.
 */
async function pacoteDaPagina(bundle) {
  const chave = resumoDoPacote();
  const pronto = path.join(PACOTES, chave);
  fs.mkdirSync(PACOTES, { recursive: true });
  // pacotes de outras versões dos arquivos e sobras de empacotamentos interrompidos
  for (const nome of fs.readdirSync(PACOTES)) {
    const p = path.join(PACOTES, nome);
    try {
      if (nome !== chave && Date.now() - fs.statSync(p).mtimeMs > 10 * 60 * 1000) fs.rmSync(p, { recursive: true, force: true });
    } catch { /* outro render pode estar usando */ }
  }
  if (pacoteCompleto(pronto)) {
    // narrações de renders antigos que não terminaram
    try {
      for (const nome of fs.readdirSync(path.join(pronto, "public"))) {
        const p = path.join(pronto, "public", nome);
        if (Date.now() - fs.statSync(p).mtimeMs > 6 * 3600 * 1000) fs.rmSync(p, { force: true });
      }
    } catch { /* sem public */ }
    try { fs.utimesSync(pronto, new Date(), new Date()); } catch { /* só marca o uso, para a limpeza */ }
    return { dir: pronto, guardado: true };
  }
  etapa("Montando a cena");
  const vazio = path.join(TMP, "sem-public");
  fs.mkdirSync(vazio, { recursive: true });
  const novo = path.join(PACOTES, `.novo-${process.pid}`);
  fs.rmSync(novo, { recursive: true, force: true });
  await bundle({ entryPoint: path.join(AQUI, "app.jsx"), publicDir: vazio, outDir: novo, onProgress: (p) => progresso(p * 0.06) });
  try {
    fs.renameSync(novo, pronto);
  } catch (e) {
    // outro render do mesmo runtime chegou antes com o mesmo pacote: vale o dele
    fs.rmSync(novo, { recursive: true, force: true });
    if (!pacoteCompleto(pronto)) throw e;
  }
  return { dir: pronto, guardado: false };
}

async function main() {
  const { propsFile, saida, op } = argumentos();
  if (!propsFile || !saida) throw new Falha("Faltou dizer o arquivo de instruções e o arquivo de saída do vídeo.");

  // tudo o que é temporário (quadros, perfil do navegador, o pacote enquanto é montado) fica em disco, na pasta
  // do runtime: em vários Linux o /tmp é memória RAM, e um vídeo inteiro ali pode travar o computador
  fs.mkdirSync(TMP, { recursive: true });
  for (const k of ["TMPDIR", "TMP", "TEMP"]) process.env[k] = TMP;
  limparSobras();

  let props;
  try {
    props = JSON.parse(fs.readFileSync(propsFile, "utf8"));
  } catch {
    throw new Falha("Não consegui ler as instruções do vídeo (props.json).");
  }
  if (!props || typeof props !== "object") throw new Falha("As instruções do vídeo vieram vazias.");

  etapa("Preparando o renderizador");
  progresso(0);
  const semPacotes = (e) => { throw new Falha(`Os pacotes do renderizador não estão instalados nesta pasta (${String(e?.message ?? e).split("\n")[0].slice(0, 120)}).`); };
  const [renderer, { normalizar }, { emojisDoGrafo, codigoDoEmoji }, { FLAT_FORMATS, SFX, TRILHAS, escolherTrilha }] = await Promise.all([
    import("@remotion/renderer"), import("./lib/normalizar.js"), import("./lib/emoji.js"), import("./vocab.js"),
  ]).catch(semPacotes);
  // o empacotador (webpack) é pesado de carregar: só quando o pacote guardado não serve
  const bundle = async (opcoes) => (await import("@remotion/bundler").catch(semPacotes)).bundle(opcoes);
  const { ensureBrowser, openBrowser, renderMedia, renderStill, selectComposition } = renderer;

  const fps = 30;
  const format = typeof props.format === "string" ? props.format : "explicativo";
  const plano = FLAT_FORMATS.includes(format);
  const durationInFrames = Math.max(30, Math.round(Number(props.durationInFrames) || 300));
  const graph = normalizar(props.graph, { duration: durationInFrames / fps, format });
  // só um nome de arquivo dentro de renderer/public
  const narracao = typeof props.audio === "string" && /^[\w-][\w.-]*$/.test(props.audio) && fs.existsSync(path.join(AQUI, "public", props.audio)) ? props.audio : null;
  const emojis = await prepararEmojis(emojisDoGrafo(graph), codigoDoEmoji);

  await ensureBrowser({
    logLevel: "error",
    // o Remotion chama isto sempre (para saber a versão); só há download se o onProgress for chamado
    onBrowserDownload: () => {
      let avisou = false;
      return {
        version: null,
        onProgress: ({ alreadyAvailable }) => {
          if (avisou || alreadyAvailable) return;
          avisou = true;
          etapa("Baixando o navegador do renderizador (só na primeira vez)");
        },
      };
    },
  });
  const pacote = await pacoteDaPagina(bundle);
  const serveUrl = pacote.dir;
  // a narração vai para o public do pacote com um nome só deste render, apagada no fim
  let audio = null;
  if (narracao) {
    audio = `narracao-${process.pid}${path.extname(narracao)}`;
    const destino = path.join(serveUrl, "public", audio);
    fs.mkdirSync(path.dirname(destino), { recursive: true });
    fs.copyFileSync(path.join(AQUI, "public", narracao), destino);
    aoSair.push(async () => fs.rmSync(destino, { force: true }));
  }
  // trilha e efeitos sonoros: os mesmos arquivos em todo vídeo, copiados uma vez para o public do pacote (e lá ficam)
  const sons = { trilha: null, sfx: {} };
  const levar = (nome) => {
    const origem = path.join(AQUI, "sons", nome);
    if (!fs.existsSync(origem)) return null;
    const destino = path.join(serveUrl, "public", nome);
    if (!fs.existsSync(destino)) { fs.mkdirSync(path.dirname(destino), { recursive: true }); fs.copyFileSync(origem, destino); }
    return nome;
  };
  const pedida = typeof props.trilha === "string" && TRILHAS.some((t) => t.id === props.trilha) ? props.trilha : props.trilha === false ? null : escolherTrilha(props.mood, format);
  if (pedida) sons.trilha = levar(`trilha-${pedida}.mp3`);
  for (const id of SFX) { const f = levar(`sfx-${id}.mp3`); if (f) sons.sfx[id] = f; }
  const inputProps = { style: String(props.style ?? ""), format, topic: String(props.topic ?? ""), graph, words: Array.isArray(props.words) ? props.words : [], audio, sons, emojis, durationInFrames, fps };
  progresso(6);

  const concurrency = Math.max(1, Math.min(8, Math.round(Number(process.env.RENDER_CONCURRENCY) || 2)));
  const escala = Math.max(0.1, Math.min(2, Number(op.scale) || 1));
  const quadroDeTeste = Math.min(durationInFrames - 1, 45);
  let navegador = null;
  const fechar = async () => {
    const b = navegador;
    navegador = null;
    if (b) await limite(b.close({ silent: true }), 8000, "fechar").catch(() => undefined);
  };
  aoSair.push(fechar);

  /** Abre o navegador num modo gráfico e desenha um quadro pequeno de verdade: só passa quem desenha. */
  const abrir = async (gl, testar) => {
    await fechar();
    const t0 = Date.now();
    navegador = await limite(openBrowser("chrome", { chromiumOptions: gl ? { gl } : {}, logLevel: "error" }), 30000, "o navegador não abriu");
    const composition = await limite(selectComposition({ serveUrl, id: ID, inputProps, puppeteerInstance: navegador, timeoutInMilliseconds: 40000, logLevel: "error" }), 50000, "a página do vídeo não respondeu");
    if (testar) {
      await limite(renderStill({ composition, serveUrl, inputProps, frame: quadroDeTeste, output: path.join(TMP, `teste-${gl}.jpeg`), imageFormat: "jpeg", scale: 0.25, puppeteerInstance: navegador, timeoutInMilliseconds: 40000, logLevel: "error" }), 50000, "o quadro de teste demorou demais");
    }
    return { composition, ms: Date.now() - t0 };
  };

  /** Escolhe o modo gráfico. 2D não usa WebGL: vai no modo padrão do navegador. */
  const escolher = async (pular = []) => {
    if (plano && !process.env.RENDER_GL) return { gl: null, ...(await abrir(null, false)) };
    const forcado = process.env.RENDER_GL;
    const guardado = forcado ? null : lerGl();
    const lista = forcado ? [forcado] : candidatosDaPlataforma();
    if (guardado && lista.includes(guardado) && !pular.includes(guardado)) {
      try {
        return { gl: guardado, ...(await abrir(guardado, false)), doCache: true };
      } catch {
        esquecerGl();
      }
    }
    etapa("Testando a placa de vídeo");
    const erros = [];
    for (const gl of lista) {
      if (pular.includes(gl)) continue;
      try {
        const r = await abrir(gl, true);
        if (!forcado) guardarGl(gl, r.ms);
        return { gl, ...r };
      } catch (e) {
        erros.push(`${gl}: ${String(e?.message ?? e).split("\n")[0].slice(0, 90)}`);
      }
    }
    await fechar();
    throw new Falha(`Nenhum modo gráfico deste computador conseguiu desenhar o vídeo 3D (${erros.join("; ") || "nenhum disponível"}).`);
  };

  let modo = await escolher();
  progresso(10);

  const desenharImagens = async () => {
    etapa("Desenhando as imagens");
    fs.mkdirSync(saida, { recursive: true });
    const tempos = String(op.stills).split(",").map(Number).filter((s) => Number.isFinite(s) && s >= 0);
    for (let i = 0; i < tempos.length; i++) {
      const frame = Math.min(durationInFrames - 1, Math.round(tempos[i] * fps));
      const output = path.join(saida, `t${tempos[i].toFixed(2).padStart(6, "0")}.png`);
      await renderStill({ composition: modo.composition, serveUrl, inputProps, frame, output, imageFormat: "png", scale: escala, puppeteerInstance: navegador, timeoutInMilliseconds: 120000, logLevel: "error" });
      diga(`@@STILL@@${output}`);
      progresso(10 + ((i + 1) / tempos.length) * 90);
    }
  };
  const desenharVideo = async () => {
    etapa("Renderizando o vídeo");
    await renderMedia({
      composition: modo.composition, serveUrl, inputProps, codec: "h264", outputLocation: saida, concurrency, scale: escala,
      imageFormat: "jpeg", jpegQuality: 92, x264Preset: "veryfast", puppeteerInstance: navegador, timeoutInMilliseconds: 180000, logLevel: "error",
      onProgress: ({ progress }) => progresso(10 + progress * 89),
    });
    if (!fs.existsSync(saida) || fs.statSync(saida).size < 1000) throw new Falha("O vídeo não foi gravado.");
  };
  const soCapa = op.stills === "capa" && !!op.poster;
  const desenhar = soCapa ? async () => {} : op.stills ? desenharImagens : desenharVideo;
  try {
    await desenhar();
  } catch (e) {
    // o modo guardado de outro dia pode ter parado de funcionar (driver atualizado, outro monitor): testa de novo
    if (!modo.doCache || process.env.RENDER_GL || e instanceof Falha) throw e;
    esquecerGl();
    modo = await escolher([modo.gl]);
    progresso(10);
    await desenhar();
  }

  // capa: um quadro do começo, no mesmo navegador. Falhar aqui nunca derruba o vídeo, que já está gravado.
  if (op.poster && (!op.stills || soCapa)) {
    const capa = path.resolve(op.poster);
    try {
      etapa("Gerando a capa");
      fs.mkdirSync(path.dirname(capa), { recursive: true });
      const frame = Math.min(durationInFrames - 1, Math.round(instanteDaCapa(graph, plano) * fps));
      // o Remotion desenha com as props resolvidas da composição (composition.props), não com inputProps
      const propsDaCapa = { ...inputProps, capa: true, audio: null };
      const composicao = { ...modo.composition, props: { ...(modo.composition.props ?? {}), capa: true, audio: null } };
      await limite(renderStill({ composition: composicao, serveUrl, inputProps: propsDaCapa, frame, output: capa, imageFormat: "jpeg", jpegQuality: 80, scale: escala, puppeteerInstance: navegador, timeoutInMilliseconds: 60000, logLevel: "error" }), 70000, "a capa demorou demais");
      if (!fs.existsSync(capa) || fs.statSync(capa).size < 1000) throw new Error("a imagem saiu vazia");
      diga("@@POSTER@@");
    } catch (e) {
      try { fs.rmSync(capa, { force: true }); } catch { /* tanto faz */ }
      process.stderr.write(`aviso: a capa do vídeo não foi gerada (${String(e?.message ?? e).split("\n")[0].slice(0, 160)})\n`);
    }
  }
  etapa("Finalizando");
  await fechar();
  progresso(100);
  diga("@@DONE@@");
}

/* ------------------------------------------------------------ limpeza e erros */

const aoSair = [];
/** Apaga pastas temporárias de renders antigos que não terminaram (mais de 6 horas), as deste arquivo e as do agente (job-*). */
function limparSobras() {
  try {
    const raiz = path.dirname(TMP);
    for (const nome of fs.readdirSync(raiz)) {
      const p = path.join(raiz, nome);
      if (p !== TMP && /^(r-\d+|job-\w+)$/.test(nome) && Date.now() - fs.statSync(p).mtimeMs > 6 * 3600 * 1000) fs.rmSync(p, { recursive: true, force: true });
    }
  } catch { /* limpeza é só gentileza */ }
}
async function encerrar(codigo) {
  for (const f of aoSair) await f().catch(() => undefined);
  // o navegador pode ainda estar saindo (cancelamento): tenta de novo algumas vezes antes de deixar para a próxima limpeza
  try { fs.rmSync(TMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }); } catch { /* fica para a próxima limpeza */ }
  process.exit(codigo);
}

function emPortugues(e) {
  if (e instanceof Falha) return e.message;
  const m = String(e?.message ?? e).replace(/\s+/g, " ").trim();
  if (/ENOSPC/.test(m)) return "Acabou o espaço em disco durante a renderização.";
  if (/ENOMEM|out of memory|Cannot allocate/i.test(m)) return "Faltou memória para renderizar. Feche outros programas e tente de novo.";
  if (/delayRender|timeout|Timed out|demorou/i.test(m)) return `A renderização demorou demais e foi interrompida (${m.slice(0, 140)}).`;
  if (/WebGL|GL_|context/i.test(m)) return `A placa de vídeo não conseguiu desenhar a cena 3D (${m.slice(0, 140)}).`;
  return `Falha ao renderizar o vídeo: ${m.slice(0, 200)}`;
}

for (const sinal of ["SIGINT", "SIGTERM"]) process.on(sinal, () => { encerrar(130); });
main().then(() => encerrar(0)).catch(async (e) => {
  process.stderr.write(`Error: ${emPortugues(e)}\n`);
  await encerrar(1);
});
