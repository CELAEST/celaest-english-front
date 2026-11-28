import { isMobileDevice } from "../../conversation/services/audioCaptureService";
import { acquireOptimalMicStream } from "../../conversation/services/audioHardwareSelector";
import { attachPcmMicCapture, PcmCaptureHandle } from "./pcmWorkletCapture";

const INPUT_TARGET_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const PLAYBACK_ECHO_TAIL_MS = 220;
const BARGE_IN_RMS_THRESHOLD = 0.075;
const BARGE_IN_CONSECUTIVE_FRAMES = 4;
const SOFT_PREAMP_RMS_THRESHOLD = 0.0045;
const SOFT_PREAMP_GAIN = 2.0;
const DEAD_DRIVER_TIMEOUT_MS = 4000;

export function computePerceptualMicLevel(rms: number): number {
  if (rms <= 0.003) return 0;
  return Math.min(1, Math.pow((rms - 0.003) * 14, 0.72));
}

export function downsampleFloat32ToInt16Pcm(
  input: Float32Array,
  inputRate: number,
  targetRate: number,
  preampGain = 1,
): Uint8Array {
  const shapeSample = (raw: number): number => {
    const shaped = preampGain !== 1 ? Math.tanh(raw * preampGain) : raw;
    return Math.max(-1, Math.min(1, shaped));
  };

  if (inputRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = shapeSample(input[i]!);
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return new Uint8Array(out.buffer);
  }
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outLength);
  const lastIdx = input.length - 1;
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx0 = Math.min(lastIdx, Math.floor(pos));
    const idx1 = Math.min(lastIdx, idx0 + 1);
    const frac = pos - idx0;
    const interpolated = input[idx0]! * (1 - frac) + input[idx1]! * frac;
    const s = shapeSample(interpolated);
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return new Uint8Array(out.buffer);
}

/**
 * Full-duplex Web Audio PCM engine for Gemini Live native audio-to-audio calls:
 * - Captures continuous 16 kHz Int16 LE PCM mic frames off-thread via AudioWorkletNode
 * - Suppresses speaker-bleed echo during playback (+350ms tail) while preserving loud barge-in
 * - Applies soft voice preamp for quiet laptop mics and detects silent zero-only hardware drivers
 */
export class PcmAudioEngine {
  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micCapture: PcmCaptureHandle | null = null;
  private muteCheckTimer: ReturnType<typeof setTimeout> | null = null;

  private playbackAnalyser: AnalyserNode | null = null;
  private mobileGainNode: GainNode | null = null;
  private mobileCompressorNode: DynamicsCompressorNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private pendingEnqueues = 0;
  private turnEnded = false;
  private onDrained: (() => void) | null = null;
  private nextPlayTime = 0;

  private playbackEchoTailUntil = 0;
  private bargeInHotFrames = 0;
  private nonZeroFrameSeen = false;
  private captureStartedAt = 0;
  private deadDriverReported = false;
  private silentUnlockDone = false;
  private playbackGeneration = 0;

  public setOnDrained(cb: (() => void) | null): void {
    this.onDrained = cb;
  }

  private static isSuspendedOrInterrupted(ctx: AudioContext | null | undefined): boolean {
    if (!ctx) return false;
    const state = ctx.state as string;
    return state === "suspended" || state === "interrupted";
  }

