// ===== مؤثرات صوتية بسيطة عبر Web Audio (بدون ملفات خارجية) =====
const Sound = {
  ctx: null,

  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },

  _beep(freq, duration, type = "sine", gain = 0.15) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.value = gain;
    osc.connect(g);
    g.connect(this.ctx.destination);
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.start(now);
    osc.stop(now + duration);
  },

  hit() {
    this._beep(180, 0.08, "square", 0.12);
  },

  boost() {
    this._beep(90, 0.12, "sawtooth", 0.06);
  },

  goal() {
    // نغمة صعود احتفالية
    [400, 550, 700, 900].forEach((f, i) => {
      setTimeout(() => this._beep(f, 0.18, "triangle", 0.18), i * 90);
    });
  },

  pickup() {
    this._beep(660, 0.07, "sine", 0.1);
  },

  whistle() {
    this._beep(1200, 0.3, "sine", 0.12);
  },
};
