// Abre o Viral3D para a rede (servidor/VPS). Só sobe se houver senha.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

for (const f of [".env.local", ".env"]) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
// vale uma conta já criada (dados/contas.json), a senha antiga do painel (dados/acesso.json) ou VIRAL3D_SENHA:
// sem nada disso, qualquer um na rede criaria a primeira conta
const dados = process.env.VIRAL3D_DATA ?? "dados";
const tem = (arquivo, ok) => {
  try {
    return ok(JSON.parse(fs.readFileSync(path.join(dados, arquivo), "utf8")));
  } catch {
    return false;
  }
};
const protegido =
  Boolean(process.env.VIRAL3D_SENHA?.trim()) ||
  tem("contas.json", (j) => Array.isArray(j.contas) && j.contas.length > 0) ||
  tem("acesso.json", (j) => typeof j.hash === "string" && j.hash.length > 0);
if (!protegido) {
  console.error("✕ Crie sua conta abrindo o Viral3D neste computador (npm start) ou defina VIRAL3D_SENHA no .env.local antes de abrir para a rede.");
  process.exit(1);
}
// VIRAL3D_REDE: desliga o "Esqueci a senha" (que só vale no próprio computador)
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"], { stdio: "inherit", env: { ...process.env, VIRAL3D_REDE: "1" } });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
