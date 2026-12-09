// Vocabulário da direção de cena do Viral3D (SceneGraph v2): a ÚNICA fonte de verdade.
// Lido pelo servidor (src/lib/scene-v2.ts: esquema, guia para a IA e normalização)
// e pelo renderizador (este diretório). Só dados: nada aqui importa three, react ou remotion.
//
// Para acrescentar um valor: ponha aqui (id + descrição em português) e ensine o renderizador
// a desenhá-lo. O guia da IA e a normalização passam a conhecer o valor sozinhos.

/** Limites aplicados na normalização (o esquema não leva limites: os dois CLIs exigem JSON Schema simples). */
export const LIMITS = {
  scenes: 40,
  objects: 8,
  parts: 16,
  callouts: 3,
  effects: 3,
  titleWords: 5,
  titleChars: 34,
  calloutWords: 4,
  calloutChars: 22,
  statChars: 9,
  unitChars: 10,
  statLabelChars: 28,
  minScene: 0.6,
  size: [0.12, 1.3],
  height: [0, 1.6],
  figuras2d: 3,
};

/** Formatos 2D: usam só título, figuras (emoji) e o número de destaque. */
export const FLAT_FORMATS = ["edit", "historinha", "lista"];

/** Tipos de objeto. */
export const KINDS = [
  { id: "prop", desc: "objeto pronto da biblioteca; `name` é o nome dele no catálogo" },
  { id: "modelo", desc: "objeto montado por você com peças em `parts`; `name` é um apelido curto" },
  { id: "figura", desc: "emoji recortado em pé sobre uma base, para o que nem o catálogo nem peças expressam (bicho sem prop, comida, símbolo); `name` é o emoji" },
  { id: "personagem", desc: "bonequinho 3D animado do elenco (lista CAST): anda, acena, aponta, comemora e FALA mexendo a boca com a narração; `name` é o id do elenco (\"menino\", \"robo\"...), `color` troca a roupa e `motion` diz o que ele faz" },
  { id: "ponto", desc: "marcador invisível de um lugar dentro ou na superfície de outro objeto (a garganta do gato, o coração no peito, a peça dentro da máquina): não aparece na maquete, só brilha de leve enquanto uma etiqueta ou um efeito o usa; é alvo de `callouts`, `effects` e `focus`; `name` é um apelido curto e `size` o tamanho do brilho (0.1 a 0.25)" },
];

/** Palco: a base em que a maquete fica apoiada. */
export const STAGES = [
  { id: "terra", desc: "bloco de terra flutuante, grama em cima e camadas de solo à mostra na lateral" },
  { id: "deserto", desc: "bloco de areia e rocha (deserto, praia; com `ground` vira Marte ou a Lua)" },
  { id: "neve", desc: "bloco de neve e gelo" },
  { id: "agua", desc: "bloco de água (mar, lago, piscina vista de fora)" },
  { id: "cidade", desc: "bloco de asfalto e concreto: rua, trânsito, prédios (ao ar livre)" },
  { id: "cozinha", desc: "cômodo em corte: piso de ladrilho e duas paredes baixas de azulejo ao fundo (cozinha, banheiro, lavanderia)" },
  { id: "sala", desc: "cômodo em corte: piso de madeira, tapete e duas paredes baixas ao fundo (sala, quarto, escritório, sala de aula)" },
  { id: "mesa", desc: "pedestal redondo de exposição, para um objeto herói" },
  { id: "bancada", desc: "bancada clara de laboratório, com quadriculado" },
  { id: "chao", desc: "chão aberto, sem borda, para cenas amplas" },
  { id: "ceu", desc: "sem chão: céu aberto com nuvens ao fundo; tudo flutua (use y > 0)" },
  { id: "espaco", desc: "sem chão: espaço escuro com estrelas; tudo flutua (use y > 0)" },
  { id: "nenhum", desc: "sem base: só os objetos sobre o fundo do estilo" },
];
/** Palcos sem chão: nada "apoia", tudo flutua. */
export const FLOATING_STAGES = ["ceu", "espaco"];
/** Palcos de dentro de casa (cômodo em corte com paredes ao fundo). */
export const INDOOR_STAGES = ["cozinha", "sala"];

