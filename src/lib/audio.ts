import type { SoundTheme } from '../types';

/**
 * Zero-dependency studio-grade Web Audio API synthesizer for Noel Wheel.
 * Generates tactile mechanical peg ticks, launch whooshes, suspense chimes,
 * wax-seal breaks, and lush holiday celesta fanfare chords.
 */
class SalonAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private theme: SoundTheme = 'classic';
  private volume = 0.72;
  private lastTickTime = 0;

  public configure(theme: SoundTheme, volume: number) {
    this.theme = theme;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.theme === 'muted' ? 0 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public unlock() {
    if (this.theme === 'muted') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      // Subtle warm salon echo bus for chimes & fanfare
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.23;

      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.24;

      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2600;

      const delayWet = this.ctx.createGain();
      delayWet.gain.value = 0.28;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(delayWet);
      delayWet.connect(this.masterGain);

      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Tactile peg-hit sound scaled by angular speed (0 = slow final tick, 1 = fast blur)
   */
  public playTick(speedNorm: number, isFinalTicks = false) {
    if (this.theme === 'muted' || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Prevent harsh overlapping buzz at ultra-high spin velocity
    if (now - this.lastTickTime < 0.028) return;
    this.lastTickTime = now;

    const clamped = Math.max(0, Math.min(1, speedNorm));

    if (this.theme === 'musicbox') {
      // Delicate wooden ratchet + tiny crystalline music-box tine
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const note = scale[Math.floor((1 - clamped) * (scale.length - 1)) % scale.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note * (isFinalTicks ? 1.5 : 1), now);

      const amp = 0.07 + (1 - clamped) * 0.05;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinalTicks ? 0.24 : 0.09));

      osc.connect(gain);
      gain.connect(this.masterGain);
      if (isFinalTicks && this.delayNode) {
        gain.connect(this.delayNode);
      }

      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    // Classic Salon: rich wooden/brass mechanical click
    // 1. Pitched mahogany/brass transient
    const bodyOsc = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    const baseFreq = isFinalTicks ? 520 : 390 + clamped * 290;
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(baseFreq * 1.45, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.032);

    const bodyAmp = (isFinalTicks ? 0.16 : 0.09 + (1 - clamped) * 0.05);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(bodyAmp, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.05);

    // 2. Crisp mechanical snap impulse from filtered noise
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800 + clamped * 1600;
      filter.Q.value = 3.2;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.11 + (1 - clamped) * 0.04, now + 0.0015);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);

      const offset = Math.random() * 0.25;
      noise.start(now, offset, 0.035);
    }

    // 3. Soft golden brass ping when very close to stopping
    if (isFinalTicks) {
      const bell = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(1318.5, now); // E6 gentle anticipation ping
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.linearRampToValueAtTime(0.035, now + 0.004);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      bell.connect(bGain);
      bGain.connect(this.masterGain);
      if (this.delayNode) bGain.connect(this.delayNode);
      bell.start(now);
      bell.stop(now + 0.24);
    }
  }

  /**
   * Soft satin air swell when the wheel is released
   */
  public playSpinLaunch() {
    this.unlock();
    if (this.theme === 'muted' || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(1150, now + 0.22);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.55);
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, 0, 0.6);
    }

    // Subtle warm rising chime
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(392.0, now);
    osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.26);
    oGain.gain.setValueAtTime(0.0001, now);
    oGain.gain.linearRampToValueAtTime(0.06, now + 0.04);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    if (this.delayNode) oGain.connect(this.delayNode);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /**
   * Lush holiday celesta / brass bell arpeggio when a Secret Santa winner lands
   */
  public playWinnerFanfare() {
    this.unlock();
    if (this.theme === 'muted' || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Warm C major 9 holiday bell arpeggio
    const notes =
      this.theme === 'musicbox'
        ? [523.25, 659.25, 783.99, 987.77, 1046.5, 1174.66, 1318.51, 1567.98]
        : [261.63, 392.0, 493.88, 523.25, 659.25, 783.99, 987.77, 1174.66];

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * (this.theme === 'musicbox' ? 0.085 : 0.072);

      // Fundamental chime tone
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const peak = (this.theme === 'musicbox' ? 0.1 : 0.115) * (i === notes.length - 1 ? 1.2 : 0.9);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);

      osc.connect(gain);
      gain.connect(this.masterGain);
      if (this.delayNode) gain.connect(this.delayNode);
      osc.start(t);
      osc.stop(t + 1.45);

      // Delicate crystalline harmonic overtone (celesta sheen)
      const overtone = this.ctx.createOscillator();
      const oGain = this.ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.0, t);

      oGain.gain.setValueAtTime(0.0001, t);
      oGain.gain.linearRampToValueAtTime(peak * 0.24, t + 0.006);
      oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

      overtone.connect(oGain);
      oGain.connect(this.masterGain);
      overtone.start(t);
      overtone.stop(t + 0.45);
    });

    // Subtle warm shimmer burst (champagne sparkle)
    if (this.noiseBuffer) {
      const shimmer = this.ctx.createBufferSource();
      shimmer.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 5200;

      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, now);
      sGain.gain.linearRampToValueAtTime(0.035, now + 0.08);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      shimmer.connect(filter);
      filter.connect(sGain);
      sGain.connect(this.masterGain);
      shimmer.start(now, 0, 0.58);
    }
  }

  /**
   * Subtle wax-seal reveal chime when unmasking a private Secret Santa match
   */
  public playRevealSeal() {
    this.unlock();
    if (this.theme === 'muted' || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(gain);
      gain.connect(this.masterGain);
      if (this.delayNode) gain.connect(this.delayNode);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  /**
   * Crisp UI feedback click
   */
  public playClick() {
    this.unlock();
    if (this.theme === 'muted' || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.025);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.035);
  }
}

export const audioEngine = new SalonAudioEngine();
