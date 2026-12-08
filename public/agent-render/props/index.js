// Biblioteca de props do Viral3D: objetos prontos que a IA chama pelo nome.
// Só dados. O servidor lê daqui o catálogo (nome, apelidos, descrição) para o guia da IA e para
// validar as cenas; o renderizador lê as peças e monta a geometria no estilo do vídeo.
//
// COMO ACRESCENTAR PROPS
// 1. Crie um arquivo nesta pasta (ex.: cozinha.js) que exporta por padrão uma lista de props:
//      import { caixa, cilindro, esfera } from "./pecas.js";
//      export default [
//        { nome: "panela", aliases: ["pot", "cacarola"], desc: "panela com tampa", emoji: "🍲", cor: "#c0c4cc",
//          pecas: [cilindro([0, 0.2, 0], [0.8, 0.4, 0.8], "$"), esfera([0, 0.46, 0], [0.12, 0.1, 0.12], "#333")] },
//      ];
//    nome     minúsculo, sem acento, com hífen (é o que a IA escreve em `name`)
//    aliases  outros jeitos de pedir o mesmo objeto (com ou sem acento, em inglês, plural)
//    desc     uma linha em português: aparece no catálogo que a IA lê
//    emoji    usado nos formatos 2D e como reserva
//    cor      cor principal padrão: é o "$" das peças, e a IA pode trocá-la com `color`
//    pecas    lista de peças (formato e ajudantes em ./pecas.js). Escreva em qualquer escala:
//             o modelo é encaixado sozinho numa caixa de lado 1 com a base no chão.
//    ar       (opcional) altura sugerida quando o objeto vive no ar (sol, nuvem, avião)
//    frente   (opcional) true = o objeto se vira sempre para a câmera (ícones chatos: estrela, seta)
//    oco      (opcional) true = o que fica dentro dele aparece (prato, tigela, copo, mesa). Sem isso o prop é
//             maciço: o que a IA puser dentro dele é tirado para o lado na normalização (senão some)
// 2. Importe o arquivo aqui embaixo e acrescente-o em CATEGORIAS.
// 3. Acrescente o caminho do arquivo em ../manifest.json ("files").
// 4. Veja o resultado:  node scripts/render-preview.mjs props panela,sol --style "Isométrico"
//
// Regras de bolso: 6 a 25 peças por prop; silhueta reconhecível de longe (o vídeo é visto no
// celular); poucas cores (2 a 4) e "$" na parte que faz sentido recolorir.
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

/** Catálogo plano: cada prop com a categoria e o encaixe (escala e medidas) já calculados. */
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

/**
 * Acha um prop pelo nome que a IA escreveu: exato, apelido, sem acento, singular/plural
 * ou uma palavra do nome ("aviao-comercial" → aviao). Devolve undefined se não reconhecer.
 */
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
