#!/usr/bin/env node
// Pré-visualização do renderizador v2 (public/agent-render/), sem passar pelo site nem pelo agente.
// Copia os arquivos do manifest para uma pasta de runtime, do mesmo jeito que o agente faz
// (<runtime>/renderer/...), e chama o mesmo run.mjs que ele chama.
//
// USO
//   node scripts/render-preview.mjs stills <fixture.json> [--at 1.5,4,9] [--style "Isométrico"] [--format edit]
//                                          [--scale 0.5] [--out <pasta>]
//       Grava um PNG por instante (segundos). Sem --at: o meio de cada cena. Com --at capa: só a capa (capa.jpg),
//       do jeito que o agente a grava depois do vídeo (sem legenda nem etiquetas, no quadro escolhido pelo run.mjs).
//   node scripts/render-preview.mjs video <fixture.json> [--style ...] [--format ...] [--out <arquivo.mp4>] [--poster <capa.jpg>]
//       Renderiza o vídeo inteiro, com a narração do fixture (campo "audio", caminho relativo ao fixture).
//   node scripts/render-preview.mjs props [nome,nome,...|todos] [--style ...] [--out <pasta>]
//       Folha de contato da biblioteca de props: três por imagem, com o nome em etiqueta
//       (e uma folha única, contato.png, se houver ffmpeg no computador).
//   node scripts/render-preview.mjs sync
//       Só copia os arquivos para <runtime>/renderer (útil para testar módulos com os pacotes do runtime).
//   node scripts/render-preview.mjs manifest [--check]
//       Reescreve "files" do public/agent-render/manifest.json a partir do que há na pasta e sobe
//       "version" quando algo mudou. Com --check só confere (sai com erro se estiver desatualizado).
//       É o ÚNICO comando que grava o manifest (ele fica em public/ e é baixado pelo agente):
//       stills, video e props montam a lista em memória e só avisam se o arquivo estiver desatualizado.
//
// OPÇÕES GERAIS
//   --runtime <pasta>    pasta com node_modules do renderizador (padrão: dados/agente/runtime, a do
//                        agente local). Os pacotes são os de manifest.json → "packages".
//   --concurrency <n>    abas em paralelo no vídeo (padrão 2)
//   --gl <modo>          força o modo gráfico (angle-egl, vulkan, angle, swangle)
//
// SAÍDA DO run.mjs (o contrato com o agente): uma por linha em stdout, "@@STAGE@@<texto>",
// "@@PROGRESS@@<0 a 100>" (inteiro) e, no fim, "@@DONE@@" (sem caminho); nas imagens, "@@STILL@@<arquivo>".
// Em erro: código de saída 1 e uma linha "Error: <mensagem em português>" em stderr.
//
// FIXTURE (scripts/fixtures/*.json)
//   { topic, style, format, duration (s), audio: "arquivo.mp3" | null, words: [{ start, end, text }], graph: { scenes: [...] } }
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGEM = path.join(REPO, "public", "agent-render");
const MANIFEST = path.join(ORIGEM, "manifest.json");
const FORA = new Set(["index.jsx", "render.mjs", "manifest.json"]); // os dois primeiros são do renderizador antigo
const PACOTES = ["remotion@4.0.547", "@remotion/renderer@4.0.547", "@remotion/bundler@4.0.547", "@remotion/three@4.0.547", "react@19.3.1", "react-dom@19.3.1", "three@0.187.0", "@react-three/fiber@9.8.2"];

function argumentos() {
  const args = process.argv.slice(2);
  const livres = [], op = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) op[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : "1";
    else livres.push(args[i]);
  }
  return { livres, op };
}
const falha = (msg) => { console.error(`Erro: ${msg}`); process.exit(1); };

/* ------------------------------------------------------------ manifest */

