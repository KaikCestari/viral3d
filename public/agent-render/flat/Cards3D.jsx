// A parte 3D do formato cards: peças brilhantes com o ícone em relevo, anel do contador, peças ao fundo e
// partículas. Tudo é função pura do tempo (os quadros são renderizados fora de ordem). O fundo é transparente.
import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { imagemDoEmoji } from "../lib/emoji.js";
import { ICONE_RESERVA, desenhoDoIcone } from "../lib/icone.js";
import { TELA_H, TELA_W, desenharTela } from "../lib/tela.js";
import { clamp, easeIn, easeOut, mix, prog, rnd, springAt } from "../lib/util.js";

const W = 1080, H = 1920;
const FUNDO = "#07070a";
/** Onde fica a peça principal (um pouco abaixo do meio, sob o texto). */
export const CENTRO_Y = -0.62;
const TROCA = 0.42; // segundos em que a peça da cena anterior ainda está saindo

/* ------------------------------------------------------------ geometrias (guardadas entre quadros) */

const CORPO = new RoundedBoxGeometry(1, 1, 0.24, 8, 0.21);
const RELEVOS = new Map();

/** O desenho do ícone (caminhos SVG numa caixa de 256) em relevo, centrado, com 1 de lado. */
function relevoDoIcone(desenho) {
  const chave = desenho.join("|");
  if (RELEVOS.has(chave)) return RELEVOS.get(chave);
  let geo = null;
  try {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${desenho.map((d) => `<path d="${d}"/>`).join("")}</svg>`;
    const formas = new SVGLoader().parse(svg).paths.flatMap((p) => SVGLoader.createShapes(p));
    if (formas.length) {
      geo = new THREE.ExtrudeGeometry(formas, { depth: 22, bevelEnabled: true, bevelThickness: 5, bevelSize: 2.4, bevelSegments: 3, curveSegments: 10 });
      // o SVG cresce para baixo: espelha em Y, centra e leva a caixa de 256 para 1
      geo.translate(-128, -128, 0);
      geo.scale(1 / 256, -1 / 256, 1 / 256);
      geo.computeVertexNormals();
    }
  } catch {
    geo = null;
  }
  if (RELEVOS.size > 80) RELEVOS.clear();
  RELEVOS.set(chave, geo);
  return geo;
}

const TEXTURAS = new Map();
function texturaDoEmoji(emoji) {
  if (TEXTURAS.has(emoji)) return TEXTURAS.get(emoji);
  const img = imagemDoEmoji(emoji);
  let tex = null;
  if (img) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    c.getContext("2d").drawImage(img, 0, 0, 512, 512);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  }
  TEXTURAS.set(emoji, tex);
  return tex;
}

/** O que desenhar numa peça: ícone da biblioteca, emoji (vídeos antigos) ou o desenho reserva. */
export function figuraDaCena(cena, n = 0) {
  const lista = (Array.isArray(cena?.objects) ? cena.objects : []).filter((o) => o && (o.kind === "icone" || o.kind === "figura") && o.name);
  return lista[n] ?? null;
}

/* ------------------------------------------------------------ peça */

function Peca({ figura, icones, cor, pos, rot, tam = 1, apagada = 0 }) {
  const desenho = figura?.kind === "icone" ? desenhoDoIcone(icones, figura.name) ?? ICONE_RESERVA : figura?.kind === "figura" ? null : ICONE_RESERVA;
  const relevo = desenho ? relevoDoIcone(desenho) : null;
  const emoji = !desenho && figura ? texturaDoEmoji(figura.name) : null;
  const corpo = apagada ? mix(cor, FUNDO, apagada) : cor;
  return (
    <group position={pos} rotation={rot} scale={tam}>
      <mesh geometry={CORPO}>
        <meshPhysicalMaterial color={corpo} roughness={0.42} metalness={0.05} clearcoat={0.55} clearcoatRoughness={0.3} envMapIntensity={apagada ? 0.12 : 0.3} />
      </mesh>
      {relevo ? (
        <mesh geometry={relevo} position={[0, 0, 0.12]} scale={[0.58, 0.58, 0.58]}>
          <meshPhysicalMaterial color={apagada ? mix("#ffffff", FUNDO, apagada) : "#ffffff"} roughness={0.22} metalness={0} clearcoat={0.5} clearcoatRoughness={0.3} side={THREE.DoubleSide} envMapIntensity={0.5} />
        </mesh>
      ) : emoji ? (
        <mesh position={[0, 0, 0.125]}>
          <planeGeometry args={[0.6, 0.6]} />
          <meshBasicMaterial map={emoji} transparent toneMapped={false} opacity={1 - apagada} />
        </mesh>
      ) : null}
    </group>
  );
}

/* ------------------------------------------------------------ celular */

const CEL_W = 2.3, CEL_BORDA = 0.06, CEL_RAIO = 0.34;
const VIDRO_W = CEL_W - CEL_BORDA * 2, VIDRO_H = (VIDRO_W * TELA_H) / TELA_W, CEL_H = VIDRO_H + CEL_BORDA * 2;
/** Onde fica o alto do celular: ele sobe de baixo e passa do fim do quadro, como nos vídeos de interface. */
const CEL_TOPO = 0.86;

function cantos(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const CEL_CORPO = new THREE.ExtrudeGeometry(cantos(CEL_W, CEL_H, CEL_RAIO), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 20 });
CEL_CORPO.translate(0, 0, -0.13);
const CEL_VIDRO = new THREE.PlaneGeometry(VIDRO_W, VIDRO_H);
const CEL_BOTAO = new RoundedBoxGeometry(0.035, 0.42, 0.06, 3, 0.015);

/** A tela de uma cena: o objeto `tela` e as linhas (callouts) presas a ele. */
export function telaDaCena(cena) {
  const tela = (Array.isArray(cena?.objects) ? cena.objects : []).find((o) => o && o.kind === "tela");
  if (!tela) return null;
  const linhas = (Array.isArray(cena.callouts) ? cena.callouts : []).filter((k) => k && k.target === tela.id && k.text).map((k) => ({ text: String(k.text), at: Number(k.at) || 0 }));
  return linhas.length ? { tipo: tela.name, linhas } : null;
}

function Celular({ tela, titulo, t, tempo, cor, v, fora, lado, selo, icones }) {
  const quadro = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = TELA_W;
    canvas.height = TELA_H;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return { g: canvas.getContext("2d"), tex };
  }, []);
  // redesenha a cada quadro (o desenho é função do tempo da cena)
  /* eslint-disable react-hooks/immutability -- canvas e textura são redesenhados a cada quadro */
  useMemo(() => {
    const { g, tex } = quadro;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, TELA_W, TELA_H);
    g.save();
    g.beginPath();
    g.roundRect(0, 0, TELA_W, TELA_H, ((CEL_RAIO - CEL_BORDA) / VIDRO_W) * TELA_W);
    g.clip();
    desenharTela(g, { tipo: tela.tipo, titulo, linhas: tela.linhas, t, cor });
    g.restore();
    tex.needsUpdate = true;
  }, [quadro, tela, titulo, t, cor]);
  /* eslint-enable react-hooks/immutability */
  const sobe = Math.min(1.06, v);
  const y = CEL_TOPO - CEL_H / 2 - (1 - sobe) * 5.2 - easeIn(fora) * 6 + Math.sin(tempo * 1.1) * 0.03;
  const vs = clamp(springAt(t - 0.6, { freq: 3, damp: 0.5 }), 0, 1.25);
  return (
    <group position={[0, y, 0]} rotation={[-0.07 + (1 - Math.min(1, v)) * 0.5, lado * (1 - Math.min(1, v)) * 0.9 + Math.sin(tempo * 0.7) * 0.11, Math.sin(tempo * 0.5) * 0.012]}>
      <mesh geometry={CEL_CORPO}>
        <meshPhysicalMaterial color="#1b1b21" roughness={0.3} metalness={0.85} clearcoat={0.6} clearcoatRoughness={0.25} />
      </mesh>
      <mesh geometry={CEL_BOTAO} position={[CEL_W / 2 + 0.035, CEL_H / 2 - 1.1, -0.08]}>
        <meshStandardMaterial color="#2a2a31" roughness={0.4} metalness={0.8} />
      </mesh>
      <mesh geometry={CEL_VIDRO} position={[0, 0, 0.004]}>
        <meshBasicMaterial map={quadro.tex} transparent toneMapped={false} />
      </mesh>
      {selo && !fora ? <Peca figura={selo} icones={icones} cor={cor} pos={[lado * -(CEL_W / 2 + 0.1), CEL_H / 2 + 0.16, 0.32]} rot={[0.08, lado * 0.32 + Math.sin(tempo * 1.1) * 0.16, lado * 0.12]} tam={0.62 * vs} /> : null}
    </group>
  );
}

/* ------------------------------------------------------------ contador */

const MARCAS = 60;
const CAIXA_MARCA = new THREE.BoxGeometry(0.022, 0.085, 0.022);

function Anel({ k, cor, v, tempo }) {
  const passo = Math.round(clamp(k, 0, 1) * 120) / 120;
  const arco = useMemo(() => new THREE.TorusGeometry(1, 0.05, 20, 160, Math.max(0.0001, passo * Math.PI * 2)), [passo]);
  const trilho = useMemo(() => new THREE.TorusGeometry(1, 0.032, 12, 120), []);
  const ponta = passo * Math.PI * 2;
  return (
    <group position={[0, CENTRO_Y, 0]} rotation={[-0.34 + Math.sin(tempo * 0.8) * 0.05, Math.sin(tempo * 0.6) * 0.16 + (1 - v) * -1.2, 0]} scale={0.94 * (0.6 + 0.4 * v)}>
      <mesh geometry={trilho}>
        <meshStandardMaterial color="#2a2a31" roughness={0.6} metalness={0.3} />
      </mesh>
      {/* começa no alto e anda no sentido do relógio */}
      <group rotation={[0, 0, Math.PI / 2]} scale={[1, -1, 1]}>
        <mesh geometry={arco}>
          <meshPhysicalMaterial color={cor} emissive={cor} emissiveIntensity={0.9} roughness={0.25} clearcoat={1} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[Math.cos(ponta), Math.sin(ponta), 0]}>
          <sphereGeometry args={[0.085, 24, 24]} />
          <meshPhysicalMaterial color="#ffffff" emissive={cor} emissiveIntensity={1.4} roughness={0.2} />
        </mesh>
      </group>
      {Array.from({ length: MARCAS }, (_, i) => {
        const a = Math.PI / 2 - (i / MARCAS) * Math.PI * 2, on = i / MARCAS <= passo;
        const r = 1.2 + (i % 5 ? 0 : 0.03);
        return (
          <mesh key={i} geometry={CAIXA_MARCA} position={[Math.cos(a) * r, Math.sin(a) * r, 0]} rotation={[0, 0, a - Math.PI / 2]} scale={[1, i % 5 ? 1 : 1.7, 1]}>
            <meshBasicMaterial color={on ? cor : "#3a3a44"} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------ fundo e partículas */

// longe do texto do alto: dos lados e embaixo
const LUGARES = [[-2.3, 0.7, -5.5], [2.4, -2.7, -6.5], [2.7, 1.0, -9], [-2.2, -3.5, -7.5], [-3.5, -1.3, -10], [3.3, -0.7, -11], [0.3, -4.9, -9.5]];

function Longe({ figuras, icones, cor, tempo }) {
  if (!figuras.length) return null;
  return LUGARES.map(([x, y, z], k) => (
    <Peca
      key={k} figura={figuras[k % figuras.length]} icones={icones} cor={cor} apagada={0.5 + (k % 3) * 0.1}
      pos={[x + Math.sin(tempo * 0.21 + k * 1.7) * 0.22, y + Math.sin(tempo * 0.33 + k * 2.3) * 0.3, z]}
      rot={[Math.sin(tempo * 0.27 + k) * 0.35, tempo * (0.12 + (k % 3) * 0.05) * (k % 2 ? 1 : -1) + k, Math.sin(tempo * 0.19 + k * 0.6) * 0.3]}
      tam={0.85 + (k % 3) * 0.25}
    />
  ));
}

const N_PART = 70;
function Particulas({ cor, tempo }) {
  const pos = useMemo(() => {
    const p = new Float32Array(N_PART * 3);
    for (let i = 0; i < N_PART; i++) {
      const vel = 0.12 + rnd("pv", i) * 0.3, alto = 9;
      p[i * 3] = (rnd("px", i) - 0.5) * 5 + Math.sin(tempo * 0.4 + i) * 0.12;
      p[i * 3 + 1] = ((rnd("py", i) * alto + tempo * vel) % alto) - alto / 2;
      p[i * 3 + 2] = -6 + rnd("pz", i) * 8;
    }
    return p;
  }, [tempo]);
  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial color={mix(cor, "#ffffff", 0.45)} size={0.055} sizeAttenuation transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
}

/* ------------------------------------------------------------ cena */

function Ambiente() {
  const { gl, scene } = useThree();
  /* eslint-disable react-hooks/immutability -- a cena do three é configurada à mão, uma vez */
  useLayoutEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const alvo = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = alvo.texture;
    // o reflexo da sala é só um brilho nas bordas: forte, ele lava a cor da face que olha para a câmera
    scene.environmentIntensity = 0.22;
    scene.fog = new THREE.Fog(FUNDO, 13.5, 26);
    return () => {
      scene.environment = null;
      alvo.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  /* eslint-enable react-hooks/immutability */
  return null;
}

function Camera({ tempo, t, dur, i }) {
  const { camera } = useThree();
  const lado = i % 2 ? 1 : -1;
  const chega = easeOut(prog(t, 0, Math.max(1.2, dur)));
  camera.position.set(lado * (0.55 - 0.4 * chega) + Math.sin(tempo * 0.3) * 0.08, 0.1 + Math.sin(tempo * 0.24) * 0.06, 12 - 0.7 * chega);
  camera.lookAt(0, -0.05, 0);
  camera.updateMatrixWorld();
  return null;
}

/** Peça principal de uma cena, com o selo. `sai` (0..1) leva a peça embora quando a cena acabou. */
function Principal({ cena, i, t, tempo, icones, cor, entra, sai = 0 }) {
  const v = entra ? springAt(t - 0.04, { freq: 2.3, damp: 0.58 }) : 1;
  const lado = i % 2 ? 1 : -1;
  const fora = easeIn(sai);
  const temNumero = String(cena.stat?.value ?? "").trim() !== "";
  if (temNumero) {
    if (sai) return null;
    return <Anel k={easeOut(prog(t - (cena.stat.at ?? 0), 0, 1.4))} cor={cor} v={v} tempo={tempo} />;
  }
  const tela = telaDaCena(cena);
  if (tela) return <Celular tela={tela} titulo={String(cena.title ?? "")} t={t} tempo={tempo} cor={cor} v={v} fora={sai} lado={lado} selo={figuraDaCena(cena, 0)} icones={icones} />;
  const selo = figuraDaCena(cena, 1);
  const vs = clamp(springAt(t - 0.55, { freq: 3, damp: 0.5 }), 0, 1.25);
  const x = lado * (1 - Math.min(1, v)) * 3.4 - lado * fora * 3.6;
  const y = CENTRO_Y + Math.sin(tempo * 1.25 + i) * 0.055 + fora * 0.5;
  const giro = lado * (1 - v) * 2.6 + Math.sin(tempo * 0.85 + i * 2) * 0.24 - lado * fora * 1.9;
  return (
    <group position={[x, y, -fora * 4]} rotation={[-0.1 + Math.sin(tempo * 0.7 + i) * 0.07, giro, lado * (1 - Math.min(1, v)) * -0.25]} scale={1.42 * (0.7 + 0.3 * Math.min(1.08, v)) * (1 - fora * 0.45)}>
      <Peca figura={figuraDaCena(cena, 0)} icones={icones} cor={cor} pos={[0, 0, 0]} rot={[0, 0, 0]} />
      {selo && !sai ? <Peca figura={selo} icones={icones} cor={mix(cor, "#ffffff", 0.22)} pos={[0.52, 0.52, 0.2]} rot={[0.1, -0.3 + Math.sin(tempo * 1.1) * 0.15, 0.14]} tam={0.36 * vs} /> : null}
    </group>
  );
}

function Conteudo({ cenas, i, tempo, icones, cor, capa }) {
  const atual = cenas[i], anterior = cenas[i - 1];
  const t = tempo - atual.start;
  const longe = useMemo(() => cenas.map((c) => figuraDaCena(c, 0)).filter(Boolean), [cenas]);
  return (
    <>
      <Ambiente />
      <Camera tempo={tempo} t={t} dur={atual.end - atual.start} i={i} />
      <ambientLight intensity={0.5} />
      <directionalLight color="#ffffff" intensity={1.1} position={[3.5, 5.5, 7]} />
      <directionalLight color={mix(cor, "#ffffff", 0.2)} intensity={0.5} position={[-5, -2.5, 3]} />
      <Longe figuras={longe} icones={icones} cor={cor} tempo={tempo} />
      <Particulas cor={cor} tempo={tempo} />
      {anterior && !capa && t < TROCA ? <Principal cena={anterior} i={i - 1} t={anterior.end - anterior.start} tempo={tempo} icones={icones} cor={cor} entra={false} sai={t / TROCA} /> : null}
      <Principal cena={atual} i={i} t={capa ? 9 : t} tempo={tempo} icones={icones} cor={cor} entra={!!anterior && !capa} />
    </>
  );
}

export function Cards3D({ cenas, i, tempo, icones, cor, capa }) {
  return (
    <ThreeCanvas
      width={W} height={H} dpr={1} flat
      style={{ position: "absolute", left: 0, top: 0 }}
      camera={{ fov: 30, position: [0, 0.1, 12], near: 0.1, far: 80 }}
      gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
    >
      <Conteudo cenas={cenas} i={i} tempo={tempo} icones={icones} cor={cor} capa={capa} />
    </ThreeCanvas>
  );
}
