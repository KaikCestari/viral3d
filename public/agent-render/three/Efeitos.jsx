// Efeitos da cena: partículas, fluxo, raios, ondas, chuva, brilhos, anéis, feixe e seta.
// Baratos de desenhar (malhas instanciadas, material chapado) e sempre função pura do tempo.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RAD, clamp, easeOut, lerp, luma, mix, num, prog, rnd } from "../lib/util.js";
import { corDeApoio } from "../styles/cor.js";
import { FLOATING_STAGES } from "../vocab.js";
import { animar } from "./anim.js";
import { fundoEscuro, tetoDaSeta } from "./mundo.js";

const O = new THREE.Object3D();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
const EIXO_X = new THREE.Vector3(1, 0, 0), EIXO_Y = new THREE.Vector3(0, 1, 0);
/** Comprimento da ponta da seta (unidades do mundo): ~2,5× a grossura do corpo, para a direção se ler de longe. */
const CABECA_SETA = 0.24;

const GEO = {
  esfera: new THREE.SphereGeometry(0.5, 8, 6),
  tetra: new THREE.TetrahedronGeometry(0.62),
  cubo: new THREE.BoxGeometry(0.8, 0.8, 0.8),
  barra: new THREE.BoxGeometry(1, 1, 1),
  gota: new THREE.CapsuleGeometry(0.5, 2.2, 2, 6),
  faisca: new THREE.OctahedronGeometry(0.5, 0),
  anel: new THREE.TorusGeometry(1, 0.018, 6, 48),
  anelGrosso: new THREE.TorusGeometry(1, 0.03, 6, 48),
  cilindro: new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateZ(-Math.PI / 2), // eixo ao longo de x
  cone: new THREE.ConeGeometry(0.5, 1, 12).rotateZ(-Math.PI / 2), // ponta em +x
};

/** Muitas cópias de uma geometria; `preencher(i, O)` posiciona cada uma (devolva false para pular). */
function Instancias({ geometria, material, n, preencher }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    let c = 0;
    for (let i = 0; i < n; i++) {
      O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1);
      if (preencher(i, O) === false) continue;
      O.updateMatrix();
      im.setMatrixAt(c++, O.matrix);
    }
    im.count = c;
    im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geometria, material, n]} frustumCulled={false} />;
}

/** Centro e raio de um objeto no instante t (posição animada). */
function ancora(cena, id, t, tema) {
  const o = id ? cena.objetos.find((x) => x.id === id) : null;
  if (!o) return null;
  const st = animar(o, Math.max(t, o.at + 0.6), { semente: o.id, entradaPadrao: tema.entradaPadrao !== "surgir" ? tema.entradaPadrao : null });
  const [w, h, d] = o.info.dims;
  return { o, p: [st.pos[0], st.pos[1] + h * o.size * 0.5, st.pos[2]], base: st.pos[1], topo: st.pos[1] + h * o.size, raio: (Math.max(w, d) * o.size) / 2, alt: h * o.size };
}

/** Orienta O para que o eixo x aponte de a para b, esticado no comprimento. */
function esticar(a, b, grossura) {
  A.set(a[0], a[1], a[2]); B.set(b[0], b[1], b[2]);
  C.subVectors(B, A);
  const len = Math.max(0.0001, C.length());
  O.position.copy(A).addScaledVector(C, 0.5);
  O.quaternion.setFromUnitVectors(EIXO_X, C.normalize());
  O.scale.set(len, grossura, grossura);
}

