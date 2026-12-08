import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/panel/ui";
import { panelSession } from "@/lib/panel-data";
import { elevenStatus, elevenVoices } from "@/lib/elevenlabs";
import { profile } from "@/lib/store";
import { ElevenLabsCard } from "./eleven";
import { VoiceSettings } from "./client";

export default function VozPage() {
  return (
    <>
      <PageHeader
        title="Voz"
        description="Ouça as amostras e escolha a voz padrão. Ela vem marcada em cada vídeo novo e o roteiro é escrito no idioma dela. Dá para trocar num vídeo específico na hora de criar."
      />
      <Suspense fallback={<VozSkeleton />}>
        <Voz />
      </Suspense>
    </>
  );
}

function VozSkeleton() {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-3">
        <Skeleton className="h-9 w-64 rounded-lg" />
        <Skeleton className="h-9 w-72 rounded-lg" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} className="h-[68px] rounded-xl" />
        ))}
      </div>
    </div>
  );
}

async function Voz() {
  await panelSession();
  return (
    <div className="grid gap-6">
      <ElevenLabsCard status={elevenStatus()} />
      <VoiceSettings initial={profile().voice} extra={elevenVoices()} />
    </div>
  );
}
