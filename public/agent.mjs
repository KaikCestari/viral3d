#!/usr/bin/env node
// Viral3D — agente que roda as etapas dos vídeos.
//
// Normalmente ele sobe sozinho junto com o app (npm start → modo "local").
// Para usar a IA de OUTRO computador, rode lá o comando "connect" com o
// endereço do painel e a chave mostrada em Painel → Computador.
//
// O painel envia tarefas (pesquisa, roteiro…); este programa roda cada uma no
// Claude Code ou no Codex já instalado e logado aqui, e devolve o resultado.
// O login do Claude/ChatGPT nunca sai desta máquina.
//
// Uso:
//   node viral3d.mjs connect --token CHAVE --url https://seusite [--engine claude|codex] [--gl MODO]
//       conecta e instala em segundo plano: pode fechar o terminal, e ele volta
//       sozinho quando o computador ligar. Use --foreground para rodar preso ao terminal.
//       --gl força o modo de vídeo do render (angle, angle-egl, egl, vulkan, swangle, swiftshader; "auto" desfaz).
//       No agente que sobe junto com o app, o mesmo ajuste é a variável VIRAL3D_GL.
//   node ~/.viral3d/viral3d.mjs status   mostra se está rodando
//   node ~/.viral3d/viral3d.mjs logs     últimas linhas de atividade
//   node ~/.viral3d/viral3d.mjs stop     para e remove do segundo plano
//
// Requer Node 18+. Sem dependências.

import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = process.env.VIRAL3D_HOME || path.join(os.homedir(), ".viral3d");
const SERVICE = process.env.VIRAL3D_SERVICE || "viral3d";
const CONFIG = path.join(DIR, "config.json");
const SELF = path.join(DIR, "viral3d.mjs");
const LOG = path.join(DIR, "agent.log");
const POLL_MS = 3000;
const BEAT_MS = 20000;
const UPDATE_MS = 30 * 60 * 1000; // de quanto em quanto tempo procura versão nova
const JOB_TIMEOUT_MS = 15 * 60 * 1000;
// A direção de cena da v2 (guia longo e um JSON grande) leva bem mais que as outras etapas de texto: no Opus com
// esforço alto, uns 12 minutos. Tem limite próprio, abaixo dos 40 minutos que o painel espera por ela.
const SCENES_TIMEOUT_MS = 30 * 60 * 1000;
// 2 = voz e legendas · 3 = voz neural · 4 = animação 3D · 5 = navegador (postagem) · 6 = cenas dirigidas no painel
// 7 = modelo e esforço por tarefa, andamento de cada etapa · 8 = renderizador v2 (manifest, capa do vídeo)
// (ao mudar, mude também AGENT_VERSION em src/lib/store.ts)
const VERSION = 9;

// Voz: a neural da Microsoft (pela internet, sem custo) é a padrão; se ela falhar,
// o Piper gera a voz aqui mesmo. A transcrição (Whisper) roda sempre local.
const DEFAULT_VOICE = "pt-BR-AntonioNeural";
const PIPER_RELEASE = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2";
const VOICE = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/pt/pt_BR/faber/medium/pt_BR-faber-medium";
const VOICE_NAME = "Faber (pt-BR)";
const WHISPER_MODEL = "onnx-community/whisper-base_timestamped";
const WIN = process.platform === "win32";

/**
 * Segredos do painel que chegam pelo ambiente (o agente local herda o ambiente do servidor, com o .env.local):
 * a chave de acesso ao painel, a senha, o token do app desktop e as chaves dos apps das redes. O agente só
 * precisa da chave dele (guardada aqui antes de limpar); a IA, o npm e o render não precisam de nenhum.
 * Saem do ambiente deste processo logo no começo, então nenhum comando aberto daqui recebe essas variáveis.
 * Ficam as que os programas usam: HOME, PATH, proxy, tela (DISPLAY/WAYLAND), XDG_*, ANTHROPIC_API_KEY etc.
 */
const PANEL_SECRET = /^(VIRAL3D_(SENHA|TOKEN|DESKTOP_TOKEN)|CRON_SECRET|[A-Z0-9_]*_(APP|CLIENT)_SECRET)$/i;
/**
 * Chaves de API das IAs: só os CLIs das IAs (claude, codex) as recebem. O npm (scripts de instalação de pacotes
 * de terceiros), o render, a voz e a transcrição rodam sem elas.
 */
const AI_KEY = /^(ANTHROPIC_(API_KEY|AUTH_TOKEN)|OPENAI_API_KEY)$/i;
const AI_CLIS = new Set(["claude", "codex"]);
const PANEL_TOKEN = process.env.VIRAL3D_TOKEN;
for (const key of Object.keys(process.env)) if (PANEL_SECRET.test(key)) delete process.env[key];
// Modo local (subiu junto com o servidor): a chave de API que chega aqui é a reserva do servidor, do .env.local,
// e não do usuário. Com ela no ambiente, o Claude Code deixaria o login desta máquina e cobraria tudo da chave.
// Só passa para os CLIs com VIRAL3D_AGENT_USE_API_KEY=1; no agente de outro computador ("connect"/"run") fica
// como está, porque ali a chave do ambiente é a do próprio usuário.
if (process.argv[2] === "local" && process.env.VIRAL3D_AGENT_USE_API_KEY !== "1") {
  for (const key of Object.keys(process.env)) if (AI_KEY.test(key)) delete process.env[key];
}

const [cmd, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i++) {
  if (!rest[i].startsWith("--")) continue;
  const next = rest[i + 1];
  flags[rest[i].slice(2)] = next === undefined || next.startsWith("--") ? true : rest[++i];
}

const tty = process.stdout.isTTY;
const paint = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const c = { dim: paint("2"), ok: paint("32"), hot: paint("38;5;209"), err: paint("31") };