export function Efeito({ ef, i, cena, t, tema, mats, camYaw }) {
  const te = t - num(ef.at, 0);
  let cor = corDeApoio(tema, ef.color, i);
  // luz branca sobre fundo claro (ou escura sobre fundo escuro) some: puxa para um tom que se lê
  const escuro = fundoEscuro(tema, cena.ceu);
  if (!escuro && luma(cor) > 0.8) cor = mix(cor, "#ffae00", 0.6);
  else if (escuro && luma(cor) < 0.22) cor = mix(cor, "#ffffff", 0.55);
  const mat = mats.chapado(cor);
  const forca = clamp(num(ef.force, 0.5) || 0.5, 0.05, 1);
  const de = ancora(cena, ef.from, t, tema);
  const para = ancora(cena, ef.to, t, tema);
  const flutua = FLOATING_STAGES.includes(cena.stage);
  const sem = `${cena.i}e${i}`;
  const ponto = GEO[tema.efeito?.forma] ?? GEO.esfera;
  const cy = Math.cos(camYaw * RAD), sy = Math.sin(camYaw * RAD); // "direita" da câmera = (cy, 0, -sy)
  const yawCurva = Math.round(camYaw); // a curva da seta é refeita a cada grau de giro da câmera
  const curva = useMemo(() => {
    if (ef.kind !== "seta" || !de || !para) return null;
    // A seta liga as bordas que se olham NA TELA (direita da câmera = R): sai da lateral de `from` e chega na
    // lateral de `to`, um pouco à frente deles (F aponta para a câmera), num arco que se curva para a frente
    // e por cima, para não sumir atrás das figuras. Se os dois estão quase na mesma vertical da tela, ou se
    // as bordas se cruzam (um na frente do outro), o arco vai de topo a topo, abrindo para o lado.
    const R = new THREE.Vector3(cy, 0, -sy), F = new THREE.Vector3(sy, 0, cy);
    const telaX = (v) => v.x * cy - v.z * sy;
    const meia = (q) => (q.o.info.tipo === "figura" ? 0.46 * q.o.size : q.raio * 0.9);
    // topo visível: o emoji raramente enche o recorte inteiro (o gato deitado ocupa ~60% da altura)
    const topo = (q) => q.o.y + (q.o.info.tipo === "figura" ? 0.95 * q.o.size : q.alt);
    const pos = (q) => new THREE.Vector3(q.o.x, q.o.y, q.o.z);
    const dx = telaX(para.o) - telaX(de.o);
    const lado = Math.sign(dx) || 1;
    let a = pos(de).addScaledVector(R, lado * meia(de)).addScaledVector(F, 0.1);
    let b = pos(para).addScaledVector(R, -lado * (meia(para) + 0.04)).addScaledVector(F, 0.1);
    a.y = de.o.y + de.alt * 0.62; b.y = para.o.y + para.alt * 0.55;
    const deTopo = Math.abs(dx) < 0.3 || (telaX(b) - telaX(a)) * lado < 0.15;
    if (deTopo) {
      a = pos(de).addScaledVector(F, 0.1); a.y = topo(de) + 0.06;
      b = pos(para).addScaledVector(F, 0.1); b.y = topo(para) + 0.1;
    }
    const m = a.clone().add(b).multiplyScalar(0.5).addScaledVector(F, 0.3);
    m.y = Math.max(a.y, b.y) + (deTopo ? 0.1 + a.distanceTo(b) * 0.12 : 0.18 + a.distanceTo(b) * 0.2);
    if (deTopo && Math.abs(telaX(b) - telaX(a)) < 0.3) m.addScaledVector(R, 0.45);
    const c = new THREE.QuadraticBezierCurve3(a, m, b);
    const total = c.getLength();
    // o tubo para onde a ponta começa: a ponta (cone grande) termina exatamente em `to`
    const fimTubo = clamp(1 - CABECA_SETA / Math.max(total, 0.01), 0.3, 0.95);
    return { c, fimTubo, geo: new THREE.TubeGeometry(c, 32, 0.042, 8, false) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ef.kind, de?.o, para?.o, yawCurva]);
  // a curva muda com o ângulo da câmera: a geometria antiga é liberada
  useLayoutEffect(() => () => curva?.geo.dispose(), [curva]);
  useLayoutEffect(() => {
    if (curva) curva.geo.setDrawRange(0, Math.floor((curva.geo.index.count * clamp(easeOut(prog(te, 0, 0.5)) * curva.fimTubo, 0, 1)) / 3) * 3);
  });
  if (te < 0) return null;
  const nasce = prog(te, 0, 0.4);

  switch (ef.kind) {
    case "particulas": {
      const n = Math.round(12 + forca * 28);
      const c = de ? de.p : [0, flutua ? 0.6 : 0.95, 0];
      const R = de ? de.raio + 0.34 : 1.2;
      const H = de ? de.alt * 0.6 + 0.3 : 0.75;
      return (
        <Instancias geometria={ponto} material={mat} n={n} preencher={(k, o) => {
          const a = rnd(sem, k) * Math.PI * 2, r = Math.sqrt(rnd(sem, k + 100)) * R;
          const w = 0.6 + rnd(sem, k + 200) * 0.9, f = rnd(sem, k + 300) * 6.28;
          o.position.set(c[0] + Math.cos(a) * r + Math.sin(te * w + f) * 0.07, c[1] + (rnd(sem, k + 400) * 2 - 1) * H + Math.sin(te * w * 1.3 + f) * 0.06, c[2] + Math.sin(a) * r + Math.cos(te * w + f) * 0.07);
          o.rotation.set(te * w, te * w * 0.7 + f, 0);
          o.scale.setScalar((0.035 + rnd(sem, k + 500) * 0.035) * nasce * (0.75 + 0.25 * Math.sin(te * 3 + f)));
        }} />
      );
    }
    case "fluxo": {
      const filas = 4, pontos = 9;
      const a = de ? de.p : [-(cy * 1.5), flutua ? 0.5 : 0.9, sy * 1.5];
      const b = para ? para.p : de ? [de.p[0] + cy * 1.6, de.p[1], de.p[2] - sy * 1.6] : [cy * 1.5, flutua ? 0.5 : 0.9, -sy * 1.5];
      return (
        <Instancias geometria={ponto} material={mat} n={filas * pontos} preencher={(k, o) => {
          const fila = Math.floor(k / pontos), j = k % pontos;
          const u = (te * (0.35 + forca * 0.5) + j / pontos + fila * 0.13) % 1;
          if (u > nasce * 1.05 && te < 0.6) return false;
          const lado = (fila - (filas - 1) / 2) * 0.16;
          const arco = Math.sin(u * Math.PI) * (0.16 + Math.abs(lado) * 0.5) * (fila % 2 ? 1 : -0.4);
          o.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u) + lado + arco, lerp(a[2], b[2], u) + lado * 0.6);
          o.scale.setScalar(0.06 * Math.sin(u * Math.PI) ** 0.6);
        }} />
      );
    }
    case "raios": {
      if (de && para) {
        const linhas = 5, tracos = 5;
        return (
          <Instancias geometria={GEO.barra} material={mat} n={linhas * tracos} preencher={(k, o) => {
            const l = Math.floor(k / tracos), j = k % tracos;
            const u = (te * (0.6 + forca * 0.8) + j / tracos + l * 0.11) % 1;
            if (u > nasce * 1.1 && te < 0.5) return false;
            const off = (l - (linhas - 1) / 2) * 0.11;
            const p0 = [lerp(de.p[0], para.p[0], u) + cy * off, lerp(de.p[1], para.p[1], u), lerp(de.p[2], para.p[2], u) - sy * off];
            const p1 = [lerp(de.p[0], para.p[0], Math.min(1, u + 0.09)) + cy * off, lerp(de.p[1], para.p[1], Math.min(1, u + 0.09)), lerp(de.p[2], para.p[2], Math.min(1, u + 0.09)) - sy * off];
            esticar(p0, p1, 0.022);
          }} />
        );
      }
      const c = de ? de.p : [0, 1.3, 0];
      const r0 = (de ? de.raio : 0.3) + 0.08;
      const n = 10;
      return (
        <Instancias geometria={GEO.barra} material={mat} n={n} preencher={(k, o) => {
          const a = (k / n) * Math.PI * 2 + 0.3;
          const u = (te * (0.5 + forca * 0.6) + (k % 2) * 0.5) % 1;
          const dx = Math.cos(a), dy = Math.sin(a);
          const r1 = r0 + u * 0.34, r2 = r1 + 0.05 + Math.sin(u * Math.PI) * 0.2;
          esticar([c[0] + cy * dx * r1, c[1] + dy * r1, c[2] - sy * dx * r1], [c[0] + cy * dx * r2, c[1] + dy * r2, c[2] - sy * dx * r2], 0.026 * nasce);
        }} />
      );
    }
    case "ondas": {
      if (de && para) {
        const n = 56, ciclos = 1.5 + forca * 7, amp = 0.07 + (1 - forca) * 0.09;
        return (
          <Instancias geometria={GEO.esfera} material={mat} n={n} preencher={(k, o) => {
            const s = k / (n - 1);
            if (s > easeOut(prog(te, 0, 0.7))) return false;
            const y = Math.sin((s * ciclos - te * (0.6 + forca * 0.9)) * Math.PI * 2) * amp * Math.sin(s * Math.PI) ** 0.5;
            o.position.set(lerp(de.p[0], para.p[0], s), lerp(de.p[1], para.p[1], s) + y, lerp(de.p[2], para.p[2], s));
            o.scale.setScalar(0.05);
          }} />
        );
      }
      const c = de ? de.p : [0, 0.9, 0];
      const r0 = de ? de.raio * 0.7 : 0.25;
      // os anéis ficam perto da fonte (no máximo ~1,7× o tamanho dela): não atravessam título, número nem legenda
      const rMax = de ? clamp(Math.max(de.raio, de.alt * 0.5) * 1.7 + 0.15, r0 + 0.2, 0.95) : 0.9;
      return (
        <group position={c} rotation={[0, camYaw * RAD, 0]}>
          {[0, 1, 2].map((k) => {
            const u = (te * (0.35 + forca * 0.4) + k / 3) % 1;
            const op = Math.round((1 - u) * (1 - u) * nasce * 8) / 8;
            if (op <= 0) return null;
            const r = r0 + u * (rMax - r0);
            return <mesh key={k} geometry={GEO.anelGrosso} material={mats.chapado(cor, op)} scale={[r, r, r * 0.6]} />;
          })}
        </group>
      );
    }
    case "chuva": {
      const n = Math.round(14 + forca * 22);
      const c = de ? [de.p[0], de.base, de.p[2]] : [0, 2.0, 0];
      const R = de ? de.raio * 0.85 : 1.15;
      const chao = flutua ? c[1] - 1.6 : 0;
      return (
        <Instancias geometria={GEO.gota} material={mat} n={n} preencher={(k, o) => {
          const u = (te * (0.9 + rnd(sem, k) * 0.5) + rnd(sem, k + 50)) % 1;
          if (te < u * 0.6) return false;
          const a = rnd(sem, k + 100) * Math.PI * 2, r = Math.sqrt(rnd(sem, k + 200)) * R;
          o.position.set(c[0] + Math.cos(a) * r, lerp(c[1], chao, u), c[2] + Math.sin(a) * r);
          o.scale.set(0.016, 0.03, 0.016);
        }} />
      );
    }
    case "brilhos": {
      const n = Math.round(5 + forca * 6);
      const c = de ? de.p : [0, 1, 0];
      const R = (de ? Math.max(de.raio, de.alt / 2) : 0.5) + 0.12;
      return (
        <Instancias geometria={GEO.faisca} material={mat} n={n} preencher={(k, o) => {
          const f = rnd(sem, k) * 6.28;
          const s = Math.max(0, Math.sin(te * (2.2 + rnd(sem, k + 10) * 1.6) + f)) ** 2;
          if (s < 0.02) return false;
          const a = (k / n) * Math.PI * 2 + f * 0.3, r = R * (0.75 + rnd(sem, k + 20) * 0.45);
          const dx = Math.cos(a) * r, dy = Math.sin(a) * r * 0.9;
          o.position.set(c[0] + cy * dx, c[1] + dy, c[2] - sy * dx);
          o.rotation.set(0, camYaw * RAD, 0);
          o.scale.set(0.05 * s, 0.17 * s, 0.03 * s);
        }} />
      );
    }
    case "aneis": {
      const c = de ? de.p : [0, 0.9, 0];
      const R = (de ? Math.max(de.raio, de.alt / 2) : 0.5) * 1.25 + 0.1;
      return (
        <group position={c} scale={R * nasce}>
          {[0, 1, 2].slice(0, forca > 0.7 ? 3 : 2).map((k) => (
            <mesh key={k} geometry={GEO.anel} material={mat} rotation={[Math.PI / 2 + (k - 0.5) * 0.9, te * (0.5 + k * 0.2) + k * 2, 0.3 * k]} scale={1 + k * 0.14} />
          ))}
        </group>
      );
    }
    case "feixe": {
      if (!de || !para) return null;
      const u = easeOut(prog(te, 0, 0.4));
      const fim = [lerp(de.p[0], para.p[0], u), lerp(de.p[1], para.p[1], u), lerp(de.p[2], para.p[2], u)];
      const pulso = 1 + Math.sin(te * 9) * 0.12;
      return (
        <>
          <Instancias geometria={GEO.cilindro} material={mat} n={1} preencher={() => esticar(de.p, fim, (0.035 + forca * 0.04) * pulso)} />
          <Instancias geometria={GEO.cilindro} material={mats.chapado(cor, 0.3)} n={1} preencher={() => esticar(de.p, fim, (0.1 + forca * 0.1) * pulso)} />
        </>
      );
    }
    case "seta": {
      if (!de) return null;
      if (curva) {
        const u = clamp(easeOut(prog(te, 0, 0.5)) * curva.fimTubo, 0.02, curva.fimTubo);
        const p = curva.c.getPoint(u), tg = curva.c.getTangent(u);
        D.copy(tg).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(EIXO_X, D);
        // o cone de GEO tem o centro no meio: avança meia ponta para a base encostar no fim do tubo
        return (
          <>
            <mesh geometry={curva.geo} material={mat} />
            <mesh geometry={GEO.cone} material={mat} position={[p.x + D.x * CABECA_SETA * 0.5, p.y + D.y * CABECA_SETA * 0.5, p.z + D.z * CABECA_SETA * 0.5]} quaternion={q} scale={[CABECA_SETA, 0.2, 0.2]} />
          </>
        );
      }
      // só origem: uma seta que desce do alto e aponta para o objeto, acima de tudo o que estiver em cima dele
      const teto = Math.max(de.topo, tetoDaSeta(cena.objetos, de.o));
      const y = teto + 0.16 + Math.abs(Math.sin(te * 3)) * 0.07 + (1 - easeOut(prog(te, 0, 0.35))) * 0.8;
      return (
        <group position={[de.p[0], y, de.p[2]]} rotation={[0, camYaw * RAD, -Math.PI / 2]} scale={nasce}>
          <mesh geometry={GEO.cone} material={mat} position={[0.1, 0, 0]} scale={[0.2, 0.2, 0.08]} />
          <mesh geometry={GEO.barra} material={mat} position={[-0.17, 0, 0]} scale={[0.36, 0.075, 0.05]} />
        </group>
      );
    }
    default:
      return null;
  }
}

/** Estrelas do palco "espaço": pontos fixos em volta da cena, piscando de leve. Dão paralaxe quando a câmera gira. */
export function Estrelas({ cena, t, mats, tema }) {
  const cor = tema.mono ? tema.tinta : "#ffffff";
  return (
    <Instancias geometria={GEO.faisca} material={mats.chapado(cor)} n={70} preencher={(k, o) => {
      const s = `${cena.i}st`;
      // só atrás e dos lados da maquete (vista pela câmera): estrela perto da lente vira um losango enorme na tela
      const yaw = ((tema.cam?.yaw ?? 0) * Math.PI) / 180, atras = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
      const a = atras + (rnd(s, k) - 0.5) * Math.PI * 1.4, e = (rnd(s, k + 100) - 0.35) * 1.6, r = 4 + rnd(s, k + 200) * 5;
      o.position.set(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 1, Math.sin(a) * Math.cos(e) * r);
      o.scale.setScalar((0.03 + rnd(s, k + 300) * 0.05) * (0.7 + 0.3 * Math.sin(t * (1 + rnd(s, k + 400) * 2) + k)));
    }} />
  );
}
