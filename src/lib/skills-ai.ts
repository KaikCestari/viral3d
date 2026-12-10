import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { elevenVoices } from "@/lib/elevenlabs";
import { LANGUAGES, voiceOf, voiceSpec } from "@/lib/voices";
import { aiOf, formatOf, type SkillSlug } from "@/lib/content";
import { LEGACY_OUTPUT_ERROR, LEGACY_SCENES_ERROR, isLegacyScenes } from "@/lib/scene-graph";
import { compactWords, sceneTimings, type TimedWord } from "@/lib/timing";
// direção de cena v2: esquema, guia e normalização (importados por caminho relativo, como o scene-v2 importa o vocabulário)
import { SceneGraph, normalizeSceneGraph, sceneGuide, type SceneGraphData } from "./scene-v2";
import { CATEGORIAS } from "../../public/agent-render/props/index.js";
import { CAMERAS, EFFECTS, ENTRANCES, MOTIONS, SHAPES, STAGES, STYLE_NOTES } from "../../public/agent-render/vocab.js";

/** Caminho de um arquivo no armazenamento local: "<id do vídeo>/<nome>". */
const MEDIA_PATH = /^[0-9a-f-]{36}\/[\w.-]+$/;

/* ------------------------------------------------ formatos de saída */
export const Schemas = {
  pesquisa: z.object({
    angle: z.string().describe("O ângulo mais contraintuitivo do tema, em uma frase"),
    facts: z.array(
      z.object({
        claim: z.string().describe("O fato em uma frase curta e completa, com o número ou a comparação dentro"),
        source_title: z.string().describe("Título da página onde o fato foi conferido"),
        source_url: z.string().describe("URL exata da página que sustenta o fato"),
      }),
    ),
  }),
  ganchos: z.object({
    hooks: z.array(
      z.object({
        text: z.string().describe("A abertura, do jeito que será falada (cerca de 2 segundos)"),
        why: z.string().describe("Que curiosidade ela abre e que fato da pesquisa a sustenta"),
      }),
    ),
  }),
  roteiro: z.object({
    duration_seconds: z.number().describe("Duração total estimada, em segundos"),
    scenes: z.array(
      z.object({
        start: z.string().describe("Tempo estimado em que a cena começa, no formato m:ss"),
        narration: z.string().describe("O que a voz diz nesta cena, exatamente como deve ser falado"),
      }),
    ),
  }),
  storyboard: z.object({
    scenes: z.array(
      z.object({
        n: z.number().describe("Número da cena, começando em 1, igual ao do roteiro"),
        visual: z.string().describe("O que aparece: objeto principal e onde fica, coadjuvantes, o que se move e quando"),
        camera: z.string().describe("Um movimento de câmera simples, em poucas palavras"),
        on_screen_text: z.string().describe("Texto curto escrito na tela (1 a 4 palavras ou um número), ou vazio"),
      }),
    ),
  }),
  legenda: z.object({
    caption: z.string().describe("Legenda do post, com a primeira linha funcionando como gancho e uma pergunta no fim"),
    hashtags: z.array(z.string()).describe("De 5 a 8 hashtags, sem o símbolo #"),
    music_mood: z.string().describe("Clima da trilha sonora, em uma frase"),
  }),
  // áudio gravado no computador do usuário e enviado para o armazenamento
  narracao: z.object({
    audio_path: z.string().regex(MEDIA_PATH),
    duration_seconds: z.number(),
    voice: z.string(),
    /** as falas gravadas, uma por cena (anotadas pelo servidor: é o texto exato que virou áudio) */
    script: z.array(z.string()).optional(),
  }),
  // tempos palavra a palavra, tirados da narração pelo Whisper
  sincronia: z.object({
    text: z.string(),
    words: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })),
  }),
  // direção de cena (v2, src/lib/scene-v2.ts): palcos, objetos e movimentos de cada cena, no tempo da narração
  cenas: SceneGraph,
  // vídeo final renderizado no computador do usuário
  animacao: z.object({
    video_path: z.string().regex(MEDIA_PATH),
    duration_seconds: z.number(),
    scenes: z.number(),
    /** capa do vídeo (JPG enviado junto do mp4, a partir do agente 8); capa com caminho estranho é ignorada, o vídeo não */
    poster_path: z.string().regex(MEDIA_PATH).optional().catch(undefined),
  }),
};

/**
 * Voz fixa da narração (neural da Microsoft). Todos os vídeos saem com ela.
 * Outras em português: pt-BR-FranciscaNeural, pt-BR-ThalitaNeural. Troque por NARRATION_VOICE.
 */
export const NARRATION_VOICE = process.env.NARRATION_VOICE || "pt-BR-AntonioNeural";

/** Etapas que não são texto de IA: voz (tts), transcrição (stt) e render. */
export const JOB_KIND: Partial<Record<AiSkill, "tts" | "stt" | "render">> = { narracao: "tts", sincronia: "stt", animacao: "render" };
export type AiSkill = keyof typeof Schemas;
export type SkillOutput<S extends AiSkill = AiSkill> = z.infer<(typeof Schemas)[S]>;
export const isAiSkill = (s: string): s is AiSkill => s in Schemas;
/** Etapas que o usuário pode corrigir à mão no estúdio. */
export const EDITABLE: AiSkill[] = ["ganchos", "roteiro", "storyboard", "legenda"];

export type VideoContext = {
  topic: string;
  style: string;
  mode: "rapido" | "caprichado";
  handle?: string | null;
  /** saídas já prontas das etapas anteriores */
  steps: Partial<Record<SkillSlug, unknown>>;
  /** índice do gancho escolhido pelo usuário */
  hookChoice?: number;
  /** voz da narração (define também o idioma do vídeo) */
  voice?: string | null;
  /** formato do vídeo: muda a estrutura do roteiro e o render */
  format?: string | null;
  /** IA escolhida para o vídeo; null = automático (só importa no modo reserva pela API) */
  ai?: string | null;
};

