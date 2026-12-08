import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Badge, PageHeader, Skeleton } from "@/components/panel/ui";
import { formatOf, type SkillSlug } from "@/lib/content";
import { aiStatus, panelSession, studioData } from "@/lib/panel-data";
import { EDITABLE } from "@/lib/skills-ai";
import { Studio, VideoControls } from "./studio";

// no modo reserva (AI_SERVER_FALLBACK) a etapa roda dentro da ação e pode levar mais de um minuto
export const maxDuration = 300;

const BACK = { href: "/painel", label: "Produção" };

export default function VideoPage({ params }: PageProps<"/painel/video/[id]">) {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <VideoStudio params={params} />
    </Suspense>
  );
}

async function VideoStudio({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await panelSession();
  const data = studioData(id);
  if (!data) notFound();
  const status = aiStatus();
  const { video } = data;
  const format = formatOf(video.format);
  const created = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" }).format(new Date(video.created_at)).replace(".", "");

  return (
    <>
      <PageHeader
        wide
        back={BACK}
        title={video.topic}
        // no celular, os controles ocupam a linha toda (a IA encolhe, o interruptor não)
        className="max-sm:[&>div:last-child]:w-full"
        meta={
          <>
            <Badge icon={format.render === "3d" ? "cube" : "type"}>{format.name}</Badge>
            <Badge icon="palette">{video.style}</Badge>
            <Badge icon={video.mode === "caprichado" ? "sparkles" : "bolt"}>{video.mode === "caprichado" ? "Caprichado" : "Rápido"}</Badge>
            {video.handle && <Badge icon="at">{video.handle.replace(/^@/, "")}</Badge>}
            <Badge icon="calendar" title={`Criado em ${new Date(video.created_at).toLocaleString("pt-BR")}`}>{created}</Badge>
          </>
        }
      >
        <VideoControls videoId={video.id} ai={video.ai} autopilot={video.autopilot} status={status} />
      </PageHeader>
      <Studio data={data} status={status} editable={EDITABLE as SkillSlug[]} />
    </>
  );
}

/** O que aparece enquanto o estúdio abre: a mesma grade, em cinza. */
function StudioSkeleton() {
  return (
    <>
      <PageHeader
        wide
        back={BACK}
        title={<Skeleton className="h-7 w-80 max-w-full" />}
        meta={
          <>
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-16" />
          </>
        }
      />
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px] xl:grid-cols-[248px_minmax(0,1fr)_300px] xl:gap-6" aria-busy="true" aria-label="Abrindo o estúdio">
        <div className="hidden gap-1 rounded-xl border border-edge bg-s1 p-2 xl:grid">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2.5">
              <Skeleton className="size-5" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ))}
        </div>
        <div className="flex gap-2 overflow-hidden md:col-span-2 xl:hidden">
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-32 flex-none rounded-lg" />)}
        </div>
        <div className="grid content-start gap-4 rounded-xl border border-edge bg-s1 p-5">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full max-w-md" />
          <Skeleton className="mt-4 h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="hidden md:block">
          <Skeleton className="aspect-[9/16] w-full rounded-xl" />
        </div>
      </div>
    </>
  );
}
