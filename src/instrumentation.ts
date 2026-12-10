/** Sobe o agente junto com o app (`npm start` ou app desktop). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  // site público só com a landing: sem banco, sem agente e sem agendador
  if (process.env.VIRAL3D_SITE === "landing") return;
  const { desktopBoot } = await import("@/lib/desktop");
  await desktopBoot();
  const { startLocalWorker, startScheduler } = await import("@/lib/worker");
  startLocalWorker();
  startScheduler();
}
