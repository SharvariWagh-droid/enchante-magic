/**
 * All music and effects are synthesised with the Web Audio API, so there are
 * no audio files to load (and none that can go missing).
 */
export type Sfx =
  | 'select'
  | 'sparkle'
  | 'chime'
  | 'bloom'
  | 'transform'
  | 'summon'
  | 'whoosh'
  | 'vanish'
  | 'appear'
  | 'burst'
  | 'tiara'
  | 'clap'
  | 'portal'
  | 'heart'
  | 'flutter'
  | 'stars'
  | 'element'
  | 'zap'
  | 'finale'
  | 'giggle'
  | 'poke'
  | 'chirp'
  | 'gasp'
  | 'hat-pop'
  | 'poof'
  | 'hat-fail'
  | 'phoenix'
  | 'dragon'
  | 'flap'
  | 'boo'
  | 'ghost-woo'
  | 'filter'
  | 'vortex'
  | 'slash'
  | 'awaken'
  | 'serpent'
  | 'guardian'
  | 'thunder'
  | 'chant'
  | 'cosmos'
  | 'applause'
  | 'howl'
  | 'snarl'
  | 'vixen'
  | 'leopard'
  | 'stag'
  | 'crack'
  | 'hatch'
  | 'baby'
  | 'sneeze'
  | 'petal'
  | 'castle'
  | 'thorns'
  | 'heartbeat'
  | 'thornburst'
  | 'rain'
  | 'lantern'
  | 'festival'
  | 'glitch'
  | 'fizzle';

/** every animal of the Never-Ending Hat has its own synthesised call */
export type AnimalVoice =
  | 'cat'
  | 'duck'
  | 'rabbit'
  | 'tiger'
  | 'panda'
  | 'bear'
  | 'dog'
  | 'pig'
  | 'frog'
  | 'monkey'
  | 'lion'
  | 'owl'
  | 'elephant'
  | 'redpanda'
  | 'whale'
  | 'cow'
  | 'llama'
  | 'hedgehog'
  | 'koala';

// D major pentatonic-ish palette for a dreamy, consonant sound world
const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
const CHORDS = [
  [146.83, 220.0, 277.18, 369.99], // Dmaj7
  [123.47, 185.0, 246.94, 293.66], // Bm
  [98.0, 146.83, 246.94, 293.66], // Gmaj7
  [110.0, 164.81, 220.0, 277.18], // A
];

export class SoundEngine {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private noise: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicNodes: AudioNode[] = [];
  private chordIndex = 0;
  private muted = false;
  private sfxLimiter = new Map<Sfx, number>();
  /** called whenever a percussive effect plays (so the mic can ignore it) */
  onPercussive: ((ms: number) => void) | null = null;

