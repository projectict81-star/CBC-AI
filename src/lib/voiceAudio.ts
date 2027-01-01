/**
 * Browser Web Audio utilities for Gemini Live real-time voice conversations:
 * - Captures microphone input and converts Float32 samples to 16 kHz 16-bit little-endian PCM (base64).
 * - Decodes and schedules 24 kHz 16-bit little-endian PCM output chunks gaplessly via AudioBufferSourceNode.
 * - Supports real-time playback speed adjustment, instant barge-in interruption, and AnalyserNode waveform levels.
 * - Handles mobile Safari/Chrome sample-rate differences (resampling from 44.1/48 kHz to 16 kHz) and clean release.
 */

export const TARGET_INPUT_RATE = 16000;
export const TARGET_OUTPUT_RATE = 24000;

function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate || input.length === 0) return input;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[Math.min(idx + 1, input.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export function float32ToPcm16Base64(samples: Float32Array, sourceSampleRate: number): string {
  const resampled = resampleLinear(samples, sourceSampleRate, TARGET_INPUT_RATE);
  const buffer = new ArrayBuffer(resampled.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, sampleCount * 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function formatMicPermissionError(err: unknown): string {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Microphone access requires a secure HTTPS connection. Please open this app over HTTPS.';
  }
  if (!navigator?.mediaDevices?.getUserMedia) {
    return 'Your browser does not support live microphone access. Try the latest Chrome, Safari, Edge, or Firefox.';
  }
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone access was denied. Tap the lock/site-settings icon in your browser address bar, allow Microphone for this site, and try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found on this device. Connect a headset or microphone and try again.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone is busy in another app. Close other calling or recording apps and try again.';
    case 'OverconstrainedError':
      return 'Could not configure your microphone for voice tutoring. Please try another browser or device.';
    default:
      return 'Could not start the microphone. Please check your device permissions and try again.';
  }
}

export class VoiceAudioEngine {
  private inputCtx: AudioContext | null = null;
  private outputCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private playbackRate = 1.0;
  private muted = false;
  private speakingChangeCb?: (isSpeaking: boolean) => void;
  private speakingEndTimer: number | null = null;

  constructor(onSpeakingChange?: (isSpeaking: boolean) => void) {
    this.speakingChangeCb = onSpeakingChange;
  }

  /** Must be called inside a user click/tap gesture for mobile Safari/Chrome autoplay unlock. */
  async preparePlaybackContext(): Promise<void> {
    if (!this.outputCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.outputCtx = new AudioCtx({ sampleRate: TARGET_OUTPUT_RATE });
      this.outputAnalyser = this.outputCtx.createAnalyser();
      this.outputAnalyser.fftSize = 128;
      this.outputAnalyser.smoothingTimeConstant = 0.72;
      this.outputAnalyser.connect(this.outputCtx.destination);
    }
    if (this.outputCtx.state === 'suspended') {
      await this.outputCtx.resume().catch(() => {});
    }
  }

  async startMicrophone(onPcmChunk: (base64Pcm16k: string) => void): Promise<void> {
    await this.preparePlaybackContext();

    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('Microphone API unavailable');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    this.mediaStream = stream;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // Some mobile browsers ignore custom sampleRate; float32ToPcm16Base64 resamples automatically if needed.
    this.inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_RATE });
    if (this.inputCtx.state === 'suspended') {
      await this.inputCtx.resume().catch(() => {});
    }

    this.sourceNode = this.inputCtx.createMediaStreamSource(stream);
    this.inputAnalyser = this.inputCtx.createAnalyser();
    this.inputAnalyser.fftSize = 128;
    this.inputAnalyser.smoothingTimeConstant = 0.68;

    // 2048 frames keeps latency responsive (~128ms at 16kHz, ~43ms at 48kHz)
    this.processorNode = this.inputCtx.createScriptProcessor(2048, 1, 1);
    this.silentGainNode = this.inputCtx.createGain();
    this.silentGainNode.gain.value = 0;

    this.processorNode.onaudioprocess = (ev) => {
      if (this.muted || !this.inputCtx) return;
      const inputData = ev.inputBuffer.getChannelData(0);
      const base64 = float32ToPcm16Base64(inputData, this.inputCtx.sampleRate);
      onPcmChunk(base64);
    };

    this.sourceNode.connect(this.inputAnalyser);
    this.inputAnalyser.connect(this.processorNode);
    this.processorNode.connect(this.silentGainNode);
    this.silentGainNode.connect(this.inputCtx.destination);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.mediaStream) {
      for (const track of this.mediaStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  setPlaybackRate(rate: number) {
    const safeRate = Math.max(0.75, Math.min(1.5, rate));
    this.playbackRate = safeRate;
    for (const source of this.activeSources) {
      try {
        source.playbackRate.value = safeRate;
      } catch {
        // Ignore already-ended source nodes
      }
    }
  }

  enqueueOutputAudio(base64Pcm24k: string) {
    if (!this.outputCtx || !this.outputAnalyser) return;
    if (this.outputCtx.state === 'suspended') {
      void this.outputCtx.resume().catch(() => {});
    }

    const floatData = pcm16Base64ToFloat32(base64Pcm24k);
    if (floatData.length === 0) return;

    const audioBuffer = this.outputCtx.createBuffer(1, floatData.length, TARGET_OUTPUT_RATE);
    audioBuffer.copyToChannel(new Float32Array(floatData), 0);

    const source = this.outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = this.playbackRate;
    source.connect(this.outputAnalyser);

    const now = this.outputCtx.currentTime;
    if (this.nextStartTime < now + 0.02) {
      this.nextStartTime = now + 0.03;
    }

    const startTime = this.nextStartTime;
    const effectiveDuration = audioBuffer.duration / this.playbackRate;
    this.nextStartTime = startTime + effectiveDuration;

    this.activeSources.add(source);
    if (this.speakingEndTimer !== null) {
      window.clearTimeout(this.speakingEndTimer);
      this.speakingEndTimer = null;
    }
    this.speakingChangeCb?.(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.speakingEndTimer = window.setTimeout(() => {
          if (this.activeSources.size === 0) {
            this.speakingChangeCb?.(false);
          }
        }, 140);
      }
    };

    try {
      source.start(startTime);
    } catch {
      this.activeSources.delete(source);
    }
  }

  /** Immediately stop all queued AI playback (called on barge-in interruption). */
  interruptPlayback() {
    for (const source of [...this.activeSources]) {
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    if (this.outputCtx) {
      this.nextStartTime = this.outputCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    if (this.speakingEndTimer !== null) {
      window.clearTimeout(this.speakingEndTimer);
      this.speakingEndTimer = null;
    }
    this.speakingChangeCb?.(false);
  }

  /** Reads normalized waveform bar levels (0..1) for live visualization. */
  getWaveformLevels(mode: 'user' | 'ai', barCount = 24): number[] {
    const analyser = mode === 'ai' ? this.outputAnalyser : this.inputAnalyser;
    if (!analyser || (mode === 'user' && this.muted)) {
      return new Array<number>(barCount).fill(0.08);
    }
    const freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freqData);
    const step = Math.max(1, Math.floor(freqData.length / barCount));
    const bars: number[] = [];
    for (let i = 0; i < barCount; i++) {
      let sum = 0;
      const start = i * step;
      const end = Math.min(freqData.length, start + step);
      for (let j = start; j < end; j++) sum += freqData[j];
      const avg = end > start ? sum / (end - start) : 0;
      bars.push(Math.max(0.08, Math.min(1, avg / 210)));
    }
    return bars;
  }

  /** Releases microphone tracks and audio contexts cleanly. */
  dispose() {
    this.interruptPlayback();
    try {
      this.processorNode?.disconnect();
      if (this.processorNode) this.processorNode.onaudioprocess = null;
    } catch {
      // Ignore disconnect errors
    }
    try {
      this.inputAnalyser?.disconnect();
      this.sourceNode?.disconnect();
      this.silentGainNode?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore stop errors
        }
      }
      this.mediaStream = null;
    }
    if (this.inputCtx) {
      void this.inputCtx.close().catch(() => {});
      this.inputCtx = null;
    }
    if (this.outputCtx) {
      void this.outputCtx.close().catch(() => {});
      this.outputCtx = null;
    }
    this.processorNode = null;
    this.sourceNode = null;
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.silentGainNode = null;
    this.muted = false;
  }
}
