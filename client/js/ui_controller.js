/* ============================================================
   DROOG.SIGNAL — ui_controller.js
   HUD-панель, темы, курсор, детекция движения мыши для Bullet Time,
   переключатели режимов рендера и аудио.
   ============================================================ */

export class UIController {
  /**
   * @param {object} opts
   * @param {object} opts.scene        — объект сцены из scene.js
   * @param {object} opts.audio        — SignalAudio
   * @param {Function} opts.onAssemble
   * @param {Function} opts.onImpulse
   * @param {Function} opts.onDisassemble
   * @param {Function} opts.onMode
   */
  constructor(opts = {}) {
    this.scene = opts.scene || null;
    this.audio = opts.audio || null;
    this.cb = {
      onAssemble: opts.onAssemble,
      onImpulse: opts.onImpulse,
      onDisassemble: opts.onDisassemble,
      onMode: opts.onMode,
      onThemeChange: opts.onThemeChange,
      onScan: opts.onScan,
      onScanToggle: opts.onScanToggle,
      onLabelsToggle: opts.onLabelsToggle,
      onFov: opts.onFov,
      onQuality: opts.onQuality,
    };

    this.pointer = { x: 0, y: 0, clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 };
    this.velocity = { x: 0, y: 0 };
    this.lastMoveTime = 0; // performance.now() последнего движения мыши
    this.baseTimeScale = 1;
    this.theme = 'cyberpunk';
    this._bullet = false;
    this._labelsOn = true;
    this._prevX = 0;
    this._prevY = 0;

    this._bindCursor();
    this._bindHud();
    this._bindModes();
    this._bindThemes();
    this._bindQuality();
    this._bindAudio();
    this._bindTimeSlider();
    this._restoreTheme();
  }

