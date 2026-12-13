import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Contas do painel.
 * Na primeira vez que o Viral3D abre, a tela de entrar pede para criar a conta (quem cria é o dono).
 * Depois, entra-se com e-mail e senha; o dono pode pôr mais pessoas da equipe em Conta › Equipe.
 * As contas ficam em `dados/contas.json`, com a senha só como hash (scrypt); a sessão é um token assinado com validade.
 *
 * VIRAL3D_SENHA (servidor/VPS) continua valendo como senha do servidor: é pedida para criar a primeira
 * conta e, depois, também abre o painel como o dono (o jeito de voltar se a senha da conta se perder).
 * A senha antiga do painel (`dados/acesso.json`) faz o mesmo papel até a primeira conta ser criada.
 */
export const COOKIE = "viral3d_acesso";
export const MIN_PASSWORD = 8;

/** No app do computador a sessão fica guardada por um ano; num servidor, 30 dias. */
export const sessionDays = () => (process.env.VIRAL3D_DESKTOP === "1" ? 365 : 30);

const DIR = path.resolve(/*turbopackIgnore: true*/ process.env.VIRAL3D_DATA ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "dados"));
const CONTAS = path.join(/*turbopackIgnore: true*/ DIR, "contas.json");
const LEGADO = path.join(/*turbopackIgnore: true*/ DIR, "acesso.json");

export type Papel = "dono" | "membro";
type Conta = { id: string; nome: string; email: string; salt: string; hash: string; papel: Papel; criada: string };
type Arquivo = { secret: string; contas: Conta[] };
/** O que dá para mostrar de uma conta (sem hash). */
export type Pessoa = { id: string; nome: string; email: string; papel: Papel; criada: string };

const lidos = new Map<string, { mtime: number; valor: unknown }>();
function lerJson<T>(file: string, valida: (j: unknown) => T | null): T | null {
  let mtime: number;
  try {
    mtime = fs.statSync(file).mtimeMs;
  } catch {
    lidos.delete(file);
    return null;
  }
  const c = lidos.get(file);
  if (c && c.mtime === mtime) return c.valor as T | null;
  let valor: T | null = null;
  try {
    valor = valida(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    valor = null;
  }
  lidos.set(file, { mtime, valor });
  return valor;
}

const arquivo = () =>
  lerJson<Arquivo>(CONTAS, (j) => {
    const a = j as Partial<Arquivo>;
    if (typeof a?.secret !== "string" || !Array.isArray(a.contas)) return null;
    const contas = a.contas.filter((c): c is Conta => Boolean(c && c.id && c.email && c.salt && c.hash));
    return { secret: a.secret, contas };
  });

const legado = () =>
  lerJson<{ salt: string; hash: string }>(LEGADO, (j) => {
    const a = j as { salt?: string; hash?: string };
    return a?.salt && a.hash ? { salt: a.salt, hash: a.hash } : null;
  });

function gravar(a: Arquivo) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${CONTAS}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(a, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, CONTAS);
  fs.chmodSync(CONTAS, 0o600);
  lidos.delete(CONTAS);
}

const envPassword = () => process.env.VIRAL3D_SENHA?.trim() || "";
/** Há uma senha do servidor em VIRAL3D_SENHA? */
export const passwordFromEnv = () => envPassword().length > 0;

const contas = () => arquivo()?.contas ?? [];
/** Ninguém criou conta ainda: a tela de entrar mostra "criar conta". */
export const needsSetup = () => contas().length === 0;
/** Para criar a primeira conta é preciso a senha que já protegia o painel (VIRAL3D_SENHA ou a antiga do painel)? */
export const setupNeedsServerPassword = () => passwordFromEnv() || legado() !== null;
/** Ainda sem conta e sem senha nenhuma: só este computador pode abrir a tela de criar conta. */
export const wideOpen = () => needsSetup() && !setupNeedsServerPassword();

const hmac = (key: string, text: string) => createHmac("sha256", key).update(text).digest("base64url");
const equal = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const scrypt = (pass: string, salt: string) => scryptSync(pass, salt, 32).toString("base64url");
const novoHash = (pass: string) => {
  const salt = randomBytes(16).toString("base64url");
  return { salt, hash: scrypt(pass, salt) };
};
export const normalEmail = (email: string) => email.trim().toLowerCase();
export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
const pessoa = ({ id, nome, email, papel, criada }: Conta): Pessoa => ({ id, nome, email, papel, criada });

/** Confere a senha do servidor (VIRAL3D_SENHA ou a antiga do painel). */
export function checkServerPassword(input: string) {
  const env = envPassword();
  if (env) return equal(hmac("viral3d-compara", input), hmac("viral3d-compara", env));
  const l = legado();
  return l !== null && equal(scrypt(input, l.salt), l.hash);
}

/** Token de sessão: "v3.<conta>.<validade em segundos>.<assinatura>". A chave muda com a senha da conta: trocar a senha desconecta os outros navegadores. */
export function accessToken(id: string) {
  const a = arquivo();
  const c = a?.contas.find((x) => x.id === id);
  if (!a || !c) return "";
  const exp = Math.floor(Date.now() / 1000) + sessionDays() * 86400;
  return `v3.${c.id}.${exp}.${hmac(hmac(a.secret, c.hash), `sessao|${c.id}|${exp}`)}`;
}

