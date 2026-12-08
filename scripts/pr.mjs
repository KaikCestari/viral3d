#!/usr/bin/env node
// Transforma o que você mudou em um pull request bem escrito: cria a branch, faz o commit no
// padrão "tipo(escopo): título", envia para o GitHub e abre o PR com "O que muda", "Por quê" e
// "Como testar".
//
//   npm run pr                      pergunta tudo e abre o PR
//   npm run pr -- --merge           abre e já faz o merge (squash), deixando sua branch em dia
//   npm run pr -- --rascunho        abre como rascunho
//
// Sem perguntas (para automação), passe as respostas:
//
//   npm run pr -- --tipo feat --escopo voz --titulo "narração pela ElevenLabs" \
//     --resumo "Chave e vozes em Painel › Voz" --resumo "O agente local usa a voz escolhida" \
//     --porque "Dá uma opção de narração mais natural que a voz padrão." \
//     --teste "Painel › Voz, colar a chave e gerar um vídeo" --merge --sim
//
// Rodando de novo numa branch que já tem PR aberto, o script só acrescenta um commit a ele.
// Precisa do git e do GitHub CLI (`gh auth login`).
import { spawnSync } from "node:child_process";
import readline from "node:readline/promises";

const TIPOS = [
  ["feat", "novidade para quem usa"],
  ["fix", "correção de algo que estava errado"],
  ["docs", "só documentação"],
  ["refactor", "reorganiza o código sem mudar o comportamento"],
  ["perf", "deixa mais rápido ou mais leve"],
  ["test", "testes"],
  ["build", "empacotamento, dependências"],
  ["ci", "GitHub Actions"],
  ["chore", "manutenção geral"],
];
const TEXTO = new Set(["tipo", "escopo", "titulo", "porque", "teste", "rodape"]);
const LIGA = new Set(["merge", "rascunho", "sim", "ajuda"]);
const SEGREDO = /(^|\/)(\.env(\.(?!example$)[^/]*)?|[^/]*\.pem)$/;
const REMOTO = "origin";

function falha(msg) {
  console.error(`\n✖ ${msg}\n`);
  process.exit(1);
}

function roda(cmd, args, { tolera = false, entrada } = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", input: entrada });
  if (r.error) falha(`Não consegui rodar "${cmd}": ${r.error.message}`);
  if (r.status !== 0 && !tolera) {
    falha(`${cmd} ${args.join(" ")}\n${(r.stderr || r.stdout).trim()}`);
  }
  return { ok: r.status === 0, saida: r.stdout.trim(), erro: r.stderr.trim() };
}
const git = (...a) => roda("git", a).saida;
const gitOk = (...a) => roda("git", a, { tolera: true }).ok;
const gh = (...a) => roda("gh", a).saida;

function lerArgs(argv) {
  const o = { resumo: [] };
  for (let i = 0; i < argv.length; i++) {
    const chave = argv[i].replace(/^--/, "");
    if (!argv[i].startsWith("--")) falha(`Não entendi "${argv[i]}". Veja: npm run pr -- --ajuda`);
    if (LIGA.has(chave)) o[chave] = true;
    else if (TEXTO.has(chave) || chave === "resumo") {
      const valor = argv[++i];
      if (valor === undefined) falha(`Faltou o texto de --${chave}.`);
      if (chave === "resumo") o.resumo.push(valor);
      else o[chave] = valor;
    } else falha(`Opção desconhecida: --${chave}. Veja: npm run pr -- --ajuda`);
  }
  return o;
}

function ajuda() {
  console.log(`Abre um pull request com o que você mudou.

  npm run pr [-- opções]

  --tipo <tipo>       ${TIPOS.map(([t]) => t).join(", ")}
  --escopo <área>     parte do projeto: voz, landing, desktop, painel... (opcional)
  --titulo <texto>    o que a mudança faz, em uma frase curta
  --resumo <texto>    um item de "O que muda" (pode repetir)
  --porque <texto>    o motivo da mudança
  --teste <texto>     como conferir que funciona
  --rodape <texto>    linha extra no fim do commit (ex.: Co-Authored-By)
  --merge             faz o merge (squash) logo depois de abrir
  --rascunho          abre como rascunho
  --sim               não pede confirmação`);
}

function slug(texto) {
  const inteiro = texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (inteiro.length <= 40) return inteiro;
  // Corta no fim de uma palavra, não no meio.
  const corte = inteiro.slice(0, 41);
  return corte.slice(0, Math.max(corte.lastIndexOf("-"), 12));
}

function branchLivre(nome) {
  for (let n = 1; ; n++) {
    const tenta = n === 1 ? nome : `${nome}-${n}`;
    const local = gitOk("show-ref", "--verify", "--quiet", `refs/heads/${tenta}`);
    const remota = gitOk("show-ref", "--verify", "--quiet", `refs/remotes/${REMOTO}/${tenta}`);
    if (!local && !remota) return tenta;
  }
}