/** Movimento de câmera da cena (sempre com um leve respiro por cima). */
export const CAMERAS = [
  { id: "orbita", desc: "gira devagar em volta da maquete; o padrão seguro" },
  { id: "aproximar", desc: "avança para a maquete; com `focus`, termina fechada naquele objeto" },
  { id: "afastar", desc: "começa fechada e recua para revelar o conjunto; com `focus`, começa naquele objeto" },
  { id: "lateral", desc: "desliza de lado, como um travelling" },
  { id: "subir", desc: "grua: começa baixa e sobe" },
  { id: "descer", desc: "grua: começa alta e desce" },
  { id: "topo", desc: "olha quase de cima, bom para mapas e trajetos" },
  { id: "frente", desc: "frontal e baixa, na altura dos objetos, bom para comparar tamanhos" },
  { id: "fixa", desc: "parada (só o respiro)" },
];

/** Transição para a PRÓXIMA cena. */
export const TRANSITIONS = [
  { id: "corte", desc: "corte seco com um soco de zoom; o padrão para ritmo rápido" },
  { id: "deslizar", desc: "a câmera viaja de lado até a próxima maquete, num plano só" },
  { id: "subir", desc: "a câmera viaja para cima até a próxima maquete (do chão para o céu ou o espaço)" },
  { id: "descer", desc: "a câmera viaja para baixo até a próxima maquete (do céu para o chão)" },
  { id: "girar", desc: "a maquete gira e afunda, a seguinte sobe girando no lugar" },
  { id: "zoom", desc: "mergulha na maquete e sai já dentro da cena seguinte" },
  { id: "cortina", desc: "faixas de cor atravessam a tela e trocam a cena; bom para mudar de assunto" },
];

/**
 * Quanto cada transição ocupa (segundos) antes e depois do instante do corte: [antes, depois].
 * Usado pelo diretor (three/mundo.js) e pela normalização (tempo de leitura das etiquetas).
 * As janelas nunca passam de 45% da duração das cenas vizinhas.
 */
export const TRANSITION_WINDOW = { deslizar: [0.36, 0.46], subir: [0.4, 0.5], descer: [0.4, 0.5], girar: [0.26, 0.38], cortina: [0.22, 0.26] };
/** Fração máxima de uma cena que a janela da transição pode ocupar. */
export const TRANSITION_MAX_SHARE = 0.45;
/** Tempo mínimo (s) de uma etiqueta na tela antes de a cena começar a sair. */
export const CALLOUT_READ = 1.1;

/**
 * Instante (segundos desde o começo da cena) em que as etiquetas começam a sair: no corte seco
 * ficam até o fim; nas viagens e no giro saem quando a maquete começa a se mexer.
 */
export function calloutDeadline(transition, dur) {
  if (transition === "zoom") return Math.max(0, dur - 0.2);
  const j = TRANSITION_WINDOW[transition];
  if (!j) return dur;
  return Math.max(0, dur - Math.min(j[0], dur * TRANSITION_MAX_SHARE) + 0.1);
}

/** Como o objeto entra em cena. */
export const ENTRANCES = [
  { id: "surgir", desc: "cresce do nada com um quique; o padrão" },
  { id: "cair", desc: "cai de cima e amassa de leve ao pousar" },
  { id: "crescer", desc: "brota do chão para cima (plantas, prédios, barras)" },
  { id: "deslizar", desc: "entra de lado, vindo de fora (veículos)" },
  { id: "subir", desc: "sobe de baixo (sol nascendo, foguete, bolhas)" },
  { id: "girar", desc: "entra girando" },
  { id: "dobrar", desc: "levanta do chão como peça de livro pop-up" },
  { id: "nenhuma", desc: "já está lá quando a cena abre (cenário, ou objeto que continua da cena anterior)" },
];

