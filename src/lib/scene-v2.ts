import { z } from "zod";
import { normalizar } from "../../public/agent-render/lib/normalizar.js";
import { ICONES } from "../../public/agent-render/icones/nomes.js";
import { CATEGORIAS } from "../../public/agent-render/props/index.js";
import {
  CALLOUT_READ, CAMERAS, CAST, EFFECTS, ENTRANCES, FLAT_FORMATS, KINDS, LIMITS, MOTIONS, SHAPES, STAGES, STYLE_NOTES, TELAS, TRANSITIONS,
} from "../../public/agent-render/vocab.js";

/**
 * Direção de cena v2: só dado, nunca código. O vocabulário mora em public/agent-render/vocab.js e props/,
 * lido aqui e pelo renderizador. Sem "server-only" nem "@/...": carrega em Node puro (--experimental-strip-types).
 */

type Item = { id: string; desc: string };

/** Lista os valores no JSON Schema (os CLIs restringem a saída), mas aceita qualquer texto: quem corrige é a normalização. */
const umDe = (lista: Item[]) => z.string().meta({ enum: lista.map((v) => v.id) });

const Part = z.object({
  shape: umDe(SHAPES),
  p: z.array(z.number()),
  s: z.array(z.number()),
  r: z.array(z.number()),
  color: z.string(),
});

const Obj = z.object({
  id: z.string(),
  kind: umDe(KINDS),
  name: z.string(),
  parts: z.array(Part),
  x: z.number(),
  y: z.number(),
  z: z.number(),
  size: z.number(),
  yaw: z.number(),
  color: z.string(),
  enter: umDe(ENTRANCES),
  at: z.number(),
  motion: umDe(MOTIONS),
});

const Scene = z.object({
  start: z.number(),
  end: z.number(),
  title: z.string(),
  stage: umDe(STAGES),
  ground: z.string(),
  sky: z.string(),
  camera: umDe(CAMERAS),
  focus: z.string(),
  objects: z.array(Obj),
  callouts: z.array(z.object({ target: z.string(), text: z.string(), at: z.number() })),
  stat: z.object({ value: z.string(), unit: z.string(), label: z.string(), at: z.number() }),
  effects: z.array(z.object({ kind: umDe(EFFECTS), from: z.string(), to: z.string(), color: z.string(), at: z.number(), force: z.number() })),
  transition: umDe(TRANSITIONS),
});

/** Todo campo é obrigatório (saída estruturada estrita). Quando não se aplica: "" · [] · 0. */
export const SceneGraph = z.object({ scenes: z.array(Scene) });
export type SceneGraphData = z.infer<typeof SceneGraph>;

export type SceneGuideInput = { format: string; style: string; duration: number; language: string };

const lista = (itens: Item[]) => itens.map((v) => `- \`${v.id}\`: ${v.desc}`).join("\n");

function ocos(): string {
  return (CATEGORIAS as { props: { nome: string; oco?: boolean }[] }[])
    .flatMap((cat) => cat.props.filter((p) => p.oco).map((p) => `\`${p.nome}\``))
    .join(", ");
}

function catalogo(): string {
  return (CATEGORIAS as { nome: string; props: { nome: string; desc: string }[] }[])
    .map((cat) => `- ${cat.nome}: ${cat.props.map((p) => `\`${p.nome}\` (${p.desc})`).join("; ")}`)
    .join("\n");
}

const VAZIOS = 'Todos os campos são obrigatórios. O que não se aplica vai vazio: texto "", lista [], número 0. `stat.value` "" quer dizer cena sem número.';

/** Nomes de ícone que servem para ilustrar um assunto (ficam de fora setas, alinhamentos e controles de editor). */
export const ICONES_UTEIS = (ICONES as string[]).filter((n) => !/^(arrow|arrows|align|caret|corners|text-|list-|columns|rows|selection|flip-|split-|square-split|number-|dots-|grid-|subtract|unite|intersect|exclude|bounding|placeholder|rectangle|square|circle|diamond|hexagon|octagon|pentagon|triangle|line-|wave-|math-|table|tabs|sidebar|layout|kanban|stack-|text[a-z-]*$|paragraph|option|control|command|backspace|cursor-text|gradient|path|polygon|notches|minus|plus|x$|equals|percent|radical|tilde|parallelogram|subset|superset|member|not-|pi$|sigma|function|infinity|empty|approximate|less-than|greater-than|divide|angle|user-(circle|square|rectangle|focus|list|switch|sound)|device-(mobile-(slash|speaker)|tablet-(speaker)))/.test(n));

/** Como pedir um ícone (formatos edit, cards e lista). */
const GUIA_ICONE = `Ícone: um objeto com \`kind\` "icone" e, em \`name\`, o nome de um ícone da biblioteca abaixo (em inglês, exatamente como está na lista). Escolha o que alguém reconhece em meio segundo como o assunto da cena: o objeto de que a fala trata, não uma metáfora distante. Marcas e apps usam o ícone "-logo" quando existir (\"whatsapp-logo\", \"apple-logo\"). Não use emoji. Nos outros campos do objeto: \`id\` curto e único na cena, \`parts\` [], \`z\` 0, \`yaw\` 0, \`color\` "", \`enter\` "surgir", \`motion\` "parado", e \`at\` = segundos depois do começo da cena em que o ícone aparece (use o instante em que a fala cita aquilo).\nBiblioteca de ícones: ${ICONES_UTEIS.join(", ")}.`;

