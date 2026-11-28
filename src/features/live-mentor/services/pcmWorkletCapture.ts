const WORKLET_NAME = "live-pcm-capture-processor";

const WORKLET_SOURCE = `
class LivePcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.frameSize = Math.max(256, opts.frameSize || 2048);
    this.buffer = new Float32Array(this.frameSize);
    this.offset = 0;
  }
  process(inputs) {
    const input = inputs && inputs[0] && inputs[0][0];
    if (!input || input.length === 0) return true;
    let i = 0;
    while (i < input.length) {
      const remaining = this.frameSize - this.offset;
      const copyCount = Math.min(remaining, input.length - i);
      this.buffer.set(input.subarray(i, i + copyCount), this.offset);
      this.offset += copyCount;
      i += copyCount;
      if (this.offset >= this.frameSize) {
        const out = this.buffer;
        this.port.postMessage(out, [out.buffer]);
        this.buffer = new Float32Array(this.frameSize);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("${WORKLET_NAME}", LivePcmCaptureProcessor);
`;

const registeredContexts = new WeakSet<AudioContext>();
const pendingRegistrations = new WeakMap<AudioContext, Promise<void>>();

export interface PcmCaptureHandle {
  disconnect: () => void;
  usesWorklet: boolean;
}

async function ensureWorkletLoaded(ctx: AudioContext): Promise<void> {
  if (registeredContexts.has(ctx)) return;
  const existing = pendingRegistrations.get(ctx);
  if (existing) return existing;

  const loader = (async () => {
    const blob = new Blob([WORKLET_SOURCE], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    try {
      await ctx.audioWorklet.addModule(url);
      registeredContexts.add(ctx);
    } finally {
      URL.revokeObjectURL(url);
    }
  })();

  pendingRegistrations.set(ctx, loader);
  try {
    await loader;
  } finally {
    pendingRegistrations.delete(ctx);
  }
}

/**
 * Attaches off-thread AudioWorkletNode PCM capture to an AudioContext mic source,
 * falling back seamlessly to ScriptProcessorNode if AudioWorklet is unsupported or silent (e.g. iOS WKWebView).
 */
export async function attachPcmMicCapture(
  ctx: AudioContext,
  source: MediaStreamAudioSourceNode,
  bufferSize: number,
  onSamples: (samples: Float32Array) => void,
  workletTimeoutMs = 800,
): Promise<PcmCaptureHandle> {
  const zeroGain = ctx.createGain();
  zeroGain.gain.value = 0;
  zeroGain.connect(ctx.destination);

  const attachScriptProcessorFallback = (): { disconnect: () => void } => {
    const proc = ctx.createScriptProcessor(bufferSize, 1, 1);
    proc.onaudioprocess = (ev: AudioProcessingEvent) => {
      const ch = ev.inputBuffer.getChannelData(0);
      if (ch && ch.length > 0) {
        onSamples(ch);
      }
    };
    source.connect(proc);
    proc.connect(zeroGain);
    return {
      disconnect: () => {
        proc.onaudioprocess = null;
        try {
          proc.disconnect();
        } catch {
          // ignore
        }
      },
    };
  };

  const canUseWorklet =
    typeof AudioWorkletNode === "function" &&
    typeof ctx.audioWorklet?.addModule === "function" &&
    typeof Blob === "function" &&
    typeof URL?.createObjectURL === "function";

  if (canUseWorklet) {
    try {
      await ensureWorkletLoaded(ctx);
      const workletNode = new AudioWorkletNode(ctx, WORKLET_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        channelCount: 1,
        processorOptions: { frameSize: bufferSize },
      });
      let receivedFrame = false;
      let disconnected = false;
      let fallbackHandle: { disconnect: () => void } | null = null;
      let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

      const disconnectWorklet = () => {
        workletNode.port.onmessage = null;
        try {
          workletNode.port.close();
        } catch {
          // ignore
        }
        try {
          workletNode.disconnect();
        } catch {
          // ignore
        }
      };

      workletNode.port.onmessage = (ev: MessageEvent<Float32Array>) => {
        if (disconnected) return;
        if (ev.data && ev.data.length > 0) {
          if (!receivedFrame) {
            receivedFrame = true;
            if (watchdogTimer) {
              clearTimeout(watchdogTimer);
              watchdogTimer = null;
            }
          }
          onSamples(ev.data);
        }
      };
      source.connect(workletNode);
      workletNode.connect(zeroGain);

      if (workletTimeoutMs > 0 && typeof ctx.createScriptProcessor === "function") {
        watchdogTimer = setTimeout(() => {
          watchdogTimer = null;
          if (disconnected || receivedFrame) return;
          disconnectWorklet();
          fallbackHandle = attachScriptProcessorFallback();
        }, workletTimeoutMs);
      }

      return {
        usesWorklet: true,
        disconnect: () => {
          disconnected = true;
          if (watchdogTimer) {
            clearTimeout(watchdogTimer);
            watchdogTimer = null;
          }
          disconnectWorklet();
          fallbackHandle?.disconnect();
          fallbackHandle = null;
          try {
            zeroGain.disconnect();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fall back cleanly if AudioWorklet is blocked by CSP or unsupported
    }
  }

  const fb = attachScriptProcessorFallback();
  return {
    usesWorklet: false,
    disconnect: () => {
      fb.disconnect();
      try {
        zeroGain.disconnect();
      } catch {
        // ignore
      }
    },
  };
}
