import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/panel/ui";
import { panelSession } from "@/lib/panel-data";
import { steps, videoRows } from "@/lib/store";
import { LibraryView } from "../views/library";

export default function BibliotecaPage() {
  return (
    <Suspense fallback={<LibrarySkeleton />}>
      <Biblioteca />
    </Suspense>
  );
}

async function Biblioteca() {
  await panelSession();
  const videos = videoRows();
  // duração do vídeo final, para o selo sobre a capa (só dos prontos)
  const durations: Record<string, number> = {};
  for (const v of videos) {
    if (!v.pronto) continue;
    const out = steps(v.id).find((s) => s.skill === "animacao")?.output as { duration_seconds?: unknown } | undefined;
    if (typeof out?.duration_seconds === "number" && Number.isFinite(out.duration_seconds)) durations[v.id] = out.duration_seconds;
  }
  return <LibraryView videos={videos} durations={durations} />;
}

function LibrarySkeleton() {
  return (
    <div aria-busy="true" aria-label="Abrindo a biblioteca">
      <PageHeader title="Biblioteca" description="Vídeos prontos para baixar e postar, e os que ainda estão em produção." />
      <Skeleton className="mb-3 h-5 w-24" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-edge bg-s1">
            <Skeleton className="aspect-[9/16] w-full rounded-none" />
            <div className="grid gap-2 p-3">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
