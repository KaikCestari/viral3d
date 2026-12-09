// Movimento dos objetos: entrada e movimento contínuo, como função pura do tempo.
// O Remotion desenha os quadros em paralelo e fora de ordem: nada aqui guarda estado.
// Usado pela maquete (three/Objeto.jsx) e pelas etiquetas (overlay/), que precisam saber onde o objeto está.
import { RAD, easeIn, easeOut, easeOutBack, prog, rnd, springAt } from "../lib/util.js";

/** O que o boneco faz sozinho; nos outros objetos, o movimento parecido. */
const PERSONAGEM_FAZ = new Set(["falar", "acenar", "apontar", "andar", "comemorar", "pensar", "dancar", "parado"]);
const PARECIDO = { acenar: "balancar", apontar: "parado", andar: "balancar", comemorar: "quicar", pensar: "parado", dancar: "quicar" };

const SUMIDO = { visivel: false, pos: [0, 0, 0], rot: [0, 0, 0], esc: [0.001, 0.001, 0.001], k: 0 };

/**
 * Estado de um objeto no instante t (segundos desde o começo da cena).
 *   o    objeto do grafo (x, y, z, size, yaw, enter, at, motion)
 *   ctx  { semente, entradaPadrao }
 * Devolve { visivel, pos, rot (radianos), esc (multiplica o tamanho), k (0..1 da entrada) }.
 */
export function animar(o, t, ctx = {}) {
  const entrada = o.enter === "surgir" && ctx.entradaPadrao ? ctx.entradaPadrao : o.enter;
  const te = t - o.at;
  let px = o.x, py = o.y, pz = o.z;
  let sx = 1, sy = 1, sz = 1;
  let rx = 0, ry = o.yaw * RAD, rz = 0;
  let k = 1;

  if (entrada !== "nenhuma") {
    if (te < 0) return SUMIDO;
    k = prog(te, 0, 0.5);
    switch (entrada) {
      case "cair": {
        // cai de pouco acima (1,3) e nasce durante a primeira metade da queda: de 2,4 o objeto atravessava o título
        const queda = prog(te, 0, 0.3);
        py += (1 - easeIn(queda)) * 1.3;
        const pouso = springAt(te - 0.3, { freq: 3.2, damp: 0.4 });
        sy = te < 0.3 ? 1.06 : 0.7 + 0.3 * pouso;
        sx = sz = te < 0.3 ? 0.96 : 1.18 - 0.18 * pouso;
        const nasce = easeOut(prog(te, 0, 0.16));
        sx *= nasce; sy *= nasce; sz *= nasce;
        break;
      }
      case "crescer": {
        const s = springAt(te, { freq: 2.1, damp: 0.58 });
        sy = s;
        sx = sz = 0.5 + 0.5 * Math.min(1, s);
        break;
      }
      case "deslizar": {
        const e = easeOutBack(prog(te, 0, 0.6), 0.9);
        px += (o.x >= 0 ? 1 : -1) * (1 - e) * 3.4;
        break;
      }
      case "subir": {
        const e = easeOutBack(prog(te, 0, 0.62), 1.1);
        py -= (1 - e) * 1.7;
        sx = sy = sz = prog(te, 0, 0.14);
        break;
      }
      case "girar": {
        const s = springAt(te, { freq: 2.1, damp: 0.6 });
        sx = sy = sz = s;
        ry -= (1 - easeOut(prog(te, 0, 0.75))) * 4.4;
        break;
      }
      case "dobrar": {
        const s = springAt(te, { freq: 2.3, damp: 0.5 });
        rx = -(1 - s) * 88 * RAD;
        sx = sy = sz = 0.4 + 0.6 * prog(te, 0, 0.12);
        break;
      }
      default: {
        // surgir
        const s = springAt(te, { freq: 2.5, damp: 0.48 });
        sx = sy = sz = s;
      }
    }
  }

  const ti = entrada === "nenhuma" ? t + 20 : Math.max(0, te);
  const fase = rnd(ctx.semente ?? o.id, 7) * Math.PI * 2;
  // movimentos de personagem: o boneco (three/Boneco.jsx) mexe os membros; num objeto qualquer viram algo parecido
  const mov = o.kind === "personagem" && PERSONAGEM_FAZ.has(o.motion) ? "personagem" : (PARECIDO[o.motion] ?? o.motion);
  switch (mov) {
    case "personagem":
      break;
    case "falar":
      py += Math.sin(ti * 2.1 + fase) * 0.012;
      break;
    case "flutuar":
      py += Math.sin(ti * 1.7 + fase) * 0.03 * (0.7 + o.size);
      rz += Math.sin(ti * 1.1 + fase) * 0.025;
      break;
    case "girar":
      ry += ti * 0.75;
      break;
    case "balancar":
      rz += Math.sin(ti * 2 + fase) * 0.075;
      break;
    case "pulsar": {
      const m = 1 + Math.sin(ti * 4.4 + fase) * 0.05;
      sx *= m; sy *= m; sz *= m;
      break;
    }
    case "quicar": {
      const q = Math.abs(Math.sin(ti * 3.4 + fase));
      py += q * 0.16 * o.size;
      sy *= 0.92 + q * 0.1;
      sx *= 1.05 - q * 0.05; sz *= 1.05 - q * 0.05;
      break;
    }
    case "orbitar": {
      const raio = Math.hypot(o.x, o.z) || 0.7;
      const a = Math.atan2(o.z, o.x) + ti * 0.85;
      px += Math.cos(a) * raio - o.x;
      pz += Math.sin(a) * raio - o.z;
      break;
    }
    case "tremer": {
      const q = Math.round(t * 30);
      px += (rnd(ctx.semente ?? o.id, q) - 0.5) * 0.022;
      py += (rnd(ctx.semente ?? o.id, q + 9999) - 0.5) * 0.014;
      break;
    }
    default:
      // parado: um respiro quase invisível para a cena nunca congelar
      if (o.y > 0.05) py += Math.sin(ti * 1.3 + fase) * 0.012;
  }
  const min = 0.001;
  return { visivel: true, pos: [px, py, pz], rot: [rx, ry, rz], esc: [Math.max(min, sx), Math.max(min, sy), Math.max(min, sz)], k };
}
