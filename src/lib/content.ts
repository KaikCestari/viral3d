export const STYLES: [string, string][] = [
  ["Anatomia", "linear-gradient(135deg,#e0673a,#191612)"],
  ["Linhas", "linear-gradient(135deg,#6f9bb0,#191612)"],
  ["Mundo 3D", "linear-gradient(135deg,#7f8fe0,#191612)"],
  ["Massinha", "linear-gradient(135deg,#e89a7a,#191612)"],
  ["Livro Pop-up", "linear-gradient(135deg,#c79081,#191612)"],
  ["Inflável", "linear-gradient(135deg,#e57f9c,#191612)"],
  ["Cristal", "linear-gradient(135deg,#9cb7d6,#191612)"],
  ["Isométrico", "linear-gradient(135deg,#7fa58b,#191612)"],
  ["Malha", "linear-gradient(135deg,#8cb35a,#191612)"],
  ["Suíço", "linear-gradient(135deg,#c2412d,#191612)"],
  ["Feltro", "linear-gradient(135deg,#b8946a,#191612)"],
  ["Silhueta", "linear-gradient(135deg,#4f6f80,#191612)"],
  ["Facetado", "linear-gradient(135deg,#e5a33c,#191612)"],
  ["Linha Única", "linear-gradient(135deg,#9c9385,#191612)"],
  ["Museu", "linear-gradient(135deg,#b8946a,#191612)"],
  ["Contorno", "linear-gradient(135deg,#6f9bb0,#191612)"],
];

export const FEATURES = [
  "Agentes prontos: pesquisa, roteiro, voz, legendas e animação",
  "Mais de 30 estilos de animação 3D",
  "Estúdio para rodar, revisar e aprovar cada etapa",
  "Pesquisa, roteiro, narração, legenda e trilha",
  "Vários perfis, cada um com sua paleta",
  "Publicação e agendamento no Instagram, TikTok e YouTube",
  "Reaproveite a narração em outro estilo",
  "Modo rápido e modo caprichado",
];

export const FAQ: [string, string][] = [
  ["É grátis mesmo?", "Sim. O app é grátis e não tem limite de vídeos. A IA roda na sua própria assinatura do Claude ou do ChatGPT."],
  ["Tem narração?", "Tem. São 14 vozes neurais em português, grátis. Se você tem conta na ElevenLabs, cole a chave da API em Voz e use as vozes dela, inclusive as clonadas (gasta os créditos da sua conta). O Whisper marca cada palavra para a legenda acompanhar a fala."],
  ["Preciso de alguma conta de IA?", "Sim, do Claude Code ou do Codex (ChatGPT) instalado e logado no seu computador. As skills rodam com a sua conta; nada passa pelos nossos servidores."],
  ["Funciona em qual computador?", "Windows, Mac (Apple Silicon ou Intel) ou Linux. Você baixa o app e instala como qualquer programa."],
  ["Preciso criar conta? Onde ficam meus vídeos?", "Não precisa de conta. Cada pessoa tem o próprio banco, que o app cria e guarda no seu computador junto com os vídeos. Nada fica num servidor nosso."],
  ["Preciso saber programar ou mexer com 3D?", "Não. Você escreve o tema em português e o app cuida do resto."],
  ["Qual a duração dos vídeos?", "De 30 segundos a 3 minutos, no formato vertical 9:16."],
  ["Quais tipos de vídeo ele faz?", "Seis formatos: explicativo com maquetes 3D, falante (o assunto fala com você), vlog com um bonequinho 3D, edit com tipografia cinética, historinha e top lista. Os três últimos renderizam em 2D, bem mais rápido."],
  ["Ele posta sozinho?", "Pode postar. Ele abre um navegador no seu computador; você entra nas redes uma vez e a IA envia o vídeo e a legenda por você. Automatizar postagens vai contra os termos de algumas redes e pode bloquear a conta, então também dá para usar as APIs oficiais."],
  ["Os vídeos são meus?", "Sim. Você pode postar e monetizar à vontade."],
  ["Posso ajudar no projeto?", "Pode. O código é público no GitHub: abra uma issue para relatar um problema ou sugerir algo, ou mande um pull request."],
];

export const VIDEO_STATUS: Record<string, string> = {
  pesquisa: "Pesquisando",
  roteiro: "Roteiro",
  storyboard: "Storyboard",
  render: "Renderizando",
  pronto: "Pronto",
  publicado: "Publicado",
  erro: "Erro",
};

/**
 * Vídeos de exemplo da galeria. Coloque os arquivos em public/videos/:
 *   <slug>.mp4      (vertical 9:16, sem som, toca em loop na grade)
 *   <slug>.jpg      (capa opcional)
 *   <slug>-som.mp4  (versão narrada opcional, toca ao abrir o vídeo)
 * Enquanto o arquivo não existir, a página mostra um card animado no lugar.
 */
