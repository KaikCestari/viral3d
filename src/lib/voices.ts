/**
 * Catálogo de vozes neurais da narração.
 * `id` é a chave salva no banco; `voice` é o nome no serviço da Microsoft (se omitido, igual ao id).
 * `rate`/`pitch` criam variações de uma mesma voz. `accent`: voz estrangeira falando o idioma.
 * Vozes da ElevenLabs (conta da pessoa, ver src/lib/elevenlabs.ts) têm id "elevenlabs:<voice_id>",
 * `provider: "elevenlabs"` e a amostra no endereço que a própria ElevenLabs informa (`sample`).
 */
export type Voice = {
  id: string;
  name: string;
  /** "n": a voz não diz (vozes da ElevenLabs sem rótulo de gênero) */
  gender: "f" | "m" | "n";
  lang: string;
  tone: string;
  voice?: string;
  rate?: string;
  pitch?: string;
  accent?: boolean;
  provider?: "elevenlabs";
  sample?: string;
};

export const ELEVEN_PREFIX = "elevenlabs:";
export const isElevenVoice = (id: string | null | undefined): id is string => typeof id === "string" && id.startsWith(ELEVEN_PREFIX);
export const GENDER_WORD: Record<Voice["gender"], string> = { f: "feminina", m: "masculina", n: "neutra" };

export const LANGUAGES: Record<string, { label: string; flag: string; write: string }> = {
  "pt-BR": { label: "Português (Brasil)", flag: "🇧🇷", write: "português do Brasil" },
  "pt-PT": { label: "Português (Portugal)", flag: "🇵🇹", write: "português de Portugal" },
  "en-US": { label: "Inglês (EUA)", flag: "🇺🇸", write: "inglês americano" },
  "en-GB": { label: "Inglês (Reino Unido)", flag: "🇬🇧", write: "inglês britânico" },
  "es-ES": { label: "Espanhol (Espanha)", flag: "🇪🇸", write: "espanhol da Espanha" },
  "es-MX": { label: "Espanhol (México)", flag: "🇲🇽", write: "espanhol do México" },
  "fr-FR": { label: "Francês", flag: "🇫🇷", write: "francês" },
  "it-IT": { label: "Italiano", flag: "🇮🇹", write: "italiano" },
  "de-DE": { label: "Alemão", flag: "🇩🇪", write: "alemão" },
};

