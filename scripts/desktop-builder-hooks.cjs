// Ganchos do electron-builder (ver electron-builder.yml).
"use strict";
const fs = require("node:fs");
const path = require("node:path");

/**
 * Devolver false avisa o electron-builder de que os node_modules são por nossa conta. Sem isso ele não
 * acha dependências em desktop/ (o app não tem nenhuma), sobe para a raiz do projeto e põe o node_modules
 * inteiro do site (centenas de MB) dentro do app.asar. O servidor já vai pronto em extraResources.
 */
exports.beforeBuild = async function beforeBuild() {
  return false;
};

/**
 * Roda depois de montar a pasta do app e antes de gerar os instaladores. Confere se o servidor foi inteiro
 * para dentro do pacote (o electron-builder filtra pastas node_modules em alguns casos), completa o que
 * faltar a partir de dist-desktop/stage e barra qualquer coisa pessoal de quem montou.
 */
exports.afterPack = async function afterPack(context) {
  const stage = path.join(context.packager.projectDir, "dist-desktop", "stage");
  const resources =
    context.electronPlatformName === "darwin"
      ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources")
      : path.join(context.appOutDir, "resources");
  const bundle = path.join(resources, "viral3d");

  const needed = ["server/server.js", "server/node_modules/next/package.json", "server/public/agent.mjs", "server/.next-desktop/BUILD_ID", "server/.next-desktop/static"];
  if (fs.existsSync(path.join(stage, "npm", "bin", "npm-cli.js"))) needed.push("npm/bin/npm-cli.js", "npm/node_modules");

  const missing = () => needed.filter((rel) => !fs.existsSync(path.join(bundle, rel)));
  if (missing().length) {
    console.log(`  • desktop-after-pack: completando ${missing().join(", ")}`);
    fs.cpSync(stage, bundle, { recursive: true, verbatimSymlinks: true });
  }
  const still = missing();
  if (still.length) throw new Error(`O pacote ficou sem: ${still.join(", ")}. Rode "npm run desktop:stage" e tente de novo.`);

  // o app em si são três arquivos; se o asar engordou, o node_modules do site entrou junto
  const asar = path.join(resources, "app.asar");
  const asarMb = fs.existsSync(asar) ? fs.statSync(asar).size / 1048576 : 0;
  if (asarMb > 20) throw new Error(`app.asar com ${asarMb.toFixed(0)} MB: o node_modules do projeto entrou no pacote (confira o gancho beforeBuild).`);
  if (fs.existsSync(`${asar}.unpacked`)) throw new Error("app.asar.unpacked não deveria existir: o app não tem dependências.");

  // nada pessoal de quem montou pode estar no pacote
  for (const rel of ["server/dados", "server/.env", "server/.env.local", "server/.env.production"]) {
    if (fs.existsSync(path.join(bundle, rel))) throw new Error(`O pacote contém ${rel}; abortando.`);
  }
};
