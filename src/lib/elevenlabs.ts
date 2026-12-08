import "server-only";
import { getSetting, setSetting } from "@/lib/db";
import { ELEVEN_PREFIX, type Voice } from "@/lib/voices";

/**
 * Narração pela ElevenLabs, com a conta da própria pessoa. A chave fica só no banco local (ou em
 * ELEVENLABS_API_KEY no .env.local / config.env) e nunca vai para o navegador: o agente a recebe junto da
 * tarefa de narração, na hora de gravar (store.claimJob), e ela não é gravada na fila.
 */
type Saved = { api_key: string | null; voices: Voice[]; checked_at: string | null };
const KEY = "elevenlabs";
const API = "https://api.elevenlabs.io/v1";

const saved = () => getSetting<Saved>(KEY, { api_key: null, voices: [], checked_at: null });

/** Chave em uso: a do arquivo de configuração tem prioridade sobre a salva pelo painel. */
export const elevenKey = (): string | null => process.env.ELEVENLABS_API_KEY?.trim() || saved().api_key;
export const elevenFromEnv = () => Boolean(process.env.ELEVENLABS_API_KEY?.trim());
/** Vozes da conta conectada (lista guardada ao conectar ou atualizar). */
export const elevenVoices = (): Voice[] => (elevenKey() ? saved().voices : []);
export const elevenStatus = () => ({ connected: Boolean(elevenKey()), fromEnv: elevenFromEnv(), voices: elevenVoices().length, checkedAt: saved().checked_at });

type ApiVoice = { voice_id?: string; name?: string; labels?: Record<string, string>; preview_url?: string; description?: string };

/** Lista as vozes da conta. Também serve para conferir se a chave vale. */
async function fetchVoices(key: string): Promise<Voice[]> {
  let res: Response;
  try {
    res = await fetch(`${API}/voices`, { headers: { "xi-api-key": key }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new Error("Não consegui falar com a ElevenLabs. Confira a internet e tente de novo.");
  }
  if (!res.ok) {
    // chave errada vem como 401 ou como 400 com "invalid_api_key"; sem permissão de ler vozes, "missing_permissions"
    const body = await res.text().catch(() => "");
    if (/missing_permissions|voices_read/i.test(body)) throw new Error("A chave não tem permissão para ler as vozes. Na ElevenLabs, libere \"Voices: Read\" e \"Text to Speech\" para ela.");
    if (res.status === 401 || /invalid_api_key|authentication_error/i.test(body)) throw new Error("A ElevenLabs recusou a chave. Confira se copiou inteira (ela tem 51 caracteres e começa com sk_).");
    throw new Error(`A ElevenLabs não respondeu (HTTP ${res.status}). Tente de novo em instantes.`);
  }
  const data = (await res.json()) as { voices?: ApiVoice[] };
  return (data.voices ?? [])
    .filter((v): v is ApiVoice & { voice_id: string } => typeof v.voice_id === "string" && /^[A-Za-z0-9]{8,40}$/.test(v.voice_id))
    .map((v) => {
      const l = v.labels ?? {};
      const tone = [l.descriptive ?? l.description, l.use_case ?? l.use_case_v2, l.accent].filter(Boolean).join(" · ");
      return {
        id: `${ELEVEN_PREFIX}${v.voice_id}`,
        name: String(v.name ?? "Sem nome").slice(0, 60),
        gender: l.gender === "male" ? "m" : l.gender === "female" ? "f" : "n",
        lang: "pt-BR",
        tone: tone.slice(0, 80) || "ElevenLabs",
        provider: "elevenlabs",
        sample: typeof v.preview_url === "string" && v.preview_url.startsWith("https://") ? v.preview_url : undefined,
      } satisfies Voice;
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/** Confere a chave, guarda e devolve quantas vozes a conta tem. */
export async function connectEleven(key: string) {
  const voices = await fetchVoices(key);
  setSetting(KEY, { api_key: key, voices, checked_at: new Date().toISOString() } satisfies Saved);
  return voices.length;
}

/** Busca de novo a lista de vozes (depois de criar ou clonar uma voz na ElevenLabs). */
export async function refreshEleven() {
  const key = elevenKey();
  if (!key) throw new Error("Conecte a ElevenLabs primeiro.");
  const voices = await fetchVoices(key);
  setSetting(KEY, { ...saved(), voices, checked_at: new Date().toISOString() } satisfies Saved);
  return voices.length;
}

export function disconnectEleven() {
  setSetting(KEY, { api_key: null, voices: [], checked_at: null } satisfies Saved);
}