  /** Must be called from a user gesture (click) to satisfy autoplay rules. */
  ensure(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.32;
    this.musicBus.connect(this.master);
    this.musicBus.connect(this.reverb);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.7;
    this.sfxBus.connect(this.master);
    this.sfxBus.connect(this.reverb);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  private makeImpulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.08);
  }

  get isMuted() {
    return this.muted;
  }

  private musicLevel = 0.32;
  private ducked = false;
  setMusicLevel(v: number) {
    this.musicLevel = v;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(this.ducked ? v * 0.45 : v, this.ctx.currentTime, 0.5);
  }

  /** music steps back while Pip talks, so her voice is clear without being loud */
  duck(on: boolean) {
    if (this.ducked === on) return;
    this.ducked = on;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(on ? this.musicLevel * 0.45 : this.musicLevel, this.ctx.currentTime, on ? 0.12 : 0.6);
  }

  private voiceBus: GainNode | null = null;
  /** where Pip's voice plays: through the master (mute, compressor) with a touch of room */
  voiceOut(): GainNode | null {
    const ctx = this.ensure();
    if (!ctx || !this.master) return null;
    if (!this.voiceBus) {
      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = 1.15;
      this.voiceBus.connect(this.master);
      if (this.reverb) {
        const send = ctx.createGain();
        send.gain.value = 0.07;
        this.voiceBus.connect(send).connect(this.reverb);
      }
    }
    return this.voiceBus;
  }

  // ---------------------------------------------------------------- music
  startMusic() {
    if (!this.ensure() || this.musicTimer !== null) return;
    const tick = () => {
      this.playChord();
      this.musicTimer = window.setTimeout(tick, 6400);
    };
    tick();
    this.sparkleLoop();
  }

  private sparkleTimer: number | null = null;
  private sparkleLoop() {
    const step = () => {
      if (this.musicTimer === null) return;
      const ctx = this.ctx!;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const f = SCALE[Math.floor(Math.random() * SCALE.length)] * 2;
        this.bell(f, ctx.currentTime + i * 0.18 + Math.random() * 0.05, 0.035, 2.2, this.musicBus!);
      }
      this.sparkleTimer = window.setTimeout(step, 1600 + Math.random() * 2600);
    };
    this.sparkleTimer = window.setTimeout(step, 900);
  }

  private playChord() {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const chord = CHORDS[this.chordIndex++ % CHORDS.length];
    this.musicNodes = this.musicNodes.slice(-16);
    chord.forEach((f, i) => {
      for (const detune of [-6, 5]) {
        const o = ctx.createOscillator();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.09 : 0.045, now + 2.2);
        g.gain.linearRampToValueAtTime(0.0001, now + 7.6);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        o.connect(lp).connect(g).connect(this.musicBus!);
        o.start(now);
        o.stop(now + 7.8);
        o.onended = () => g.disconnect();
      }
    });
  }

  stopMusic() {
    if (this.musicTimer !== null) window.clearTimeout(this.musicTimer);
    if (this.sparkleTimer !== null) window.clearTimeout(this.sparkleTimer);
    this.musicTimer = null;
    this.sparkleTimer = null;
  }

  // ---------------------------------------------------------------- voices
  private bell(freq: number, when: number, vol: number, decay: number, out: AudioNode) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    g.connect(out);
    for (const [mult, amp] of [
      [1, 1],
      [2.76, 0.35],
      [5.4, 0.12],
    ]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og).connect(g);
      o.start(when);
      o.stop(when + decay + 0.05);
    }
    window.setTimeout(() => g.disconnect(), (when - ctx.currentTime + decay + 0.2) * 1000);
  }

  private noiseSweep(when: number, dur: number, from: number, to: number, vol: number, q = 1.2) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(from, when);
    bp.frequency.exponentialRampToValueAtTime(to, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(bp).connect(g).connect(this.sfxBus!);
    src.start(when, Math.random());
    src.stop(when + dur + 0.05);
    src.onended = () => g.disconnect();
  }

  /** one realistic hand clap: a few micro-bursts of band-passed noise with a short room tail */
  private clapHit(when: number, vol: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1500 + Math.random() * 300;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    // palms meet in several tiny slaps a few ms apart
    for (const [dt, k] of [[0, 1], [0.011, 0.75], [0.022, 0.55]] as const) {
      g.gain.setValueAtTime(vol * k, when + dt);
      g.gain.exponentialRampToValueAtTime(vol * k * 0.12, when + dt + 0.009);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    src.connect(hp).connect(bp).connect(g).connect(this.sfxBus!);
    src.start(when, Math.random());
    src.stop(when + 0.25);
    src.onended = () => g.disconnect();
  }

  private tone(freq: number, when: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + Math.min(0.08, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(this.sfxBus!);
    o.start(when);
    o.stop(when + dur + 0.05);
    o.onended = () => g.disconnect();
  }

  private arpeggio(when: number, notes: number[], step: number, vol: number, decay = 1.6) {
    notes.forEach((f, i) => this.bell(f, when + i * step, vol, decay, this.sfxBus!));
  }

  /**
   * A voiced call: an oscillator gliding through pitch keyframes, shaped by
   * band-pass "formants" (vowel-like resonances), with optional vibrato or
   * growl (fast vibrato) — enough to make a meow, moo or quack recognisable.
   */
  private call(
    when: number,
    dur: number,
    pitch: number[],
    formants: [number, number][],
    vol: number,
    type: OscillatorType = 'sawtooth',
    vib: [number, number] = [0, 0],
    am: [number, number] = [0, 0],
  ) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(pitch[0], when);
    pitch.forEach((f, i) => i && o.frequency.linearRampToValueAtTime(f, when + (dur * i) / (pitch.length - 1)));
    if (vib[0] > 0) {
      const l = ctx.createOscillator();
      l.frequency.value = vib[0];
      const lg = ctx.createGain();
      lg.gain.value = vib[1];
      l.connect(lg).connect(o.frequency);
      l.start(when);
      l.stop(when + dur + 0.05);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(vol, when + Math.min(0.04, dur * 0.2));
    env.gain.setValueAtTime(vol, when + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    let out: AudioNode = env;
    if (am[0] > 0) {
      // amplitude flutter (frog croak, snore)
      const trem = ctx.createGain();
      trem.gain.value = 1 - am[1];
      const l = ctx.createOscillator();
      l.frequency.value = am[0];
      const lg = ctx.createGain();
      lg.gain.value = am[1];
      l.connect(lg).connect(trem.gain);
      l.start(when);
      l.stop(when + dur + 0.05);
      env.connect(trem);
      out = trem;
    }
    for (const [f, q] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      o.connect(bp).connect(env);
    }
    if (!formants.length) o.connect(env);
    out.connect(this.sfxBus!);
    o.start(when);
    o.stop(when + dur + 0.05);
    o.onended = () => out.disconnect();
  }

  /** the animal's own call (each one distinct) */
  animal(name: AnimalVoice, intensity = 1) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + 0.02;
    const v = Math.min(Math.max(intensity, 0.2), 1.5);
    switch (name) {
      case 'cat':
        this.call(t, 0.6, [520, 780, 640, 430], [[900, 5], [2400, 7]], 0.3 * v, 'sawtooth', [6, 14]);
        break;
      case 'duck':
        for (const d of [0, 0.26]) this.call(t + d, 0.2, [300, 260], [[1100, 4], [2700, 6]], 0.32 * v, 'square', [0, 0], [45, 0.5]);
        break;
      case 'rabbit':
        this.tone(320, t, 0.32, 0.06 * v, 'sine', 980);
        this.tone(1900, t + 0.28, 0.08, 0.03 * v, 'sine', 2400);
        this.tone(1900, t + 0.38, 0.08, 0.03 * v, 'sine', 2600);
        break;
      case 'tiger':
        this.call(t, 0.55, [170, 210, 120], [[600, 3], [1300, 5]], 0.35 * v, 'sawtooth', [28, 12]);
        this.noiseSweep(t, 0.5, 900, 300, 0.05 * v, 1.5);
        break;
      case 'panda':
        this.call(t, 0.38, [420, 540, 380], [[900, 5], [2000, 6]], 0.26 * v, 'sawtooth', [9, 28]);
        break;
      case 'bear':
        this.call(t, 0.7, [120, 135, 95], [[420, 3], [950, 5]], 0.45 * v, 'sawtooth', [24, 7]);
        break;
      case 'dog':
        for (const d of [0, 0.22]) this.call(t + d, 0.13, [520, 360], [[850, 4], [1900, 6]], 0.38 * v, 'sawtooth');
        break;
      case 'pig':
        for (const d of [0, 0.3]) this.call(t + d, 0.24, [240, 200], [[700, 7], [1500, 9]], 0.36 * v, 'square', [0, 0], [30, 0.4]);
        break;
      case 'frog':
        for (const d of [0, 0.2]) this.call(t + d, 0.14, [190, 170], [[600, 4], [1400, 5]], 0.42 * v, 'square', [0, 0], [38, 0.85]);
        break;
      case 'monkey':
        this.call(t, 0.15, [480, 720], [[800, 5]], 0.3 * v, 'triangle');
        this.call(t + 0.18, 0.15, [500, 760], [[800, 5]], 0.3 * v, 'triangle');
        this.call(t + 0.38, 0.3, [700, 1050, 900], [[1200, 4], [2600, 6]], 0.3 * v, 'sawtooth');
        break;
      case 'lion':
        this.call(t, 0.9, [150, 190, 110], [[500, 3], [1100, 4]], 0.42 * v, 'sawtooth', [30, 14]);
        this.noiseSweep(t, 0.8, 1200, 250, 0.08 * v, 1.2);
        break;
      case 'owl':
        // a soft two-note hoot
        this.call(t, 0.32, [390, 370], [[700, 3]], 0.2 * v, 'sine', [3, 4]);
        this.call(t + 0.45, 0.55, [400, 380, 350], [[700, 3]], 0.22 * v, 'sine', [3, 4]);
        break;
      case 'elephant':
        this.call(t, 0.7, [420, 900, 720], [[1200, 3], [2600, 4]], 0.32 * v, 'sawtooth', [7, 18]);
        break;
      case 'redpanda':
        // the red panda's 'huff-quack' twitter
        for (const d of [0, 0.14, 0.28]) this.call(t + d, 0.1, [900, 1300], [[1800, 5]], 0.16 * v, 'triangle', [0, 0], [20, 0.3]);
        break;
      case 'whale':
        this.call(t, 1.6, [280, 620, 380, 520], [], 0.12 * v, 'sine', [4, 10]);
        this.call(t + 0.15, 1.4, [560, 1240, 760], [], 0.04 * v, 'sine', [4, 16]);
        break;
      case 'cow':
        this.call(t, 1.0, [150, 172, 128], [[480, 4], [1000, 6]], 0.48 * v, 'sawtooth', [5, 3]);
        break;
      case 'llama':
        this.call(t, 0.6, [340, 360, 300], [[700, 6], [1700, 7]], 0.26 * v, 'triangle', [6, 10], [12, 0.3]);
        break;
      case 'hedgehog':
        // busy little snuffles
        for (const d of [0, 0.12, 0.24, 0.42]) this.noiseSweep(t + d, 0.08, 1800, 900, 0.05 * v, 4);
        this.tone(1500, t + 0.55, 0.07, 0.025 * v, 'sine', 1900);
        break;
      case 'koala':
        this.call(t, 0.5, [95, 85], [[300, 3], [700, 4]], 0.45 * v, 'sawtooth', [0, 0], [16, 0.6]);
        this.noiseSweep(t + 0.1, 0.4, 400, 250, 0.05 * v, 2);
        break;
    }
  }

  play(name: Sfx, intensity = 1) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    // don't stack the same effect more than ~12x per second
    const nowMs = performance.now();
    if ((this.sfxLimiter.get(name) ?? 0) > nowMs - 80) return;
    this.sfxLimiter.set(name, nowMs);
    const t = ctx.currentTime + 0.01;
    const v = Math.min(Math.max(intensity, 0.2), 1.5);
    switch (name) {
      case 'select':
        this.bell(1318.5, t, 0.05 * v, 0.6, this.sfxBus!);
        break;
      case 'sparkle':
        this.arpeggio(t, [1760, 2349, 2637], 0.05, 0.03 * v, 0.8);
        break;
      case 'chime':
        this.arpeggio(t, [880, 1108.7, 1318.5, 1760], 0.07, 0.06 * v);
        break;
      case 'bloom':
        this.arpeggio(t, [587.33, 739.99, 880, 1174.66, 1479.98, 1760], 0.09, 0.07 * v, 2.4);
        this.tone(293.66, t, 2.2, 0.05 * v, 'triangle');
        break;
      case 'transform':
        this.noiseSweep(t, 0.6, 800, 7000, 0.12 * v, 3);
        this.arpeggio(t + 0.15, [1174.66, 1479.98, 1760], 0.06, 0.06 * v);
        break;
      case 'summon':
        this.noiseSweep(t, 1.1, 300, 5000, 0.12 * v, 2);
        this.arpeggio(t + 0.3, [440, 554.37, 659.25, 880, 1108.7], 0.08, 0.07 * v, 2.2);
        break;
      case 'whoosh':
        this.noiseSweep(t, 0.55, 2500, 500, 0.15 * v);
        break;
      case 'vanish':
        this.noiseSweep(t, 1.8, 400, 6000, 0.18 * v, 0.8);
        this.tone(220, t, 2.2, 0.06 * v, 'sawtooth', 55);
        this.arpeggio(t + 0.2, [1760, 1479.98, 1174.66, 880, 739.99], 0.12, 0.05 * v, 2);
        break;
      case 'appear':
        this.noiseSweep(t, 1.6, 6000, 400, 0.15 * v, 0.8);
        this.arpeggio(t + 0.3, [587.33, 739.99, 880, 1174.66, 1479.98], 0.12, 0.06 * v, 2);
        break;
      case 'burst':
        this.onPercussive?.(250);
        this.noiseSweep(t, 0.9, 5000, 300, 0.25 * v, 0.6);
        this.tone(110, t, 1.0, 0.12 * v, 'sine', 40);
        break;
      case 'tiara':
        this.arpeggio(t, [587.33, 739.99, 880, 1174.66, 1479.98, 1760, 2349.3], 0.1, 0.07 * v, 3);
        break;
      case 'clap':
        // a sound effect only — the mic ignores it, and the tiara needs the two-palm gesture
        this.onPercussive?.(900);
        this.clapHit(t, 0.55 * v);
        this.clapHit(t + 0.34, 0.6 * v);
        this.arpeggio(t + 0.45, [1174.66, 1479.98, 1760, 2349.3], 0.06, 0.035 * v, 1.6);
        break;
      case 'howl':
        // a wolf's howl: a long rising, then falling "oo-ooo", with a slow waver,
        // a quieter second voice a fifth up, and a wind gust under it
        this.call(t, 3.0, [240, 290, 470, 520, 505, 440, 310], [[650, 4], [1050, 6]], 0.24 * v, 'sawtooth', [5, 8]);
        this.call(t + 0.06, 2.9, [246, 297, 482, 533, 517, 451, 318], [[800, 5]], 0.1 * v, 'sawtooth', [5.5, 10]);
        this.call(t + 0.3, 2.6, [360, 435, 705, 780, 757, 660, 465], [[900, 5], [1500, 7]], 0.07 * v, 'triangle', [6, 12]);
        this.tone(60, t, 2.8, 0.08 * v, 'sine', 48);
        this.noiseSweep(t, 3.2, 300, 1400, 0.07 * v, 0.7);
        break;
      case 'snarl':
        // a deep, rolling growl that bares its teeth
        this.call(t, 1.2, [105, 140, 118, 90], [[600, 3], [1500, 4]], 0.3 * v, 'sawtooth', [0, 0], [36, 0.6]);
        this.tone(55, t, 1.1, 0.12 * v, 'sine', 44);
        this.noiseSweep(t + 0.05, 1.1, 1500, 500, 0.08 * v, 0.9);
        break;
      case 'vixen':
        // a celestial fox's cry: a bright, eerie call that rings like ice, twice, the
        // second softer, over a breath of polar wind and falling crystal bells
        this.call(t, 1.1, [640, 1180, 1020, 820], [[1400, 4], [2800, 6]], 0.12 * v, 'sawtooth', [7, 22]);
        this.call(t + 1.0, 0.9, [700, 1240, 980], [[1500, 4], [3000, 6]], 0.07 * v, 'sawtooth', [8, 26]);
        this.tone(1280, t + 0.05, 1.6, 0.025 * v, 'sine', 1920);
        this.noiseSweep(t, 2.4, 2200, 700, 0.05 * v, 0.7);
        this.arpeggio(t + 0.3, [2637, 2349.3, 3136, 2793.8, 3520], 0.16, 0.03 * v, 1.6);
        break;
      case 'leopard':
        // a snow leopard's call: a rough, moaning big-cat yowl ("mrrAOW-oh") with a growl
        // rolling under it and a second throat a little apart, then two breathy chuffs
        // (its friendly snort), over a breath of mountain wind
        this.onPercussive?.(2200);
        this.call(t, 1.5, [150, 230, 290, 250, 160], [[520, 3], [1150, 4], [2500, 6]], 0.3 * v, 'sawtooth', [5, 9], [30, 0.4]);
        this.call(t + 0.03, 1.4, [156, 240, 302, 258, 166], [[800, 4]], 0.12 * v, 'sawtooth', [6, 11], [33, 0.3]);
        this.tone(62, t, 1.3, 0.1 * v, 'sine', 48);
        this.noiseSweep(t + 1.55, 0.16, 1800, 700, 0.12 * v, 1.1);
        this.noiseSweep(t + 1.85, 0.14, 1700, 650, 0.09 * v, 1.1);
        this.noiseSweep(t, 2.2, 900, 400, 0.04 * v, 0.6);
        break;
      case 'stag':
        // a red stag's roar, deep and guttural, ringing through the forest, then the
        // ancient horn and wind chimes of the guardian's magic
        this.call(t, 1.9, [105, 175, 160, 92], [[420, 3], [1100, 4]], 0.32 * v, 'sawtooth', [3, 4], [22, 0.38]);
        this.call(t + 0.05, 1.8, [110, 184, 168, 97], [[700, 4]], 0.14 * v, 'sawtooth', [4, 5], [25, 0.3]);
        this.tone(52, t, 1.8, 0.12 * v, 'sine', 46);
        this.tone(147, t + 1.2, 2, 0.06 * v, 'triangle');
        this.tone(196, t + 1.35, 1.8, 0.04 * v, 'sine');
        this.arpeggio(t + 1.4, [1175, 1568, 1319, 1760, 2093], 0.13, 0.04 * v, 1.8);
        break;
      case 'applause': {
        // a small audience: many claps, swelling in then dying away
        this.onPercussive?.(5000);
        for (let i = 0; i < 70; i++) {
          const at = Math.random() * 4.2;
          const env = Math.max(0.03, Math.min(1, at / 0.6) * (1 - Math.max(0, at - 2.6) / 1.6));
          this.clapHit(t + at, (0.12 + Math.random() * 0.22) * env * v);
        }
        this.arpeggio(t + 0.2, [587.33, 739.99, 880, 1174.66, 1479.98, 1760], 0.1, 0.05 * v, 3);
        break;
      }
      case 'portal':
        this.tone(73.4, t, 3, 0.12 * v, 'sine', 110);
        this.noiseSweep(t, 2.5, 200, 2400, 0.08 * v, 4);
        break;
      case 'heart':
        this.arpeggio(t, [587.33, 739.99, 880, 1108.7], 0.12, 0.07 * v, 2.5);
        this.tone(146.83, t, 2.5, 0.07 * v, 'triangle');
        break;
      case 'flutter':
        this.noiseSweep(t, 0.25, 3000, 6000, 0.04 * v, 6);
        break;
      case 'stars':
        this.arpeggio(t, [2349.3, 1760, 2637, 3135.9, 2093], 0.035, 0.035 * v, 1);
        break;
      case 'element':
        this.noiseSweep(t, 0.7, 600, 3000, 0.08 * v, 2);
        break;
      case 'zap':
        this.onPercussive?.(200);
        this.noiseSweep(t, 0.25, 6000, 1500, 0.12 * v, 0.7);
        this.tone(880, t, 0.2, 0.04 * v, 'square', 220);
        break;
      case 'giggle':
        // the fairy's laugh: quick bright blips falling in pitch, with a wobble
        for (let i = 0; i < 6; i++) this.tone(1650 - i * 95 + (i % 2) * 120, t + i * 0.075, 0.08, 0.03 * v, 'sine', 1500 - i * 95);
        break;
      case 'poke':
        this.bell(2637, t, 0.05 * v, 0.35, this.sfxBus!);
        this.bell(3520, t + 0.09, 0.035 * v, 0.3, this.sfxBus!);
        break;
      case 'chirp':
        this.tone(1320, t, 0.09, 0.025 * v, 'sine', 1760);
        this.tone(1760, t + 0.08, 0.1, 0.022 * v, 'sine', 2350);
        break;
      case 'gasp':
        this.tone(900, t, 0.22, 0.03 * v, 'triangle', 1650);
        this.noiseSweep(t, 0.2, 3000, 6000, 0.03 * v, 3);
        break;
      case 'hat-pop':
        this.onPercussive?.(200);
        this.noiseSweep(t, 0.08, 2500, 900, 0.22 * v, 1.2);
        this.tone(520, t, 0.12, 0.08 * v, 'sine', 1300);
        this.arpeggio(t + 0.08, [1760, 2349.3, 2637], 0.04, 0.03 * v, 0.7);
        break;
      case 'poof':
        this.noiseSweep(t, 0.4, 1500, 300, 0.12 * v, 0.8);
        break;
      case 'hat-fail':
        // sputter… clunk… and a sad slide whistle
        this.onPercussive?.(800);
        for (let i = 0; i < 5; i++) this.noiseSweep(t + i * 0.09, 0.07, 1800, 600, 0.12 * v, 2);
        this.tone(90, t + 0.5, 0.25, 0.18 * v, 'sine', 45);
        this.tone(1300, t + 0.7, 1.1, 0.05 * v, 'sine', 180);
        break;
      case 'phoenix':
        this.call(t, 1.1, [1100, 2300, 1700, 2100], [[2200, 3]], 0.14 * v, 'sawtooth', [11, 60]);
        this.noiseSweep(t, 1.6, 400, 5000, 0.12 * v, 0.6);
        this.arpeggio(t + 0.4, [587.33, 880, 1174.66, 1760, 2349.3], 0.1, 0.05 * v, 2.5);
        break;
      case 'dragon':
        this.onPercussive?.(1600);
        // a roar from a great chest: two throats a little apart, a growl shaking through
        // them (the vowel opening "a-AAH-oh"), a rumble under the floor, and a fiery breath
        this.call(t, 2.3, [78, 150, 128, 62], [[420, 2.5], [900, 3], [2400, 5]], 0.4 * v, 'sawtooth', [4, 5], [27, 0.42]);
        this.call(t + 0.04, 2.2, [83, 160, 136, 66], [[520, 3], [1300, 4]], 0.26 * v, 'sawtooth', [5, 7], [31, 0.35]);
        this.tone(46, t, 2.2, 0.24 * v, 'sine', 31);
        this.noiseSweep(t + 0.1, 2.1, 2600, 260, 0.2 * v, 0.6);
        this.noiseSweep(t + 1.4, 1.6, 700, 120, 0.08 * v, 0.5);
        break;
      case 'boo':
        // a soft, friendly "boo!" — a round vowel that slides down, no scary rumble
        this.call(t, 0.55, [420, 520, 330], [[600, 4], [1000, 6]], 0.16 * v, 'triangle', [6, 18]);
        this.arpeggio(t + 0.35, [1318.5, 1567.98, 2093], 0.05, 0.025 * v, 0.6);
        break;
      case 'ghost-woo':
        // a playful "woooOOOooo" with a wobbly vibrato
        this.call(t, 1.3, [300, 460, 620, 380], [[700, 5], [1100, 7]], 0.08 * v, 'sine', [9, 35]);
        break;
      case 'filter':
        this.noiseSweep(t, 0.18, 4000, 9000, 0.04 * v, 2);
        this.arpeggio(t + 0.04, [1567.98, 2093, 2637], 0.05, 0.035 * v, 0.6);
        break;
      case 'flap':
        this.noiseSweep(t, 0.22, 900, 300, 0.07 * v, 1);
        break;
      case 'vortex':
        // a rising, roaring swirl of power
        this.onPercussive?.(2600);
        this.noiseSweep(t, 2.6, 120, 2400, 0.18 * v, 0.6);
        this.tone(55, t, 2.6, 0.18 * v, 'sawtooth', 110);
        this.tone(82.4, t + 0.3, 2.3, 0.08 * v, 'triangle', 165);
        break;
      case 'serpent':
        // a deep, singing call (whale-like glides) over a wash of surf
        this.onPercussive?.(2200);
        this.noiseSweep(t, 2.6, 300, 900, 0.1 * v, 0.5);
        this.call(t, 2.8, [104, 156, 140, 92], [[480, 5], [1050, 7]], 0.2 * v, 'sawtooth', [3.5, 6]);
        this.call(t + 0.06, 2.6, [208, 312, 280, 184], [[900, 6]], 0.07 * v, 'triangle', [4, 9]);
        this.tone(52, t, 2.6, 0.14 * v, 'sine', 46);
        this.tone(196, t + 1.1, 1.5, 0.08 * v, 'triangle', 146.8);
        this.arpeggio(t + 0.8, [1568, 2093, 1760, 2349.3, 2637], 0.18, 0.025 * v, 1.2);
        break;
      case 'guardian':
        // a soft, ancient horn swelling under a shimmer of wind chimes
        this.onPercussive?.(2400);
        this.tone(98, t, 2.2, 0.1 * v, 'sawtooth', 110);
        this.tone(147, t + 0.15, 2, 0.07 * v, 'triangle');
        this.tone(196, t + 0.3, 1.8, 0.05 * v, 'sine');
        this.arpeggio(t + 0.6, [1175, 1568, 1319, 1760, 2093], 0.13, 0.05 * v, 1.8);
        break;
      case 'thunder':
        // a sharp crack, then a long rolling rumble
        this.onPercussive?.(1800);
        this.noiseSweep(t, 0.12, 6000, 2500, 0.25 * v, 1.5);
        this.noiseSweep(t + 0.05, 1.9, 900, 50, 0.3 * v, 0.4);
        this.tone(42, t + 0.05, 1.6, 0.16 * v, 'sine', 30);
        break;
      case 'chant':
        // a hushed, sparkling incantation: a soft pad under rising bells
        this.onPercussive?.(3200);
        this.tone(220, t, 3.2, 0.05 * v, 'triangle', 247);
        this.tone(330, t + 0.2, 3, 0.035 * v, 'sine', 370);
        this.arpeggio(t + 0.1, [880, 1047, 1175, 1319, 1568, 1760, 2093, 2349], 0.32, 0.045 * v, 1.4);
        break;
      case 'cosmos':
        // the universe blooms: a great whoosh and a shimmering major chord
        this.onPercussive?.(2600);
        this.noiseSweep(t, 1.6, 200, 6000, 0.2 * v, 0.7);
        this.tone(65.4, t, 2.4, 0.14 * v, 'sine', 98);
        this.arpeggio(t + 0.25, [523, 659, 784, 1047, 1319, 1568], 0.06, 0.07 * v, 2.6);
        break;
      case 'petal':
        // a petal falls: one soft, high bell and a breath of air
        this.bell(1568, t, 0.05 * v, 2.2, this.sfxBus!);
        this.bell(2093, t + 0.12, 0.025 * v, 1.8, this.sfxBus!);
        this.noiseSweep(t, 0.5, 2400, 1200, 0.015 * v, 1);
        break;
      case 'lantern':
        // the flame catches: a soft breath of fire and a warm bell
        this.noiseSweep(t, 0.6, 400, 1400, 0.03 * v, 0.7);
        this.bell(784, t + 0.15, 0.04 * v, 2.4, this.sfxBus!);
        this.bell(1175, t + 0.3, 0.025 * v, 2.2, this.sfxBus!);
        break;
      case 'glitch':
        // a magic malfunction: crackles and a wobbly square wave
        this.noiseSweep(t, 0.5, 3000, 400, 0.05 * v, 6);
        this.tone(220, t, 0.12, 0.03 * v, 'square', 880);
        this.tone(660, t + 0.15, 0.12, 0.03 * v, 'square', 110);
        this.tone(330, t + 0.32, 0.15, 0.025 * v, 'sawtooth', 990);
        break;
      case 'fizzle':
        // pfffft… and a sad little slide down
        this.noiseSweep(t, 0.7, 1800, 300, 0.05 * v, 0.8);
        this.tone(440, t + 0.35, 0.9, 0.04 * v, 'triangle', 180);
        break;
      case 'festival':
        // a lantern floats away: a slow, warm rising chord
        [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => this.bell(f, t + i * 0.22, 0.035 * v, 3.2, this.sfxBus!));
        [130.8, 196].forEach((f) => this.tone(f, t, 3.5, 0.025 * v, 'triangle', f));
        break;
      case 'rain':
        // a soft wash of rain (repeated while it rains) with a few drops pattering
        this.noiseSweep(t, 4.2, 5200, 3800, 0.018 * v, 0.5);
        for (let i = 0; i < 6; i++) this.bell(2200 + Math.random() * 1800, t + Math.random() * 3.8, 0.006 * v, 0.25, this.sfxBus!);
        break;
      case 'castle':
        // the castle wakes: a deep, warm organ chord swelling in
        this.onPercussive?.(3500);
        [65.4, 98, 130.8, 155.6, 196].forEach((f, i) => this.tone(f, t + i * 0.08, 3.4, 0.05 * v, i % 2 ? 'triangle' : 'sawtooth', f));
        this.noiseSweep(t, 2.5, 200, 900, 0.04 * v, 0.6);
        break;
      case 'thorns':
        // the curse: a low, dissonant drone and the creak and rustle of vines growing
        this.tone(55, t, 3.2, 0.12 * v, 'sawtooth', 49);
        this.tone(58.3, t, 3.2, 0.08 * v, 'sawtooth', 52);
        this.noiseSweep(t, 2.8, 300, 1400, 0.06 * v, 3);
        for (let i = 0; i < 7; i++) this.tone(140 + Math.random() * 90, t + 0.2 + i * 0.36, 0.22, 0.03 * v, 'square', 90 + Math.random() * 40);
        break;
      case 'heartbeat':
        // lub-dub
        this.tone(62, t, 0.16, 0.3 * v, 'sine', 40);
        this.tone(58, t + 0.24, 0.2, 0.24 * v, 'sine', 38);
        break;
      case 'thornburst':
        // the thorns shatter into petals: a crack, a rushing whoosh, a bright chime
        this.onPercussive?.(1500);
        this.noiseSweep(t, 0.12, 4000, 1200, 0.3 * v, 1.5);
        this.noiseSweep(t + 0.05, 1.1, 600, 6000, 0.14 * v, 0.8);
        this.tone(48, t, 1.2, 0.25 * v, 'sine', 32);
        this.arpeggio(t + 0.2, [784, 1047, 1319, 1568, 2093], 0.07, 0.05 * v, 2);
        break;
      case 'crack':
        // eggshell giving way: two dry clicks and a tiny creak
        this.noiseSweep(t, 0.05, 5200, 2600, 0.2 * v, 3);
        this.noiseSweep(t + 0.07, 0.04, 4200, 2000, 0.14 * v, 3);
        this.tone(170, t, 0.09, 0.04 * v, 'square', 95);
        break;
      case 'hatch':
        // the shell bursts, a shower of clicks, then a sparkle of bells
        this.onPercussive?.(1500);
        this.noiseSweep(t, 0.35, 3200, 600, 0.22 * v, 1.2);
        for (let i = 0; i < 6; i++) this.noiseSweep(t + 0.05 + i * 0.045, 0.03, 5000, 2500, 0.1 * v, 3);
        this.arpeggio(t + 0.15, [1047, 1319, 1568, 2093, 2637], 0.07, 0.05 * v, 1.6);
        break;
      case 'baby':
        // a baby dragon's squeak: a rising chirp, a little purr
        this.tone(700, t, 0.16, 0.06 * v, 'triangle', 1180);
        this.tone(1150, t + 0.14, 0.24, 0.05 * v, 'triangle', 820);
        this.noiseSweep(t, 0.3, 1800, 1100, 0.03 * v, 2);
        break;
      case 'sneeze':
        this.noiseSweep(t, 0.06, 1500, 3000, 0.05 * v, 1.5);
        this.noiseSweep(t + 0.08, 0.22, 2600, 6500, 0.12 * v, 1.2);
        this.tone(950, t + 0.08, 0.12, 0.035 * v, 'triangle', 1500);
        break;
      case 'slash':
        this.onPercussive?.(500);
        this.noiseSweep(t, 0.28, 7000, 900, 0.22 * v, 2.5);
        this.tone(1800, t, 0.2, 0.05 * v, 'sine', 400);
        break;
      case 'awaken':
        // a cinematic swell: a deep boom, then a bright rising chord
        this.onPercussive?.(3000);
        this.tone(40, t, 2.2, 0.32 * v, 'sine', 30);
        this.noiseSweep(t, 1.2, 300, 80, 0.2 * v, 0.7);
        CHORDS[0].forEach((f, i) => this.tone(f, t + 0.25 + i * 0.06, 3.2, 0.05 * v, 'triangle', f * 2));
        this.arpeggio(t + 0.6, [440, 659.25, 880, 1318.5, 1760], 0.12, 0.05 * v, 2.5);
        break;
      case 'finale':
        this.onPercussive?.(400);
        CHORDS[0].forEach((f) => this.tone(f, t, 6, 0.08 * v, 'triangle'));
        this.arpeggio(t + 0.4, [587.33, 739.99, 880, 1174.66, 1479.98, 1760, 2349.3, 2959.96], 0.11, 0.07 * v, 3.5);
        this.noiseSweep(t, 3, 200, 8000, 0.1 * v, 0.7);
        break;
    }
  }

  dispose() {
    this.stopMusic();
    const ctx = this.ctx;
    this.ctx = null;
    void ctx?.close().catch(() => undefined);
  }
}

/** One shared engine: the welcome screen and the show use the same context. */
export const sound = new SoundEngine();
