// Biblioteca de props: objetos prontos que a IA chama pelo nome. Só dados; o servidor lê o catálogo e o
// renderizador monta as peças no estilo do vídeo.
//
// COMO ACRESCENTAR PROPS
// 1. Crie um arquivo nesta pasta que exporta por padrão uma lista de props:
//      { nome: "panela", aliases: ["pot"], desc: "panela com tampa", emoji: "🍲", cor: "#c0c4cc", pecas: [...] }
//    nome minúsculo, sem acento, com hífen; cor = o "$" das peças; pecas em ./pecas.js (qualquer escala).
//    Opcionais: ar (altura no ar), frente (sempre virado para a câmera), oco (o que fica dentro aparece).
// 2. Importe o arquivo aqui e acrescente-o em CATEGORIAS.
// 3. Acrescente o caminho em ../manifest.json ("files").
// 4. Veja o resultado:  node scripts/render-preview.mjs props panela,sol --style "Isométrico"
//
// Regras de bolso: 6 a 25 peças; silhueta reconhecível no celular; 2 a 4 cores.
import ceu from "./ceu.js";
import natureza from "./natureza.js";
import cidade from "./cidade.js";
import ciencia from "./ciencia.js";
import casa from "./casa.js";
import bichos from "./bichos.js";
import { fit } from "./pecas.js";
import { slug } from "../lib/util.js";

export const CATEGORIAS = [
  { id: "ceu", nome: "Céu e espaço", props: ceu },
  { id: "natureza", nome: "Natureza", props: natureza },
  { id: "cidade", nome: "Cidade, veículos e gente", props: cidade },
  { id: "ciencia", nome: "Ciência e símbolos", props: ciencia },
  { id: "casa", nome: "Casa, cozinha e aparelhos", props: casa },
  { id: "bichos", nome: "Bichos", props: bichos },
];

export const PROPS = CATEGORIAS.flatMap((cat) =>
  (Array.isArray(cat.props) ? cat.props : [])
    .filter((p) => p && typeof p.nome === "string" && Array.isArray(p.pecas) && p.pecas.length)
    .map((p) => ({ ...p, nome: slug(p.nome), categoria: cat.id, fit: fit(p.pecas) })),
);

const INDEX = new Map();
for (const p of PROPS) {
  for (const key of [p.nome, ...(Array.isArray(p.aliases) ? p.aliases : [])]) {
    const k = slug(key);
    if (k && !INDEX.has(k)) INDEX.set(k, p);
  }
}

/** Acha um prop pelo nome que a IA escreveu (exato, apelido, sem acento, plural ou uma palavra do nome). */
export function findProp(name) {
  const k = slug(name);
  if (!k) return undefined;
  if (INDEX.has(k)) return INDEX.get(k);
  const singular = k.replace(/(oes|aes)$/, "ao").replace(/s$/, "");
  if (INDEX.has(singular)) return INDEX.get(singular);
  for (const word of k.split("-")) {
    if (word.length < 3) continue;
    if (INDEX.has(word)) return INDEX.get(word);
    const w = word.replace(/s$/, "");
    if (INDEX.has(w)) return INDEX.get(w);
  }
  return undefined;
}