/** Como cada formato conta a história. Vai junto em ganchos, roteiro, storyboard e direção de cena. */
const FORMAT_BRIEF: Record<string, { name: string; script: string; scenes: string; visual: string }> = {
  explicativo: {
    name: "Explicativo 3D",
    script: "Explique o tema como um professor empolgado contaria para um amigo: uma ideia por cena, do que a pessoa já conhece até o que a surpreende.",
    scenes: "",
    visual: "Maquetes 3D no estilo escolhido: cada cena é um pequeno diorama com um objeto principal.",
  },
  falante: {
    name: "Falante 3D (\"Eu sou o seu...\")",
    script:
      "O assunto fala em primeira pessoa com quem assiste, como nos vídeos \"Eu sou o seu fígado\": abre se apresentando com uma frase que prende (\"Eu sou o seu celular e você me trata muito mal.\"), conta o que faz, o que ninguém sabe sobre ele e o que acontece quando é maltratado, e fecha com um pedido ou uma revelação. Tom de personagem: tem opinião, humor e um pouco de drama, mas todo fato é verdadeiro.",
    scenes: "Cada cena é um assunto que ele conta; o falante aparece em todas.",
    visual: "O próprio assunto em 3D, grande no centro, com olhos e uma boca que mexe com a narração; objetos menores ilustram o que ele conta.",
  },
  vlog: {
    name: "Vlog 3D (um dia na vida)",
    script:
      "Vlog de \"um dia na vida\" em primeira pessoa: um personagem (quem vive o tema: um astronauta, um chef, uma criança no Japão) mostra a rotina e os lugares por onde passa, comentando o que é curioso. Abra com um cumprimento de vlogueiro que já entrega o gancho (\"Bom dia! Hoje eu vou te mostrar como é dormir no espaço.\"), siga a ordem do dia e feche com uma despedida de vlogueiro que liga de volta ao gancho (é a única despedida permitida).",
    scenes: "Cada cena é um momento ou um lugar do dia; o protagonista aparece em todas.",
    visual: "Um bonequinho 3D no estilo escolhido, falando com a câmera em cada lugar, com os objetos do lugar em volta.",
  },
  edit: {
    name: "Edit / motion (tipografia cinética)",
    script:
      "Ritmo de edit: frases curtíssimas (3 a 7 palavras), uma ideia forte por frase, cada frase batendo como um corte. Nada de frase de ligação. A última frase é a de maior impacto.",
    scenes: "Cada cena é uma frase (às vezes duas bem curtas) e dura de 1,5 a 4 segundos.",
    visual: "Sem 3D: palavras grandes batendo na tela no ritmo da fala, campos de cor chapada trocando a cada corte, e um ícone ou um número de destaque por cena.",
  },
  historinha: {
    name: "Historinha (livro ilustrado)",
    script:
      "Conte como uma história: um personagem (um objeto, um animal ou uma pessoa comum) vive o fenômeno do tema. Começo (quem é e onde está), problema (o que acontece com ele), virada (a explicação vira parte da história) e fim (o que ele, e quem ouve, aprendeu, em uma frase). Narrador caloroso, frases simples, como quem lê para alguém.",
    scenes: "Cada cena é uma página do livro.",
    visual: "Páginas de livro ilustrado: o personagem e os objetos como figuras grandes e simples sobre papel, uma ação por página.",
  },
  lista: {
    name: "Top lista (contagem regressiva)",
    script:
      "Formato top 5: abra com o gancho, depois 5 itens do 5º ao 1º, guardando o mais surpreendente para o fim; cada item tem o nome e uma frase que diz por que ele está na lista. Feche perguntando qual surpreendeu mais.",
    scenes: "São 7 cenas: a abertura, uma por item (do 5 ao 1) e o fecho.",
    visual: "Um número gigante por cena (5, 4, 3, 2, 1), o nome do item e um ícone ou objeto simples que o represente.",
  },
};
export const formatBrief = (f?: string | null) => FORMAT_BRIEF[f ?? "explicativo"] ?? FORMAT_BRIEF.explicativo;

/**
 * Tamanho do roteiro. A voz fala umas 2,5 palavras por segundo já contando as pausas;
 * no edit, de frases muito curtas, cada ponto final vira quase um segundo de pausa e a conta cai para ~1,9.
 */
function scriptSize(ctx: VideoContext) {
  const deep = ctx.mode === "caprichado";
  const edit = ctx.format === "edit";
  const [min, max] = edit ? [25, 40] : deep ? [60, 90] : [35, 50];
  const rate = edit ? 1.9 : 2.5;
  const scenes = ctx.format === "lista" ? "7" : edit ? "10 a 16" : deep ? "12 a 18" : "7 a 11";
  const five = (n: number) => Math.round(n / 5) * 5;
  return { min, max, rate, scenes, words: [five(min * rate), five(max * rate)] as const };
}

const SYSTEM = `Você faz parte da equipe de criação do Viral3D, um estúdio que transforma um tema em um vídeo vertical curto (Reels, TikTok, Shorts), narrado e todo animado. Não há filmagem: o que aparece é animação (às vezes com um bonequinho 3D ou o próprio assunto falando), com a narração e a legenda da fala por cima.

Quem assiste está rolando o feed com o polegar. Decide em um ou dois segundos se fica e vai embora na primeira frase morna. Cada etapa do trabalho existe para segurar essa pessoa até o fim com informação verdadeira, contada de um jeito que dê vontade de mostrar para alguém.

Três compromissos valem em todas as etapas:
- Verdade primeiro. Só entra o que a pesquisa sustenta; detalhe que não foi confirmado fica de fora em vez de ser arredondado. Um vídeo que viraliza com um erro vira munição contra o canal.
- Língua falada. O texto vai ser ouvido uma única vez, em voz alta: frase curta, palavra comum e ordem direta valem mais do que elegância escrita.
- Idioma do vídeo. Tudo o que for narrado ou aparecer escrito na tela sai no idioma indicado em cada pedido, mesmo que estas instruções estejam em português.`;

