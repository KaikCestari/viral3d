"use server";

import { recentEvents } from "@/lib/store";

export async function eventsAfter(id: number) {
  return recentEvents(200).filter((e) => e.id > id);
}
