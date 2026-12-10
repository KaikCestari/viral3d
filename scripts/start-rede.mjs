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
// vale a senha do .env.local ou a definida no painel (Conta › Acesso), guardada em dados/acesso.json
let pelaConta = false;
try {
  const acesso = JSON.parse(fs.readFileSync(path.join(process.env.VIRAL3D_DATA ?? "dados", "acesso.json"), "utf8"));
  pelaConta = typeof acesso.hash === "string" && acesso.hash.length > 0;
} catch { /* sem senha pelo painel */ }
if (!process.env.VIRAL3D_SENHA?.trim() && !pelaConta) {
  console.error("✕ Defina uma senha em Conta › Acesso (ou VIRAL3D_SENHA no .env.local) antes de abrir o Viral3D para a rede.");
  process.exit(1);
}
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"], { stdio: "inherit" });
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
