import { ENV } from "../../../shared/constants/env";
import {
  MobileAudioUnlocker,
  sanitizeSpeechForVoice,
} from "../../conversation/services/speechSynthesisService";

export const BILINGUAL_MENTOR_VOICE = "en-US-AndrewMultilingualNeural";

export function splitConversationalSentences(raw: string): string[] {
  const cleaned = sanitizeSpeechForVoice(raw);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return parts.length > 0 ? parts : [cleaned];
}

function buildBackendStreamUrl(sentence: string, voice = BILINGUAL_MENTOR_VOICE): string {
  return `${ENV.apiUrl}/tts/stream?text=${encodeURIComponent(sentence)}&voice=${encodeURIComponent(
    voice,
  )}&rate=%2B2%25&volume=%2B100%25`;
}

async function fetchEdgeWorkerAudio(sentence: string, signal: AbortSignal): Promise<Blob | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/edge-tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sentence }),
      signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("audio") && !contentType.includes("octet-stream")) {
      return null;
    }
    const blob = await res.blob();
    return blob && blob.size > 0 && !signal.aborted ? blob : null;
  } catch {
    return null;
  }
}

async function prefetchSentenceBlob(
  sentence: string,
  signal: AbortSignal,
): Promise<Blob | null> {
  try {
    // Tier 1: Gemini 2.5 Flash TTS (Charon) — true intra-sentential EN+ES code-switching
    const charonRes = await fetch(`${ENV.apiUrl}/tts/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sentence, voice: "Charon", provider: "gemini" }),
      signal,
    }).catch(() => null);
    if (charonRes && charonRes.ok) {
      const charonBlob = await charonRes.blob();
      if (charonBlob && charonBlob.size > 44 && !signal.aborted) {
        return charonBlob;
      }
    }

    // Tier 2: Pure-Go Neural Male Bilingual stream fallback
    const res = await fetch(buildBackendStreamUrl(sentence), { signal });
    if (res.ok) {
      const blob = await res.blob();
      if (blob && blob.size > 0 && !signal.aborted) {
        return blob;
      }
    }

    // Tier 3: Edge Workers AI fallback only if Go TTS is unreachable
    const edgeBlob = await fetchEdgeWorkerAudio(sentence, signal);
    if (edgeBlob && !signal.aborted) {
      return edgeBlob;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Tier-3 HTTP fallback speech pipeline:
 * - Strictly single active audio playback (Web Audio bypass on iOS Safari + HTMLAudioElement fallback)
 * - Parallel sentence prefetch across Gemini Charon TTS, Go Neural Male, and Edge Worker Aura-2
 */
export class BilingualVoicePipeline {
  private static abortCtrl: AbortController | null = null;
  private static activeUrls = new Set<string>();
  private static currentAudio: HTMLAudioElement | null = null;

  public static stop(): void {
    if (this.abortCtrl) {
      this.abortCtrl.abort();
      this.abortCtrl = null;
    }
    MobileAudioUnlocker.stopSourceNode();
    if (this.currentAudio) {
      try {
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
        this.currentAudio.pause();
        this.currentAudio.removeAttribute("src");
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    for (const url of Array.from(this.activeUrls)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    this.activeUrls.clear();
  }

  public static async speakFluid(
    text: string,
    onSentenceStart?: (sentence: string) => void,
  ): Promise<void> {
    MobileAudioUnlocker.unlock();
    this.stop();
    const sentences = splitConversationalSentences(text);
    if (sentences.length === 0) return;

    const ctrl = new AbortController();
    this.abortCtrl = ctrl;

    const prefetches = sentences.map((s) => prefetchSentenceBlob(s, ctrl.signal));

    for (let i = 0; i < sentences.length; i++) {
      if (ctrl.signal.aborted) break;
      const sentence = sentences[i]!;
      onSentenceStart?.(sentence);
      const blob = await prefetches[i];
      if (ctrl.signal.aborted || !blob) break;

      await this.playBlob(blob, ctrl.signal);
    }
  }

  private static async playBlob(blob: Blob, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return false;

    const playedViaWebAudio = await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      void MobileAudioUnlocker.playNeuralBuffer(
        blob,
        {},
        () => !signal.aborted,
        undefined,
        () => done(true),
      )
        .then((started) => {
          if (!started) done(false);
        })
        .catch(() => done(false));
    });
    if (playedViaWebAudio || signal.aborted) {
      return playedViaWebAudio;
    }

    const blobUrl = URL.createObjectURL(blob);
    this.activeUrls.add(blobUrl);
    try {
      return await this.playBlobUrl(blobUrl, signal);
    } finally {
      this.activeUrls.delete(blobUrl);
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {
        // ignore
      }
    }
  }

  private static playBlobUrl(blobUrl: string, signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve(false);
        return;
      }
      const audio = new Audio(blobUrl);
      this.currentAudio = audio;
      const done = (ok: boolean) => {
        audio.onended = null;
        audio.onerror = null;
        if (this.currentAudio === audio) this.currentAudio = null;
        resolve(ok);
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      void audio.play().catch(() => done(false));
    });
  }
}
