/* ============================================================
   DROOG.SIGNAL — ui_controller.js
   Темы (Cyberpunk/Space/Minimal), кастомный курсор, счётчики FPS
   и частиц, вступительная GSAP-анимация, сохранение темы.
   ============================================================ */

const THEMES = {
  cyberpunk: { accent: '#00ff9d', accent2: '#ff2ec4', accent3: '#00e5ff' },
  space:     { accent: '#6a7bff', accent2: '#b26bff', accent3: '#4fd1ff' },
  minimal:   { accent: '#10131a', accent2: '#39424e', accent3: '#6b7686' },
};

export class UIController {
  /**
   * @param {import('./shader_engine.js').ShaderEngine} shaderEngine
   * @param {{ scene: any, onTheme?: (t: string) => void }} opts
   */
  constructor(shaderEngine, { scene, onTheme } = {}) {
    this.shaderEngine = shaderEngine;
    this.scene = scene;
    this.onTheme = onTheme;
    this.cursorEl = document.getElementById('cursor');
    this.fpsEl = document.getElementById('fps');
    this.particlesEl = document.getElementById('particles');
    this.pointer = { x: 0, y: 0, px: 0, py: 0 };

    // Счётчик частиц в UI (из конфига сцены можно вытащить, но захардкодим значение)
    if (this.particlesEl) this.particlesEl.textContent = '2.6K';

    this._bindCursor();
    this._bindThemeButtons();
    this._restoreTheme();
    this._intro();
  }

  /* ---------- Кастомный курсор ---------- */
  _bindCursor() {
    window.addEventListener('pointermove', (e) => {
      this.pointer.px = this.pointer.x;
      this.pointer.py = this.pointer.y;
      // Нормализуем в диапазон [-1, 1] для сцены
      this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
      if (this.cursorEl) {
        this.cursorEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      }
    });

    // Увеличиваем курсор над интерактивными элементами
    window.addEventListener('pointerover', (e) => {
      if (e.target.closest('a, button')) this.cursorEl?.classList.add('is-active');
    });
    window.addEventListener('pointerout', (e) => {
      if (e.target.closest('a, button')) this.cursorEl?.classList.remove('is-active');
    });
  }

  /* ---------- Темы ---------- */
  _bindThemeButtons() {
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTheme(btn.dataset.theme);
      });
    });
  }

  setTheme(name) {
    if (!THEMES[name]) return;
    document.documentElement.setAttribute('data-theme', name);
    document.querySelectorAll('.theme-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.theme === name);
    });
    // Пробрасываем палитру в шейдеры и объекты сцены
    const t = THEMES[name];
    this.shaderEngine.setPalette([t.accent, t.accent2, t.accent3]);
    this.scene?.setThemeColors(t.accent, t.accent2, t.accent3);
    this.onTheme?.(name);
    try { localStorage.setItem('signal-theme', name); } catch { /* приватный режим */ }
  }

  _restoreTheme() {
    let saved = null;
    try { saved = localStorage.getItem('signal-theme'); } catch { /* noop */ }
    this.setTheme(saved || 'cyberpunk');
  }

  /* ---------- Вступительная анимация ---------- */
  _intro() {
    if (!window.gsap) {
      document.querySelectorAll('.reveal').forEach((el) => el.style.opacity = '1');
      return;
    }
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.to('.reveal', { opacity: 1, y: 0, duration: 1.1, stagger: 0.14 }, 0.2)
      .from(this.scene?.group?.scale ?? { x: 1 }, { scale: 0, duration: 1.4, ease: 'elastic.out(1, .6)' }, 0.3);
  }

  /** Вызывается из main: обновляет FPS-счётчик. */
  setFps(fps) {
    if (this.fpsEl) this.fpsEl.textContent = String(fps);
  }
}
