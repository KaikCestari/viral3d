// Renderizador do Viral3D: baixado pelo programa de conexão e executado no computador do usuário.
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
const [propsFile, out] = process.argv.slice(2);
const inputProps = JSON.parse(fs.readFileSync(propsFile, "utf8"));
const dir = path.dirname(fileURLToPath(import.meta.url)); // funciona também no Windows
await ensureBrowser();
const serveUrl = await bundle({ entryPoint: path.join(dir, process.env.ENTRY_DIR || "render", "index.jsx"), publicDir: path.join(dir, process.env.ENTRY_DIR || "render", "public") });
const composition = await selectComposition({ serveUrl, id: "Viral3D", inputProps });
let last = -1;
await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: out, inputProps, concurrency: Number(process.env.RENDER_CONCURRENCY || 2), timeoutInMilliseconds: 180000, chromiumOptions: { gl: process.env.RENDER_GL || "angle" }, onProgress: ({ progress }) => { const p = Math.floor(progress * 10); if (p !== last) { last = p; process.stdout.write(`@@PROGRESS@@${p * 10}\n`); } } });
process.stdout.write("@@DONE@@\n");
