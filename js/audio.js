// Procedural Web Audio SFX — never auto-plays; unlocked only after user gesture.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
  }

  unlock() {
    if (this.unlocked) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      this.unlocked = true;
    } catch {
      // Ignore if audio unavailable
    }
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.14) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playGrab() {
    this._tone(210, 460, 0.14, 'triangle', 0.12);
  }

  playThrow() {
    this._tone(520, 120, 0.18, 'sawtooth', 0.13);
  }

  playImpact(heavy = false) {
    this._tone(heavy ? 130 : 220, 38, heavy ? 0.24 : 0.14, 'square', heavy ? 0.18 : 0.11);
  }

  playDodge() {
    this._tone(340, 680, 0.12, 'sine', 0.09);
  }

  playTelegraph() {
    this._tone(720, 960, 0.1, 'triangle', 0.08);
  }

  playPlayerHurt() {
    this._tone(160, 55, 0.2, 'sawtooth', 0.16);
  }

  playBurst() {
    this._tone(90, 32, 0.55, 'sawtooth', 0.22);
    this._tone(320, 920, 0.45, 'triangle', 0.14);
  }
}
