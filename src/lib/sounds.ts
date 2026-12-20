/**
 * Tactile Web Audio API synthesizer crafted to evoke Chess.com's crisp,
 * warm wooden piece acoustics without relying on external copyrighted audio files.
 */

export type SoundKind =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'gameStart'
  | 'gameEnd'
  | 'brilliant'
  | 'great'
  | 'blunder'
  | 'correct'
  | 'wrong'
  | 'select';

class ChessSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer) {
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.12);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private jitter(amount = 0.045): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  private woodKnock(
    ctx: AudioContext,
    startTime: number,
    options: {
      bodyFreq: number;
      bodyEndFreq: number;
      clickFreq: number;
      volume: number;
      decay: number;
    }
  ) {
    const j = this.jitter();

    // Warm hollow wood body resonance
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(options.bodyFreq * j, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(45, options.bodyEndFreq * j), startTime + options.decay);

    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(options.volume, startTime + 0.003);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.decay);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + options.decay + 0.02);

    // Subtle secondary rim resonance (gives authentic wooden board character)
    const rim = ctx.createOscillator();
    const rimGain = ctx.createGain();
    rim.type = 'sine';
    rim.frequency.setValueAtTime(options.bodyFreq * 2.15 * j, startTime);
    rim.frequency.exponentialRampToValueAtTime(options.bodyEndFreq * 1.45 * j, startTime + options.decay * 0.65);

    rimGain.gain.setValueAtTime(0.0001, startTime);
    rimGain.gain.linearRampToValueAtTime(options.volume * 0.34, startTime + 0.002);
    rimGain.gain.exponentialRampToValueAtTime(0.0001, startTime + options.decay * 0.65);

    rim.connect(rimGain);
    rimGain.connect(ctx.destination);
    rim.start(startTime);
    rim.stop(startTime + options.decay + 0.01);

    // Crisp transient tap from filtered noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(options.clickFreq * j, startTime);
      filter.Q.setValueAtTime(2.6, startTime);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, startTime);
      nGain.gain.linearRampToValueAtTime(options.volume * 0.72, startTime + 0.0015);
      nGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.032);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(startTime);
      noise.stop(startTime + 0.045);
    }
  }

  private chime(
    ctx: AudioContext,
    startTime: number,
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine'
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public play(kind: SoundKind) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + 0.002;

    switch (kind) {
      case 'select':
        this.woodKnock(ctx, t, {
          bodyFreq: 310,
          bodyEndFreq: 180,
          clickFreq: 1800,
          volume: 0.075,
          decay: 0.038,
        });
        break;

      case 'move':
        this.woodKnock(ctx, t, {
          bodyFreq: 215,
          bodyEndFreq: 96,
          clickFreq: 1280,
          volume: 0.25,
          decay: 0.068,
        });
        break;

      case 'capture':
        this.woodKnock(ctx, t, {
          bodyFreq: 295,
          bodyEndFreq: 86,
          clickFreq: 1750,
          volume: 0.28,
          decay: 0.055,
        });
        this.woodKnock(ctx, t + 0.032, {
          bodyFreq: 185,
          bodyEndFreq: 72,
          clickFreq: 960,
          volume: 0.22,
          decay: 0.078,
        });
        break;

      case 'castle':
        this.woodKnock(ctx, t, {
          bodyFreq: 225,
          bodyEndFreq: 100,
          clickFreq: 1320,
          volume: 0.22,
          decay: 0.06,
        });
        this.woodKnock(ctx, t + 0.088, {
          bodyFreq: 200,
          bodyEndFreq: 90,
          clickFreq: 1180,
          volume: 0.24,
          decay: 0.068,
        });
        break;

      case 'check':
        this.woodKnock(ctx, t, {
          bodyFreq: 250,
          bodyEndFreq: 105,
          clickFreq: 1620,
          volume: 0.25,
          decay: 0.065,
        });
        this.chime(ctx, t + 0.015, 587.33, 0.19, 0.09, 'triangle');
        this.chime(ctx, t + 0.065, 880, 0.22, 0.07, 'sine');
        break;

      case 'promote':
        this.woodKnock(ctx, t, {
          bodyFreq: 230,
          bodyEndFreq: 105,
          clickFreq: 1450,
          volume: 0.22,
          decay: 0.06,
        });
        this.chime(ctx, t + 0.02, 523.25, 0.18, 0.08, 'triangle');
        this.chime(ctx, t + 0.08, 659.25, 0.2, 0.08, 'triangle');
        this.chime(ctx, t + 0.14, 783.99, 0.28, 0.09, 'sine');
        break;

      case 'brilliant':
        this.woodKnock(ctx, t, {
          bodyFreq: 245,
          bodyEndFreq: 105,
          clickFreq: 1550,
          volume: 0.22,
          decay: 0.06,
        });
        this.chime(ctx, t + 0.02, 659.25, 0.22, 0.08, 'sine');
        this.chime(ctx, t + 0.08, 880, 0.24, 0.08, 'sine');
        this.chime(ctx, t + 0.14, 1318.5, 0.36, 0.07, 'sine');
        break;

      case 'great':
        this.woodKnock(ctx, t, {
          bodyFreq: 225,
          bodyEndFreq: 98,
          clickFreq: 1380,
          volume: 0.22,
          decay: 0.062,
        });
        this.chime(ctx, t + 0.025, 587.33, 0.2, 0.065, 'sine');
        this.chime(ctx, t + 0.09, 783.99, 0.25, 0.065, 'sine');
        break;

      case 'correct':
        this.woodKnock(ctx, t, {
          bodyFreq: 220,
          bodyEndFreq: 102,
          clickFreq: 1350,
          volume: 0.21,
          decay: 0.058,
        });
        this.chime(ctx, t + 0.03, 523.25, 0.16, 0.065, 'triangle');
        this.chime(ctx, t + 0.09, 659.25, 0.22, 0.07, 'sine');
        break;

      case 'wrong':
      case 'blunder':
        this.woodKnock(ctx, t, {
          bodyFreq: 155,
          bodyEndFreq: 68,
          clickFreq: 760,
          volume: 0.24,
          decay: 0.09,
        });
        this.chime(ctx, t + 0.02, 233.08, 0.18, 0.06, 'sawtooth');
        this.chime(ctx, t + 0.1, 185, 0.26, 0.055, 'triangle');
        break;

      case 'gameStart':
        this.chime(ctx, t, 392, 0.16, 0.07, 'triangle');
        this.chime(ctx, t + 0.08, 523.25, 0.22, 0.075, 'triangle');
        break;

      case 'gameEnd':
        this.woodKnock(ctx, t, {
          bodyFreq: 210,
          bodyEndFreq: 90,
          clickFreq: 1200,
          volume: 0.24,
          decay: 0.07,
        });
        this.chime(ctx, t + 0.04, 523.25, 0.28, 0.07, 'triangle');
        this.chime(ctx, t + 0.12, 659.25, 0.34, 0.065, 'sine');
        this.chime(ctx, t + 0.22, 783.99, 0.45, 0.07, 'sine');
        break;
    }
  }
}

export const soundEngine = new ChessSoundEngine();