function arquivosDaPasta(dir = ORIGEM, base = "") {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) { if (rel !== "public") out.push(...arquivosDaPasta(path.join(dir, e.name), rel)); } else if (!FORA.has(rel)) out.push(rel);
  }
  return out.sort();
}
function resumo(files) {
  const h = crypto.createHash("sha1");
  for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(ORIGEM, f))); }
  return h.digest("hex").slice(0, 16);
}
function lerManifest() {
  try { return JSON.parse(fs.readFileSync(MANIFEST, "utf8")); } catch { return null; }
}
/** Manifest calculado a partir da pasta, sem gravar nada: { novo, atual, emDia }. */
function manifestEmMemoria() {
  const files = arquivosDaPasta();
  const hash = resumo(files);
  const atual = lerManifest();
  const emDia = !!atual && atual.hash === hash && JSON.stringify(atual.files) === JSON.stringify(files) && JSON.stringify(atual.packages) === JSON.stringify(PACOTES);
  const novo = emDia ? atual : { version: (Number(atual?.version) || 0) + 1, hash, packages: PACOTES, runner: "run.mjs", entry: "app.jsx", files };
  return { novo, atual, emDia, files };
}
function manifest(conferir) {
  const { novo, atual, emDia, files } = manifestEmMemoria();
  if (conferir) {
    if (!emDia) falha("public/agent-render/manifest.json está desatualizado. Rode: node scripts/render-preview.mjs manifest");
    console.log(`manifest em dia: versão ${atual.version}, ${files.length} arquivos`);
    return atual;
  }
  if (emDia) return atual;
  fs.writeFileSync(MANIFEST, `${JSON.stringify(novo, null, 2)}\n`);
  console.log(`manifest atualizado: versão ${novo.version}, ${files.length} arquivos`);
  return novo;
}

/* ------------------------------------------------------------ runtime */

/** Copia os arquivos do manifest para <runtime>/renderer, como o agente faz ao baixar (o manifest vai junto, do jeito calculado). */
function sincronizar(runtime, m) {
  if (!fs.existsSync(path.join(runtime, "node_modules", "@remotion", "renderer"))) {
    falha(`a pasta ${runtime} não tem os pacotes do renderizador. Instale-os nela com:\n  npm install --prefix "${runtime}" ${m.packages.join(" ")}`);
  }
  const destino = path.join(runtime, "renderer");
  for (const f of [...m.files, "manifest.json"]) {
    const para = path.join(destino, f);
    fs.mkdirSync(path.dirname(para), { recursive: true });
    const novo = f === "manifest.json" ? Buffer.from(`${JSON.stringify(m, null, 2)}\n`) : fs.readFileSync(path.join(ORIGEM, f));
    if (!fs.existsSync(para) || !novo.equals(fs.readFileSync(para))) fs.writeFileSync(para, novo);
  }
  // o que saiu do manifest sai da pasta, menos a narração (public/), o cache do webpack (node_modules/) e o que
  // começa com ponto (o .manifest do agente: apagá-lo faria o agente baixar tudo de novo no próximo vídeo)
  const vale = new Set([...m.files, "manifest.json"]);
  const varrer = (dir, base) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = base ? `${base}/${e.name}` : e.name;
      if (rel === "public" || rel === "node_modules" || e.name.startsWith(".")) continue;
      if (e.isDirectory()) varrer(path.join(dir, e.name), rel);
      else if (!vale.has(rel)) fs.rmSync(path.join(dir, e.name));
    }
  };
  varrer(destino, "");
  fs.mkdirSync(path.join(destino, "public"), { recursive: true });
  return destino;
}

function rodar(runtime, args, op) {
  return new Promise((resolve) => {
    const env = { ...process.env, RENDER_CONCURRENCY: String(op.concurrency ?? process.env.RENDER_CONCURRENCY ?? 2) };
    if (op.gl) env.RENDER_GL = op.gl;
    const t0 = Date.now();
    const filho = spawn(process.execPath, [path.join("renderer", "run.mjs"), ...args], { cwd: runtime, env, stdio: ["ignore", "pipe", "pipe"] });
    let resto = "";
    filho.stdout.on("data", (d) => {
      resto += d;
      const linhas = resto.split("\n");
      resto = linhas.pop();
      for (const l of linhas) {
        if (l.startsWith("@@STAGE@@")) console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${l.slice(9)}`);
        else if (l.startsWith("@@STILL@@")) console.log(`  ${l.slice(9)}`);
        else if (l.startsWith("@@PROGRESS@@")) { if (Number(l.slice(12)) % 10 === 0) console.log(`  ${l.slice(12)}%`); } else if (l.startsWith("@@DONE@@")) console.log(`pronto em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        else if (l.trim()) console.log(l);
      }
    });
    filho.stderr.on("data", (d) => process.stderr.write(d));
    filho.on("close", (code) => resolve({ code, segundos: (Date.now() - t0) / 1000 }));
  });
}

