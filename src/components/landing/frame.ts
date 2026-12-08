/**
 * O motivo da página: o quadro vertical 9:16, com o mesmo canto do logo (rx 1.2 em 9×16).
 * Em CSS o raio é proporcional à largura e à altura, então o quadro tem a mesma cara em qualquer tamanho.
 */
export const FRAME_RADIUS = "13.3% / 7.5%";

/** O quadro desenhado na caixa 120×120 do Fluid (para o Metamorph). Curvas no lugar de arcos. */
const k = 9 * 0.5523;
export const FRAME_PATH = [
  "M35.25 0 H84.75",
  `C${84.75 + k} 0 93.75 ${9 - k} 93.75 9`,
  "V111",
  `C93.75 ${111 + k} ${84.75 + k} 120 84.75 120`,
  "H35.25",
  `C${35.25 - k} 120 26.25 ${111 + k} 26.25 111`,
  "V9",
  `C26.25 ${9 - k} ${35.25 - k} 0 35.25 0 Z`,
].join(" ");
