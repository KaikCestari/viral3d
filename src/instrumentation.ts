/** Sobe o agente junto com o app: quem roda `npm start` (ou abre o app desktop) já tem tudo funcionando. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { desktopBoot } = await import("@/lib/desktop");
  await desktopBoot();
  const { startLocalWorker, startScheduler } = await import("@/lib/worker");
  startLocalWorker();
  startScheduler();
}