/** Movimento contínuo depois de entrar. */
export const MOTIONS = [
  { id: "parado", desc: "fica quieto (cenário, prédios, montanhas)" },
  { id: "flutuar", desc: "sobe e desce devagar (o que está no ar)" },
  { id: "girar", desc: "gira sobre o próprio eixo (planetas, objeto em exposição)" },
  { id: "balancar", desc: "balança de um lado para o outro (árvores, placas)" },
  { id: "pulsar", desc: "pulsa de tamanho (coração, sol, o que está em destaque)" },
  { id: "quicar", desc: "dá pulinhos (personagens animados)" },
  { id: "orbitar", desc: "dá voltas em torno do centro do palco (lua, satélite, elétron)" },
  { id: "tremer", desc: "treme (motor, alarme, frio)" },
  { id: "falar", desc: "fala com a narração: personagem mexe a boca e gesticula; prop ou modelo ganha olhos e boca e pula no ritmo da voz (o objeto que se apresenta: \"eu sou o seu fígado\")" },
  { id: "acenar", desc: "personagem dá tchau com a mão (cumprimento, abertura, despedida)" },
  { id: "apontar", desc: "personagem aponta para o lado de `x` maior (mostrar algo que está ao lado dele)" },
  { id: "andar", desc: "personagem caminha sem sair do lugar (indo a algum lugar, rotina)" },
  { id: "comemorar", desc: "personagem pula com os braços para cima (vitória, final feliz)" },
  { id: "pensar", desc: "personagem com a mão no queixo, cabeça inclinada (dúvida, pergunta)" },
  { id: "dancar", desc: "personagem dança balançando braços e quadril (festa, trend)" },
];

/** Movimentos que só um personagem faz por inteiro; em outro objeto viram um quique ou um balanço. */
export const CHARACTER_MOTIONS = ["falar", "acenar", "apontar", "andar", "comemorar", "pensar", "dancar"];

/**
 * Elenco de personagens 3D (kind "personagem"). Cores em hex; `roupa` é trocada pelo \`color\` do objeto.
 * `cabelo` = penteado (curto, comprido, coque, careca, capacete, antena), `extra` = acessório.
 */
export const CAST = [
  { id: "menino", desc: "garoto de camiseta (protagonista padrão, quem vive o vlog)", emoji: "👦", pele: "#f2c29b", cabelo: ["curto", "#3b2416"], roupa: "#3b82f6", calca: "#2d3a5a", extra: null },
  { id: "menina", desc: "garota de rabo de cavalo", emoji: "👧", pele: "#e9b48c", cabelo: ["comprido", "#5a2e14"], roupa: "#ec4899", calca: "#3a2d5a", extra: null },
  { id: "adulto", desc: "adulto de camisa (pai, professor, trabalhador)", emoji: "🧑", pele: "#c98d63", cabelo: ["curto", "#1d1410"], roupa: "#16a34a", calca: "#33302c", extra: null },
  { id: "vovo", desc: "vovó de óculos e coque", emoji: "👵", pele: "#f0c6a4", cabelo: ["coque", "#e7e5e4"], roupa: "#a855f7", calca: "#4a3f55", extra: "oculos" },
  { id: "cientista", desc: "cientista de jaleco e óculos", emoji: "🧑‍🔬", pele: "#d9a07a", cabelo: ["curto", "#6b6b6b"], roupa: "#f5f5f4", calca: "#3f3f46", extra: "oculos" },
  { id: "chef", desc: "cozinheiro de chapéu", emoji: "🧑‍🍳", pele: "#e8b48f", cabelo: ["careca", "#2a1a10"], roupa: "#fafafa", calca: "#27272a", extra: "chapeu-chef" },
  { id: "astronauta", desc: "astronauta de capacete", emoji: "🧑‍🚀", pele: "#f2c29b", cabelo: ["capacete", "#e5e7eb"], roupa: "#e5e7eb", calca: "#d1d5db", extra: "mochila" },
  { id: "robo", desc: "robozinho de metal com antena", emoji: "🤖", pele: "#9ca3af", cabelo: ["antena", "#ef4444"], roupa: "#64748b", calca: "#475569", extra: "visor" },
  { id: "dino", desc: "dinossauro verde fofo (mascote, criança)", emoji: "🦖", pele: "#4ade80", cabelo: ["careca", "#22c55e"], roupa: "#4ade80", calca: "#22c55e", extra: "cauda" },
];