export type ExampleVideo = { slug: string; style: string; topic: string; tint: string; desc: string };
export const VIDEOS: ExampleVideo[] = [
  { slug: "anatomia", style: "Anatomia", topic: "Como construir uma piscina", tint: "#e0673a", desc: "Um manual técnico em 3D que se desmonta, abre em corte e mostra por dentro como a coisa funciona, com etiquetas presas a cada peça." },
  { slug: "linhas", style: "Linhas", topic: "Você é um coração", tint: "#6f9bb0", desc: "Traço branco fino no fundo preto, desenhado ao vivo. Só o que importa acende em néon, e cada cor quer dizer uma coisa." },
  { slug: "mundo-3d", style: "Mundo 3D", topic: "Por que o micro-ondas trava o Wi-Fi", tint: "#7f8fe0", desc: "Um mundo 3D de brinquedo, colorido e ensolarado, onde a câmera voa de um lugar da história para o outro e entra dentro das coisas." },
  { slug: "massinha", style: "Massinha", topic: "Por que o avião não cai?", tint: "#e89a7a", desc: "Maquetes de massinha feitas à mão numa mesa de ateliê, e a câmera passeia de uma para a outra num plano só, até voltar ao começo." },
  { slug: "popup", style: "Livro Pop-up", topic: "Por que o avião não cai?", tint: "#c79081", desc: "Um livro pop-up de papel aberto sobre a mesa: a cada assunto a página vira e as peças se levantam." },
  { slug: "inflavel", style: "Inflável", topic: "Por que o avião não cai?", tint: "#e57f9c", desc: "Tudo vira boia e bexiga num estúdio de cor pastel: o que entra enche com um quique, e as palavras da legenda enchem de ar." },
  { slug: "cristal", style: "Cristal", topic: "Por que o avião não cai?", tint: "#9cb7d6", desc: "Esculturas de vidro num estúdio escuro, com a borda brilhando e a cor correndo por dentro das peças, como líquido ou luz." },
  { slug: "isometrico", style: "Isométrico", topic: "Por que o avião não cai?", tint: "#7fa58b", desc: "Cada ideia vira uma maquete flutuante: um bloco de terra cortado, com as camadas à mostra e a cena montada em cima." },
  { slug: "malha", style: "Malha", topic: "Por que o avião não cai?", tint: "#8cb35a", desc: "Objetos em 3D feitos de arame branco fino sobre fundo preto, montados linha por linha enquanto a câmera voa em volta e por dentro deles." },
  { slug: "suico", style: "Suíço", topic: "Por que o avião não cai?", tint: "#c2412d", desc: "Um cartaz suíço em movimento: grade fina sobre papel claro, formas geométricas, números gigantes e uma cor só para o que importa." },
  { slug: "feltro", style: "Feltro", topic: "Por que o avião não cai?", tint: "#b8946a", desc: "Um mundo de feltro e lã costurado à mão: botões, nuvens de algodão, mar de tricô e linhas costurando a cena." },
  { slug: "silhueta", style: "Silhueta", topic: "Por que o avião não cai?", tint: "#4f6f80", desc: "Formas pretas recortadas em papel que se transformam umas nas outras sem parar, com pulos, quiques e mergulhos." },
  { slug: "facetado", style: "Facetado", topic: "Por que o avião não cai?", tint: "#e5a33c", desc: "Arte de triângulos em 3D: cada assunto vira um pôster de pôr do sol ou de noite, e na troca a cena se desmonta em triângulos." },
  { slug: "linha-unica", style: "Linha Única", topic: "Por que o avião não cai?", tint: "#9c9385", desc: "Uma só linha preta, que nunca sai do papel, desenha o assunto e se transforma em cada imagem seguinte." },
  { slug: "museu", style: "Museu", topic: "Por que o avião não cai?", tint: "#b8946a", desc: "Uma visita a uma exposição: cada frase vira uma peça em exibição, e a luz dos focos mostra o que importa." },
  { slug: "contorno", style: "Contorno", topic: "Por que o avião não cai?", tint: "#6f9bb0", desc: "Desenho técnico em 3D feito só de linha preta sobre fundo branco: as peças se desenham, se separam e se juntam." },
];

/**
 * Formatos de vídeo. Cada um muda o roteiro (estrutura e ritmo) e o render.
 * Os 2D não usam placa de vídeo: renderizam bem mais rápido que o 3D.
 */
