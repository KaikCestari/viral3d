import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/panel/ui";
import { getChat } from "@/lib/modelos";
import { aiStatus, panelSession } from "@/lib/panel-data";
import { ModeloChatView } from "./chat";

export const metadata = { title: "Crie seu modelo · Viral3D" };

export default function CriarModeloPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  return (
    <>
      <PageHeader wide back={{ href: "/painel/modelos", label: "Modelos" }} title="Crie seu modelo" description="Conte como é o vídeo que você quer fazer sempre. A IA monta o modelo e ele passa a aparecer na hora de criar um vídeo." />
      <Suspense fallback={<Skeleton className="h-[480px] rounded-xl" />}>
        <Conversa searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conversa({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  await panelSession();
  const chat = /^[0-9a-f-]{36}$/.test(c ?? "") ? getChat(c) : null;
  return <ModeloChatView key={chat?.id ?? "nova"} initial={chat} online={aiStatus().online} />;
}
