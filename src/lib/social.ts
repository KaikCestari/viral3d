import "server-only";
import { readMedia, signedMediaUrl } from "@/lib/media";
import * as store from "@/lib/store";

/**
 * Conectores das redes sociais. Cada rede precisa de um app criado UMA vez pelo dono do
 * Viral3D (as chaves ficam no servidor); o cliente final só clica em "Conectar".
 */
export type Provider = "meta" | "tiktok" | "youtube";
export const PROVIDERS: Provider[] = ["meta", "tiktok", "youtube"];
export const isProvider = (p: string): p is Provider => (PROVIDERS as string[]).includes(p);

const env = (k: string) => process.env[k] ?? "";
const GRAPH = `https://graph.facebook.com${process.env.META_GRAPH_VERSION ? `/${process.env.META_GRAPH_VERSION}` : ""}`;

export const providerConfigured: Record<Provider, boolean> = {
  meta: Boolean(env("META_APP_ID") && env("META_APP_SECRET")),
  tiktok: Boolean(env("TIKTOK_CLIENT_KEY") && env("TIKTOK_CLIENT_SECRET")),
  youtube: Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET")),
};

export const redirectUri = (origin: string, p: Provider) => `${origin}/api/social/${p}/callback`;

/* ------------------------------------------------------------------ login (OAuth) */
export function authorizeUrl(p: Provider, origin: string, state: string) {
  const redirect = redirectUri(origin, p);
  if (p === "meta") {
    const u = new URL(`https://www.facebook.com${process.env.META_GRAPH_VERSION ? `/${process.env.META_GRAPH_VERSION}` : ""}/dialog/oauth`);
    u.search = new URLSearchParams({
      client_id: env("META_APP_ID"),
      redirect_uri: redirect,
      response_type: "code",
      state,
      scope: ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management"].join(","),
    }).toString();
    return u.toString();
  }
  if (p === "tiktok") {
    const u = new URL("https://www.tiktok.com/v2/auth/authorize/");
    u.search = new URLSearchParams({
      client_key: env("TIKTOK_CLIENT_KEY"),
      redirect_uri: redirect,
      response_type: "code",
      scope: "user.info.basic,video.publish,video.upload",
      state,
    }).toString();
    return u.toString();
  }
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirect,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
    access_type: "offline", // devolve refresh_token
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return u.toString();
}

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: unknown; error_description?: string };
  if (!res.ok || (body as { error?: unknown }).error) {
    const e = (body as { error?: { message?: string } | string; error_description?: string });
    const msg = typeof e.error === "object" ? e.error?.message : e.error_description || (e.error as string);
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return body;
}

export type Account = {
  account_id: string | null;
  account_name: string | null;
  avatar_url: string | null;
  access_token: string;
  refresh_token: string | null;
  expires_at: string | null;
  extra: Record<string, unknown>;
};
const inSeconds = (s?: number) => (s ? new Date(Date.now() + s * 1000).toISOString() : null);