function corpoDoPr({ resumo, porque, teste, arquivos }) {
  const partes = [];
  if (resumo.length) partes.push(`## O que muda\n\n${resumo.map((l) => `- ${l}`).join("\n")}`);
  if (porque) partes.push(`## Por quê\n\n${porque}`);
  if (teste) partes.push(`## Como testar\n\n${teste}`);
  if (arquivos) {
    partes.push(
      `<details>\n<summary>Arquivos alterados</summary>\n\n\`\`\`\n${arquivos}\n\`\`\`\n\n</details>`,
    );
  }
  return partes.join("\n\n") + "\n";
}

const args = lerArgs(process.argv.slice(2));
if (args.ajuda) {
  ajuda();
  process.exit(0);
}

const interativo = process.stdin.isTTY && process.stdout.isTTY;
const rl = interativo ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
const pergunta = async (texto) => (await rl.question(texto)).trim();

async function pedeTipo() {
  if (args.tipo) return args.tipo;
  if (!interativo) falha("Faltou --tipo.");
  console.log("\nQue tipo de mudança é?");
  TIPOS.forEach(([t, d], i) => console.log(`  ${i + 1}. ${t.padEnd(9)} ${d}`));
  for (;;) {
    const r = await pergunta("Número ou nome: ");
    const achado = TIPOS[Number(r) - 1]?.[0] ?? TIPOS.find(([t]) => t === r)?.[0];
    if (achado) return achado;
  }
}

async function pedeTitulo() {
  if (args.titulo) return args.titulo;
  if (!interativo) falha("Faltou --titulo.");
  for (;;) {
    const r = await pergunta('\nTítulo (o que a mudança faz, ex.: "narração pela ElevenLabs"): ');
    if (r) return r;
  }
}

async function pedeLinhas(texto) {
  console.log(`\n${texto} (um item por linha; linha vazia termina)`);
  const linhas = [];
  for (;;) {
    const r = await pergunta("  - ");
    if (!r) return linhas;
    linhas.push(r);
  }
}

// --- conferências ---------------------------------------------------------------------------

if (!gitOk("rev-parse", "--is-inside-work-tree")) falha("Rode dentro da pasta do projeto (não achei um repositório git).");
if (!roda("gh", ["auth", "status"], { tolera: true }).ok) falha("O GitHub CLI não está conectado. Rode: gh auth login");

const base = gh("repo", "view", "--json", "defaultBranchRef", "-q", ".defaultBranchRef.name") || "main";
const alvo = `${REMOTO}/${base}`;
git("fetch", "--quiet", REMOTO, base);

const origem = git("rev-parse", "--abbrev-ref", "HEAD");
if (origem === "HEAD") falha("Você não está em nenhuma branch (HEAD solto). Entre em uma branch antes.");

const sujo = git("status", "--porcelain") !== "";
const naFrente = Number(git("rev-list", "--count", `${alvo}..HEAD`));

let prAberto = null;
if (origem !== base) {
  const r = roda("gh", ["pr", "view", origem, "--json", "number,url,state,title"], { tolera: true });
  if (r.ok) {
    const pr = JSON.parse(r.saida);
    if (pr.state === "OPEN") prAberto = pr;
  }
}

if (!sujo && naFrente === 0) falha(`Nada para enviar: está tudo igual à ${base} do GitHub.`);
if (prAberto && !sujo && !args.merge && gitOk("diff", "--quiet", "HEAD", `${REMOTO}/${origem}`)) {
  falha(`O PR #${prAberto.number} já está em dia: ${prAberto.url}\nPara fazer o merge: npm run pr -- --merge`);
}

// --- perguntas ------------------------------------------------------------------------------

const tipo = sujo || !prAberto ? await pedeTipo() : null;
if (tipo && !TIPOS.some(([t]) => t === tipo)) falha(`Tipo "${tipo}" não existe. Use: ${TIPOS.map(([t]) => t).join(", ")}`);

let escopo = args.escopo ?? "";
if (tipo && args.escopo === undefined && interativo) {
  escopo = await pergunta("\nÁrea do projeto (voz, landing, desktop... ou Enter para pular): ");
}
escopo = slug(escopo);

const titulo = tipo ? (await pedeTitulo()).replace(/\.$/, "") : null;
const assunto = tipo ? `${tipo}${escopo ? `(${escopo})` : ""}: ${titulo}` : null;
if (assunto && assunto.length > 72) console.log(`\n! O título ficou com ${assunto.length} letras; até 72 lê melhor no GitHub.`);

