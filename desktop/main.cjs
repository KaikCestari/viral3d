// Viral3D — app desktop (Electron) para Linux, Windows e macOS.
// Abre o mesmo servidor do `npm start` (build standalone do Next) preso a 127.0.0.1 e mostra o painel numa
// janela. O servidor roda no próprio Electron com ELECTRON_RUN_AS_NODE=1: quem instala não precisa de Node.
"use strict";

const { app, BrowserWindow, Menu, dialog, screen, shell, session, net: enet } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

const pkg = require("./package.json");

const WIN = process.platform === "win32";
const MAC = process.platform === "darwin";
const DEFAULT_PORT = 3939; // fixa: o endereço de retorno das redes sociais (OAuth) depende dela
const PORT_TRIES = 20;
const READY_TIMEOUT_MS = 120_000;
const BG = "#0b0b0c";

/* ------------------------------------------------------------------ pastas */

/** Pasta de dados locais do sistema: nunca dentro da pasta do programa. */
function localDataDir() {
  if (WIN) return process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  if (MAC) return path.join(os.homedir(), "Library", "Application Support");
  const xdg = process.env.XDG_DATA_HOME;
  return xdg && path.isAbsolute(xdg) ? xdg : path.join(os.homedir(), ".local", "share");
}

// VIRAL3D_APP_HOME troca a pasta inteira do app (testes, pendrive); VIRAL3D_DATA troca só os dados.
const HOME = path.resolve(process.env.VIRAL3D_APP_HOME || path.join(localDataDir(), "Viral3D"));
const LOGS = path.join(HOME, "logs");
const SHIMS = path.join(HOME, "bin");
const STATE_FILE = path.join(HOME, "desktop.json");
const ENV_FILE = path.join(HOME, "config.env");
const SERVER_LOG = path.join(LOGS, "servidor.log");
const APP_LOG = path.join(LOGS, "app.log");

const BUNDLE = app.isPackaged ? path.join(process.resourcesPath, "viral3d") : path.join(__dirname, "..", "dist-desktop", "stage");
const SERVER_DIR = path.join(BUNDLE, "server");
const SERVER_JS = path.join(SERVER_DIR, "server.js");
const NPM_CLI = path.join(BUNDLE, "npm", "bin", "npm-cli.js");
const NPX_CLI = path.join(BUNDLE, "npm", "bin", "npx-cli.js");

for (const dir of [HOME, LOGS]) fs.mkdirSync(dir, { recursive: true });
app.setPath("userData", path.join(HOME, "janela"));
app.setAppLogsPath(LOGS);
app.setName("Viral3D");
// Windows: mesmo id do atalho do instalador (appId do electron-builder.yml), para agrupar no ícone certo
if (WIN) app.setAppUserModelId("dev.viral3d.app");

function log(...parts) {
  const line = `${new Date().toISOString()} ${parts.map((p) => (p instanceof Error ? p.stack || p.message : String(p))).join(" ")}\n`;
  try { fs.appendFileSync(APP_LOG, line); } catch {}
  if (!app.isPackaged) process.stdout.write(line);
}

function rotate(file, limit = 2 * 1024 * 1024) {
  try {
    if (fs.statSync(file).size > limit) fs.renameSync(file, `${file}.1`);
  } catch {}
}

function readState() {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch { return {}; }
}
function writeState(patch) {
  try {
    const next = { ...readState(), ...patch };
    fs.writeFileSync(`${STATE_FILE}.tmp`, JSON.stringify(next, null, 2));
    fs.renameSync(`${STATE_FILE}.tmp`, STATE_FILE);
  } catch (e) {
    log("não salvei o estado:", e);
  }
}

/* ------------------------------------------------------------------ Linux: menu e ícone */

/**
 * O AppImage é um arquivo solto: o sistema não sabe que ele existe, então não há atalho no menu nem ícone
 * (nem na barra, com a janela aberta). Ao abrir, o app se registra como um app instalado pelo usuário:
 * ~/.local/share/applications/viral3d.desktop (o nome casa com o desktopName, que liga a janela ao atalho)
 * e o ícone em ~/.local/share/icons/hicolor/<tamanho>/apps/viral3d.png. Se o AppImage mudar de lugar,
 * o atalho é refeito na próxima abertura. O .deb e o .rpm já instalam isso sozinhos.
 */
function integrateLinux() {
  const appimage = process.env.APPIMAGE;
  if (WIN || MAC || !app.isPackaged || !appimage || process.env.VIRAL3D_NO_INTEGRATION) return;
  try {
    const share = localDataDir();
    const icons = path.join(__dirname, "assets", "icons");
    let changed = false;
    for (const file of fs.readdirSync(icons)) {
      const size = file.match(/^(\d+x\d+)\.png$/)?.[1];
      if (!size) continue;
      const dest = path.join(share, "icons", "hicolor", size, "apps", "viral3d.png");
      const data = fs.readFileSync(path.join(icons, file));
      let same = false;
      try { same = fs.readFileSync(dest).equals(data); } catch {}
      if (same) continue;
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, data);
      changed = true;
    }
    const quoted = `"${appimage.replace(/(["`$\\])/g, "\\$1")}"`;
    const entry = [
      "[Desktop Entry]",
      "Type=Application",
      "Name=Viral3D",
      "Comment=Um tema vira vídeo vertical em 3D",
      `Exec=${quoted} %U`,
      `TryExec=${appimage}`,
      "Icon=viral3d",
      "Terminal=false",
      "Categories=AudioVideo;Video;",
      "Keywords=video;3d;reels;tiktok;shorts;",
      "StartupWMClass=Viral3D",
      "X-AppImage-Version=" + app.getVersion(),
      "",
    ].join("\n");
    const desktopFile = path.join(share, "applications", "viral3d.desktop");
    let current = "";
    try { current = fs.readFileSync(desktopFile, "utf8"); } catch {}
    if (current !== entry) {
      fs.mkdirSync(path.dirname(desktopFile), { recursive: true });
      fs.writeFileSync(desktopFile, entry, { mode: 0o644 });
      changed = true;
    }
    if (!changed) return;
    log(`atalho e ícone do Linux registrados (${desktopFile})`);
    // avisa o menu e o cache de ícones; se as ferramentas não existirem, o sistema percebe sozinho depois
    for (const [cmd, args] of [["update-desktop-database", [path.dirname(desktopFile)]], ["gtk-update-icon-cache", ["-f", "-t", path.join(share, "icons", "hicolor")]], ["xdg-icon-resource", ["forceupdate"]]]) {
      try { spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch {}
    }
  } catch (e) {
    log("não registrei o atalho do Linux:", e);
  }
}


