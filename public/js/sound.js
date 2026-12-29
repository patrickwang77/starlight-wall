// Lightweight Web Audio API sound synthesizer — muted by default, zero external assets

export class SoundEngine {
  constructor() {
    this.enabled = false;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(next) {
    this.enabled = Boolean(next);
    if (this.enabled) {
      this.ensureContext();
    }
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  playEffect(effect) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    switch (effect) {
      case "firework":
        this.playFirework(ctx, now);
        break;
      case "particle":
        this.playChimeArpeggio(ctx, now, [523.25, 659.25, 783.99, 1046.5], 0.11, 0.045);
        break;
      case "lantern":
        this.playChimeArpeggio(ctx, now, [392.0, 440.0, 523.25, 659.25], 0.24, 0.035);
        break;
      case "drone":
        this.playSoftChord(ctx, now, [220, 329.63, 440], 1.2, 0.025);
        break;
      case "neon":
        this.playNeonIgnition(ctx, now);
        break;
      case "meteor":
        this.playMeteorWhoosh(ctx, now);
        break;
      default:
        this.playChimeArpeggio(ctx, now, [523.25, 659.25, 783.99], 0.12, 0.04);
    }
  }

  playFirework(ctx, now) {
    // Launch whoosh
    this.playNoiseBurst(ctx, now, 0.55, 600, 2000, 0.03);
    // Soft pops timed with bursts
    [0.95, 1.25, 1.55].forEach((offset, i) => {
      this.playNoiseBurst(ctx, now + offset, 0.48, 220 + i * 90, 80, 0.065);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(150 - i * 18, now + offset);
      osc.frequency.exponentialRampToValueAtTime(38, now + offset + 0.35);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.38);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.4);
    });
  }

  playChimeArpeggio(ctx, now, notes, spacing, peakGain) {
    notes.forEach((freq, idx) => {
      const start = now + idx * spacing;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.2);
    });
  }

  playSoftChord(ctx, now, freqs, duration, peakGain) {
    freqs.forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    });
  }

  playNeonIgnition(ctx, now) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.7);
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.15);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.75);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  playMeteorWhoosh(ctx, now) {
    this.playNoiseBurst(ctx, now + 0.1, 0.9, 1800, 350, 0.04);
    this.playChimeArpeggio(ctx, now + 0.45, [880, 1174.66, 1318.51], 0.09, 0.03);
  }

  playNoiseBurst(ctx, start, duration, startFreq, endFreq, peakGain) {
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(startFreq, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.02);
  }
}