let { resumo, porque = "", teste = "" } = args;
if (!prAberto && interativo) {
  if (!resumo.length) resumo = await pedeLinhas("O que muda?");
  if (!porque) porque = await pergunta("\nPor que essa mudança? ");
  if (!teste) teste = await pergunta("\nComo alguém confere que funciona? ");
}

// De onde a branch nova parte: da main do GitHub quando o que está aqui já está lá (ou é igual
// a ela), para o PR mostrar só a mudança nova; senão daqui mesmo, levando os commits locais.
const igualAMain = gitOk("diff", "--quiet", alvo, "HEAD");
const atrasNaMain = gitOk("merge-base", "--is-ancestor", "HEAD", alvo);
const partida = igualAMain || atrasNaMain ? alvo : "HEAD";
const branch = prAberto ? origem : branchLivre(`${tipo}/${slug(titulo) || "mudanca"}`);

console.log("\nVou fazer o seguinte:");
if (!prAberto) console.log(`  • criar a branch ${branch}`);
if (sujo) console.log(`  • commit: ${assunto}`);
console.log(prAberto ? `  • atualizar o PR #${prAberto.number}` : `  • abrir um pull request para a ${base}${args.rascunho ? " (rascunho)" : ""}`);
if (args.merge) console.log("  • fazer o merge (squash) e apagar a branch");

if (interativo && !args.sim) {
  const r = (await pergunta("\nPode ir? [S/n] ")).toLowerCase();
  if (r && !r.startsWith("s")) falha("Cancelado; nada foi alterado.");
}
rl?.close();

// --- branch, commit, envio ------------------------------------------------------------------

if (!prAberto) {
  const r = roda("git", ["checkout", "--quiet", "--no-track", "-b", branch, partida], { tolera: true });
  if (!r.ok) falha(`Não consegui criar a branch a partir da ${base} atual:\n${r.erro}\nAtualize sua branch (git pull) e tente de novo.`);
}

if (sujo) {
  git("add", "-A");
  const segredos = git("diff", "--cached", "--name-only", "--diff-filter=AM").split("\n").filter((f) => SEGREDO.test(f));
  if (segredos.length) {
    git("reset", "--quiet");
    falha(`Parei antes do commit: estes arquivos parecem ter senhas ou chaves:\n  ${segredos.join("\n  ")}\nColoque-os no .gitignore.`);
  }
  const mensagem = ["-m", assunto];
  if (porque) mensagem.push("-m", porque);
  if (args.rodape) mensagem.push("-m", args.rodape);
  git("commit", "--quiet", ...mensagem);
}

git("push", "--quiet", "-u", REMOTO, branch);

let pr = prAberto;
if (!pr) {
  const arquivos = git("diff", "--stat", `${alvo}...HEAD`);
  const criar = ["pr", "create", "--base", base, "--head", branch, "--title", assunto, "--body-file", "-"];
  if (args.rascunho) criar.push("--draft");
  const url = roda("gh", criar, { entrada: corpoDoPr({ resumo, porque, teste, arquivos }) }).saida.split("\n").pop();
  pr = JSON.parse(gh("pr", "view", url, "--json", "number,url,title"));
  console.log(`\n✔ Pull request #${pr.number} aberto: ${pr.url}`);
} else {
  console.log(`\n✔ PR #${pr.number} atualizado: ${pr.url}`);
}

// --- merge ----------------------------------------------------------------------------------

if (!args.merge) {
  if (!prAberto) console.log(`  Você ficou na branch ${branch}. Para fazer o merge depois: npm run pr -- --merge`);
  process.exit(0);
}

const unir = ["pr", "merge", pr.url, "--squash", "--subject", `${pr.title} (#${pr.number})`];
if (!prAberto) unir.push("--body", [porque, args.rodape].filter(Boolean).join("\n\n"));
gh(...unir);
console.log(`✔ Merge feito na ${base}.`);

roda("git", ["push", "--quiet", REMOTO, "--delete", branch], { tolera: true });
git("fetch", "--quiet", "--prune", REMOTO, base);

if (prAberto) {
  console.log(`  Você continua na branch ${branch}, que já pode ser apagada.`);
  process.exit(0);
}

// Volta para a branch em que você estava e a deixa igual à main. Só descarta os commits locais
// quando tudo o que havia neles entrou neste PR.
git("checkout", "--quiet", origem);
git("branch", "--quiet", "-D", branch);
if (gitOk("merge", "--quiet", "--ff-only", alvo)) {
  console.log(`✔ ${origem} atualizada.`);
} else if (partida === "HEAD" || igualAMain) {
  git("reset", "--quiet", "--hard", alvo);
  console.log(`✔ ${origem} atualizada.`);
} else {
  console.log(`! ${origem} tem commits que não entraram neste PR; atualize na mão (git pull --rebase ${REMOTO} ${base}).`);
}
