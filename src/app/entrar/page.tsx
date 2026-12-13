import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { canResetHere, needsSetup, passwordFromEnv, setupNeedsServerPassword } from "@/lib/access";
import { currentAccount } from "@/lib/session";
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
  const raw = (await searchParams).next;
  const next = typeof raw === "string" && /^\/(?![/\\])/.test(raw) ? raw : "/painel";
  // quem já entrou vai direto
  if (!needsSetup() && (await currentAccount())) redirect(next);
  return (
    <LoginScreen
      next={next}
      setup={needsSetup()}
      serverPassword={setupNeedsServerPassword() ? (passwordFromEnv() ? "env" : "antiga") : null}
      canReset={canResetHere(await headers())}
    />
  );
}
