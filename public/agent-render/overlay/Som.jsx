// Trilha e efeitos sonoros: a trilha toca em laço por baixo da fala (abaixa quando alguém fala e sobe nas
// pausas) e os efeitos marcam o que a imagem faz (a troca de cena, um objeto entrando, o número, a etiqueta).
// Tudo calculado a partir do grafo e das palavras: nada aqui depende do quadro anterior.
import React, { useMemo } from "react";
import { Html5Audio, Sequence, staticFile } from "remotion";

const FPS = 30;
const TRILHA = { pausa: 0.17, fala: 0.075, rampa: 0.3, entra: 0.6, sai: 1.2 };
const MIN_ENTRE = 0.26; // dois efeitos mais perto que isso viram um borrão de som

/** Trechos de fala (início e fim, com folga), já unidos quando as palavras estão coladas. */
export function trechosDeFala(words) {
  const out = [];
  for (const w of Array.isArray(words) ? words : []) {
    const a = w.start - 0.12, b = (Number.isFinite(w.end) ? w.end : w.start + 0.3) + 0.2;
    const ult = out[out.length - 1];
    if (ult && a <= ult[1] + 0.25) ult[1] = Math.max(ult[1], b);
    else out.push([a, b]);
  }
  return out;
}

/** Volume da trilha no instante t: rampa entre "fala" e "pausa" pela distância até o trecho de fala mais perto. */
export function volumeDaTrilha(t, trechos, duracao) {
  let d = Infinity;
  for (const [a, b] of trechos) {
    if (t >= a && t <= b) { d = 0; break; }
    d = Math.min(d, t < a ? a - t : t - b);
  }
  const k = Math.min(1, d / TRILHA.rampa);
  const v = TRILHA.fala + (TRILHA.pausa - TRILHA.fala) * k;
  const entra = Math.min(1, t / TRILHA.entra);
  const sai = Math.min(1, Math.max(0, (duracao - t) / TRILHA.sai));
  return v * entra * sai;
}

/**
 * Onde tocam os efeitos: { t (s do vídeo), id, vol }. A troca de cena tem prioridade; o resto entra só se não
 * ficar colado em outro efeito. Objetos que já estão na cena quando ela abre não fazem som (o da troca basta).
 */
export function agendaDeEfeitos(cenas, duracao) {
  const lista = [];
  const add = (t, id, vol, prioridade = 0) => { if (t > 0.05 && t < duracao - 0.15) lista.push({ t, id, vol, prioridade }); };
  (cenas ?? []).forEach((c, i) => {
    const ini = Number(c.start) || 0;
    const anterior = cenas[i - 1];
    if (anterior) {
      const tr = anterior.transition;
      if (tr === "subir" || tr === "descer" || tr === "zoom") add(ini - 0.75, "subida", 0.32, 2);
      else if (tr === "deslizar" || tr === "girar" || tr === "cortina") add(ini - 0.3, "whoosh", 0.38, 2);
      else add(ini - 0.1, "whoosh", 0.26, 2);
    }
    for (const o of Array.isArray(c.objects) ? c.objects : []) {
      if (o.kind === "ponto" || o.enter === "nenhuma" || !(Number(o.at) > 0.15)) continue;
      if (o.enter === "cair") add(ini + o.at + 0.3, "baque", 0.42);
      else add(ini + o.at, "pop", 0.26);
    }
    if (String(c.stat?.value ?? "").trim()) add(ini + (Number(c.stat.at) || 0), "ding", 0.28, 1);
    for (const e of Array.isArray(c.callouts) ? c.callouts : []) add(ini + (Number(e.at) || 0), "tique", 0.3);
  });
  // prioridade primeiro; depois só entra o que não encosta em nada já escolhido
  const escolhidos = [];
  for (const ev of [...lista].sort((a, b) => b.prioridade - a.prioridade || a.t - b.t)) {
    if (escolhidos.some((x) => Math.abs(x.t - ev.t) < MIN_ENTRE)) continue;
    escolhidos.push(ev);
  }
  return escolhidos.sort((a, b) => a.t - b.t);
}

export function Som({ sons, graph, words, duracao }) {
  const trechos = useMemo(() => trechosDeFala(words), [words]);
  const agenda = useMemo(() => agendaDeEfeitos(graph?.scenes, duracao), [graph, duracao]);
  if (!sons) return null;
  const sfx = sons.sfx ?? {};
  return (
    <>
      {sons.trilha ? <Html5Audio src={staticFile(sons.trilha)} loop volume={(f) => volumeDaTrilha(f / FPS, trechos, duracao)} /> : null}
      {agenda.map((ev, i) => (sfx[ev.id] ? (
        <Sequence key={i} from={Math.max(0, Math.round(ev.t * FPS))} durationInFrames={Math.round(1.6 * FPS)} layout="none">
          <Html5Audio src={staticFile(sfx[ev.id])} volume={ev.vol} />
        </Sequence>
      ) : null))}
    </>
  );
}