function carregarFixture(arquivo, op) {
  if (!arquivo) falha("faltou o fixture (ex.: scripts/fixtures/ceu-azul.json)");
  const caminho = path.resolve(arquivo);
  let f;
  try { f = JSON.parse(fs.readFileSync(caminho, "utf8")); } catch (e) { falha(`não consegui ler ${arquivo}: ${e.message}`); }
  const duration = Number(f.duration) || Math.max(...(f.graph?.scenes ?? []).map((s) => Number(s.end) || 0), 5);
  return { ...f, duration, style: op.style ?? f.style ?? "Isométrico", format: op.format ?? f.format ?? "explicativo", pasta: path.dirname(caminho), nome: path.basename(caminho, ".json") };
}

const slug = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

async function principal() {
  const { livres, op } = argumentos();
  const comando = livres[0];
  if (!comando || op.help) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter((l) => l.startsWith("//")).map((l) => l.slice(3)).join("\n"));
    return;
  }
  if (comando === "manifest") { manifest(!!op.check); return; }

  const runtime = path.resolve(op.runtime ?? path.join(REPO, "dados", "agente", "runtime"));
  const { novo: m, emDia } = manifestEmMemoria();
  if (!emDia) console.warn("aviso: public/agent-render/manifest.json está desatualizado (a prévia usa a lista calculada agora). Antes de publicar, rode: node scripts/render-preview.mjs manifest");
  const destino = sincronizar(runtime, m);
  if (comando === "sync") { console.log(`arquivos copiados para ${destino}`); return; }
  const trabalho = path.join(runtime, "preview");
  fs.mkdirSync(trabalho, { recursive: true });
  const fps = 30;

  if (comando === "stills" || comando === "video") {
    const f = carregarFixture(livres[1], op);
    let audio = null;
    if (comando === "video" && f.audio) {
      const de = path.resolve(f.pasta, f.audio);
      if (fs.existsSync(de)) { audio = `narracao${path.extname(de)}`; fs.copyFileSync(de, path.join(destino, "public", audio)); } else console.warn(`aviso: narração ${de} não encontrada; o vídeo sai mudo`);
    }
    const props = { style: f.style, format: f.format, topic: f.topic ?? "", graph: f.graph, words: f.words ?? [], audio, durationInFrames: Math.ceil((f.duration + 0.4) * fps), fps };
    const arquivoProps = path.join(trabalho, `props-${f.nome}.json`);
    fs.writeFileSync(arquivoProps, JSON.stringify(props));
    const etiqueta = `${f.nome}-${slug(f.style)}${op.format ? `-${f.format}` : ""}`;
    if (comando === "video") {
      const saida = path.resolve(op.out ?? path.join(trabalho, `${etiqueta}.mp4`));
      fs.mkdirSync(path.dirname(saida), { recursive: true });
      const r = await rodar(runtime, [arquivoProps, saida, ...(op.scale ? ["--scale", op.scale] : []), ...(op.poster ? ["--poster", path.resolve(op.poster)] : [])], op);
      if (r.code !== 0) process.exit(r.code ?? 1);
      console.log(`vídeo: ${saida} (${(fs.statSync(saida).size / 1e6).toFixed(1)} MB, render em ${r.segundos.toFixed(1)} s)`);
    } else {
      const cenas = Array.isArray(f.graph?.scenes) ? f.graph.scenes : [];
      const tempos = op.at ?? cenas.map((s, i) => (((Number(s.start) || 0) + (Number(cenas[i + 1]?.start) || f.duration)) / 2).toFixed(2)).join(",");
      const saida = path.resolve(op.out ?? path.join(trabalho, etiqueta));
      const capa = tempos === "capa" ? ["--poster", path.join(saida, "capa.jpg")] : [];
      const r = await rodar(runtime, [arquivoProps, saida, "--stills", tempos, "--scale", op.scale ?? "0.5", ...capa], op);
      if (r.code !== 0) process.exit(r.code ?? 1);
      console.log(`imagens em ${saida}`);
    }
    return;
  }

  if (comando === "props") {
    const { PROPS } = await import(path.join(ORIGEM, "props", "index.js"));
    const pedido = !livres[1] || livres[1] === "todos" ? PROPS.map((p) => p.nome) : livres[1].split(",").map((s) => s.trim()).filter(Boolean);
    const style = op.style ?? "Isométrico";
    const scenes = [];
    for (let i = 0; i < pedido.length; i += 3) {
      const trio = pedido.slice(i, i + 3);
      scenes.push({
        start: scenes.length * 3, end: scenes.length * 3 + 3, title: "", stage: "nenhum", ground: "", sky: "", camera: "fixa", focus: "",
        // y 0.06: todos no chão, lado a lado (com y 0 a normalização levaria sol, nuvem e avião para a altura deles)
        objects: trio.map((nome, k) => ({ id: `p${k}`, kind: "prop", name: nome, parts: [], x: (k - (trio.length - 1) / 2) * 0.95, y: 0.06, z: 0, size: 0.7, yaw: 0, color: "", enter: "nenhuma", at: 0, motion: "parado" })),
        callouts: trio.map((nome, k) => ({ target: `p${k}`, text: nome, at: 0.2 })),
        stat: { value: "", unit: "", label: "", at: 0 }, effects: [], transition: "corte",
      });
    }
    const props = { style, format: "explicativo", topic: "props", graph: { scenes }, words: [], audio: null, durationInFrames: scenes.length * 3 * fps, fps };
    const arquivoProps = path.join(trabalho, "props-contato.json");
    fs.writeFileSync(arquivoProps, JSON.stringify(props));
    const saida = path.resolve(op.out ?? path.join(trabalho, `props-${slug(style)}`));
    fs.rmSync(saida, { recursive: true, force: true });
    const r = await rodar(runtime, [arquivoProps, saida, "--stills", scenes.map((_, i) => (i * 3 + 2.2).toFixed(2)).join(","), "--scale", op.scale ?? "0.5"], op);
    if (r.code !== 0) process.exit(r.code ?? 1);
    // folha única, se houver ffmpeg (são poucas imagens pequenas): recorta a faixa do meio de cada uma e monta em grade
    const esc = Number(op.scale ?? 0.5), W = Math.round(1080 * esc), H = Math.round(1920 * esc * 0.6);
    const imgs = fs.readdirSync(saida).filter((n) => /^t.*\.png$/.test(n)).sort();
    const colunas = Math.min(4, imgs.length);
    const filtro = imgs.map((_, i) => `[${i}:v]format=rgb24,crop=${W}:${H}:0:${Math.round(1920 * esc * 0.12)}[v${i}]`).join(";")
      + (imgs.length > 1 ? `;${imgs.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${imgs.length}:fill=white:layout=${imgs.map((_, i) => `${(i % colunas) * W}_${Math.floor(i / colunas) * H}`).join("|")}[o]` : ";[v0]copy[o]");
    const ff = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...imgs.flatMap((n) => ["-i", path.join(saida, n)]), "-filter_complex", filtro, "-map", "[o]", "-frames:v", "1", path.join(saida, "contato.png")], { stdio: "inherit" });
    console.log(ff.status === 0 ? `folha de contato: ${path.join(saida, "contato.png")}` : `imagens em ${saida} (sem ffmpeg para juntar numa folha)`);
    return;
  }
  falha(`comando desconhecido: ${comando}. Veja o uso no começo de scripts/render-preview.mjs`);
}

principal().catch((e) => falha(e?.message ?? String(e)));
