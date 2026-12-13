import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { passwordRequired } from "@/lib/access";
import { LoginScreen } from "./form";

export const metadata = { title: "Entrar · Viral3D" };

export default function Entrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <Suspense fallback={<main className="panel min-h-dvh bg-bg" />}>
      <Gate searchParams={searchParams} />
    </Suspense>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  await connection();
  // sem senha configurada o painel é aberto (só neste computador)
  if (!passwordRequired()) redirect("/painel");
  const next = (await searchParams).next;
  return <LoginScreen next={typeof next === "string" ? next : "/painel"} />;
}
