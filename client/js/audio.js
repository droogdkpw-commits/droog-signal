/* ============================================================
   DROOG.SIGNAL — audio.js
   Синтезированный киберпанк-эмбиент на чистом Web Audio API
   (без внешних mp3): сабвуфер-бас, детюн-пэд, арпеджио, шумовой
   свуп. Анализатор отдаёт уровень баса — от него пульсирует ядро.
   ============================================================ */

export class SignalAudio {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.analyser = null;
    this.master = null;
    this._nodes = [];
    this._timers = [];
    this._bass = 0;
    this._freq = null;
    this._volume = 0.32;
    this._bhHum = null;
  }

  /** Плавно включает/выключает эмбиент. Возвращает новое состояние. */
  async toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    const ok = await this.start();
    return ok;
  }

  async start() {
    if (this.playing) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!this.ctx) {
        this.ctx = new AC();
        this._freq = new Uint8Array(256);
      }
      const ctx = this.ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(this._volume, ctx.currentTime + 0.8);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;
      this._freq = new Uint8Array(analyser.frequencyBinCount);

      master.connect(analyser);
      analyser.connect(ctx.destination);
      this.master = master;
      this.analyser = analyser;

      /* --- 1. САБВУФЕР: бас, от которого пульсирует ядро --- */
      const bassGain = ctx.createGain();
      bassGain.gain.value = 0.55;
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 44;
      const sub2 = ctx.createOscillator();
      sub2.type = 'triangle';
      sub2.frequency.value = 88;
      const sub2Gain = ctx.createGain();
      sub2Gain.gain.value = 0.18;
      sub.connect(bassGain);
      sub2.connect(sub2Gain);
      sub2Gain.connect(bassGain);

      // LFO на громкость баса — «кач»
      const bassLfo = ctx.createOscillator();
      bassLfo.type = 'sine';
      bassLfo.frequency.value = 0.42;
      const bassLfoGain = ctx.createGain();
      bassLfoGain.gain.value = 0.28;
      bassLfo.connect(bassLfoGain);
      bassLfoGain.connect(bassGain.gain);

      bassGain.connect(master);

      /* --- 2. ПЭД: детюн-пила с медленным фильтром --- */
      const padGain = ctx.createGain();
      padGain.gain.value = 0.055;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 620;
      padFilter.Q.value = 8;
      const pad1 = ctx.createOscillator();
      pad1.type = 'sawtooth';
      pad1.frequency.value = 110;
      const pad2 = ctx.createOscillator();
      pad2.type = 'sawtooth';
      pad2.frequency.value = 110.7;
      const pad3 = ctx.createOscillator();
      pad3.type = 'triangle';
      pad3.frequency.value = 55;
      pad1.connect(padFilter);
      pad2.connect(padFilter);
      pad3.connect(padFilter);
      padFilter.connect(padGain);
      padGain.connect(master);

      const padLfo = ctx.createOscillator();
      padLfo.type = 'sine';
      padLfo.frequency.value = 0.06;
      const padLfoGain = ctx.createGain();
      padLfoGain.gain.value = 260;
      padLfo.connect(padLfoGain);
      padLfoGain.connect(padFilter.frequency);

      /* --- 3. ШУМОВОЙ СВУП --- */
      const noiseBuf = this._makeNoiseBuffer(ctx, 2.0);
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 1800;
      noiseFilter.Q.value = 0.7;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0.02;
      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      const noiseLfo = ctx.createOscillator();
      noiseLfo.type = 'sine';
      noiseLfo.frequency.value = 0.11;
      const noiseLfoGain = ctx.createGain();
      noiseLfoGain.gain.value = 1200;
      noiseLfo.connect(noiseLfoGain);
      noiseLfoGain.connect(noiseFilter.frequency);

      /* --- 4. АРПЕДЖИО: короткие кибер-блипы --- */
      const scale = [220, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      let step = 0;
      const arpTimer = setInterval(() => {
        if (!this.playing || !this.ctx) return;
        try {
          const t0 = ctx.currentTime;
          const freq = scale[step % scale.length];
          step += Math.floor(Math.random() * 2) + 1;
          const o = ctx.createOscillator();
          o.type = 'square';
          o.frequency.value = freq;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = freq * 2.2;
          bp.Q.value = 6;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.exponentialRampToValueAtTime(0.055, t0 + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          o.connect(bp); bp.connect(g); g.connect(master);
          o.start(t0);
          o.stop(t0 + 0.26);
        } catch (e) { /* пропускаем такт */ }
      }, 210);

      this._nodes = [sub, sub2, bassLfo, pad1, pad2, pad3, padLfo, noise, noiseLfo];
      this._timers = [arpTimer];
      this._nodes.forEach((n) => { try { n.start(); } catch (e) {} });

      this.playing = true;
      return true;
    } catch (err) {
      console.warn('[DROOG.SIGNAL] audio unavailable:', err && err.message);
      this.playing = false;
      return false;
    }
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this._timers.forEach((t) => clearInterval(t));
    this._timers = [];
    try {
      if (this.master && this.ctx) {
        const t = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      }
    } catch (e) { /* noop */ }
    const nodes = this._nodes;
    const ctx = this.ctx;
    this._nodes = [];
    setTimeout(() => {
      nodes.forEach((n) => { try { n.stop(); } catch (e) {} });
      try { if (this.master) this.master.disconnect(); } catch (e) {}
      this.master = null;
      this.analyser = null;
    }, 450);
    // страховка
    if (ctx && ctx.state === 'running') { /* контекст переиспользуем */ }
  }

  /** Уровень баса 0..1 для пульсации ядра. */
  getBass() {
    if (!this.playing || !this.analyser || !this._freq) {
      this._bass += (0 - this._bass) * 0.1;
      return this._bass;
    }
    try {
      this.analyser.getByteFrequencyData(this._freq);
      let sum = 0;
      const n = 8;
      for (let i = 0; i < n; i++) sum += this._freq[i];
      const target = Math.min(1, (sum / n) / 200);
      this._bass += (target - this._bass) * 0.25;
    } catch (e) { /* noop */ }
    return this._bass;
  }

  _makeNoiseBuffer(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /* ---------- ОДНОРАЗОВЫЕ SFX (работают и без включённого эмбиента) ---------- */

  _ensureCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** Ударный импульс (клик/взрыв сверхновой). */
  impulse(freq = 120, dur = 0.3, gain = 0.5) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.25), t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur);
    } catch (e) { /* noop */ }
  }

  /** Гул чёрной дыры (пока зажата ЛКМ). */
  startBlackHoleHum() {
    const ctx = this._ensureCtx();
    if (!ctx || this._bhHum) return;
    try {
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 55;
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = 28;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 220;
      f.Q.value = 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.15);
      o.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(ctx.destination);
      o.start();
      o2.start();
      this._bhHum = { o, o2, g };
    } catch (e) { /* noop */ }
  }

  stopBlackHoleHum() {
    if (!this._bhHum || !this.ctx) return;
    const h = this._bhHum;
    this._bhHum = null;
    try {
      const t = this.ctx.currentTime;
      h.g.gain.cancelScheduledValues(t);
      h.g.gain.setValueAtTime(h.g.gain.value, t);
      h.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      setTimeout(() => { try { h.o.stop(); h.o2.stop(); } catch (e) { /* noop */ } }, 300);
    } catch (e) { /* noop */ }
  }

  /** Космический свист гиперпрыжка смены темы. */
  hyperspace() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(300, t0);
      o.frequency.exponentialRampToValueAtTime(2600, t0 + 0.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + 0.75);
    } catch (e) { /* noop */ }
  }
}
