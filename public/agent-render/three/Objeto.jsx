// Um objeto da cena: prop da biblioteca, modelo montado pela IA ou figura (emoji em pé).
// Tudo o que se move é calculado a partir do tempo recebido: nenhum estado entre quadros.
import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { RAD, clamp, easeInOut, mix } from "../lib/util.js";
import { cilindro } from "../props/pecas.js";
import { telaDaFigura } from "../lib/emoji.js";
import { animar } from "./anim.js";
import { Boneco, Rosto } from "./Boneco.jsx";
import { montarModelo } from "./geometria.js";

/** Segmentos de linha grossa. `progresso` < 1 mostra só o começo: o traço "se desenha". */
export function Tracos({ pontos, material, progresso = 1, tracejado = false }) {
  const obj = useMemo(() => {
    const g = new LineSegmentsGeometry();
    g.setPositions(pontos);
    const l = new LineSegments2(g, material);
    if (tracejado) l.computeLineDistances();
    l.frustumCulled = false;
    return l;
  }, [pontos, material, tracejado]);
  const total = pontos.length / 6;
  useLayoutEffect(() => {
    obj.geometry.instanceCount = clamp(Math.ceil(total * progresso), 0, total);
  });
  return <primitive object={obj} />;
}

const PLANO = new THREE.PlaneGeometry(1, 1);
const BOLA = new THREE.SphereGeometry(0.5, 20, 14);
const DISCO = new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2);
const TEXTURAS = new Map();
function texturaDaFigura(emoji, tema, cor) {
  const f = tema.figura;
  const chave = `${tema.nome}|${emoji}|${cor}`;
  if (!TEXTURAS.has(chave)) {
    const tela = telaDaFigura(emoji, { modo: f.modo, borda: f.borda, cor: cor || f.borda, fundo: tema.fundo.cor || tema.papel });
    const t = new THREE.CanvasTexture(tela);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    const fundo = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
    TEXTURAS.set(chave, { mat, fundo });
  }
  return TEXTURAS.get(chave);
}

/** Estado animado de um objeto (posição, giro e escala) já com o "olhar para a câmera" dos ícones chatos. */
export function estadoDoObjeto(o, t, tema, camYaw) {
  const st = animar(o, t, { semente: o.id, entradaPadrao: tema.entradaPadrao !== "surgir" ? tema.entradaPadrao : null });
  if (!st.visivel) return st;
  const ry = o.info.frente ? camYaw * RAD + st.rot[1] - o.yaw * RAD : st.rot[1];
  return { ...st, rot: [st.rot[0], ry, st.rot[2]] };
}

/** Base redonda do recorte (como a de um boneco de papelão): a figura fica EM PÉ no chão, não colada nele. */
const PECAS_BASE = [cilindro([0, 0.016, 0], [0.6, 0.032, 0.6], "$", { seg: 28 }), cilindro([0, 0.034, 0], [0.5, 0.006, 0.5], "$-", { seg: 28 })];
function BaseDaFigura({ tema, mats, cor }) {
  const m = useMemo(() => montarModelo(PECAS_BASE, tema, { main: cor, explicit: false, custom: false }, { encaixar: false, semente: "base" }), [tema, cor]);
  const ct = tema.contorno;
  return (
    <>
      {m.base && <mesh geometry={m.base} material={mats.base} castShadow receiveShadow />}
      {m.casco && ct?.casco > 0 && <mesh geometry={m.casco} material={mats.casco(m.linha)} />}
    </>
  );
}