/** Efeitos. `from` e `to` são ids de objetos da cena ("" quando não se aplica). */
export const EFFECTS = [
  { id: "particulas", desc: "pontinhos flutuando em volta de `from` (ou do palco todo se vazio): poeira, moléculas, pólen" },
  { id: "fluxo", desc: "fileiras de pontos correndo de `from` até `to` (ou atravessando o palco): vento, corrente, dados" },
  { id: "raios", desc: "raios saindo de `from` para todos os lados; com `to`, um feixe de raios desce de `from` até `to` (luz do sol, sinal)" },
  { id: "ondas", desc: "anéis que se expandem a partir de `from`; com `to`, uma onda senoidal viaja de `from` a `to` (`force` alto = onda curta e agitada)" },
  { id: "chuva", desc: "gotas caindo de `from` (uma nuvem) ou sobre o palco inteiro" },
  { id: "brilhos", desc: "faíscas piscando em volta de `from`: destaque, mágica, limpeza" },
  { id: "aneis", desc: "anéis girando em volta de `from`: campo, órbita, energia" },
  { id: "feixe", desc: "um feixe reto de luz ligando `from` a `to` (laser, raio de luz, conexão)" },
  { id: "seta", desc: "uma seta curva que nasce em `from` e aponta para `to`; só com `from`, aponta de cima para ele" },
];
/** Efeitos que só fazem sentido com um objeto de origem. */
export const EFFECTS_NEED_FROM = ["feixe", "seta", "aneis", "brilhos"];
/** Efeitos que precisam de destino. */
export const EFFECTS_NEED_TO = ["feixe"];

/** Peças para montar um `modelo`. `p` = centro da peça, `s` = tamanho total, `r` = rotação em graus. */
export const SHAPES = [
  { id: "caixa", desc: "paralelepípedo; s = [largura, altura, profundidade]" },
  { id: "esfera", desc: "esfera ou elipsoide; s = diâmetros em x, y, z" },
  { id: "cilindro", desc: "cilindro em pé; s = [diâmetro, altura, diâmetro]" },
  { id: "cone", desc: "cone com a ponta para cima; s = [diâmetro da base, altura, diâmetro]" },
  { id: "piramide", desc: "pirâmide de base quadrada; s = [base, altura, base]" },
  { id: "anel", desc: "anel deitado (rosquinha); s = [diâmetro, espessura, diâmetro]" },
  { id: "capsula", desc: "cilindro de pontas redondas, em pé; s = [diâmetro, altura, diâmetro]" },
  { id: "cupula", desc: "meia esfera com a base para baixo; s = [diâmetro, altura, diâmetro]" },
  { id: "rampa", desc: "cunha: alta em -x, descendo até +x; s = [comprimento, altura, largura]" },
  { id: "prisma", desc: "prisma triangular deitado (telhado): cumeeira ao longo de z; s = [largura, altura, comprimento]" },
  { id: "pedra", desc: "pedra facetada irregular; s = [largura, altura, profundidade]" },
];

