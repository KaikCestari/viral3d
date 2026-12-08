"use server";

import { recentEvents } from "@/lib/store";

/** Eventos do agente depois de um id (o console consulta a cada poucos segundos). */
export async function eventsAfter(id: number) {
  return recentEvents(200).filter((e) => e.id > id);
}