/** Formatos 2D: o renderizador desenha só título, figuras e número. */
function guia2d(input: SceneGuideInput): string {
  const fim = input.duration.toFixed(2);
  const comIcone = input.format !== "historinha";
  const comTela = input.format === "cards";
  const base = [
    `Neste formato não há maquete 3D. De cada cena o renderizador usa só ${comTela ? "quatro" : "três"} coisas: \`title\` (a manchete), as figuras em \`objects\` (${comIcone ? "ícones" : "emojis"})${comTela ? ", a tela de celular (um objeto \`tela\` com as linhas em \`callouts\`)" : ""} e \`stat\` (um número de destaque). O resto do esquema existe para os vídeos 3D e aqui vai sempre igual: \`stage\` "nenhum", \`camera\` "fixa", \`transition\` "corte", \`ground\`, \`sky\` e \`focus\` ""${comTela ? "" : ", \`callouts\` []"} e \`effects\` []${comTela ? "; \`callouts\` fica [] nas cenas sem tela" : ""}.`,
    comIcone ? GUIA_ICONE : `Figura: um objeto com \`kind\` "figura" e o emoji em \`name\` (um emoji só, de leitura imediata; prefira objetos, bichos e símbolos a rostos amarelos). Nos outros campos do objeto: \`id\` curto e único na cena, \`parts\` [], \`z\` 0, \`yaw\` 0, \`color\` "", \`enter\` "surgir", \`motion\` "parado", e \`at\` = segundos depois do começo da cena em que a figura aparece (use o instante em que a fala cita aquilo).`,
    `Tempo: \`start\` e \`end\` em segundos do vídeo, seguindo os tempos medidos da narração. As cenas cobrem de 0 a ${fim} s sem buracos nem sobreposição: cada cena começa onde a anterior termina.`,
    `Texto na tela sempre em ${input.language}.`,
    VAZIOS,
  ];
  if (input.format === "edit") {
    return [
      "DIREÇÃO DE CENA · EDIT / MOTION (tipografia cinética)",
      "O que o renderizador faz: as palavras da própria fala batem na tela, gigantes, no instante em que são ditas, sobre um campo de cor chapada que troca a cada corte. Você não escreve essas palavras: elas vêm da narração. O seu trabalho é dar a cada cena o reforço certo.",
      ...base,
      `- \`title\`: de 2 a 4 palavras que resumem a frase. Aparece enquanto ninguém fala (antes da primeira palavra e nas pausas), então precisa fazer sentido sozinho.\n- Um destaque por cena, nunca os dois brigando: OU um ícone (\`objects\` com 1 ícone, \`x\` 0, \`y\` 0, \`size\` 0.6) OU um número (\`stat.value\`, com \`unit\` curto se precisar, como "Hz" ou "%"). Número só quando a fala diz um número; nas outras cenas, o ícone que traduz a ideia. Cena de pura ênfase pode ir sem nenhum dos dois.\n- \`stat.at\` é o instante (em segundos depois do começo da cena) em que a fala diz o número; \`stat.label\` fica "".`,
      'Exemplo de cena: {"start":11.86,"end":15.64,"title":"Grave e constante","stage":"nenhum","ground":"","sky":"","camera":"fixa","focus":"","objects":[],"callouts":[],"stat":{"value":"25","unit":"Hz","label":"","at":1.2},"effects":[],"transition":"corte"}',
    ].join("\n\n");
  }
  if (input.format === "cards") {
    return [
      "DIREÇÃO DE CENA · LISTA EM CARDS (estilo interface)",
      "O que o renderizador faz: fundo escuro com brilho, uma barra de capítulos no alto (um segmento por cena) com o rótulo \"● 03 · NOME\", a própria fala escrita no alto palavra por palavra (as palavras do `title` e os números ganham destaque em itálico colorido), e no centro uma peça 3D brilhante que gira e flutua com o ícone do item em relevo (ou, quando a cena tem número, um anel 3D contando até ele; ou, quando a cena tem uma tela, um celular 3D grande mostrando a interface do que está sendo dito, com as linhas aparecendo uma a uma), com outras peças do vídeo flutuando desfocadas ao fundo. O `title` também aparece gigante e apagado atrás da peça. Toda cena precisa de uma tela, um ícone ou um número: cena sem nenhum deles fica com um desenho genérico. Só legenda e ícone o vídeo inteiro fica pobre: o que prende é VER a coisa acontecer na tela do celular.",
      ...base,
      `- Uma cena por item da lista, mais a abertura e o fecho. \`title\` é o NOME do item (1 a 3 palavras, como \"Hallmark\" ou \"Modo avião\"): vira o rótulo do capítulo e a palavra gigante do fundo. Use no \`title\` palavras que a fala diz, para elas acenderem no texto.\n- \`objects\`: 1 ícone que seja o item (\`x\` 0, \`y\` 0, \`size\` 0.6); um 2º ícone opcional vira um selo pequeno no canto da peça (a marca, a plataforma ou um "check").\n- \`stat\`: quando a fala diz um número forte (quantidade, estrelas, preço, tempo), ponha em \`stat.value\` e um rótulo curto em \`stat.label\` (até 4 palavras): o centro vira um mostrador contando até ele. Uma cena com número não precisa de ícone.\n- Tela de celular: é o que dá vida ao vídeo. Use em pelo menos metade das cenas, alternando com as peças de ícone e os números (nunca três cenas seguidas só de ícone), e varie o tipo de tela de uma cena para a outra. Ponha em \`objects\` um objeto com \`kind\` "tela", \`id\` "tela" e, em \`name\`, o tipo: ${TELAS.map((t) => `"${t.id}" (${t.desc})`).join("; ")}. O conteúdo vai em \`callouts\`: de 2 a 4 linhas com \`target\` "tela", \`text\` de 1 a 6 palavras (até ${LIMITS.telaChars} letras) e \`at\` = o instante (segundos depois do começo da cena) em que a fala chega naquilo, em ordem crescente e espalhados pela cena, para a tela ir se montando junto com a fala. Escreva nas linhas o que estaria de verdade naquela tela, concreto: o que a pessoa digita na busca, a mensagem que chega, o nome do ajuste, o comando, o passo. Não copie a fala inteira nem repita o \`title\`. Na cena com tela, o ícone (opcional, 1 só) vira um selo no canto do celular, e \`stat.value\` fica "".\n- Abertura: \`title\` com o tema em 2 palavras (\"7 skills\") e, se a fala disser quantos itens são, esse número em \`stat.value\`. Fecho: \`title\` curto com o pedido (\"Os 7 links\").`,
      'Exemplo de cena com tela: {"start":17.26,"end":26.1,"title":"Modo foco","stage":"nenhum","ground":"","sky":"","camera":"fixa","focus":"","objects":[{"id":"tela","kind":"tela","name":"ajustes","parts":[],"x":0,"y":0,"z":0,"size":0.6,"yaw":0,"color":"","enter":"surgir","at":0,"motion":"parado"},{"id":"icone","kind":"icone","name":"moon","parts":[],"x":0,"y":0,"z":0,"size":0.6,"yaw":0,"color":"","enter":"surgir","at":0.2,"motion":"parado"}],"callouts":[{"target":"tela","text":"Modo foco","at":0.8},{"target":"tela","text":"Silenciar notificações","at":3.1},{"target":"tela","text":"Tela em tons de cinza","at":5.6}],"stat":{"value":"","unit":"","label":"","at":0},"effects":[],"transition":"corte"}',
      'Exemplo de cena com ícone: {"start":8.28,"end":17.26,"title":"Hallmark","stage":"nenhum","ground":"","sky":"","camera":"fixa","focus":"","objects":[{"id":"icone","kind":"icone","name":"palette","parts":[],"x":0,"y":0,"z":0,"size":0.6,"yaw":0,"color":"","enter":"surgir","at":0.2,"motion":"parado"}],"callouts":[],"stat":{"value":"","unit":"","label":"","at":0},"effects":[],"transition":"corte"}',
    ].join("\n\n");
  }
  if (input.format === "lista") {
    return [
      "DIREÇÃO DE CENA · TOP LISTA (contagem regressiva)",
      "O que o renderizador faz: um número gigante por cena (5, 4, 3, 2, 1), o nome do item em letras grandes e um ícone. A abertura e o fecho não têm número.",
      ...base,
      `- Cenas de item: \`stat.value\` é a posição na lista ("5", "4"... só o algarismo), \`title\` é o nome do item (de 1 a 4 palavras) e \`objects\` tem 1 ícone que o represente (\`x\` 0, \`y\` 0, \`size\` 0.6). \`stat.label\`, se usar, é um dado curto do item (até 4 palavras); \`stat.unit\` fica "".\n- Abertura e fecho: \`stat.value\` "", \`title\` com o gancho ou a pergunta final (até 5 palavras) e um ícone.`,
      'Exemplo de cena: {"start":8.2,"end":14.9,"title":"Polvo","stage":"nenhum","ground":"","sky":"","camera":"fixa","focus":"","objects":[{"id":"polvo","kind":"icone","name":"fish","parts":[],"x":0,"y":0,"z":0,"size":0.6,"yaw":0,"color":"","enter":"surgir","at":0.4,"motion":"parado"}],"callouts":[],"stat":{"value":"4","unit":"","label":"três corações","at":0},"effects":[],"transition":"corte"}',
    ].join("\n\n");
  }
  return [
    "DIREÇÃO DE CENA · HISTORINHA (livro ilustrado)",
    "O que o renderizador faz: cada cena é uma página de livro que vira. No alto vai o título da página, no meio as figuras grandes sobre o papel e embaixo a fala, acompanhada palavra por palavra.",
    ...base,
    `- \`title\`: o título da página, de 2 a 5 palavras, como um capítulo de livro infantil ("A gota curiosa").\n- \`objects\`: de 1 a 3 figuras, uma ação por página. O personagem principal aparece em toda página em que participa, sempre com o mesmo emoji: é isso que faz dele um personagem. \`x\` de -1 (esquerda) a 1 (direita); \`y\` de 0 (no chão da página) a 1.5 (no alto, para sol, nuvem, pássaro); \`size\` de 0.4 (coadjuvante) a 1 (protagonista sozinho na página). Deixe as figuras lado a lado, sem empilhar.\n- \`at\`: cada figura entra quando a fala a menciona.\n- \`stat\`: só se a página tiver um número importante na história; senão, vazio.`,
    'Exemplo de cena: {"start":6.4,"end":12.1,"title":"A gota curiosa","stage":"nenhum","ground":"","sky":"","camera":"fixa","focus":"","objects":[{"id":"gota","kind":"figura","name":"💧","parts":[],"x":-0.4,"y":0,"z":0,"size":0.8,"yaw":0,"color":"","enter":"surgir","at":0.3,"motion":"parado"},{"id":"sol","kind":"figura","name":"☀️","parts":[],"x":0.6,"y":1.3,"z":0,"size":0.5,"yaw":0,"color":"","enter":"surgir","at":2.1,"motion":"parado"}],"callouts":[],"stat":{"value":"","unit":"","label":"","at":0},"effects":[],"transition":"corte"}',
  ].join("\n\n");
}

