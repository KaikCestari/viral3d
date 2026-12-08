// Monta o que o app desktop carrega: o servidor autônomo do Next e o npm, em dist-desktop/stage.
//
//   node scripts/desktop-stage.mjs            monta do zero (roda o `next build` do desktop)
//   node scripts/desktop-stage.mjs --no-build reaproveita o .next-desktop já montado
//   node scripts/desktop-stage.mjs --allow-public-env   aceita NEXT_PUBLIC_* dos seus arquivos .env no pacote
//
// É a mesma pasta que `electron desktop` abre em desenvolvimento e que o electron-builder
// copia para resources/viral3d ao gerar os instaladores.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, ".next-desktop");
const STAGE = path.join(ROOT, "dist-desktop", "stage");
const SERVER = path.join(STAGE, "server");
const args = new Set(process.argv.slice(2));

const step = (text) => console.log(`› ${text}`);
const fail = (text) => {
  console.error(`✕ ${text}`);
  process.exit(1);
};
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function dirSize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSize(full);
    else if (entry.isFile()) total += fs.statSync(full).size;
  }
  return total;
}
const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(0)} MB`;

/* ------------------------------------------------ versão: a do package.json da raiz vale para o app */
const root = readJson(path.join(ROOT, "package.json"));
const appPkgFile = path.join(ROOT, "desktop", "package.json");
const appPkg = readJson(appPkgFile);
const synced = { ...appPkg, version: root.version, ...(root.repository ? { repository: root.repository } : {}), ...(root.homepage ? { homepage: root.homepage } : {}) };
if (JSON.stringify(synced) !== JSON.stringify(appPkg)) {
  fs.writeFileSync(appPkgFile, `${JSON.stringify(synced, null, 2)}\n`);
  step(`desktop/package.json atualizado para a versão ${root.version}`);
}

/* ------------------------------------------------ build do servidor */
if (!args.has("--no-build")) {
  step("montando o servidor (next build)…");
  const next = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
  // O Next embute NEXT_PUBLIC_* no pacote na hora do build. No instalador elas têm de ficar em aberto,
  // para cada pessoa definir a sua no config.env; então nada de herdar as de quem está montando.
  const buildEnv = { ...process.env, VIRAL3D_DESKTOP_BUILD: "1", VIRAL3D_DESKTOP: "1", NEXT_TELEMETRY_DISABLED: "1" };
  for (const key of Object.keys(buildEnv)) if (key.startsWith("NEXT_PUBLIC_")) delete buildEnv[key];
  const baked = [".env", ".env.local", ".env.production", ".env.production.local"].flatMap((name) => {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) return [];
    return [...fs.readFileSync(file, "utf8").matchAll(/^\s*(?:export\s+)?(NEXT_PUBLIC_\w+)\s*=/gm)].map((m) => `${m[1]} (${name})`);
  });
  if (baked.length && !args.has("--allow-public-env")) {
    fail(`estas variáveis iriam embutidas no instalador de todo mundo: ${baked.join(", ")}.\n  Tire-as do arquivo enquanto monta o app (ou rode com --allow-public-env se é isso mesmo que você quer).`);
  }
  // o build reescreve o next-env.d.ts apontando para .next-desktop; devolvemos o de antes para
  // não mexer no `tsc` e no `next dev` de quem está desenvolvendo
  const envTypes = path.join(ROOT, "next-env.d.ts");
  const before = fs.existsSync(envTypes) ? fs.readFileSync(envTypes) : null;
  const r = spawnSync(process.execPath, [next, "build"], {
    cwd: ROOT,
    stdio: "inherit",
    env: buildEnv,
  });
  if (before) fs.writeFileSync(envTypes, before);
  if (r.status !== 0) fail("o build do Next falhou.");
}
const standalone = path.join(DIST, "standalone");
if (!fs.existsSync(path.join(standalone, "server.js"))) fail(`não achei ${path.relative(ROOT, standalone)}/server.js. Rode sem --no-build.`);

/* ------------------------------------------------ servidor + arquivos estáticos */
step("copiando o servidor…");
fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
fs.cpSync(standalone, SERVER, { recursive: true, verbatimSymlinks: true });
// o servidor autônomo não leva estes dois sozinho (docs do Next: output "standalone")
fs.cpSync(path.join(DIST, "static"), path.join(SERVER, ".next-desktop", "static"), { recursive: true });
fs.rmSync(path.join(SERVER, "public"), { recursive: true, force: true });
fs.cpSync(path.join(ROOT, "public"), path.join(SERVER, "public"), {
  recursive: true,
  // as versões narradas dos exemplos só tocam na landing, que o app não mostra (46 MB a menos)
  filter: (src) => !/[\\/]videos[\\/][^\\/]+-som\.mp4$/.test(src),
});

/* ------------------------------------------------ limpeza: nada de quem montou vai para o instalador */
// dados/ (banco, vídeos, perfil do navegador logado), .env (chaves) e sobras do rastreio de arquivos
for (const name of ["dados", "dist-desktop", "desktop", ".next", "scripts", ".git"]) fs.rmSync(path.join(SERVER, name), { recursive: true, force: true });
for (const name of fs.readdirSync(SERVER)) if (/^\.env/i.test(name)) fs.rmSync(path.join(SERVER, name), { force: true });
// o painel não usa next/image: o sharp (binário diferente em cada sistema) só ocuparia espaço
for (const name of ["sharp", "@img"]) fs.rmSync(path.join(SERVER, "node_modules", name), { recursive: true, force: true });

const SENSITIVE = /^(viral3d\.db(-wal|-shm)?|segredo-local|Login Data|Cookies|\.env.*)$/i;
const leaks = [];
(function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") scan(full);
    } else if (SENSITIVE.test(entry.name)) leaks.push(path.relative(STAGE, full));
  }
})(SERVER);
if (leaks.length) fail(`arquivos pessoais foram parar no pacote, abortando:\n  ${leaks.slice(0, 10).join("\n  ")}`);

// O build grava o caminho absoluto desta pasta (com o nome de usuário de quem montou) em dois arquivos.
// O servidor autônomo não usa esses valores: trocamos por um caminho neutro.
const neutral = process.platform === "win32" ? "C:\\viral3d" : "/viral3d";
const forms = [[JSON.stringify(ROOT).slice(1, -1), JSON.stringify(neutral).slice(1, -1)], [ROOT, neutral]];
for (const rel of ["server.js", ".next-desktop/required-server-files.json"]) {
  const file = path.join(SERVER, rel);
  if (!fs.existsSync(file)) continue;
  let text = fs.readFileSync(file, "utf8");
  for (const [from, to] of forms) text = text.split(from).join(to);
  fs.writeFileSync(file, text);
}
// e confere que nenhum arquivo do servidor (fora do node_modules) ainda cita esta pasta ou a pasta pessoal
const personal = [ROOT, JSON.stringify(ROOT).slice(1, -1), os.homedir(), JSON.stringify(os.homedir()).slice(1, -1)].filter((p) => p.length > 3);
const cites = [];
(function scanText(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") scanText(full);
    } else if (entry.isFile() && fs.statSync(full).size < 8 * 1024 * 1024 && /\.(js|mjs|cjs|json|html|rsc|meta|txt|map|css|body)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      if (personal.some((p) => text.includes(p))) cites.push(path.relative(STAGE, full));
    }
  }
})(SERVER);
if (cites.length) fail(`estes arquivos citam a sua pasta pessoal e iriam no instalador:\n  ${cites.slice(0, 10).join("\n  ")}`);

// o agente que vai junto precisa entender todas as tarefas que o painel distribui
const agentVersion = Number(/const VERSION = (\d+)/.exec(fs.readFileSync(path.join(SERVER, "public", "agent.mjs"), "utf8"))?.[1] ?? 0);
const minVersions = /MIN_VERSION[^=]*=\s*\{([^}]*)\}/.exec(fs.readFileSync(path.join(ROOT, "src", "lib", "store.ts"), "utf8"))?.[1] ?? "";
const needVersion = Math.max(0, ...[...minVersions.matchAll(/:\s*(\d+)/g)].map((m) => Number(m[1])));
if (agentVersion < needVersion) fail(`public/agent.mjs é da versão ${agentVersion}, mas o painel exige a ${needVersion} (MIN_VERSION em src/lib/store.ts).`);

for (const needed of ["server.js", "public/agent.mjs", "public/agent-render", "node_modules/next/package.json", ".next-desktop/static", ".next-desktop/BUILD_ID"]) {
  if (!fs.existsSync(path.join(SERVER, needed))) fail(`faltou ${needed} no servidor montado.`);
}

/* ------------------------------------------------ npm (para quem não tem Node instalado) */
// O agente instala as peças de voz, legenda e render com `npm install`. O app roda esse npm
// com o Node embutido no Electron, então ele vai junto no instalador.
function findNpm() {
  const candidates = [];
  const exec = process.env.npm_execpath; // definido quando este script roda via `npm run`
  if (exec && /npm-cli\.js$/.test(exec)) candidates.push(path.resolve(exec, "..", ".."));
  const bin = path.dirname(process.execPath);
  candidates.push(path.join(bin, "node_modules", "npm"), path.join(bin, "..", "lib", "node_modules", "npm"));
  try {
    const g = spawnSync("npm", ["root", "-g"], { encoding: "utf8", shell: process.platform === "win32" });
    if (g.status === 0) candidates.push(path.join(g.stdout.trim(), "npm"));
  } catch {}
  return candidates.find((dir) => fs.existsSync(path.join(dir, "bin", "npm-cli.js")) && fs.existsSync(path.join(dir, "bin", "npx-cli.js")));
}
const npmDir = findNpm();
let npmVersion = null;
if (npmDir) {
  npmVersion = readJson(path.join(npmDir, "package.json")).version;
  step(`embutindo o npm ${npmVersion}…`);
  const from = fs.realpathSync(npmDir);
  const skip = new Set(["docs", "man", ".github"].map((n) => path.join(from, n)));
  fs.cpSync(from, path.join(STAGE, "npm"), { recursive: true, dereference: true, filter: (src) => !skip.has(src) });
} else {
  console.warn("! não achei a pasta do npm: o app vai depender do npm instalado no computador de quem usa.");
}

fs.writeFileSync(
  path.join(STAGE, "stage.json"),
  `${JSON.stringify({ version: root.version, next: readJson(path.join(SERVER, "node_modules", "next", "package.json")).version, npm: npmVersion, node: process.version }, null, 2)}\n`,
);

console.log(`✓ pronto em ${path.relative(ROOT, STAGE)} · servidor ${mb(dirSize(SERVER))}${npmDir ? ` · npm ${mb(dirSize(path.join(STAGE, "npm")))}` : ""}`);
