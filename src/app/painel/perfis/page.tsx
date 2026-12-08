import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/panel/ui";
import { panelSession } from "@/lib/panel-data";
import { channels } from "@/lib/store";
import { ProfilesBody } from "../views/profiles";

export default function PerfisPage() {
  return (
    <>
      <PageHeader title="Perfis" description="Cada perfil guarda o @, a cor e o estilo padrão dos vídeos de uma página." />
      <Suspense
        fallback={
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
            <div className="grid gap-3">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-40 rounded-xl" />
            </div>
            <Skeleton className="h-80 rounded-xl" />
          </div>
        }
      >
        <Perfis />
      </Suspense>
    </>
  );
}

async function Perfis() {
  await panelSession();
  return <ProfilesBody channels={channels()} />;
}