const EXEMPLO_LEQUE =
  '{"id":"cores","kind":"modelo","name":"leque de cores","parts":[{"shape":"caixa","p":[0.79,0.14,0],"s":[1.6,0.07,0.07],"r":[0,0,10],"color":"#e5484d"},{"shape":"caixa","p":[0.8,0.04,0],"s":[1.6,0.07,0.07],"r":[0,0,3],"color":"#ffc93c"},{"shape":"caixa","p":[0.8,-0.06,0],"s":[1.6,0.07,0.07],"r":[0,0,-4],"color":"#3fb96b"},{"shape":"caixa","p":[0.78,-0.15,0],"s":[1.6,0.07,0.07],"r":[0,0,-11],"color":"#3b82f6"},{"shape":"caixa","p":[0.76,-0.25,0],"s":[1.6,0.07,0.07],"r":[0,0,-18],"color":"#8b3dff"}],"x":0.7,"y":0.2,"z":0,"size":1,"yaw":0,"color":"","enter":"deslizar","at":3.1,"motion":"parado"}';
const EXEMPLO_BANDEIRA =
  '"parts":[{"shape":"cilindro","p":[0,0.5,0],"s":[0.05,1,0.05],"r":[0,0,0],"color":"#d9dce3"},{"shape":"caixa","p":[0.26,0.82,0],"s":[0.5,0.32,0.03],"r":[0,0,0],"color":""},{"shape":"esfera","p":[0,1.02,0],"s":[0.09,0.09,0.09],"r":[0,0,0],"color":"#ffc93c"}]';
