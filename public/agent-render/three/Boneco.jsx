// Personagem 3D (kind "personagem") e o rosto que fala (motion "falar" em qualquer objeto).
// O corpo é montado com as mesmas peças e materiais dos outros objetos, então segue o estilo do vídeo
// (contorno, paleta, sombra). Os membros giram nas juntas conforme o movimento pedido; a boca abre
// com a narração (three/fala.js). Tudo é função do tempo: nada guarda estado entre quadros.
import React, { useMemo } from "react";
import * as THREE from "three";
import { rnd } from "../lib/util.js";
import { JUNTAS, ROSTO, pecasDoBoneco } from "./boneco-pecas.js";
import { montarModelo } from "./geometria.js";

const BOLA = new THREE.SphereGeometry(0.5, 18, 12);
const OPCOES = { encaixar: false };

/** Uma lista de peças desenhada como os outros objetos (corpo, luz, vidro e contorno do estilo). */
function Malha({ pecas, tema, mats, main, explicit, semente }) {
  const m = useMemo(() => montarModelo(pecas, tema, { main, explicit, custom: false }, { ...OPCOES, semente }), [pecas, tema, main, explicit, semente]);
  const ct = tema.contorno;
  return (
    <>
      {m.base && <mesh geometry={m.base} material={mats.base} castShadow receiveShadow />}
      {m.luz && <mesh geometry={m.luz} material={mats.luz} />}
      {m.vidro && <mesh geometry={m.vidro} material={mats.vidro} renderOrder={3} />}
      {m.casco && ct?.casco > 0 && <mesh geometry={m.casco} material={mats.casco(m.linha)} />}
    </>
  );
}

/** Piscadas: a cada 2,5 a 4,5 s os olhos fecham por 0,12 s (sempre no mesmo lugar para a mesma semente). */
function piscada(t, semente) {
  const periodo = 2.5 + rnd(semente, 3) * 2;
  const u = ((t + rnd(semente, 5) * periodo) % periodo) / periodo;
  const fim = 0.12 / periodo;
  return u > 1 - fim ? 0.12 : 1;
}

/**
 * Olhos e boca de desenho animado, colados numa superfície que olha para +z.
 *   centro  [x, y, z] do meio do rosto, tam = distância entre os olhos, fala = abertura da boca (0..1)
 */
export function Rosto({ centro, tam, t, fala, falando, semente, mats, visor = false }) {
  const olho = tam * 0.62, sobe = tam * 0.35;
  const pisca = piscada(t, semente);
  const corOlho = visor ? "#67e8f9" : "#1b1b1f";
  const boca = falando ? 0.1 + 0.9 * fala : 0;
  const larg = tam * (falando ? 0.62 - 0.12 * boca : 0.8);
  const alt = tam * (falando ? 0.1 + 0.55 * boca : 0.12);
  return (
    <group position={centro}>
      {[-1, 1].map((l) => (
        <group key={l} position={[l * tam * 0.5, sobe, 0]}>
          <mesh geometry={BOLA} material={mats.chapado(corOlho)} scale={[olho * 0.62, olho * pisca, olho * 0.3]} />
          {!visor && pisca > 0.5 && <mesh geometry={BOLA} material={mats.chapado("#ffffff")} position={[olho * 0.12, olho * 0.18, olho * 0.13]} scale={[olho * 0.22, olho * 0.22, olho * 0.1]} />}
        </group>
      ))}
      {!visor && [-1, 1].map((l) => (
        <mesh key={`b${l}`} geometry={BOLA} material={mats.chapado("#ff8fa3", 0.55)} position={[l * tam * 0.92, -tam * 0.05, -tam * 0.05]} scale={[tam * 0.34, tam * 0.2, tam * 0.08]} renderOrder={2} />
      ))}
      <mesh geometry={BOLA} material={mats.chapado(visor ? "#67e8f9" : "#3a1414")} position={[0, -sobe * 0.55, 0]} scale={[larg, alt, tam * 0.16]} />
      {falando && boca > 0.45 && !visor && <mesh geometry={BOLA} material={mats.chapado("#e8546c")} position={[0, -sobe * 0.55 - alt * 0.22, tam * 0.04]} scale={[larg * 0.6, alt * 0.38, tam * 0.1]} />}
    </group>
  );
}

const S = Math.sin;
/**
 * Ângulos das juntas (radianos) no instante ti (segundos desde a entrada).
 * Braço caído aponta para -y: rz > 0 abre o braço direito para fora, rx < 0 leva o braço para a frente.
 */
