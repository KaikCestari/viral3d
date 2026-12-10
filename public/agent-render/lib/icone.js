// Ícones vetoriais (Phosphor, peso "fill"): o run.mjs resolve o nome pedido pela IA na biblioteca de
// icones/ph.json e manda só os desenhos usados em props.icones ({ nome pedido: ["M…", …] }, caixa de 256).

export function iconesDoGrafo(graph) {
  const set = new Set();
  for (const s of Array.isArray(graph?.scenes) ? graph.scenes : []) {
    for (const o of Array.isArray(s?.objects) ? s.objects : []) if (o?.kind === "icone" && o.name) set.add(o.name);
  }
  return [...set];
}

/** Jeitos comuns de pedir o que a biblioteca chama por outro nome. */
const APELIDOS = {
  phone: "device-mobile", smartphone: "device-mobile", cellphone: "device-mobile", mobile: "device-mobile", iphone: "device-mobile", celular: "device-mobile",
  tablet: "device-tablet", computer: "desktop", pc: "desktop", notebook: "laptop", money: "money", dollar: "currency-dollar", cash: "money", coin: "coins",
  idea: "lightbulb", bulb: "lightbulb", light: "lightbulb", search: "magnifying-glass", magnifier: "magnifying-glass", settings: "gear", config: "gear", cog: "gear",
  time: "clock", watch: "watch", home: "house", email: "envelope", mail: "envelope", message: "chat-circle", chat: "chat-circle", comment: "chat-circle-text",
  security: "shield-check", safe: "shield-check", lock: "lock", password: "password", photo: "image", picture: "image", video: "video-camera", movie: "film-strip",
  music: "music-notes", sound: "speaker-high", audio: "speaker-high", mute: "speaker-slash", wifi: "wifi-high", internet: "globe", web: "globe", world: "globe-hemisphere-west",
  location: "map-pin", gps: "map-pin", pin: "map-pin", emergency: "siren", sos: "siren", alert: "warning", danger: "warning", battery: "battery-full", charge: "battery-charging",
  ai: "sparkle", magic: "magic-wand", star: "star", favorite: "heart", like: "thumbs-up", love: "heart", fire: "fire", hot: "fire", fast: "lightning", energy: "lightning",
  speed: "gauge", brain: "brain", mind: "brain", health: "heartbeat", doctor: "stethoscope", medicine: "pill", food: "fork-knife", drink: "coffee", sleep: "moon",
  car: "car", plane: "airplane", travel: "airplane-tilt", rocket: "rocket-launch", space: "planet", earth: "globe-hemisphere-west", sun: "sun", rain: "cloud-rain",
  game: "game-controller", gift: "gift", shop: "shopping-cart", buy: "shopping-cart", store: "storefront", work: "briefcase", school: "graduation-cap", book: "book-open",
  code: "code", terminal: "terminal-window", bug: "bug", robot: "robot", user: "user", people: "users-three", team: "users-three", baby: "baby", dog: "dog", cat: "cat",
  keyboard: "keyboard", mouse: "mouse", print: "printer", screenshot: "camera", camera: "camera", tap: "hand-tap", touch: "hand-tap", click: "cursor-click", ear: "ear",
  caption: "closed-captioning", subtitles: "closed-captioning", link: "link", download: "download-simple", upload: "upload-simple", share: "share-network", trash: "trash",
  check: "check-circle", ok: "check-circle", done: "check-circle", wrong: "x-circle", no: "prohibit", question: "question", info: "info", free: "gift", trophy: "trophy", win: "trophy",
  whatsapp: "whatsapp-logo", instagram: "instagram-logo", tiktok: "tiktok-logo", youtube: "youtube-logo", google: "google-logo", apple: "apple-logo", android: "android-logo",
  github: "github-logo", twitter: "x-logo", x: "x-logo", facebook: "facebook-logo", spotify: "spotify-logo", linkedin: "linkedin-logo", telegram: "telegram-logo", windows: "windows-logo",
};

const pedacos = (s) => String(s).split(/[-\s]+/).filter(Boolean);

/**
 * Acha na biblioteca o ícone mais próximo do nome pedido: o próprio nome, um apelido, e por fim o que mais
 * combina nas palavras do nome e nas palavras-chave. Devolve null se nada parece.
 */
export function resolverIcone(lib, pedido) {
  const nome = String(pedido ?? "").toLowerCase().replace(/-(fill|bold|light|thin|duotone|regular)$/, "");
  if (!nome) return null;
  if (nome === "phone" && lib["device-mobile"]) return "device-mobile"; // "phone" na biblioteca é o fone antigo
  if (lib[nome]) return nome;
  if (APELIDOS[nome] && lib[APELIDOS[nome]]) return APELIDOS[nome];
  if (lib[`${nome}-logo`]) return `${nome}-logo`;
  const quer = pedacos(nome);
  for (const p of quer) if (APELIDOS[p] && lib[APELIDOS[p]] && quer.length <= 2) return APELIDOS[p];
  let melhor = null, nota = 0;
  for (const [cand, info] of Object.entries(lib)) {
    const partes = pedacos(cand), tags = ` ${info.t ?? ""} `;
    let n = 0;
    for (const q of quer) {
      if (partes.includes(q)) n += 3;
      else if (partes.some((p) => p.length > 3 && (p.startsWith(q) || q.startsWith(p)))) n += 1.5;
      else if (tags.includes(` ${q} `)) n += 1.2;
      else if (q.length > 3 && tags.includes(q)) n += 0.6;
    }
    if (!n) continue;
    n = n / quer.length - partes.length * 0.08; // entre parecidos, o nome mais simples
    if (n > nota) { nota = n; melhor = cand; }
  }
  return nota >= 1 ? melhor : null;
}

/** { nome pedido: [d, …] } só com os ícones que o grafo usa. */
export function prepararIcones(lib, nomes) {
  const mapa = {};
  for (const pedido of nomes.slice(0, 120)) {
    const achado = resolverIcone(lib, pedido);
    if (achado) mapa[pedido] = lib[achado].d;
  }
  return mapa;
}

export const desenhoDoIcone = (mapa, nome) => (mapa && Array.isArray(mapa[nome]) && mapa[nome].length ? mapa[nome] : null);
/** Reserva para um nome que a biblioteca não tem: um brilho de quatro pontas. */
export const ICONE_RESERVA = ["M208,144a15.78,15.78,0,0,1-10.42,14.94L146,178l-19,51.62a15.92,15.92,0,0,1-29.88,0L78,178l-51.62-19a15.92,15.92,0,0,1,0-29.88L78,110l19-51.62a15.92,15.92,0,0,1,29.88,0L146,110l51.62,19A15.78,15.78,0,0,1,208,144ZM152,48h16V64a8,8,0,0,0,16,0V48h16a8,8,0,0,0,0-16H184V16a8,8,0,0,0-16,0V32H152a8,8,0,0,0,0,16Zm88,32h-8V72a8,8,0,0,0-16,0v8h-8a8,8,0,0,0,0,16h8v8a8,8,0,0,0,16,0V96h8a8,8,0,0,0,0-16Z"];