/** A conta dona do token, se ele for válido. */
export function sessionAccount(value: string | undefined): Pessoa | null {
  const m = /^v3\.([\w-]{8,64})\.(\d{1,12})\.([\w-]{20,})$/.exec(value ?? "");
  if (!m || Number(m[2]) * 1000 < Date.now()) return null;
  const a = arquivo();
  const c = a?.contas.find((x) => x.id === m[1]);
  if (!a || !c) return null;
  return equal(m[3], hmac(hmac(a.secret, c.hash), `sessao|${c.id}|${m[2]}`)) ? pessoa(c) : null;
}
export const validToken = (value: string | undefined) => sessionAccount(value) !== null;

/** E-mail e senha certos → a conta. Com VIRAL3D_SENHA, a senha do servidor também abre como o dono. */
export function checkLogin(email: string, senha: string): Pessoa | null {
  const e = normalEmail(email);
  const c = contas().find((x) => x.email === e);
  if (c && equal(scrypt(senha, c.salt), c.hash)) return pessoa(c);
  if (passwordFromEnv() && checkServerPassword(senha)) {
    const dono = contas().find((x) => x.papel === "dono");
    return dono ? pessoa(dono) : null;
  }
  // gasta o mesmo tempo quando o e-mail não existe, para não dar para descobrir quem tem conta
  if (!c) scrypt(senha, "viral3d-sem-conta");
  return null;
}

export const people = (): Pessoa[] => contas().map(pessoa);
export const accountById = (id: string) => {
  const c = contas().find((x) => x.id === id);
  return c ? pessoa(c) : null;
};

/** Cria uma conta. A primeira é a dona; quando ela nasce, a senha antiga do painel deixa de existir. */
export function createAccount(input: { nome: string; email: string; senha: string }): { conta?: Pessoa; error?: string } {
  const email = normalEmail(input.email);
  const nome = input.nome.trim().slice(0, 80);
  if (!nome) return { error: "Escreva um nome." };
  if (!validEmail(email)) return { error: "Esse e-mail não parece certo." };
  if (input.senha.length < MIN_PASSWORD) return { error: `A senha precisa de pelo menos ${MIN_PASSWORD} caracteres.` };
  const a = arquivo() ?? { secret: randomBytes(32).toString("base64url"), contas: [] };
  if (a.contas.some((c) => c.email === email)) return { error: "Já existe uma conta com esse e-mail." };
  const c: Conta = { id: randomUUID(), nome, email, ...novoHash(input.senha), papel: a.contas.length ? "membro" : "dono", criada: new Date().toISOString() };
  gravar({ ...a, contas: [...a.contas, c] });
  if (c.papel === "dono") fs.rmSync(LEGADO, { force: true });
  return { conta: pessoa(c) };
}

/** Troca a senha de uma conta (derruba as sessões dela nos outros navegadores). */
export function setAccountPassword(id: string, senha: string) {
  const a = arquivo();
  if (!a || !a.contas.some((c) => c.id === id)) return false;
  gravar({ ...a, contas: a.contas.map((c) => (c.id === id ? { ...c, ...novoHash(senha) } : c)) });
  return true;
}

export function checkAccountPassword(id: string, senha: string) {
  const c = contas().find((x) => x.id === id);
  return Boolean(c && equal(scrypt(senha, c.salt), c.hash));
}

export function renameAccount(id: string, nome: string) {
  const a = arquivo();
  const n = nome.trim().slice(0, 80);
  if (!a || !n) return false;
  gravar({ ...a, contas: a.contas.map((c) => (c.id === id ? { ...c, nome: n } : c)) });
  return true;
}

/** Tira alguém da equipe. A conta dona não sai. */
export function removeAccount(id: string) {
  const a = arquivo();
  if (!a || !a.contas.some((c) => c.id === id && c.papel !== "dono")) return false;
  gravar({ ...a, contas: a.contas.filter((c) => c.id !== id) });
  return true;
}

export const findByEmail = (email: string) => {
  const c = contas().find((x) => x.email === normalEmail(email));
  return c ? pessoa(c) : null;
};

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
export const isLoopbackHost = (host: string | null) => LOOPBACK.has((host ?? "").trim().toLowerCase().replace(/\.$/, "").replace(/:\d+$/, ""));
// cabeçalhos que só um túnel ou proxy põe (o Next preenche x-forwarded-* sozinho, com o endereço de quem conectou)
const REPASSE = ["forwarded", "x-real-ip", "cf-connecting-ip", "true-client-ip"];
const ipLocal = (ip: string) => /^(127\.\d+\.\d+\.\d+|::1|::ffff:127\.\d+\.\d+\.\d+)$/.test(ip.trim());

/**
 * "Esqueci a senha" só neste computador: o Viral3D escuta só em 127.0.0.1 (app e `npm start`),
 * sem VIRAL3D_SENHA, fora do modo rede e sem nada repassando o pedido (túnel, proxy).
 * Quem está no computador já tem a pasta de dados; num servidor, apaga-se `dados/contas.json`.
 */
export function canResetHere(h: Headers) {
  if (passwordFromEnv() || process.env.VIRAL3D_REDE === "1") return false;
  if (!isLoopbackHost(h.get("host"))) return false;
  if (h.has("x-forwarded-host") && !isLoopbackHost(h.get("x-forwarded-host"))) return false;
  if (!(h.get("x-forwarded-for") ?? "127.0.0.1").split(",").every(ipLocal)) return false;
  return !REPASSE.some((k) => h.has(k));
}
