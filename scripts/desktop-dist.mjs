// Gera os instaladores do sistema em que você está, em dist-desktop/.
//
//   node scripts/desktop-dist.mjs               monta o servidor e gera os instaladores
//   node scripts/desktop-dist.mjs --no-build    reaproveita o servidor já montado
//
// No Linux, o .deb e o .rpm dependem de ferramentas que nem toda distribuição traz. Fora do CI, o que não
// dá para gerar na sua máquina é pulado com um aviso (AppImage e tar.gz saem sempre). No CI nada é pulado:
// se faltar ferramenta, o build falha.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(file, argv) {
  const r = spawnSync(process.execPath, [file, ...argv], { cwd: ROOT, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run(path.join(ROOT, "scripts", "desktop-stage.mjs"), process.argv.slice(2));

const builderArgs = ["--publish", "never"];
if (process.platform === "linux" && !process.env.CI) {
  const onPath = (name) => (process.env.PATH ?? "").split(path.delimiter).some((dir) => dir && fs.existsSync(path.join(dir, name)));
  // .deb e .rpm são feitos pelo fpm que o electron-builder baixa; o Ruby que vem nele precisa da libcrypt.so.1
  const ldconfig = ["/sbin/ldconfig", "/usr/sbin/ldconfig"].find((file) => fs.existsSync(file));
  const libs = ldconfig ? (spawnSync(ldconfig, ["-p"], { encoding: "utf8" }).stdout ?? "") : null;
  const fpmRuns = libs === null || libs.includes("libcrypt.so.1");

  const targets = ["AppImage", "tar.gz"];
  const skipped = [];
  if (fpmRuns) targets.push("deb");
  else skipped.push(".deb e .rpm: falta a libcrypt.so.1 (no Fedora: sudo dnf install libxcrypt-compat)");
  if (fpmRuns && onPath("rpmbuild")) targets.push("rpm");
  else if (fpmRuns) skipped.push(".rpm: falta o rpmbuild (Fedora: sudo dnf install rpm-build · Ubuntu/Debian: sudo apt install rpm)");

  for (const line of skipped) console.warn(`! pulando ${line}`);
  builderArgs.unshift("--linux", ...targets);
}

run(path.join(ROOT, "node_modules", "electron-builder", "cli.js"), builderArgs);