let toFile = false; // no modo serviço, a atividade também vai para o arquivo de log
function log(line) {
  const stamp = new Date().toLocaleTimeString();
  console.log(`${c.dim(stamp)} ${line}`);
  if (toFile) {
    try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${line.replace(/\x1b\[[0-9;]*m/g, "")}\n`); } catch {}
  }
}

function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG, "utf8")); } catch { return {}; }
}
function saveConfig(cfg) {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 });
}

const sh = (bin, args, opts = {}) => spawnSync(bin, args, { encoding: "utf8", shell: WIN, windowsHide: true, ...opts });
const works = (bin) => sh(bin, ["--version"], { stdio: "ignore" }).status === 0;

/**
 * Caminho completo de um programa: o serviço em segundo plano não herda o PATH do terminal.
 * Procurado aqui mesmo, pasta por pasta: no Windows o `where` imprime na página de código do console e
 * devolvia C:\Users\João trocado. No Windows valem só .exe, .cmd, .bat e .com (o npm também cria um
 * "claude" sem extensão, que é para o Git Bash).
 */
function whereIs(bin, PATH = process.env.PATH) {
  const exts = WIN ? (process.env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter((e) => /^\.(exe|cmd|bat|com)$/i.test(e)) : [""];
  for (const raw of String(PATH || "").split(path.delimiter)) {
    const dir = raw.trim().replace(/^"(.*)"$/, "$1");
    if (!dir || !path.isAbsolute(dir)) continue;
    for (const ext of exts) {
      const file = path.join(dir, bin + ext);
      try {
        if (!fs.statSync(file).isFile()) continue;
        if (!WIN) fs.accessSync(file, fs.constants.X_OK);
        return file;
      } catch {}
    }
  }
  return null;
}

/**
 * Como rodar um programa no Windows sem passar os argumentos pelo cmd.exe, que não sabe aspas: o JSON
 * Schema do Claude e caminhos com espaço (C:\Users\Maria Silva) chegavam desmontados. Um .exe roda direto.
 * Um atalho do npm ou do pnpm (claude.cmd, codex.cmd) roda o .js que ele chamaria, com este mesmo Node. Só um .cmd
 * desconhecido ainda passa pelo cmd.exe, com cada argumento protegido.
 */
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;
function winSpawnSpec(file, args) {
  if (/\.(exe|com)$/i.test(file)) return { file, args, verbatim: false };
  try {
    const target = /"%(?:dp0%|~dp0)\\([^"%]+)"\s*%\*/i.exec(fs.readFileSync(file, "utf8"))?.[1];
    if (target) {
      const full = path.join(path.dirname(file), target);
      if (/\.exe$/i.test(full) && fs.existsSync(full)) return { file: full, args, verbatim: false };
      if (/\.[cm]?js$/i.test(full) && fs.existsSync(full)) return { file: process.execPath, args: [full, ...args], verbatim: false };
    }
  } catch {}
  const quote = (a) => `"${String(a).replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`.replace(CMD_META, "^$1");
  const line = [file.replace(CMD_META, "^$1"), ...args.map(quote)].join(" ");
  return { file: process.env.ComSpec || "cmd.exe", args: ["/d", "/s", "/c", `"${line}"`], verbatim: true };
}

const installedEngines = () => ["claude", "codex"].filter(works);
const engineName = (e) => (e === "codex" ? "ChatGPT (Codex)" : "Claude Code");

function pickEngine(wanted) {
  const found = installedEngines();
  if (wanted && wanted !== true) {
    if (!found.includes(wanted)) throw new Error(`"${wanted}" não foi encontrado neste computador.`);
    return wanted;
  }
  if (!found.length) throw new Error("Instale e faça login no Claude Code (claude) ou no Codex (codex) antes de conectar.");
  return found[0];
}

async function api(cfg, route, body) {
  const res = await fetch(new URL(`/api/agent/${route}`, cfg.url), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${cfg.token}` },
    body: JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(json.error || `HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return json;
}

/** Comandos em execução (IA, npm, render). Quando o agente é encerrado, eles vão junto. */
const LIVE = new Set();

/** Manda um sinal para um comando e tudo o que ele abriu (a IA abre outros processos; o render abre um navegador). */
function killTree(child, signal = "SIGKILL") {
  if (!child?.pid) return; // mesmo com o líder já encerrado, o grupo pode ter sobrado (o navegador do render)
  try {
    if (WIN) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    else process.kill(-child.pid, signal); // cada comando é líder do próprio grupo (detached)
  } catch {
    try { child.kill(signal); } catch {}
  }
}

/**
 * Encerra um comando com calma: primeiro pede (SIGTERM), e só força (SIGKILL) se ele não sair.
 * O npm desfaz a instalação pela metade e o Remotion fecha o navegador dele; derrubados à força,
 * deixariam pastas vazias em node_modules e um navegador órfão. No Windows não há pedido: é sempre à força.
 */
const GRACE_MS = 3000;
function stopTree(child) {
  if (WIN) return killTree(child);
  killTree(child, "SIGTERM");
  const force = setTimeout(() => killTree(child, "SIGKILL"), GRACE_MS);
  force.unref();
  child.once("close", () => clearTimeout(force));
}

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (WIN || !LIVE.size) {
    for (const child of LIVE) killTree(child);
    process.exit(code);
  }
  for (const child of LIVE) killTree(child, "SIGTERM");
  const done = () => process.exit(code);
  const force = setTimeout(() => { for (const child of LIVE) killTree(child); done(); }, GRACE_MS);
  const poll = setInterval(() => { if (!LIVE.size) { clearTimeout(force); clearInterval(poll); done(); } }, 100);
}

/**
 * Encerrado pelo painel, pelo serviço ou por Ctrl+C: não deixa a IA, o npm nem o render rodando sozinhos
 * (cada comando roda no próprio grupo, então o Ctrl+C do terminal não chega até eles).
 * SIGHUP só quando há terminal: rodando com nohup, fechar o terminal não deve derrubar o agente.
 */
let handlersOn = false;
function stopOnSignals() {
  if (handlersOn) return;
  handlersOn = true;
  for (const sig of ["SIGINT", "SIGTERM", ...(process.stdin.isTTY ? ["SIGHUP"] : [])]) process.on(sig, () => shutdown(0));
}

/* ------------------------------------------------ andamento da tarefa (o que o painel mostra enquanto espera) */
// O agente faz uma tarefa por vez: o recado e a porcentagem são sempre da tarefa em andamento.
// tell("gravando a narração") troca o recado; tell("renderizando o vídeo", 40) manda também a porcentagem.
let tell = () => {};
// O painel avisou que a tarefa não existe mais (vídeo apagado, prazo esgotado): os comandos dela param.
let canceled = false;
const CANCELED = "tarefa cancelada no painel";
const WATCH_MS = 15000;

/**
 * Liga o andamento de uma tarefa. O recado novo vai na hora (são poucos por tarefa); a porcentagem, no máximo
 * a cada 3 segundos. De tempos em tempos pergunta ao painel se a tarefa ainda vale: sem isso, apagar um vídeo
 * no meio do render deixaria o computador trabalhando à toa por vários minutos.
 * Devolve a função que desliga tudo no fim da tarefa.
 */
function startProgress(cfg, job, watch) {
  let on = true, note = null, value = null, sentAt = 0, late = null;
  const post = (body) =>
    api(cfg, "progress", { id: job.id, ...body })
      .then((r) => {
        if (!on || !watch || !r?.gone || canceled) return;
        canceled = true;
        log(c.dim(`${job.skill}: o painel cancelou esta tarefa; parando`));
        for (const child of LIVE) stopTree(child);
      })
      .catch(() => {}); // painel antigo (sem a rota) ou fora do ar: o trabalho continua
  tell = (nextNote, nextValue) => {
    if (!on) return;
    const body = {};
    if (typeof nextNote === "string" && nextNote && nextNote !== note) body.note = note = nextNote;
    if (typeof nextValue === "number" && Number.isFinite(nextValue)) {
      const v = Math.max(0, Math.min(99, Math.round(nextValue))); // os 100% quem marca é o painel, ao salvar o resultado
      const wait = 3000 - (Date.now() - sentAt);
      if (v !== value && (body.note || wait <= 0)) body.progress = value = v;
      else if (v !== value) {
        // cedo demais para outro aviso: o último valor vai quando o intervalo fechar
        clearTimeout(late);
        late = setTimeout(() => tell(null, v), wait);
      }
    }
    if (!("note" in body) && !("progress" in body)) return;
    clearTimeout(late);
    sentAt = Date.now();
    post(body);
  };
  const timer = watch ? setInterval(() => post({}), WATCH_MS) : null;
  return () => {
    on = false;
    tell = () => {};
    clearTimeout(late);
    if (timer) clearInterval(timer);
  };
}

/** Roda um comando passando o texto pela entrada padrão e devolve o que ele imprimiu. `limitMs` troca o limite de tempo padrão. */
function run(cfg, bin, args, input, cwd, raw = false, extraEnv = {}, onData = null, limitMs = null) {
  stopOnSignals();
  if (canceled) return Promise.reject(new Error(CANCELED));
  let file = cfg.bins?.[bin] || bin;
  let argv = args;
  let verbatim = false;
  let shell = false;
  if (WIN && !raw) {
    // caminhos completos (o Node, a voz) já rodam direto; programas pelo nome são procurados no PATH
    const found = file !== bin && fs.existsSync(file) ? file : whereIs(bin, cfg.path || process.env.PATH);
    if (found) ({ file, args: argv, verbatim } = winSpawnSpec(found, args));
    else shell = true; // não achou: deixa o cmd procurar, como antes
  }
  const env = { ...process.env, PATH: cfg.path || process.env.PATH, ...extraEnv };
  if (!AI_CLIS.has(bin)) for (const key of Object.keys(env)) if (AI_KEY.test(key)) delete env[key];
  return new Promise((resolve, reject) => {
    const child = spawn(file, argv, {
      cwd,
      shell,
      windowsVerbatimArguments: verbatim,
      stdio: ["pipe", "pipe", "pipe"],
      env,
      detached: !WIN, // grupo próprio: dá para encerrar a árvore inteira de uma vez
      windowsHide: true,
    });
    LIVE.add(child);
    let out = "", err = "";
    const limit = limitMs ?? (extraEnv.VIRAL3D_LONG ? 80 * 60 * 1000 : JOB_TIMEOUT_MS); // render e postagem demoram mais
    const timer = setTimeout(() => { stopTree(child); reject(new Error("demorou além do limite")); }, limit);
    child.stdout.on("data", (d) => {
      out += d;
      if (onData) try { onData(String(d)); } catch {}
    });
    child.stderr.on("data", (d) => (err += d));
    child.stdin.on("error", () => {}); // o comando pode sair antes de ler a entrada
    child.on("error", (e) => { clearTimeout(timer); LIVE.delete(child); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      LIVE.delete(child);
      if (code === 0) return resolve(out);
      const e = new Error(explainFailure(out, err).trim().slice(0, 300) || `saiu com código ${code}`);
      e.output = out; // quem chamou pode precisar saber até onde a IA chegou
      e.stderr = err; // o render explica a falha numa linha "Error: ..." no meio do ruído do navegador
      reject(e);
    });
    child.stdin.end(input);
  });
}

/** Limite de uso da conta da IA: vira um aviso que o usuário entende. */
function friendly(why) {
  if (!/hit your .{0,30}limit|usage limit|rate.?limit|quota/i.test(why)) return why;
  const when = why.match(/resets?\s+(?:at\s+)?([^·(\n]+)/i)?.[1]?.trim();
  return `a conta da IA atingiu o limite de uso${when ? ` (volta ${when})` : ""}. Tente de novo depois ou troque de IA em Conectores → Computador.`;
}

/** Motivo de um comando ter falhado. O Claude Code devolve o motivo em JSON na saída mesmo quando sai com erro. */
function explainFailure(out, err) {
  try {
    const j = JSON.parse(out.trim());
    if (typeof j?.result === "string" && j.result.trim()) return friendly(j.result);
  } catch { /* não era JSON */ }
  // a linha útil costuma ser a do "Error:", não a pilha no fim
  const lines = (err || out).trim().split("\n");
  return friendly(lines.find((l) => /\b(Error|error):/.test(l)) ?? lines.slice(-3).join(" "));
}

/** Extrai o primeiro objeto JSON de um texto (o modelo às vezes embrulha em ```). */
function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("a resposta não veio em JSON");
  return JSON.parse(text.slice(start, end + 1));
}

/* ------------------------------------------------ IA de cada tarefa (modelo e esforço escolhidos no painel) */
// O painel manda em cada tarefa o programa (job.engine), o modelo (job.model: um apelido como "opus" ou o nome
// completo; vazio = o padrão do programa) e o esforço de raciocínio (job.effort). Viram argumentos de linha de
// comando, então só passa o que tem cara de nome de modelo.
const EFFORTS = { low: "baixo", medium: "médio", high: "alto", xhigh: "muito alto", max: "máximo" };
const modelOf = (job) => (typeof job.model === "string" && /^[\w.\-[\]]{1,60}$/.test(job.model) ? job.model : null);
const effortOf = (job) => (typeof job.effort === "string" && job.effort in EFFORTS ? job.effort : null);

/** Como a IA da tarefa aparece no registro: "Claude Code · sonnet · esforço médio". */
const aiLabel = (engine, job) => [engineName(engine), modelOf(job), effortOf(job) && engine !== "codex" ? `esforço ${EFFORTS[job.effort]}` : null].filter(Boolean).join(" · ");

/** Falha com um modelo escolhido à mão: diz qual foi e o que fazer, em vez de só repassar o erro do programa. */
function modelFailure(e, engine, job) {
  const model = modelOf(job);
  if (!model || canceled || !/model/i.test(String(e?.message))) return e;
  e.message = `o modelo "${model}" não funcionou no ${engineName(engine)} (${String(e.message).slice(0, 160)}). Confira se ele existe na sua conta ou escolha outra IA para este vídeo.`;
  return e;
}

/**
 * Modelo que respondeu de verdade, pelo relatório de uso do Claude Code (um item por modelo usado).
 * Pode haver mais de um: na pesquisa, o Claude Code resume as páginas com um modelo menor, que às vezes
 * escreve mais que o principal. Vale o modelo pedido, se ele aparece no relatório; senão, o que mais pesou
 * na conta (é o principal que carrega a conversa inteira).
 */
function modelUsed(res, asked) {
  const usage = res?.modelUsage;
  if (!usage || typeof usage !== "object") return null;
  const names = Object.keys(usage);
  if (names.length < 2) return names[0] ?? null;
  const want = String(asked ?? "").toLowerCase().replace(/\[.*$/, ""); // "opus[1m]" → "opus"
  const hit = want.length >= 3 ? names.find((n) => n.toLowerCase() === want) ?? names.find((n) => n.toLowerCase().includes(want)) : null;
  if (hit) return hit;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return names.sort((a, b) => num(usage[b]?.costUSD) - num(usage[a]?.costUSD) || num(usage[b]?.outputTokens) - num(usage[a]?.outputTokens))[0];
}

/** Limite de tempo da tarefa de texto: a direção de cena tem o seu (SCENES_TIMEOUT_MS); as outras, o padrão. */
const limitOf = (job) => (job.skill === "cenas" ? SCENES_TIMEOUT_MS : null);

// Cada tarefa roda numa pasta vazia e sem acesso a arquivos ou comandos:
// o modelo só pode pensar e, na pesquisa, buscar na web.
async function runClaude(cfg, job, cwd) {
  const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(job.schema)];
  const model = modelOf(job), effort = effortOf(job);
  if (model) args.push("--model", model);
  if (job.web) args.push("--allowedTools", "WebSearch", "WebFetch");
  args.push("--disallowedTools", "Bash", "Edit", "Write", "Read", "NotebookEdit");
  let out;
  try {
    out = await run(cfg, "claude", effort ? [...args, "--effort", effort] : args, job.prompt, cwd, false, {}, null, limitOf(job));
  } catch (e) {
    // Claude Code antigo (sem --effort) ou modelo que não aceita o ajuste: roda sem ele, no esforço padrão
    if (!effort || canceled || !/effort/i.test(String(e?.message))) throw modelFailure(e, "claude", job);
    log(c.dim("este Claude Code não aceitou o ajuste de esforço; rodando no padrão dele"));
    out = await run(cfg, "claude", args, job.prompt, cwd, false, {}, null, limitOf(job)).catch((e2) => { throw modelFailure(e2, "claude", job); });
  }
  const res = JSON.parse(out);
  if (res.is_error) throw modelFailure(new Error(friendly(String(res.result ?? "erro no Claude Code")).slice(0, 300)), "claude", job);
  job.model_used = modelUsed(res, model); // vai junto com o resultado: o painel mostra qual modelo respondeu
  if (res.structured_output && typeof res.structured_output === "object") return res.structured_output;
  return extractJson(String(res.result ?? ""));
}

async function runCodex(cfg, job, cwd) {
  const schemaFile = path.join(cwd, "schema.json");
  const outFile = path.join(cwd, "out.json");
  fs.writeFileSync(schemaFile, JSON.stringify(job.schema));
  const model = modelOf(job);
  const exec = ["exec", ...(model ? ["-m", model] : []), "--skip-git-repo-check", "--sandbox", "read-only", "--ephemeral", "--output-schema", schemaFile, "-o", outFile, "-"];
  try {
    await run(cfg, "codex", job.web ? ["--search", ...exec] : exec, job.prompt, cwd, false, {}, null, limitOf(job));
  } catch (e) {
    if (!job.web || canceled) throw modelFailure(e, "codex", job);
    await run(cfg, "codex", exec, job.prompt, cwd).catch((e2) => { throw modelFailure(e2, "codex", job); }); // versão sem a flag de busca
  }
  return extractJson(fs.readFileSync(outFile, "utf8"));
}

/* ------------------------------------------------ voz e legendas (locais) */
async function download(url, file, headers) {
  const res = await fetch(url, { headers, redirect: "follow" });
  if (!res.ok) throw new Error(`não consegui baixar ${path.basename(file)} (HTTP ${res.status})`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

/** Baixa o gerador de voz e a voz em português na primeira vez (cerca de 90 MB). */
async function ensurePiper() {
  const dir = path.join(DIR, "piper");
  const bin = path.join(dir, "piper", WIN ? "piper.exe" : "piper");
  const model = path.join(dir, "pt_BR-faber-medium.onnx");
  if (!fs.existsSync(bin)) {
    const arch = process.arch === "arm64" ? "aarch64" : process.arch === "arm" ? "armv7l" : "x86_64";
    const asset = WIN ? "piper_windows_amd64.zip" : process.platform === "darwin" ? `piper_macos_${process.arch === "arm64" ? "aarch64" : "x64"}.tar.gz` : `piper_linux_${arch}.tar.gz`;
    log(c.dim("baixando o gerador de voz (só na primeira vez)…"));
    const pkg = path.join(dir, asset);
    await download(`${PIPER_RELEASE}/${asset}`, pkg);
    if (sh("tar", ["-xf", pkg, "-C", dir], { shell: false }).status !== 0) throw new Error("não consegui extrair o gerador de voz");
    fs.rmSync(pkg, { force: true });
  }
  if (!fs.existsSync(model)) {
    log(c.dim("baixando a voz em português (só na primeira vez)…"));
    await download(`${VOICE}.onnx.json`, `${model}.json`);
    await download(`${VOICE}.onnx`, model);
  }
  return { bin, model };
}

const wavSeconds = (file) => {
  const b = fs.readFileSync(file);
  return Math.max(0, (b.length - 44) / (b.readUInt32LE(24) * b.readUInt16LE(22) * 2));
};

/** Voz neural (MP3). Precisa de internet; o serviço não é oficial e pode falhar. */
async function ttsNeural(cfg, text, file, voice, rate = "+0%", pitch = "+0Hz") {
  const dir = await ensureRuntime(cfg, ["msedge-tts"], "a voz neural");
  tell("gravando a narração");
  const script = path.join(dir, "edge.mjs");
  fs.writeFileSync(script, EDGE_SCRIPT);
  // o serviço às vezes corta a conexão no meio: tenta de novo antes de desistir
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      await run(cfg, process.execPath, [script, voice, file, rate, pitch], text, dir, true);
      last = null;
      break;
    } catch (e) {
      last = e;
      if (canceled) break;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  if (last) throw last;
  // MP3 a 96 kbps constante: a duração sai do tamanho do arquivo
  return (fs.statSync(file).size * 8) / 96000;
}

/**
 * Voz da ElevenLabs (MP3), com a conta da pessoa: a chave chega junto da tarefa e não é guardada aqui.
 * Sem reserva de propósito: se a ElevenLabs falhar, trocar por outra voz mudaria o vídeo sem a pessoa saber.
 */
async function ttsEleven(text, file, spec) {
  if (!spec.api_key || !/^[A-Za-z0-9]{8,40}$/.test(String(spec.voice || ""))) throw new Error("voz da ElevenLabs sem chave ou sem id");
  tell("gravando a narração na ElevenLabs");
  let last;
  for (let i = 0; i < 3; i++) {
    let res;
    try {
      res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${spec.voice}?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "xi-api-key": spec.api_key, "content-type": "application/json", accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: spec.model || "eleven_multilingual_v2" }),
        signal: AbortSignal.timeout(10 * 60_000),
      });
    } catch (e) {
      last = new Error(`não consegui falar com a ElevenLabs (${e.message})`);
      if (canceled) break;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
      continue;
    }
    if (res.ok) {
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      // MP3 a 128 kbps constante: a duração sai do tamanho do arquivo
      return (fs.statSync(file).size * 8) / 128000;
    }
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    if (/quota|credits/i.test(detail) || res.status === 402) throw new Error("a conta da ElevenLabs está sem créditos para esta narração");
    if (res.status === 401 || /invalid_api_key|authentication_error/i.test(detail)) throw new Error("a ElevenLabs recusou a chave (confira em Voz › ElevenLabs)");
    if (/missing_permissions/i.test(detail)) throw new Error("a chave da ElevenLabs não tem permissão de Text to Speech");
    if (res.status === 404) throw new Error("essa voz não existe mais na conta da ElevenLabs: escolha outra em Voz");
    last = new Error(`a ElevenLabs respondeu HTTP ${res.status}${detail ? `: ${detail.replace(/\s+/g, " ")}` : ""}`);
    if (res.status < 500 && res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
  }
  throw last;
}

/** Voz local de reserva (WAV). */
async function ttsLocal(cfg, text, file) {
  try {
    const { bin, model } = await ensurePiper();
    await run(cfg, bin, ["--model", model, "--output_file", file, "--sentence_silence", "0.3"], text, path.dirname(bin), true);
    return VOICE_NAME + " · local";
  } catch (e) {
    // no Mac, se o gerador não rodar, usa a voz em português do próprio sistema
    if (process.platform !== "darwin") throw e;
    const aiff = file.replace(/\.wav$/, ".aiff");
    await run(cfg, "say", ["-v", "Luciana", "-o", aiff], text, os.tmpdir(), true);
    await run(cfg, "afconvert", ["-f", "WAVE", "-d", "LEI16@22050", aiff, file], "", os.tmpdir(), true);
    fs.rmSync(aiff, { force: true });
    return "Luciana (macOS) · local";
  }
}

async function runTts(cfg, job, storage) {
  const text = job.prompt.replace(/\s*\n+\s*/g, " ").trim();
  if (!text) throw new Error("o roteiro está vazio");
  const dir = path.join(DIR, "media", job.video_id);
  fs.mkdirSync(dir, { recursive: true });
  const base = `narracao-${job.id.slice(0, 8)}`;
  // a voz é fixa e vem do painel; assim dá para trocar sem atualizar este programa
  const spec = job.schema || {};
  const wanted = spec.voice || DEFAULT_VOICE;

  let name, voice, seconds;
  if (spec.provider === "elevenlabs") {
    name = `${base}.mp3`;
    seconds = await ttsEleven(text, path.join(dir, name), spec);
    voice = `${spec.label || "ElevenLabs"} · ElevenLabs`;
  } else try {
    name = `${base}.mp3`;
    seconds = await ttsNeural(cfg, text, path.join(dir, name), wanted, spec.rate, spec.pitch);
    voice = spec.label || wanted;
  } catch (e) {
    if (canceled) throw e;
    log(c.dim(`voz neural indisponível (${String(e.message).slice(0, 80)}); usando a voz local`));
    tell("a voz neural não respondeu; gravando com a voz deste computador");
    name = `${base}.wav`;
    voice = await ttsLocal(cfg, text, path.join(dir, name));
    seconds = wavSeconds(path.join(dir, name));
  }

  tell("enviando a narração");
  const res = await fetch(`${storage.url}/${job.video_id}/${name}`, {
    method: "POST",
    headers: { apikey: storage.key, authorization: `Bearer ${storage.key}`, "content-type": name.endsWith(".mp3") ? "audio/mpeg" : "audio/wav" },
    body: fs.readFileSync(path.join(dir, name)),
  });
  if (!res.ok) throw new Error(`não consegui enviar o áudio (HTTP ${res.status})`);
  return { audio_path: `${job.video_id}/${name}`, duration_seconds: +seconds.toFixed(2), voice };
}

// roda em um processo separado: o Whisper vem de um pacote npm instalado sob demanda
const WHISPER_SCRIPT = `
import fs from "node:fs";
import { pipeline } from "@huggingface/transformers";

// devolve o áudio em mono (Float32) e a taxa de amostragem
async function readAudio(file) {
  const b = fs.readFileSync(file);
  if (file.toLowerCase().endsWith(".mp3")) {
    const { MPEGDecoder } = await import("mpg123-decoder");
    const dec = new MPEGDecoder();
    await dec.ready;
    const { channelData, sampleRate } = dec.decode(new Uint8Array(b));
    dec.free();
    return { pcm: channelData[0], rate: sampleRate };
  }
  let p = 12, rate = 22050, ch = 1, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString("ascii", p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === "fmt ") { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); }
    if (id === "data") { data = b.subarray(p + 8, Math.min(p + 8 + size, b.length)); break; }
    p += 8 + size + (size % 2);
  }
  if (!data) throw new Error("arquivo de áudio inválido");
  const n = Math.floor(data.length / 2 / ch);
  const pcm = new Float32Array(n);
  for (let i = 0; i < n; i++) pcm[i] = data.readInt16LE(i * 2 * ch) / 32768;
  return { pcm, rate };
}

// o Whisper espera 16 kHz
function to16k(pcm, rate) {
  const n = pcm.length;
  const out = new Float32Array(Math.floor((n * 16000) / rate));
  for (let i = 0; i < out.length; i++) {
    const x = (i * rate) / 16000, i0 = Math.floor(x), f = x - i0;
    out[i] = pcm[i0] * (1 - f) + (pcm[Math.min(i0 + 1, n - 1)] ?? 0) * f;
  }
  return out;
}

const [file, model] = process.argv.slice(2);
const { pcm, rate } = await readAudio(file);
const asr = await pipeline("automatic-speech-recognition", model, { dtype: "q8" });
const r = await asr(to16k(pcm, rate), { language: "portuguese", task: "transcribe", return_timestamps: "word", chunk_length_s: 30 });
const words = (r.chunks ?? []).map((c) => ({ start: +c.timestamp[0].toFixed(2), end: +(c.timestamp[1] ?? c.timestamp[0]).toFixed(2), text: c.text.trim() })).filter((w) => w.text);
process.stdout.write("\\n@@JSON@@" + JSON.stringify({ text: r.text.trim(), words }));
`;

// voz neural: lê o texto da entrada padrão e grava um MP3
const EDGE_SCRIPT = `
import fs from "node:fs";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
const [voice, out, rate = "+0%", pitch = "+0Hz"] = process.argv.slice(2);
let text = "";
for await (const chunk of process.stdin) text += chunk;
const tts = new MsEdgeTTS();
await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
const { audioStream } = tts.toStream(text.trim(), { rate, pitch });
const chunks = [];
audioStream.on("data", (d) => chunks.push(d));
await new Promise((res, rej) => { audioStream.on("end", res); audioStream.on("close", res); audioStream.on("error", rej); });
tts.close();
const audio = Buffer.concat(chunks);
if (audio.length < 2000) throw new Error("o serviço de voz não devolveu áudio");
fs.writeFileSync(out, audio);
process.exit(0);
`;


const RUNTIME_DIR = () => path.join(DIR, "runtime");
const pkgName = (p) => (p.lastIndexOf("@") > 0 ? p.slice(0, p.lastIndexOf("@")) : p);
/** Versão exata pedida ("react@19.3.1" → "19.3.1"); null quando o pedido não fixa a versão ("msedge-tts", "react@19"). */
const pinnedVersion = (p) => /@(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(p.slice(1))?.[1] ?? null;
/** Versão instalada de um pacote em <dir>/node_modules, ou null. */
function installedVersion(dir, name) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "node_modules", ...name.split("/"), "package.json"), "utf8")).version ?? null; } catch { return null; }
}
// pacotes fixados que já foram reinstalados nesta execução e continuaram em outra versão: não tenta a cada vídeo
const pinRetried = new Set();

