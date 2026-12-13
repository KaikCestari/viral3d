"use server";

import { revalidatePath } from "next/cache";
import { requestPrep } from "@/lib/store";

/** Pede ao agente para conferir e instalar de novo (`force`: reinstala até o que já estava pronto). */
export async function prepararDeNovo(form: FormData) {
  requestPrep(form.get("force") === "1");
  revalidatePath("/painel/instalacao");
}
