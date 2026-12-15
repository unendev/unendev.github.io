/**
 * Web Audio API 零依赖合成音效，支持一键静音与老板键瞬断。
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted && this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  playTone(freq, endFreq, duration, type = 'sine', gainVal = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  coin(combo = 1) {
    const base = 580 + Math.min(combo, 10) * 45;
    this.playTone(base, base * 1.35, 0.11, 'triangle', 0.1);
  }

  powerup() {
    this.playTone(440, 880, 0.18, 'sine', 0.12);
    setTimeout(() => this.playTone(660, 1120, 0.16, 'triangle', 0.1), 60);
  }

  jump() {
    this.playTone(260, 520, 0.14, 'sine', 0.1);
  }

  boost() {
    this.playTone(220, 740, 0.32, 'sawtooth', 0.08);
  }

  hit() {
    this.playTone(170, 55, 0.24, 'square', 0.14);
  }

  shieldBreak() {
    this.playTone(520, 220, 0.22, 'triangle', 0.12);
  }

  gameover() {
    this.playTone(300, 95, 0.45, 'sawtooth', 0.14);
  }
}
