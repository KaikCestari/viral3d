"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "@/components/panel/client";
import { Checkbox, Field, Input, Segmented, Textarea } from "@/components/panel/form";
import { Icon, type IconName } from "@/components/panel/icons";
import { Button, EmptyState, Notice, Spinner, cx } from "@/components/panel/ui";
import { createPost, type FormState } from "../actions";

/** `poster_url`: capa do vídeo (agente 8 em diante); sem ela, a miniatura é o quadro de 2 s do vídeo. */
export type LibraryItem = { id: string; topic: string; style: string; media_path: string; video_url: string | null; poster_url: string | null; caption: string };

const TARGETS: { id: string; label: string; provider: string; icon: IconName }[] = [
  { id: "instagram", label: "Instagram Reels", provider: "meta", icon: "instagram" },
  { id: "facebook", label: "Facebook", provider: "meta", icon: "facebook" },
  { id: "tiktok", label: "TikTok", provider: "tiktok", icon: "tiktok" },
  { id: "youtube", label: "YouTube Shorts", provider: "youtube", icon: "youtube" },
];
const CAPTION_MAX = 2200;

export function Composer({ library, connected, disabled, initialVideoId }: { library: LibraryItem[]; connected: string[]; disabled: boolean; /** vídeo que já vem escolhido (?video= vindo do estúdio) */ initialVideoId?: string }) {
  const first = library.find((v) => v.id === initialVideoId) ?? library[0] ?? null;
  const [state, action, pending] = useActionState<FormState, FormData>(createPost, {});
  const [source, setSource] = useState<"library" | "upload">(library.length ? "library" : "upload");
  const [picked, setPicked] = useState<LibraryItem | null>(first);
  const [upload, setUpload] = useState<{ path: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [caption, setCaption] = useState(first?.caption ?? "");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [over, setOver] = useState(false);
  const [sentWhen, setSentWhen] = useState<"now" | "later">("now");
  const seen = useRef(state);

  const mediaPath = source === "library" ? picked?.media_path : upload?.path;

  useEffect(() => {
    if (state === seen.current) return; // a tela voltou a aparecer: não repete o recado
    seen.current = state;
    if (state.ok) toast(sentWhen === "now" ? "Enviado. O resultado de cada rede aparece no histórico." : "Postagem agendada", { tone: "ok" });
  }, [state, sentWhen]);

  async function onFile(file: File) {
    setUploadError("");
    if (!file.type.startsWith("video/")) return setUploadError("Envie um arquivo de vídeo (MP4).");
    if (file.size > 500 * 1024 * 1024) return setUploadError("Arquivo grande demais (máximo 500 MB).");
    setUploading(true);
    // vai para a pasta dados/media deste computador
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/media/upload", { method: "POST", body }).catch(() => null);
    const json = (await res?.json().catch(() => null)) as { path?: string; name?: string; error?: string } | null;
    setUploading(false);
    if (!res?.ok || !json?.path) return setUploadError(json?.error ?? "Não consegui enviar o arquivo.");
    setUpload({ path: json.path, name: file.name });
  }

  return (
    <form action={action} onSubmit={() => setSentWhen(when)} className="grid grid-cols-1 gap-5">
      <input type="hidden" name="media_path" value={mediaPath ?? ""} />
      <input type="hidden" name="video_id" value={source === "library" ? (picked?.id ?? "") : ""} />
      <input type="hidden" name="when" value={when} />

      {/* 1. vídeo */}
      <Field label="Vídeo" group>
        <div className="grid grid-cols-1 gap-3">
          <Segmented
            label="De onde vem o vídeo"
            value={source}
            onChange={setSource}
            className="justify-self-start max-sm:w-full"
            options={[
              { value: "library", label: "Da biblioteca" },
              { value: "upload", label: "Enviar arquivo" },
            ]}
          />
          {source === "library" ? (
            library.length ? (
              <div role="radiogroup" aria-label="Vídeo da biblioteca" className="ui-list max-h-[268px] overflow-y-auto bg-transparent">
                {library.map((v) => {
                  const on = picked?.id === v.id;
                  return (
                    <label key={v.id} className={cx("ui-row cursor-pointer py-2.5", on ? "bg-[rgb(244_244_245/0.05)]" : "hover:bg-[rgb(244_244_245/0.03)]")}>
                      <input
                        type="radio"
                        name="composer-video"
                        checked={on}
                        onChange={() => {
                          setPicked(v);
                          setCaption(v.caption);
                        }}
                        className="size-4 flex-none cursor-pointer appearance-none rounded-full border border-edge3 transition checked:border-fg checked:bg-fg checked:shadow-[inset_0_0_0_3.5px_var(--color-s1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
                      />
                      <span aria-hidden className="relative grid h-10 w-[23px] flex-none place-items-center overflow-hidden rounded-[5px] border border-edge2 bg-s2 text-fg3">
                        {v.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- capa do vídeo pronto, servida por /api/media
                          <img src={v.poster_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
                        ) : v.video_url ? (
                          <video src={`${v.video_url}#t=2`} muted playsInline preload="metadata" tabIndex={-1} className="absolute inset-0 size-full object-cover" />
                        ) : (
                          <Icon name="play" size={10} />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-fg">{v.topic}</span>
                        <span className="block truncate text-cap text-fg3">{v.style}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon="film"
                align="start"
                title="Nenhum vídeo pronto ainda"
                action={
                  <Button type="button" size="sm" icon="upload" onClick={() => setSource("upload")}>
                    Enviar um arquivo
                  </Button>
                }
              >
                Rode a etapa de animação na produção ou envie um MP4 deste aparelho.
              </EmptyState>
            )
          ) : (
            <div className="grid grid-cols-1 gap-2">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(false);
                  const f = e.dataTransfer.files[0];
                  if (f) onFile(f);
                }}
                className={cx(
                  "flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors",
                  over ? "border-fg/60 bg-s2" : "border-edge2 bg-[rgb(244_244_245/0.02)] hover:border-edge3",
                  uploading && "cursor-progress",
                )}
              >
                <input type="file" accept="video/*" className="sr-only" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} disabled={disabled || uploading} />
                <span className={cx("grid size-10 flex-none place-items-center rounded-lg border border-edge2 bg-s2", upload && !uploading ? "text-ok" : "text-fg2")}>
                  {uploading ? <Spinner size={18} /> : <Icon name={upload ? "check" : "upload"} size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium text-fg">{uploading ? "Enviando…" : upload ? upload.name : "Escolher um MP4 vertical"}</span>
                  <span className="block text-cap text-fg3">{uploading ? "Não feche esta tela." : upload ? "Escolha outro arquivo para trocar." : "Escolha o arquivo ou arraste para cá. Até 500 MB."}</span>
                </span>
              </label>
              {uploadError && (
                <p role="alert" className="flex items-center gap-1.5 text-cap text-danger">
                  <Icon name="alert" size={12} />
                  {uploadError}
                </p>
              )}
            </div>
          )}
        </div>
      </Field>

      {/* 2. texto */}
      <Field label="Título" hint="Usado no YouTube." optional>
        <Input name="title" placeholder="Título do vídeo" maxLength={100} defaultValue={picked?.topic ?? ""} key={picked?.id ?? "x"} />
      </Field>
      <Field label="Legenda" hint={<span className="ui-num">{caption.length.toLocaleString("pt-BR")} / {CAPTION_MAX.toLocaleString("pt-BR")}</span>}>
        <Textarea name="caption" rows={5} placeholder="Legenda do post, com as hashtags" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={CAPTION_MAX} />
      </Field>

      {/* 3. redes */}
      <Field label="Redes" group>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {TARGETS.map((t) => {
            const ok = connected.includes(t.provider);
            return (
              <Checkbox
                key={t.id}
                name={`target_${t.id}`}
                disabled={!ok}
                label={
                  <span className="flex items-center gap-2">
                    <Icon name={t.icon} size={14} className={ok ? "text-fg2" : "text-fg4"} />
                    <span className={ok ? undefined : "text-fg3"}>{t.label}</span>
                  </span>
                }
                description={
                  ok ? undefined : (
                    <>
                      Não conectada.{" "}
                      <Link href="/painel/conectores" className="font-medium text-fg2 underline underline-offset-2 hover:text-fg">
                        Conectar
                      </Link>
                    </>
                  )
                }
              />
            );
          })}
        </div>
      </Field>

      {/* 4. quando */}
      <Field label="Quando" group hint={when === "later" ? "Horário de Brasília." : undefined}>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Quando"
            value={when}
            onChange={setWhen}
            className="max-sm:w-full"
            options={[
              { value: "now", label: "Postar agora" },
              { value: "later", label: "Agendar" },
            ]}
          />
          {when === "later" && <Input type="datetime-local" name="scheduled_at" required aria-label="Data e hora" className="w-auto min-w-[220px] max-sm:w-full" />}
        </div>
      </Field>

      {pending && when === "now" && (
        <Notice tone="running" title="Publicando nas redes">
          Pode levar alguns minutos. Não feche esta tela.
        </Notice>
      )}
      {state.error && !pending && <Notice tone="error">{state.error}</Notice>}

      <div className="flex flex-wrap items-center gap-3 border-t border-edge pt-4">
        <Button type="submit" variant="primary" icon={when === "now" ? "send" : "calendar"} loading={pending} disabled={disabled || !mediaPath} className="max-sm:w-full">
          {pending ? (when === "now" ? "Publicando…" : "Agendando…") : when === "now" ? "Publicar agora" : "Agendar postagem"}
        </Button>
        {!mediaPath && !pending && <span className="text-cap text-fg3">{source === "upload" ? "Envie um arquivo para continuar." : "Escolha um vídeo para continuar."}</span>}
      </div>
    </form>
  );
}
