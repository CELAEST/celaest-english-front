import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useLiveRobotConversation } from "../hooks/useLiveRobotConversation";
import { LiveCoachWsClient, LiveWsClientHandlers } from "../services/liveCoachWsClient";
import { FastMicVadRecorder } from "../services/fastMicVadRecorder";
import { computePerceptualMicLevel, downsampleFloat32ToInt16Pcm, PcmAudioEngine } from "../services/pcmAudioEngine";
import { attachPcmMicCapture } from "../services/pcmWorkletCapture";
import { BilingualVoicePipeline } from "../services/bilingualVoicePipeline";
import { SupabaseAuthAdapter } from "../../../infrastructure/adapters/auth/SupabaseAuthAdapter";
import { ApiEntitlementRepository } from "../../../infrastructure/repositories/ApiEntitlementRepository";
import { MobileAudioUnlocker } from "../../conversation/services/speechSynthesisService";
import { DEFAULT_FREE_ENTITLEMENT } from "../../../domain/entities/ProductEntitlement";

describe("useLiveRobotConversation — Charon PCM 0x03 turn lifecycle", () => {
  let wsHandlers: LiveWsClientHandlers | null = null;
  let vadModes: string[] = [];
  let pcmDrainCb: (() => void) | null = null;

  beforeEach(() => {
    vi.restoreAllMocks();
    wsHandlers = null;
    vadModes = [];
    pcmDrainCb = null;

    vi.spyOn(SupabaseAuthAdapter.getInstance(), "isAuthenticated").mockReturnValue(true);
    vi.spyOn(ApiEntitlementRepository, "getEntitlement").mockResolvedValue({
      ...DEFAULT_FREE_ENTITLEMENT,
      hasAccess: true,
      accessType: "trial",
      status: "trial",
      aiCloudIncluded: true,
      aiRequestsUsed: 5,
      aiRequestsLimit: 200,
    });

    vi.spyOn(LiveCoachWsClient.prototype, "prewarm").mockImplementation(() => {});
    vi.spyOn(LiveCoachWsClient.prototype, "ensureConnected").mockResolvedValue(true);
    vi.spyOn(LiveCoachWsClient.prototype, "sendStart").mockResolvedValue(true);
    vi.spyOn(LiveCoachWsClient.prototype, "sendInterrupt").mockImplementation(() => {});
    vi.spyOn(LiveCoachWsClient.prototype, "close").mockImplementation(() => {});
    vi.spyOn(LiveCoachWsClient.prototype, "setHandlers").mockImplementation((h) => {
      wsHandlers = h;
    });

    vi.spyOn(FastMicVadRecorder.prototype, "start").mockResolvedValue(true);
    vi.spyOn(FastMicVadRecorder.prototype, "stop").mockImplementation(() => {});
    vi.spyOn(FastMicVadRecorder.prototype, "setMode").mockImplementation((m) => {
      vadModes.push(m);
    });

    vi.spyOn(PcmAudioEngine.prototype, "unlockPlayback").mockImplementation(() => {});
    vi.spyOn(PcmAudioEngine.prototype, "stopMicCaptureOnly").mockImplementation(() => {});
    vi.spyOn(PcmAudioEngine.prototype, "stopAll").mockImplementation(() => {});
    vi.spyOn(PcmAudioEngine.prototype, "enqueuePcm24k").mockImplementation(() => {});
    vi.spyOn(PcmAudioEngine.prototype, "setOnDrained").mockImplementation((cb) => {
      pcmDrainCb = cb;
    });
    vi.spyOn(PcmAudioEngine.prototype, "markTurnComplete").mockImplementation(() => {
      pcmDrainCb?.();
    });
  });

  it("transitions to user_listening after clause_start + 0x03 Charon PCM + turn_done (never stuck on empty MP3 bucket)", async () => {
    const { result } = renderHook(() =>
      useLiveRobotConversation(
        {
          userName: "Esteban",
          cefrLevel: "B1",
          profession: "Developer",
          learningGoal: "Fluency",
        },
        true,
      ),
    );

    await act(async () => {
      await result.current.startCall();
    });

    expect(wsHandlers).toBeTruthy();

    await act(async () => {
      wsHandlers!.onJsonEvent({ type: "ready", mode: "pipeline" });
    });

    act(() => {
      wsHandlers!.onJsonEvent({ type: "clause_start", turnId: 1, clauseId: 1, text: "¡Hola Esteban!" });
      const pcmFrame = new Uint8Array([0x03, 0x00, 0x01, 0x02, 0x03]);
      wsHandlers!.onBinaryAudio(pcmFrame.buffer);
      wsHandlers!.onJsonEvent({ type: "clause_end", turnId: 1, clauseId: 1 });
      wsHandlers!.onJsonEvent({ type: "turn_done", turnId: 1, fullText: "¡Hola Esteban!" });
      wsHandlers!.onJsonEvent({ type: "phase", phase: "listening", turnId: 1 });
    });

    expect(result.current.phase).toBe("user_listening");
    expect(vadModes[vadModes.length - 1]).toBe("listening");
  });

  it("native_audio waits for queued PCM drain before listening and opens micModalOpen if hardware mic is muted", async () => {
    let mutedCb: (() => void) | undefined;
    let isPcmPending = true;
    vi.spyOn(PcmAudioEngine.prototype, "hasPendingOrPlaying", "get").mockImplementation(() => isPcmPending);
    vi.spyOn(PcmAudioEngine.prototype, "startMicCapture").mockImplementation(async (_onChunk, _onLvl, onMuted) => {
      mutedCb = onMuted;
      return true;
    });
    const markCompleteSpy = vi
      .spyOn(PcmAudioEngine.prototype, "markTurnComplete")
      .mockImplementation(() => {
        // Wait until explicit drain signal below
      });

    const { result } = renderHook(() =>
      useLiveRobotConversation(
        {
          userName: "Esteban",
          cefrLevel: "A1",
          profession: "Developer",
          learningGoal: "Daily Conversation",
        },
        true,
      ),
    );

    await act(async () => {
      await result.current.startCall();
    });
    await act(async () => {
      wsHandlers!.onJsonEvent({ type: "ready", mode: "native_audio" });
    });

    // Server sends turn_done while PCM chunks are still queued -> must wait for drain
    act(() => {
      const pcmFrame = new Uint8Array([0x03, 0x10, 0x20, 0x30, 0x40]);
      wsHandlers!.onBinaryAudio(pcmFrame.buffer);
      wsHandlers!.onJsonEvent({ type: "turn_done", fullText: "Hola Esteban!" });
    });

    expect(markCompleteSpy).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe("robot_speaking");

    // Once PcmAudioEngine finishes playing queued audio, it fires onDrained -> user_listening
    act(() => {
      isPcmPending = false;
      pcmDrainCb?.();
    });
    expect(result.current.phase).toBe("user_listening");

    // OS/hardware mute detected -> cleanly stops call and opens recovery modal
    act(() => {
      mutedCb?.();
    });
    expect(result.current.micModalOpen).toBe(true);
    expect(result.current.phase).toBe("idle");
  });

  it("gates speaker bleed during playback + 350ms tail while passing loud barge-in and soft-preamped quiet voice", () => {
    const engine = new PcmAudioEngine();
    (engine as unknown as { playbackEchoTailUntil: number }).playbackEchoTailUntil = 5000;

    const sentChunks: Uint8Array[] = [];
    const levels: number[] = [];

    const makeWave = (amp: number) => {
      const f = new Float32Array(1920);
      for (let i = 0; i < f.length; i++) f[i] = i % 2 === 0 ? amp : -amp;
      return f;
    };

    // During playback echo tail, moderate speaker bleed (rms = 0.02) and brief 2-frame spikes (rms = 0.06) are gated to digital zeros
    engine.processMicFrame(makeWave(0.02), 48000, (c) => sentChunks.push(c), (l) => levels.push(l), undefined, 4800);
    engine.processMicFrame(makeWave(0.06), 48000, (c) => sentChunks.push(c), (l) => levels.push(l), undefined, 4802);
    engine.processMicFrame(makeWave(0.06), 48000, (c) => sentChunks.push(c), (l) => levels.push(l), undefined, 4804);
    expect(levels[0]).toBe(0);
    expect(levels[1]).toBe(0);
    expect(levels[2]).toBe(0);
    expect(sentChunks[0]!.reduce((m, b) => Math.max(m, b), 0)).toBe(0);
    expect(sentChunks[2]!.reduce((m, b) => Math.max(m, b), 0)).toBe(0);

    // Sustained loud speech (rms = 0.12 for 4 frames) breaks through for intentional barge-in
    for (let k = 0; k < 4; k++) {
      engine.processMicFrame(makeWave(0.12), 48000, (c) => sentChunks.push(c), (l) => levels.push(l), undefined, 4810 + k);
    }
    const bargeView = new Int16Array(sentChunks[6]!.buffer);
    const maxBarge = Array.from(bargeView).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(maxBarge).toBeGreaterThan(3000);
    expect(levels[6]).toBeGreaterThan(0.3);

    // Outside playback window, quiet laptop voice (rms = 0.012) receives soft preamp and exceeds 0.03 watchdog threshold
    const quietOut: Uint8Array[] = [];
    let quietLevel = 0;
    engine.processMicFrame(makeWave(0.012), 48000, (c) => quietOut.push(c), (l) => { quietLevel = l; }, undefined, 6000);
    const quietInt16 = new Int16Array(quietOut[0]!.buffer);
    const maxQuiet = Array.from(quietInt16).reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    expect(maxQuiet).toBeGreaterThan(700);
    expect(quietLevel).toBeGreaterThan(0.15);
    expect(computePerceptualMicLevel(0.012)).toBeGreaterThan(0.15);
  });

  it("attachPcmMicCapture uses AudioWorkletNode when supported and falls back to ScriptProcessorNode otherwise", async () => {
    const fakeGain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    const fakeProc = { onaudioprocess: null as unknown, connect: vi.fn(), disconnect: vi.fn() };
    const fakeSource = { connect: vi.fn() } as unknown as MediaStreamAudioSourceNode;
    const fallbackCtx = {
      destination: {},
      createGain: vi.fn(() => fakeGain),
      createScriptProcessor: vi.fn(() => fakeProc),
    } as unknown as AudioContext;

    const fbHandle = await attachPcmMicCapture(fallbackCtx, fakeSource, 2048, () => {});
    expect(fbHandle.usesWorklet).toBe(false);
    expect(fallbackCtx.createScriptProcessor).toHaveBeenCalledWith(2048, 1, 1);
    fbHandle.disconnect();
    expect(fakeProc.disconnect).toHaveBeenCalled();

    const originalWorkletNode = globalThis.AudioWorkletNode;
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const fakeWorkletInstance = {
      port: { onmessage: null as unknown, close: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    const WorkletMock = vi.fn(function () {
      return fakeWorkletInstance;
    });
    Object.defineProperty(globalThis, "AudioWorkletNode", { configurable: true, value: WorkletMock });
    URL.createObjectURL = vi.fn(() => "blob:mock-worklet");
    URL.revokeObjectURL = vi.fn();

    try {
      const workletCtx = {
        destination: {},
        audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
        createGain: vi.fn(() => fakeGain),
      } as unknown as AudioContext;

      const wHandle = await attachPcmMicCapture(workletCtx, fakeSource, 2048, () => {});
      expect(wHandle.usesWorklet).toBe(true);
      expect(workletCtx.audioWorklet.addModule).toHaveBeenCalledWith("blob:mock-worklet");
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-worklet");
      wHandle.disconnect();
      expect(fakeWorkletInstance.disconnect).toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, "AudioWorkletNode", { configurable: true, value: originalWorkletNode });
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it("resamples 44.1kHz iOS audio with linear interpolation, recovers interrupted AudioContext, and falls back from silent AudioWorklet", async () => {
    const ramp = new Float32Array([0, 0.25, 0.5, 0.75, 1.0, 0.5]);
    const resampled = downsampleFloat32ToInt16Pcm(ramp, 44100, 16000);
    const out16 = new Int16Array(resampled.buffer);
    expect(out16.length).toBeGreaterThanOrEqual(2);
    expect(out16[0]).toBe(0);
    expect(out16[1]!).toBeGreaterThan(20000);

    const engine = new PcmAudioEngine();
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    (engine as unknown as { audioCtx: AudioContext }).audioCtx = {
      state: "interrupted",
      resume: resumeSpy,
    } as unknown as AudioContext;
    engine.resumeIfInterrupted();
    expect(resumeSpy).toHaveBeenCalledTimes(1);

    const originalWorkletNode = globalThis.AudioWorkletNode;
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const fakeGain = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() };
    const fakeProc = { onaudioprocess: null as unknown, connect: vi.fn(), disconnect: vi.fn() };
    const fakeSource = { connect: vi.fn() } as unknown as MediaStreamAudioSourceNode;
    const fakeWorklet = {
      port: { onmessage: null as unknown, close: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    Object.defineProperty(globalThis, "AudioWorkletNode", {
      configurable: true,
      value: vi.fn(function () {
        return fakeWorklet;
      }),
    });
    URL.createObjectURL = vi.fn(() => "blob:silent-worklet");
    URL.revokeObjectURL = vi.fn();
    try {
      const ctx = {
        destination: {},
        audioWorklet: { addModule: vi.fn().mockResolvedValue(undefined) },
        createGain: vi.fn(() => fakeGain),
        createScriptProcessor: vi.fn(() => fakeProc),
      } as unknown as AudioContext;
      const handle = await attachPcmMicCapture(ctx, fakeSource, 2048, () => {}, 25);
      expect(handle.usesWorklet).toBe(true);
      await new Promise((r) => setTimeout(r, 45));
      expect(fakeWorklet.disconnect).toHaveBeenCalled();
      expect(ctx.createScriptProcessor).toHaveBeenCalledWith(2048, 1, 1);
      handle.disconnect();
      expect(fakeProc.disconnect).toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, "AudioWorkletNode", { configurable: true, value: originalWorkletNode });
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
    }
  });

  it("BilingualVoicePipeline.speakFluid unlocks synchronously and plays via MobileAudioUnlocker.playNeuralBuffer on iOS", async () => {
    const unlockSpy = vi.spyOn(MobileAudioUnlocker, "unlock").mockImplementation(() => {});
    const stopSpy = vi.spyOn(MobileAudioUnlocker, "stopSourceNode").mockImplementation(() => {});
    const playNeuralSpy = vi
      .spyOn(MobileAudioUnlocker, "playNeuralBuffer")
      .mockImplementation(async (_blob, _opts, _active, _onStart, onEnd) => {
        onEnd?.();
        return true;
      });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(new Uint8Array(64), { status: 200 }));

    await BilingualVoicePipeline.speakFluid("I worked yesterday.");
    expect(unlockSpy).toHaveBeenCalled();
    expect(stopSpy).toHaveBeenCalled();
    expect(playNeuralSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalled();
  });

  it("flushPlayback invalidates stale pending async chunks and unexpected WS disconnect retries once then cleanly resets to idle", async () => {
    const engine = new PcmAudioEngine();
    const createBufferSpy = vi.fn(() => ({ getChannelData: () => new Float32Array(2) }));
    const createBufferSourceSpy = vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
      disconnect: vi.fn(),
      onended: null,
    }));
    const fakeCtx = {
      state: "suspended",
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      createBuffer: createBufferSpy,
      createBufferSource: createBufferSourceSpy,
    } as unknown as AudioContext;
    (engine as unknown as { audioCtx: AudioContext }).audioCtx = fakeCtx;

    engine.enqueuePcm24k(new Uint8Array([0x01, 0x02, 0x03, 0x04]));
    engine.flushPlayback();
    await new Promise((r) => setTimeout(r, 10));
    expect(createBufferSourceSpy).not.toHaveBeenCalled();

    const ensureSpy = vi.spyOn(LiveCoachWsClient.prototype, "ensureConnected").mockResolvedValue(true);
    const sendStartSpy = vi.spyOn(LiveCoachWsClient.prototype, "sendStart").mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    const { result } = renderHook(() =>
      useLiveRobotConversation(
        {
          userName: "Esteban",
          cefrLevel: "A1",
          profession: "Developer",
          learningGoal: "Daily Conversation",
        },
        true,
      ),
    );

    await act(async () => {
      await result.current.startCall();
    });

    await act(async () => {
      wsHandlers?.onDisconnected?.();
      await new Promise((r) => setTimeout(r, 10));
    });
    expect(ensureSpy).toHaveBeenCalledTimes(2);
    expect(sendStartSpy).toHaveBeenCalledTimes(2);
    expect(result.current.phase).toBe("idle");
  });
});
