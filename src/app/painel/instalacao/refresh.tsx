"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Atualiza a tela enquanto algo está instalando (ou o agente ainda não deu sinal). */
export function Refresh({ every = 4000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every);
    return () => clearInterval(t);
  }, [every, router]);
  return null;
}
