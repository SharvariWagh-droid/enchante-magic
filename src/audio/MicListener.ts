import { openMicrophone, stopStream } from '../vision/camera';
import { TransientAnalyzer } from './TransientAnalyzer';

/** Microphone → transient timestamps. Audio never leaves the browser. */
export class MicListener {
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array<ArrayBuffer> | null = null;
  private analyzer: TransientAnalyzer | null = null;
  /** ignore transients until this time (our own sound effects) */
  private muteUntil = 0;

  async start(ctx: AudioContext) {
    this.stream = await openMicrophone();
    this.source = ctx.createMediaStreamSource(this.stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 8192;
    this.analyser.smoothingTimeConstant = 0;
    this.source.connect(this.analyser); // not connected to speakers
    this.buf = new Float32Array(this.analyser.fftSize);
    this.analyzer = new TransientAnalyzer(ctx.sampleRate);
  }

  get active() {
    return !!this.analyser && this.stream?.getAudioTracks().some((t) => t.readyState === 'live') === true;
  }

  get level() {
    return this.analyzer?.level ?? 0;
  }

  /** Suppress detection briefly so our own percussive effects can't trigger spells. */
  suppress(ms: number) {
    this.muteUntil = Math.max(this.muteUntil, performance.now() + ms);
  }

  /** Call once per animation frame. */
  poll(now: number): number[] {
    if (!this.analyser || !this.buf || !this.analyzer) return [];
    this.analyser.getFloatTimeDomainData(this.buf);
    const t = this.analyzer.analyze(this.buf, now);
    if (t === null || t < this.muteUntil) return [];
    return [t];
  }

  stop() {
    this.source?.disconnect();
    stopStream(this.stream);
    this.stream = null;
    this.source = null;
    this.analyser = null;
  }
}
