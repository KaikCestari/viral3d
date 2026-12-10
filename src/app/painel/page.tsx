import { Suspense } from "react";
import { aiStatus, panelSession } from "@/lib/panel-data";
import { elevenVoices } from "@/lib/elevenlabs";
import { channels, postVia, profile, socialAccounts, videoRows } from "@/lib/store";
import { modelos } from "@/lib/modelos";
import { PipelineSkeleton, PipelineView } from "./views/pipeline";

export default function Painel() {
  return (
    <Suspense fallback={<PipelineSkeleton />}>
      <Pipeline />
    </Suspense>
  );
}

async function Pipeline() {
  const { name } = await panelSession();
  // só o que a tela mostra: nada de tokens das contas vai para o navegador
  const accounts = socialAccounts().map((a) => ({ provider: a.provider, name: a.account_name ?? a.provider }));
  return (
    <PipelineView
      name={name}
      videos={videoRows()}
      channels={channels().map((c) => ({ id: c.id, handle: c.handle }))}
      defaultVoice={profile().voice}
      voices={elevenVoices()}
      modelos={modelos()}
      ai={aiStatus()}
      social={{ via: postVia(), accounts }}
    />
  );
}
