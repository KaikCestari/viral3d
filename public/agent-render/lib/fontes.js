// Fontes do vídeo: arquivos .woff2 (licença OFL, em ../fonts) empacotados com o renderizador.
// Nada vem da internet nem das fontes do computador: o vídeo sai igual em qualquer máquina.
// As famílias têm o prefixo "V3D" (ver styles/temas.js) para não se misturarem com fontes locais.
import bricolage from "../fonts/BricolageGrotesque.woff2";
import fredoka from "../fonts/Fredoka.woff2";
import instrumentItalico from "../fonts/InstrumentSerif-Italic.woff2";
import instrument from "../fonts/InstrumentSerif.woff2";
import inter from "../fonts/Inter.woff2";
import mono from "../fonts/JetBrainsMono.woff2";
import outfit from "../fonts/Outfit.woff2";
import playfairItalico from "../fonts/PlayfairDisplay-Italic.woff2";
import playfair from "../fonts/PlayfairDisplay.woff2";
import space from "../fonts/SpaceGrotesk.woff2";

const FONTES = [
  ["V3D Inter", inter, "100 900", "normal"],
  ["V3D Fredoka", fredoka, "300 700", "normal"],
  ["V3D Space Grotesk", space, "300 700", "normal"],
  ["V3D Outfit", outfit, "100 900", "normal"],
  ["V3D Playfair", playfair, "400 900", "normal"],
  ["V3D Playfair", playfairItalico, "400 900", "italic"],
  ["V3D Instrument", instrument, "400", "normal"],
  ["V3D Instrument", instrumentItalico, "400", "italic"],
  ["V3D Mono", mono, "100 800", "normal"],
  ["V3D Bricolage", bricolage, "200 800", "normal"],
];

let pronta = null;
/** Carrega todas as fontes e só resolve quando o navegador pode desenhar com elas. Nunca rejeita. */
export function carregarFontes() {
  if (pronta) return pronta;
  pronta = Promise.all(FONTES.map(async ([familia, url, peso, estilo]) => {
    try {
      const f = new FontFace(familia, `url(${url}) format("woff2")`, { weight: peso, style: estilo, display: "block" });
      await f.load();
      document.fonts.add(f);
    } catch {
      // sem a fonte, o texto usa a reserva declarada no tema
    }
  })).then(() => document.fonts.ready).catch(() => undefined);
  return pronta;
}
