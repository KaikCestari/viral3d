"use client";

import type { ReactNode } from "react";
import { SpringButton } from "@/components/fluid/spring-button/SpringButton";

/** Botão de mola que leva a uma seção da página (o endereço ganha a âncora, como num link). */
export function JumpButton({ to, variant, children }: { to: `#${string}`; variant?: "solid" | "quiet"; children: ReactNode }) {
  return (
    <SpringButton variant={variant} onClick={() => { window.location.hash = to; }}>
      {children}
    </SpringButton>
  );
}