/** Sinônimos aceitos (a IA às vezes responde em inglês ou com acento): viram o id oficial. */
export const ALIASES = {
  kind: { model: "modelo", custom: "modelo", figure: "figura", emoji: "figura", standee: "figura", objeto: "prop", object: "prop", marcador: "ponto", marker: "ponto", anchor: "ponto", ancora: "ponto", point: "ponto", alvo: "ponto", character: "personagem", boneco: "personagem", pessoa: "personagem", avatar: "personagem", mascote: "personagem", person: "personagem" },
  stage: {
    grama: "terra", bloco: "terra", solo: "terra", terreno: "terra", grass: "terra", ground: "chao", areia: "deserto", praia: "deserto", sand: "deserto", desert: "deserto",
    marte: "deserto", lua: "deserto", gelo: "neve", snow: "neve", ice: "neve", mar: "agua", oceano: "agua", water: "agua", lago: "agua", asfalto: "cidade", rua: "cidade",
    city: "cidade", concreto: "cidade", pedestal: "mesa", table: "mesa", palco: "mesa", laboratorio: "bancada", lab: "bancada", bench: "bancada", kitchen: "cozinha", banheiro: "cozinha", lavanderia: "cozinha", bathroom: "cozinha",
    interior: "sala", dentro: "sala", quarto: "sala", escritorio: "sala", room: "sala", "living-room": "sala", casa: "sala", comodo: "sala", escola: "sala", aberto: "chao", open: "chao",
    sky: "ceu", nuvens: "ceu", space: "espaco", none: "nenhum", vazio: "nenhum", nada: "nenhum",
  },
  camera: {
    orbit: "orbita", orbitar: "orbita", girar: "orbita", push: "aproximar", "push-in": "aproximar", zoom: "aproximar", "zoom-in": "aproximar", pull: "afastar", "pull-out": "afastar",
    "zoom-out": "afastar", revelar: "afastar", pan: "lateral", truck: "lateral", travelling: "lateral", crane: "subir", grua: "subir", top: "topo", cima: "topo", aerea: "topo",
    front: "frente", frontal: "frente", static: "fixa", parada: "fixa", fixo: "fixa",
  },
  transition: {
    cut: "corte", slide: "deslizar", whip: "deslizar", viagem: "deslizar", up: "subir", down: "descer", spin: "girar", flip: "girar", "zoom-in": "zoom", mergulho: "zoom",
    wipe: "cortina", faixa: "cortina", fade: "cortina", dissolve: "cortina", fundir: "cortina", none: "corte",
  },
  enter: {
    pop: "surgir", aparecer: "surgir", drop: "cair", fall: "cair", grow: "crescer", brotar: "crescer", slide: "deslizar", rise: "subir", spin: "girar", fold: "dobrar",
    popup: "dobrar", none: "nenhuma", nenhum: "nenhuma", fixo: "nenhuma",
  },
  motion: {
    none: "parado", idle: "parado", parada: "parado", fixo: "parado", float: "flutuar", bob: "flutuar", spin: "girar", rotate: "girar", rodar: "girar", sway: "balancar",
    balanco: "balancar", pulse: "pulsar", bounce: "quicar", pular: "quicar", orbit: "orbitar", orbita: "orbitar", shake: "tremer", vibrar: "tremer",
    talk: "falar", speak: "falar", fala: "falar", conversar: "falar", explicar: "falar", wave: "acenar", tchau: "acenar", oi: "acenar", point: "apontar", mostrar: "apontar",
    walk: "andar", caminhar: "andar", correr: "andar", celebrate: "comemorar", festa: "dancar", cheer: "comemorar", think: "pensar", duvida: "pensar", dance: "dancar", dancar: "dancar", danca: "dancar",
  },
  effect: {
    particles: "particulas", poeira: "particulas", flow: "fluxo", vento: "fluxo", linhas: "fluxo", rays: "raios", raio: "raios", luz: "raios", waves: "ondas", onda: "ondas",
    rain: "chuva", sparkles: "brilhos", brilho: "brilhos", faiscas: "brilhos", rings: "aneis", anel: "aneis", beam: "feixe", laser: "feixe", arrow: "seta", flecha: "seta",
  },
  shape: {
    box: "caixa", cubo: "caixa", cube: "caixa", bloco: "caixa", placa: "caixa", plane: "caixa", sphere: "esfera", bola: "esfera", ball: "esfera", cylinder: "cilindro",
    tubo: "cilindro", disco: "cilindro", pillar: "cilindro", pyramid: "piramide", ring: "anel", torus: "anel", toro: "anel", capsule: "capsula", dome: "cupula",
    hemisferio: "cupula", wedge: "rampa", cunha: "rampa", ramp: "rampa", prism: "prisma", telhado: "prisma", rock: "pedra", rocha: "pedra",
  },
};