const EXEMPLO_APARELHO =
  '"parts":[{"shape":"caixa","p":[0,0.35,0],"s":[1,0.7,0.7],"r":[0,0,0],"color":""},{"shape":"caixa","p":[-0.12,0.36,0.352],"s":[0.6,0.46,0.02],"r":[0,0,0],"color":"#1d2333"},{"shape":"caixa","p":[0.36,0.36,0.352],"s":[0.18,0.5,0.02],"r":[0,0,0],"color":"#9aa3b5"},{"shape":"esfera","p":[0.36,0.48,0.37],"s":[0.07,0.07,0.04],"r":[0,0,0],"color":"#22c55e"}]';
const EXEMPLO_TERMOMETRO =
  '"parts":[{"shape":"capsula","p":[0,0.62,0],"s":[0.2,1,0.2],"r":[0,0,0],"color":"#f4f4f6"},{"shape":"esfera","p":[0,0.14,0],"s":[0.34,0.34,0.34],"r":[0,0,0],"color":""},{"shape":"cilindro","p":[0,0.45,0],"s":[0.09,0.55,0.09],"r":[0,0,0],"color":""}]';

const EXEMPLO_CENA = `{"start":2.7,"end":7.78,"title":"Branca só parece","stage":"bancada","ground":"","sky":"","camera":"orbita","focus":"prisma","objects":[{"id":"sol","kind":"prop","name":"sol","parts":[],"x":-1,"y":0.95,"z":-0.2,"size":0.6,"yaw":0,"color":"","enter":"surgir","at":0.2,"motion":"pulsar"},{"id":"prisma","kind":"prop","name":"prisma","parts":[],"x":0,"y":0.28,"z":0,"size":0.6,"yaw":0,"color":"#7cc4ff","enter":"cair","at":0.1,"motion":"parado"},${EXEMPLO_LEQUE}],"callouts":[{"target":"sol","text":"Luz branca","at":1.2},{"target":"cores","text":"Todas as cores","at":3.45}],"stat":{"value":"","unit":"","label":"","at":0},"effects":[{"kind":"feixe","from":"sol","to":"prisma","color":"#ffffff","at":0.95,"force":0.6}],"transition":"subir"}`;