const languageOf = (ctx: VideoContext) => LANGUAGES[voiceOf(ctx.voice).lang]?.write ?? "português do Brasil";
const pretty = (v: unknown) => JSON.stringify(v, null, 2);

const STYLE_NAMES = Object.keys(STYLE_NOTES);
const styleKey = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Estilo que o renderizador desenha: um dos 16 de public/agent-render/vocab.js (STYLE_NOTES), achado também
 * sem acento ou caixa. Nome desconhecido vira "Isométrico", como o próprio renderizador faz (styles/temas.js).
 */
export function renderStyle(style: string | null | undefined): string {
  if (style && STYLE_NAMES.includes(style)) return style;
  const key = styleKey(style ?? "");
  return STYLE_NAMES.find((name) => key && styleKey(name) === key) ?? "Isométrico";
}

/** Cabeçalho comum a todas as etapas: o que é o vídeo. */
function header(ctx: VideoContext) {
  const fmt = formatBrief(ctx.format);
  return [
    `Tema do vídeo: "${ctx.topic}"`,
    `Formato: ${fmt.name}. ${fmt.script}`,
    `Estilo de animação: ${renderStyle(ctx.style)}`,
    ctx.handle ? `Perfil que vai publicar: @${ctx.handle}` : "",
    `Idioma do vídeo: ${languageOf(ctx)} (tudo o que for narrado ou escrito na tela fica nesse idioma)`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Pesquisa na web. No computador é um passo só; pela API vira relatório + organização. */
function researchTask(ctx: VideoContext) {
  const count = ctx.mode === "caprichado" ? "6 a 8" : "4 a 6";
  return `${header(ctx)}

Sua etapa: pesquisa. É você quem garante que o vídeo tem o que dizer.

Pesquise o tema na web e traga de ${count} fatos que mereçam estar em um vídeo de menos de um minuto. Um bom fato para este trabalho tem quatro qualidades, e vale mais achar poucos com todas elas do que muitos com uma só:
- É concreto: tem número, medida, nome, data ou comparação ("pesa o mesmo que oitenta elefantes"), e não uma generalidade ("é muito pesado").
- Dá para ver: descreve algo que pode ser desenhado com objetos, setas e números (o que entra, o que sai, o que cresce, o que bate em quê). O vídeo é uma animação; fato que só existe como conceito abstrato não vira cena.
- Surpreende: contraria o que a maioria acha, ou mostra um mecanismo que quase ninguém conhece. O teste é: quem ouvir isso vai querer contar para alguém?
- Está confirmado: você abriu a página e leu a afirmação lá. Prefira fonte primária ou de referência (instituição científica, universidade, agência oficial, enciclopédia, veículo de jornalismo reconhecido). Blog sem autor, fórum e página que só repete outra não contam. Se duas fontes confiáveis discordam de um número, fique com o mais conservador ou descarte o fato.

Procure também a explicação por trás do tema (o porquê, em uma ou duas etapas simples), porque é ela que vira o miolo do roteiro. E garanta pelo menos um fato que sirva de abertura (o mais contraintuitivo) e um que sirva de fecho (o que faz a pessoa olhar o assunto de outro jeito).

Para cada fato, guarde o título e a URL exata da página que você leu, e não a página inicial do site nem um link de busca. Quem usa o painel vai clicar para conferir, e um link que não leva à afirmação derruba a confiança em todo o resto. O que você não conseguir confirmar, descarte sem trocar por suposição: menos fatos, todos certos, é um resultado melhor do que a cota cheia.

Em "angle", escreva em uma frase o ângulo mais contraintuitivo do tema, aquele que faz alguém parar e pensar "espera, como assim?". É por ele que o vídeo vai começar. Em cada "claim", uma frase curta que se sustenta sozinha, com o número ou a comparação dentro.`;
}

/*
 * O que o storyboard pode pedir, tirado do vocabulário do renderizador (public/agent-render/vocab.js e props/):
 * um palco, prop ou efeito novo lá aparece aqui sozinho.
 */
const idsOf = (list: { id: string }[], skip: string[] = []) => list.map((v) => v.id).filter((id) => !skip.includes(id)).join(", ");
const PROP_LIBRARY = (CATEGORIAS as { nome: string; props: { nome: string }[] }[])
  .map((cat) => `${cat.nome.toLowerCase()}: ${cat.props.map((p) => p.nome).join(", ")}`)
  .join("; ");
const STORY_PIECES_3D = [
  `- Um palco por cena, que é o lugar onde ela acontece: ${idsOf(STAGES, ["nenhum"])}. Trocar de palco é trocar de lugar.`,
  `- Objetos prontos de uma biblioteca, chamados pelo nome (${PROP_LIBRARY}).`,
  `- Para o que não está na biblioteca: uma figura de emoji em pé (bicho, comida, símbolo) ou um objeto montado com formas simples (${idsOf(SHAPES)}).`,
  `- Etiquetas curtas presas aos objetos, um número grande em destaque e efeitos que mostram o que não se vê (${idsOf(EFFECTS)}).`,
  `- Entradas (${idsOf(ENTRANCES, ["nenhuma"])}), movimentos no lugar (${idsOf(MOTIONS, ["parado"])}) e câmera (${idsOf(CAMERAS)}).`,
].join("\n");
const STORY_PIECES_2D =
  "- Cada cena tem só três peças: um título curto, de uma a três figuras (emojis grandes, de leitura imediata) e, quando a fala diz um número, um número em destaque. Não há palco, setas, partículas, etiquetas presas a objetos nem movimento de câmera.";

/** O pedido de cada etapa de texto (sem a instrução de formato, que depende de onde roda). */
function task(skill: AiSkill, ctx: VideoContext, report?: string): string {
  const fmt = formatBrief(ctx.format);
  const flat = formatOf(ctx.format).render === "2d";
  const hooks = (ctx.steps.ganchos as SkillOutput<"ganchos"> | undefined)?.hooks;
  const hook = hooks?.[ctx.hookChoice ?? 0]?.text ?? hooks?.[0]?.text ?? "";

  switch (skill) {
    case "pesquisa":
      // modo API: a busca já foi feita; aqui só se organiza o relatório
      return `${header(ctx)}

Relatório da pesquisa na web:
${report}

Organize o relatório no formato pedido: um item por fato, com a afirmação em uma frase curta que se sustenta sozinha e a fonte (título e URL exatamente como aparecem no relatório). Inclua só fatos que tenham fonte; não complete com o que você lembra. Em "angle", o ângulo mais contraintuitivo do tema, em uma frase.`;

    case "ganchos":
      return `${header(ctx)}

Fatos verificados na pesquisa:
${pretty(ctx.steps.pesquisa)}

Sua etapa: ganchos. Escreva exatamente 5 aberturas para este vídeo, uma de cada tipo e nesta ordem, para a pessoa escolher:
1. Contradição: afirma o contrário do que todo mundo acredita, e os fatos sustentam ("O céu não é azul.").
2. Pergunta: algo que a pessoa não sabe responder e passa a querer saber ("Por que o gato ronrona até machucado?").
3. Número: um dado concreto e inesperado dito logo de cara ("Vinte e seis vezes por segundo.").
4. Segredo: algo que está na frente de todo mundo e quase ninguém repara ("Seu olho tem um buraco cego agora mesmo.").
5. Cena: joga a pessoa dentro de uma situação concreta, no presente ("Você está a dez mil metros e a janela trinca.").

O gancho é a primeira coisa que se ouve, antes de qualquer contexto. Ele funciona quando abre uma lacuna (a pessoa sente que falta uma informação e fica para recebê-la) e falha quando entrega tudo, quando é genérico ou quando soa como propaganda. Por isso:
- Cabe em cerca de 2 segundos de fala: até umas 8 palavras, 10 no máximo. Diga em voz alta na cabeça; se precisar respirar no meio, corte.
- Vai direto ao fato. Fórmulas como "você sabia que", "neste vídeo", "hoje vamos falar" e "prepare-se" avisam que é mais um vídeo igual aos outros, e o polegar segue.
- Promete só o que os fatos acima cumprem. Exagero ("ninguém sabe", "a ciência não explica", "vai mudar sua vida") rende clique e, logo depois, comentário de gente corrigindo. Se a pesquisa não sustenta, não escreva.
- É uma frase para ser falada: número do jeito que se diz, sem símbolo, sem emoji, sem hashtag.
- Os cinco partem de fatos ou ângulos diferentes da pesquisa, para que a escolha seja de verdade.

Em "why", diga em uma frase curta que curiosidade aquele gancho abre e qual fato da pesquisa o sustenta.`;

    case "roteiro": {
      const size = scriptSize(ctx);
      return `${header(ctx)}

Fatos verificados na pesquisa:
${pretty(ctx.steps.pesquisa)}

Gancho escolhido para abrir: "${hook}"

Sua etapa: roteiro. Escreva a narração completa do vídeo, cena por cena. O que estiver em "narration" será dito em voz alta por uma voz sintetizada, exatamente como escrito, e nada além disso.

Tamanho: de ${size.min} a ${size.max} segundos, em ${size.scenes} cenas. A voz fala cerca de ${String(size.rate).replace(".", ",")} palavras por segundo já contando as pausas, então o roteiro inteiro tem de ${size.words[0]} a ${size.words[1]} palavras. Conte as palavras antes de entregar: roteiro comprido é o erro mais comum, e o vídeo que passa do tempo perde gente no fim.${fmt.scenes ? ` ${fmt.scenes}` : ""}${ctx.format === "edit" ? "" : " Cada cena tem de 3 a 7 segundos de fala (umas 8 a 18 palavras): mais longa que isso, a imagem fica parada tempo demais e a atenção cai; mais curta, não dá tempo de ler a tela. A exceção é a cena do gancho, que dura só o que o gancho dura."}

Estrutura, pensada para a pessoa ficar até o fim${["lista", "historinha", "falante", "vlog"].includes(ctx.format ?? "") ? " (adapte ao formato descrito acima, que manda na ordem das cenas)" : ""}:
1. Gancho (cena 1): o gancho escolhido, palavra por palavra, e só ele.
2. Promessa (cena 2): uma frase que diz o que a pessoa ganha se ficar, sem entregar a resposta. É ela que transforma curiosidade em compromisso ("E o motivo está dentro do seu olho.").
3. Desenvolvimento: uma ideia por cena, cada cena puxando a seguinte. Comece pelo que a pessoa já conhece e leve até o que ela não sabe.
4. Virada: perto de dois terços do vídeo, o fato mais surpreendente da pesquisa. É a resposta que o gancho prometeu e a recompensa de quem ficou.
5. Fecho (última cena): uma frase que faça rever ou comentar. Ou ela liga de volta ao gancho de um jeito que só agora faz sentido, ou devolve uma pergunta fácil de responder nos comentários. Sem despedida e sem pedir para seguir.

Uma ideia visual por cena. A etapa seguinte transforma cada cena em uma imagem, então fale de coisas que dá para desenhar (objetos, tamanhos, movimentos, quantidades) e não de abstrações. Se uma cena não sugere imagem nenhuma, reescreva com um exemplo ou uma comparação concreta.

Como escrever para a voz:
- Frases curtas, na ordem direta, com palavras do dia a dia. Uma ideia por frase; frase com duas vírgulas costuma ser duas frases.
- Números do jeito que a voz deve dizer: "trezentos mil quilômetros por segundo", "dois vírgula cinco", "noventa por cento", "mil novecentos e sessenta e nove". Algarismos, símbolos (%, °, km/h), siglas pouco conhecidas, parênteses e emojis fazem a voz sintetizada tropeçar ou ler errado.
- Arredonde para o que o ouvido guarda ("quase oito minutos" em vez de "oito minutos e dezenove segundos"), sem distorcer o fato.
- Fale com quem ouve ("você") e no presente.
- Fórmulas gastas tiram a força do texto, porque quem ouve sente que já viu esse vídeo: "você sabia que", "neste vídeo", "vamos descobrir", "prepare-se", "a resposta vai te surpreender", "e não é só isso", "fique até o final".
- Só afirme o que está nos fatos verificados. Se faltar um dado para ligar duas ideias, ligue com lógica simples, nunca com um fato inventado.

Em "start", o tempo estimado em que a cena começa (m:ss), somando as palavras das cenas anteriores; a primeira é 0:00. Em "duration_seconds", o total estimado.`;
    }

    case "storyboard": {
      const script = ctx.steps.roteiro as SkillOutput<"roteiro"> | undefined;
      return `${header(ctx)}

Roteiro:
${pretty(script)}

Sua etapa: storyboard. Para cada cena do roteiro, na mesma ordem e com a mesma numeração (${script?.scenes.length ?? 0} cenas), descreva a imagem que acompanha a fala. Quem lê o seu texto é o diretor de cena, que monta a animação com um conjunto limitado de peças. Quanto mais o storyboard falar a língua dessas peças, mais o vídeo final se parece com o que você imaginou.

O que o renderizador sabe construir neste formato: ${fmt.visual}
${flat ? STORY_PIECES_2D : STORY_PIECES_3D}

O que ele não sabe fazer, e portanto não adianta pedir: imagem fotorrealista, pessoas com rosto e expressão, mãos, multidões, cenário cheio de detalhes${flat ? "" : " (o palco é um bloco simples com poucos objetos em cima)"}, líquido e fumaça realistas, texturas finas, texto longo na tela${flat ? "" : ", objeto que atravessa a cena de um ponto a outro (mostre o trajeto com uma seta ou um fluxo)"} e linguagem de cinema (plano-detalhe, desfoque de fundo, câmera tremida). Quando a ideia pedir algo assim, traduza para um símbolo simples: ${flat ? '"o pulmão" vira a figura 🫁; "a atmosfera" vira 🌍 com uma nuvem ☁️ ao lado' : '"o pulmão" vira duas formas rosadas que incham e murcham; "a atmosfera" vira uma casca fina e translúcida em volta de uma esfera azul'}.

Em "visual", em 2 a 4 frases, diga nesta ordem:
${
  flat
    ? `1. O protagonista da cena: uma figura (diga qual emoji ou objeto) ou, quando a fala diz um número, o número. Um protagonista por cena.
2. Os coadjuvantes, se houver, no máximo dois: que figuras são.
3. O que aparece junto com qual palavra da fala: "a gota entra quando a narração diz 'gota'".
As cores e o fundo ficam por conta do renderizador e do estilo.`
    : `1. O lugar (um dos palcos) e o objeto principal: o que é (de preferência um da biblioteca; senão uma figura ou formas simples) e onde fica (centro, esquerda, direita, alto; na frente ou ao fundo). Um protagonista por cena.
2. Os coadjuvantes, no máximo três: o que são e onde ficam em relação ao principal.
3. O que entra ou acontece, amarrado à fala: "quando a narração diz 'espalha', pontinhos azuis saem do raio para todos os lados".
4. As cores: cada objeto com a cor que ele tem de verdade (sol amarelo, água azul, folha verde), porque é pela cor que um objeto simples é reconhecido de relance; e uma cor de destaque só para o que carrega o significado da cena (o que acende, o que muda), dentro do estilo ${renderStyle(ctx.style)}.`
}

Pense em continuidade: quando duas cenas falam do mesmo objeto${flat ? "" : " ou do mesmo lugar"}, mantenha-o${flat ? "" : " (e o palco)"} e mude só o que a fala pede. Trocar o cenário inteiro a cada cena cansa e confunde. E pense na tela de celular: poucas coisas, grandes e lado a lado; o renderizador cuida sozinho do enquadramento, do título e da legenda da fala.

Em "camera", um movimento só, em poucas palavras${flat ? ' (neste formato a câmera não se mexe: escreva "parada")' : ' ("aproxima devagar do prisma", "gira lentamente em volta", "parada")'}. Em "on_screen_text", o texto curto que aparece escrito: de 1 a 4 palavras ou um número com unidade ("300 mil km/s"), no idioma do vídeo. Ele reforça a ideia da cena e não repete a frase da narração, porque a legenda já faz isso. Deixe vazio quando a imagem falar sozinha.`;
    }

    case "legenda":
      return `${header(ctx)}

Roteiro:
${pretty(ctx.steps.roteiro)}

Sua etapa: texto do post. Escreva o que acompanha o vídeo na hora de publicar, no idioma do vídeo.

"caption": a legenda, com 2 a 4 linhas curtas separadas por quebra de linha.
- A primeira linha é um gancho por conta própria. Nas redes só ela aparece antes do "ver mais", então precisa dar vontade de assistir sem depender do resto. Não copie o gancho do vídeo palavra por palavra: dê outro ângulo do mesmo fato.
- O meio acrescenta um detalhe concreto ou diz para quem o vídeo é.
- A última linha é uma pergunta ligada ao tema e fácil de responder em poucas palavras ("Qual cor você achava que era?"). Pergunta que pede uma escolha ou uma experiência rende comentário; "gostou?" não rende.
- Sem hashtags dentro da legenda (elas vão no campo próprio), no máximo um emoji, e nada de "link na bio" ou pedido para seguir.
- Só afirme o que está no roteiro.

"hashtags": de 5 a 8, sem o símbolo # e sem espaços, do específico para o amplo: duas ou três do assunto exato, duas ou três do nicho (ciência, curiosidades, o tema da área) e uma ou duas amplas. As genéricas demais ("fyp", "viral") não ajudam ninguém a achar o vídeo.

"music_mood": em uma frase, o clima da trilha que combina com o vídeo (gênero, andamento, instrumentos, energia), do jeito que a pessoa buscaria na biblioteca de áudio da rede. Exemplo: "lo-fi calmo com piano, andamento médio, clima curioso e leve".`;

    case "cenas":
      return cenasTask(ctx);

    case "narracao":
    case "sincronia":
    case "animacao":
      return ""; // montadas em buildJob
  }
}

/** Duração da narração gravada (ou a melhor estimativa, se ela ainda não existe). */
export function narrationSeconds(ctx: VideoContext) {
  const voice = ctx.steps.narracao as SkillOutput<"narracao"> | undefined;
  const sync = ctx.steps.sincronia as SkillOutput<"sincronia"> | undefined;
  const script = ctx.steps.roteiro as SkillOutput<"roteiro"> | undefined;
  return voice?.duration_seconds || sync?.words.at(-1)?.end || script?.duration_seconds || 45;
}

/** As falas na ordem em que foram gravadas: é por elas que as cenas são cortadas. */
export function spokenLines(ctx: VideoContext): string[] {
  const voice = ctx.steps.narracao as SkillOutput<"narracao"> | undefined;
  if (voice?.script?.length) return voice.script;
  return ((ctx.steps.roteiro as SkillOutput<"roteiro"> | undefined)?.scenes ?? []).map((s) => s.narration.trim());
}

/** Direção de cena: o storyboard vira peças, posições e tempos exatos. */
function cenasTask(ctx: VideoContext) {
  const fmt = formatBrief(ctx.format);
  const story = (ctx.steps.storyboard as SkillOutput<"storyboard"> | undefined)?.scenes ?? [];
  const words: TimedWord[] = (ctx.steps.sincronia as SkillOutput<"sincronia"> | undefined)?.words ?? [];
  const duration = narrationSeconds(ctx);
  const lines = spokenLines(ctx);
  const timings = sceneTimings(lines.map((narration) => ({ narration })), words, duration);
  const language = languageOf(ctx);

  const scenes = lines
    .map((line, i) => {
      const t = timings[i];
      const board = story.find((s) => s.n === i + 1) ?? story[i];
      return [
        `Cena ${i + 1} · de ${t.start.toFixed(2)} a ${t.end.toFixed(2)} s`,
        `Fala: "${line}"`,
        board ? `Storyboard: ${board.visual}` : "",
        board?.camera ? `Câmera: ${board.camera}` : "",
        board?.on_screen_text ? `Texto na tela: "${board.on_screen_text}"` : "",
        t.words.length ? `Palavras (segundo em que cada uma começa): ${compactWords(t.words)}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");

  return `${header(ctx)}
O que o renderizador constrói neste formato: ${fmt.visual}

Sua etapa: direção de cena. Você transforma o storyboard em instruções exatas para o renderizador: que peças entram em cada cena, onde ficam, como se movem e em que segundo. O resultado é só dado, nunca código; o renderizador desenha. A narração já foi gravada e o tempo de cada palavra foi medido, então dá para acertar a imagem na palavra exata. É isso que faz um vídeo parecer editado à mão.

Duração da narração: ${duration.toFixed(2)} segundos.

Cenas, com o tempo real medido na gravação:

${scenes}

Como dirigir:
- Uma cena para cada cena acima, nos tempos medidos (uma fala longa pode virar duas cenas, como o guia explica). A troca acontece junto com a primeira palavra da fala seguinte; juntas, as cenas cobrem de 0 a ${duration.toFixed(2)} s sem buracos nem sobreposição.
- Dentro da cena, cada peça entra no instante em que a narração fala dela (use os tempos das palavras). A imagem que chega junto com a palavra parece intencional; a que chega antes entrega a surpresa, e a que chega depois parece erro.
- Siga o storyboard no conteúdo (objeto principal, o que se move, texto na tela) e adapte ao que as peças permitem. Se ele pedir algo que as peças não fazem, escolha o símbolo mais simples que passe a mesma ideia, em vez de aproximar mal um cenário complexo.
- Uma ideia por cena e um protagonista claro, grande o bastante para ser lido em uma tela de celular. Cena lotada de peças pequenas vira ruído: prefira poucas peças bem colocadas.
- Mantenha a continuidade: se duas cenas seguidas falam do mesmo objeto, ele continua no mesmo lugar e com a mesma cor, e muda só o que a fala pede.
- Todo texto que aparece na tela fica em ${language}, curto (o guia diz quantas palavras cabem em cada lugar), e reforça a ideia em vez de repetir a frase falada.

Guia das peças do renderizador (em caso de dúvida entre o guia e o que está acima, vale o guia):
${sceneGuide({ format: formatOf(ctx.format).id, style: renderStyle(ctx.style), duration, language })}`;
}

/**
 * Ajusta a direção de cena à narração gravada antes de salvar ou renderizar: normalização da v2 (tempos,
 * sinônimos, limites, ids, sobreposição). Aceita qualquer entrada e nunca falha. Não use numa direção de
 * cena do motor antigo (isLegacyScenes): ela viraria cenas vazias.
 */
export function fitScenes(graph: unknown, ctx: VideoContext): SceneGraphData {
  return normalizeSceneGraph(graph, { duration: narrationSeconds(ctx), format: formatOf(ctx.format).id });
}

/**
 * Confere a direção de cena que a IA devolveu (pelo agente ou pela API) e devolve já normalizada, pronta para salvar.
 * Recusa o formato do motor antigo (tarefa pedida antes da atualização) e resposta sem nenhuma cena, que a
 * normalização transformaria num vídeo vazio.
 */
export function acceptScenes(raw: unknown, ctx: VideoContext): { ok: true; graph: SceneGraphData } | { ok: false; error: string } {
  if (isLegacyScenes(raw)) return { ok: false, error: LEGACY_OUTPUT_ERROR };
  const scenes = raw && typeof raw === "object" ? (raw as { scenes?: unknown }).scenes : null;
  if (!Array.isArray(scenes) || !scenes.some((s) => s && typeof s === "object" && !Array.isArray(s))) {
    return { ok: false, error: "A direção de cena veio sem nenhuma cena. Tente rodar de novo." };
  }
  const parsed = SceneGraph.safeParse(fitScenes(raw, ctx));
  return parsed.success ? { ok: true, graph: parsed.data } : { ok: false, error: "As cenas vieram em um formato inesperado. Tente rodar de novo." };
}

/** A direção de cena salva é do motor antigo e não pode ir para o renderizador novo. */
export const hasLegacyScenes = (ctx: VideoContext) => isLegacyScenes(ctx.steps.cenas);

/** JSON Schema de uma saída, do jeito que os programas locais aceitam. */
function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  let full: Record<string, unknown>;
  try {
    full = z.toJSONSchema(schema);
  } catch {
    // formatos com transformações não têm versão "de saída": descreve o que a IA precisa entregar
    full = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" });
  }
  // sem o campo "$schema": o Claude Code recusa o formato quando ele vem junto
  const { $schema: _draft, ...rest } = full;
  void _draft;
  return rest;
}

const jsonOnly = (schema: object) =>
  `Responda somente com um objeto JSON válido, sem texto antes ou depois e sem bloco de código, seguindo este JSON Schema:\n${JSON.stringify(schema)}`;

/**
 * O que a tarefa de render ("animacao") leva em `job.schema` para o agente (public/agent.mjs, versão 8 em diante).
 * O agente monta com isto o props.json do renderizador: { style, format, topic, graph, words,
 * audio: <arquivo baixado de audio_path>, durationInFrames: calculado de `duration`, fps: 30 }.
 * O agente confere de novo que as cenas são da v2 (title e objects) antes de renderizar.
 */
export type RenderSpec = {
  /** um dos 16 estilos de vocab.js (STYLE_NOTES) */
  style: string;
  /** "explicativo" | "falante" | "vlog" (3D) | "edit" | "historinha" | "lista" (2D) */
  format: string;
  topic: string;
  /** direção de cena v2 já normalizada (null só se a etapa não existir, o que o painel não deixa acontecer) */
  graph: SceneGraphData | null;
  /** narração no armazenamento local ("<id do vídeo>/<arquivo>") */
  audio_path: string;
  /** palavras com o segundo em que começam e terminam */
  words: TimedWord[];
  /** duração da narração em segundos */
  duration: number;
  /** clima da trilha escrito no texto do post: o renderizador escolhe a trilha por ele ("" = a do formato) */
  music_mood: string;
};

/**
 * Monta a tarefa para rodar no computador do usuário (Claude Code ou Codex de lá).
 * Diferente do modo servidor, a pesquisa é um passo só: o programa local já tem busca na web.
 */
export function buildJob(skill: AiSkill, ctx: VideoContext): { kind: "llm" | "tts" | "stt" | "render"; web: boolean; schema: object; prompt: string } {
  // voz: o "prompt" é o próprio texto a ser falado, cena a cena
  if (skill === "narracao") {
    const scenes = (ctx.steps.roteiro as SkillOutput<"roteiro"> | undefined)?.scenes ?? [];
    return { kind: "tts", web: false, schema: voiceSpec(ctx.voice ?? NARRATION_VOICE, elevenVoices()), prompt: scenes.map((s) => s.narration.replace(/\s+/g, " ").trim()).join("\n") };
  }
  // legendas: o "prompt" é o caminho do áudio da narração; o idioma vem da voz
  if (skill === "sincronia") {
    const language = voiceOf(ctx.voice).lang.slice(0, 2).toLowerCase();
    return { kind: "stt", web: false, schema: { language }, prompt: (ctx.steps.narracao as SkillOutput<"narracao"> | undefined)?.audio_path ?? "" };
  }
  // animação: só render. As cenas já foram dirigidas (etapa "cenas") e vão normalizadas para o renderizador v2
  // (public/agent-render/run.mjs). Direção de cena do motor antigo nunca vai: viraria um vídeo vazio.
  if (skill === "animacao") {
    if (hasLegacyScenes(ctx)) throw new SkillError(LEGACY_SCENES_ERROR);
    const voice = ctx.steps.narracao as SkillOutput<"narracao"> | undefined;
    const sync = ctx.steps.sincronia as SkillOutput<"sincronia"> | undefined;
    const cenas = ctx.steps.cenas;
    const schema: RenderSpec = {
      style: renderStyle(ctx.style),
      format: formatOf(ctx.format).id,
      topic: ctx.topic,
      graph: cenas ? fitScenes(cenas, ctx) : null,
      audio_path: voice?.audio_path ?? "",
      words: sync?.words ?? [],
      duration: narrationSeconds(ctx),
      music_mood: (ctx.steps.legenda as SkillOutput<"legenda"> | undefined)?.music_mood ?? "",
    };
    return { kind: "render", web: false, prompt: "", schema };
  }
  const web = skill === "pesquisa";
  const schema = jsonSchemaOf(Schemas[skill]);
  return { kind: "llm", web, schema, prompt: `${SYSTEM}\n\n${web ? researchTask(ctx) : task(skill, ctx)}\n\n${jsonOnly(schema)}` };
}

/* ------------------------------------------------ modo reserva: etapas de texto pela API da Anthropic */

const DEFAULT_API_MODEL = "claude-opus-5-5";
// Se o modelo recusar um pedido, a API tenta de novo em um modelo reserva. O Haiku não tem essa opção.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const WITH_FALLBACK = new Set(["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5"]);

/**
 * Modelo da API para um vídeo: o do Claude escolhido (no vídeo ou como padrão do painel).
 * Escolhas do Codex, "automático" e apelidos sem id de API usam o Opus.
 */
export function apiChoice(ai: string | null | undefined): { ai: string; model: string } {
  const choice = aiOf(ai);
  return choice?.engine === "claude" && choice.api ? { ai: choice.id, model: choice.api } : { ai: "claude:opus", model: DEFAULT_API_MODEL };
}

const fallbackParams = (model: string) => (WITH_FALLBACK.has(model) ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {});
/** A direção de cena sempre no esforço alto; as outras seguem o modo do vídeo. */
const effortFor = (skill: AiSkill, ctx: VideoContext) => (skill === "cenas" || ctx.mode === "caprichado" ? ("high" as const) : ("medium" as const));

export class SkillError extends Error {}

let client: Anthropic | null = null;
function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    throw new SkillError("A IA ainda não foi configurada: defina ANTHROPIC_API_KEY no .env.local e reinicie o servidor.");
  }
  return (client ??= new Anthropic());
}

/** Etapa 1 da pesquisa: busca na web e devolve um relatório em texto com as fontes. */
async function researchOnWeb(ctx: VideoContext, model: string) {
  const deep = ctx.mode === "caprichado";
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    {
      role: "user",
      content: `${researchTask(ctx)}

Por enquanto, entregue um relatório em texto: cada fato em uma frase, seguido do título e da URL exata da página que o sustenta, e no fim o ângulo mais contraintuitivo do tema.`,
    },
  ];
  // um turno com busca na web pode pausar (pause_turn); reenviamos até terminar
  for (let i = 0; i < 4; i++) {
    const res = await anthropic().beta.messages.create({
      model,
      max_tokens: 16000,
      ...fallbackParams(model),
      output_config: { effort: effortFor("pesquisa", ctx) },
      system: SYSTEM,
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: deep ? 8 : 5 }],
      messages,
    });
    if (res.stop_reason === "refusal") throw new SkillError("A IA não pôde pesquisar esse tema. Tente reformular.");
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
  throw new SkillError("A pesquisa demorou demais. Tente de novo.");
}

/** Primeiro objeto JSON de um texto (o modelo às vezes embrulha em um bloco de código). */
function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Direção de cena pela API. O formato das cenas é grande demais para a saída estruturada da API,
 * então o JSON é pedido no texto e conferido aqui, como no computador.
 */
async function directScenes(ctx: VideoContext, model: string): Promise<SkillOutput<"cenas">> {
  const schema = jsonSchemaOf(Schemas.cenas);
  const res = await anthropic()
    .beta.messages.stream({
      model,
      max_tokens: 48000,
      ...fallbackParams(model),
      output_config: { effort: effortFor("cenas", ctx) },
      system: SYSTEM,
      messages: [{ role: "user", content: `${cenasTask(ctx)}\n\n${jsonOnly(schema)}` }],
    })
    .finalMessage();
  if (res.stop_reason === "refusal") throw new SkillError("A IA não pôde dirigir as cenas deste tema. Tente reformular.");
  if (res.stop_reason === "max_tokens") throw new SkillError("A resposta veio incompleta. Tente de novo.");
  const accepted = acceptScenes(extractJson(res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("")), ctx);
  if (!accepted.ok) throw new SkillError(accepted.error);
  return accepted.graph;
}

/** Roda uma etapa de texto pela API (AI_SERVER_FALLBACK=1), no modelo do Claude escolhido para o vídeo. */
export async function runSkill<S extends AiSkill>(skill: S, ctx: VideoContext): Promise<SkillOutput<S>> {
  if (JOB_KIND[skill]) throw new SkillError("Esta etapa só roda no computador conectado.");
  const { model } = apiChoice(ctx.ai);
  try {
    if (skill === "cenas") return (await directScenes(ctx, model)) as SkillOutput<S>;
    const report = skill === "pesquisa" ? await researchOnWeb(ctx, model) : undefined;
    const res = await anthropic().beta.messages.parse({
      model,
      max_tokens: 16000,
      ...fallbackParams(model),
      output_config: { effort: effortFor(skill, ctx), format: betaZodOutputFormat(Schemas[skill]) },
      system: SYSTEM,
      messages: [{ role: "user", content: task(skill, ctx, report) }],
    });
    if (res.stop_reason === "refusal") throw new SkillError("A IA não pôde gerar essa etapa para esse tema. Tente reformular.");
    if (res.stop_reason === "max_tokens" || !res.parsed_output) throw new SkillError("A resposta veio incompleta. Tente de novo.");
    return res.parsed_output as SkillOutput<S>;
  } catch (e) {
    if (e instanceof SkillError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new SkillError("A chave da IA é inválida. Confira ANTHROPIC_API_KEY.");
    if (e instanceof Anthropic.NotFoundError) throw new SkillError(`A sua chave não tem acesso ao modelo ${model}. Escolha outra IA para este vídeo.`);
    if (e instanceof Anthropic.RateLimitError) throw new SkillError("Muitos pedidos ao mesmo tempo. Espere um minuto e tente de novo.");
    if (e instanceof Anthropic.APIConnectionError) throw new SkillError("Não foi possível falar com a IA. Tente de novo.");
    if (e instanceof Anthropic.APIError) throw new SkillError(`Erro da IA (${e.status ?? "?"}). Tente de novo.`);
    throw e;
  }
}
