// Materiais por estilo. Criados uma vez por tela (canvas) e compartilhados por todos os objetos:
// a cor de cada peça vem dos vértices, então um material serve para a maquete inteira.
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { TELA } from "./mundo.js";

/** Matcap de metal polido, pintado num canvas: dá o brilho de bronze sem mapa de ambiente nem luz. */
function matcapMetal() {
  const n = 256;
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d");
  g.fillStyle = "#1a1612";
  g.fillRect(0, 0, n, n);
  const grad = (x, y, r, paradas) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    paradas.forEach(([p, c]) => gr.addColorStop(p, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  };
  grad(n * 0.5, n * 0.5, n * 0.5, [[0, "#8c8c8c"], [0.55, "#6a6a6a"], [0.86, "#2c2c2c"], [1, "#0c0c0c"]]);
  g.globalCompositeOperation = "lighter";
  grad(n * 0.34, n * 0.26, n * 0.42, [[0, "rgba(255,244,220,.95)"], [0.25, "rgba(255,230,190,.5)"], [1, "rgba(0,0,0,0)"]]);
  grad(n * 0.78, n * 0.8, n * 0.3, [[0, "rgba(255,210,150,.35)"], [1, "rgba(0,0,0,0)"]]);
  // filete de luz na borda de cima, como um foco de galeria
  grad(n * 0.5, n * 0.02, n * 0.36, [[0, "rgba(255,255,255,.55)"], [1, "rgba(0,0,0,0)"]]);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VIDRO_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vCor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  vCor = color;
  gl_Position = projectionMatrix * mv;
}`;
const VIDRO_FRAG = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vCor;
void main() {
  vec3 n = normalize(vN);
  float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.4);
  float topo = smoothstep(0.2, 1.0, n.y) * 0.22;
  vec3 cor = mix(vCor * 0.42, vec3(1.0), clamp(f * 0.9 + topo * 0.5, 0.0, 1.0));
  float a = clamp(0.2 + f * 0.8 + topo, 0.0, 1.0);
  gl_FragColor = vec4(cor, a);
  #include <colorspace_fragment>
}`;

const CASCO_VERT = /* glsl */ `
uniform float espessura; uniform vec2 tela;
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  clip.xy += n.xy * (espessura * 2.0) / tela * clip.w;
  gl_Position = clip;
}`;
const CASCO_FRAG = /* glsl */ `
uniform vec3 cor;
void main() {
  gl_FragColor = vec4(cor, 1.0);
  #include <colorspace_fragment>
}`;

export function criarMateriais(tema) {
  const m = tema.mat;
  const comTraco = !!tema.contorno;
  // com traço por cima, o preenchimento recua um nada para não brigar com as linhas
  const recuo = comTraco ? { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5 } : {};
  let base;
  switch (m.tipo) {
    case "padrao":
      base = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: m.rugosidade ?? 0.9, metalness: 0, ...recuo });
      break;
    case "phong":
      base = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: m.brilho ?? 60, specular: new THREE.Color(m.especular ?? "#ffffff").multiplyScalar(0.55), ...recuo });
      break;
    case "matcap":
      base = new THREE.MeshMatcapMaterial({ vertexColors: true, matcap: matcapMetal() });
      break;
    case "vidro":
      base = new THREE.ShaderMaterial({ vertexShader: VIDRO_VERT, fragmentShader: VIDRO_FRAG, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      break;
    case "arame":
      base = new THREE.MeshBasicMaterial({ color: tema.neutro, transparent: true, opacity: 0.74, ...recuo });
      break;
    case "basico":
    case "fundo":
      base = new THREE.MeshBasicMaterial({ vertexColors: true, ...recuo });
      break;
    default:
      base = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: !!m.plano, ...recuo });
  }
  const iluminado = !!tema.luz;
  const luz = new THREE.MeshBasicMaterial({ vertexColors: true, ...recuo });
  const vidro = iluminado
    ? new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.6, shininess: 90, depthWrite: false })
    : new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: m.tipo === "vidro" ? 0.22 : 0.3, depthWrite: false });

  const cascos = new Map();
  const linhas = new Map();
  return {
    base, luz, vidro,
    sombra: iluminado ? new THREE.ShadowMaterial({ opacity: 0.2 * (tema.luz.sombra?.forca ?? 1), color: new THREE.Color(tema.tinta) }) : null,
    /** Material do contorno de silhueta numa cor. */
    casco(cor, espessura = tema.contorno?.casco ?? 2) {
      const chave = `${cor}|${espessura}`;
      if (!cascos.has(chave)) {
        cascos.set(chave, new THREE.ShaderMaterial({
          vertexShader: CASCO_VERT, fragmentShader: CASCO_FRAG, side: THREE.BackSide,
          uniforms: { cor: { value: new THREE.Color(cor) }, espessura: { value: espessura }, tela: { value: new THREE.Vector2(TELA.w, TELA.h) } },
        }));
      }
      return cascos.get(chave);
    },
    /** Material de linha grossa (em px de tela) numa cor. */
    linha(cor, largura = tema.contorno?.vincos ?? 2, extra = {}) {
      const chave = `${cor}|${largura}|${JSON.stringify(extra)}`;
      if (!linhas.has(chave)) {
        const mat = new LineMaterial({ color: new THREE.Color(cor).getHex(), linewidth: largura, worldUnits: false, ...extra });
        mat.resolution.set(TELA.w, TELA.h);
        linhas.set(chave, mat);
      }
      return linhas.get(chave);
    },
    /** Cor chapada sem luz (efeitos, setas, brilhos). */
    chapado: (() => {
      const cache = new Map();
      return (cor, opacidade = 1) => {
        const chave = `${cor}|${opacidade}`;
        if (!cache.has(chave)) cache.set(chave, new THREE.MeshBasicMaterial({ color: cor, transparent: opacidade < 1, opacity: opacidade, depthWrite: opacidade >= 1 }));
        return cache.get(chave);
      };
    })(),
  };
}
