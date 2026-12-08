"use client";

import { useState } from "react";
import { SegmentedPicker } from "@/components/fluid/segmented-picker/SegmentedPicker";

/** O primeiro passo já aberto: o mesmo formulário de "Novo vídeo" do painel. */
export function CreateDialog() {
  const [topic, setTopic] = useState("Por que o céu é azul?");
  const [mode, setMode] = useState("rapido");
  const href = `/painel?tema=${encodeURIComponent(topic)}&modo=${mode}`;
  return (
    <div data-ui className="w-full max-w-[440px] rounded-[20px] bg-bg p-6 text-text shadow-soft sm:p-7">
      <div className="font-display text-[clamp(26px,2.4vw,36px)] leading-none font-bold tracking-[-0.03em]">Novo vídeo</div>
      <label className="mt-6 grid gap-2 text-[14px]">
        <span className="text-muted">Tema</span>
        <input className="input text-[17px]" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={300} />
      </label>
      <div className="mt-5 grid gap-2 text-[14px]">
        <span className="text-muted">Modo</span>
        <SegmentedPicker
          label="Modo"
          value={mode}
          onChange={setMode}
          options={[
            { value: "rapido", label: "Rápido · 40 s" },
            { value: "caprichado", label: "Caprichado · 75 s" },
          ]}
        />
      </div>
      <a href={href} className="btn mt-7 h-[52px] w-full">
        Criar no meu Viral3D
      </a>
      <p className="mt-3 text-[14px] text-muted">Abre o painel do Viral3D instalado neste computador.</p>
    </div>
  );
}