/* ------------------------------------------------------------------ configuração (config.env) */

const ENV_TEMPLATE = `# Viral3D — configuração opcional do app. Sem nada aqui, tudo já funciona.
# Cada linha é NOME=valor. Depois de editar, feche e abra o app.

# Senha do servidor (opcional): pedida para criar a primeira conta e, depois, abre o painel como o dono.
# VIRAL3D_SENHA=

# Voz padrão da narração. Padrão: pt-BR-AntonioNeural
# NARRATION_VOICE=pt-BR-FranciscaNeural

# Redes sociais pelas APIs oficiais (opcional; o padrão é postar pelo navegador local).
# Cada rede precisa de um app de desenvolvedor seu. Retorno a cadastrar em cada uma:
#   http://127.0.0.1:${DEFAULT_PORT}/api/social/<meta|tiktok|youtube>/callback
# META_APP_ID=
# META_APP_SECRET=
# TIKTOK_CLIENT_KEY=
# TIKTOK_CLIENT_SECRET=
# GOOGLE_CLIENT_ID=
# GOOGLE_CLIENT_SECRET=

# Rodar as etapas de texto pela API da Anthropic em vez do Claude Code/Codex deste computador.
# AI_SERVER_FALLBACK=1
# ANTHROPIC_API_KEY=

# Porta do app neste computador. Padrão: ${DEFAULT_PORT}
# PORT=${DEFAULT_PORT}
`;

/** Variáveis que só o app define: o config.env não pode trocar (sem diferenciar maiúsculas, como no Windows). */
const RESERVED = new Set([
  "ELECTRON_RUN_AS_NODE", "HOSTNAME", "NODE_ENV", "NODE_OPTIONS", "PATH",
  "VIRAL3D_DESKTOP", "VIRAL3D_DESKTOP_TOKEN", "VIRAL3D_PARENT_WATCH", "VIRAL3D_NPM_CLI", "VIRAL3D_NODE_SHIMS", "VIRAL3D_VERSION",
]);

function loadUserEnv() {
  const env = {};
  try {
    if (!fs.existsSync(ENV_FILE)) fs.writeFileSync(ENV_FILE, ENV_TEMPLATE);
    for (const line of fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || RESERVED.has(m[1].toUpperCase())) continue;
      env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
  } catch (e) {
    log("não li o config.env:", e);
  }
  return env;
}

/* ------------------------------------------------------------------ PATH */

const exists = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/**
 * Um app aberto pelo ícone não herda o PATH do terminal, onde estão o claude, o codex e o node.
 * No Linux/macOS perguntamos ao shell de login.
 */
function loginShellPath() {
  return new Promise((resolve) => {
    if (WIN || process.env.TERM) return resolve(null); // aberto de um terminal: o PATH já é o certo
    const sh = process.env.SHELL || (MAC ? "/bin/zsh" : "/bin/sh");
    const MARK = "__VIRAL3D_ENV__";
    let out = "";
    let child;
    let finished = false;
    const parse = () => {
      const body = out.split(MARK)[1] ?? "";
      const line = body.split("\n").find((l) => l.startsWith("PATH="));
      return line ? line.slice(5).trim() : null;
    };
    // resolve assim que o "env" termina: algo deixado em segundo plano pelo perfil pode segurar a saída aberta
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { process.kill(-child.pid, "SIGKILL"); } catch {}
      resolve(parse());
    };
    const timer = setTimeout(finish, 5000);
    try {
      // "env" entre marcas: funciona igual em bash, zsh e fish, mesmo que o perfil imprima outras coisas
      child = spawn(sh, ["-ilc", `echo ${MARK}; command env; echo ${MARK}`], { stdio: ["ignore", "pipe", "ignore"], detached: true, env: childBaseEnv() });
    } catch {
      clearTimeout(timer);
      return resolve(null);
    }
    child.stdout.on("data", (d) => {
      out += d;
      if (out.split(MARK).length >= 3) finish();
    });
    child.on("error", finish);
    child.on("close", finish);
  });
}

function registryPath() {
  if (!WIN) return [];
  // PowerShell devolve UTF-8 de verdade: pastas com acento chegam inteiras
  try {
    const script = "[Console]::OutputEncoding=[Text.Encoding]::UTF8; [Environment]::GetEnvironmentVariable('Path','User'); [Environment]::GetEnvironmentVariable('Path','Machine')";
    const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true, timeout: 8000 });
    if (r.status === 0 && r.stdout.trim()) {
      return r.stdout.split(/\r?\n|;/).map((d) => d.trim().replace(/%([^%]+)%/g, (all, name) => process.env[name] ?? all)).filter(Boolean);
    }
  } catch {}
  // reserva: reg.exe (perde os acentos, mas o resto vem)
  const dirs = [];
  for (const key of ["HKCU\\Environment", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment"]) {
    try {
      const r = spawnSync("reg", ["query", key, "/v", "Path"], { encoding: "utf8", windowsHide: true, timeout: 4000 });
      const m = (r.stdout || "").match(/^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im);
      if (!m) continue;
      const expanded = m[1].trim().replace(/%([^%]+)%/g, (all, name) => process.env[name] ?? all);
      dirs.push(...expanded.split(";"));
    } catch {}
  }
  return dirs;
}