/** Troca o código da volta do login pela conta conectada. */
export async function exchangeCode(p: Provider, origin: string, code: string): Promise<Account> {
  const redirect = redirectUri(origin, p);

  if (p === "meta") {
    const app = { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET") };
    const short = await json<{ access_token: string }>(await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({ ...app, redirect_uri: redirect, code })}`));
    // o acesso inicial dura ~1 hora; este dura ~60 dias
    const long = await json<{ access_token: string; expires_in?: number }>(
      await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({ ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token })}`),
    );
    const me = await json<{ name?: string; id: string }>(await fetch(`${GRAPH}/me?fields=id,name&access_token=${long.access_token}`));
    const pages = await json<{ data: { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string; profile_picture_url?: string } }[] }>(
      await fetch(`${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username,profile_picture_url}&access_token=${long.access_token}`),
    );
    // prefere uma Página com Instagram profissional ligado
    const page = pages.data.find((pg) => pg.instagram_business_account) ?? pages.data[0];
    const ig = page?.instagram_business_account;
    return {
      account_id: me.id,
      account_name: ig?.username ? `@${ig.username}` : (page?.name ?? me.name ?? null),
      avatar_url: ig?.profile_picture_url ?? null,
      access_token: long.access_token,
      refresh_token: null,
      expires_at: inSeconds(long.expires_in),
      extra: { page_id: page?.id ?? null, page_name: page?.name ?? null, page_token: page?.access_token ?? null, ig_id: ig?.id ?? null, ig_username: ig?.username ?? null },
    };
  }

  if (p === "tiktok") {
    const t = await json<{ access_token: string; refresh_token: string; expires_in: number; open_id: string }>(
      await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_key: env("TIKTOK_CLIENT_KEY"), client_secret: env("TIKTOK_CLIENT_SECRET"), code, grant_type: "authorization_code", redirect_uri: redirect }),
      }),
    );
    const info = await json<{ data: { user: { display_name?: string; avatar_url?: string } } }>(
      await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url", { headers: { authorization: `Bearer ${t.access_token}` } }),
    ).catch(() => ({ data: { user: {} as { display_name?: string; avatar_url?: string } } }));
    return {
      account_id: t.open_id,
      account_name: info.data.user.display_name ?? null,
      avatar_url: info.data.user.avatar_url ?? null,
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: inSeconds(t.expires_in),
      extra: {},
    };
  }

  const t = await json<{ access_token: string; refresh_token?: string; expires_in: number }>(
    await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), code, grant_type: "authorization_code", redirect_uri: redirect }),
    }),
  );
  const ch = await json<{ items?: { id: string; snippet: { title: string; thumbnails?: { default?: { url: string } } } }[] }>(
    await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { authorization: `Bearer ${t.access_token}` } }),
  ).catch(() => ({ items: [] }));
  const c = ch.items?.[0];
  return {
    account_id: c?.id ?? null,
    account_name: c?.snippet.title ?? null,
    avatar_url: c?.snippet.thumbnails?.default?.url ?? null,
    access_token: t.access_token,
    refresh_token: t.refresh_token ?? null,
    expires_at: inSeconds(t.expires_in),
    extra: {},
  };
}

/* ------------------------------------------------------------------ publicação */
type Stored = Account & { provider: Provider };
export type PublishResult = { ok: boolean; url?: string; error?: string };

/** Renova o acesso quando está perto de vencer (TikTok e YouTube expiram rápido). */
async function freshToken(a: Stored): Promise<string> {
  const soon = a.expires_at && new Date(a.expires_at).getTime() < Date.now() + 5 * 60_000;
  if (!soon || !a.refresh_token || a.provider === "meta") return a.access_token;
  let token: string, refresh = a.refresh_token, expires: number;
  if (a.provider === "tiktok") {
    const t = await json<{ access_token: string; refresh_token: string; expires_in: number }>(
      await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_key: env("TIKTOK_CLIENT_KEY"), client_secret: env("TIKTOK_CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: a.refresh_token }),
      }),
    );
    token = t.access_token;
    refresh = t.refresh_token;
    expires = t.expires_in;
  } else {
    const t = await json<{ access_token: string; expires_in: number }>(
      await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), grant_type: "refresh_token", refresh_token: a.refresh_token }),
      }),
    );
    token = t.access_token;
    expires = t.expires_in;
  }
  store.updateSocialTokens(a.provider, token, refresh, inSeconds(expires));
  return token;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function publishInstagram(a: Stored, videoUrl: string, caption: string): Promise<PublishResult> {
  const ig = a.extra.ig_id as string | null;
  if (!ig) return { ok: false, error: "Nenhum Instagram profissional ligado à Página. Reconecte a Meta." };
  const token = (a.extra.page_token as string) || a.access_token;
  const c = await json<{ id: string }>(
    await fetch(`${GRAPH}/${ig}/media`, { method: "POST", body: new URLSearchParams({ media_type: "REELS", video_url: videoUrl, caption, access_token: token }) }),
  );
  // a Meta baixa e processa o vídeo antes de deixar publicar
  for (let i = 0; i < 60; i++) {
    const st = await json<{ status_code: string }>(await fetch(`${GRAPH}/${c.id}?fields=status_code&access_token=${token}`));
    if (st.status_code === "FINISHED") break;
    if (st.status_code === "ERROR" || st.status_code === "EXPIRED") return { ok: false, error: "A Meta não conseguiu processar o vídeo." };
    await wait(5000);
  }
  const pub = await json<{ id: string }>(await fetch(`${GRAPH}/${ig}/media_publish`, { method: "POST", body: new URLSearchParams({ creation_id: c.id, access_token: token }) }));
  const link = await json<{ permalink?: string }>(await fetch(`${GRAPH}/${pub.id}?fields=permalink&access_token=${token}`)).catch(() => ({ permalink: undefined }));
  return { ok: true, url: link.permalink };
}