/**
 * Pasta com os pacotes npm que o programa instala sob demanda (voz neural, Whisper, render).
 * Pacote pedido com versão exata ("three@0.187.0") precisa estar nessa versão: se o instalado for outro
 * (um runtime antigo, com "three" sem versão), reinstala uma vez, gravando a versão exata no package.json.
 */
async function ensureRuntime(cfg, packages, label) {
  const dir = RUNTIME_DIR();
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, "package.json"))) fs.writeFileSync(path.join(dir, "package.json"), '{"name":"viral3d-runtime","private":true,"type":"module"}');
  // Só conta como instalado o que o npm terminou: ele grava a dependência no package.json no fim da instalação.
  // Uma instalação interrompida deixa pastas vazias em node_modules, que não podem passar por pacote pronto.
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).dependencies ?? {}; } catch {}
  const folder = (p) => path.join(dir, "node_modules", ...pkgName(p).split("/"));
  const wrongVersion = (p) => {
    const want = pinnedVersion(p);
    return !!want && !pinRetried.has(p) && installedVersion(dir, pkgName(p)) !== want;
  };
  const missing = packages.filter((p) => !(pkgName(p) in saved && fs.existsSync(path.join(folder(p), "package.json"))) || wrongVersion(p));
  if (missing.length) {
    const fresh = missing.every((p) => !fs.existsSync(path.join(folder(p), "package.json")));
    const what = fresh ? `instalando ${label} (só na primeira vez; pode levar alguns minutos)` : `atualizando ${label} (pode levar alguns minutos)`;
    log(c.dim(`${what}… ${missing.join(" ")}`));
    tell(what);
    for (const p of missing) if (!fs.existsSync(path.join(folder(p), "package.json"))) fs.rmSync(folder(p), { recursive: true, force: true });
    // versão exata no package.json: uma instalação futura de outro pacote não troca a versão fixada
    const args = ["install", "--no-audit", "--no-fund", ...(missing.some(pinnedVersion) ? ["--save-exact"] : []), ...missing];
    const npmCli = process.env.VIRAL3D_NPM_CLI; // o app desktop traz o npm junto: não depende do Node do sistema
    if (npmCli) {
      // os scripts de instalação dos pacotes chamam "node": que seja o Node do app, não um antigo do sistema
      const shims = process.env.VIRAL3D_NODE_SHIMS;
      const PATH = shims ? [shims, cfg.path || process.env.PATH].filter(Boolean).join(path.delimiter) : undefined;
      await run(cfg, process.execPath, [npmCli, ...args], "", dir, true, PATH ? { PATH } : {});
    } else await run(cfg, "npm", args, "", dir);
    for (const p of missing.filter(wrongVersion)) {
      pinRetried.add(p);
      log(c.err(`${pkgName(p)} ficou na versão ${installedVersion(dir, pkgName(p)) ?? "?"} em vez de ${pinnedVersion(p)}; seguindo assim`));
    }
  }
  return dir;
}