const FORMATO_3D: Record<string, { nome: string; regras: string }> = {
  falante: {
    nome: "FALANTE 3D (\"EU SOU O SEU...\")",
    regras: [
      "FORMATO FALANTE",
      "O próprio assunto fala com quem assiste, em primeira pessoa (\"Eu sou o seu fígado e...\"). Em TODA cena o objeto que fala é o protagonista: grande (size de 1 a 1.3), no centro (x 0, z 0), com `motion` \"falar\". Ele ganha olhos e uma boca que mexe com a narração, então tem de ser o assunto em si: um prop do catálogo, um `modelo` montado com a frente (+z) lisa onde cabe o rosto, ou um `personagem` quando quem fala é uma pessoa ou um bicho. Nunca use figura (emoji) para quem fala: emoji não ganha boca.",
      "- O falante continua o MESMO em todas as cenas (mesmo `id`, `name`, `color` e posição, `enter` \"nenhuma\" a partir da segunda): o que muda à volta dele são os objetos que ilustram o que ele conta, menores e nas bordas, entrando quando a fala os cita.",
      "- Câmera alternando `frente` e `aproximar` com `focus` no falante; palco simples (`nenhum`, `mesa` ou o lugar natural dele).",
    ].join("\n"),
  },
  vlog: {
    nome: "VLOG 3D (UM DIA NA VIDA)",
    regras: [
      "FORMATO VLOG",
      "Um personagem vive o tema como num vlog de \"um dia na vida\": acorda, vai aos lugares, mostra as coisas, comenta. Escolha UM `personagem` protagonista (id \"eu\") e ponha ele em TODA cena, com o mesmo `name` e `color`, de 1 a 1.2 de tamanho, perto do centro e um pouco à frente (z 0.2 a 0.4).",
      "- Cada cena é um LUGAR diferente da rotina (`sala`, `cozinha`, `cidade`, `terra`...), com 2 a 4 objetos do lugar atrás e ao lado dele.",
      "- O `motion` do protagonista segue a fala: \"falar\" quando ele comenta (a maioria das cenas), \"acenar\" na abertura e no fim, \"apontar\" quando mostra algo (o objeto fica à direita dele), \"andar\" quando vai de um lugar a outro, \"comemorar\" no momento bom, \"pensar\" na dúvida.",
      "- Câmera: `frente` ou `aproximar` com `focus` \"eu\" (como quem filma a si mesmo); de vez em quando `orbita` para mostrar o lugar. Transições `deslizar` entre lugares.",
    ].join("\n"),
  },
};