export type FormatId = "explicativo" | "falante" | "vlog" | "edit" | "historinha" | "lista";
export const FORMATS: { id: FormatId; name: string; desc: string; render: "3d" | "2d" }[] = [
  { id: "explicativo", name: "Explicativo 3D", desc: "Maquetes 3D no estilo escolhido explicam o tema, cena a cena.", render: "3d" },
  { id: "falante", name: "Falante 3D", desc: "O próprio assunto ganha olhos e boca e conta a história dele: \"Eu sou o seu fígado...\".", render: "3d" },
  { id: "vlog", name: "Vlog 3D", desc: "Um bonequinho 3D vive o tema num \"um dia na vida\", falando com a câmera.", render: "3d" },
  { id: "edit", name: "Edit / motion", desc: "Tipografia cinética: frases curtas batendo na tela no ritmo da fala.", render: "2d" },
  { id: "historinha", name: "Historinha", desc: "O tema vira uma história com personagem, em páginas de livro ilustrado.", render: "2d" },
  { id: "lista", name: "Top lista", desc: "Contagem regressiva de 5 itens, um número gigante por cena.", render: "2d" },
];
export const formatOf = (id: string | null | undefined) => FORMATS.find((f) => f.id === id) ?? FORMATS[0];

/**
 * Skills do estúdio, na ordem do fluxo. `needs` são as etapas que precisam
 * estar prontas antes; `ready: false` = ainda não disponível no painel.
 */
export type SkillSlug = "pesquisa" | "ganchos" | "roteiro" | "storyboard" | "narracao" | "sincronia" | "legenda" | "cenas" | "animacao" | "publicar";
export type Skill = { slug: SkillSlug; name: string; desc: string; icon: string; tint: string; needs: SkillSlug[]; ready: boolean };
export const SKILLS: Skill[] = [
  { slug: "pesquisa", name: "Pesquisa", desc: "Busca o tema na web e confere cada fato na fonte.", icon: "🔎", tint: "#6f9bb0", needs: [], ready: true },
  { slug: "ganchos", name: "Ganchos", desc: "Escreve 3 aberturas para prender nos 2 primeiros segundos.", icon: "🪝", tint: "#f0764a", needs: ["pesquisa"], ready: true },
  { slug: "roteiro", name: "Roteiro", desc: "Roteiro de 30s a 3min com tempo marcado por cena.", icon: "📝", tint: "#c9a27a", needs: ["pesquisa", "ganchos"], ready: true },
  { slug: "storyboard", name: "Storyboard", desc: "Descreve cada cena no estilo 3D escolhido.", icon: "🎞", tint: "#7f8fe0", needs: ["roteiro"], ready: true },
  { slug: "narracao", name: "Narração", desc: "Grava o roteiro com uma voz neural em português, a mesma em todos os vídeos.", icon: "🎙", tint: "#e57f9c", needs: ["roteiro"], ready: true },
  { slug: "sincronia", name: "Legendas", desc: "O Whisper ouve a narração e marca o tempo de cada palavra.", icon: "🔤", tint: "#9cb7d6", needs: ["narracao"], ready: true },
  { slug: "legenda", name: "Texto do post", desc: "Legenda do post, hashtags e clima da trilha sonora.", icon: "💬", tint: "#b8946a", needs: ["roteiro"], ready: true },
  { slug: "cenas", name: "Direção de cena", desc: "Monta cada cena peça por peça, no tempo exato da narração.", icon: "🎬", tint: "#a98ad6", needs: ["storyboard", "narracao", "sincronia"], ready: true },
  { slug: "animacao", name: "Animação 3D", desc: "Renderiza o vídeo final em 1080×1920, com narração e legendas.", icon: "🧊", tint: "#7fa58b", needs: ["cenas", "narracao", "sincronia"], ready: true },
  { slug: "publicar", name: "Publicar", desc: "Publica ou agenda no Instagram, TikTok e YouTube.", icon: "🚀", tint: "#8cb35a", needs: ["animacao", "legenda"], ready: false },
];

/** Próxima etapa que já pode rodar, dado o que está feito. */
export function nextSkill(done: string[], skip: string[] = []): Skill | undefined {
  return SKILLS.find((s) => s.ready && !done.includes(s.slug) && !skip.includes(s.slug) && s.needs.every((n) => done.includes(n)));
}

/** Todas as etapas que dependem de uma (direta ou indiretamente), na ordem do fluxo. */
export function dependents(slug: string): SkillSlug[] {
  const hit = new Set<string>([slug]);
  // SKILLS está em ordem de dependência: uma passada basta
  for (const s of SKILLS) if (s.needs.some((n) => hit.has(n))) hit.add(s.slug);
  return SKILLS.filter((s) => s.slug !== slug && hit.has(s.slug)).map((s) => s.slug);
}

/**
 * Vídeos renderizados antes de existir a "Direção de cena" já têm o vídeo final e não têm essa etapa.
 * Eles continuam prontos: a etapa conta como pulada e nunca entra na fila sozinha.
 */