async function runStt(cfg, job, storage) {
  const rel = job.prompt.trim();
  if (!/^[0-9a-f-]{36}\/[\w.-]+$/.test(rel)) throw new Error("a narração ainda não foi gravada");
  const file = path.join(DIR, "media", ...rel.split("/"));
  // gravado em outro computador? baixa o áudio
  if (!fs.existsSync(file)) await download(`${storage.url}/${rel}`, file, { apikey: storage.key, authorization: `Bearer ${storage.key}` });
  const dir = await ensureRuntime(cfg, ["@huggingface/transformers", "mpg123-decoder"], "o Whisper");
  // o modelo do Whisper (uns 80 MB) é baixado na primeira vez e fica guardado junto do pacote
  const cached = fs.existsSync(path.join(dir, "node_modules", "@huggingface", "transformers", ".cache", ...WHISPER_MODEL.split("/")));
  tell(cached ? "ouvindo a narração (Whisper)" : "baixando o Whisper (só na primeira vez) e ouvindo a narração");
  const script = path.join(dir, "whisper.mjs");
  fs.writeFileSync(script, WHISPER_SCRIPT);
  const out = await run(cfg, process.execPath, [script, file, WHISPER_MODEL], "", dir, true);
  const mark = out.lastIndexOf("@@JSON@@");
  if (mark < 0) throw new Error("o Whisper não devolveu as legendas");
  return JSON.parse(out.slice(mark + 8));
}

/* ------------------------------------------------ vídeo (Remotion · renderizador v2) */
// O renderizador vem do painel: /agent-render/manifest.json lista os arquivos (baixados para <runtime>/renderer)
// e os pacotes npm, com versão exata. Esta lista é a reserva, para um manifest sem pacotes válidos.
const RENDER_PACKAGES = [
  "remotion@4.0.547", "@remotion/renderer@4.0.547", "@remotion/bundler@4.0.547", "@remotion/three@4.0.547",
  "react@19.3.1", "react-dom@19.3.1", "three@0.187.0", "@react-three/fiber@9.8.2",
];
// pacote npm com versão exata: vira argumento do npm, então só passa o que tem essa cara
const PINNED_PACKAGE = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*@\d+\.\d+\.\d+(-[\w.]+)?$/i;
// limites do que o painel pode mandar como renderizador (hoje são uns 40 arquivos e 2 MB)
const RENDERER_MAX_FILES = 400;
const RENDERER_MAX_FILE = 16 * 1024 * 1024;
const RENDERER_MAX_TOTAL = 64 * 1024 * 1024;

/**
 * Caminho de um arquivo do manifest dentro de <runtime>/renderer, ou null se ele tentar sair de lá: caminho
 * absoluto, "..", barra invertida, ":" (unidade do Windows), caracteres de controle, nomes ocultos, e as pastas
 * que o agente guarda (public, com a narração, e node_modules, com o cache do webpack).
 */
