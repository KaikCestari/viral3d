import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync as Db, SQLInputValue } from "node:sqlite";

// o SQLite do Node ainda é "experimental" e avisa a cada processo; o aviso não ajuda quem usa
const emit = process.emitWarning;
process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
  if (String(typeof w === "string" ? w : w.message).includes("SQLite is an experimental")) return;
  return (emit as (...a: unknown[]) => void).call(process, w, ...rest);
}) as typeof process.emitWarning;
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
type DatabaseSync = Db;

/** Banco local: um SQLite em `dados/` (SQLite nativo do Node). Instalação de uma pessoa só, sem contas. */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.VIRAL3D_DATA ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "dados"));
export const MEDIA_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, "media");

const SCHEMA: string[] = [
  // v1
  `
  create table settings (key text primary key, value text not null);

  create table channels (
    id text primary key,
    handle text not null,
    palette text not null default '#f0764a',
    style text not null default 'Isométrico',
    created_at text not null
  );

  create table videos (
    id text primary key,
    channel_id text references channels (id) on delete set null,
    topic text not null,
    style text not null default 'Isométrico',
    mode text not null default 'rapido',
    autopilot integer not null default 0,
    voice text,
    created_at text not null
  );

  create table video_steps (
    video_id text not null references videos (id) on delete cascade,
    skill text not null,
    output text not null,
    approved integer not null default 0,
    engine text,
    updated_at text not null,
    primary key (video_id, skill)
  );

  create table skill_jobs (
    id text primary key,
    video_id text not null references videos (id) on delete cascade,
    skill text not null,
    kind text not null default 'llm',
    prompt text not null,
    schema text not null default '{}',
    web integer not null default 0,
    status text not null default 'queued',
    error text,
    engine text,
    created_at text not null,
    started_at text,
    finished_at text
  );
  create index skill_jobs_queue on skill_jobs (status, created_at);

  create table agent_events (
    id integer primary key autoincrement,
    skill text,
    level text not null default 'info',
    message text not null,
    created_at text not null
  );

  create table social_accounts (
    provider text primary key,
    account_id text,
    account_name text,
    avatar_url text,
    access_token text not null,
    refresh_token text,
    expires_at text,
    extra text not null default '{}',
    created_at text not null
  );

  create table posts (
    id text primary key,
    video_id text references videos (id) on delete set null,
    media_path text not null,
    title text,
    caption text not null default '',
    targets text not null,
    scheduled_at text not null,
    status text not null default 'queued',
    results text not null default '{}',
    created_at text not null
  );
  create index posts_due on posts (status, scheduled_at);
  `,
  // v2: formatos de vídeo e tarefas do navegador (postagem)
  `
  alter table videos add column format text not null default 'explicativo';

  create table browser_jobs (
    id text primary key,
    kind text not null,
    payload text not null default '{}',
    status text not null default 'queued',
    error text,
    result text,
    created_at text not null,
    started_at text,
    finished_at text
  );
  create index browser_jobs_queue on browser_jobs (status, created_at);
  `,
  // v3: IA/modelo por vídeo, esforço e andamento das tarefas
  `
  alter table videos add column ai text;
  alter table skill_jobs add column ai text;
  alter table skill_jobs add column model text;
  alter table skill_jobs add column effort text;
  alter table skill_jobs add column progress integer;
  alter table skill_jobs add column note text;
  alter table video_steps add column ai text;
  `,
  // v4: modelo que respondeu de verdade, informado pelo programa da IA (a escolha pode ser "o padrão do programa")
  `
  alter table skill_jobs add column model_used text;
  alter table video_steps add column model_used text;
  `,
  // v5: modelos criados pela pessoa (formato próprio em cima de um formato pronto) e a conversa que os cria
  `
  alter table videos add column modelo text;

  create table modelos (
    id text primary key,
    name text not null,
    descr text not null default '',
    base text not null,
    emoji text not null default '✨',
    brief text not null,
    created_at text not null
  );

  create table modelo_chats (
    id text primary key,
    messages text not null default '[]',
    draft text,
    status text not null default 'idle',
    error text,
    job_id text,
    started_at text,
    modelo_id text,
    created_at text not null,
    updated_at text not null
  );
  `,
  `
  create table criativos (
    id text primary key,
    topic text not null,
    tipo text not null,
    cor text not null,
    arroba text not null default '',
    phase text not null default 'texto',
    status text not null default 'queued',
    error text,
    note text,
    spec text,
    files text not null default '[]',
    job_id text,
    started_at text,
    created_at text not null,
    updated_at text not null
  );
  `,
];

function open() {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const db = new DatabaseSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, "viral3d.db"));
  db.exec("pragma journal_mode = wal; pragma foreign_keys = on; pragma busy_timeout = 5000;");
  const version = (db.prepare("pragma user_version").get() as { user_version: number }).user_version;
  for (let v = version; v < SCHEMA.length; v++) {
    db.exec("begin");
    try {
      db.exec(SCHEMA[v]);
      db.exec(`pragma user_version = ${v + 1}`);
      db.exec("commit");
    } catch (e) {
      db.exec("rollback");
      throw e;
    }
  }
  return db;
}

// uma conexão por processo (o hot reload do Next reaproveita a mesma)
const g = globalThis as unknown as { __viral3dDb?: DatabaseSync };
export const db = () => (g.__viral3dDb ??= open());

// O node:sqlite devolve linhas sem protótipo, que o React recusa em props de cliente e em respostas de
// server actions ("null prototypes are not supported"): aqui elas já saem como objetos comuns.
export const all = <T>(sql: string, ...params: SQLInputValue[]) => db().prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
export const get = <T>(sql: string, ...params: SQLInputValue[]) => {
  const row = db().prepare(sql).get(...params);
  return row ? ({ ...row } as T) : undefined;
};
export const run = (sql: string, ...params: SQLInputValue[]) => db().prepare(sql).run(...params);

export const now = () => new Date().toISOString();
export const uuid = () => randomUUID();
export const json = <T>(text: string | null | undefined, fallback: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    return fallback;
  }
};

/* ------------------------------------------------ configurações (chave → JSON) */
export function getSetting<T>(key: string, fallback: T): T {
  const row = get<{ value: string }>("select value from settings where key = ?", key);
  return row ? json(row.value, fallback) : fallback;
}
export function setSetting(key: string, value: unknown) {
  run("insert into settings (key, value) values (?, ?) on conflict (key) do update set value = excluded.value", key, JSON.stringify(value));
}

/** Autentica o agente nas rotas /api/agent e assina links de mídia. Gerado na primeira vez; nunca sai da máquina. */
export function localSecret(): string {
  const file = path.join(/*turbopackIgnore: true*/ DATA_DIR, "segredo-local");
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const secret = randomBytes(32).toString("base64url");
    fs.writeFileSync(file, secret, { mode: 0o600 });
    return secret;
  }
}
