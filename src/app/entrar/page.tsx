import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/logo";
import { Icon } from "@/components/panel/icons";
import { Skeleton } from "@/components/panel/ui";
import { passwordRequired } from "@/lib/access";
import { LoginForm } from "./form";

export const metadata = { title: "Entrar · Viral3D" };

export default function Entrar({ searchParams }: PageProps<"/entrar">) {
  return (
    <main className="panel grid min-h-dvh bg-bg px-4 pt-[max(24px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="mx-auto grid w-full max-w-[380px] content-start gap-6 py-4 sm:content-center sm:gap-8 sm:py-8">
        <Logo />
        <section aria-labelledby="entrar-titulo" className="ui-card ui-card-md grid gap-6">
          <div>
            <span aria-hidden className="mb-4 grid size-10 place-items-center rounded-lg border border-edge2 bg-s2 text-fg2">
              <Icon name="lock" size={18} />
            </span>
            <h1 id="entrar-titulo" className="ui-title">Entrar no painel</h1>
            <p className="mt-1.5 text-body text-fg2">Este Viral3D está protegido por senha. Digite a senha para abrir o painel neste aparelho.</p>
          </div>
          <Suspense fallback={<FormSkeleton />}>
            <Gate searchParams={searchParams} />
          </Suspense>
        </section>
        <p className="flex items-start gap-2 px-1 text-cap text-fg3">
          <Icon name="key" size={14} className="mt-px flex-none" />
          <span>
            É a senha de <code className="ui-num text-fg2">VIRAL3D_SENHA</code>, na configuração do computador onde o Viral3D roda. O acesso fica guardado neste navegador por 30 dias.
          </span>
        </p>
      </div>
    </main>
  );
}

function FormSkeleton() {
  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-9 w-full rounded-lg max-sm:h-11" />
      </div>
      <Skeleton className="h-9 w-full rounded-lg max-sm:h-11" />
    </div>
  );
}

async function Gate({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  await connection();
  // sem senha configurada o painel é aberto (só neste computador)
  if (!passwordRequired()) redirect("/painel");
  const next = (await searchParams).next;
  return <LoginForm next={typeof next === "string" ? next : "/painel"} />;
}