export function Objeto({ o, t, tema, mats, camYaw, fala = 0 }) {
  const info = o.info;
  const st = estadoDoObjeto(o, t, tema, camYaw);
  const modelo = useMemo(
    () => (info.pecas ? montarModelo(info.pecas, tema, { main: info.main, explicit: info.explicit, custom: info.custom }) : null),
    [info, tema],
  );
  const noChao = info.tipo === "figura" && o.y < 0.05;
  if (!st.visivel) return null;
  if (info.tipo === "ponto") return <Brilho o={o} t={t} tema={tema} mats={mats} pos={st.pos} />;
  const falando = o.motion === "falar" && info.tipo !== "personagem";
  // quem fala estica um pouco a cada sílaba, como boneco de desenho animado
  const voz = falando ? fala : 0;
  const esc = [o.size * st.esc[0] * (1 - 0.035 * voz), o.size * st.esc[1] * (1 + 0.085 * voz), o.size * st.esc[2] * (1 - 0.035 * voz)];
  const ct = tema.contorno;
  const sombraFalsa = tema.sombraFalsa > 0 && o.y < 0.02;

  if (info.tipo === "figura") {
    const cor = tema.mono ? (info.explicit ? tema.vivo(info.main) : tema.figura.borda) : "";
    const tx = texturaDaFigura(info.emoji, tema, cor);
    const corBase = cor || mix(tema.figura.borda || "#ffffff", tema.tinta, 0.12);
    return (
      <group position={st.pos} rotation={[st.rot[0], camYaw * RAD, st.rot[2]]} scale={esc}>
        {noChao && <BaseDaFigura tema={tema} mats={mats} cor={corBase} />}
        <mesh geometry={PLANO} material={tx.mat} customDepthMaterial={tx.fundo} position={[0, noChao ? 0.58 : 0.55, 0]} scale={1.25} castShadow />
        {sombraFalsa && <mesh geometry={DISCO} material={mats.chapado("#000000", tema.sombraFalsa * 0.6)} position={[0, 0.006, 0]} scale={[0.8, 1, 0.3]} />}
      </group>
    );
  }
  if (info.tipo === "personagem") {
    return (
      <group position={st.pos} rotation={st.rot} scale={esc}>
        <Boneco o={o} t={t} tema={tema} mats={mats} fala={fala} />
        {sombraFalsa && <mesh geometry={DISCO} material={mats.chapado("#000000", tema.sombraFalsa)} position={[0, 0.004, 0]} scale={[0.42, 1, 0.3]} />}
      </group>
    );
  }
  if (!modelo) return null;
  const desenho = ct?.desenha ? easeInOut(clamp((t - o.at) / 0.7, 0, 1)) : 1;
  const sempre = o.enter === "nenhuma";
  return (
    <group position={st.pos} rotation={st.rot} scale={esc}>
      {modelo.base && <mesh geometry={modelo.base} material={mats.base} castShadow receiveShadow />}
      {modelo.luz && <mesh geometry={modelo.luz} material={mats.luz} />}
      {modelo.vidro && <mesh geometry={modelo.vidro} material={mats.vidro} renderOrder={3} />}
      {modelo.casco && ct?.casco > 0 && <mesh geometry={modelo.casco} material={mats.casco(modelo.linha)} />}
      {modelo.vincos && ct?.vincos > 0 && (
        <Tracos pontos={modelo.vincos} material={mats.linha(modelo.linha, ct.vincos, ct.tracejado ? { dashed: true, dashSize: ct.tracejado[0], gapSize: ct.tracejado[1] } : {})} progresso={sempre ? 1 : desenho} tracejado={!!ct.tracejado} />
      )}
      {sombraFalsa && <mesh geometry={DISCO} material={mats.chapado("#000000", tema.sombraFalsa)} position={[0, 0.004, 0]} scale={[info.dims[0] * 1.1, 1, info.dims[2] * 1.1]} />}
      {falando && <RostoNoObjeto dims={info.dims} t={t} fala={fala} semente={o.id} mats={mats} />}
    </group>
  );
}

/** Olhos e boca na frente (+z) de um prop ou modelo que fala: "eu sou o seu fígado". */
function RostoNoObjeto({ dims, t, fala, semente, mats }) {
  const tam = Math.min(dims[0], dims[1]) * 0.3;
  return <Rosto centro={[0, dims[1] * 0.56, dims[2] / 2 + tam * 0.1]} tam={tam} t={t} fala={fala} falando semente={semente} mats={mats} />;
}

/**
 * Marcador (`ponto`): invisível na maquete. Enquanto uma etiqueta ou um efeito preso a ele está na tela, acende
 * um brilho translúcido que pulsa no lugar marcado (a garganta, a peça dentro da máquina). Sem isso não há nada:
 * antes era uma bola colorida grudada no bicho que ninguém entendia.
 */
function Brilho({ o, t, tema, mats, pos }) {
  const janelas = Array.isArray(o.janelas) ? o.janelas : [];
  let k = 0;
  for (const at of janelas) k = Math.max(k, clamp((t - at) / 0.3, 0, 1));
  if (k <= 0.02) return null;
  const cor = o.info.explicit && tema.vivo ? tema.vivo(o.info.main) : tema.destaque;
  const q = (v) => Math.round(v * 20) / 20; // poucas opacidades diferentes: o material fica em cache
  const pulso = 1 + Math.sin(t * 5.2) * 0.12;
  const r = o.size * pulso;
  return (
    <group position={[pos[0], pos[1] + o.size * 0.5, pos[2]]}>
      <mesh geometry={BOLA} material={mats.chapado(cor, q(0.5 * k))} scale={[r, r, r]} renderOrder={4} />
      <mesh geometry={BOLA} material={mats.chapado(cor, q(0.16 * k))} scale={[r * 2.3, r * 2.3, r * 2.3]} renderOrder={4} />
    </group>
  );
}