  public unlockPlayback(): void {
    if (typeof window === "undefined") return;
    if (typeof navigator !== "undefined" && "audioSession" in navigator) {
      try {
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session && session.type !== "play-and-record") {
          session.type = "play-and-record";
        }
      } catch {
        // ignore unsupported audioSession write
      }
    }
    const w = window as unknown as { AudioContext?: unknown; webkitAudioContext?: unknown };
    if (typeof w.AudioContext !== "function" && typeof w.webkitAudioContext !== "function") {
      return;
    }
    try {
      const ctx = this.initContextNodesSync();
      if (!ctx) return;
      if (PcmAudioEngine.isSuspendedOrInterrupted(ctx)) {
        void ctx.resume().catch(() => {});
      }
      if (!this.silentUnlockDone && typeof ctx.createBuffer === "function") {
        const silentBuf = ctx.createBuffer(1, 1, 22050);
        const silentSrc = ctx.createBufferSource();
        silentSrc.buffer = silentBuf;
        silentSrc.connect(ctx.destination);
        silentSrc.start(0);
        this.silentUnlockDone = true;
      }
    } catch {
      // ignore synchronous unlock errors in non-browser/test environments
    }
  }

  public resumeIfInterrupted(): void {
    if (PcmAudioEngine.isSuspendedOrInterrupted(this.audioCtx)) {
      void this.audioCtx!.resume().catch(() => {});
    }
  }

  public stopMicCaptureOnly(): void {
    this.stopMicOnly();
  }

  public get hasPendingOrPlaying(): boolean {
    return this.activeSources.size > 0 || this.pendingEnqueues > 0;
  }

  public get isCapturingMic(): boolean {
    return this.micStream !== null;
  }

  public markTurnComplete(): void {
    if (this.activeSources.size === 0 && this.pendingEnqueues === 0) {
      this.turnEnded = false;
      this.onDrained?.();
      return;
    }
    this.turnEnded = true;
  }

  private initContextNodesSync(): AudioContext | null {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (typeof Ctx !== "function") return null;

    if (!this.audioCtx || this.audioCtx.state === "closed") {
      this.audioCtx = new Ctx();
      this.silentUnlockDone = false;
      this.audioCtx.onstatechange = () => {
        if (
          PcmAudioEngine.isSuspendedOrInterrupted(this.audioCtx) &&
          (this.micStream !== null || this.activeSources.size > 0)
        ) {
          void this.audioCtx!.resume().catch(() => {});
        }
      };

      this.playbackAnalyser = this.audioCtx.createAnalyser();
      this.playbackAnalyser.fftSize = 128;
      this.playbackAnalyser.smoothingTimeConstant = 0.45;

      let outputTail: AudioNode = this.playbackAnalyser;
      if (isMobileDevice() && typeof this.audioCtx.createGain === "function") {
        const mobileGain = this.audioCtx.createGain();
        mobileGain.gain.value = 1.7;
        this.mobileGainNode = mobileGain;
        outputTail.connect(mobileGain);
        outputTail = mobileGain;

        if (typeof this.audioCtx.createDynamicsCompressor === "function") {
          const compressor = this.audioCtx.createDynamicsCompressor();
          compressor.threshold.value = -12;
          compressor.knee.value = 30;
          compressor.ratio.value = 4;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.25;
          this.mobileCompressorNode = compressor;
          outputTail.connect(compressor);
          outputTail = compressor;
        }
      }
      outputTail.connect(this.audioCtx.destination);
      this.freqBins = new Uint8Array(new ArrayBuffer(this.playbackAnalyser.frequencyBinCount));
    }
    return this.audioCtx;
  }

  private async ensureContext(): Promise<AudioContext> {
    const ctx = this.initContextNodesSync();
    if (!ctx) {
      throw new Error("AudioContext unavailable");
    }
    if (PcmAudioEngine.isSuspendedOrInterrupted(ctx)) {
      await ctx.resume().catch(() => {});
    }
    return ctx;
  }

  public processMicFrame(
    samples: Float32Array,
    inputSampleRate: number,
    onPcm16Chunk: (bytes: Uint8Array) => void,
    onMicLevel: (level: number) => void,
    onMicMuted?: () => void,
    nowMs = Date.now(),
  ): void {
    if (!samples || samples.length === 0) return;

    let sumSq = 0;
    let maxAbs = 0;
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i]!;
      const av = v < 0 ? -v : v;
      if (av > maxAbs) maxAbs = av;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / samples.length);

    if (maxAbs > 0) {
      this.nonZeroFrameSeen = true;
    } else if (
      !this.nonZeroFrameSeen &&
      !this.deadDriverReported &&
      this.captureStartedAt > 0 &&
      nowMs - this.captureStartedAt >= DEAD_DRIVER_TIMEOUT_MS
    ) {
      this.deadDriverReported = true;
      onMicMuted?.();
      return;
    }

    const inPlaybackWindow =
      this.activeSources.size > 0 ||
      this.pendingEnqueues > 0 ||
      nowMs < this.playbackEchoTailUntil;

    if (inPlaybackWindow) {
      if (rms >= BARGE_IN_RMS_THRESHOLD) {
        this.bargeInHotFrames += 1;
      } else {
        this.bargeInHotFrames = 0;
      }
      if (this.bargeInHotFrames < BARGE_IN_CONSECUTIVE_FRAMES) {
        onMicLevel(0);
        const ratio = inputSampleRate > 0 ? inputSampleRate / INPUT_TARGET_RATE : 3;
        const outLength = Math.max(1, Math.floor(samples.length / ratio));
        onPcm16Chunk(new Uint8Array(outLength * 2));
        return;
      }
    } else {
      this.bargeInHotFrames = 0;
    }

    onMicLevel(computePerceptualMicLevel(rms));
    const preampGain = !inPlaybackWindow && rms >= SOFT_PREAMP_RMS_THRESHOLD ? SOFT_PREAMP_GAIN : 1;
    onPcm16Chunk(downsampleFloat32ToInt16Pcm(samples, inputSampleRate, INPUT_TARGET_RATE, preampGain));
  }

  public async startMicCapture(
    onPcm16Chunk: (bytes: Uint8Array) => void,
    onMicLevel: (level: number) => void,
    onMicMuted?: () => void,
  ): Promise<boolean> {
    this.stopMicOnly();

    let stream: MediaStream | null = null;
    try {
      stream = await acquireOptimalMicStream(isMobileDevice(), null);
    } catch {
      return false;
    }
    if (!stream) return false;

    const ctx = await this.ensureContext();
    this.micStream = stream;
    this.nonZeroFrameSeen = false;
    this.deadDriverReported = false;
    this.bargeInHotFrames = 0;
    this.captureStartedAt = Date.now();

    const track = stream.getAudioTracks()[0];
    const scheduleMuteCheck = () => {
      if (!track || !track.muted || this.muteCheckTimer) return;
      this.muteCheckTimer = setTimeout(() => {
        this.muteCheckTimer = null;
        if (this.micStream === stream && track.muted) {
          onMicMuted?.();
        }
      }, 1500);
    };
    if (track) {
      scheduleMuteCheck();
      track.onmute = () => scheduleMuteCheck();
    }

    const source = ctx.createMediaStreamSource(stream);
    this.micSource = source;
    const captureHandle = await attachPcmMicCapture(ctx, source, 2048, (samples) => {
      if (!this.micStream) return;
      this.processMicFrame(samples, ctx.sampleRate, onPcm16Chunk, onMicLevel, onMicMuted);
    });
    if (this.micStream !== stream) {
      captureHandle.disconnect();
      return false;
    }
    this.micCapture = captureHandle;
    return true;
  }

  private schedulePcmBuffer(ctx: AudioContext, pcmBytes: Uint8Array): void {
    const sampleCount = Math.floor(pcmBytes.byteLength / 2);
    if (sampleCount <= 0) return;

    const float32 = new Float32Array(sampleCount);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, sampleCount * 2);
    for (let i = 0; i < sampleCount; i++) {
      float32[i] = view.getInt16(i * 2, true) / 32768;
    }

    const buf = ctx.createBuffer(1, sampleCount, OUTPUT_SAMPLE_RATE);
    buf.getChannelData(0).set(float32);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.playbackAnalyser || ctx.destination);

    const isFreshTurnStart = this.activeSources.size === 0 && this.nextPlayTime <= ctx.currentTime;
    const cushion = isFreshTurnStart ? 0.045 : 0.01;
    const startAt = Math.max(ctx.currentTime + cushion, this.nextPlayTime);
    this.nextPlayTime = startAt + buf.duration;
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
      if (this.activeSources.size === 0) {
        this.playbackEchoTailUntil = Date.now() + PLAYBACK_ECHO_TAIL_MS;
      }
      if (this.activeSources.size === 0 && this.pendingEnqueues === 0 && this.turnEnded) {
        this.turnEnded = false;
        this.onDrained?.();
      }
    };
    src.start(startAt);
  }

  public enqueuePcm24k(pcmBytes: Uint8Array): void {
    if (pcmBytes.byteLength < 2) return;
    this.turnEnded = false;
    const gen = this.playbackGeneration;
    if (this.audioCtx && this.audioCtx.state === "running") {
      this.schedulePcmBuffer(this.audioCtx, pcmBytes);
      return;
    }
    this.pendingEnqueues += 1;
    void this.ensureContext()
      .then((ctx) => {
        if (gen !== this.playbackGeneration) return;
        this.schedulePcmBuffer(ctx, pcmBytes);
      })
      .finally(() => {
        this.pendingEnqueues = Math.max(0, this.pendingEnqueues - 1);
        if (this.activeSources.size === 0 && this.pendingEnqueues === 0 && this.turnEnded) {
          this.turnEnded = false;
          this.onDrained?.();
        }
      });
  }

  public getSpeakerLevel(): number {
    if (!this.playbackAnalyser || !this.freqBins || this.activeSources.size === 0) {
      return 0;
    }
    this.playbackAnalyser.getByteFrequencyData(this.freqBins);
    let sum = 0;
    for (let i = 0; i < this.freqBins.length; i++) {
      sum += this.freqBins[i]!;
    }
    return Math.min(1, sum / (this.freqBins.length * 140));
  }

  public get isPlaying(): boolean {
    return this.activeSources.size > 0;
  }

  public flushPlayback(): void {
    this.playbackGeneration += 1;
    this.nextPlayTime = 0;
    this.turnEnded = false;
    this.playbackEchoTailUntil = 0;
    this.bargeInHotFrames = 0;
    for (const src of Array.from(this.activeSources)) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
  }

  private stopMicOnly(): void {
    this.captureStartedAt = 0;
    this.nonZeroFrameSeen = false;
    this.deadDriverReported = false;
    this.bargeInHotFrames = 0;
    if (this.muteCheckTimer) {
      clearTimeout(this.muteCheckTimer);
      this.muteCheckTimer = null;
    }
    if (this.micCapture) {
      this.micCapture.disconnect();
      this.micCapture = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore
      }
      this.micSource = null;
    }
    if (this.micStream) {
      for (const t of this.micStream.getTracks()) {
        try {
          t.stop();
        } catch {
          // ignore
        }
      }
      this.micStream = null;
    }
  }

  public stopAll(): void {
    this.playbackGeneration += 1;
    this.flushPlayback();
    this.stopMicOnly();
    this.silentUnlockDone = false;
    if (this.mobileCompressorNode) {
      try {
        this.mobileCompressorNode.disconnect();
      } catch {
        // ignore
      }
      this.mobileCompressorNode = null;
    }
    if (this.mobileGainNode) {
      try {
        this.mobileGainNode.disconnect();
      } catch {
        // ignore
      }
      this.mobileGainNode = null;
    }
    if (this.playbackAnalyser) {
      try {
        this.playbackAnalyser.disconnect();
      } catch {
        // ignore
      }
      this.playbackAnalyser = null;
    }
    this.freqBins = null;
    if (this.audioCtx) {
      this.audioCtx.onstatechange = null;
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
