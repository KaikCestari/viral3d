"use server";

import { revalidatePath } from "next/cache";
import { createCriativo, criativos, deleteCriativo, retryCriativo } from "@/lib/criativos";
import type { Criativo } from "@/lib/panel-types";

const ID = /^[0-9a-f-]{36}$/;
const idOf = (v: unknown) => (typeof v === "string" && ID.test(v) ? v : null);

/** Põe o criativo na fila do computador: a IA escreve e o renderizador desenha. */
export async function newCriativo(input: { topic: string; tipo: string; cor: string; arroba: string }): Promise<{ list?: Criativo[]; error?: string }> {
  const r = createCriativo({ topic: String(input?.topic ?? ""), tipo: String(input?.tipo ?? ""), cor: String(input?.cor ?? ""), arroba: String(input?.arroba ?? "") });
  if ("fail" in r) return { error: r.fail };
  revalidatePath("/painel/criativos");
  return { list: criativos() };
}

export async function criativosState(): Promise<Criativo[]> {
  return criativos();
}

export async function retryCriativoAction(id: string): Promise<Criativo[]> {
  const ok = idOf(id);
  if (ok) retryCriativo(ok);
  return criativos();
}

export async function removeCriativo(id: string): Promise<Criativo[]> {
  const ok = idOf(id);
  if (ok) deleteCriativo(ok);
  revalidatePath("/painel/criativos");
  return criativos();
}
