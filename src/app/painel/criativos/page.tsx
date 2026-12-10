import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/panel/ui";
import { CRIATIVO_CORES, CRIATIVO_TIPOS, criativos } from "@/lib/criativos";
import { panelSession } from "@/lib/panel-data";
import { Criativos } from "./client";

export default function CriativosPage() {
  return (
    <>
      <PageHeader title="Criativos" description="Artes prontas para postar: post, carrossel e story. Você diz o tema; a IA do seu computador escreve e o Viral3D desenha com as mesmas peças 3D dos vídeos." />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <Lista />
      </Suspense>
    </>
  );
}

async function Lista() {
  await panelSession();
  return <Criativos initial={criativos()} tipos={CRIATIVO_TIPOS.map(({ id, name, desc }) => ({ id, name, desc }))} cores={CRIATIVO_CORES} />;
}