function wellKnownDirs() {
  const home = os.homedir();
  if (WIN) {
    const e = process.env;
    return [
      path.join(home, ".local", "bin"),
      e.APPDATA && path.join(e.APPDATA, "npm"),
      e.LOCALAPPDATA && path.join(e.LOCALAPPDATA, "Volta", "bin"),
      e.NVM_SYMLINK,
      e.ProgramFiles && path.join(e.ProgramFiles, "nodejs"),
      path.join(home, ".bun", "bin"),
    ];
  }
  const dirs = [
    path.join(home, ".local", "bin"),
    path.join(home, "bin"),
    path.join(home, ".npm-global", "bin"),
    path.join(home, ".volta", "bin"),
    path.join(home, ".bun", "bin"),
    path.join(home, ".asdf", "shims"),
    path.join(home, ".local", "share", "mise", "shims"),
    path.join(home, ".local", "share", "fnm", "aliases", "default", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/snap/bin",
  ];
  try {
    const base = path.join(home, ".nvm", "versions", "node");
    const newest = fs.readdirSync(base).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
    if (newest) dirs.push(path.join(base, newest, "bin"));
  } catch {}
  return dirs;
}

/** Pasta montada do AppImage: o que aponta para dentro dela não deve vazar para o claude, o Chrome etc. */
const APPDIR = process.env.APPDIR && path.isAbsolute(process.env.APPDIR) ? process.env.APPDIR.replace(/\/+$/, "") : null;
const insideApp = (p) => APPDIR !== null && (p === APPDIR || p.startsWith(`${APPDIR}/`) || p.startsWith("./"));

function childBaseEnv() {
  const env = { ...process.env };
  if (APPDIR) {
    for (const key of ["LD_LIBRARY_PATH", "XDG_DATA_DIRS", "GSETTINGS_SCHEMA_DIR", "QT_PLUGIN_PATH", "PERLLIB"]) {
      if (!env[key]) continue;
      const kept = env[key].split(":").filter((p) => p && !insideApp(p));
      if (kept.length) env[key] = kept.join(":");
      else delete env[key];
    }
  }
  // o Electron troca XDG_CURRENT_DESKTOP para uso próprio e guarda o original
  if (env.ORIGINAL_XDG_CURRENT_DESKTOP !== undefined) {
    if (env.ORIGINAL_XDG_CURRENT_DESKTOP) env.XDG_CURRENT_DESKTOP = env.ORIGINAL_XDG_CURRENT_DESKTOP;
    else delete env.XDG_CURRENT_DESKTOP;
    delete env.ORIGINAL_XDG_CURRENT_DESKTOP;
  }
  // ARGV0 no ambiente faz o zsh trocar o argv[0] de cada comando
  if (APPDIR) for (const key of ["ARGV0", "APPIMAGE", "APPDIR", "OWD"]) delete env[key];
  delete env.CHROME_DESKTOP;
  delete env.NODE_OPTIONS;
  delete env.ELECTRON_RUN_AS_NODE;
  return env;
}

async function resolvePath() {
  const current = (process.env.PATH || process.env.Path || "").split(path.delimiter);
  const login = (await loginShellPath())?.split(path.delimiter) ?? [];
  const seen = new Set();
  const list = [];
  for (const dir of [...login, ...current, ...registryPath(), ...wellKnownDirs()]) {
    if (!dir || !path.isAbsolute(dir) || insideApp(dir)) continue;
    const key = WIN ? dir.toLowerCase().replace(/[\\/]+$/, "") : dir.replace(/\/+$/, "");
    if (seen.has(key) || !exists(dir)) continue;
    seen.add(key);
    list.push(dir);
  }
  return list;
}

/**
 * O cmd.exe lê o .cmd na página de código do console, não em UTF-8: por isso o caminho parte de %~dp0, e se a
 * parte relativa não for ASCII o .cmd passa o console para UTF-8 só naquela linha.
 */
function cmdShim(exe, script) {
  const ascii = (p) => /^[\x20-\x7e]+$/.test(p);
  const rel = (p) => {
    const r = path.win32.relative(SHIMS, p);
    return r && !path.win32.isAbsolute(r) && ascii(r) ? `%~dp0${r}` : null;
  };
  const relExe = rel(exe);
  const relScript = script ? rel(script) : "";
  if (relExe !== null && relScript !== null) {
    const target = script ? `"${relExe}" "${relScript}" %*` : `"${relExe}" %*`;
    return `@echo off\r\nsetlocal\r\nset ELECTRON_RUN_AS_NODE=1\r\n${target}\r\n`;
  }
  const target = script ? `"${exe}" "${script}" %*` : `"${exe}" %*`;
  return [
    "@echo off",
    "setlocal",
    "set ELECTRON_RUN_AS_NODE=1",
    'for /f "tokens=2 delims=:." %%a in (\'chcp\') do set /a VIRAL3D_CP=%%a',
    "chcp 65001 >nul",
    target,
    "set VIRAL3D_RC=%errorlevel%",
    "chcp %VIRAL3D_CP% >nul",
    "exit /b %VIRAL3D_RC%",
    "",
  ].join("\r\n");
}

/**
 * "node", "npm" e "npx" de reserva para as instalações do agente. Refeitos a cada abertura (o AppImage monta numa
 * pasta nova toda vez); só estes arquivos são tocados, caso VIRAL3D_APP_HOME aponte para um lugar comum.
 */
function writeShims() {
  const hasNpm = fs.existsSync(NPM_CLI);
  try {
    fs.mkdirSync(SHIMS, { recursive: true });
    const exe = process.execPath;
    const file = (name) => path.join(SHIMS, WIN ? `${name}.cmd` : name);
    const make = (name, script) => {
      if (WIN) fs.writeFileSync(file(name), cmdShim(exe, script));
      else {
        const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
        const target = script ? `${q(exe)} ${q(script)}` : q(exe);
        fs.writeFileSync(file(name), `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${target} "$@"\n`, { mode: 0o755 });
      }
    };
    make("node");
    if (hasNpm) {
      make("npm", NPM_CLI);
      make("npx", NPX_CLI);
    } else {
      for (const name of ["npm", "npx"]) fs.rmSync(file(name), { force: true });
    }
  } catch (e) {
    log("não criei os atalhos de node/npm:", e);
  }
  return hasNpm;
}

/**
 * Windows: filhos de console de um processo sem console abrem uma janela preta piscando. Este arquivo entra em
 * cada Node filho pelo NODE_OPTIONS e faz spawn/exec* usarem windowsHide por padrão.
 */
const HIDE_PATCH = path.join(SHIMS, "janelas-ocultas.cjs");
const HIDE_PATCH_SOURCE = `// Gerado pelo Viral3D a cada abertura: esconde as janelas de console dos programas que o Node abre.
"use strict";
const cp = require("child_process");
const util = require("util");
function hide(list, hasArgs) {
  const a = Array.prototype.slice.call(list);
  const i = hasArgs && (Array.isArray(a[1]) || (a[1] == null && a.length > 2)) ? 2 : 1;
  const o = a[i];
  if (o != null && typeof o === "object" && !Array.isArray(o)) {
    if (o.windowsHide === undefined) a[i] = Object.assign({}, o, { windowsHide: true });
  } else if (typeof o === "function") a.splice(i, 0, { windowsHide: true });
  else if (o == null) a[i] = { windowsHide: true };
  return a;
}
for (const [name, hasArgs] of [["spawn", true], ["spawnSync", true], ["execFile", true], ["execFileSync", true], ["exec", false], ["execSync", false]]) {
  const orig = cp[name];
  if (typeof orig !== "function" || orig.viral3dHide) continue;
  const wrapped = function () { return orig.apply(this, hide(arguments, hasArgs)); };
  const custom = orig[util.promisify.custom];
  if (custom) wrapped[util.promisify.custom] = function () { return custom.apply(this, hide(arguments, hasArgs)); };
  Object.defineProperty(wrapped, "name", { value: name });
  wrapped.viral3dHide = true;
  cp[name] = wrapped;
}
require("module").syncBuiltinESMExports();
`;

function hidePatchOptions() {
  if (!WIN) return null;
  try {
    fs.mkdirSync(SHIMS, { recursive: true });
    fs.writeFileSync(HIDE_PATCH, HIDE_PATCH_SOURCE);
    // dentro das aspas o Node lê a barra invertida como escape: C:\\Users vira C:\Users
    return `--require "${HIDE_PATCH.replace(/\\/g, "\\\\")}"`;
  } catch (e) {
    log("não criei o arquivo que esconde as janelas de console:", e);
    return null;
  }
}

function systemNodeIsOld(dirs) {
  try {
    const r = spawnSync("node", ["--version"], { encoding: "utf8", env: { ...childBaseEnv(), PATH: dirs.join(path.delimiter) }, shell: WIN, windowsHide: true, timeout: 4000 });
    if (r.status !== 0) return false; // sem Node: os atalhos no fim do PATH já resolvem
    const major = Number(/v(\d+)/.exec(r.stdout)?.[1] ?? 0);
    return major > 0 && major < 20;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ servidor */

let server = null; // processo filho
let origin = ""; // http://127.0.0.1:porta
let quitting = false;
let serverEnv = null;
const token = crypto.randomBytes(24).toString("base64url");

const isFree = (port) =>
  new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(true)));
  });