function rendererPath(rdir, rel) {
  if (typeof rel !== "string" || !rel || rel.length > 200) return null;
  if (/[\\:*?"<>|\u0000-\u001f]/.test(rel) || rel.startsWith("/") || path.posix.isAbsolute(rel) || path.win32.isAbsolute(rel)) return null;
  const parts = rel.split("/");
  if (parts.some((p) => !p || p.startsWith(".")) || parts[0] === "public" || parts[0] === "node_modules") return null;
  const root = path.resolve(rdir);
  const full = path.resolve(root, ...parts);
  return full.startsWith(root + path.sep) ? full : null;
}

/**
 * Lê o manifest do renderizador no painel e confere tudo o que veio nele antes de gravar qualquer coisa.
 * Devolve { manifest, packages, stamp, fresh }: `fresh` = a cópia em <runtime>/renderer já é essa versão.
 */
async function rendererManifest(cfg, rdir) {
  const res = await fetch(new URL("/agent-render/manifest.json", cfg.url)).catch(() => null);
  if (!res?.ok) throw new Error(`não consegui baixar o renderizador do painel (manifest.json${res ? `, HTTP ${res.status}` : ""})`);
  const m = await res.json().catch(() => null);
  const files = m?.files;
  if (!m || typeof m !== "object" || !Number.isFinite(m.version) || typeof m.hash !== "string" || !/^[\w-]{1,64}$/.test(m.hash)
    || !Array.isArray(files) || !files.length || files.length > RENDERER_MAX_FILES || !files.includes("run.mjs") || new Set(files).size !== files.length) {
    throw new Error("o manifest do renderizador veio inválido do painel: atualize o Viral3D");
  }
  const bad = files.find((f) => !rendererPath(rdir, f));
  if (bad !== undefined) throw new Error(`o painel mandou um renderizador com um caminho de arquivo inválido (${JSON.stringify(String(bad).slice(0, 60))}); nada foi gravado`);
  const listed = Array.isArray(m.packages) && m.packages.length && m.packages.length <= 30 && m.packages.every((p) => typeof p === "string" && PINNED_PACKAGE.test(p));
  if (!listed) log(c.err("o manifest do renderizador não trouxe pacotes válidos; usando a lista deste programa"));
  const stamp = JSON.stringify({ version: m.version, hash: m.hash });
  let current = null;
  try { current = fs.readFileSync(path.join(rdir, ".manifest"), "utf8").trim(); } catch {}
  const fresh = current === stamp && files.every((f) => fs.existsSync(rendererPath(rdir, f)));
  return { manifest: m, packages: listed ? m.packages : RENDER_PACKAGES, stamp, fresh };
}

/** Corpo da resposta, parando assim que passa de `cap` bytes (o Content-Length pode faltar: o limite vale do mesmo jeito). */
async function readCapped(res, cap, rel) {
  const tooBig = () => new Error(`o arquivo ${rel} do renderizador é grande demais`);
  if (Number(res.headers.get("content-length")) > cap) throw tooBig();
  const reader = res.body?.getReader?.();
  if (!reader) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > cap) throw tooBig();
    return buf;
  }
  const parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > cap) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    parts.push(value);
  }
  return Buffer.concat(parts, n);
}

/** Baixa todos os arquivos do manifest para a memória: { got: [[rel, buf]], total, intact }. Nada é gravado aqui. */
async function fetchRenderer(cfg, m) {
  const got = [];
  let total = 0;
  for (const rel of m.files) {
    const res = await fetch(new URL(`/agent-render/${rel.split("/").map(encodeURIComponent).join("/")}`, cfg.url)).catch(() => null);
    if (!res?.ok) throw new Error(`não consegui baixar o renderizador (${rel}${res ? `, HTTP ${res.status}` : ""})`);
    if (total >= RENDERER_MAX_TOTAL) throw new Error("o renderizador mandado pelo painel é grande demais");
    const buf = await readCapped(res, Math.min(RENDERER_MAX_FILE, RENDERER_MAX_TOTAL - total), rel);
    total += buf.length;
    got.push([rel, buf]);
  }
  // o mesmo resumo de scripts/render-preview.mjs: nome e conteúdo de cada arquivo, na ordem do manifest
  const h = crypto.createHash("sha1");
  for (const [rel, buf] of got) { h.update(rel); h.update(buf); }
  return { got, total, intact: h.digest("hex").slice(0, 16) === m.hash };
}

/**
 * Baixa todos os arquivos do manifest e só então troca a pasta <runtime>/renderer: some tudo o que havia, menos
 * public/ (a narração) e node_modules/ (o cache do webpack, que deixa o próximo empacotamento rápido).
 * Se o conjunto não bate com o resumo do manifest (o painel mudou no meio do download), lê o manifest e baixa
 * de novo uma vez; se ainda não bater, falha sem tocar na pasta: nunca renderiza com arquivos de duas versões.
 * Devolve o manifest que valeu (o do painel agora).
 */