/** Nomes de cor que a IA às vezes escreve no lugar do #rrggbb. */
/** O personagem do elenco pelo nome (aceita apelidos: "garoto", "robô", "avó"...). Desconhecido = o protagonista padrão. */
const APELIDOS_CAST = { garoto: "menino", crianca: "menino", boy: "menino", kid: "menino", eu: "menino", narrador: "menino", garota: "menina", girl: "menina", mulher: "menina", moca: "menina",
  homem: "adulto", pai: "adulto", mae: "menina", professor: "adulto", professora: "menina", man: "adulto", avo: "vovo", vovozinha: "vovo", idosa: "vovo", vovô: "vovo", grandma: "vovo",
  cientista: "cientista", scientist: "cientista", medico: "cientista", medica: "cientista", doutor: "cientista", cozinheiro: "chef", cook: "chef", astronaut: "astronauta", robot: "robo", robozinho: "robo", ia: "robo", dinossauro: "dino", dinosaur: "dino", trex: "dino" };
export function castDe(nome) {
  const k = String(nome ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  for (const w of [k, ...k.split("-")]) {
    const c = CAST.find((x) => x.id === w) ?? CAST.find((x) => x.id === APELIDOS_CAST[w]);
    if (c) return c;
  }
  return CAST[0];
}

export const COLOR_NAMES = {
  azul: "#3b82f6", blue: "#3b82f6", "azul-claro": "#7cc4ff", "azul-escuro": "#1e3a8a", ciano: "#22c1dc", cyan: "#22c1dc", vermelho: "#e5484d", red: "#e5484d",
  verde: "#3fb96b", green: "#3fb96b", amarelo: "#ffc93c", yellow: "#ffc93c", laranja: "#ff8a3d", orange: "#ff8a3d", roxo: "#8b5cf6", purple: "#8b5cf6",
  violeta: "#8b3dff", violet: "#8b3dff", rosa: "#ff7ab6", pink: "#ff7ab6", marrom: "#8b5e3c", brown: "#8b5e3c", preto: "#16161a", black: "#16161a",
  branco: "#ffffff", white: "#ffffff", cinza: "#9aa0ab", gray: "#9aa0ab", grey: "#9aa0ab", dourado: "#e3b23c", gold: "#e3b23c", bege: "#e8d9b8",
};

export const ids = (list) => list.map((v) => v.id);

/**
 * Notas de direção de arte por estilo, usadas no guia da IA: o que o renderizador faz sozinho
 * naquele estilo e o que a IA deve preferir. `mono` = o estilo desenha tudo numa tinta só
 * e só o que tem `color` ganha cor.
 */
export const STYLE_NOTES = {
  "Anatomia": { mono: false, look: "manual técnico: maquete em corte sobre papel claro, cores sóbrias, contorno fino e etiquetas numeradas presas a cada peça", tips: "Este estilo é sobre nomear partes: ponha 2 ou 3 `callouts` em quase toda cena e use `stat` para medidas. Prefira palcos em bloco (`terra`, `agua`, `cidade`, `deserto`; `cozinha` ou `sala` para o que é de dentro de casa) ou `bancada`, e câmeras `orbita`, `aproximar` com `focus` e `topo`." },
  "Linhas": { mono: true, look: "traço branco fino no fundo preto, desenhado ao vivo; só o que importa acende em néon", tips: "Poucos objetos (2 a 4), grandes e bem separados: o desenho é feito só de linhas. Dê `color` apenas ao objeto de que a fala trata naquele instante; cada cor quer dizer uma coisa e mantém o significado no vídeo inteiro. Palco `nenhum` ou `mesa`. Efeitos `ondas`, `fluxo` e `feixe` ficam ótimos." },
  "Mundo 3D": { mono: false, look: "mundo de brinquedo ensolarado e colorido que vai até o horizonte (os palcos `terra`, `deserto`, `neve`, `cidade` e `chao` viram chão aberto, com árvores e pedras em volta; `mesa`, `bancada`, `cozinha` e `sala` viram um móvel ou um cômodo em cima desse mesmo chão); a câmera voa de um lugar da história para o outro e chega perto do herói", tips: "Monte lugares (`chao`, `terra`, `cidade`; `cozinha` ou `sala` para dentro de casa) com poucos objetos de cenário e use a transição `deslizar` para viajar entre eles. Cores vivas e saturadas. O herói é grande (size 1 a 1.3) e `aproximar` com `focus` chega perto das coisas. Troque o chão (`terra`, `deserto`, `neve`) só quando a história muda de lugar: o mundo é um só." },
  "Massinha": { mono: false, look: "maquetes de massinha sobre uma mesa de ateliê, formas gordinhas e foscas", tips: "Objetos grandes e simples, cores quentes. Use `deslizar` entre as cenas (a câmera passeia pela mesa) e entradas `cair` e `surgir`. A primeira e a última cena podem repetir a mesma maquete." },
  "Livro Pop-up": { mono: false, look: "livro pop-up de papel aberto sobre a mesa, paleta retrô e sombras longas", tips: "Use a entrada `dobrar` em quase tudo (as peças se levantam da página) e as transições `girar` ou `cortina` (a página vira). Câmera `frente` ou `orbita`." },
  "Inflável": { mono: false, look: "boias e bexigas brilhantes num estúdio de cor pastel", tips: "Formas redondas (`esfera`, `capsula`, `anel`, `cupula`) e cores pastel. Entradas `surgir` (o objeto enche) e movimentos `flutuar` ou `quicar`." },
  "Cristal": { mono: true, look: "esculturas de vidro num estúdio escuro, sobre um disco preto de borda acesa que tem o tamanho do que está em cima; a borda dos objetos brilha e a cor corre por dentro", tips: "Um objeto herói grande por cena, palco `mesa` ou `nenhum`. Dê `color` só ao que deve brilhar colorido. Efeitos `feixe`, `fluxo` e `aneis` parecem luz correndo. Câmeras `orbita` e `aproximar`." },
  "Isométrico": { mono: false, look: "maquete flutuante: bloco cortado com as camadas à mostra e a cena montada em cima, fundo pastel; o herói é grande e o bloco pode sair pelas bordas da tela", tips: "Sempre um palco em bloco que seja o LUGAR da história: `terra`, `deserto`, `neve`, `agua` ou `cidade` para o que acontece ao ar livre; `cozinha` ou `sala` para o que acontece dentro de casa (eletrodomésticos, comida, objetos do dia a dia); `bancada` para experimento. De 3 a 6 objetos: um herói grande (size 1 a 1.3) e, em volta, só cenário miúdo que pertence àquele lugar (numa cozinha: panela, xícara, geladeira; nunca árvore, prédio ou pessoa de rua num assunto de dentro de casa). Câmera `orbita` na maioria; `aproximar` com `focus` quando a fala aponta para um detalhe (o bloco sai pelas bordas e o herói enche a tela, como no exemplo do estilo). Transições `girar`, `deslizar` e `subir`." },
  "Malha": { mono: true, look: "objetos de arame branco sobre fundo preto, montados linha por linha, com a câmera voando em volta", tips: "Um ou dois objetos grandes por cena, palco `nenhum`. A câmera é a estrela: `orbita`, `aproximar` com `focus`, `topo`. Dê `color` só ao detalhe em destaque." },
  "Suíço": { mono: true, look: "cartaz suíço: formas pretas chapadas sobre papel com grade, número gigante e uma cor só para o que importa", tips: "Use `stat` em quase toda cena (o número gigante é a marca do estilo). Câmera `frente` ou `fixa`, palco `nenhum`. No máximo 3 objetos, vistos de lado. Dê `color` a UM elemento por cena: ele vira a cor do cartaz." },
  "Feltro": { mono: false, look: "mundo de feltro costurado à mão, com pesponto, botões e nuvens de algodão", tips: "Formas simples e cores suaves. Pendure coisas no ar (`flutuar`, `balancar`). Os efeitos `chuva` e `fluxo` viram linhas de costura." },
  "Silhueta": { mono: true, look: "formas pretas recortadas sobre papel claro, com uma cor de destaque", tips: "Câmera `frente`, palco `nenhum`. Objetos de silhueta forte (props e figuras), de 1 a 3 por cena, com `quicar` e `cair`. Dê `color` só às setas e ao destaque." },
  "Facetado": { mono: false, look: "low poly de triângulos, como um pôster de pôr do sol ou de noite", tips: "Palcos `terra`, `agua`, `deserto` ou `ceu`; use `sky` para alternar pôr do sol (#f4a6a0) e noite (#2b2456). Montanhas, nuvens e sol ao fundo. Transições `zoom` e `girar`." },
  "Linha Única": { mono: true, look: "traço preto contínuo sobre papel, minimalista", tips: "Um objeto por cena, no máximo dois, palco `nenhum`, câmera `frente` ou `fixa`. Dê `color` a no máximo um detalhe (vira o traço colorido)." },
  "Museu": { mono: true, look: "peças de bronze sobre pedestal numa galeria escura, iluminadas por um foco", tips: "Sempre palco `mesa` (o pedestal) com UM objeto herói e, no máximo, um coadjuvante. Câmera `orbita` ou `aproximar`. `callouts` viram plaquinhas. Dê `color` só ao que deve acender." },
  "Contorno": { mono: true, look: "desenho técnico de linha preta sobre fundo branco, com linhas de chamada pontilhadas", tips: "Objetos grandes e limpos, de 1 a 3 por cena, palco `nenhum` ou `bancada`. `callouts` em toda cena. Dê `color` só ao detalhe em destaque (vira o traço colorido). Câmeras `orbita`, `topo` e `frente`." },
};

/**
 * Trilhas: laços em sons/trilha-<id>.mp3, sintetizados por scripts/gerar-sons.mjs (sem licença de terceiros).
 * `chaves`: pedaços de palavra procurados no clima da trilha que a IA escreve no texto do post (`music_mood`).
 */
export const TRILHAS = [
  { id: "curioso", desc: "lo-fi calmo de piano elétrico", chaves: ["lo-fi", "lofi", "calm", "curios", "leve", "piano", "relax", "suave", "chill", "tranquil", "reflex", "aconcheg"] },
  { id: "energico", desc: "pop animado e acelerado", chaves: ["energ", "animad", "pop", "upbeat", "rápid", "rapid", "danç", "danc", "eletr", "agit", "alegre", "feliz", "motiva", "vibrant"] },
  { id: "epico", desc: "cinematográfico grandioso, com tambores", chaves: ["épic", "epic", "cinemat", "orquest", "grandi", "tambor", "drama", "heroic", "heróic", "intens", "batalha", "imponent", "trailer"] },
  { id: "fofo", desc: "brincalhão, com marimba e ukulele", chaves: ["fofo", "fofa", "infantil", "brincal", "divert", "ukulele", "marimba", "engraç", "cômic", "comic", "playful", "criança", "bobo", "humor"] },
  { id: "misterio", desc: "suspense escuro e lento", chaves: ["mistér", "myster", "suspens", "sombri", "escur", "tens", "dark", "assust", "terror", "enigm", "sinistr", "noturn"] },
];
/** Trilha de cada formato quando o clima pedido não casa com nenhuma. */
export const TRILHA_DO_FORMATO = { explicativo: "curioso", edit: "energico", historinha: "fofo", lista: "energico", falante: "fofo", vlog: "curioso" };

/** Escolhe a trilha pelo clima escrito ("sem trilha" desliga) e, sem pista nenhuma, pelo formato. Devolve o id ou null. */
export function escolherTrilha(clima, formato) {
  const txt = String(clima ?? "").toLowerCase();
  if (/^\s*(sem|nenhuma|desligad|off|none)\b/.test(txt)) return null;
  let melhor = null, pontos = 0;
  for (const t of TRILHAS) {
    const p = t.chaves.filter((c) => txt.includes(c)).length;
    if (p > pontos) { pontos = p; melhor = t.id; }
  }
  return melhor ?? TRILHA_DO_FORMATO[formato] ?? "curioso";
}

/** Efeitos sonoros em sons/sfx-<id>.mp3 (o renderizador decide onde tocam: overlay/Som.jsx). */
export const SFX = ["whoosh", "subida", "pop", "baque", "ding", "tique"];
