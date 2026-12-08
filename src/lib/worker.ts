import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, localSecret } from "@/lib/db";

const g = globalThis as unknown as { __viral3dWorker?: ChildProcess | "off"; __viral3dCron?: NodeJS.Timeout };

/** Publica as postagens agendadas. Roda dentro do app, a cada minuto. */
export function startScheduler() {
  if (g.__viral3dCron) return;
  let running = false;
  g.__viral3dCron = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const { publishDue } = await import("@/lib/social");
      await publishDue();
    } catch (e) {
      console.error("[viral3d] agendador:", e);
    } finally {
      running = false;
    }
  }, 60_000);
  g.__viral3dCron.unref();
}

/**
 * Roda public/agent.mjs em modo "local" como processo filho. Se ele cair, sobe de novo.
 * VIRAL3D_AGENT=off desliga (por exemplo, quando a IA roda em outro computador).
 */
export function startLocalWorker() {
  if (g.__viral3dWorker || process.env.VIRAL3D_AGENT === "off") return;
  const script = path.join(process.cwd(), "public", "agent.mjs");
  if (!fs.existsSync(script)) return;
  const port = process.env.PORT || "3000";
  const env = {
    ...process.env,
    VIRAL3D_URL: `http://127.0.0.1:${port}`,
    VIRAL3D_TOKEN: localSecret(),
    VIRAL3D_HOME: path.join(/*turbopackIgnore: true*/ DATA_DIR, "agente"),
    // o agente vigia o stdin (um pipe aberto por este processo): se o servidor morrer, ele sai junto
    VIRAL3D_PARENT_WATCH: "1",
  };

  let restarts = 0;
  const start = () => {
    const child = spawn(process.execPath, ["--no-warnings", script, "local"], { env, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
    child.stdin?.on("error", () => {}); // nada é escrito nele; só fecha quando este processo termina
    g.__viral3dWorker = child;
    const startedAt = Date.now();
    child.on("exit", (code) => {
      if (g.__viral3dWorker !== child) return;
      g.__viral3dWorker = undefined;
      if (Date.now() - startedAt > 60_000) restarts = 0;
      if (++restarts > 5) return console.error(`[viral3d] o agente local parou (código ${code}); reinicie o app.`);
      setTimeout(start, 3000 * restarts);
    });
  };
  start();
  const stop = () => {
    const child = g.__viral3dWorker;
    g.__viral3dWorker = "off";
    if (!child || child === "off" || child.exitCode !== null) return;
    // no Windows, kill() derruba só o agente; o taskkill /T leva junto o que ele abriu (Claude, Codex, render)
    if (process.platform === "win32" && child.pid) {
      const r = spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true, timeout: 5000 });
      if (r.status === 0) return;
    }
    child.kill();
  };
  process.once("exit", stop);
  process.once("SIGINT", () => { stop(); process.exit(0); });
  process.once("SIGTERM", () => { stop(); process.exit(0); });
}