export const VOICES: Voice[] = [
  { id: "pt-BR-AntonioNeural", name: "Antonio", gender: "m", lang: "pt-BR", tone: "Firme e próximo" },
  { id: "pt-BR-FranciscaNeural", name: "Francisca", gender: "f", lang: "pt-BR", tone: "Clara e acolhedora" },
  { id: "pt-BR-ThalitaMultilingualNeural", name: "Thalita", gender: "f", lang: "pt-BR", tone: "Jovem e animada" },
  // variações das vozes nativas
  { id: "pt-BR-AntonioNeural@grave", voice: "pt-BR-AntonioNeural", rate: "-8%", pitch: "-10Hz", name: "Antonio Documentário", gender: "m", lang: "pt-BR", tone: "Grave e pausado" },
  { id: "pt-BR-AntonioNeural@energia", voice: "pt-BR-AntonioNeural", rate: "+12%", pitch: "+3Hz", name: "Antonio Energia", gender: "m", lang: "pt-BR", tone: "Rápido, para ganchos fortes" },
  { id: "pt-BR-FranciscaNeural@calma", voice: "pt-BR-FranciscaNeural", rate: "-6%", pitch: "-4Hz", name: "Francisca Calma", gender: "f", lang: "pt-BR", tone: "Serena, boa para ciência" },
  { id: "pt-BR-FranciscaNeural@animada", voice: "pt-BR-FranciscaNeural", rate: "+12%", pitch: "+6Hz", name: "Francisca Animada", gender: "f", lang: "pt-BR", tone: "Alegre e acelerada" },
  { id: "pt-BR-ThalitaMultilingualNeural@narradora", voice: "pt-BR-ThalitaMultilingualNeural", rate: "-4%", pitch: "-6Hz", name: "Thalita Narradora", gender: "f", lang: "pt-BR", tone: "Firme, tom de narração" },
  // vozes multilíngues falando português
  { id: "pt-BR@ava", voice: "en-US-AvaMultilingualNeural", name: "Ava", gender: "f", lang: "pt-BR", tone: "Expressiva", accent: true },
  { id: "pt-BR@emma", voice: "en-US-EmmaMultilingualNeural", name: "Emma", gender: "f", lang: "pt-BR", tone: "Clara e simpática", accent: true },
  { id: "pt-BR@vivienne", voice: "fr-FR-VivienneMultilingualNeural", name: "Vivienne", gender: "f", lang: "pt-BR", tone: "Elegante", accent: true },
  { id: "pt-BR@remy", voice: "fr-FR-RemyMultilingualNeural", name: "Rémy", gender: "m", lang: "pt-BR", tone: "Caloroso", accent: true },
  { id: "pt-BR@brian", voice: "en-US-BrianMultilingualNeural", name: "Brian", gender: "m", lang: "pt-BR", tone: "Descontraído", accent: true },
  { id: "pt-BR@william", voice: "en-AU-WilliamMultilingualNeural", name: "William", gender: "m", lang: "pt-BR", tone: "Grave", accent: true },
  { id: "pt-PT-DuarteNeural", name: "Duarte", gender: "m", lang: "pt-PT", tone: "Sereno" },
  { id: "pt-PT-RaquelNeural", name: "Raquel", gender: "f", lang: "pt-PT", tone: "Simpática" },
  { id: "en-US-AndrewNeural", name: "Andrew", gender: "m", lang: "en-US", tone: "Caloroso e confiante" },
  { id: "en-US-BrianNeural", name: "Brian", gender: "m", lang: "en-US", tone: "Casual" },
  { id: "en-US-ChristopherNeural", name: "Christopher", gender: "m", lang: "en-US", tone: "Autoridade" },
  { id: "en-US-AvaNeural", name: "Ava", gender: "f", lang: "en-US", tone: "Expressiva" },
  { id: "en-US-EmmaNeural", name: "Emma", gender: "f", lang: "en-US", tone: "Alegre e clara" },
  { id: "en-US-JennyNeural", name: "Jenny", gender: "f", lang: "en-US", tone: "Amigável" },
  { id: "en-GB-RyanNeural", name: "Ryan", gender: "m", lang: "en-GB", tone: "Britânico clássico" },
  { id: "en-GB-SoniaNeural", name: "Sonia", gender: "f", lang: "en-GB", tone: "Elegante" },
  { id: "es-ES-AlvaroNeural", name: "Álvaro", gender: "m", lang: "es-ES", tone: "Cordial" },
  { id: "es-ES-ElviraNeural", name: "Elvira", gender: "f", lang: "es-ES", tone: "Calma" },
  { id: "es-MX-JorgeNeural", name: "Jorge", gender: "m", lang: "es-MX", tone: "Energético" },
  { id: "es-MX-DaliaNeural", name: "Dalia", gender: "f", lang: "es-MX", tone: "Suave" },
  { id: "fr-FR-HenriNeural", name: "Henri", gender: "m", lang: "fr-FR", tone: "Grave" },
  { id: "fr-FR-DeniseNeural", name: "Denise", gender: "f", lang: "fr-FR", tone: "Doce" },
  { id: "it-IT-DiegoNeural", name: "Diego", gender: "m", lang: "it-IT", tone: "Vivo" },
  { id: "it-IT-ElsaNeural", name: "Elsa", gender: "f", lang: "it-IT", tone: "Leve" },
  { id: "de-DE-ChristophNeural", name: "Christoph", gender: "m", lang: "de-DE", tone: "Preciso" },
  { id: "de-DE-TanjaNeural", name: "Tanja", gender: "f", lang: "de-DE", tone: "Calorosa" },
];

export const DEFAULT_VOICE = "pt-BR-AntonioNeural";
/**
 * Voz pelo id. `extra` são as vozes da ElevenLabs da conta conectada. Uma voz da ElevenLabs fora da lista
 * (a lista ainda não carregou, ou a voz saiu da conta) continua valendo, com nome genérico: o roteiro sai
 * em português, que o modelo multilíngue da ElevenLabs fala.
 */
export function voiceOf(id: string | null | undefined, extra: Voice[] = []): Voice {
  const found = extra.find((v) => v.id === id) ?? VOICES.find((v) => v.id === id);
  if (found) return found;
  if (isElevenVoice(id)) return { id, name: "Voz da ElevenLabs", gender: "n", lang: "pt-BR", tone: "ElevenLabs", provider: "elevenlabs" };
  return VOICES.find((v) => v.id === DEFAULT_VOICE)!;
}
// "@" não é seguro em nome de arquivo servido por todo lado
export const voiceSample = (id: string) => `/voices/${id.replace("@", "--")}.mp3`;
/** Endereço da amostra: a da ElevenLabs vem da conta; as outras ficam em public/voices. */
export const sampleOf = (v: Voice) => v.sample ?? (v.provider ? null : voiceSample(v.id));

/** O que o programa local precisa para gravar: nome no serviço e ajustes de tom. */
export function voiceSpec(id: string | null | undefined, extra: Voice[] = []) {
  const v = voiceOf(id, extra);
  if (v.provider === "elevenlabs") return { provider: "elevenlabs" as const, voice: v.id.slice(ELEVEN_PREFIX.length), label: v.name };
  return { voice: v.voice ?? v.id, rate: v.rate ?? "+0%", pitch: v.pitch ?? "+0Hz", label: v.name };
}