async function pickPort(wanted) {
  for (let p = wanted; p < wanted + PORT_TRIES; p++) if (await isFree(p)) return p;
  throw new Error(`As portas ${wanted} a ${wanted + PORT_TRIES - 1} estão ocupadas neste computador.`);
}

function killTree(child, signal) {
  if (!child?.pid) return;
  if (WIN) {
    // no Windows não há sinal: derruba a árvore inteira (servidor, agente e o que ele estiver rodando)
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  try {
    process.kill(-child.pid, signal); // o servidor é líder do próprio grupo: o sinal chega ao agente e aos filhos dele
  } catch {
    try { child.kill(signal); } catch {}
  }
}

function stopServer() {
  return new Promise((resolve) => {
    const child = server;
    if (!child || child.exitCode !== null || child.signalCode !== null) return resolve();
    let hard, giveUp;
    const done = () => { clearTimeout(hard); clearTimeout(giveUp); resolve(); };
    child.once("exit", done);
    killTree(child, "SIGTERM");
    hard = setTimeout(() => killTree(child, "SIGKILL"), 4000);
    giveUp = setTimeout(done, 6000);
  });
}

async function status(timeout = 1500) {
  const res = await fetch(`${origin}/api/desktop/status`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeout) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startServer() {
  if (!fs.existsSync(SERVER_JS)) {
    throw new Error(app.isPackaged ? `Instalação incompleta: não achei ${SERVER_JS}.` : "Rode `npm run desktop:stage` antes de abrir o app em modo de desenvolvimento.");
  }
  if (!serverEnv) {
    const user = loadUserEnv();
    const state = readState();
    const wanted = Number(user.PORT) || Number(state.port) || DEFAULT_PORT;
    const port = await pickPort(Number.isInteger(wanted) && wanted > 1023 && wanted < 65536 ? wanted : DEFAULT_PORT);
    if (!user.PORT) writeState({ port }); // a mesma porta nas próximas vezes (retorno do OAuth)
    origin = `http://127.0.0.1:${port}`;

    const hasNpm = writeShims();
    const nodeOptions = hidePatchOptions();
    const found = await resolvePath();
    const oldNode = systemNodeIsOld(found);
    const dirs = oldNode ? [SHIMS, ...found] : [...found, SHIMS];
    if (oldNode) log("o Node deste computador é antigo: os comandos usam o Node que vem com o app");
    const env = { ...childBaseEnv(), ...user };
    // no Windows vem como "Path" e o ambiente não diferencia maiúsculas: uma chave só de cada reservada
    for (const key of Object.keys(env)) if (RESERVED.has(key.toUpperCase()) || key.toUpperCase() === "VIRAL3D_DATA") delete env[key];
    serverEnv = {
      ...env,
      PATH: dirs.join(path.delimiter),
      PORT: String(port),
      HOSTNAME: "127.0.0.1", // nunca 0.0.0.0: o painel não tem senha por padrão
      ELECTRON_RUN_AS_NODE: "1",
      NEXT_TELEMETRY_DISABLED: "1",
      VIRAL3D_DESKTOP: "1",
      VIRAL3D_DESKTOP_TOKEN: token,
      VIRAL3D_PARENT_WATCH: "1",
      VIRAL3D_VERSION: app.getVersion(),
      VIRAL3D_DATA: path.resolve(user.VIRAL3D_DATA || process.env.VIRAL3D_DATA || path.join(HOME, "dados")),
      VIRAL3D_NODE_SHIMS: SHIMS,
      ...(hasNpm ? { VIRAL3D_NPM_CLI: NPM_CLI } : {}),
      ...(nodeOptions ? { NODE_OPTIONS: nodeOptions } : {}),
    };
    fs.mkdirSync(serverEnv.VIRAL3D_DATA, { recursive: true });
    log(`porta ${port} · dados em ${serverEnv.VIRAL3D_DATA} · npm embutido: ${hasNpm ? "sim" : "não"}`);
  } else if (!(await isFree(Number(serverEnv.PORT)))) {
    await sleep(1500); // reinício: a porta pode levar um instante para liberar
  }

  rotate(SERVER_LOG);
  const out = fs.openSync(SERVER_LOG, "a");
  fs.writeSync(out, `\n--- ${new Date().toISOString()} · Viral3D ${app.getVersion()} ---\n`);
  const child = spawn(process.execPath, [SERVER_JS], {
    cwd: SERVER_DIR,
    env: serverEnv,
    stdio: ["pipe", out, out],
    detached: !WIN,
    windowsHide: true,
  });
  fs.closeSync(out);
  child.stdin?.on("error", () => {});
  server = child;

  let exited = null;
  let ready = false;
  child.once("exit", (code, signal) => {
    exited = { code, signal };
    log(`servidor saiu (código ${code}, sinal ${signal})`);
    if (server === child) server = null;
    if (!quitting && ready) onServerCrash();
  });
  child.once("error", (e) => { exited = { code: -1, signal: null, error: e }; });

  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (exited) throw new Error(`O servidor do Viral3D fechou ao iniciar (código ${exited.code ?? exited.signal}).`);
    try {
      await status(1200);
      ready = true;
      return;
    } catch {
      await sleep(300);
    }
  }
  killTree(child, "SIGKILL");
  throw new Error("O servidor do Viral3D não respondeu a tempo.");
}

let crashes = [];
async function onServerCrash() {
  const now = Date.now();
  crashes = crashes.filter((t) => now - t < 5 * 60_000);
  crashes.push(now);
  if (crashes.length <= 2) {
    try {
      await startServer();
      win?.webContents.reload();
      return;
    } catch (e) {
      log("não consegui reiniciar o servidor:", e);
    }
  }
  if (quitting) return;
  const { response } = await dialog.showMessageBox({
    type: "error",
    message: "O Viral3D parou de responder",
    detail: `O servidor interno fechou e não voltou. O registro está em:\n${SERVER_LOG}`,
    buttons: ["Fechar", "Abrir registro"],
    defaultId: 0,
  });
  if (response === 1) await shell.openPath(LOGS).catch(() => {});
  quitting = true;
  app.exit(1);
}

/* ------------------------------------------------------------------ janela */

let win = null;
let pendingOAuth = false;

const isAppUrl = (url) => { try { return origin !== "" && new URL(url).origin === origin; } catch { return false; } };
const isWeb = (url) => /^https?:\/\//i.test(url);
const isSplash = (url) => url.startsWith("file:") && url.includes("splash.html");

function openExternal(url) {
  if (isWeb(url) || url.startsWith("mailto:")) shell.openExternal(url).catch((e) => log("não abri o link:", e));
}

/** Só o painel vive na janela: qualquer outro endereço abre no navegador do sistema. */
function guard(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) contents.loadURL(url);
    else openExternal(url);
    return { action: "deny" };
  });
  const check = (event, url) => {
    if (isSplash(url)) return;
    if (!isAppUrl(url)) {
      event.preventDefault();
      openExternal(url);
      return;
    }
    // OAuth das redes vai no navegador do sistema: Google e Meta recusam login em janelas embutidas
    if (/^\/api\/social\/[^/]+\/connect$/.test(new URL(url).pathname)) {
      event.preventDefault();
      pendingOAuth = true;
      openExternal(url);
    }
  };
  contents.on("will-navigate", check);
  contents.on("will-redirect", (event, url) => {
    if (!isSplash(url) && !isAppUrl(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
}

function createWindow() {
  const state = readState();
  const b = state.bounds ?? {};
  const width = Math.max(420, b.width || 1280);
  const height = Math.max(560, b.height || 860);
  const visible =
    Number.isInteger(b.x) &&
    Number.isInteger(b.y) &&
    screen.getAllDisplays().some(({ workArea: a }) => b.x < a.x + a.width - 80 && b.x + width > a.x + 80 && b.y < a.y + a.height - 40 && b.y + 40 > a.y);
  win = new BrowserWindow({
    width,
    height,
    ...(visible ? { x: b.x, y: b.y } : {}),
    minWidth: 420,
    minHeight: 560,
    show: false,
    backgroundColor: BG,
    title: "Viral3D",
    autoHideMenuBar: true,
    icon: WIN || MAC ? undefined : path.join(__dirname, "assets", "icons", "512x512.png"),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: false },
  });
  if (state.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("page-title-updated", (e) => e.preventDefault()); // o título da janela é sempre "Viral3D"

  let saveTimer;
  const saveBounds = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      writeState({ maximized: win.isMaximized(), ...(win.isMaximized() || win.isMinimized() || win.isFullScreen() ? {} : { bounds: win.getBounds() }) });
    }, 500);
  };
  win.on("resize", saveBounds);
  win.on("move", saveBounds);

  win.on("focus", () => {
    if (!pendingOAuth) return;
    pendingOAuth = false;
    if (isAppUrl(win.webContents.getURL())) win.webContents.reload();
  });

  win.on("close", (event) => {
    if (quitting || MAC) return; // no macOS fechar a janela não fecha o app
    event.preventDefault();
    requestQuit();
  });
  win.on("closed", () => { win = null; });

  win.webContents.on("did-fail-load", (_e, code, desc, url, isMain) => {
    if (!isMain || quitting || code === -3 || !isAppUrl(url)) return; // -3 = navegação cancelada
    log(`falha ao carregar ${url}: ${desc}`);
    setTimeout(() => { if (win && !win.isDestroyed() && server) win.loadURL(`${origin}/painel`); }, 1500);
  });
  return win;
}

