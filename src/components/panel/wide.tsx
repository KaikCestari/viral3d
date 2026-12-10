"use client";

import { useLayoutEffect, useRef } from "react";

/*
 * Solta a largura do conteúdo enquanto a tela está visível. Não dá só com CSS (`:has`): o Next guarda as telas
 * visitadas escondidas na página, e uma tela larga escondida alargaria todas as outras.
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
