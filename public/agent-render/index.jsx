import React, { useMemo } from "react";
import { AbsoluteFill, Composition, Html5Audio, Img, Sequence, interpolate, registerRoot, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { ContactShadows, Edges, Environment, Lightformer, RoundedBox } from "@react-three/drei";

const FPS = 30;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------ direção de arte por família */
const THEMES = {
  linha: {
    bg: "radial-gradient(120% 80% at 50% 30%, #fbfaf6 0%, #ece8dd 100%)", ink: "#121212", accent: "#e8553a",
    material: "paper", edge: "#121212", palette: ["#ffffff", "#f3efe6", "#e8553a"], shadow: 0.35,
  },
  neon: {
    bg: "radial-gradient(110% 70% at 50% 35%, #0d1220 0%, #020306 100%)", ink: "#f2f6ff", accent: "#2ee6ff",
    material: "neon", edge: "#9ff3ff", palette: ["#0b0f18", "#0b0f18", "#0b0f18"], shadow: 0,
  },
  brinquedo: {
    bg: "linear-gradient(180deg, #8fd3ff 0%, #d9f1ff 55%, #fff6e0 100%)", ink: "#13213a", accent: "#ff5d73",
    material: "plastic", palette: ["#ffd166", "#ef476f", "#06d6a0", "#118ab2", "#ff9f1c"], shadow: 0.45, ground: "#9be564",
  },
  pastel: {
    bg: "linear-gradient(180deg, #ffe5ec 0%, #fff1e6 60%, #fde2e4 100%)", ink: "#3b2a3f", accent: "#ff7aa2",
    material: "clay", palette: ["#cdb4db", "#ffc8dd", "#bde0fe", "#a2d2ff", "#ffafcc"], shadow: 0.35, ground: "#ffd6e0",
  },
  vidro: {
    bg: "radial-gradient(100% 70% at 50% 38%, #172238 0%, #04060b 100%)", ink: "#eef4ff", accent: "#8be9fd",
    material: "glass", palette: ["#9ad1ff", "#c7b8ff", "#8be9fd"], shadow: 0.5,
  },
  suico: {
    bg: "#efece4", ink: "#111111", accent: "#e4002b",
    material: "flat", palette: ["#111111", "#e4002b", "#111111"], shadow: 0.2, swiss: true,
  },
};
const STYLE_THEME = {
  Anatomia: "linha", Contorno: "linha", "Linha Única": "linha", Suíço: "suico",
  Linhas: "neon", Malha: "neon",
  "Mundo 3D": "brinquedo", Isométrico: "brinquedo", "Livro Pop-up": "brinquedo",
  Massinha: "pastel", Inflável: "pastel", Feltro: "pastel",
  Cristal: "vidro", Museu: "vidro", Facetado: "vidro", Silhueta: "vidro",
};

function Material({ t, color }) {
  switch (t.material) {
    case "paper": return <meshStandardMaterial color="#ffffff" roughness={0.9} />;
    case "neon": return <meshStandardMaterial color="#05070c" roughness={0.6} />;
    case "clay": return <meshPhysicalMaterial color={color} roughness={0.85} sheen={1} sheenColor="#ffffff" sheenRoughness={0.6} />;
    case "glass": return <meshPhysicalMaterial color={color} roughness={0.08} metalness={0} transmission={0.92} thickness={1.2} ior={1.45} clearcoat={1} />;
    case "flat": return <meshBasicMaterial color={color} />;
    default: return <meshPhysicalMaterial color={color} roughness={0.28} clearcoat={1} clearcoatRoughness={0.12} />;
  }
}

function Outline({ t }) {
  if (t.material === "paper") return <Edges threshold={15} color={t.edge} lineWidth={2.5} />;
  if (t.material === "neon") return <Edges threshold={15} color={t.edge} lineWidth={3} />;
  return null;
}

/* ------------------------------------------------------------ objetos 3D */
const X = 1.35, Y = 2.3, Z = 1.2; // área segura dentro do quadro vertical

function Shape({ el, t, color, s }) {
  const common = { castShadow: true };
  switch (el.kind) {
    case "pillar":
      return <RoundedBox args={[s * 0.6, s * 1.8, s * 0.6]} radius={s * 0.08} smoothness={4} position={[0, s * 0.9 - s / 2, 0]} {...common}><Material t={t} color={color} /><Outline t={t} /></RoundedBox>;
    case "sphere":
      return <mesh {...common}><sphereGeometry args={[s / 2, 48, 48]} /><Material t={t} color={color} /><Outline t={t} /></mesh>;
    case "cylinder":
      return <mesh {...common}><cylinderGeometry args={[s / 2, s / 2, s, 48]} /><Material t={t} color={color} /><Outline t={t} /></mesh>;
    case "pyramid":
      return <mesh rotation={[0, Math.PI / 4, 0]} {...common}><coneGeometry args={[s * 0.65, s, 4]} /><Material t={t} color={color} /><Outline t={t} /></mesh>;
    case "ring":
      return <mesh rotation={[Math.PI / 2.4, 0, 0]} {...common}><torusGeometry args={[s / 2, s * 0.08, 24, 96]} /><Material t={t} color={color} /><Outline t={t} /></mesh>;
    case "plane":
      return <RoundedBox args={[s * 2.4, s * 0.12, s * 2.4]} radius={s * 0.05} smoothness={4} receiveShadow><meshStandardMaterial color={t.ground ?? (t.material === "neon" ? "#0a0e16" : "#ffffff")} roughness={0.9} /><Outline t={t} /></RoundedBox>;
    default:
      return <RoundedBox args={[s, s, s]} radius={s * 0.1} smoothness={4} {...common}><Material t={t} color={color} /><Outline t={t} /></RoundedBox>;
  }
}

const IS_3D = new Set(["box", "pillar", "sphere", "cylinder", "pyramid", "ring", "plane"]);

function Element3D({ el, t, i, frame }) {
  const local = frame - Math.round((el.delay ?? i * 0.12) * FPS);
  const enter = spring({ frame: local, fps: FPS, config: { damping: 11, mass: 0.6, stiffness: 120 } });
  const s = clamp(el.size ?? 0.35, 0.1, 1) * 1.6;
  const color = /^#[0-9a-f]{3,8}$/i.test(el.color ?? "") ? el.color : t.palette[i % t.palette.length];
  const x = clamp(el.x ?? 0, -1, 1) * X, y = clamp(el.y ?? 0, -1, 1) * Y * 0.55, z = clamp(el.z ?? 0, -1, 1) * Z;
  const anim = el.anim ?? "pop";
  const ry = anim === "spin" ? local * 0.03 : Math.sin(local / 40 + i) * 0.15;
  const fy = anim === "float" ? Math.sin(local / 16 + i) * 0.12 : 0;
  const pulse = anim === "pulse" ? 1 + Math.sin(local / 7) * 0.05 : 1;
  const sc = enter * pulse;
  return (
    <group position={[x, y + fy + (1 - enter) * -0.6, z]} rotation={[0, ry, 0]} scale={anim === "grow" ? [1, Math.max(0.001, enter), 1] : [Math.max(0.001, sc), Math.max(0.001, sc), Math.max(0.001, sc)]}>
      <Shape el={el} t={t} color={color} s={s} />
    </group>
  );
}

/* ------------------------------------------------------------ camada 2D por cima (texto, emoji, números) */
function project(el) {
  // posição aproximada na tela a partir de x/y do elemento
  return { left: 540 + clamp(el.x ?? 0, -1, 1) * 330, top: 860 - clamp(el.y ?? 0, -1, 1) * 420 };
}

function emojiUrl(e) {
  const cps = Array.from(e || "✨").map((c) => c.codePointAt(0).toString(16)).filter((c) => c !== "fe0f");
  return `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/${cps.join("-")}.svg`;
}

function Overlay({ el, t, i, frame }) {
  const local = frame - Math.round((el.delay ?? i * 0.12) * FPS);
  const enter = spring({ frame: local, fps: FPS, config: { damping: 12, mass: 0.6 } });
  const p = project(el);
  const base = { position: "absolute", left: p.left, top: p.top, transform: `translate(-50%,-50%) scale(${enter})`, opacity: clamp(local / 5, 0, 1) };
  if (el.kind === "emoji") {
    const s = clamp(el.size ?? 0.35, 0.1, 1) * 520;
    const bob = Math.sin(local / 14 + i) * 14;
    return <Img src={emojiUrl(el.emoji)} style={{ ...base, width: s, height: s, marginTop: bob, filter: `drop-shadow(0 ${s * 0.12}px ${s * 0.1}px rgba(0,0,0,.28))` }} />;
  }
  if (el.kind === "number") {
    const target = parseFloat(String(el.label ?? "0").replace(/[^\d.,-]/g, "").replace(",", ".")) || 0;
    const v = Math.round(target * clamp(local / (FPS * 1.1), 0, 1));
    const suffix = String(el.label ?? "").replace(/^[\d.,\s-]+/, "");
    return (
      <div style={{ ...base, fontFamily: "Inter, Helvetica, Arial, sans-serif", fontWeight: 900, fontSize: 170, letterSpacing: -6, color: t.accent, whiteSpace: "nowrap", textShadow: t.material === "neon" || t.material === "glass" ? `0 0 50px ${t.accent}` : "0 10px 30px rgba(0,0,0,.12)" }}>
        {v.toLocaleString("pt-BR")}<span style={{ fontSize: 80, marginLeft: 12 }}>{suffix}</span>
      </div>
    );
  }
  if (el.kind === "label") {
    const dark = t.material === "neon" || t.material === "glass";
    return (
      <div style={{ ...base, display: "flex", alignItems: "center", gap: 14, whiteSpace: "nowrap" }}>
        <span style={{ width: 18, height: 18, borderRadius: 9, background: t.accent, boxShadow: `0 0 0 8px ${t.accent}33` }} />
        <span style={{ fontFamily: "Inter, Helvetica, Arial, sans-serif", fontWeight: 800, fontSize: 44, color: dark ? "#fff" : t.ink, background: dark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.92)", border: `2px solid ${dark ? "rgba(255,255,255,.25)" : t.ink}`, borderRadius: t.swiss ? 0 : 999, padding: "12px 26px", backdropFilter: "blur(10px)" }}>
          {el.label}
        </span>
      </div>
    );
  }
  if (el.kind === "arrow") {
    const w = clamp(el.size ?? 0.35, 0.1, 1) * 420 * enter;
    return <div style={{ ...base, transform: "translate(-50%,-50%)", width: w, height: 10, background: t.accent, borderRadius: 6 }}><div style={{ position: "absolute", right: -26, top: -17, borderLeft: `34px solid ${t.accent}`, borderTop: "22px solid transparent", borderBottom: "22px solid transparent" }} /></div>;
  }
  return null;
}

/* ------------------------------------------------------------ cena */
function Scene({ scene, t, duration, index }) {
  const frame = useCurrentFrame();
  const p = clamp(frame / Math.max(1, duration), 0, 1);
  const enter = spring({ frame, fps: FPS, config: { damping: 16 } });
  const exit = interpolate(frame, [duration - 8, duration], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const cams = {
    orbit: { a: interpolate(p, [0, 1], [-0.55, 0.55]), h: 2.4, d: 9.5 },
    push: { a: -0.35, h: 2.2, d: interpolate(p, [0, 1], [11, 8]) },
    pan: { a: interpolate(p, [0, 1], [0.4, -0.2]), h: interpolate(p, [0, 1], [3.6, 2]), d: 9.5 },
    static: { a: -0.4, h: 2.6, d: 9.5 },
  };
  const c = cams[scene.camera] ?? cams[["orbit", "push", "pan"][index % 3]];
  const els = (scene.elements ?? []).slice(0, 9);
  const objects = els.filter((e) => IS_3D.has(e.kind));
  const overlays = els.filter((e) => !IS_3D.has(e.kind));
  const dark = t.material === "neon" || t.material === "glass";

  const words = String(scene.headline ?? "").split(/\s+/).filter(Boolean);
  return (
    <AbsoluteFill style={{ opacity: Math.min(enter * 1.4, 1) * exit }}>
      <ThreeCanvas width={1080} height={1920} camera={{ fov: 32, position: [Math.sin(c.a) * c.d, c.h, Math.cos(c.a) * c.d] }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}>
        <CameraRig c={c} />
        <ambientLight intensity={dark ? 0.25 : 0.6} />
        <directionalLight position={[4, 8, 6]} intensity={dark ? 0.8 : 1.6} />
        <Environment frames={1} resolution={256}>
          <Lightformer intensity={3} position={[0, 6, 2]} scale={[10, 3, 1]} color="#ffffff" />
          <Lightformer intensity={dark ? 3 : 1.5} position={[-6, 1, 1]} scale={[2, 8, 1]} color={dark ? t.accent : "#fff6ea"} />
          <Lightformer intensity={1.5} position={[6, 0, 1]} scale={[2, 8, 1]} color="#ffffff" />
        </Environment>
        <group position={[0, -0.25, 0]} scale={0.9 + enter * 0.1}>
          {objects.map((el, i) => <Element3D key={i} el={el} t={t} i={i} frame={frame} />)}
        </group>
        {t.shadow > 0 && <ContactShadows position={[0, -1.15, 0]} opacity={t.shadow} scale={9} blur={2.4} far={3} resolution={512} color="#000000" />}
      </ThreeCanvas>
      {overlays.map((el, i) => <Overlay key={i} el={el} t={t} i={i + objects.length} frame={frame} />)}
      {words.length > 0 && (
        <div style={{ position: "absolute", top: 230, left: 80, right: 80, textAlign: "center", fontFamily: "Inter, Helvetica, Arial, sans-serif", fontWeight: 900, fontSize: words.join(" ").length > 22 ? 84 : 104, lineHeight: 1.02, letterSpacing: -3, color: dark ? "#fff" : t.ink }}>
          {words.map((w, i) => {
            const k = spring({ frame: frame - 4 - i * 3, fps: FPS, config: { damping: 14 } });
            const last = i === words.length - 1;
            return (
              <span key={i} style={{ display: "inline-block", margin: "0 12px", transform: `translateY(${(1 - k) * 60}px)`, opacity: k, color: last ? t.accent : undefined, textShadow: dark ? `0 0 34px ${last ? t.accent : "rgba(255,255,255,.35)"}` : undefined }}>
                {w}
              </span>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
}

function CameraRig({ c }) {
  // o Remotion desenha quadro a quadro: posiciona a câmera de novo em cada um
  const { camera } = useThree();
  camera.position.set(Math.sin(c.a) * c.d, c.h, Math.cos(c.a) * c.d);
  camera.lookAt(0, -0.2, 0);
  camera.updateProjectionMatrix();
  return null;
}


/* ------------------------------------------------------------ formatos 2D (sem WebGL: renderizam rápido) */
const SANS = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const firstOf = (scene, kind) => (scene.elements ?? []).find((e) => e.kind === kind);

/** Edit / motion: a fala bate na tela em palavras gigantes; o fundo troca de cor a cada corte. */
/** Cor clara? (luminância relativa aproximada de um #rrggbb) */
function isLight(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

function EditScene({ scene, t, index, words, from }) {
  const frame = useCurrentFrame();
  const now = (from + frame) / FPS;
  const fields = [t.accent, t.ink === "#121212" || t.ink === "#111111" ? "#111111" : "#0b0b0c", "#f4f4f5", t.palette[1] ?? t.accent];
  const bg = fields[index % fields.length];
  const fg = isLight(bg) || bg === t.accent ? "#0b0b0c" : "#f4f4f5";
  const wipe = spring({ frame, fps: FPS, config: { damping: 18, stiffness: 160 } });
  let said = (words ?? []).filter((w) => w.start <= now && w.start >= scene.start - 0.05).slice(-4);
  // antes da primeira palavra da cena (ou numa pausa), mostra a manchete para a tela nunca ficar vazia
  if (!said.length) said = String(scene.headline ?? "").split(/\s+/).filter(Boolean).slice(0, 4).map((text) => ({ text, start: from / FPS }));
  // cabe em 920px: fonte pesada em caixa alta ocupa ~0,66 da altura por letra
  const fit = (text, base) => Math.min(base, Math.floor(920 / Math.max(1, text.length * 0.66)));
  const emoji = firstOf(scene, "emoji");
  const num = firstOf(scene, "number");
  return (
    <AbsoluteFill style={{ background: bg, clipPath: `inset(0 ${(1 - wipe) * 100}% 0 0)` }}>
      <div style={{ position: "absolute", left: 80, right: 80, top: 420, fontFamily: SANS, fontWeight: 900, color: fg, letterSpacing: -6, lineHeight: 0.92 }}>
        {said.map((w, i) => {
          const k = spring({ frame: Math.round((now - w.start) * FPS), fps: FPS, config: { damping: 10, stiffness: 220, mass: 0.5 } });
          const last = i === said.length - 1;
          return (
            <div key={`${w.start}-${i}`} style={{ fontSize: fit(w.text.replace(/[.,!?;:]+$/, ""), last ? 190 : 150), whiteSpace: "nowrap", opacity: last ? 1 : 0.5, transform: `scale(${1.5 - k * 0.5}) rotate(${(1 - k) * (i % 2 ? 4 : -4)}deg)`, transformOrigin: "left center" }}>
              {w.text.replace(/[.,!?;:]+$/, "").toUpperCase()}
            </div>
          );
        })}
      </div>
      {num && (
        <div style={{ position: "absolute", left: 80, bottom: 320, fontFamily: SANS, fontWeight: 900, fontSize: fit(String(num.label ?? ""), 260), whiteSpace: "nowrap", letterSpacing: -12, color: fg }}>{num.label}</div>
      )}
      {emoji && <Img src={emojiUrl(emoji.emoji)} style={{ position: "absolute", right: 90, bottom: 300, width: 300, height: 300, transform: `scale(${spring({ frame: frame - 6, fps: FPS, config: { damping: 9 } })}) rotate(${Math.sin(frame / 10) * 6}deg)` }} />}
    </AbsoluteFill>
  );
}

/** Historinha: cada cena é uma página de livro que vira; personagens em emoji sobre papel. */
function StoryScene({ scene, t, duration }) {
  const frame = useCurrentFrame();
  const turn = spring({ frame, fps: FPS, config: { damping: 20, stiffness: 90 } });
  const out = interpolate(frame, [duration - 10, duration], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const emojis = (scene.elements ?? []).filter((e) => e.kind === "emoji").slice(0, 3);
  const text = String(scene.headline ?? "");
  return (
    <AbsoluteFill style={{ perspective: 2400 }}>
      <AbsoluteFill style={{ background: "#f6efe2", transformOrigin: "left center", transform: `rotateY(${(1 - turn) * -80 + out * 80}deg)`, opacity: 1 - out * 0.6, boxShadow: "inset 40px 0 60px -40px rgba(80,50,20,.35)" }}>
        <div style={{ position: "absolute", inset: 60, border: "6px solid #e3d5bd", borderRadius: 30 }} />
        {emojis.map((e, i) => {
          const k = spring({ frame: frame - 8 - i * 8, fps: FPS, config: { damping: 11 } });
          const size = clamp(e.size ?? 0.5, 0.2, 1) * 560;
          const left = 540 + clamp(e.x ?? (i - 1) * 0.5, -1, 1) * 300;
          const top = 820 - clamp(e.y ?? 0, -1, 1) * 260 + Math.sin((frame + i * 20) / 18) * 16;
          return <Img key={i} src={emojiUrl(e.emoji)} style={{ position: "absolute", left, top, width: size, height: size, transform: `translate(-50%,-50%) scale(${k})`, filter: "drop-shadow(0 30px 20px rgba(90,60,30,.25))" }} />;
        })}
        <div style={{ position: "absolute", left: 120, right: 120, bottom: 300, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: text.length > 40 ? 64 : 78, lineHeight: 1.18, color: "#3a2a1c", textAlign: "center", opacity: clamp((frame - 10) / 12, 0, 1) }}>
          {text}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

/** Top lista: número gigante, nome do item e um emoji. */
function ListScene({ scene, t, index }) {
  const frame = useCurrentFrame();
  const num = firstOf(scene, "number");
  const emoji = firstOf(scene, "emoji");
  const n = num ? String(num.label ?? "").replace(/[^\d]/g, "") : "";
  const k = spring({ frame, fps: FPS, config: { damping: 12, stiffness: 140 } });
  const k2 = spring({ frame: frame - 8, fps: FPS, config: { damping: 14 } });
  const dark = index % 2 === 0;
  const bg = dark ? "#0b0b0c" : t.accent;
  const fg = dark ? "#f4f4f5" : "#0b0b0c";
  return (
    <AbsoluteFill style={{ background: bg }}>
      {n && (
        <div style={{ position: "absolute", left: 40, top: 160, fontFamily: SANS, fontWeight: 900, fontSize: 900, lineHeight: 0.8, letterSpacing: -50, color: dark ? t.accent : "#0b0b0c", transform: `translateY(${(1 - k) * 300}px)`, opacity: k }}>
          {n}
        </div>
      )}
      {emoji && <Img src={emojiUrl(emoji.emoji)} style={{ position: "absolute", right: 80, top: n ? 380 : 520, width: n ? 380 : 520, height: n ? 380 : 520, transform: `scale(${k2}) rotate(${Math.sin(frame / 14) * 5}deg)` }} />}
      <div style={{ position: "absolute", left: 80, right: 80, top: n ? 1000 : 300, fontFamily: SANS, fontWeight: 900, fontSize: 112, lineHeight: 0.95, letterSpacing: -4, color: fg, transform: `translateY(${(1 - k2) * 80}px)`, opacity: k2 }}>
        {scene.headline}
      </div>
    </AbsoluteFill>
  );
}

/* ------------------------------------------------------------ legenda estilo reels */
function Captions({ words, t }) {
  const frame = useCurrentFrame();
  const now = frame / FPS;
  const groups = useMemo(() => {
    const out = [];
    for (let i = 0; i < (words?.length ?? 0); i += 3) out.push(words.slice(i, i + 3));
    return out;
  }, [words]);
  const g = groups.find((gr) => now >= gr[0].start - 0.05 && now <= gr[gr.length - 1].end + 0.2);
  if (!g) return null;
  const current = words.filter((x) => x.start <= now).pop();
  const pop = spring({ frame: frame - Math.round(g[0].start * FPS), fps: FPS, config: { damping: 12 } });
  return (
    <div style={{ position: "absolute", bottom: 360, left: 50, right: 50, textAlign: "center", transform: `scale(${0.9 + pop * 0.1})` }}>
      {g.map((w, i) => {
        const on = current === w;
        return (
          <span key={i} style={{
            display: "inline-block", margin: "6px 8px", padding: "4px 18px", borderRadius: 18,
            fontFamily: "Inter, Helvetica, Arial, sans-serif", fontWeight: 900, fontSize: 88, letterSpacing: -2, lineHeight: 1.1,
            color: on ? "#ffffff" : "#ffffff", background: on ? t.accent : "transparent",
            WebkitTextStroke: on ? "0" : "10px #000", paintOrder: "stroke fill",
            textShadow: "0 8px 0 rgba(0,0,0,.35)", transform: on ? "rotate(-2deg) scale(1.06)" : "none",
          }}>
            {w.text.replace(/[.,!?;:]+$/, "").toUpperCase()}
          </span>
        );
      })}
    </div>
  );
}

function Video({ style, format = "explicativo", scenes, words, audio, durationInFrames }) {
  const t = THEMES[STYLE_THEME[style] ?? "brinquedo"];
  const frame = useCurrentFrame();
  const list = (scenes ?? []).filter((s) => s && s.end > s.start);
  const flat = format === "edit" || format === "historinha" || format === "lista";
  return (
    <AbsoluteFill style={{ background: flat ? "#0b0b0c" : t.bg, overflow: "hidden" }}>
      {!flat && t.swiss && <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(0,0,0,.07) 2px, transparent 2px), linear-gradient(90deg, rgba(0,0,0,.07) 2px, transparent 2px)", backgroundSize: "120px 120px" }} />}
      {list.map((s, i) => {
        const from = Math.round(s.start * FPS);
        const to = i < list.length - 1 ? Math.round(list[i + 1].start * FPS) : durationInFrames;
        const d = Math.max(1, to - from);
        return (
          <Sequence key={i} from={from} durationInFrames={d} layout="none">
            {format === "edit" ? <EditScene scene={s} t={t} index={i} words={words} from={from} />
              : format === "historinha" ? <StoryScene scene={s} t={t} duration={d} />
              : format === "lista" ? <ListScene scene={s} t={t} index={i} />
              : <Scene scene={s} t={t} duration={d} index={i} />}
          </Sequence>
        );
      })}
      {format !== "edit" && format !== "historinha" && <Captions words={words} t={t} />}
      {/* barra de progresso fina, prende a atenção até o fim */}
      <div style={{ position: "absolute", top: 0, left: 0, height: 10, width: `${(frame / durationInFrames) * 100}%`, background: t.accent }} />
      {/* vinheta e granulado leve */}
      {!flat && <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.22) 100%)", pointerEvents: "none" }} />}
      {audio && <Html5Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
}

function Root() {
  return (
    <Composition id="Viral3D" component={Video} fps={FPS} width={1080} height={1920} durationInFrames={300}
      defaultProps={{ style: "Isométrico", format: "explicativo", scenes: [], words: [], audio: null, durationInFrames: 300 }}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.max(30, props.durationInFrames) })} />
  );
}
registerRoot(Root);
