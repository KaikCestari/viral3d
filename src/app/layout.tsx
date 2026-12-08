import type { Metadata } from "next";
import { Figtree, JetBrains_Mono, League_Spartan } from "next/font/google";
import "./globals.css";

const sans = Figtree({ variable: "--font-sans-v", subsets: ["latin"], weight: ["400", "500", "600"] });
const display = League_Spartan({ variable: "--font-display-v", subsets: ["latin"], weight: ["600", "700"] });
const mono = JetBrains_Mono({ variable: "--font-mono-v", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Viral3D · app grátis que transforma um tema em vídeo narrado em 3D",
  description: "App grátis para Windows, macOS e Linux: escreva um tema e o Viral3D pesquisa, roteiriza, narra com voz neural, legenda e anima o vídeo vertical em 3D.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${display.variable} ${mono.variable} antialiased`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
