// Gera a biblioteca de ícones do renderizador a partir do Phosphor Icons (MIT), peso "fill".
// Uso: node scripts/gerar-icones.mjs <pasta com node_modules/@phosphor-icons/core>
// Grava public/agent-render/icones/ph.json (desenho e palavras-chave de cada ícone) e nomes.js (a lista de
// nomes, lida pelo servidor para a IA escolher). Depois rode: node scripts/render-preview.mjs manifest
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const origem = path.join(path.resolve(process.argv[2] ?? "."), "node_modules", "@phosphor-icons", "core");
const { icons } = await import(pathToFileURL(path.join(origem, "dist", "index.mjs")).href);
const saida = path.join(RAIZ, "public", "agent-render", "icones");
fs.mkdirSync(saida, { recursive: true });

const lib = {};
for (const icone of icons) {
  const arquivo = path.join(origem, "assets", "fill", `${icone.name}-fill.svg`);
  if (!fs.existsSync(arquivo)) continue;
  const svg = fs.readFileSync(arquivo, "utf8");
  const d = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  // só caminhos: um ícone com círculo, retângulo ou polígono solto não entraria inteiro
  if (!d.length || /<(circle|rect|ellipse|polygon|polyline|line)\b/.test(svg)) continue;
  const tags = [...new Set((icone.tags ?? []).map((t) => String(t).toLowerCase().replace(/[^a-z0-9 ]/g, "").trim()).filter((t) => t && t !== "new"))];
  lib[icone.name] = { d, t: tags.join(" ") };
}
const nomes = Object.keys(lib).sort();
fs.writeFileSync(path.join(saida, "ph.json"), JSON.stringify(Object.fromEntries(nomes.map((n) => [n, lib[n]]))));
fs.writeFileSync(
  path.join(saida, "nomes.js"),
  `// Gerado por scripts/gerar-icones.mjs a partir do Phosphor Icons ${JSON.parse(fs.readFileSync(path.join(origem, "package.json"), "utf8")).version} (MIT). Não edite à mão.\nexport const ICONES = ${JSON.stringify(nomes)};\n`,
);
fs.copyFileSync(path.join(origem, "LICENSE"), path.join(saida, "LICENSE-phosphor.txt"));
console.log(`${nomes.length} ícones em ${saida}`);