export function skippedSkills(done: string[], pronto: boolean): SkillSlug[] {
  return pronto && !done.includes("cenas") ? ["cenas"] : [];
}


/** As IAs que o computador do usuário pode usar. `id` é o que o programa local reporta. */
export type EngineId = "claude" | "codex";
/** Ferramentas locais que não são Claude/ChatGPT (voz, transcrição e render). */
export const LOCAL_TOOLS: Record<string, { name: string; mark: string; tint: string }> = {
  piper: { name: "voz neural", mark: "♪", tint: "#e57f9c" },
  whisper: { name: "Whisper local", mark: "≋", tint: "#9cb7d6" },
  remotion: { name: "renderizador (Remotion)", mark: "▣", tint: "#7fa58b" },
  api: { name: "API da Anthropic", mark: "✳", tint: "#f0764a" },
};
export const ENGINES: Record<EngineId, { name: string; short: string; mark: string; tint: string }> = {
  claude: { name: "Claude Code", short: "Claude", mark: "✳", tint: "#f0764a" },
  codex: { name: "ChatGPT (Codex)", short: "ChatGPT", mark: "◎", tint: "#5ecb97" },
};
export const engineOf = (id: string | null | undefined) =>
  id && id in ENGINES ? ENGINES[id as EngineId] : id && id in LOCAL_TOOLS ? LOCAL_TOOLS[id] : null;

/**
 * IA e modelo que escrevem as etapas de texto de um vídeo (pesquisa, ganchos, roteiro, storyboard,
 * texto do post e direção de cena). O id é "<programa>:<modelo>"; `null` no vídeo = automático
 * (usa o padrão do painel).
 */
export type AiChoice = {
  /** "claude:fable", "codex:default", "claude:<modelo digitado>"… */
  id: string;
  /** programa que roda no computador */
  engine: EngineId;
  /** modelo passado ao programa (`claude --model`, `codex exec -m`); null = o padrão do programa */
  model: string | null;
  /** id do modelo na API da Anthropic (modo reserva AI_SERVER_FALLBACK); null = não se aplica */
  api: string | null;
  name: string;
  /** nome curto, para selos e listas */
  short: string;
  desc: string;
  /** modelo digitado à mão (fora do catálogo) */
  custom?: boolean;
};

export const AI_CHOICES: AiChoice[] = [
  { id: "claude:default", engine: "claude", model: null, api: null, name: "Claude Code", short: "Claude", desc: "Usa o modelo padrão do seu Claude Code." },
  { id: "claude:fable", engine: "claude", model: "fable", api: "claude-fable-5-2", name: "Claude Fable 5.2", short: "Fable 5.2", desc: "O mais capaz: melhor roteiro e direção de cena. Mais lento." },
  { id: "claude:opus", engine: "claude", model: "opus", api: "claude-opus-5-5", name: "Claude Opus 5.5", short: "Opus 5.5", desc: "Equilíbrio entre qualidade e velocidade." },
  { id: "claude:sonnet", engine: "claude", model: "sonnet", api: "claude-sonnet-5-5", name: "Claude Sonnet 5.5", short: "Sonnet 5.5", desc: "Rápido, bom para o dia a dia." },
  { id: "claude:haiku", engine: "claude", model: "haiku", api: "claude-haiku-5-5", name: "Claude Haiku 5.5", short: "Haiku 5.5", desc: "O mais rápido e leve." },
  { id: "codex:default", engine: "codex", model: null, api: null, name: "ChatGPT (Codex)", short: "ChatGPT", desc: "Usa o modelo padrão da sua conta do Codex." },
];

/** Formato aceito para um modelo digitado à mão: "claude:<modelo>" ou "codex:<modelo>". */
export const AI_CUSTOM_MODEL = /^[\w.\-\[\]]{1,60}$/;

/** Descreve uma escolha de IA (do catálogo ou digitada). Devolve null se o id for inválido ou vazio. */
export function aiOf(id: string | null | undefined): AiChoice | null {
  if (!id) return null;
  const known = AI_CHOICES.find((c) => c.id === id);
  if (known) return known;
  const cut = id.indexOf(":");
  const engine = id.slice(0, cut);
  const model = id.slice(cut + 1);
  if (cut < 0 || !(engine in ENGINES) || !AI_CUSTOM_MODEL.test(model)) return null;
  return {
    id,
    engine: engine as EngineId,
    model,
    // só ids completos da Anthropic servem para a API; apelidos do Claude Code ("opus[1m]") não
    api: engine === "claude" && /^claude-[a-z0-9.-]+$/.test(model) ? model : null,
    name: `${ENGINES[engine as EngineId].name} · ${model}`,
    short: model,
    desc: "Modelo digitado por você. Precisa existir na sua conta.",
    custom: true,
  };
}
