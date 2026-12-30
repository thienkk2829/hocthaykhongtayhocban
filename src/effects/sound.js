(function (QP) {
  'use strict';

  QP.SoundFX = {
    enabled: true,
    ctx: null,
    getCtx() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, dur, type = 'triangle', vol = 0.14, delay = 0) {
      if (!this.enabled) return;
      const ctx = this.getCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + dur + 0.02);
      } catch (_) {}
    },
    correct() {
      this.tone(523.25, 0.14, 'triangle', 0.16, 0);
      this.tone(659.25, 0.14, 'triangle', 0.16, 0.09);
      this.tone(783.99, 0.24, 'triangle', 0.18, 0.18);
    },
    wrong() {
      this.tone(240, 0.18, 'sawtooth', 0.1, 0);
      this.tone(185, 0.28, 'sawtooth', 0.1, 0.14);
    },
    tick() {
      this.tone(880, 0.05, 'sine', 0.06, 0);
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, 0.26, 'triangle', 0.15, i * 0.1);
      });
    },
    click() {
      this.tone(420, 0.05, 'sine', 0.05, 0);
    }
  };
})((window.QuizPop = window.QuizPop || {}));
