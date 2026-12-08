"use client";

import { useLayoutEffect, useRef } from "react";

/*
 * Solta a largura do conteúdo (1560 px em vez de 1200) enquanto a tela que o usa está visível.
 * Quem usa é o PageHeader com `wide`; não precisa chamar direto.
 * Não dá para fazer só com CSS (`:has`): com Cache Components o Next guarda as telas visitadas
 * escondidas na página, e uma tela larga escondida alargaria todas as outras.
 */
export function WideMain() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const main = ref.current?.closest<HTMLElement>(".ui-main");
    if (!main) return;
    main.dataset.wide = "";
    return () => {
      delete main.dataset.wide;
    };
  }, []);
  return <span ref={ref} hidden />;
}