async function publishFacebook(a: Stored, videoUrl: string, caption: string): Promise<PublishResult> {
  const page = a.extra.page_id as string | null;
  const token = a.extra.page_token as string | null;
  if (!page || !token) return { ok: false, error: "Nenhuma Página do Facebook conectada. Reconecte a Meta." };
  const r = await json<{ id: string }>(await fetch(`${GRAPH}/${page}/videos`, { method: "POST", body: new URLSearchParams({ file_url: videoUrl, description: caption, access_token: token }) }));
  return { ok: true, url: `https://www.facebook.com/${page}/videos/${r.id}` };
}

async function publishTikTok(a: Stored, video: Buffer, caption: string): Promise<PublishResult> {
  const token = await freshToken(a);
  const auth = { authorization: `Bearer ${token}`, "content-type": "application/json; charset=UTF-8" };
  // apps ainda não auditados pela TikTok só podem postar como privado ("SELF_ONLY")
  const creator = await json<{ data: { privacy_level_options: string[] } }>(
    await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", { method: "POST", headers: auth }),
  );
  const options = creator.data.privacy_level_options ?? [];
  const privacy = options.includes("PUBLIC_TO_EVERYONE") ? "PUBLIC_TO_EVERYONE" : (options[0] ?? "SELF_ONLY");
  const init = await json<{ data: { publish_id: string; upload_url: string } }>(
    await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        post_info: { title: caption.slice(0, 2200), privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false },
        source_info: { source: "FILE_UPLOAD", video_size: video.length, chunk_size: video.length, total_chunk_count: 1 },
      }),
    }),
  );
  const up = await fetch(init.data.upload_url, {
    method: "PUT",
    headers: { "content-type": "video/mp4", "content-length": String(video.length), "content-range": `bytes 0-${video.length - 1}/${video.length}` },
    body: new Uint8Array(video),
  });
  if (!up.ok) return { ok: false, error: `Envio para a TikTok falhou (HTTP ${up.status}).` };
  for (let i = 0; i < 40; i++) {
    const st = await json<{ data: { status: string; fail_reason?: string } }>(
      await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/", { method: "POST", headers: auth, body: JSON.stringify({ publish_id: init.data.publish_id }) }),
    );
    if (st.data.status === "PUBLISH_COMPLETE") return { ok: true, url: privacy === "SELF_ONLY" ? undefined : `https://www.tiktok.com/@${a.account_name ?? ""}` };
    if (st.data.status === "FAILED") return { ok: false, error: `A TikTok recusou: ${st.data.fail_reason ?? "motivo não informado"}.` };
    await wait(5000);
  }
  return { ok: true, error: "Enviado; a TikTok ainda está processando." };
}