  /* ---------- курсор + движение ---------- */
  _bindCursor() {
    const cur = document.getElementById('cursor');
    const onMove = (e) => {
      const w = window.innerWidth, h = window.innerHeight;
      const nx = (e.clientX / w) * 2 - 1;
      const ny = 1 - (e.clientY / h) * 2;
      this.velocity.x = nx - this.pointer.x;
      this.velocity.y = ny - this.pointer.y;
      this.pointer.x = nx;
      this.pointer.y = ny;
      this.pointer.clientX = e.clientX;
      this.pointer.clientY = e.clientY;
      this.lastMoveTime = performance.now();
      if (cur) cur.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches[0]) {
        const t = e.touches[0];
        onMove({ clientX: t.clientX, clientY: t.clientY });
      }
    }, { passive: true });

    window.addEventListener('pointerover', (e) => {
      if (e.target && e.target.closest && e.target.closest('a,button,input')) cur?.classList.add('is-active');
    });
    window.addEventListener('pointerout', (e) => {
      if (e.target && e.target.closest && e.target.closest('a,button,input')) cur?.classList.remove('is-active');
    });
  }

  /* ---------- HUD ---------- */
  _bindHud() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', (e) => { e.preventDefault(); fn(); });
    };
    on('btnAssemble', () => { this.cb.onAssemble?.(); this._pulse('btnAssemble'); });
    on('btnImpulse', () => { this.cb.onImpulse?.(); this._pulse('btnImpulse'); });
    on('btnDisassemble', () => { this.cb.onDisassemble?.(); this._pulse('btnDisassemble'); });
    on('btnScan', () => {
      const res = this.cb.onScanToggle?.();
      this.setScan(!!(res && res.active), res ? res.color : null);
      this._pulse('btnScan');
    });
    on('btnLabels', () => {
      const next = !this._labelsOn;
      this._labelsOn = next;
      document.body.classList.toggle('labels-off', !next);
      const b = document.getElementById('btnLabels');
      if (b) b.textContent = next ? 'МЕТКИ: ВКЛ' : 'МЕТКИ: ВЫКЛ';
      this.cb.onLabelsToggle?.(next);
    });

    // FOV-ползунок
    const fov = document.getElementById('fovSlider');
    const fovVal = document.getElementById('fovVal');
    if (fov) {
      const applyFov = () => {
        const v = parseFloat(fov.value);
        if (fovVal) fovVal.textContent = `${v}°`;
        this.cb.onFov?.(v);
      };
      fov.addEventListener('input', applyFov);
    }
  }

  _pulse(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove('is-pressed');
    void el.offsetWidth;
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 300);
  }

  /* ---------- режимы рендера ---------- */
  _bindModes() {
    const btns = Array.from(document.querySelectorAll('.mode-btn'));
    btns.forEach((b) => {
      b.addEventListener('click', () => {
        btns.forEach((x) => x.classList.toggle('is-active', x === b));
        const mode = b.dataset.mode;
        this.cb.onMode?.(mode);
        document.body.setAttribute('data-mode', mode);
      });
    });
  }

  /* ---------- темы ---------- */
  _bindThemes() {
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setTheme(btn.dataset.theme, true));
    });
  }

  /* ---------- качество графики ---------- */
  _bindQuality() {
    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-quality]').forEach((x) => x.classList.toggle('is-active', x === btn));
        this.cb.onQuality?.(btn.dataset.quality);
      });
    });
  }

  setTheme(name, withWarp = false) {
    if (!name) return;
    if (withWarp && this.theme === name) return;
    this.theme = name;
    document.documentElement.setAttribute('data-theme', name);
    document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.theme === name));
    try { localStorage.setItem('signal-theme', name); } catch (e) { /* noop */ }
    if (withWarp && this.cb.onThemeChange) {
      this.cb.onThemeChange(name);
    } else if (this.scene && this.scene.setTheme) {
      this.scene.setTheme(name);
    }
  }

  _restoreTheme() {
    let saved = null;
    try { saved = localStorage.getItem('signal-theme'); } catch (e) { /* noop */ }
    this.setTheme(saved || 'cyberpunk');
  }

  /* ---------- аудио ---------- */
  _bindAudio() {
    const btn = document.getElementById('btnAudio');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      if (!this.audio) return;
      btn.classList.add('is-loading');
      const playing = await this.audio.toggle();
      btn.classList.remove('is-loading');
      btn.classList.toggle('is-active', !!playing);
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.innerHTML = playing ? '<span class="eq"><i></i><i></i><i></i></span> AUDIO ON' : 'AUDIO OFF';
    });
  }

  /* ---------- ползунок времени ---------- */
  _bindTimeSlider() {
    const slider = document.getElementById('timeSlider');
    if (!slider) return;
    const val = document.getElementById('timeVal');
    const apply = () => {
      this.baseTimeScale = parseFloat(slider.value);
      if (val) val.textContent = this.baseTimeScale.toFixed(2);
    };
    slider.addEventListener('input', apply);
    apply();
  }

  /* ---------- счётчики ---------- */
  setFps(f) { const el = document.getElementById('fps'); if (el) el.textContent = String(f); }
  setParticles(n) { const el = document.getElementById('particles'); if (el) el.textContent = String(n); }

  /** Индикатор Bullet Time в HUD. */
  setBullet(active) {
    if (this._bullet === active) return;
    this._bullet = active;
    document.body.classList.toggle('is-bullet', active);
    const st = document.getElementById('hudState');
    if (st) st.textContent = active ? 'BULLET TIME // 0.015x' : 'REALTIME // 1.00x';
  }

  /** Индикатор чёрной дыры (зажатие ЛКМ). */
  setBlackHole(active) {
    document.body.classList.toggle('is-blackhole', active);
    const st = document.getElementById('hudState');
    if (st) st.textContent = active ? 'GRAVITY // COLLAPSE' : 'REALTIME // 1.00x';
  }

  /** Индикатор голографического сканера (СКАН: ВКЛ / ВЫКЛ + цвет). */
  setScan(active, colorHex) {
    const btn = document.getElementById('btnScan');
    if (btn) {
      btn.classList.toggle('is-active', !!active);
      btn.textContent = active ? 'СКАН: ВКЛ' : 'СКАН: ВЫКЛ';
    }
    if (active && colorHex) {
      document.body.classList.add('is-scan');
      document.documentElement.style.setProperty('--scan', colorHex);
      const st = document.getElementById('hudState');
      if (st) st.textContent = `СКАН: ВКЛ // ${String(colorHex).toUpperCase()}`;
    } else {
      document.body.classList.remove('is-scan');
      const st = document.getElementById('hudState');
      if (st) st.textContent = 'REALTIME // 1.00x';
    }
  }

  setIdleBeats() { /* зарезервировано под будущие индикаторы */ }
}
