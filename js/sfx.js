/* ===== 音效引擎：Web Audio 实时合成，无需任何外部音频文件 ===== */
/**
 * 所有音效都由振荡器现场合成（投掷破空声、骰子翻滚、落定、暴击、命中、治疗…）。
 * 首次用户手势后自动解锁 AudioContext；静音状态保存在 localStorage。
 */
const Sound = {
  ctx: null,
  _enabled: null,

  get enabled() {
    if (this._enabled == null) {
      let v = true;
      try { v = localStorage.getItem('cardworld_sound') !== '0'; } catch (e) { /* file:// 下忽略 */ }
      this._enabled = v;
    }
    return this._enabled;
  },

  /** 取得（并恢复）AudioContext；静音时返回 null */
  ensure() {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch (e) { return null; }
  },

  setEnabled(v) {
    this._enabled = !!v;
    try { localStorage.setItem('cardworld_sound', v ? '1' : '0'); } catch (e) { /* ignore */ }
    if (v) { this.ensure(); this.tone(660, 0.08, 'sine', 0.07); }
  },
  toggle() { this.setEnabled(!this.enabled); return this.enabled; },

  /* —— 基础发声单元 —— */
  tone(freq, dur = 0.08, type = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + dur + 0.02);
    } catch (e) { /* ignore */ }
  },
  /** 频率扫描：用于破空声、翻牌声等 */
  sweep(f0, f1, dur = 0.2, type = 'sine', gainVal = 0.06, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, f0), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + dur + 0.02);
    } catch (e) { /* ignore */ }
  },

  /* —— 游戏音效 —— */
  click() { this.tone(560, 0.05, 'sine', 0.05); },
  confirm() { this.tone(620, 0.06, 'sine', 0.06, 0); this.tone(880, 0.1, 'sine', 0.06, 0.06); },
  flip() { this.sweep(320, 760, 0.14, 'triangle', 0.055); },
  throwDice() { this.sweep(980, 200, 0.3, 'sine', 0.055); this.sweep(520, 140, 0.26, 'triangle', 0.035, 0.03); },
  diceTick() { this.tone(210 + Math.random() * 180, 0.035, 'square', 0.032); },
  diceLand(crit) {
    if (crit) {
      this.tone(523, 0.13, 'triangle', 0.11, 0);
      this.tone(659, 0.13, 'triangle', 0.11, 0.07);
      this.tone(784, 0.22, 'triangle', 0.12, 0.14);
    } else {
      this.tone(340 + Math.random() * 60, 0.07, 'triangle', 0.09);
      this.tone(170, 0.05, 'square', 0.05, 0.01);
    }
  },
  crit() {
    this.tone(523, 0.12, 'triangle', 0.12, 0);
    this.tone(659, 0.12, 'triangle', 0.12, 0.08);
    this.tone(784, 0.14, 'triangle', 0.12, 0.16);
    this.tone(1047, 0.3, 'triangle', 0.13, 0.24);
    this.sweep(1800, 2600, 0.35, 'sine', 0.04, 0.24);
  },
  success() {
    this.tone(523, 0.12, 'triangle', 0.1, 0);
    this.tone(659, 0.12, 'triangle', 0.1, 0.08);
    this.tone(784, 0.18, 'triangle', 0.11, 0.16);
  },
  fail() {
    this.tone(260, 0.15, 'sawtooth', 0.06, 0);
    this.tone(200, 0.24, 'sawtooth', 0.06, 0.12);
  },
  hit() {
    this.tone(150, 0.12, 'sawtooth', 0.11, 0);
    this.tone(95, 0.16, 'square', 0.08, 0.04);
    this.sweep(420, 90, 0.16, 'square', 0.05, 0);
  },
  heal() {
    this.tone(440, 0.12, 'sine', 0.08, 0);
    this.tone(587, 0.14, 'sine', 0.09, 0.08);
    this.tone(740, 0.2, 'sine', 0.08, 0.16);
  },
  charge() {
    this.tone(196, 0.18, 'sawtooth', 0.06, 0);
    this.tone(294, 0.18, 'sawtooth', 0.06, 0.1);
    this.tone(392, 0.26, 'sawtooth', 0.07, 0.2);
  },
};

/* 首次交互即解锁音频上下文（浏览器自动播放策略要求） */
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', () => Sound.ensure(), { passive: true });
}