export function sceneGuide(input: SceneGuideInput): string {
  if ((FLAT_FORMATS as string[]).includes(input.format)) return guia2d(input);

  const fim = input.duration.toFixed(2);
  const nota = (STYLE_NOTES as Record<string, { mono: boolean; look: string; tips: string }>)[input.style];
  const estilo = nota
    ? [
        `ESTILO DESTE VÍDEO: ${input.style}`,
        `Como fica: ${nota.look}.`,
        nota.tips,
        nota.mono
          ? "Neste estilo tudo é desenhado numa tinta só. `color` vira informação: só o objeto que recebe `color` ganha cor, então use-a em um ou dois objetos por cena, naquilo de que a fala trata. Peças de `modelo` com cor própria também acendem."
          : "As cores que você pedir são traduzidas para a paleta do estilo mantendo o tom (azul continua azul), então escolha a cor pelo que ela significa, sem se preocupar em combinar.",
      ].join("\n")
    : `ESTILO DESTE VÍDEO: ${input.style}`;

  return [
    `DIREÇÃO DE CENA · ${FORMATO_3D[input.format]?.nome ?? "EXPLICATIVO 3D"}`,
    `Cada cena é uma maquete: um pequeno palco com poucos objetos em cima, filmado por uma câmera que se move. Você decide o palco, os objetos (onde ficam, de que tamanho, quando entram e como se mexem), as etiquetas, o número de destaque, os efeitos, a câmera e a transição. O renderizador cuida do resto sozinho: iluminação, sombras, materiais do estilo, tipografia, legenda da fala e enquadramento (a câmera sempre ajusta a distância para a maquete inteira caber entre o título e a legenda). Você nunca posiciona nada em pixels.`,

    estilo,

    ...(FORMATO_3D[input.format] ? [FORMATO_3D[input.format].regras] : []),

    [
      "O ESPAÇO DA MAQUETE",
      "- `x` vai de -1 (esquerda) a 1 (direita) e `z` de -1 (fundo) a 1 (frente, perto da câmera). O centro do palco é x 0, z 0.",
      "- `y` é a altura da BASE do objeto acima do chão: 0 = apoiado no chão. O que voa usa de 0.9 a 1.6 (nuvens, sol, avião). Nos palcos sem chão (`ceu`, `espaco`) tudo flutua: use `y` entre 0.2 e 1.4.",
      `- \`size\` é a maior medida do objeto na mesma unidade (o palco tem 2 de lado): de ${LIMITS.size[0]} a ${LIMITS.size[1]}. Protagonista: de 0.8 a 1.2. Coadjuvante: de 0.4 a 0.7. Detalhe de cenário: de 0.2 a 0.35.`,
      "- `yaw` gira o objeto em graus em torno do eixo vertical. Veículos e setas apontam para +x (a direita) com yaw 0; 180 inverte.",
      `- Em cima de outro objeto (xícara na mesa, comida no prato, filhotes no cesto): ponha o centro dele dentro do contorno do outro e \`y\` na altura em que ele apoia (o tampo, o fundo do prato). A normalização não afasta o que está em cima de outro objeto. Os props do catálogo são MACIÇOS, como caixas fechadas: o que você puser dentro de um deles some. Só mostram o que está dentro: ${ocos()}. Para "dentro do micro-ondas", "dentro da geladeira" ou "dentro do forno", ponha a coisa AO LADO ou NA FRENTE do aparelho (a normalização tira para o lado o que ficou preso dentro de um prop maciço), ou monte um \`modelo\` em corte com a frente aberta; para apontar uma peça lá dentro, use um \`ponto\` (veja OBJETOS).`,
      "- O vídeo é vertical e visto no celular. O título ocupa o alto da tela e a legenda da fala a parte de baixo; a maquete fica no meio e a câmera recua até que TUDO caiba entre os dois (o palco pode sair pelas bordas; os objetos, nunca). Por isso um objeto muito alto ou muito afastado (y + size acima de 1.8, ou x além de ±1) encolhe a maquete inteira: o que voa fica entre 0.9 e 1.4 de altura, com `size` pequeno, e perto do palco.",
    ].join("\n"),

    [
      "CAMPOS DA CENA",
      `- \`start\`, \`end\`: segundos do vídeo, seguindo os tempos medidos da narração. As cenas cobrem de 0 a ${fim} s sem buracos nem sobreposição. Se uma fala passa de 6 segundos, vale dividir em duas cenas no meio dela (na palavra em que a ideia vira), para a imagem não ficar parada.`,
      `- \`title\`: de 2 a ${LIMITS.titleWords} palavras em ${input.language}, no alto da tela. É a ideia da cena em forma de manchete, não a frase falada (a legenda já mostra a fala). A última palavra ganha a cor de destaque: termine com a palavra que importa.`,
      "- `stage`: o palco (lista abaixo). `ground` troca a cor do chão (\"#c1440e\" faz de `deserto` o solo de Marte) e `sky` a cor do céu ao fundo (\"#0b1030\" para noite); os dois são \"#rrggbb\" ou \"\" para a cor do estilo.",
      "- `camera` e `focus`: o movimento da câmera (lista abaixo) e, se quiser, o `id` do objeto em que ela se concentra.",
      `- \`objects\`: até ${LIMITS.objects} objetos. \`callouts\`: até ${LIMITS.callouts} etiquetas. \`effects\`: até ${LIMITS.effects} efeitos. \`stat\`: um número de destaque.`,
      "- `transition`: como esta cena passa para a PRÓXIMA.",
      VAZIOS,
    ].join("\n"),

    `PALCOS (\`stage\`)\n${lista(STAGES)}\nO palco é o LUGAR onde a cena acontece, e o cenário em volta pertence a esse lugar: o que acontece dentro de casa (eletrodomésticos, comida, objetos do dia a dia) vai em \`cozinha\` ou \`sala\`, nunca na rua (\`cidade\`), e ali não entram árvore, prédio nem gente de rua. Troque de palco quando o assunto muda de lugar; mantenha o mesmo palco (e os mesmos objetos, nas mesmas posições) quando duas cenas seguidas falam do mesmo lugar.`,

    [
      "OBJETOS",
      "Cada objeto tem um `id` curto e único na cena (minúsculas, sem espaço: \"sol\", \"casa-2\"); é por ele que etiquetas, efeitos e `focus` apontam para o objeto. Há cinco tipos (`kind`):",
      lista(KINDS),
      "",
      "1) PROP: escreva em `name` um nome do catálogo, exatamente como está aqui. `parts` fica []. `color` troca a cor principal (\"\" = a cor natural do prop).",
      catalogo(),
      "",
      `2) MODELO: quando o catálogo não tem o que a cena precisa, monte o objeto com até ${LIMITS.parts} peças simples em \`parts\`. Cada peça: \`shape\` (forma), \`p\` [x, y, z] do CENTRO da peça, \`s\` [largura, altura, profundidade] e \`r\` [rx, ry, rz] em graus. Dentro do modelo, +x é a direita, +y é para cima e +z é a frente; modele com a base em y = 0 e em qualquer escala, porque o modelo inteiro é reduzido para caber em \`size\`. \`color\` da peça é "#rrggbb", ou "" para usar a cor do objeto (o \`color\` de fora).`,
      lista(SHAPES),
      "De 3 a 10 peças bastam: o que conta é a silhueta, lida em um segundo numa tela pequena. Exagere as proporções que identificam o objeto e esqueça os detalhes. A câmera vê sobretudo a FRENTE (+z) e o lado direito (+x) do modelo: é ali que vão os detalhes que o identificam (porta, tela, janela escura, botões, rosto). Exemplos:",
      `- Bandeira (mastro, pano na cor do objeto e ponteira): ${EXEMPLO_BANDEIRA}`,
      `- Termômetro (tubo claro, bulbo e coluna na cor do objeto): ${EXEMPLO_TERMOMETRO}`,
      `- Aparelho com porta de vidro (corpo na cor do objeto, janela escura e painel na frente +z, luz acesa): ${EXEMPLO_APARELHO}`,
      `- Leque de cores saindo de um prisma (réguas finas giradas em torno de z; objeto completo): ${EXEMPLO_LEQUE}`,
      "Um gráfico de barras são três modelos de uma `caixa` cada, com alturas diferentes e a entrada `crescer`.",
      "",
      "3) FIGURA: para o que nem o catálogo nem peças expressam, ponha um emoji em `name`: ele aparece como um recorte em pé sobre uma base, sempre virado para a câmera. `parts` fica []. Use com parcimônia: uma maquete só de figuras perde o volume. Regras:",
      "- Bicho: antes de tudo veja se há um prop dele no catálogo. Se for figura, use o emoji de CORPO INTEIRO (🐈 🐕 🐄 🐖 🐁 🐇 🐒), nunca o de rosto (🐱 🐶 🐮 🐷 🐭 🐰 😺): um rosto em pé no chão parece uma cabeça cortada.",
      "- O mesmo personagem usa sempre o mesmo emoji (ou o mesmo prop) no vídeo inteiro; filhote é o mesmo emoji, menor. Prefira objetos e símbolos a rostos amarelos, e a expressão combina com a cena.",
      "- Figura pequena some na tela: `size` de 0.45 para cima.",
      "",
      `5) PERSONAGEM: um bonequinho 3D animado, no estilo do vídeo, que olha para a câmera. \`name\` é um destes (exatamente assim), \`parts\` [], \`size\` de 0.7 a 1.1 (sozinho na cena, 1 a 1.2), \`color\` troca a cor da roupa (\"\" = a dele):\n${CAST.map((c) => `- ${c.id}: ${c.desc}`).join("\n")}\nO \`motion\` diz o que ele faz: \"falar\" (mexe a boca com a narração e gesticula: use em quem está falando), \"acenar\", \"apontar\" (aponta para o lado de x maior: ponha o que ele mostra à direita dele), \"andar\", \"comemorar\", \"pensar\", \"dancar\", ou \"parado\". Só UM personagem fala por cena. O mesmo personagem repete o mesmo \`name\`, \`id\` e \`color\` no vídeo inteiro: é o que faz dele alguém. Personagem e prop combinam bem: o menino ao lado da geladeira, o cientista apontando para o planeta.`,
      "",
      "4) PONTO: um marcador invisível. `name` é uma palavra que diz o que ele marca (\"garganta\"), `parts` [], `size` 0.15, `motion` \"parado\". Ele não aparece na maquete: só brilha de leve quando uma etiqueta ou um efeito aponta para ele, e a câmera usa o objeto em volta para enquadrar.",
      "DENTRO DO CORPO (laringe, coração, pulmão, estômago, ossos por dentro): não tente modelar o órgão, porque peças soltas viram formas sem sentido. Mostre o bicho ou a pessoa INTEIRA e marque o lugar com um `ponto` no lugar exato (na garganta, no peito), um pouco à frente do corpo e na altura certa (`y` é a altura do ponto). O ponto é o alvo da etiqueta e do efeito (`ondas`, `brilhos`, `aneis`), com `camera` \"aproximar\" e `focus` nele: a câmera fecha no corpo em volta. Nunca marque com uma esfera colorida: bola solta no corpo parece outra coisa. O mesmo vale para o que fica dentro de uma máquina: mostre a máquina inteira e ponha um `ponto` na peça.",
    ].join("\n"),

    [
      "ENTRADA E MOVIMENTO",
      "`at` é o instante em que o objeto entra, em segundos contados do COMEÇO DA CENA (não do vídeo). `enter` é como ele entra:",
      lista(ENTRANCES),
      "`motion` é o que ele faz depois de entrar:",
      lista(MOTIONS),
      "Escolha o movimento pelo que o objeto é: o que voa flutua, o que tem vida balança ou quica, o que está em exposição gira, cenário fica parado. Tudo se mexendo ao mesmo tempo cansa: um ou dois objetos com movimento por cena.",
    ].join("\n"),

    [
      "ETIQUETAS, NÚMERO E EFEITOS",
      `- \`callouts\`: etiqueta curta presa a um objeto por uma linha. \`target\` é o \`id\` do objeto, \`text\` tem de 1 a ${LIMITS.calloutWords} palavras em ${input.language} e \`at\` é o instante (do começo da cena) em que aparece, sempre depois de o objeto entrar. Nomeie o que a fala nomeia; não repita o título nem o número que já está no \`stat\`. UMA etiqueta por objeto (a segunda no mesmo objeto é descartada). Etiqueta em objeto pequeno no fundo fica ilegível: aponte para objetos com \`size\` de 0.3 para cima (ou para o marcador de um órgão).`,
      `- Uma etiqueta precisa de ${CALLOUT_READ.toFixed(1).replace(".", ",")} s na tela antes de a cena começar a sair. No \`corte\` ela fica até o fim; \`deslizar\`, \`subir\`, \`descer\` e \`girar\` gastam uns 0,4 s do fim da cena com a viagem, e \`zoom\` 0,2 s. Em português a palavra-chave costuma fechar a frase: quando ela cai no último segundo, ponha a etiqueta no COMEÇO da cena seguinte (\`at\` 0.2), presa ao mesmo objeto, que continua lá com o mesmo \`id\`. Etiqueta pedida tarde demais é adiantada pela normalização.`,
      "- `stat`: o número que a fala destaca, em tamanho grande logo abaixo do título, contando de zero até o valor a partir de `at`. `value` é só o número (\"10\", \"2,4\", \"300.000\"), `unit` a unidade curta (\"x\", \"%\", \"km/h\", \"°C\") e `label` de 2 a 4 palavras que dizem o que ele mede. Intervalo vai inteiro em `value`, com traço: \"25–150\" (aparece parado, sem contagem); nunca só uma das pontas, que mudaria o fato. Um número por cena, e só quando a fala diz um número: ele rouba espaço da maquete.",
      "- `effects`: animações que ligam ou envolvem objetos. `from` e `to` são `id`s de objetos da cena (\"\" quando não se aplica), `color` a cor (\"\" = a do estilo), `at` o instante em que começa e `force` a intensidade de 0.1 a 1 (0 = padrão).",
      lista(EFFECTS),
      "Efeito é o jeito de mostrar o que não se vê (luz, calor, som, força, sinal). Um efeito bem escolhido explica mais que três objetos; mais de dois por cena viram ruído. O efeito começa depois que os objetos dele (`from` e `to`) já entraram. O mesmo efeito em toda cena cansa: guarde-o para quando a fala trata daquilo, alterne com outro ou deixe a cena sem efeito.",
    ].join("\n"),

    [
      "COMPOSIÇÃO",
      "- Uma ideia por cena e um protagonista claro: o maior objeto, perto do centro (x e z entre -0.3 e 0.3) ou num dos terços. Os outros existem para dar contexto e escala, menores e mais para as bordas e para o fundo.",
      "- Profundidade: espalhe os objetos também em `z`. O que é alto vai para o fundo (z negativo); o pequeno vem para a frente, mas AO LADO do protagonista, nunca na frente dele: a câmera olha de frente e um pouco de cima, e o que está mais perto e na mesma linha esconde o que está atrás. (A normalização desliza para o lado o que taparia uma figura ou o `focus`.)",
      "- Não empilhe: dois objetos no chão precisam de centros afastados por pelo menos a soma de metade dos tamanhos. O que está no ar (y a partir de 0.9) pode ficar por cima do que está no chão.",
      "- De 3 a 6 objetos costuma ser o certo. Menos de 3 parece vazio num palco em bloco; mais de 6 vira bagunça numa tela de celular. Em palco `nenhum` ou `mesa`, 1 a 3 objetos grandes. O protagonista é GRANDE (size de 1 a 1.3): a câmera chega perto dele e deixa o palco sair pelas bordas.",
      "- Continuidade: se duas cenas seguidas mostram o mesmo lugar, repita os objetos com os mesmos `id`, posições, tamanhos e cores, e ponha `enter` \"nenhuma\" nos que já estavam lá. Só entra animado o que é novidade. Com a transição `corte` e outra câmera, isso vira um corte de edição dentro do mesmo cenário. Troque o enquadramento a cada repetição: se a anterior foi aberta (`orbita`, `frente`), esta fecha no `focus` (`aproximar`), e vice-versa; o renderizador também varia o ângulo sozinho.",
      "- Cor com intenção: use a cor real do assunto (céu azul, Marte laranja) e reserve uma cor forte para o que a fala destaca. Se uma cor significa uma coisa numa cena (azul = luz azul), ela significa a mesma coisa no vídeo inteiro.",
    ].join("\n"),

    [
      "CÂMERA E TRANSIÇÕES",
      `Câmera (\`camera\`):\n${lista(CAMERAS)}`,
      "Varie: não repita a mesma câmera em mais de duas cenas seguidas. Use `aproximar` com `focus` quando a fala aponta para um detalhe, `afastar` para revelar o conjunto, `frente` para comparar alturas e tamanhos, `topo` para trajetos e mapas, e `orbita` quando a cena só precisa respirar.",
      `Transição (\`transition\`):\n${lista(TRANSITIONS)}`,
      "A transição conta para onde a história vai. `subir` leva do chão para o céu ou o espaço, `descer` traz de volta, `deslizar` muda de lugar no mesmo plano, `zoom` entra num detalhe, `girar` troca o que está no palco, `cortina` muda de assunto e `corte` mantém o ritmo. Use `corte` em mais ou menos metade das trocas e guarde as outras para as viradas do roteiro. A última cena usa `corte`.",
    ].join("\n"),

    [
      "RITMO: A IMAGEM CHEGA COM A PALAVRA",
      "Você recebe o segundo em que cada palavra começa. Use-os: cada objeto, etiqueta, número e efeito entra no instante em que a fala fala dele. `at` = (segundo da palavra) − (`start` da cena). A imagem que chega junto com a palavra parece intencional; a que chega antes entrega a surpresa, e a que chega depois parece erro.",
      "- O cenário de fundo e o protagonista (o `focus`) já estão lá no corte: `enter` \"nenhuma\" ou `at` de 0 a 0.3. A câmera abre olhando para ele, então ele não pode chegar depois (a normalização adianta o `focus` que entra tarde). O que entra na palavra são os detalhes, os coadjuvantes, as etiquetas e os efeitos.",
      "- Na primeira cena, o protagonista já está lá no primeiro quadro (`enter` \"nenhuma\"): é a imagem da prévia e da capa do vídeo.",
      "- Alguma coisa nova acontece a cada 1 ou 2 segundos: uma entrada, uma etiqueta, um efeito. Cena em que tudo entra no segundo 0 e depois nada muda parece slide.",
      "- A etiqueta entra pelo menos 0.3 s depois do objeto dela. O número (`stat.at`) entra na palavra do número.",
      "- Nada entra no último meio segundo da cena: não dá tempo de ver. E etiqueta pede o tempo de leitura dito acima.",
    ].join("\n"),

    [
      "EXEMPLO COMPLETO DE UMA CENA",
      'Fala: "A luz do Sol parece branca, mas é feita de todas as cores do arco-íris." A cena vai de 2.70 a 7.78 s. Palavras: 2.92 luz · 3.32 Sol · 3.96 branca · 5.84 cores · 6.18 arco-íris.',
      EXEMPLO_CENA,
      "Por que funciona: o prisma, protagonista e `focus`, cai logo no corte (0.1); o sol entra em \"luz\" (2.92 − 2.70 ≈ 0.2) e o feixe liga os dois antes de \"branca\", quando a etiqueta \"Luz branca\" aparece (1.2). O leque de cores, que é a surpresa, só entra em \"cores\" (3.1), seguido da segunda etiqueta. A câmera orbita com foco no prisma, o objeto em que tudo acontece, e a transição `subir` leva a história para a atmosfera, assunto da cena seguinte.",
    ].join("\n"),
  ].join("\n\n");
}

/** Ajusta o que a IA devolveu ao que o renderizador desenha (tempos, sinônimos, limites, ids, sobreposição). Nunca lança erro. */
export function normalizeSceneGraph(graph: unknown, opts: { duration: number; format: string }): SceneGraphData {
  return normalizar(graph, opts) as SceneGraphData;
}
