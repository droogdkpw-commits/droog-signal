/* ============================================================
   DROOG.SIGNAL — ui_controller.js
   HUD-панель (СОБРАТЬ ПАЗЛ / ИМПУЛЬС / режимы / ползунок времени),
   темы, кастомный курсор и реакция на движение (Bullet Time).
   ============================================================ */

const THEMES = {
  cyberpunk: { accent: '#00ff9d', accent2: '#ff2ec4', accent3: '#00e5ff' },
  space:     { accent: '#6a7bff', accent2: '#b26bff', accent3: '#4fd1ff' },
  minimal:   { accent: '#10131a', accent2: '#39424e', accent3: '#6b7686' },
};

export class UIController {
  constructor({ scene, onTheme, onAssemble, onImpulse, onDisassemble, onMode } = {}) {
    this.scene = scene;
    this.pointer = { x: 0, y: 0 };
    this.lastMoveTime = 0;          // время последнего движения мыши (для Bullet Time)
    this.baseTimeScale = 1;         // базовая скорость (ползунок)

    this._bindCursor();
    this._bindHud();
    this._bindThemes();
    this._restoreTheme();

    // колбэки
    this.cb = { onTheme, onAssemble, onImpulse, onDisassemble, onMode };
  }

  /* ---------- курсор + детекция движения ---------- */
  _bindCursor() {
    const cur = document.getElementById('cursor');
    window.addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      this.lastMoveTime = performance.now();
      if (cur) cur.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    });
    window.addEventListener('pointerover', (e) => {
      if (e.target.closest('a,button,input')) cur?.classList.add('is-active');
    });
    window.addEventListener('pointerout', (e) => {
      if (e.target.closest('a,button,input')) cur?.classList.remove('is-active');
    });
  }

  /* ---------- HUD ---------- */
  _bindHud() {
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('btnAssemble', () => this.cb.onAssemble?.());
    on('btnImpulse', () => this.cb.onImpulse?.());
    on('btnDisassemble', () => this.cb.onDisassemble?.());

    document.querySelectorAll('.mode-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.mode-btn').forEach((x) => x.classList.toggle('is-active', x === b));
        this.cb.onMode?.(b.dataset.mode);
      });
    });

    const slider = document.getElementById('timeSlider');
    if (slider) {
      slider.addEventListener('input', () => {
        this.baseTimeScale = parseFloat(slider.value);
        document.getElementById('timeVal').textContent = this.baseTimeScale.toFixed(2);
      });
    }
  }

  /* ---------- темы ---------- */
  _bindThemes() {
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setTheme(btn.dataset.theme));
    });
  }
  setTheme(name) {
    if (!THEMES[name]) return;
    document.documentElement.setAttribute('data-theme', name);
    document.querySelectorAll('.theme-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.theme === name));
    const t = THEMES[name];
    this.scene?.setThemeColors(t.accent, t.accent2, t.accent3);
    this.cb.onTheme?.(name);
    try { localStorage.setItem('signal-theme', name); } catch {}
  }
  _restoreTheme() {
    let s = null; try { s = localStorage.getItem('signal-theme'); } catch {}
    this.setTheme(s || 'cyberpunk');
  }

  /** FPS-счётчик. */
  setFps(f) { const el = document.getElementById('fps'); if (el) el.textContent = String(f); }
  /** Число осколков. */
  setParticles(n) { const el = document.getElementById('particles'); if (el) el.textContent = String(n); }
}