function showWindow() {
  if (!win) {
    createWindow();
    win.loadURL(origin ? `${origin}/painel` : `file://${path.join(__dirname, "splash.html")}`);
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/* ------------------------------------------------------------------ fechar */

let asking = false;

async function requestQuit({ restart = false } = {}) {
  if (quitting || asking) return;
  asking = true;
  try {
    const s = server ? await status().catch(() => null) : null;
    const running = s ? Number(s.jobs || 0) : 0;
    const browser = s ? Number(s.browser || 0) : 0;
    const scheduled = s ? Number(s.scheduled || 0) : 0;
    if (running > 0 || browser > 0 || scheduled > 0) {
      const lines = [];
      if (running > 0) lines.push(running === 1 ? "Há 1 etapa de vídeo na fila ou em andamento. Ela para agora e continua quando você abrir o app de novo." : `Há ${running} etapas de vídeo na fila ou em andamento. Elas param agora e continuam quando você abrir o app de novo.`);
      // postagem não recomeça sozinha (poderia publicar duas vezes)
      if (browser > 0) lines.push("O navegador do Viral3D está postando ou esperando para postar. Se uma postagem estiver no meio, ela para e aparece com erro: confira no perfil se ela saiu antes de tentar de novo.");
      if (scheduled > 0) lines.push(scheduled === 1 ? "Há 1 postagem agendada. Ela só é publicada com o app aberto." : `Há ${scheduled} postagens agendadas. Elas só são publicadas com o app aberto.`);
      const opts = { type: "question", message: "Fechar o Viral3D?", detail: lines.join("\n\n"), buttons: ["Continuar aberto", "Fechar mesmo assim"], defaultId: 0, cancelId: 0, noLink: true };
      const { response } = win && !win.isDestroyed() ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts);
      if (response === 0) return;
    }
    quitting = true;
    win?.hide();
    try {
      session.defaultSession.flushStorageData();
      await session.defaultSession.cookies.flushStore();
    } catch {}
    await stopServer();
    applyUpdate(restart);
    app.exit(0);
  } finally {
    asking = false;
  }
}

/* ------------------------------------------------------------------ atualização */

const REPO = String(pkg.repository?.url ?? pkg.repository ?? "").match(/github(?:\.com)?[:/]+([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1] ?? null;

const versionParts = (v) => String(v).replace(/^v/i, "").split(/[.+-]/).slice(0, 3).map((n) => Number.parseInt(n, 10) || 0);
function isNewer(a, b) {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

const UPDATES = path.join(HOME, "atualizacao");
let updating = false;
/** Atualização baixada e conferida, aplicada quando o app fecha: { kind: "appimage" | "nsis", file, version }. */
let pendingUpdate = null;

/** Só o instalador do Windows e o AppImage se atualizam sozinhos (no macOS exigiria assinatura da Apple). */
function autoUpdateAsset(version) {
  if (!app.isPackaged || process.arch !== "x64") return null;
  if (WIN) return { kind: "nsis", name: `Viral3D-${version}-win-x64.exe` };
  if (process.platform === "linux" && process.env.APPIMAGE) return { kind: "appimage", name: `Viral3D-${version}-linux-x86_64.AppImage` };
  return null;
}

async function downloadFile(url, file, onProgress) {
  const res = await enet.fetch(url, { headers: { "user-agent": "Viral3D-desktop" }, signal: AbortSignal.timeout(60 * 60_000) });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length")) || 0;
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(file, { mode: 0o755 });
  let failed = null;
  out.on("error", (e) => { failed = e; });
  let got = 0;
  const reader = res.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (failed) throw failed;
      hash.update(value);
      got += value.length;
      if (!out.write(value)) await new Promise((r) => out.once("drain", r));
      if (total) onProgress(got / total);
    }
  } finally {
    await new Promise((resolve) => out.end(resolve));
  }
  if (failed) throw failed;
  return { sha256: hash.digest("hex"), size: got };
}

async function downloadUpdate(latest, target, version) {
  const asset = (latest.assets ?? []).find((a) => a.name === target.name);
  const sums = (latest.assets ?? []).find((a) => a.name === "SHA256SUMS");
  if (!asset || !sums) throw new Error("a Release não tem o arquivo deste sistema ou o SHA256SUMS");
  const sumsRes = await enet.fetch(sums.browser_download_url, { headers: { "user-agent": "Viral3D-desktop" }, signal: AbortSignal.timeout(30_000) });
  if (!sumsRes.ok) throw new Error(`SHA256SUMS: HTTP ${sumsRes.status}`);
  const expected = (await sumsRes.text()).split(/\r?\n/).map((l) => l.trim().split(/\s+\*?/)).find(([, name]) => name === target.name)?.[0]?.toLowerCase();
  if (!expected || !/^[0-9a-f]{64}$/.test(expected)) throw new Error(`o SHA256SUMS não lista ${target.name}`);

  // AppImage: baixa na mesma pasta, para trocar com um rename atômico
  const file = target.kind === "appimage" ? `${process.env.APPIMAGE}.atualizando` : path.join(UPDATES, target.name);
  if (target.kind === "nsis") {
    fs.rmSync(UPDATES, { recursive: true, force: true });
    fs.mkdirSync(UPDATES, { recursive: true });
  }
  const bar = (p) => { if (win && !win.isDestroyed()) win.setProgressBar(p); };
  try {
    const got = await downloadFile(asset.browser_download_url, file, bar);
    if (typeof asset.size === "number" && got.size !== asset.size) throw new Error(`tamanho errado (${got.size} de ${asset.size} bytes)`);
    if (got.sha256 !== expected) throw new Error("o SHA-256 não confere");
  } catch (e) {
    fs.rmSync(file, { force: true });
    throw e;
  } finally {
    bar(-1);
  }
  pendingUpdate = { kind: target.kind, file, version };
  log(`atualização ${version} baixada e conferida: ${file}`);
}

function applyUpdate(restart) {
  const u = pendingUpdate;
  if (!u) return;
  pendingUpdate = null;
  try {
    if (u.kind === "appimage") {
      const appimage = process.env.APPIMAGE;
      fs.renameSync(u.file, appimage);
      // app.relaunch não reabre um AppImage (o ajudante morre junto quando a montagem antiga é desfeita): um
      // processo solto espera este app fechar e abre o arquivo novo, sem herdar nada da montagem antiga
      if (restart) spawn("/bin/sh", ["-c", 'while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec "$2"', "sh", String(process.pid), appimage], { detached: true, stdio: "ignore", env: childBaseEnv(), cwd: path.dirname(appimage) }).unref();
    } else {
      // instalador NSIS em modo silencioso; --force-run abre o app no fim
      spawn(u.file, ["/S", ...(restart ? ["--force-run"] : [])], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    }
    log(`atualização ${u.version} aplicada${restart ? ", reiniciando" : ""}`);
  } catch (e) {
    log("não apliquei a atualização:", e);
  }
}

/** Versão recusada com "Agora não" enquanto o app está aberto (a checagem periódica não insiste). */
let declinedNow = null;

/** Procura versão nova nos Releases do GitHub; no Windows e no AppImage instala, nos outros oferece a página. */
/**
 * A Release mais nova. Primeiro pela API do GitHub; se ela recusar (sem login são só 60 consultas por hora
 * por endereço de internet, e muita operadora põe vários clientes no mesmo endereço), pela página de
 * Releases, que não tem esse limite: o endereço /releases/latest leva à tag, e o SHA256SUMS lista os arquivos.
 * null = ainda não há Release.
 */
/** Para onde o endereço redireciona (null se não redireciona). */
function redirectOf(url) {
  return new Promise((resolve, reject) => {
    const req = enet.request({ url, method: "HEAD", redirect: "manual" });
    req.setHeader("user-agent", "Viral3D-desktop");
    const timer = setTimeout(() => {
      req.abort();
      reject(new Error("a página de Releases não respondeu"));
    }, 15_000);
    req.on("redirect", (_status, _method, to) => {
      clearTimeout(timer);
      req.abort();
      resolve(to);
    });
    req.on("response", (res) => {
      clearTimeout(timer);
      res.on("data", () => {});
      if (res.statusCode >= 400) reject(new Error(`página de Releases: HTTP ${res.statusCode}`));
      else resolve(null);
    });
    req.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    req.end();
  });
}

async function latestRelease() {
  const ua = { "user-agent": "Viral3D-desktop" };
  try {
    const res = await enet.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { accept: "application/vnd.github+json", ...ua },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return null;
    if (res.ok) return await res.json();
    log(`API do GitHub respondeu ${res.status}; vou pela página de Releases`);
  } catch (e) {
    log("API do GitHub falhou; vou pela página de Releases:", e);
  }
  // o fetch do Electron não conta para onde redirecionou: o net.request conta
  const where = await redirectOf(`https://github.com/${REPO}/releases/latest`);
  const tag = decodeURIComponent(where?.match(/\/releases\/tag\/([^/?#]+)$/)?.[1] ?? "");
  if (!tag) return null; // sem Release, o GitHub não leva a nenhuma tag
  const base = `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}/`;
  const sums = await enet.fetch(`${base}SHA256SUMS`, { headers: ua, signal: AbortSignal.timeout(30_000) });
  if (!sums.ok) throw new Error(`SHA256SUMS da ${tag}: HTTP ${sums.status}`);
  const names = (await sums.text()).split(/\r?\n/).map((l) => l.trim().split(/\s+\*?/)[1]).filter(Boolean);
  return {
    tag_name: tag,
    html_url: `https://github.com/${REPO}/releases/tag/${encodeURIComponent(tag)}`,
    assets: ["SHA256SUMS", ...names].map((name) => ({ name, size: null, browser_download_url: base + encodeURIComponent(name) })),
  };
}

async function checkForUpdate(manual = false) {
  const say = (message, detail) => manual && dialog.showMessageBox({ type: "info", message, detail, buttons: ["OK"] });
  if (!REPO || process.env.VIRAL3D_NO_UPDATE) return say("Verificação de atualização desligada.");
  if (updating) return say("A atualização já está sendo baixada.");
  if (pendingUpdate) return askRestart(pendingUpdate.version);
  try {
    const latest = await latestRelease();
    if (!latest) return say("Você já está na versão mais recente.", `Viral3D ${app.getVersion()}`);
    const tag = String(latest.tag_name ?? "");
    const version = tag.replace(/^v/i, "");
    if (!isNewer(tag, app.getVersion())) return say("Você já está na versão mais recente.", `Viral3D ${app.getVersion()}`);
    if (!manual && (readState().skippedVersion === tag || declinedNow === tag)) return;
    const page = String(latest.html_url ?? "");
    const openPage = () => openExternal(page.startsWith(`https://github.com/${REPO}/releases/`) ? page : `https://github.com/${REPO}/releases/latest`);
    const target = autoUpdateAsset(version);
    const auto = target && (latest.assets ?? []).some((a) => a.name === target.name);
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: `Saiu o Viral3D ${version}`,
      detail: auto
        ? `Você está na versão ${app.getVersion()}. O app baixa a versão nova, confere e reinicia. Seus vídeos e configurações continuam.`
        : `Você está na versão ${app.getVersion()}. Baixe o instalador novo e instale por cima: seus vídeos e configurações continuam.`,
      buttons: [auto ? "Atualizar" : "Baixar", "Agora não", "Pular esta versão"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response === 2) writeState({ skippedVersion: tag });
    if (response === 1) declinedNow = tag; // "Agora não": só volta a avisar na próxima vez que o app abrir
    if (response !== 0) return;
    if (!auto) return openPage();
    updating = true;
    try {
      await downloadUpdate(latest, target, version);
    } catch (e) {
      log("não baixei a atualização:", e);
      const { response: r } = await dialog.showMessageBox({ type: "warning", message: "Não consegui atualizar.", detail: `${e.message || e}. Você pode baixar o instalador pela página da versão.`, buttons: ["Abrir a página", "Fechar"], defaultId: 0, cancelId: 1, noLink: true });
      if (r === 0) openPage();
      return;
    } finally {
      updating = false;
    }
    await askRestart(version);
  } catch (e) {
    log("não verifiquei atualização:", e);
    say("Não consegui verificar agora.", "Confira sua conexão e tente de novo.");
  }
}

async function askRestart(version) {
  const { response } = await dialog.showMessageBox({
    type: "info",
    message: `O Viral3D ${version} está pronto.`,
    detail: "Reinicie para usar a versão nova. Se preferir depois, ela entra quando você fechar o app.",
    buttons: ["Reiniciar agora", "Depois"],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response === 0) requestQuit({ restart: true });
}

function about() {
  dialog.showMessageBox({
    type: "info",
    message: `Viral3D ${app.getVersion()}`,
    detail: [
      "Transforma um tema em vídeo vertical em 3D, pronto para Reels, TikTok e Shorts.",
      "",
      `Dados: ${serverEnv?.VIRAL3D_DATA ?? path.join(HOME, "dados")}`,
      `Endereço local: ${origin || "—"}`,
      `Electron ${process.versions.electron} · Node ${process.versions.node} · Chromium ${process.versions.chrome}`,
    ].join("\n"),
    buttons: ["OK"],
  });
}

/** config.env: no macOS a extensão .env não tem programa associado, então vai para o editor de texto padrão. */
function openConfig() {
  if (!fs.existsSync(ENV_FILE)) fs.writeFileSync(ENV_FILE, ENV_TEMPLATE);
  if (MAC) {
    const child = spawn("open", ["-t", ENV_FILE], { stdio: "ignore" });
    child.on("error", () => shell.showItemInFolder(ENV_FILE));
    child.on("exit", (code) => code && shell.showItemInFolder(ENV_FILE));
    return;
  }
  shell.openPath(ENV_FILE).then((err) => {
    if (!err) return;
    log("não abri", ENV_FILE, err);
    shell.showItemInFolder(ENV_FILE);
  });
}

function buildMenu() {
  const open = (target) => () => shell.openPath(target).then((err) => err && log("não abri", target, err));
  const appItems = [
    { label: "Sobre o Viral3D", click: about },
    { label: "Verificar atualizações…", click: () => checkForUpdate(true) },
  ];
  const template = [
    ...(MAC ? [{ label: "Viral3D", submenu: [...appItems, { type: "separator" }, { role: "hide", label: "Ocultar Viral3D" }, { role: "hideOthers", label: "Ocultar outros" }, { role: "unhide", label: "Mostrar todos" }, { type: "separator" }, { label: "Sair do Viral3D", accelerator: "Cmd+Q", click: () => requestQuit() }] }] : []),
    {
      label: "Arquivo",
      submenu: [
        { label: "Abrir pasta de dados", click: () => open(serverEnv?.VIRAL3D_DATA ?? HOME)() },
        { label: "Abrir configuração (config.env)", click: openConfig },
        { label: "Abrir pasta de registros", click: open(LOGS) },
        ...(MAC ? [{ type: "separator" }, { role: "close", label: "Fechar janela" }] : [{ type: "separator" }, { label: "Sair", accelerator: "Ctrl+Q", click: () => requestQuit() }]),
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" }, { role: "redo", label: "Refazer" }, { type: "separator" },
        { role: "cut", label: "Recortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Colar" }, { role: "selectAll", label: "Selecionar tudo" },
      ],
    },
    {
      label: "Exibir",
      submenu: [
        { label: "Voltar", accelerator: MAC ? "Cmd+[" : "Alt+Left", click: () => win?.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() },
        { label: "Avançar", accelerator: MAC ? "Cmd+]" : "Alt+Right", click: () => win?.webContents.navigationHistory.canGoForward() && win.webContents.navigationHistory.goForward() },
        { label: "Recarregar", accelerator: "CmdOrCtrl+R", click: () => win?.webContents.reload() },
        { type: "separator" },
        { role: "resetZoom", label: "Tamanho normal" }, { role: "zoomIn", label: "Aumentar" }, { role: "zoomOut", label: "Diminuir" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tela cheia" },
        ...(!app.isPackaged || process.env.VIRAL3D_DEBUG ? [{ type: "separator" }, { role: "toggleDevTools", label: "Ferramentas de desenvolvedor" }] : []),
      ],
    },
    {
      label: "Ajuda",
      submenu: [
        ...(MAC ? [] : [...appItems, { type: "separator" }]),
        ...(REPO ? [{ label: "Página do projeto", click: () => openExternal(`https://github.com/${REPO}`) }, { label: "Relatar um problema", click: () => openExternal(`https://github.com/${REPO}/issues`) }] : []),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* ------------------------------------------------------------------ início */

function fatal(error) {
  log("erro fatal:", error);
  quitting = true;
  try {
    dialog.showErrorBox("O Viral3D não conseguiu abrir", `${error?.message ?? error}\n\nRegistros em:\n${LOGS}`);
  } catch {}
  killTree(server, "SIGKILL");
  app.exit(1);
}

if (!app.requestSingleInstanceLock()) {
  app.quit(); // já está aberto: a outra instância recebe "second-instance" e mostra a janela
} else {
  process.on("uncaughtException", fatal);
  process.on("unhandledRejection", (e) => log("promessa rejeitada:", e));
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(sig, () => {
      if (quitting) return;
      quitting = true;
      stopServer().finally(() => app.exit(0));
    });
  }
  process.on("exit", () => killTree(server, "SIGKILL"));

  app.on("second-instance", showWindow);
  app.on("activate", showWindow); // macOS: clique no ícone do Dock
  app.on("window-all-closed", () => { if (!MAC) requestQuit(); });
  app.on("before-quit", (event) => {
    if (quitting) return;
    event.preventDefault();
    requestQuit();
  });
  app.on("web-contents-created", (_e, contents) => guard(contents));

  app.whenReady().then(async () => {
    rotate(APP_LOG);
    log(`Viral3D ${app.getVersion()} · Electron ${process.versions.electron} · ${process.platform}/${process.arch} · empacotado: ${app.isPackaged}`);

    // o painel não pede câmera, microfone, localização nem notificação: só copiar texto e tela cheia
    const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
    session.defaultSession.setPermissionRequestHandler((contents, permission, done, details) => done(allowed.has(permission) && isAppUrl(details?.requestingUrl || contents?.getURL() || "")));
    session.defaultSession.setPermissionCheckHandler((_c, permission, requestingOrigin) => allowed.has(permission) && isAppUrl(requestingOrigin || ""));
    session.defaultSession.on("will-download", (_e, item) => {
      item.setSaveDialogOptions({ defaultPath: path.join(app.getPath("downloads"), item.getFilename()) });
    });

    integrateLinux();
    buildMenu();
    createWindow();
    win.loadFile(path.join(__dirname, "splash.html")); // enquanto o servidor sobe
    try {
      await startServer();
    } catch (e) {
      return fatal(e);
    }
    if (quitting) return;
    buildMenu(); // agora com a pasta de dados e o endereço certos
    if (win && !win.isDestroyed()) {
      win.webContents.once("did-finish-load", () => { if (win && !win.isDestroyed() && !isSplash(win.webContents.getURL())) win.webContents.navigationHistory.clear(); });
      win.loadURL(`${origin}/painel`);
    }
    else showWindow();
    if (app.isPackaged) {
      setTimeout(() => checkForUpdate(false), 15_000);
      // quem deixa o app aberto por dias também recebe o aviso
      setInterval(() => checkForUpdate(false), 6 * 60 * 60_000).unref();
    }
  });
}