async function downloadRenderer(cfg, rdir, info) {
  let { manifest: m, stamp } = info;
  let r = await fetchRenderer(cfg, m);
  if (!r.intact) {
    log(c.err("os arquivos do renderizador não bateram com o resumo do manifest (o painel mudou no meio?); baixando de novo"));
    ({ manifest: m, stamp } = await rendererManifest(cfg, rdir));
    r = await fetchRenderer(cfg, m);
    if (!r.intact) throw new Error("o renderizador mudou no painel durante o download; tente de novo");
  }

  fs.mkdirSync(rdir, { recursive: true });
  for (const name of fs.readdirSync(rdir)) if (name !== "public" && name !== "node_modules") fs.rmSync(path.join(rdir, name), { recursive: true, force: true });
  for (const [rel, buf] of r.got) {
    const file = rendererPath(rdir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
  }
  fs.mkdirSync(path.join(rdir, "public"), { recursive: true });
  fs.writeFileSync(path.join(rdir, ".manifest"), stamp);
  log(c.dim(`renderizador versão ${m.version} baixado (${r.got.length} arquivos, ${(r.total / 1024 / 1024).toFixed(1)} MB)`));
  return m;
}

// Modos de vídeo (WebGL) que o navegador do render aceita. VIRAL3D_GL (ou --gl no connect) força um deles.
const GL_MODES = ["angle", "angle-egl", "egl", "swangle", "swiftshader", "vulkan"];

/**
 * Modo de vídeo fixado por quem sabe qual funciona na própria máquina (VIRAL3D_GL ou --gl), ou null.
 * Sem ele, o próprio renderizador testa os modos da plataforma e guarda o que funcionou em <runtime>/gl.json.
 */
function forcedGl(cfg) {
  const forced = String(process.env.VIRAL3D_GL || cfg.gl || "").trim().toLowerCase();
  if (GL_MODES.includes(forced)) {
    log(c.dim(`modo de vídeo fixado em "${forced}"`));
    return forced;
  }
  if (forced) log(c.err(`VIRAL3D_GL="${forced}" não é um modo conhecido (use ${GL_MODES.join(", ")}); seguindo no automático`));
  return null;
}

/**
 * Quantas abas desenham o vídeo ao mesmo tempo. Cada uma leva algumas centenas de MB: com pouca memória livre,
 * uma só (esta máquina pode travar); com bastante, até 4. No Linux vale o MemAvailable, que conta o cache que o
 * sistema devolve na hora (o os.freemem() não conta). No macOS o os.freemem() conta só páginas zeradas e quase
 * sempre é pequeno: lá vale uma fração da memória total.
 */
function renderConcurrency() {
  let free = os.freemem();
  if (process.platform === "linux") {
    try {
      const kb = Number(/^MemAvailable:\s+(\d+)\s*kB/m.exec(fs.readFileSync("/proc/meminfo", "utf8"))?.[1]);
      if (kb > 0) free = Math.max(free, kb * 1024);
    } catch {}
  } else if (process.platform === "darwin") free = Math.max(free, os.totalmem() * 0.35);
  const gb = free / 1024 ** 3;
  const byMemory = gb < 2.5 ? 1 : gb < 5 ? 2 : gb < 8 ? 3 : 4;
  return Math.max(1, Math.min(byMemory, os.cpus().length || 1));
}

/** Envia um arquivo para o armazenamento do painel. */
async function upload(storage, rel, file, type) {
  const res = await fetch(`${storage.url}/${rel}`, {
    method: "POST",
    headers: { apikey: storage.key, authorization: `Bearer ${storage.key}`, "content-type": type },
    body: fs.readFileSync(file),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/**
 * Renderiza o vídeo. O painel manda em job.schema: { style, format, topic, graph, audio_path, words, duration, music_mood? },
 * com `graph` já normalizado no formato v2 (scenes[].title/objects/stage...). O renderizador roda num processo
 * próprio (node renderer/run.mjs, na pasta do runtime) e só lê esses dados: nada do grafo é executado.
 */
async function runRender(cfg, job, storage, cwd) {
  const spec = job.schema || {};
  if (!spec.audio_path) throw new Error("a narração ainda não foi gravada");
  const scenes = spec.graph?.scenes;
  if (!Array.isArray(scenes) || !scenes.length) throw new Error("as cenas ainda não foram dirigidas: rode a Direção de cena antes da animação");
  // cenas da versão anterior (headline, elements): o renderizador novo não sabe desenhar
  const v2 = (s) => s && typeof s === "object" && !("headline" in s) && !("elements" in s) && typeof s.title === "string" && Array.isArray(s.objects);
  if (!scenes.every(v2)) throw new Error("as cenas foram feitas no motor antigo: refaça a Direção de cena");
  const duration = Number(spec.duration);
  if (!(duration > 0)) throw new Error("a duração da narração não veio do painel: grave a narração de novo");

  // 1. renderizador: arquivos e pacotes da versão que o painel manda (baixados só quando mudam)
  tell("preparando o renderizador");
  const dir = RUNTIME_DIR();
  const rdir = path.join(dir, "renderer");
  const manifest = await rendererManifest(cfg, rdir);
  await ensureRuntime(cfg, manifest.packages, "o renderizador de vídeo");
  if (manifest.fresh) log(c.dim(`renderizador em dia (versão ${manifest.manifest.version})`));
  else {
    tell("baixando o renderizador");
    await downloadRenderer(cfg, rdir, manifest);
  }

  // 2. narração, em renderer/public (o run.mjs procura lá pelo nome)
  tell("baixando a narração");
  const ext = /^\.(mp3|wav)$/i.test(path.extname(spec.audio_path)) ? path.extname(spec.audio_path).toLowerCase() : ".mp3";
  const audio = `narracao${ext}`;
  await download(`${storage.url}/${spec.audio_path}`, path.join(rdir, "public", audio), { apikey: storage.key, authorization: `Bearer ${storage.key}` });

  // 3. render, com a capa (um quadro do começo, com o título) feita no mesmo navegador logo depois do vídeo
  const props = path.join(cwd, "props.json");
  const out = path.join(cwd, "video.mp4");
  const poster = path.join(cwd, "poster.jpg");
  const fps = 30;
  fs.writeFileSync(props, JSON.stringify({
    style: spec.style, format: spec.format ?? "explicativo", topic: spec.topic ?? "", graph: spec.graph, words: Array.isArray(spec.words) ? spec.words : [],
    audio, durationInFrames: Math.ceil((duration + 0.4) * fps), fps, mood: typeof spec.music_mood === "string" ? spec.music_mood.slice(0, 300) : "",
  }));
  const env = { RENDER_CONCURRENCY: String(renderConcurrency()), VIRAL3D_LONG: "1" };
  const gl = forcedGl(cfg);
  if (gl) env.RENDER_GL = gl;
  log(c.dim(`renderizando ${duration.toFixed(0)}s de vídeo (${env.RENDER_CONCURRENCY} ${env.RENDER_CONCURRENCY === "1" ? "aba" : "abas"})… pode levar alguns minutos`));
  // o run.mjs avisa uma coisa por linha: @@STAGE@@<etapa>, @@PROGRESS@@<0 a 100>, @@POSTER@@ (capa gravada), @@DONE@@
  let stage = null, pending = "", posterOk = false;
  const onData = (text) => {
    pending += text;
    const lines = pending.split("\n");
    pending = lines.pop();
    for (const line of lines.map((l) => l.trim())) {
      if (line.startsWith("@@STAGE@@")) {
        const t = line.slice(9).trim();
        if (t) tell((stage = t[0].toLowerCase() + t.slice(1))); // o painel escreve os recados em minúscula
      } else if (line.startsWith("@@PROGRESS@@")) {
        const n = Number(line.slice(12));
        if (Number.isFinite(n)) tell(stage ?? "renderizando o vídeo", n);
      } else if (line === "@@POSTER@@") posterOk = true;
    }
  };
  try {
    await run(cfg, process.execPath, [path.join("renderer", "run.mjs"), props, out, "--poster", poster], "", dir, true, env, onData);
  } catch (e) {
    // o motivo vem numa linha "Error: ..." em português; o resto do stderr é ruído do navegador
    const why = String(e?.stderr ?? "").split("\n").map((l) => l.trim()).reverse().find((l) => l.startsWith("Error: "));
    if (why && !canceled) e.message = why.slice(7).trim() || e.message;
    throw e;
  }
  if (!fs.existsSync(out) || fs.statSync(out).size < 1000) throw new Error("o renderizador terminou sem gravar o vídeo");

  // 4. envia o vídeo e, se saiu, a capa (sem capa o vídeo vale do mesmo jeito)
  tell("enviando o vídeo", 99);
  const id8 = job.id.slice(0, 8);
  const video_path = `${job.video_id}/video-${id8}.mp4`;
  await upload(storage, video_path, out, "video/mp4").catch((e) => { throw new Error(`não consegui enviar o vídeo (${e.message})`); });
  let poster_path = null;
  if (posterOk && fs.existsSync(poster) && fs.statSync(poster).size > 1000) {
    try {
      await upload(storage, `${job.video_id}/poster-${id8}.jpg`, poster, "image/jpeg");
      poster_path = `${job.video_id}/poster-${id8}.jpg`;
    } catch (e) {
      log(c.dim(`a capa não foi enviada (${e.message}); o vídeo segue sem ela`));
    }
  } else log(c.dim("o vídeo saiu sem capa"));
  return { video_path, duration_seconds: +duration.toFixed(2), scenes: scenes.length, ...(poster_path ? { poster_path } : {}) };
}

/* ------------------------------------------------ navegador local (postagem pela IA) */
// Um Chromium com perfil próprio em ~/.viral3d/navegador: você entra nas redes uma vez e o login fica salvo.
// Para postar, o Claude Code (ou o Codex) controla esse navegador pelo Playwright MCP, lendo a tela como uma pessoa.
const CDP_PORT = Number(process.env.VIRAL3D_CDP_PORT || 9333);
const CDP = `http://127.0.0.1:${CDP_PORT}`;
const PLAYWRIGHT_MCP = "@playwright/mcp@0.0.86";
const LOGIN_PAGES = ["https://www.instagram.com/accounts/login/", "https://www.tiktok.com/login", "https://studio.youtube.com/", "https://www.facebook.com/"];

const browserUp = () => fetch(`${CDP}/json/version`).then((r) => r.ok).catch(() => false);

/** Chrome/Chromium/Edge já instalado; se não houver, baixa o Chromium do Playwright (uma vez). */
/** Navegador em snap (Ubuntu): o confinamento não deixa ele usar o perfil do Viral3D, que fica numa pasta oculta. */
function isSnap(exe) {
  try {
    const real = fs.realpathSync(exe);
    if (real.startsWith("/snap/") || real === "/usr/bin/snap") return true;
    // o /usr/bin/chromium-browser do Ubuntu é um script que chama /snap/bin/chromium
    return fs.statSync(real).size < 64 * 1024 && fs.readFileSync(real, "latin1").includes("/snap/");
  } catch {
    return false;
  }
}

async function browserPath(cfg) {
  const names = WIN ? ["chrome", "msedge"] : process.platform === "darwin" ? [] : ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge"];
  for (const n of names) {
    const p = whereIs(n, cfg.path || process.env.PATH);
    if (p && !isSnap(p)) return p;
  }
  const mac = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"];
  const win = [`${process.env["ProgramFiles"]}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env["ProgramFiles(x86)"]}\\Microsoft\\Edge\\Application\\msedge.exe`];
  for (const p of [...mac, ...(WIN ? win : [])]) if (fs.existsSync(p)) return p;
  const dir = await ensureRuntime(cfg, ["playwright@1.65.2"], "o navegador");
  const exe = (await run(cfg, process.execPath, ["-e", "import('playwright').then(p=>console.log(p.chromium.executablePath()))"], "", dir, true)).trim();
  if (!fs.existsSync(exe)) {
    log(c.dim("baixando o Chromium (só na primeira vez)…"));
    await run(cfg, process.execPath, [path.join(dir, "node_modules", "playwright", "cli.js"), "install", "chromium"], "", dir, true, { VIRAL3D_LONG: "1" });
  }
  return exe;
}

/** Abre (ou reaproveita) o navegador visível com a porta de controle ligada. */
async function ensureBrowser(cfg, urls = []) {
  if (await browserUp()) {
    for (const u of urls) await fetch(`${CDP}/json/new?${encodeURI(u)}`, { method: "PUT" }).catch(() => {});
    return;
  }
  const exe = await browserPath(cfg);
  const profile = path.join(DIR, "navegador");
  fs.mkdirSync(profile, { recursive: true });
  // o navegador vive além do agente e abre outros programas (links, apps): não leva as variáveis internas do
  // Viral3D, como ELECTRON_RUN_AS_NODE (faria apps feitos em Electron abrirem como Node) e as chaves locais
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(VIRAL3D_|ELECTRON_RUN_AS_NODE$|NODE_OPTIONS$|PORT$|HOSTNAME$|NODE_ENV$)/i.test(key)) delete env[key];
  const child = spawn(exe, [`--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", ...urls], { detached: true, stdio: "ignore", env });
  child.unref();
  for (let i = 0; i < 40 && !(await browserUp()); i++) await new Promise((r) => setTimeout(r, 500));
  if (!(await browserUp())) throw new Error("o navegador não abriu (há tela neste computador?)");
}

const POST_STEPS = {
  instagram: "Instagram (Reels): abra https://www.instagram.com/ , clique em Criar (+) → Postagem, envie o arquivo, mantenha o corte original 9:16 (ícone de corte → Original), Avançar, Avançar, cole a legenda e clique em Compartilhar. Espere a confirmação \"Seu reel foi compartilhado\".",
  facebook: "Facebook (Reels): abra https://www.facebook.com/reels/create , envie o arquivo, Avançar, cole a legenda e Publicar.",
  tiktok: "TikTok: abra https://www.tiktok.com/tiktokstudio/upload , envie o arquivo e espere o upload terminar. Feche os avisos (\"Entendi\"; na pergunta sobre ativar verificações automáticas de conteúdo, \"Cancelar\"). O campo Descrição vem preenchido com o nome do arquivo: apague e digite a legenda. Clique em Publicar. A lista de publicações fica em https://www.tiktok.com/tiktokstudio/content .",
  youtube: "YouTube Shorts: abra https://studio.youtube.com/ , Criar → Enviar vídeos, envie o arquivo, título = o título dado, descrição = a legenda, marque \"Não, não é conteúdo para crianças\", Avançar até Visibilidade, escolha Público e clique em Publicar. Pegue o link do vídeo mostrado no fim.",
};

/**
 * A IA parou no meio de uma postagem: ela pode ter publicado antes de cair.
 * Só não avisa quando dá para saber que nem começou (o Claude Code informa tempo de uso zero).
 */
function midway(e) {
  let started = true;
  try { started = Number(JSON.parse(e.output).duration_api_ms ?? 1) > 0; } catch { /* sem como saber */ }
  if (started) e.message = `${e.message} · A IA parou no meio: confira no perfil se o vídeo chegou a ser publicado.`;
  return e;
}

async function runPost(cfg, job, engine, storage, cwd) {
  const p = job.schema || {};
  const targets = (p.targets || []).filter((t) => POST_STEPS[t]);
  if (!targets.length) throw new Error("nenhuma rede para postar");
  // o vídeo vai para a pasta da tarefa: é a única pasta que o navegador pode ler
  // o nome do arquivo sai do título: as redes usam esse nome como descrição quando a legenda não entra
  const ext = path.extname(p.media_path) || ".mp4";
  const slug = String(p.title || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const name = (slug || path.basename(p.media_path, ext)) + ext;
  const file = path.join(cwd, name);
  const local = path.join(DIR, "media", ...String(p.media_path).split("/"));
  if (fs.existsSync(local)) fs.copyFileSync(local, file);
  else await download(`${storage.url}/${p.media_path}`, file, { authorization: `Bearer ${storage.key}` });
  await ensureBrowser(cfg);

  const resultSchema = {
    type: "object",
    properties: Object.fromEntries(targets.map((t) => [t, { type: "object", properties: { ok: { type: "boolean" }, url: { type: "string" }, error: { type: "string" }, note: { type: "string" } }, required: ["ok"] }])),
    required: targets,
  };
  const prompt = `Você controla um navegador já aberto neste computador, com as contas do usuário logadas. Publique o vídeo abaixo nas redes pedidas, uma de cada vez, e não faça mais nada.

Arquivo do vídeo (para o envio de arquivo): ${file}
Título: ${p.title || "(use a primeira linha da legenda)"}
Legenda (exatamente este texto):
"""
${p.caption || ""}
"""

Redes e passo a passo:
${targets.map((t) => `- ${POST_STEPS[t]}`).join("\n")}
${p.retry ? `
ATENÇÃO, esta é uma nova tentativa: a anterior pode ter publicado antes de falhar. Em cada rede, ANTES de enviar qualquer coisa, abra a lista de publicações da conta e procure este vídeo publicado nas últimas 24 horas (mesma legenda, ou descrição igual a "${path.basename(name, ext)}" ou a "${path.basename(p.media_path, ext)}"). Se já estiver lá, NÃO envie de novo: corrija a legenda dele se estiver errada e responda ok=true com a url dele.
` : ""}
Regras:
- Use uma aba nova para cada rede. Leia a tela antes de clicar; os botões podem ter mudado de lugar, procure pelo texto.
- Feche primeiro os avisos, tutoriais e janelas que cobrem a tela (Entendi, Agora não, Cancelar, Fechar): com eles abertos os cliques não chegam nos campos.
- Para enviar o arquivo, clique no botão de selecionar arquivo e use a ferramenta de envio de arquivo com o caminho acima.
- A legenda tem de ser DIGITADA de verdade: clique dentro do campo, apague o que estiver lá (Control+A e Backspace) e digite com a ferramenta de digitação do navegador, tecla a tecla (browser_type com slowly=true). Nunca preencha campos por JavaScript nem simule o evento de colar: o site mostra o texto na tela e publica sem ele.
- Antes de publicar, leia o campo e confira que a legenda é a pedida. Se não conseguir colocar a legenda, NÃO publique: ok=false e error="não consegui colocar a legenda".
- Depois de publicar, abra a lista de publicações da conta e confira que o vídeo está lá com a legenda certa. Se a legenda ficou diferente, corrija editando a publicação; se não der para corrigir, responda ok=true com a url e explique em note o que ficou errado.
- Se a conta não estiver logada, pedir verificação, captcha ou senha, NÃO tente entrar: marque aquela rede com ok=false e error="faça login no navegador do Viral3D".
- Nunca mude configurações da conta, não curta, não siga, não comente, não feche abas que você não abriu.
- No fim responda só com o JSON pedido: para cada rede, ok=true e a url do post quando conseguir, ou ok=false e o motivo em português.`;

  const mcp = { mcpServers: { browser: { command: WIN ? "npx.cmd" : "npx", args: ["-y", PLAYWRIGHT_MCP, "--cdp-endpoint", CDP] } } };
  log(c.dim(`postando pelo navegador: ${targets.join(", ")}`));
  if (engine === "codex") {
    const schemaFile = path.join(cwd, "schema.json");
    const outFile = path.join(cwd, "out.json");
    fs.writeFileSync(schemaFile, JSON.stringify(resultSchema));
    await run(cfg, "codex", [
      "exec", "--skip-git-repo-check", "--ephemeral",
      "-c", `mcp_servers.browser.command=${JSON.stringify(mcp.mcpServers.browser.command)}`,
      "-c", `mcp_servers.browser.args=${JSON.stringify(mcp.mcpServers.browser.args)}`,
      "--output-schema", schemaFile, "-o", outFile, "-",
    ], prompt, cwd, false, { VIRAL3D_LONG: "1" }).catch((e) => { throw midway(e); });
    return { results: extractJson(fs.readFileSync(outFile, "utf8")) };
  }
  const mcpFile = path.join(cwd, "mcp.json");
  fs.writeFileSync(mcpFile, JSON.stringify(mcp));
  const args = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(resultSchema), "--mcp-config", mcpFile, "--strict-mcp-config",
    "--allowedTools", "mcp__browser", "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "WebFetch", "WebSearch"];
  const res = JSON.parse(await run(cfg, "claude", args, prompt, cwd, false, { VIRAL3D_LONG: "1" }).catch((e) => { throw midway(e); }));
  if (res.is_error) throw midway(Object.assign(new Error(friendly(String(res.result ?? "erro no Claude Code")).slice(0, 300)), { output: JSON.stringify(res) }));
  return { results: res.structured_output && typeof res.structured_output === "object" ? res.structured_output : extractJson(String(res.result ?? "")) };
}

/**
 * Roda uma tarefa. `current` é a IA em uso no painel e `engines` as instaladas aqui.
 * A IA de cada tarefa vem do painel dentro dela (job.engine): pode ser diferente por vídeo e não troca a do painel.
 */
async function handle(cfg, job, current, storage, engines = []) {
  // defesa: versões antigas do painel mandavam "$schema", que o Claude Code recusa
  if (job.schema && typeof job.schema === "object") delete job.schema.$schema;
  const kind = job.kind || "llm";
  const engine = engines.includes(job.engine) ? job.engine : current;
  const tool = kind === "tts" ? "voz" : kind === "stt" ? "Whisper local" : kind === "render" ? "animação" : kind === "post" ? `navegador · ${engineName(engine)}` : kind === "browser" ? "navegador" : aiLabel(engine, job);
  log(`${c.hot("▶")} ${job.skill} ${c.dim(`(${tool})`)}`);
  // o render grava o vídeo na pasta da tarefa: fica no disco (pasta do runtime), porque em vários Linux o /tmp é memória RAM
  const base = kind === "render" ? path.join(RUNTIME_DIR(), "tmp") : os.tmpdir();
  fs.mkdirSync(base, { recursive: true });
  const cwd = fs.mkdtempSync(path.join(base, kind === "render" ? "job-" : "viral3d-"));
  canceled = false;
  // postagem e login no navegador não têm andamento e nunca são interrompidos pela metade daqui
  const stop = startProgress(cfg, job, kind !== "post" && kind !== "browser");
  try {
    const output =
      kind === "tts" ? await runTts(cfg, job, storage)
      : kind === "stt" ? await runStt(cfg, job, storage)
      : kind === "render" ? await runRender(cfg, job, storage, cwd)
      : kind === "post" ? await runPost(cfg, job, engine, storage, cwd)
      : kind === "browser" ? (await ensureBrowser(cfg, LOGIN_PAGES), { ok: true })
      : engine === "codex" ? await runCodex(cfg, job, cwd)
      : await runClaude(cfg, job, cwd);
    stop(); // antes de entregar: depois disso o painel já não considera a tarefa "rodando"
    await api(cfg, "complete", { id: job.id, skill: job.skill, output, ...(job.model_used ? { model_used: job.model_used } : {}) });
    log(`${c.ok("✓")} ${job.skill} concluída${job.model_used ? c.dim(` (modelo ${job.model_used})`) : ""}`);
  } catch (e) {
    stop();
    // o programa da IA sumiu do computador (desinstalado, ou o PATH mudou): diz isso em vez de "spawn ENOENT"
    const missing = kind === "llm" && e?.code === "ENOENT";
    const why = canceled ? CANCELED : missing ? `o ${engineName(engine)} não foi encontrado neste computador: instale, faça login e reinicie o Viral3D` : e.message;
    log(`${c.err("✕")} ${job.skill}: ${why}`);
    await api(cfg, "complete", { id: job.id, skill: job.skill, error: why }).catch(() => {});
  } finally {
    stop();
    canceled = false;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

const clientName = () => `${os.hostname()} · ${os.platform()}`;

/**
 * Atualização automática: baixa o programa do painel e, se mudou, troca o arquivo
 * instalado e reinicia. Só vale para a cópia instalada em segundo plano.
 */
let busy = false;
async function selfUpdate(cfg) {
  if (busy || !fs.existsSync(SELF)) return;
  try {
    const res = await fetch(new URL("/agent.mjs", cfg.url));
    if (!res.ok) return;
    const fresh = await res.text();
    // confere que é mesmo o programa antes de trocar
    if (!fresh.startsWith("#!/usr/bin/env node") || !fresh.includes("viral3d") || fresh === fs.readFileSync(SELF, "utf8")) return;
    fs.writeFileSync(SELF, fresh);
    log(c.ok("nova versão instalada; reiniciando"));
    if (WIN || !serviceRunning()) startDetached(); // onde não há serviço que reinicie sozinho
    process.exit(75); // o serviço sobe de novo já na versão nova
  } catch {}
}

/**
 * Laço principal: avisa que está online e fica pegando tarefas.
 * `autoUpdate`: cópia instalada em segundo plano, que se troca pela versão nova quando o painel avisa.
 */
async function loop(cfg, local = false, autoUpdate = false) {
  stopOnSignals();
  // o painel abre o agente local com um pipe no stdin; se o painel morrer, o pipe fecha e o agente sai junto
  if (local && process.env.VIRAL3D_PARENT_WATCH === "1") {
    process.stdin.on("end", () => shutdown(0));
    process.stdin.on("close", () => shutdown(0));
    process.stdin.on("error", () => shutdown(0));
    process.stdin.resume();
  }
  // informa quais IAs existem aqui; o painel responde qual usar
  let engines = installedEngines();
  let current = cfg.engine;
  const follow = (wanted) => {
    const next = engines.includes(wanted) ? wanted : cfg.engine;
    if (next !== current) log(`IA trocada no painel: ${c.hot(engineName(next))}`);
    current = next;
  };
  let askedUpdate = 0;
  const beat = async () => {
    engines = installedEngines();
    const r = await api(cfg, "heartbeat", { client: clientName(), engine: cfg.engine, engines, version: VERSION });
    follow(r.engine);
    // o painel está numa versão mais nova que este programa: busca a atualização agora, sem esperar a checagem periódica
    if (autoUpdate && Number(r.agent_version) > VERSION && Date.now() - askedUpdate > 5 * 60 * 1000) {
      askedUpdate = Date.now();
      await selfUpdate(cfg);
    }
  };
  beat().catch(() => {});
  setInterval(() => beat().catch(() => {}), BEAT_MS);
  let warned = false;
  for (;;) {
    try {
      // versão e IAs vão junto: o painel decide o que entregar sem depender do último sinal de vida
      const { job, engine, storage } = await api(cfg, "claim", { version: VERSION, engines });
      if (warned) log(c.ok("conexão com o painel restabelecida"));
      warned = false;
      if (engine) follow(engine); // IA em uso no painel; a de cada tarefa vem em job.engine e não muda esta
      if (job) {
        busy = true;
        try { await handle(cfg, job, current, storage, engines); } finally { busy = false; }
        continue;
      }
    } catch (e) {
      if (e.status === 401 && !local) {
        log(c.err("este computador foi desconectado no painel. Encerrando."));
        uninstallService(); // não fica tentando para sempre com um código revogado
        process.exit(0);
      }
      if (process.env.VIRAL3D_DEBUG) log(c.dim(String(e.message)));
      if (!warned) { log(`${c.err("sem conexão com o painel")} ${c.dim("(tentando de novo)")}`); warned = true; }
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

/* ------------------------------------------------ segundo plano (serviço) */
const unitPath = () => path.join(os.homedir(), ".config", "systemd", "user", `${SERVICE}.service`);
const plistPath = () => path.join(os.homedir(), "Library", "LaunchAgents", `app.${SERVICE}.plist`);
const vbsPath = () => path.join(DIR, `${SERVICE}.vbs`);
const pidPath = () => path.join(DIR, "agent.pid");
const hasSystemd = () => process.platform === "linux" && sh("systemctl", ["--user", "show-environment"], { stdio: "ignore" }).status === 0;

function startDetached() {
  const child = spawn(process.execPath, [SELF, "run"], { detached: true, stdio: "ignore", env: process.env });
  child.unref();
  fs.writeFileSync(pidPath(), String(child.pid));
}

/** Instala e inicia em segundo plano. Devolve como ficou: "boot" (volta ao ligar) ou "sessao". */
function installService() {
  fs.mkdirSync(DIR, { recursive: true });
  const me = fileURLToPath(import.meta.url);
  if (path.resolve(me) !== path.resolve(SELF)) fs.copyFileSync(me, SELF);
  uninstallService();

  const node = process.execPath;
  const env = { VIRAL3D_HOME: DIR, VIRAL3D_SERVICE: SERVICE };

  if (hasSystemd()) {
    fs.mkdirSync(path.dirname(unitPath()), { recursive: true });
    fs.writeFileSync(unitPath(), `[Unit]
Description=Viral3D (conexão com o painel)
After=network-online.target

[Service]
ExecStart="${node}" "${SELF}" run
Restart=on-failure
RestartForceExitStatus=75
RestartSec=5
Environment=VIRAL3D_HOME=${env.VIRAL3D_HOME}
Environment=VIRAL3D_SERVICE=${env.VIRAL3D_SERVICE}

[Install]
WantedBy=default.target
`);
    sh("systemctl", ["--user", "daemon-reload"]);
    const r = sh("systemctl", ["--user", "enable", "--now", `${SERVICE}.service`]);
    if (r.status === 0) {
      // em servidor: mantém rodando mesmo sem ninguém logado (ignora se não tiver permissão)
      sh("loginctl", ["enable-linger", os.userInfo().username], { stdio: "ignore" });
      return "boot";
    }
  }

  if (process.platform === "darwin") {
    fs.mkdirSync(path.dirname(plistPath()), { recursive: true });
    fs.writeFileSync(plistPath(), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>app.${SERVICE}</string>
  <key>ProgramArguments</key><array><string>${node}</string><string>${SELF}</string><string>run</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>VIRAL3D_HOME</key><string>${env.VIRAL3D_HOME}</string>
    <key>VIRAL3D_SERVICE</key><string>${env.VIRAL3D_SERVICE}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
</dict></plist>
`);
    if (sh("launchctl", ["load", "-w", plistPath()]).status === 0) return "boot";
  }

  if (WIN) {
    // um .vbs roda o programa sem abrir janela; a tarefa agendada chama ele a cada login
    fs.writeFileSync(vbsPath(), `CreateObject("WScript.Shell").Run """${node}"" ""${SELF}"" run", 0, False\r\n`);
    // sem o cmd: o Node põe o /tr entre aspas ("wscript.exe \"C:\...\""), que o schtasks entende; pelo cmd ele chegava partido em dois
    const r = sh("schtasks", ["/create", "/tn", SERVICE, "/sc", "onlogon", "/tr", `wscript.exe "${vbsPath()}"`, "/f"], { shell: false });
    sh("wscript.exe", [`"${vbsPath()}"`]);
    return r.status === 0 ? "boot" : "sessao";
  }

  startDetached();
  return "sessao";
}

function uninstallService() {
  if (process.platform === "linux" && fs.existsSync(unitPath())) {
    sh("systemctl", ["--user", "disable", "--now", `${SERVICE}.service`], { stdio: "ignore" });
    fs.rmSync(unitPath(), { force: true });
    sh("systemctl", ["--user", "daemon-reload"], { stdio: "ignore" });
  }
  if (process.platform === "darwin" && fs.existsSync(plistPath())) {
    sh("launchctl", ["unload", "-w", plistPath()], { stdio: "ignore" });
    fs.rmSync(plistPath(), { force: true });
  }
  if (WIN) {
    sh("schtasks", ["/delete", "/tn", SERVICE, "/f"], { stdio: "ignore" });
    fs.rmSync(vbsPath(), { force: true });
  }
  // processo solto (modo "sessao")
  try {
    const pid = Number(fs.readFileSync(pidPath(), "utf8"));
    if (pid && pid !== process.pid) process.kill(pid);
  } catch {}
  fs.rmSync(pidPath(), { force: true });
}

function serviceRunning() {
  if (process.platform === "linux" && fs.existsSync(unitPath())) return sh("systemctl", ["--user", "is-active", `${SERVICE}.service`]).stdout.trim() === "active";
  if (process.platform === "darwin" && fs.existsSync(plistPath())) return sh("launchctl", ["list", `app.${SERVICE}`], { stdio: "ignore" }).status === 0;
  try { process.kill(Number(fs.readFileSync(pidPath(), "utf8")), 0); return true; } catch { return false; }
}

/* ------------------------------------------------ comandos */
async function connect() {
  const cfg = { ...loadConfig() };
  if (flags.token && flags.token !== true) cfg.token = flags.token;
  if (flags.url && flags.url !== true) cfg.url = flags.url;
  if (!cfg.token || !cfg.url) throw new Error("passe --token e --url (copie o comando do painel).");
  cfg.engine = pickEngine(flags.engine || cfg.engine);
  // modo de vídeo do render (o mesmo que VIRAL3D_GL), para quem sabe qual funciona nesta máquina; "auto" volta ao automático
  if (flags.gl && flags.gl !== true) cfg.gl = flags.gl === "auto" ? undefined : String(flags.gl);
  // guarda os caminhos: em segundo plano o PATH do terminal não existe
  cfg.bins = { claude: whereIs("claude"), codex: whereIs("codex") };
  cfg.path = process.env.PATH;
  saveConfig(cfg);

  const engines = installedEngines();
  const hello = await api(cfg, "heartbeat", { client: clientName(), engine: cfg.engine, engines, version: VERSION });
  console.log(`\n  ${c.hot("viral3d_")} ${c.dim("conectado")}`);
  console.log(`  ${c.ok("●")} ${hello.name ?? clientName()} ${c.dim(`→ ${cfg.url}`)}`);
  console.log(`  IA em uso: ${c.hot(engineName(hello.engine || cfg.engine))}`);
  console.log(c.dim(`  instaladas aqui: ${engines.map(engineName).join(", ")} (dá para trocar pelo painel)`));

  if (flags.foreground) {
    console.log(c.dim("  aguardando tarefas do painel… Ctrl+C para sair\n"));
    return loop(cfg);
  }

  const mode = installService();
  console.log(`\n  ${c.ok("✓ Rodando em segundo plano.")} Pode fechar este terminal.`);
  console.log(
    mode === "boot"
      ? c.dim("  Ele volta sozinho quando o computador ligar.")
      : c.dim("  Atenção: neste sistema ele não volta sozinho depois de reiniciar; rode o comando de novo."),
  );
  console.log(c.dim(`  Ver atividade: node "${SELF}" logs   ·   Parar: node "${SELF}" stop\n`));
}

async function main() {
  switch (cmd) {
    case "connect":
      return connect();
    case "local": {
      // iniciado pelo próprio app (npm start): mesmo processo de vida do painel
      const url = process.env.VIRAL3D_URL, token = PANEL_TOKEN;
      if (!url || !token) throw new Error("modo local precisa de VIRAL3D_URL e VIRAL3D_TOKEN.");
      const found = installedEngines();
      const cfg = { url, token, engine: found[0] ?? "claude", bins: { claude: whereIs("claude"), codex: whereIs("codex") }, path: process.env.PATH };
      fs.mkdirSync(DIR, { recursive: true });
      toFile = true;
      log(`agente local iniciado (versão ${VERSION}) · IAs aqui: ${found.length ? found.map(engineName).join(", ") : c.err("nenhuma — instale o Claude Code ou o Codex")}`);
      return loop(cfg, true);
    }
    case "run": {
      // chamado pelo serviço em segundo plano
      const cfg = loadConfig();
      if (!cfg.token || !cfg.url) throw new Error("sem configuração; rode o comando connect do painel.");
      toFile = true;
      log(`iniciado (${cfg.engine}, versão ${VERSION}) → ${cfg.url}`);
      await selfUpdate(cfg);
      setInterval(() => selfUpdate(cfg), UPDATE_MS);
      return loop(cfg, false, true);
    }
    case "status": {
      const cfg = loadConfig();
      console.log(`segundo plano: ${serviceRunning() ? c.ok("rodando") : c.err("parado")}`);
      if (!cfg.token) return console.log("sem configuração; rode o comando connect do painel.");
      try {
        const r = await api(cfg, "heartbeat", { client: clientName(), engine: cfg.engine, engines: installedEngines(), version: VERSION });
        console.log(`painel: ${c.ok("conectado")} como ${r.name ?? clientName()} ${c.dim(`(${cfg.url}, ${cfg.engine})`)}`);
      } catch (e) {
        console.log(`painel: ${c.err(e.message)}`);
      }
      return;
    }
    case "logs": {
      let text = "";
      try { text = fs.readFileSync(LOG, "utf8"); } catch {}
      return console.log(text.trim().split("\n").slice(-40).join("\n") || "sem atividade registrada ainda.");
    }
    case "selftest": {
      // confere a voz e as legendas aqui mesmo, sem depender do painel
      const cfg = loadConfig();
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "viral3d-teste-"));
      const text = "O céu não é azul. Ele é violeta, e o seu olho está te enganando.";
      const mp3 = path.join(dir, "teste.mp3");
      let audio = mp3;
      try {
        const seconds = await ttsNeural(cfg, text, mp3, flags.voice && flags.voice !== true ? flags.voice : DEFAULT_VOICE);
        console.log(`${c.ok("✓")} voz neural: ${seconds.toFixed(1)}s de áudio`);
      } catch (e) {
        console.log(`${c.err("✕")} voz neural: ${e.message}`);
        audio = path.join(dir, "teste.wav");
        console.log(`${c.ok("✓")} voz local de reserva: ${await ttsLocal(cfg, text, audio)}`);
      }
      const rdir = await ensureRuntime(cfg, ["@huggingface/transformers", "mpg123-decoder"], "o Whisper");
      const script = path.join(rdir, "whisper.mjs");
      fs.writeFileSync(script, WHISPER_SCRIPT);
      const out = await run(cfg, process.execPath, [script, audio, WHISPER_MODEL], "", rdir, true);
      const r = JSON.parse(out.slice(out.lastIndexOf("@@JSON@@") + 8));
      console.log(`${c.ok("✓")} Whisper: ${r.words.length} palavras · “${r.text}”`);
      return console.log(c.dim(`áudio de teste: ${audio}`));
    }
    case "stop":
      uninstallService();
      return console.log("Parado e removido do segundo plano. Para voltar, rode o comando connect do painel.");
    default:
      console.log("uso: node viral3d.mjs connect --token CHAVE --url https://seusite [--engine claude|codex] [--gl MODO] [--foreground]\n     node viral3d.mjs status | logs | selftest | stop");
  }
}

main().catch((e) => {
  console.error(c.err("✕ " + e.message));
  process.exit(1);
});
