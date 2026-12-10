"use client";

import type { ReactNode } from "react";
import { SpringButton } from "@/components/fluid/spring-button/SpringButton";

export function JumpButton({ to, variant, children }: { to: `#${string}`; variant?: "solid" | "quiet"; children: ReactNode }) {
  return (
    <SpringButton variant={variant} onClick={() => { window.location.hash = to; }}>
      {children}
    </SpringButton>
  );
}
