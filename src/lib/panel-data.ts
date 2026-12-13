import "server-only";
import { connection } from "next/server";
import { ONLINE_WINDOW_MS } from "@/lib/agent";
import { ENGINES, type EngineId } from "@/lib/content";
import { mediaUrl } from "@/lib/media";
import { currentAccount } from "@/lib/session";
import { getModelo } from "@/lib/modelos";
import type { AiStatus, StudioData } from "@/lib/panel-types";
import { AGENT_VERSION, agentState, aiDefault, currentEngine, getVideo, profile, videoState } from "@/lib/store";

export async function panelSession() {
  await connection();
  const eu = await currentAccount();
  return { name: (eu?.nome || profile().name || "").trim().split(/\s+/)[0] || "criador", conta: eu };
}

/** Com o agente parado, `engines` é o que ele informou da última vez. */
export function aiStatus(): AiStatus {
  const state = agentState();
  const online = Boolean(state.last_seen_at) && Date.now() - new Date(state.last_seen_at!).getTime() <= ONLINE_WINDOW_MS;
  return {
    online,
    engine: currentEngine(state),
    engines: state.engines.filter((e): e is EngineId => e in ENGINES),
    ai_default: aiDefault(),
    client: state.client,
    version: state.version,
    outdated: Boolean(state.last_seen_at) && state.version < AGENT_VERSION,
  };
}

/** null se o agente não deu sinal no último minuto. */
export function onlineEngine(): (AiStatus & { online: true }) | null {
  const status = aiStatus();
  return status.online ? { ...status, online: true } : null;
}

export function studioData(videoId: string): StudioData | null {
  const video = getVideo(videoId);
  if (!video) return null;
  const { steps, jobs, failed, skipped, next, pronto, videoPath, posterPath } = videoState(videoId);
  const audioPath = (steps.find((s) => s.skill === "narracao")?.output as { audio_path?: string } | undefined)?.audio_path;
  return {
    video: { id: video.id, topic: video.topic, style: video.style, format: video.format, modelo: getModelo(video.modelo)?.name ?? null, mode: video.mode, autopilot: video.autopilot, voice: video.voice, handle: video.handle, ai: video.ai, created_at: video.created_at },
    steps,
    jobs,
    failed,
    skipped,
    next,
    pronto,
    audio_url: audioPath ? mediaUrl(audioPath) : null,
    video_url: videoPath ? mediaUrl(videoPath) : null,
    poster_url: posterPath ? mediaUrl(posterPath) : null,
  };
}
