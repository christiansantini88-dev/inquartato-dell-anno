import type { AssetManifest } from './assets';
import type { SfxId } from './types';

const MUTE_KEY = 'inquartato-dell-anno:mute';

interface ToneStep {
  freq: number;
  dur: number;
  delay: number;
  type: OscillatorType;
  gain: number;
}

const SYNTH: Record<SfxId, ToneStep[]> = {
  ui: [{ freq: 520, dur: 0.05, delay: 0, type: 'square', gain: 0.05 }],
  pause: [
    { freq: 340, dur: 0.07, delay: 0, type: 'square', gain: 0.05 },
    { freq: 220, dur: 0.09, delay: 0.06, type: 'square', gain: 0.05 },
  ],
  eatFat: [
    { freq: 330, dur: 0.07, delay: 0, type: 'square', gain: 0.07 },
    { freq: 494, dur: 0.1, delay: 0.06, type: 'square', gain: 0.07 },
  ],
  eatHealthy: [
    { freq: 392, dur: 0.08, delay: 0, type: 'square', gain: 0.05 },
    { freq: 247, dur: 0.12, delay: 0.07, type: 'triangle', gain: 0.05 },
  ],
  start: [
    { freq: 262, dur: 0.08, delay: 0, type: 'square', gain: 0.06 },
    { freq: 330, dur: 0.08, delay: 0.09, type: 'square', gain: 0.06 },
    { freq: 392, dur: 0.08, delay: 0.18, type: 'square', gain: 0.06 },
    { freq: 523, dur: 0.14, delay: 0.27, type: 'square', gain: 0.07 },
  ],
  win: [
    { freq: 392, dur: 0.1, delay: 0, type: 'square', gain: 0.07 },
    { freq: 523, dur: 0.1, delay: 0.11, type: 'square', gain: 0.07 },
    { freq: 659, dur: 0.1, delay: 0.22, type: 'square', gain: 0.07 },
    { freq: 784, dur: 0.22, delay: 0.33, type: 'square', gain: 0.08 },
  ],
};

export class RetroAudio {
  private context: AudioContext | null = null;
  private buffers = new Map<SfxId, AudioBuffer>();
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  async load(manifest: AssetManifest): Promise<void> {
    const jobs = (Object.entries(manifest.audio) as [SfxId, string[]][]).map(async ([id, sources]) => {
      const buffer = await this.decodeFirst(sources ?? []);
      if (buffer) this.buffers.set(id, buffer);
    });
    await Promise.all(jobs);
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx?.state === 'suspended') {
      void ctx.resume();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // The button still works for this session.
    }
    return this.muted;
  }

  play(id: SfxId): void {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const recorded = this.buffers.get(id);
    if (recorded) {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = 0.8;
      source.buffer = recorded;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      return;
    }

    const now = ctx.currentTime + 0.01;
    for (const step of SYNTH[id]) {
      this.tone(ctx, step, now + step.delay);
    }
  }

  private ensure(): AudioContext | null {
    if (this.context) return this.context;
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      this.context = new Ctx();
      return this.context;
    } catch {
      return null;
    }
  }

  private tone(ctx: AudioContext, step: ToneStep, when: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = step.type;
    osc.frequency.setValueAtTime(step.freq, when);
    gain.gain.setValueAtTime(step.gain, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + step.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + step.dur + 0.02);
  }

  private async decodeFirst(sources: readonly string[]): Promise<AudioBuffer | null> {
    for (const src of sources) {
      try {
        const response = await fetch(src);
        if (!response.ok) continue;
        const data = await response.arrayBuffer();
        const ctx = this.ensure();
        if (!ctx) return null;
        return await ctx.decodeAudioData(data.slice(0));
      } catch {
        // Try the next extension. A 404 or a non-audio body is a miss.
      }
    }
    return null;
  }
}