function pose(motion, ti, fala, fase) {
  const p = { y: 0, rz: 0, ry: 0, cab: [0, 0, 0], bE: [0, 0, -0.07], bD: [0, 0, 0.07], pE: 0, pD: 0 };
  const respiro = S(ti * 2.2 + fase) * 0.03;
  p.bE[2] -= respiro; p.bD[2] += respiro;
  p.y = Math.abs(S(ti * 1.1 + fase)) * 0.004;
  switch (motion) {
    case "acenar": {
      p.bD = [-0.15, 0, 2.55 + S(ti * 9) * 0.32];
      p.cab = [0, 0, -0.1];
      break;
    }
    case "apontar": {
      p.bD = [-0.35, 0, 1.45];
      p.cab = [0, 0.32, 0];
      p.ry = 0.12;
      break;
    }
    case "andar": {
      const a = S(ti * 6.4 + fase);
      p.pE = a * 0.55; p.pD = -a * 0.55;
      p.bE = [-a * 0.5, 0, -0.1]; p.bD = [a * 0.5, 0, 0.1];
      p.y = Math.abs(S(ti * 6.4 + fase)) * 0.022;
      p.rz = a * 0.03;
      break;
    }
    case "comemorar": {
      const q = Math.abs(S(ti * 5.2));
      p.y = q * 0.13;
      p.bE = [0, 0, -2.6 - S(ti * 10.4) * 0.15]; p.bD = [0, 0, 2.6 + S(ti * 10.4) * 0.15];
      p.pE = p.pD = -q * 0.25;
      p.cab = [-0.12, 0, 0];
      break;
    }
    case "pensar": {
      p.bD = [-2.35, 0, -0.42];
      p.bE = [-0.75, 0, 0.62];
      p.cab = [0.08, 0.12, 0.16 + S(ti * 1.3) * 0.04];
      break;
    }
    case "dancar": {
      const a = S(ti * 6.8 + fase);
      p.rz = a * 0.14;
      p.y = Math.abs(a) * 0.03;
      p.bE = [-0.3, 0, -1.25 - a * 0.75]; p.bD = [-0.3, 0, 1.25 - a * 0.75];
      p.pE = Math.max(0, a) * 0.3; p.pD = Math.max(0, -a) * 0.3;
      p.cab = [0, 0, -a * 0.12];
      break;
    }
    case "falar": {
      // gesticula: as mãos sobem e descem com a voz, alternando
      const g = S(ti * 2.3 + fase);
      p.bD = [-0.55 - fala * 0.35 - Math.max(0, g) * 0.35, 0, 0.32];
      p.bE = [-0.45 - fala * 0.25 - Math.max(0, -g) * 0.35, 0, -0.3];
      p.cab = [-fala * 0.07 + S(ti * 1.7) * 0.03, S(ti * 0.9 + fase) * 0.1, S(ti * 1.2) * 0.04];
      p.y += fala * 0.006;
      break;
    }
    default:
  }
  return p;
}

/** O personagem inteiro. Fica dentro do grupo do objeto (posição, giro e tamanho já aplicados). */
export function Boneco({ o, t, tema, mats, fala }) {
  const info = o.info;
  const c = info.cast;
  const pecas = useMemo(() => pecasDoBoneco(c), [c]);
  const main = info.main, explicit = info.explicit;
  const ti = o.enter === "nenhuma" ? t + 20 : Math.max(0, t - o.at);
  const fase = rnd(o.id, 7) * Math.PI * 2;
  const falando = o.motion === "falar" || o.voz === true;
  const p = pose(o.motion, ti, falando ? fala : 0, fase);
  const q = JUNTAS.quadril;
  const props = { tema, mats, main, explicit };
  return (
    <group position={[0, p.y, 0]}>
      {["pernaE", "pernaD"].map((k) => (
        <group key={k} position={[JUNTAS[k][0], q[1], 0]} rotation={[k === "pernaE" ? p.pE : p.pD, 0, 0]}>
          <Malha pecas={pecas.perna} {...props} semente={`${o.id}${k}`} />
        </group>
      ))}
      <group position={q} rotation={[0, p.ry, p.rz]}>
        <Malha pecas={pecas.tronco} {...props} semente={`${o.id}t`} />
        {["ombroE", "ombroD"].map((k) => {
          const r = k === "ombroE" ? p.bE : p.bD;
          return (
            <group key={k} position={JUNTAS[k]} rotation={r}>
              <Malha pecas={pecas.braco} {...props} semente={`${o.id}${k}`} />
            </group>
          );
        })}
        <group position={JUNTAS.pescoco} rotation={p.cab}>
          <Malha pecas={pecas.cabeca} {...props} semente={`${o.id}c`} />
          <Rosto
            centro={[0, ROSTO.olhos[1] - 0.045, c.extra === "visor" ? 0.162 : ROSTO.olhos[2]]}
            tam={ROSTO.olhos[0] * 2} t={t} fala={fala} falando={falando} semente={o.id} mats={mats} visor={c.extra === "visor"}
          />
        </group>
      </group>
    </group>
  );
}