async function publishYouTube(a: Stored, video: Buffer, title: string, caption: string): Promise<PublishResult> {
  const token = await freshToken(a);
  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json; charset=UTF-8",
      "x-upload-content-type": "video/mp4",
      "x-upload-content-length": String(video.length),
    },
    body: JSON.stringify({
      // vertical e curto vira Short automaticamente; a hashtag ajuda
      snippet: { title: `${title}`.slice(0, 95) + " #Shorts", description: caption, categoryId: "27" },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false },
    }),
  });
  if (!start.ok) return { ok: false, error: `O YouTube recusou o envio (HTTP ${start.status}).` };
  const location = start.headers.get("location");
  if (!location) return { ok: false, error: "O YouTube não devolveu o endereço de envio." };
  const up = await json<{ id: string }>(await fetch(location, { method: "PUT", headers: { "content-type": "video/mp4" }, body: new Uint8Array(video) }));
  return { ok: true, url: `https://youtube.com/shorts/${up.id}` };
}

/** Destinos de uma postagem: "instagram" e "facebook" usam a conta da Meta. */
export const TARGETS = { instagram: "meta", facebook: "meta", tiktok: "tiktok", youtube: "youtube" } as const;
export type Target = keyof typeof TARGETS;

/**
 * Publica uma postagem em todas as redes escolhidas.
 * A Meta baixa o vídeo por um link assinado: o app precisa estar num endereço público (NEXT_PUBLIC_SITE_URL).
 */
export async function publishPost(postId: string): Promise<void> {
  const post = store.getPost(postId);
  if (!post || !["queued", "error", "partial"].includes(post.status)) return;
  store.setPostStatus(postId, "publishing");

  // pelo navegador: a IA posta com as contas logadas no navegador do Viral3D
  if (store.postVia() === "navegador") {
    const pending = post.targets.filter((t) => !post.results[t]?.ok);
    // nova tentativa: a anterior pode ter publicado antes de falhar, então a IA confere antes de enviar de novo
    const retry = pending.some((t) => post.results[t]);
    store.enqueueBrowserJob("post", { post_id: post.id, media_path: post.media_path, caption: post.caption, title: post.title, targets: pending, retry });
    return;
  }

  const byProvider = new Map(store.socialAccounts().map((a) => [a.provider, a as Stored]));
  const site = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "";
  const publicUrl = site && !/localhost|127\.0\.0\.1/.test(site) ? signedMediaUrl(post.media_path, site) : "";
  let file: Buffer | null = null;
  const loadFile = () => {
    if (file) return file;
    const data = readMedia(post.media_path);
    if (!data) throw new Error("Não encontrei o arquivo do vídeo.");
    return (file = data);
  };
  const metaUrl = () => {
    if (!publicUrl) throw new Error("A Meta precisa baixar o vídeo de um endereço público: defina NEXT_PUBLIC_SITE_URL com o domínio do seu servidor.");
    return publicUrl;
  };

  const previous = post.results as Record<string, PublishResult>;
  const results: Record<string, PublishResult> = { ...previous };
  for (const target of post.targets as Target[]) {
    if (previous[target]?.ok) continue; // já foi em uma tentativa anterior
    const account = byProvider.get(TARGETS[target]);
    if (!account) {
      results[target] = { ok: false, error: "Conta não conectada." };
      continue;
    }
    try {
      results[target] =
        target === "instagram" ? await publishInstagram(account, metaUrl(), post.caption)
        : target === "facebook" ? await publishFacebook(account, metaUrl(), post.caption)
        : target === "tiktok" ? await publishTikTok(account, loadFile(), post.caption)
        : await publishYouTube(account, loadFile(), post.title || post.caption.split("\n")[0] || "Vídeo", post.caption);
    } catch (e) {
      results[target] = { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : "Erro desconhecido." };
    }
  }

  const oks = Object.values(results).filter((r) => r.ok).length;
  store.setPostStatus(postId, oks === post.targets.length ? "published" : oks ? "partial" : "error", results);
}

/** Publica tudo o que já passou do horário. O app chama sozinho a cada minuto. */
export async function publishDue(limit = 5) {
  const due = store.duePosts(limit);
  for (const id of due) await publishPost(id);
  return due.length;
}
