// A tela 3D: uma só para o vídeo inteiro. As cenas entram e saem dela conforme o tempo,
// e a câmera viaja entre as maquetes. Tudo aqui é redesenhado a cada quadro a partir do tempo.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { Efeito, Estrelas } from "./Efeitos.jsx";
import { cilindro } from "../props/pecas.js";
import { easeInOut, mix } from "../lib/util.js";
import { montarModelo } from "./geometria.js";
import { criarMateriais } from "./materiais.js";
import { TELA, aplicarCamera, cameraEm, cenasMontadas, transicaoEm } from "./mundo.js";
import { Objeto } from "./Objeto.jsx";
import { aberturaEm, prepararFalas } from "./fala.js";
import { Palco } from "./Palco.jsx";

function Luzes({ tema, alvo, largo }) {
  const sol = useRef(null);
  const L = tema.luz;
  useLayoutEffect(() => {
    const l = sol.current;
    if (!l || !L) return;
    l.position.set(alvo[0] + L.sol.dir[0] * 3, alvo[1] + L.sol.dir[1] * 3, alvo[2] + L.sol.dir[2] * 3);
    l.target.position.set(alvo[0], alvo[1], alvo[2]);
    l.target.updateMatrixWorld();
    // numa viagem as duas maquetes precisam caber na sombra; parada, a sombra fica mais nítida
    const r = largo ? 8.5 : 3.6;
    const c = l.shadow.camera;
    if (c.right !== r) {
      c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 70;
      c.updateProjectionMatrix();
    }
  });
  if (!L) return null;
  return (
    <>
      <ambientLight intensity={L.amb} />
      {L.hemi && <hemisphereLight args={[L.hemi[0], L.hemi[1], L.hemi[2]]} />}
      <directionalLight ref={sol} color={L.sol.cor} intensity={L.sol.int} castShadow={!!L.sombra} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.03} shadow-radius={L.sombra?.raio ?? 3} shadow-blurSamples={12} />
      {L.enche && <directionalLight color={L.enche.cor} intensity={L.enche.int} position={[alvo[0] + L.enche.dir[0] * 3, alvo[1] + L.enche.dir[1] * 3, alvo[2] + L.enche.dir[2] * 3]} />}
    </>
  );
}

function Cena({ cena, t, escala, giro, dy, tema, mats, camYaw, fala }) {
  const o = cena.origem;
  return (
    <group position={[o[0], o[1] + dy, o[2]]} rotation={[0, giro, 0]} scale={escala}>
      <Palco cena={cena} tema={tema} mats={mats} t={t} />
      {cena.stage === "espaco" && <Estrelas cena={cena} t={t} mats={mats} tema={tema} />}
      {cena.objetos.map((ob, i) => <Objeto key={`${ob.id}-${i}`} o={ob} t={t} tema={tema} mats={mats} camYaw={camYaw} fala={fala} />)}
      {(cena.effects ?? []).map((ef, i) => <Efeito key={i} ef={ef} i={i} cena={cena} t={t} tema={tema} mats={mats} camYaw={camYaw} />)}
    </group>
  );
}

/**
 * Chão do mundo aberto (Mundo 3D): UM disco até o horizonte por nível de altura, fora das cenas. Assim ele não
 * gira nem encolhe na transição "girar", duas cenas lado a lado não empilham dois chãos (um enterrava o móvel
 * do outro), e a cor só muda quando muda o lugar, misturando-se durante a viagem.
 */
function ChaoDoMundo({ montadas, tr, tema, mats }) {
  const niveis = new Map();
  for (const s of montadas) {
    const c = s.cena;
    if (!c.chaoMundo) continue;
    const y = Math.round(c.base[1] * 1000) / 1000;
    if (!niveis.has(y)) niveis.set(y, []);
    niveis.get(y).push(c);
  }
  const u = tr ? Math.round(easeInOut(Math.min(1, Math.max(0, tr.u))) * 12) / 12 : 0;
  return [...niveis.entries()].map(([y, cs]) => {
    const cor = cs.length > 1 && cs[0].chaoMundo !== cs[1].chaoMundo ? mix(cs[0].chaoMundo, cs[1].chaoMundo, u) : cs[0].chaoMundo;
    return <Chao key={y} y={y} cor={cor} tema={tema} mats={mats} />;
  });
}

const PECAS_CHAO = [cilindro([0, -0.05, 0], [60, 0.1, 60], "$", { seg: 64, liso: true })];
function Chao({ y, cor, tema, mats }) {
  const m = useMemo(() => montarModelo(PECAS_CHAO, tema, { main: cor, explicit: false, custom: false }, { encaixar: false, semente: "chao" }), [cor, tema]);
  if (!m?.base) return null;
  return <mesh geometry={m.base} material={mats.base} position={[0, y, 0]} receiveShadow />;
}

function Conteudo({ mundo, tempo, falas }) {
  const { tema } = mundo;
  const mats = useMemo(() => criarMateriais(tema), [tema]);
  const camera = useThree((s) => s.camera);
  const cam = cameraEm(mundo, tempo);
  useLayoutEffect(() => {
    aplicarCamera(camera, cam);
  });
  const montadas = cenasMontadas(mundo, tempo);
  const tr = transicaoEm(mundo, tempo);
  const fala = aberturaEm(falas, tempo);
  return (
    <>
      <Luzes tema={tema} alvo={cam.origem} largo={!!tr && montadas.length > 1 && tr.tipo !== "girar"} />
      {tema.palco === "aberto" && <ChaoDoMundo montadas={montadas} tr={tr} tema={tema} mats={mats} />}
      {montadas.map((s) => <Cena key={s.cena.i} {...s} tema={tema} mats={mats} camYaw={cam.yaw} fala={fala} />)}
    </>
  );
}

/** A maquete 3D do vídeo no instante `tempo` (segundos). O fundo é transparente: quem pinta é o DOM. */
export function Maquete({ mundo, tempo, words }) {
  const falas = useMemo(() => prepararFalas(words), [words]);
  const sombras = mundo.tema.luz?.sombra ? { type: THREE.PCFSoftShadowMap } : false;
  return (
    <ThreeCanvas
      width={TELA.w} height={TELA.h} flat dpr={1} shadows={sombras}
      style={{ position: "absolute", left: 0, top: 0 }}
      camera={{ fov: mundo.tema.cam.fov, position: [0, 3, 12], near: 0.1, far: 300 }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
    >
      <Conteudo mundo={mundo} tempo={tempo} falas={falas} />
    </ThreeCanvas>
  );
}
